import { NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";
import { getFlyerAccess } from "@/app/lib/flyers/auth";
import { generateMatchFlyer } from "@/app/lib/flyers/generate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const authorizedCron = [
      process.env.FLYER_CRON_SECRET,
      process.env.NOTIFICATION_CRON_SECRET,
      process.env.CRON_SECRET
    ].some(secret =>
      Boolean(
        secret &&
        request.headers.get("authorization") === `Bearer ${secret}`
      )
    );

    if (!authorizedCron) {
      const access = await getFlyerAccess(request);

      if (!access || access.role.role !== "admin") {
        return NextResponse.json(
          { error: "Forbidden." },
          { status: 403 }
        );
      }
    }

    const db = createAdminClient();

    const { data: jobs, error } = await db.rpc(
      "crownlink_pending_flyers",
      { p_limit: 3 }
    );

    if (error) throw error;

    let completed = 0;
    let failed = 0;
    let skipped = 0;

    for (const job of jobs ?? []) {
      try {
        const { data: match, error: matchError } = await db
          .from("crownlink_matches")
          .select("event_id,status")
          .eq("id", job.match_id)
          .maybeSingle();

        if (matchError) throw matchError;

        if (!match || match.status !== "approved") {
          skipped++;
          continue;
        }

        const settings = await db
          .from("crownlink_flyer_event_settings")
          .select("auto_generate")
          .eq("event_id", match.event_id)
          .maybeSingle();

        if (settings.error) throw settings.error;

        if (!settings.data?.auto_generate) {
          skipped++;
          continue;
        }

        await generateMatchFlyer(job.match_id);
        completed++;
      } catch (error) {
        failed++;
        console.error(
          "FLYER BACKGROUND PROCESS:",
          job.match_id,
          error
        );
      }
    }

    return NextResponse.json({
      success: true,
      selected: jobs?.length ?? 0,
      completed,
      failed,
      skipped
    });

  } catch (error) {
    console.error("FLYER PROCESSOR:", error);

    return NextResponse.json(
      { error: "Unable to process flyers." },
      { status: 500 }
    );
  }
}
