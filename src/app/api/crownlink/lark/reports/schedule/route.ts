import { NextRequest, NextResponse } from "next/server";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import {
  generateScheduledAgentReports,
} from "@/app/lib/lark/report-scheduler";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const lockName = "agent_performance_reports";

function authorized(request: NextRequest) {
  const secret =
    process.env.NOTIFICATION_CRON_SECRET ||
    process.env.CRON_SECRET;

  if (!secret) return false;

  const received = Buffer.from(
    request.headers.get("authorization") || ""
  );

  const expected = Buffer.from(
    `Bearer ${secret}`
  );

  return (
    received.length === expected.length &&
    timingSafeEqual(received, expected)
  );
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401 }
    );
  }

  const db = createAdminClient();
  const ownerToken = randomUUID();

  let acquired = false;

  try {
    const { data: settings, error: settingsError } =
      await db
        .from("lark_integration_settings")
        .select("enabled")
        .eq("feature_key", lockName)
        .single();

    if (settingsError) throw settingsError;

    if (!settings?.enabled) {
      return NextResponse.json({
        success: true,
        enabled: false,
        message: "Agent performance reports are disabled.",
      });
    }

    const { data: locked, error: lockError } =
      await db.rpc("acquire_lark_scheduler_lock", {
        p_lock_name: lockName,
        p_owner_token: ownerToken,
      });

    if (lockError) throw lockError;

    acquired = locked === true;

    if (!acquired) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: "Another scheduler instance is running.",
      });
    }

    const summary =
      await generateScheduledAgentReports();

    return NextResponse.json({
      success: true,
      ...summary,
    });

  } catch (error) {
    console.error("LARK REPORT SCHEDULER ERROR:", error);

    return NextResponse.json(
      { error: "Report scheduling failed." },
      { status: 500 }
    );

  } finally {
    if (acquired) {
      try {
        const { error } = await db.rpc(
          "release_lark_scheduler_lock",
          {
            p_lock_name: lockName,
            p_owner_token: ownerToken,
          }
        );

        if (error) {
          console.error(
            "LARK SCHEDULER LOCK RELEASE ERROR:",
            error
          );
        }
      } catch (error) {
        console.error(
          "LARK SCHEDULER LOCK RELEASE ERROR:",
          error
        );
      }
    }
  }
}
