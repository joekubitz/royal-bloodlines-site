import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import { sendMobilePush } from "@/app/lib/mobile-push";


type NotificationQueueJob = {
  id: string;
  user_id: string;
  match_id: string | null;
  notification_type: string;
  title: string;
  message: string;
  href: string | null;
  notification_id: string | null;
  send_website: boolean;
  send_ios: boolean;
  website_sent_at: string | null;
  ios_sent_at: string | null;
  attempts: number;
  dedupe_key: string;
  match_revision: string | null;
  expires_at: string | null;
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const db = createAdminClient();

    const authorizedCron = [
      process.env.NOTIFICATION_CRON_SECRET,
      process.env.CRON_SECRET,
    ].some(secret =>
      Boolean(
        secret &&
        request.headers.get("authorization") === `Bearer ${secret}`
      )
    );

    if (!authorizedCron) {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        return NextResponse.json(
          { error: "Unauthorized" },
          { status: 401 }
        );
      }

      const { data: roles } = await db
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .eq("status", "active")
        .limit(1);

      if (!roles?.length) {
        return NextResponse.json(
          { error: "Forbidden" },
          { status: 403 }
        );
      }
    }

    const { error: recoveryError } = await db.rpc(
      "crownlink_recover_notification_queue"
    );

    if (recoveryError) throw recoveryError;

    const { data: jobs, error: claimError } = await db.rpc(
      "crownlink_claim_notification_queue",
      { p_limit: 5 }
    );

    if (claimError) throw claimError;

    let completed = 0;
    let failed = 0;
    let retried = 0;

    await Promise.all((jobs ?? []).map(async (job: NotificationQueueJob) => {
      try {
        const { data: roles, error: roleError } = await db
          .from("user_roles")
          .select("role")
          .eq("user_id", job.user_id)
          .eq("status", "active")
          .limit(1);

        if (roleError) throw roleError;
        if (!roles?.length) {
          throw new Error("Recipient account is not active.");
        }

        // Validate battle status before delivering notifications.
        if (job.match_id) {
          const { data: match, error: matchError } = await db
            .from("crownlink_matches")
            .select("id, status, creator_one_id, creator_two_id, event_date_id, schedule_slot_id")
            .eq("id", job.match_id)
            .maybeSingle();

          if (matchError) throw matchError;

          const isParticipant = Boolean(
            match &&
            (
              match.creator_one_id === job.user_id ||
              match.creator_two_id === job.user_id
            )
          );

          const valid = Boolean(
            match &&
            isParticipant &&
            (
              job.notification_type === "battle_cancelled"
                ? match.status === "cancelled"
                : match.status === "approved"
            )
          );

          const currentRevision = match
            ? [
                match.creator_one_id,
                match.creator_two_id,
                match.event_date_id,
                match.schedule_slot_id,
              ].join(":")
            : null;

          const revisionChanged = Boolean(
            job.match_revision &&
            job.match_revision !== currentRevision
          );

          const expired = Boolean(
            job.expires_at &&
            new Date(job.expires_at).getTime() <= Date.now()
          );

          let reminderInvalid = false;

          if (
            valid &&
            match &&
            job.notification_type === "battle_1_hour"
          ) {
            const { data: eventDate, error: dateError } = await db
              .from("crownlink_event_dates")
              .select("event_date")
              .eq("id", match.event_date_id)
              .maybeSingle();

            const { data: slot, error: slotError } = await db
              .from("crownlink_schedule_slots")
              .select("slot_time")
              .eq("id", match.schedule_slot_id)
              .maybeSingle();

            if (dateError) throw dateError;
            if (slotError) throw slotError;

            const expectedRevision = [
              eventDate?.event_date,
              slot?.slot_time,
            ].join(":");

            reminderInvalid =
              !eventDate ||
              !slot ||
              !job.dedupe_key.endsWith(":" + expectedRevision);
          }

          if (!valid || revisionChanged || expired || reminderInvalid) {
            const { error: skipError } = await db
              .from("crownlink_notification_queue")
              .update({
                status: "completed",
                processed_at: new Date().toISOString(),
                processing_started_at: null,
                last_error: expired
                  ? "Skipped expired battle notification."
                  : revisionChanged
                    ? "Skipped changed battle revision."
                    : "Skipped outdated battle notification.",
              })
              .eq("id", job.id);

            if (skipError) throw skipError;

            completed++;
            return;
          }
        }

        let notificationId = job.notification_id;

        // Create the website notification only once.
        if (job.send_website && !job.website_sent_at) {
          const { error: insertError } = await db
            .from("crownlink_notifications")
            .upsert({
              queue_id: job.id,
              user_id: job.user_id,
              type: job.notification_type,
              title: job.title,
              message: job.message,
              href: job.href,
              is_read: false,
            }, {
              onConflict: "queue_id",
              ignoreDuplicates: true,
            });

          if (insertError) throw insertError;

          const { data: notification, error: lookupError } =
            await db
              .from("crownlink_notifications")
              .select("id")
              .eq("queue_id", job.id)
              .single();

          if (lookupError) throw lookupError;

          notificationId = notification.id;

          const { error: updateError } = await db
            .from("crownlink_notification_queue")
            .update({
              notification_id: notificationId,
              website_sent_at: new Date().toISOString(),
            })
            .eq("id", job.id);

          if (updateError) throw updateError;
        }

        // Deliver to registered mobile devices.
        if (job.send_ios && !job.ios_sent_at) {
          const { data: devices, error: deviceError } = await db
            .from("push_device_tokens")
            .select("id, token, apns_environment")
            .eq("user_id", job.user_id)
            .eq("enabled", true)
            .or(
              process.env.ROYALS_ANDROID_PUSH_ENABLED === "true" &&
              process.env.VERCEL_ENV === "production"
                ? "and(platform.eq.ios,apns_environment.in.(sandbox,production)),platform.eq.android"
                : "and(platform.eq.ios,apns_environment.in.(sandbox,production))"
            );

          if (deviceError) throw deviceError;

          const deviceList = devices ?? [];

          // Limit processing time per invocation.
          let attemptedThisRun = 0;

          for (const device of deviceList) {
            const { data: delivery, error: deliveryError } =
              await db
                .from("crownlink_notification_deliveries")
                .select("*")
                .eq("queue_id", job.id)
                .eq("device_id", device.id)
                .maybeSingle();

            if (deliveryError) throw deliveryError;

            if (delivery?.status === "sent" ||
                delivery?.status === "skipped") continue;

            if (attemptedThisRun >= 2) break;
            attemptedThisRun++;

            const attempts = (delivery?.attempts ?? 0) + 1;

            const { error: reserveError } = await db
              .from("crownlink_notification_deliveries")
              .upsert({
                queue_id: job.id,
                device_id: device.id,
                status: "processing",
                attempts,
              }, {
                onConflict: "queue_id,device_id",
              });

            if (reserveError) throw reserveError;

            try {
              // Recheck device ownership before sending.
              const { data: current, error: currentError } =
                await db
                  .from("push_device_tokens")
                  .select("token, platform, apns_environment")
                  .eq("id", device.id)
                  .eq("user_id", job.user_id)
                  .eq("enabled", true)
            .or(
              process.env.ROYALS_ANDROID_PUSH_ENABLED === "true" &&
              process.env.VERCEL_ENV === "production"
                ? "and(platform.eq.ios,apns_environment.in.(sandbox,production)),platform.eq.android"
                : "and(platform.eq.ios,apns_environment.in.(sandbox,production))"
            )
                  .maybeSingle();

              if (currentError) throw currentError;

              if (!current) {
                const { error } = await db
                  .from("crownlink_notification_deliveries")
                  .update({ status: "skipped" })
                  .eq("queue_id", job.id)
                  .eq("device_id", device.id);

                if (error) throw error;
                continue;
              }

              const result = await sendMobilePush(current.platform, {
                token: current.token,
                title: job.title,
                body: job.message,
                href: job.href || undefined,
                type: job.notification_type,
                notificationId: notificationId || undefined,
                environment:
                  current.apns_environment === "sandbox"
                    ? "sandbox"
                    : "production",
              });

              if (!result.success) {
                throw new Error("Mobile push was not accepted.");
              }

              const { error: sentError } = await db
                .from("crownlink_notification_deliveries")
                .update({
                  status: "sent",
                  sent_at: new Date().toISOString(),
                  apns_id: result.apnsId,
                  last_error: null,
                })
                .eq("queue_id", job.id)
                .eq("device_id", device.id);

              if (sentError) throw sentError;

            } catch {
              const { error } = await db
                .from("crownlink_notification_deliveries")
                .update({
                  status: "failed",
                  last_error: "Push delivery or recording failed.",
                })
                .eq("queue_id", job.id)
                .eq("device_id", device.id);

              if (error) throw error;
            }
          }

          const { data: deliveries, error: summaryError } = await db
            .from("crownlink_notification_deliveries")
            .select("device_id, status")
            .eq("queue_id", job.id);

          if (summaryError) throw summaryError;

          const records = deliveries ?? [];

          const sent = records.filter(
            d => d.status === "sent"
          ).length;

          const failures = records.filter(
            d => d.status === "failed"
          ).length;

          const remaining = deviceList.some(device =>
            !records.some(d =>
              d.device_id === device.id &&
              ["sent", "skipped"].includes(d.status)
            )
          );

          const { error: countError } = await db
            .from("crownlink_notification_queue")
            .update({
              ios_sent_count: sent,
              ios_failed_count: failures,
            })
            .eq("id", job.id);

          if (countError) throw countError;

          if (remaining) {
            throw new Error("Mobile device deliveries remain.");
          }

          if (sent > 0) {
            const { error } = await db
              .from("crownlink_notification_queue")
              .update({
                ios_sent_at: new Date().toISOString(),
              })
              .eq("id", job.id);

            if (error) throw error;
          }
        }

        const { error: completeError } = await db
          .from("crownlink_notification_queue")
          .update({
            status: "completed",
            processed_at: new Date().toISOString(),
            processing_started_at: null,
            last_error: null,
          })
          .eq("id", job.id);

        if (completeError) throw completeError;

        completed++;

      } catch (error) {
        const exhausted = job.attempts >= 5;

        const { error: retryError } = await db
          .from("crownlink_notification_queue")
          .update({
            status: exhausted ? "failed" : "pending",
            processing_started_at: null,
            next_attempt_at: new Date(
              Date.now() + 60_000 * job.attempts
            ).toISOString(),
            last_error: error instanceof Error
              ? error.message
              : "Queue processing failed.",
          })
          .eq("id", job.id);

        if (retryError) throw retryError;

        if (exhausted) failed++;
        else retried++;
      }
    }));

    return NextResponse.json({
      success: true,
      claimed: jobs?.length ?? 0,
      completed,
      failed,
      retried,
    });

  } catch (error) {
    console.error("NOTIFICATION QUEUE ERROR:", error);

    return NextResponse.json(
      { error: "Queue processing failed." },
      { status: 500 }
    );
  }
}
