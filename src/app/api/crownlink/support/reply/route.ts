import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: NextRequest) {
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
      .select("role,status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      role?.status !== "active" ||
      !["admin", "agent", "creator"].includes(role.role)
    ) {
      return respond({
        success: false,
        error: "Active account required.",
      }, 403);
    }

    const body = await request.json().catch(() => null);

    const ticketId = body?.ticketId;
    const asStaff = body?.asStaff;
    const message = typeof body?.message === "string"
      ? body.message.trim()
      : "";

    if (
      typeof ticketId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId) ||
      typeof asStaff !== "boolean" ||
      message.length < 1 ||
      message.length > 5000 ||
      /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(message)
    ) {
      return respond({
        success: false,
        error: "Invalid reply.",
      }, 400);
    }

    if (
      !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
      process.env.SUPPORT_REPLIES_ENABLED !== "true" ||
      (process.env.VERCEL_ENV === "preview" && user.id !== process.env.SUPPORT_TEST_USER_ID) ||
      (process.env.VERCEL_ENV === "preview" && ticketId !== process.env.SUPPORT_TEST_TICKET_ID)
    ) {
      return respond({
        success: false,
        error: "Support replies are not enabled.",
      }, 403);
    }

    if (asStaff) {
      const { data: membership, error } = await db
        .from("crownlink_support_admins")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) throw error;

      if (role.role !== "admin" || !membership) {
        return respond({
          success: false,
          error: "Support staff access required.",
        }, 403);
      }
    }

    let query = db
      .from("crownlink_support_tickets")
      .select("id,status")
      .eq("id", ticketId);

    if (!asStaff) {
      query = query.eq("user_id", user.id);
    }

    const { data: ticket, error: ticketError } =
      await query.maybeSingle();

    if (ticketError) throw ticketError;

    if (!ticket) {
      return respond({
        success: false,
        error: "Ticket unavailable.",
      }, 404);
    }

    if (ticket.status === "resolved") {
      return respond({
        success: false,
        error: "This ticket is resolved.",
      }, 409);
    }

    const { data: messageId, error } = await db.rpc(
      "crownlink_reply_support_ticket",
      {
        p_user_id: user.id,
        p_ticket_id: ticketId,
        p_message: message,
        p_as_staff: asStaff,
      }
    );

    if (error || !messageId) {
      throw new Error("Reply failed.");
    }

    return respond({
      success: true,
      message_id: messageId,
    }, 201);

  } catch {
    return respond({
      success: false,
      error: "Unable to send reply.",
    }, 500);
  }
}
