import { getActiveConnectUsers } from "@/app/lib/connect/active-users";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";
import { sendMobilePush } from "@/app/lib/mobile-push";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type QueueJob = {
  id: string;
  message_id: string;
  conversation_id: string;
  recipient_id: string;
  attempts: number;
  processing_started_at: string;
  expires_at: string;
};

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function authorized(request: NextRequest) {
  const secret = process.env.ROYALS_CONNECT_PUSH_SECRET;

  if (!secret || secret.length < 32) return false;

  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(
    request.headers.get("authorization") ?? ""
  );

  return expected.length === actual.length &&
    timingSafeEqual(expected, actual);
}

export async function POST(request: NextRequest) {
  if (
    !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
    process.env.ROYALS_CONNECT_ENABLED !== "true" ||
    process.env.ROYALS_CONNECT_WRITES_ENABLED !== "true" ||
    process.env.ROYALS_CONNECT_PUSH_ENABLED !== "true" ||
    !authorized(request)
  ) {
    return respond({ error: "Forbidden" }, 403);
  }

  const db = createAdminClient();

  const production = process.env.VERCEL_ENV === "production";
  const environment = production ? "production" : "sandbox";

  const allowedUsers = production
    ? await getActiveConnectUsers()
    : new Set(
        (process.env.ROYALS_CONNECT_TEST_USER_IDS ?? "")
          .split(",")
          .map(id => id.trim().toLowerCase())
          .filter(Boolean)
      );

  let completed = 0;
  let skipped = 0;
  let failed = 0;
  let retried = 0;

  try {
    const { data: jobs, error: claimError } = await db.rpc(
      "royals_connect_claim_push_queue",
      { p_limit: 2 }
    );

    if (claimError) throw claimError;

    await Promise.all(
      (jobs ?? []).map(async (job: QueueJob) => {

        async function finish(
          status: string,
          reason: string | null = null
        ) {
          const { error } = await db
            .from("royals_connect_push_queue")
            .update({
              status,
              processing_started_at: null,
              processed_at: status === "pending"
                ? null
                : new Date().toISOString(),
              last_error: reason,
              next_attempt_at: new Date(
                Date.now() + 30000 * job.attempts
              ).toISOString(),
            })
            .eq("id", job.id)
            .eq("status", "processing")
            .eq(
              "processing_started_at",
              job.processing_started_at
            );

          if (error) throw error;
        }

        async function eligible() {
          if (!allowedUsers.has(
            job.recipient_id.toLowerCase()
          )) return false;

          const { data: message, error: messageError } =
            await db
              .from("royals_connect_messages")
              .select("sender_id")
              .eq("id", job.message_id)
              .eq("conversation_id", job.conversation_id)
              .maybeSingle();

          if (messageError) throw messageError;

          if (
            !message?.sender_id ||
            message.sender_id === job.recipient_id ||
            !allowedUsers.has(
              message.sender_id.toLowerCase()
            )
          ) return false;

          const { data: allowed, error } = await db.rpc(
            "royals_connect_push_eligible",
            { p_queue_id: job.id }
          );

          if (error) throw error;

          return allowed === true;
        }

        try {
          if (!(await eligible())) {
            await finish("skipped", "Recipient unavailable.");
            skipped++;
            return;
          }

          let deviceQuery = db
            .from("push_device_tokens")
            .select("id")
            .eq("user_id", job.recipient_id)
            .eq("enabled", true)
            .or(
              production &&
              process.env.ROYALS_ANDROID_PUSH_ENABLED === "true"
                ? "and(platform.eq.ios,apns_environment.eq.production),platform.eq.android"
                : `and(platform.eq.ios,apns_environment.eq.${environment})`
            );

          if (!production) {
            const { data: approved, error: approvedError } =
              await db
                .from("royals_connect_test_devices")
                .select("device_id")
                .eq("user_id", job.recipient_id);

            if (approvedError) throw approvedError;

            const deviceIds = (approved ?? []).map(
              device => device.device_id
            );

            if (!deviceIds.length) {
              await finish("skipped", "No approved test device.");
              skipped++;
              return;
            }

            deviceQuery = deviceQuery.in("id", deviceIds);
          }

          const { data: devices, error: deviceError } =
            await deviceQuery;

          if (deviceError) throw deviceError;

          let remaining = false;
          let attempted = 0;

          for (const device of devices ?? []) {
            const { data: delivery, error: lookupError } =
              await db
                .from("royals_connect_push_deliveries")
                .select("status,attempts")
                .eq("queue_id", job.id)
                .eq("device_id", device.id)
                .maybeSingle();

            if (lookupError) throw lookupError;

            if (
              delivery?.status === "sent" ||
              delivery?.status === "skipped"
            ) continue;

            if (attempted >= 2) {
              remaining = true;
              continue;
            }

            attempted++;

            if (!(await eligible())) {
              await finish("skipped", "Access changed.");
              skipped++;
              return;
            }

            if (!production) {
            const { data: approval, error: approvalError } =
              await db
                .from("royals_connect_test_devices")
                .select("device_id")
                .eq("device_id", device.id)
                .eq("user_id", job.recipient_id)
                .maybeSingle();

            if (approvalError) throw approvalError;
            if (!approval) continue;

            }

            const { data: current, error: currentError } =
              await db
                .from("push_device_tokens")
                .select("token, platform")
                .eq("id", device.id)
                .eq("user_id", job.recipient_id)
                .eq("enabled", true)
                .or(
              production &&
              process.env.ROYALS_ANDROID_PUSH_ENABLED === "true"
                ? "and(platform.eq.ios,apns_environment.eq.production),platform.eq.android"
                : `and(platform.eq.ios,apns_environment.eq.${environment})`
            )
                .maybeSingle();

            if (currentError) throw currentError;
            if (!current) continue;

            const { error: reserveError } = await db
              .from("royals_connect_push_deliveries")
              .upsert({
                queue_id: job.id,
                device_id: device.id,
                status: "processing",
                attempts: (delivery?.attempts ?? 0) + 1,
              }, {
                onConflict: "queue_id,device_id",
              });

            if (reserveError) throw reserveError;

            try {
              if (!(await eligible())) {
                await finish("skipped", "Access changed.");
                skipped++;
                return;
              }

              const result = await sendMobilePush(current.platform, {
                token: current.token,
                title: "Royals Connect",
                body: "You have a new message.",
                type: "connect_message",
                href: `/portal/connect/${job.conversation_id}`,
                environment,
                threadId: `connect-${job.conversation_id}`,
                collapseId: `connect-${job.message_id}`,
                expiration: Math.floor(
                  new Date(job.expires_at).getTime() / 1000
                ),
              });

              if (!result.success) {
                throw new Error("Push rejected.");
              }

              const { error } = await db
                .from("royals_connect_push_deliveries")
                .update({
                  status: "sent",
                  sent_at: new Date().toISOString(),
                  apns_id: result.apnsId,
                  last_error: null,
                })
                .eq("queue_id", job.id)
                .eq("device_id", device.id);

              if (error) throw error;

            } catch {
              remaining = true;

              const { error } = await db
                .from("royals_connect_push_deliveries")
                .update({
                  status: "failed",
                  last_error: "Push delivery failed.",
                })
                .eq("queue_id", job.id)
                .eq("device_id", device.id);

              if (error) throw error;
            }
          }

          if (remaining) {
            if (job.attempts >= 5) {
              await finish("failed", "Retry limit reached.");
              failed++;
            } else {
              await finish("pending", "Delivery pending.");
              retried++;
            }
          } else {
            await finish("completed");
            completed++;
          }

        } catch {
          if (job.attempts >= 5) {
            await finish("failed", "Processing failed.");
            failed++;
          } else {
            await finish("pending", "Processing retry.");
            retried++;
          }
        }
      })
    );

    return respond({
      success: true,
      claimed: jobs?.length ?? 0,
      completed,
      skipped,
      failed,
      retried,
    });

  } catch {
    return respond({
      success: false,
      error: "Connect push processing failed.",
    }, 500);
  }
}
