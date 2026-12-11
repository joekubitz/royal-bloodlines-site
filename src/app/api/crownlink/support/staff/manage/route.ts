import { NextRequest, NextResponse } from "next/server";
import { authenticateSupport } from "../../_lib/auth";
import {
  isUUID,
  SUPPORT_STATUSES,
  SUPPORT_PRIORITIES,
} from "../../_lib/validation";

export const dynamic = "force-dynamic";

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

export async function PATCH(request: NextRequest) {
  try {
    if (
      !request.headers.get("authorization")
        ?.match(/^Bearer\s+\S+$/i)
    ) {
      return respond({
        success: false,
        error: "Unauthorized.",
      }, 401);
    }

    const auth = await authenticateSupport(request);

    if (!auth?.canManageSupport) {
      return respond({
        success: false,
        error: "Support staff access required.",
      }, 403);
    }

    if (
      !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
      process.env.SUPPORT_MANAGEMENT_ENABLED !== "true"
    ) {
      return respond({
        success: false,
        error: "Ticket management is disabled.",
      }, 403);
    }

    const body = await request.json().catch(() => null);

    if (
      !body ||
      !isUUID(body.ticketId) ||
      !SUPPORT_STATUSES.some(s => s === body.status) ||
      !SUPPORT_PRIORITIES.some(p => p === body.priority) ||
      typeof body.notes !== "string" ||
      body.notes.length > 4000 ||
      typeof body.expectedUpdatedAt !== "string" ||
      !Number.isFinite(Date.parse(body.expectedUpdatedAt))
    ) {
      return respond({
        success: false,
        error: "Invalid ticket changes.",
      }, 400);
    }

    if (
      (process.env.VERCEL_ENV === "preview" && auth.userId !== process.env.SUPPORT_TEST_USER_ID) ||
      (process.env.VERCEL_ENV === "preview" && body.ticketId !== process.env.SUPPORT_TEST_TICKET_ID)
    ) {
      return respond({
        success: false,
        error: "Ticket is outside the test environment.",
      }, 403);
    }

    const { data, error } = await auth.admin.rpc(
      "crownlink_manage_support_ticket_v2",
      {
        p_actor_id: auth.userId,
        p_ticket_id: body.ticketId,
        p_status: body.status,
        p_priority: body.priority,
        p_expected_updated_at: body.expectedUpdatedAt,
        p_notes: body.notes.trim(),
      }
    );

    if (error) {
      if (error.code === "40001") {
        return respond({
          success: false,
          error: "Ticket changed. Refresh before saving.",
        }, 409);
      }

      if (error.code === "42501") {
        return respond({
          success: false,
          error: "Support access required.",
        }, 403);
      }

      if (error.code === "P0002") {
        return respond({
          success: false,
          error: "Ticket not found.",
        }, 404);
      }

      throw error;
    }

    return respond(data);

  } catch {
    return respond({
      success: false,
      error: "Unable to update support ticket.",
    }, 500);
  }
}
