import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

export async function POST(request: NextRequest) {

  const secret = process.env.ROYALS_CONNECT_CLEANUP_SECRET ?? "";

  const supplied = request.headers.get("authorization")
    ?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? "";

  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied);

  if (
    !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
    process.env.ROYALS_CONNECT_CLEANUP_ENABLED !== "true" ||
    secret.length < 32 ||
    expected.length !== actual.length ||
    !timingSafeEqual(expected, actual)
  ) {
    return respond({ success: false }, 403);
  }

  try {

    const db = createAdminClient();

    const cutoff = new Date(
      Date.now() - 3 * 60 * 60 * 1000
    ).toISOString();

    const { data: uploads, error } = await db
      .from("royals_connect_pending_uploads")
      .select("id,storage_path")
      .in("status", [
        "pending",
        "uploaded",
        "expired",
        "failed",
      ])
      .is("message_id", null)
      .lt("expires_at", cutoff)
      .order("expires_at", { ascending: true })
      .limit(20);

    if (error) throw error;

    let removed = 0;
    let failed = 0;

    for (const upload of uploads ?? []) {

      if (!upload.storage_path.startsWith("preview/")) {
        failed++;
        continue;
      }

      const { data: existing, error: checkError } = await db
        .from("royals_connect_attachments")
        .select("id")
        .eq("storage_path", upload.storage_path)
        .maybeSingle();

      if (checkError || existing) {
        failed++;
        continue;
      }

      const { error: removeError } = await db.storage
        .from("royals-connect-attachments")
        .remove([upload.storage_path]);

      if (removeError) {
        failed++;
        continue;
      }

      const { error: deleteError } = await db
        .from("royals_connect_pending_uploads")
        .delete()
        .eq("id", upload.id)
        .is("message_id", null)
        .in("status", [
          "pending",
          "uploaded",
          "expired",
          "failed",
        ])
        .lt("expires_at", cutoff);

      if (deleteError) {
        failed++;
        continue;
      }

      removed++;
    }

    return respond({
      success: failed === 0,
      examined: uploads?.length ?? 0,
      removed,
      failed,
    });

  } catch {
    return respond({ success: false }, 500);
  }
}
