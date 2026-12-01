import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import { lookupLarkUserByEmail } from "@/app/lib/lark/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function isAuthorized() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return false;

  const { data, error } = await supabase
    .from("user_roles")
    .select("role, status")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .eq("status", "active")
    .limit(1);

  return !error && Boolean(data?.length);
}

type StaffRole = {
  user_id: string;
  role: string;
};

export async function GET() {
  try {
    if (!(await isAuthorized())) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const db = createAdminClient();

    const { data: roles, error: rolesError } =
      await db
        .from("user_roles")
        .select("user_id, role")
        .eq("status", "active")
        .in("role", ["admin", "agent"])
        .limit(1000);

    if (rolesError) throw rolesError;

    const { data: links, error: linksError } =
      await db
        .from("lark_user_links")
        .select("user_id, lark_email, enabled");

    if (linksError) throw linksError;

    const uniqueRoles = new Map<string, StaffRole>();

    for (const role of roles ?? []) {
      if (
        !uniqueRoles.has(role.user_id) ||
        role.role === "admin"
      ) {
        uniqueRoles.set(role.user_id, role);
      }
    }

    const staff = [];

    for (const role of uniqueRoles.values()) {
      const { data, error } =
        await db.auth.admin.getUserById(role.user_id);

      if (error || !data.user) {
        throw new Error("Could not load staff account.");
      }

      const account = data.user;

      const link = (links ?? []).find(
        item => item.user_id === role.user_id
      );

      staff.push({
        userId: role.user_id,
        role: role.role,
        email: account.email ?? "",
        name:
          account.user_metadata?.display_name ||
          account.user_metadata?.full_name ||
          account.email ||
          role.user_id,
        linked: Boolean(link),
        larkEmail: link?.lark_email ?? null,
        enabled: link?.enabled ?? false,
      });
    }

    staff.sort((a, b) =>
      String(a.name).localeCompare(String(b.name))
    );

    return NextResponse.json(
      { success: true, accounts: staff },
      { headers: { "Cache-Control": "no-store" } }
    );

  } catch {
    return NextResponse.json(
      { error: "Could not load staff accounts." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await isAuthorized())) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const body = await request.json();

    const userId = String(body.userId ?? "").trim();
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        { error: "Invalid account or email." },
        { status: 400 }
      );
    }

    const db = createAdminClient();

    const { data: roles, error: roleError } =
      await db
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("status", "active")
        .in("role", ["admin", "agent"])
        .limit(1);

    if (roleError) throw roleError;

    if (!roles?.length) {
      return NextResponse.json(
        { error: "Account is not active staff." },
        { status: 400 }
      );
    }

    const { data: existing, error: existingError } =
      await db
        .from("lark_user_links")
        .select("id")
        .eq("user_id", userId)
        .maybeSingle();

    if (existingError) throw existingError;

    if (existing) {
      return NextResponse.json(
        { error: "This account is already linked." },
        { status: 409 }
      );
    }

    const openId = await lookupLarkUserByEmail(email);

    const { error: insertError } = await db
      .from("lark_user_links")
      .insert({
        user_id: userId,
        lark_open_id: openId,
        lark_email: email,
        enabled: false,
      });

    if (insertError?.code === "23505") {
      return NextResponse.json(
        { error: "This account or Lark identity is already linked." },
        { status: 409 }
      );
    }

    if (insertError) throw insertError;

    return NextResponse.json({
      success: true,
      message: "Lark account linked. Awaiting verification.",
    });

  } catch {
    return NextResponse.json(
      {
        error: "Account linking failed. Check Lark permissions and application availability.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    if (!(await isAuthorized())) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const userId = String(body.userId ?? "").trim();
    const enabled = body.enabled;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) ||
      typeof enabled !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Invalid account update." },
        { status: 400 }
      );
    }

    if (enabled && body.verified !== true) {
      return NextResponse.json(
        { error: "Identity verification is required." },
        { status: 400 }
      );
    }

    const db = createAdminClient();

    if (enabled) {
      const { data: roles, error: roleError } =
        await db
          .from("user_roles")
          .select("role")
          .eq("user_id", userId)
          .eq("status", "active")
          .in("role", ["admin", "agent"])
          .limit(1);

      if (roleError) throw roleError;

      if (!roles?.length) {
        return NextResponse.json(
          { error: "Account is not active staff." },
          { status: 400 }
        );
      }
    }

    const { data, error } = await db
      .from("lark_user_links")
      .update({
        enabled,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return NextResponse.json(
        { error: "Lark account link not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: enabled
        ? "Lark account activated."
        : "Lark account disabled.",
    });

  } catch {
    return NextResponse.json(
      { error: "Could not update Lark account." },
      { status: 500 }
    );
  }
}
