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
      writes_enabled: (
        ["preview", "production"].includes(process.env.VERCEL_ENV ?? "") &&
        process.env.SUPPORT_TICKET_CREATION_ENABLED === "true" &&
        (process.env.VERCEL_ENV === "production" || user.id === process.env.SUPPORT_TEST_USER_ID)
      ),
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

    if (
      !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
      process.env.SUPPORT_TICKET_CREATION_ENABLED !== "true" ||
      (process.env.VERCEL_ENV === "preview" && user.id !== process.env.SUPPORT_TEST_USER_ID)
    ) {
      return respond({
        success: false,
        error: "Ticket submission is not enabled.",
      }, 403);
    }

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return respond({
        success: false,
        error: "Invalid request.",
      }, 400);
    }

    const categories = [
      "Account / Login",
      "Battle Issue",
      "Event Issue",
      "Matchmaking Issue",
      "Discord Notification",
      "Profile Issue",
      "Website Bug",
      "App Bug",
      "Other",
    ];

    const category = body.category;
    const subject = typeof body.subject === "string"
      ? body.subject.trim() : "";
    const message = typeof body.message === "string"
      ? body.message.trim() : "";

    if (
      !categories.includes(category) ||
      subject.length < 5 ||
      subject.length > 120 ||
      message.length < 10 ||
      message.length > 5000 ||
      /[\x00-\x1F\x7F]/.test(subject) ||
      /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(message)
    ) {
      return respond({
        success: false,
        error: "Please check your ticket information.",
      }, 400);
    }

    const { data: ticketId, error } = await db.rpc(
      "crownlink_create_support_ticket",
      {
        p_user_id: user.id,
        p_category: category,
        p_subject: subject,
        p_message: message,
      }
    );

    if (error || !ticketId) {
      throw new Error("Ticket creation failed.");
    }

    return respond({
      success: true,
      ticket_id: ticketId,
      message: "Support ticket submitted successfully.",
    }, 201);

  } catch {
    return respond({
      success: false,
      error: "Unable to submit support ticket.",
    }, 500);
  }
}
