import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const authorization =
      request.headers.get("authorization") ?? "";

    if (!authorization.startsWith("Bearer ")) {
      return NextResponse.json(
        { success: false },
        { status: 401 }
      );
    }

    const db = createAdminClient();

    const { data: { user }, error: authError } =
      await db.auth.getUser(authorization.slice(7).trim());

    if (authError || !user) {
      return NextResponse.json(
        { success: false },
        { status: 401 }
      );
    }

    const body = await request.json();

    const token =
      typeof body.token === "string" ? body.token.trim() : "";

    if (
      token.length < 20 ||
      token.length > 4096 ||
      !["register", "unregister"].includes(body.action)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid request." },
        { status: 400 }
      );
    }

    if (body.action === "unregister") {
      const { error } = await db
        .from("push_device_tokens")
        .update({
          enabled: false,
          updated_at: new Date().toISOString(),
        })
        .eq("token", token)
        .eq("user_id", user.id)
        .eq("platform", "android");

      if (error) throw error;

      return NextResponse.json({ success: true });
    }

    const { data: roles, error: roleError } = await db
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("status", "active")
      .in("role", ["admin", "agent", "creator"])
      .limit(1);

    if (roleError) throw roleError;

    if (!roles?.length) {
      return NextResponse.json(
        { success: false },
        { status: 403 }
      );
    }

    const now = new Date().toISOString();

    const { data: existing, error: lookupError } = await db
      .from("push_device_tokens")
      .select("id, user_id, platform")
      .eq("token", token)
      .maybeSingle();

    if (lookupError) throw lookupError;

    if (existing) {
      if (
        existing.user_id !== user.id ||
        existing.platform !== "android"
      ) {
        return NextResponse.json(
          { success: false, error: "Device token conflict." },
          { status: 409 }
        );
      }

      const { error } = await db
        .from("push_device_tokens")
        .update({
          enabled: true,
          last_seen_at: now,
          updated_at: now,
        })
        .eq("id", existing.id)
        .eq("user_id", user.id)
        .eq("platform", "android");

      if (error) throw error;
    } else {
      const { error } = await db
        .from("push_device_tokens")
        .insert({
          user_id: user.id,
          token,
          platform: "android",
          apns_environment: null,
          enabled: true,
          last_seen_at: now,
          updated_at: now,
        });

      if (error) throw error;
    }

    return NextResponse.json({ success: true });

  } catch {
    return NextResponse.json(
      { success: false, error: "Device registration failed." },
      { status: 500 }
    );
  }
}
