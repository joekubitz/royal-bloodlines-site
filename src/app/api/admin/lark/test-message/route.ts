import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import { sendLarkMessage } from "@/app/lib/lark/client";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { data: roles, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .eq("status", "active")
      .limit(1);

    if (roleError || !roles?.length) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const recipientType = body.recipientType;
    const targetId = String(body.targetId ?? "").trim();

    if (
      !["open_id", "chat_id"].includes(recipientType) ||
      !targetId ||
      targetId.length > 128
    ) {
      return NextResponse.json(
        { error: "Invalid test recipient." },
        { status: 400 }
      );
    }

    const db = createAdminClient();
    let recipientId: string;

    if (recipientType === "open_id") {
      const { data: link, error } = await db
        .from("lark_user_links")
        .select("user_id, lark_open_id")
        .eq("user_id", targetId)
        .eq("enabled", true)
        .maybeSingle();

      if (error || !link) {
        return NextResponse.json(
          { error: "Select a verified, enabled account." },
          { status: 400 }
        );
      }

      const { data: staff, error: staffError } = await db
        .from("user_roles")
        .select("role")
        .eq("user_id", link.user_id)
        .eq("status", "active")
        .in("role", ["admin", "agent"])
        .limit(1);

      if (staffError || !staff?.length) {
        return NextResponse.json(
          { error: "Recipient is not active staff." },
          { status: 400 }
        );
      }

      recipientId = link.lark_open_id;
    } else {
      const { data: group, error } = await db
        .from("lark_chat_links")
        .select("chat_id")
        .eq("chat_id", targetId)
        .eq("enabled", true)
        .maybeSingle();

      if (error || !group) {
        return NextResponse.json(
          { error: "Select a verified, enabled group." },
          { status: 400 }
        );
      }

      recipientId = group.chat_id;
    }

    const title = "Royals Bloodline Integration Test";
    const message = [
      "The Royals Bloodline Assistant is connected!",
      "",
      "This is a test notification from the website.",
      "No action is required.",
    ].join("\n");

    const id = randomUUID();

    const { error: insertError } = await db
      .from("lark_notification_queue")
      .insert({
        id,
        notification_type: "test",
        recipient_type: recipientType,
        recipient_id: recipientId,
        title,
        message,
        dedupe_key: `test:${id}`,
        status: "processing",
        processing_started_at: new Date().toISOString(),
        attempts: 1,
        max_attempts: 1,
      });

    if (insertError) throw insertError;

    let result;

    try {
      result = await sendLarkMessage({
        receiveId: recipientId,
        receiveIdType: recipientType,
        text: `${title}\n\n${message}`,
        dedupeKey: id,
      });
    } catch (error) {
      const reason = error instanceof Error
        ? error.message
        : "Lark test delivery failed.";

      const { error: logError } = await db
        .from("lark_notification_queue")
        .update({
          status: "failed",
          processing_started_at: null,
          last_error: reason,
        })
        .eq("id", id);

      return NextResponse.json({
        success: false,
        error: reason,
        historyRecorded: !logError,
      }, { status: 502 });
    }

    const { error: saveError } = await db
      .from("lark_notification_queue")
      .update({
        status: "sent",
        sent_at: new Date().toISOString(),
        processing_started_at: null,
        lark_message_id: result.messageId,
        last_error: null,
      })
      .eq("id", id);

    return NextResponse.json({
      success: true,
      message: saveError
        ? "Lark accepted the message, but history recording failed. Do not resend without checking Lark."
        : "Lark accepted the test message.",
      historyRecorded: !saveError,
    });

  } catch {
    return NextResponse.json(
      { error: "Could not complete the Lark message test." },
      { status: 500 }
    );
  }
}
