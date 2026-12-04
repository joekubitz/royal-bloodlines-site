import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(request: NextRequest) {
  try {
    const db = createAdminClient();

    const token = request.headers
      .get("authorization")
      ?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      return respond({
        success: false,
        error: "Unauthorized.",
      }, 401);
    }

    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser(token);

    if (authError || !user) {
      return respond({
        success: false,
        error: "Unauthorized.",
      }, 401);
    }

    const { data: role, error: roleError } = await db
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      !role ||
      role.status !== "active" ||
      !["creator", "agent", "admin"].includes(role.role)
    ) {
      return respond({
        success: false,
        error: "Active account required.",
      }, 403);
    }

    const { data: supportAdmin, error: supportError } =
      await db
        .from("crownlink_support_admins")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

    if (supportError) throw supportError;

    const canManageSupport =
      role.role === "admin" && Boolean(supportAdmin);

    const tickets = [];
    const pageSize = 100;

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db
        .from("crownlink_support_tickets")
        .select(`
          id,
          category,
          subject,
          status,
          priority,
          created_at,
          updated_at,
          resolved_at
        `)
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .order("id")
        .range(offset, offset + pageSize - 1);

      if (error) throw error;

      tickets.push(...data);

      if (data.length < pageSize) break;
    }

    return respond({
      success: true,
      can_manage_support: canManageSupport,
      writes_enabled: false,
      summary: {
        total: tickets.length,
        open: tickets.filter(
          t => t.status === "open"
        ).length,
        in_progress: tickets.filter(
          t => t.status === "in_progress"
        ).length,
        resolved: tickets.filter(
          t => t.status === "resolved"
        ).length,
      },
      tickets,
    });

  } catch {
    return respond({
      success: false,
      error: "Unable to load Support Center.",
    }, 500);
  }
}
