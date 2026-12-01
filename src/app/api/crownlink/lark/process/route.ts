import { authorizeLarkNewCreatorAlert } from "@/app/lib/lark/new-creator-authorization";
import { authorizeLarkMonitoringReport } from "@/app/lib/lark/monitoring-authorization";
import { authorizeLarkBattleNotification } from "@/app/lib/lark/battle-authorization";

import {
  authorizeLarkAnnouncement,
  authorizeLarkAgentReport,
} from "@/app/lib/lark/authorization";

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";
import { sendLarkMessage } from "@/app/lib/lark/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type LarkJob = {
  id: string;
  notification_type: string;
  recipient_type: "open_id" | "chat_id";
  recipient_id: string;
  title: string;
  message: string;
  href: string | null;
  attempts: number;
  max_attempts: number;
};

export async function POST(request: NextRequest) {
  const authorized = [
    process.env.NOTIFICATION_CRON_SECRET,
    process.env.CRON_SECRET,
  ].some(secret =>
    Boolean(
      secret &&
      request.headers.get("authorization") === `Bearer ${secret}`
    )
  );

  if (!authorized) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const db = createAdminClient();

    const { error: recoveryError } = await db.rpc(
      "recover_lark_notifications"
    );

    if (recoveryError) throw recoveryError;

    const { data: jobs, error } = await db.rpc(
      "claim_lark_notifications",
      { p_limit: 5 }
    );

    if (error) throw error;

    let sent = 0;
    let failed = 0;
    let retried = 0;
    let cancelled = 0;

    await Promise.all(
      (jobs ?? []).map(async (job: LarkJob) => {
        try {
          const { data: settings, error: settingsError } =
            await db
              .from("lark_integration_settings")
              .select("enabled")
              .eq("feature_key", job.notification_type)
              .maybeSingle();

          if (settingsError) throw settingsError;

          const table = job.recipient_type === "open_id"
            ? "lark_user_links"
            : "lark_chat_links";

          const column = job.recipient_type === "open_id"
            ? "lark_open_id"
            : "chat_id";

          const { data: recipient, error: recipientError } =
            await db
              .from(table)
              .select("*")
              .eq(column, job.recipient_id)
              .eq("enabled", true)
              .maybeSingle();

          if (recipientError) throw recipientError;

          const supportedTypes = [
            "test",
            "automated_announcements",
            "agent_performance_reports",
            "battle_scheduling",
            "creator_monitoring",
            "new_creator_alerts",
          ];

          let allowed =
            Boolean(recipient) &&
            supportedTypes.includes(job.notification_type);

          if (recipient && job.recipient_type === "open_id") {
            const { data: roles, error: roleError } = await db
              .from("user_roles")
              .select("role")
              .eq("user_id", recipient.user_id)
              .eq("status", "active")
              .in("role", ["admin", "agent"])
              .limit(1);

            if (roleError) throw roleError;
            allowed =
              allowed && Boolean(roles?.length);
          }

          if (
            allowed &&
            settings?.enabled &&
            job.notification_type === "automated_announcements"
          ) {
            allowed = await authorizeLarkAnnouncement(job);
          }

          if (
            allowed &&
            settings?.enabled &&
            job.notification_type === "agent_performance_reports"
          ) {
            allowed = await authorizeLarkAgentReport(job);
          }

          if (
            allowed &&
            settings?.enabled &&
            job.notification_type === "battle_scheduling"
          ) {
            allowed = await authorizeLarkBattleNotification(job);
          }

          if (
            allowed &&
            settings?.enabled &&
            job.notification_type === "creator_monitoring"
          ) {
            allowed = await authorizeLarkMonitoringReport(job);
          }

          if (
            allowed &&
            settings?.enabled &&
            job.notification_type === "new_creator_alerts"
          ) {
            allowed = await authorizeLarkNewCreatorAlert(job);
          }

          if (
            !allowed ||
            (job.notification_type !== "test" && !settings?.enabled)
          ) {
            const { error: cancelError } = await db
              .from("lark_notification_queue")
              .update({
                status: "cancelled",
                processing_started_at: null,
                last_error: "Feature disabled or recipient no longer authorized.",
              })
              .eq("id", job.id)
              .eq("status", "processing")
              .eq("attempts", job.attempts);

            if (cancelError) throw cancelError;

            cancelled++;
            return;
          }



          if (
            (
              job.notification_type === "battle_scheduling" &&
              !(await authorizeLarkBattleNotification(job))
            ) ||
            (
              job.notification_type === "new_creator_alerts" &&
              !(await authorizeLarkNewCreatorAlert(job))
            ) ||
            (
              job.notification_type === "creator_monitoring" &&
              !(await authorizeLarkMonitoringReport(job))
            )
          ) {
            const { error: cancelError } = await db
              .from("lark_notification_queue")
              .update({
                status: "cancelled",
                processing_started_at: null,
                last_error: "Notification information changed before delivery.",
              })
              .eq("id", job.id)
              .eq("status", "processing")
              .eq("attempts", job.attempts);

            if (cancelError) throw cancelError;

            cancelled++;
            return;
          }

          const { data: current, error: currentError } =
            await db
              .from("lark_notification_queue")
              .select("title, message, href")
              .eq("id", job.id)
              .eq("status", "processing")
              .eq("attempts", job.attempts)
              .single();

          if (currentError) throw currentError;

          const text = [
            current.title,
            "",
            current.message,
            ...(current.href?.startsWith("/") &&
                !current.href.startsWith("//")
              ? ["", `https://www.royalsbloodline.com${current.href}`]
              : []),
          ].join("\n");

          const result = await sendLarkMessage({
            receiveId: job.recipient_id,
            receiveIdType: job.recipient_type,
            text,
            dedupeKey: job.id,
          });

          const { error: saveError } = await db
            .from("lark_notification_queue")
            .update({
              status: "sent",
              sent_at: new Date().toISOString(),
              processing_started_at: null,
              lark_message_id: result.messageId,
              last_error: null,
            })
            .eq("id", job.id)
              .eq("status", "processing")
              .eq("attempts", job.attempts);

          if (saveError) throw saveError;

          sent++;
        } catch (error) {
          const exhausted =
            job.attempts >= job.max_attempts;

          const { error: retryError } = await db
            .from("lark_notification_queue")
            .update({
              status: exhausted ? "failed" : "pending",
              processing_started_at: null,
              next_attempt_at: new Date(
                Date.now() + 60000 * job.attempts
              ).toISOString(),
              last_error: error instanceof Error
                ? error.message
                : "Lark delivery failed.",
            })
            .eq("id", job.id)
              .eq("status", "processing")
              .eq("attempts", job.attempts);

          if (retryError) throw retryError;

          if (exhausted) failed++;
          else retried++;
        }
      })
    );

    return NextResponse.json({
      success: true,
      claimed: jobs?.length ?? 0,
      sent,
      failed,
      retried,
      cancelled,
    });
  } catch {
    return NextResponse.json(
      { error: "Lark queue processing failed." },
      { status: 500 }
    );
  }
}
