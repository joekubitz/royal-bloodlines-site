import { cleanupBackstageReports, cleanupBackstageWorkspaces } from "@/app/lib/ai-assistant/backstage-cleanup";
import {
  monitorBackstageFreshness,
  refreshBackstageLastSuccess
} from "@/app/lib/ai-assistant/backstage-freshness";
import { notifyBackstageOutcome } from "@/app/lib/ai-assistant/backstage-notifications";
import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { processScheduledBackstageLaunch } from "@/app/lib/ai-assistant/backstage-coordinator";
import { processBackstageExport } from "@/app/lib/ai-assistant/backstage-processing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function authorized(request: NextRequest) {
  const secret = process.env.AI_ASSISTANT_API_SECRET;
  if (!secret) return false;

  const received = request.headers.get("authorization") || "";

  const hash = (value: string) =>
    createHash("sha256").update(value).digest();

  return timingSafeEqual(
    hash(received),
    hash(`Bearer ${secret}`)
  );
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const db = createAdminClient();

  try {
    const { data: recovery, error: recoveryError } =
      await db.rpc("ai_backstage_recover_interrupted");

    if (recoveryError) {
      console.error("Backstage recovery failed", {
        code: recoveryError.code
      });
      throw new Error("Backstage recovery check failed");
    }

    if (Number(recovery?.interrupted_assignments_recovered ?? 0) > 0) {
      console.info("Backstage interrupted assignments recovered", recovery);
    }

    try {
      await refreshBackstageLastSuccess();
      await monitorBackstageFreshness();
    } catch {
      console.error("Backstage freshness maintenance failed");
    }

    const notification = await notifyBackstageOutcome();

    if (notification.status !== "no_pending_notification") {
      return NextResponse.json({
        success: true,
        operation: "notification",
        result: notification
      });
    }

    const { data: task, error } = await db
      .from("ai_assistant_tasks")
      .select("id")
      .eq("task_type", "backstage_sync")
      .eq("status", "running")
      .order("started_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error) throw error;

    if (task) {
      const result = await processBackstageExport(task.id);

      return NextResponse.json({
        success: true,
        operation: "monitor",
        result
      });
    }

    const { data: blocked, error: blockedError } = await db
      .from("ai_assistant_tasks")
      .select("id,status")
      .eq("task_type", "backstage_sync")
      .in("status", ["launching", "review_required"])
      .limit(1)
      .maybeSingle();

    if (blockedError) throw blockedError;

    if (blocked) {
      return NextResponse.json({
        success: true,
        operation: "blocked",
        taskId: blocked.id,
        status: blocked.status
      });
    }

    const result = await processScheduledBackstageLaunch();

    if (
      result.status === "disabled" ||
      result.status === "no_due_assignment"
    ) {
      const cleanup = await cleanupBackstageReports();
      const workspaceCleanup = await cleanupBackstageWorkspaces();

      return NextResponse.json({
        success: true,
        operation: "maintenance",
        result,
        cleanup,
        workspaceCleanup
      });
    }

    return NextResponse.json({
      success: true,
      operation: "scheduler",
      result
    });

  } catch (error) {
    console.error("Backstage monitor failed", {
      errorType: error instanceof Error
        ? error.name
        : "UnknownError"
    });

    return NextResponse.json(
      {
        success: false,
        error: "Backstage monitoring requires attention"
      },
      { status: 500 }
    );
  }
}
