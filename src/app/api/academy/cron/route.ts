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
    process.env.VERCEL_ENV !== "preview" ||
    process.env.ACADEMY_FINALIZATION_ENABLED !== "true"
  ) {
    return NextResponse.json({
      success: true,
      enabled: false,
      message: "Academy finalization is disabled.",
    });
  }

  const testClassId = process.env.ACADEMY_TEST_CLASS_ID;

  if (
    !testClassId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      testClassId
    )
  ) {
    return NextResponse.json(
      { error: "A designated test class is required." },
      { status: 403 }
    );
  }

  try {
    const admin = createAdminClient();

    const closure = await closeExpiredAcademyClass(testClassId);

    if (closure.status !== "closure_reconfirmed") {
      return NextResponse.json(
        {
          success: true,
          enabled: true,
          closure,
          processed: 0,
          results: [],
        },
        {
          headers: {
            "Cache-Control": "private, no-store",
          },
        }
      );
    }

    const cutoff = new Date(
      Date.now() - 6 * 60 * 1000
    ).toISOString();

    const { data: classes, error } = await admin
      .from("academy_classes")
      .select("id,title,room_closed_at,actual_ended_at")
      .eq("id", testClassId)
      .eq("status", "completed")
      .is("finalized_at", null)
      .not("actual_ended_at", "is", null)
      .lte("room_closed_at", cutoff);

    if (error) throw error;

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
