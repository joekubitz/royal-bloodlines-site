import { NextRequest, NextResponse } from "next/server";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { processLarkCreatorMonitoring } from "@/app/lib/lark/monitoring-scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const authorization =
    request.headers.get("authorization") ?? "";

  const authorized = [
    process.env.NOTIFICATION_CRON_SECRET,
    process.env.CRON_SECRET,
  ].some(secret => {
    if (!secret) return false;

    const expected = Buffer.from(`Bearer ${secret}`);
    const actual = Buffer.from(authorization);

    return (
      expected.length === actual.length &&
      timingSafeEqual(expected, actual)
    );
  });

  if (!authorized) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const db = createAdminClient();
  const lockName = "creator_monitoring";
  const ownerToken = randomUUID();

  let locked = false;

  try {
    const { data: settings, error: settingsError } =
      await db
        .from("lark_integration_settings")
        .select("enabled")
        .eq("feature_key", "creator_monitoring")
        .single();

    if (settingsError) throw settingsError;

    if (!settings.enabled) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: "Creator Monitoring is disabled.",
      });
    }

    const { data: acquired, error: lockError } =
      await db.rpc("acquire_lark_scheduler_lock", {
        p_lock_name: lockName,
        p_owner_token: ownerToken,
      });

    if (lockError) throw lockError;

    if (acquired !== true) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: "Monitoring scheduler already running.",
      });
    }

    locked = true;

    const summary =
      await processLarkCreatorMonitoring();

    return NextResponse.json({
      success: true,
      ...summary,
    });

  } catch (error) {
    console.error(
      "LARK CREATOR MONITORING ERROR:",
      error
    );

    return NextResponse.json(
      { error: "Creator Monitoring processing failed." },
      { status: 500 }
    );

  } finally {
    if (locked) {
      const { error } = await db.rpc(
        "release_lark_scheduler_lock",
        {
          p_lock_name: lockName,
          p_owner_token: ownerToken,
        }
      );

      if (error) {
        console.error(
          "MONITORING LOCK RELEASE ERROR:",
          error
        );
      }
    }
  }
}
