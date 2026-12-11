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
      role.role !== "admin" ||
      role.status !== "active"
    ) {
      return respond({
        success: false,
        error: "Support staff access required.",
      }, 403);
    }

    const { data: staff, error: staffError } = await db
      .from("crownlink_support_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (staffError) throw staffError;

    if (!staff) {
      return respond({
        success: false,
        error: "Support staff access required.",
      }, 403);
    }

    const tickets = [];
    const pageSize = 100;

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db
        .from("crownlink_support_tickets")
        .select(`
          id,
          user_id,
          category,
          subject,
          status,
          priority,
          created_at,
          updated_at,
          resolved_at
        `)
        .order("updated_at", { ascending: false })
        .order("id")
        .range(offset, offset + pageSize - 1);

      if (error) throw error;

      tickets.push(...data);

      if (data.length < pageSize) break;
    }

    const requesterIds = [...new Set(
      tickets.map(ticket => ticket.user_id)
    )];

    const requesterMap = new Map<string, {
      display_name: string | null;
      tiktok_username: string | null;
      agency_name: string | null;
    }>();

    for (let offset = 0; offset < requesterIds.length; offset += 100) {
      const { data: profiles, error } = await db
        .from("crownlink_profiles")
        .select("user_id, display_name, tiktok_username, agency_name")
        .in("user_id", requesterIds.slice(offset, offset + 100));

      if (error) throw error;

      for (const profile of profiles ?? []) {
        requesterMap.set(profile.user_id, {
          display_name: profile.display_name,
          tiktok_username: profile.tiktok_username,
          agency_name: profile.agency_name,
        });
      }
    }

    for (const userId of requesterIds) {
      const profile = requesterMap.get(userId);

      if (profile?.display_name?.trim() ||
          profile?.tiktok_username?.trim()) continue;

      const { data, error } =
        await db.auth.admin.getUserById(userId);

      const account = error ? null : data?.user;
      const metadata = account?.user_metadata ?? {};

      const name = [
        metadata.display_name,
        metadata.full_name,
        metadata.name,
        account?.email,
      ].find(value =>
        typeof value === "string" && value.trim().length > 0
      );

      requesterMap.set(userId, {
        display_name: name ?? "Unknown Requester",
        tiktok_username: profile?.tiktok_username ?? null,
        agency_name: profile?.agency_name ?? null,
      });
    }

    const enrichedTickets = tickets.map(ticket => ({
      ...ticket,
      requester: requesterMap.get(ticket.user_id) ?? null,
    }));

    return respond({
      success: true,
      writes_enabled:
        ["preview", "production"].includes(process.env.VERCEL_ENV ?? "") &&
        process.env.SUPPORT_MANAGEMENT_ENABLED === "true" &&
        process.env.SUPPORT_REPLIES_ENABLED === "true" &&
        (process.env.VERCEL_ENV === "production" || user.id === process.env.SUPPORT_TEST_USER_ID) &&
        (process.env.VERCEL_ENV === "production" || Boolean(process.env.SUPPORT_TEST_TICKET_ID)),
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
        high_priority: tickets.filter(
          t => t.priority === "high" &&
          t.status !== "resolved"
        ).length,
        urgent: tickets.filter(
          t => t.priority === "urgent" &&
          t.status !== "resolved"
        ).length,
      },
      tickets: enrichedTickets,
    });

  } catch {
    return respond({
      success: false,
      error: "Unable to load support staff queue.",
    }, 500);
  }
}
