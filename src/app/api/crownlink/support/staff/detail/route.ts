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

    const { data: { user }, error: authError } =
      await db.auth.getUser(token);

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

    const ticketId =
      request.nextUrl.searchParams.get("ticketId");

    if (
      !ticketId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId)
    ) {
      return respond({
        success: false,
        error: "Invalid ticket ID.",
      }, 400);
    }

    const { data: ticket, error: ticketError } = await db
      .from("crownlink_support_tickets")
      .select(`
        id,
        user_id,
        category,
        subject,
        message,
        status,
        priority,
        created_at,
        updated_at,
        resolved_at
      `)
      .eq("id", ticketId)
      .maybeSingle();

    if (ticketError) throw ticketError;

    if (!ticket) {
      return respond({
        success: false,
        error: "Ticket not found.",
      }, 404);
    }

    const { data: privateNotes, error: notesError } = await db
      .from("crownlink_support_internal_notes")
      .select("notes")
      .eq("ticket_id", ticket.id)
      .maybeSingle();

    if (notesError) throw notesError;

    const messages = [];
    const pageSize = 100;

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db
        .from("crownlink_support_messages")
        .select(`
          id,
          message,
          sender_type,
          sender_user_id,
          created_at,
          read_by_creator,
          read_by_support
        `)
        .eq("ticket_id", ticket.id)
        .order("created_at", { ascending: true })
        .order("id")
        .range(offset, offset + pageSize - 1);

      if (error) throw error;

      messages.push(...data.map(row => ({
        id: row.id,
        message: row.message,
        sender_type: row.sender_type,
        created_at: row.created_at,
        read_by_creator: row.read_by_creator,
        read_by_support: row.read_by_support,
        is_mine: row.sender_user_id === user.id,
      })));

      if (data.length < pageSize) break;
    }

    const { data: requester, error: requesterError } = await db
      .from("crownlink_profiles")
      .select("display_name, tiktok_username, agency_name")
      .eq("user_id", ticket.user_id)
      .maybeSingle();

    if (requesterError) throw requesterError;

    let requesterDetails = requester;

    if (!requester?.display_name?.trim() &&
        !requester?.tiktok_username?.trim()) {
      const { data, error } =
        await db.auth.admin.getUserById(ticket.user_id);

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

      requesterDetails = {
        display_name: name ?? "Unknown Requester",
        tiktok_username: requester?.tiktok_username ?? null,
        agency_name: requester?.agency_name ?? null,
      };
    }


    return respond({
      success: true,
      writes_enabled:
        ["preview", "production"].includes(process.env.VERCEL_ENV ?? "") &&
        process.env.SUPPORT_MANAGEMENT_ENABLED === "true" &&
        process.env.SUPPORT_REPLIES_ENABLED === "true" &&
        (process.env.VERCEL_ENV === "production" || user.id === process.env.SUPPORT_TEST_USER_ID) &&
        (process.env.VERCEL_ENV === "production" || ticket.id === process.env.SUPPORT_TEST_TICKET_ID),
      ticket: {
        ...ticket,
        admin_notes: privateNotes?.notes ?? null,
        requester: requesterDetails ?? null,
      },
      messages,
    });

  } catch {
    return respond({
      success: false,
      error: "Unable to load support ticket.",
    }, 500);
  }
}
