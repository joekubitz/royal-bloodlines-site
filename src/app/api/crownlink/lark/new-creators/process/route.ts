import { NextRequest, NextResponse } from "next/server";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { processLarkNewCreatorAlerts } from "@/app/lib/lark/new-creator-processor";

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
  const lockName = "new_creator_alerts";
  const ownerToken = randomUUID();

  let locked = false;

  try {
    const { data: settings, error: settingsError } =
      await db
        .from("lark_integration_settings")
        .select("enabled")
        .eq("feature_key", "new_creator_alerts")
        .single();

    if (settingsError) throw settingsError;

    if (!settings.enabled) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: "New Creator Alerts are disabled.",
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
        reason: "New Creator scheduler already running.",
      });
    }

    locked = true;

    const summary = await processLarkNewCreatorAlerts();

    return NextResponse.json({
      success: true,
      ...summary,
    });

  } catch (error) {
    console.error(
      "LARK NEW CREATOR ALERTS ERROR:",
      error
    );

    return NextResponse.json(
      { error: "New Creator Alerts processing failed." },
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
          "NEW CREATOR LOCK RELEASE ERROR:",
          error
        );
      }
    }
  }
}
