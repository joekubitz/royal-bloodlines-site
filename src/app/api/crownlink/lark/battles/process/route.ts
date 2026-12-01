import { processLarkEventAnnouncements } from "@/app/lib/lark/event-processor";
import { processLarkDailyBattleSummaries } from "@/app/lib/lark/battle-summary-scheduler";
import { processLarkBattleReminders } from "@/app/lib/lark/battle-reminders";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { processLarkBattleChanges } from "@/app/lib/lark/battle-processor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const provided = Buffer.from(
    request.headers.get("authorization") ?? ""
  );

  const authorized = [
    process.env.NOTIFICATION_CRON_SECRET,
    process.env.CRON_SECRET,
  ].some(secret => {
    if (!secret) return false;

    const expected = Buffer.from(`Bearer ${secret}`);

    return (
      provided.length === expected.length &&
      timingSafeEqual(provided, expected)
    );
  });

  if (!authorized) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const db = createAdminClient();
  const lockName = "battle_scheduling";
  const ownerToken = randomUUID();

  let locked = false;

  try {
    const { data: settings, error: settingsError } =
      await db
        .from("lark_integration_settings")
        .select("enabled")
        .eq("feature_key", "battle_scheduling")
        .single();

    if (settingsError) throw settingsError;

    if (!settings.enabled) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: "Battle scheduling is disabled.",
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
        reason: "Another battle processor is running.",
      });
    }

    locked = true;

    const reminders = await processLarkBattleReminders();
    const summary = await processLarkBattleChanges();
    const dailySummaries = await processLarkDailyBattleSummaries();
    const eventAnnouncements = await processLarkEventAnnouncements();

    return NextResponse.json({
      success: true,
      ...summary,
      reminders,
      dailySummaries,
      eventAnnouncements,
    });

  } catch (error) {
    console.error(
      "LARK BATTLE SCHEDULER ERROR:",
      error
    );

    return NextResponse.json(
      { error: "Battle processing failed." },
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
          "LARK BATTLE LOCK RELEASE ERROR:",
          error
        );
      }
    }
  }
}
