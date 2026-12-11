import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { closeExpiredAcademyClass } from "@/app/lib/academy/closeClassroom";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.ACADEMY_CRON_SECRET;

  if (!secret) return false;

  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(
    request.headers.get("authorization") ?? ""
  );

  return (
    expected.length === received.length &&
    timingSafeEqual(expected, received)
  );
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401 }
    );
  }

  if (
    !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
    process.env.ACADEMY_FINALIZATION_ENABLED !== "true"
  ) {
    return NextResponse.json({
      success: true,
      enabled: false,
      message: "Academy finalization is disabled.",
    });
  }

  const production = process.env.VERCEL_ENV === "production";
  const testClassId = process.env.ACADEMY_TEST_CLASS_ID;

  if (
    !production && (!testClassId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      testClassId
    ))
  ) {
    return NextResponse.json(
      { error: "A designated test class is required." },
      { status: 403 }
    );
  }

  try {
    const admin = createAdminClient();

    const cutoff = new Date(
      Date.now() - 6 * 60 * 1000
    ).toISOString();

    const releaseDate = "2026-12-11T19:52:00Z";

    let query = admin
      .from("academy_classes")
      .select("id,title,status,ends_at,actual_ended_at,room_closed_at")
      .in("status", ["published", "live", "completed"])
      .is("finalized_at", null)
      .lte("ends_at", new Date().toISOString());

    if (production) {
      query = query
        .gte("created_at", releaseDate)
        .in("visibility", ["network", "agency"]);
    } else {
      query = query.eq("id", testClassId!);
    }

    const { data: candidates, error } = await query
      .order("ends_at", { ascending: true })
      .limit(3);

    if (error) throw error;

    const classes = [];
    const closure = [];

    for (const item of candidates ?? []) {
      try {
        const result = await closeExpiredAcademyClass(item.id);

        closure.push({
          classId: item.id,
          status: result.status,
        });

        if (
          result.status === "closure_reconfirmed" &&
          item.room_closed_at &&
          item.actual_ended_at &&
          Date.parse(item.room_closed_at) <= Date.parse(cutoff)
        ) {
          classes.push(item);
        }
      } catch (error) {
        console.error("CLASSROOM CLOSURE FAILED:", item.id, error);
        closure.push({
          classId: item.id,
          status: "failed",
        });
      }
    }

    const results = [];

    for (const item of classes ?? []) {
      const { data, error: finalizeError } =
        await admin.rpc("academy_finalize_class", {
          p_class_id: item.id,
        });

      if (finalizeError) {
        console.error(
          "ACADEMY FINALIZATION BLOCKED:",
          item.id,
          finalizeError
        );

        results.push({
          classId: item.id,
          success: false,
          status: "blocked",
        });

        continue;
      }

      results.push({
        classId: item.id,
        success: true,
        result: data,
      });
    }

    return NextResponse.json(
      {
        success: results.every(item => item.success),
        enabled: true,
        closure,
        processed: results.length,
        results,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );

  } catch (error) {
    console.error("ACADEMY CRON ERROR:", error);

    return NextResponse.json(
      { error: "Academy finalization failed." },
      { status: 500 }
    );
  }
}
