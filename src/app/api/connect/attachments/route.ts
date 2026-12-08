import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const bucket = "royals-connect-attachments";

function isUUID(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(value);
}

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

async function authenticate(request: NextRequest) {
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.ROYALS_CONNECT_ENABLED !== "true" ||
    process.env.ROYALS_CONNECT_ATTACHMENTS_ENABLED !== "true"
  ) return null;

  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) return null;

  const db = createAdminClient();

  const { data, error } = await db.auth.getUser(token);

  if (error || !data.user) return null;

  const allowed = new Set(
    (process.env.ROYALS_CONNECT_TEST_USER_IDS ?? "")
      .split(",")
      .map(id => id.trim().toLowerCase())
      .filter(isUUID)
  );

  if (!allowed.has(data.user.id.toLowerCase())) {
    return null;
  }

  const { data: tester, error: testerError } = await db.rpc(
    "royals_connect_is_tester",
    { p_user_id: data.user.id }
  );

  if (testerError || tester !== true) return null;

  const { data: config, error: configError } = await db
    .from("royals_connect_attachment_config")
    .select("enabled")
    .eq("id", true)
    .maybeSingle();

  if (configError || config?.enabled !== true) {
    return null;
  }

  return {
    db,
    actorId: data.user.id,
  };
}

function failure(error: unknown) {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error
      ? String(error.code)
      : "";

  switch (code) {
    case "42501":
      return respond({ error: "Access denied." }, 403);
    case "22023":
      return respond({ error: "Invalid attachment or storage limit exceeded." }, 400);
    case "23505":
      return respond({ error: "Attachment conflict." }, 409);
    case "P4290":
      return respond({ error: "Too many requests." }, 429);
    default:
      return respond({ error: "Attachment operation failed." }, 500);
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticate(request);

    if (!auth) {
      return respond({ error: "Forbidden" }, 403);
    }

    const { db, actorId } = auth;

    const operation = request.nextUrl.searchParams
      .get("operation");

    if (operation === "usage") {
      const { data, error } = await db.rpc(
        "royals_connect_storage_usage",
        { p_user_id: actorId }
      );

      if (error) throw error;

      return respond({
        success: true,
        usage: data,
      });
    }

    if (operation === "download") {
      const attachmentId = request.nextUrl.searchParams
        .get("attachmentId");

      if (!isUUID(attachmentId)) {
        return respond({ error: "Invalid attachment." }, 400);
      }

      const { data, error } = await db.rpc(
        "royals_connect_authorize_download",
        {
          p_actor_id: actorId,
          p_attachment_id: attachmentId,
        }
      );

      if (error) throw error;

      if (
        !data?.storage_path ||
        !data.storage_path.startsWith("preview/")
      ) {
        return respond({ error: "Attachment unavailable." }, 404);
      }

      const { data: signed, error: signError } =
        await db.storage
          .from(bucket)
          .createSignedUrl(
            data.storage_path,
            60,
            { download: data.file_name }
          );

      if (signError || !signed?.signedUrl) {
        return respond({ error: "Download unavailable." }, 500);
      }

      return respond({
        success: true,
        attachment: {
          id: data.id,
          file_name: data.file_name,
          content_type: data.content_type,
          file_size: data.file_size,
        },
        download_url: signed.signedUrl,
        expires_in: 60,
      });
    }

    return respond({ error: "Invalid operation." }, 400);

  } catch (error) {
    return failure(error);
  }
}


function validFileContent(
  bytes: Uint8Array,
  contentType: string
): boolean {

  if (bytes.length === 0 || bytes.length > 26214400) {
    return false;
  }

  switch (contentType) {

    case "image/jpeg":
      return bytes.length >= 4 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff &&
        bytes[bytes.length - 2] === 0xff &&
        bytes[bytes.length - 1] === 0xd9;

    case "image/png":
      return bytes.length >= 24 &&
        [137, 80, 78, 71, 13, 10, 26, 10]
          .every((value, index) => bytes[index] === value);

    case "application/pdf":
      return bytes.length >= 8 &&
        Buffer.from(bytes.subarray(0, 5))
          .toString("ascii") === "%PDF-";

    case "text/plain":
      try {
        const text = new TextDecoder(
          "utf-8",
          { fatal: true }
        ).decode(bytes);

        return !text.includes("\u0000");
      } catch {
        return false;
      }

    default:
      return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticate(request);

    if (
      !auth ||
      process.env.ROYALS_CONNECT_WRITES_ENABLED !== "true"
    ) {
      return respond({ error: "Forbidden" }, 403);
    }

    const { db, actorId } = auth;
    const body = await request.json();

    if (body.action === "reserve") {
      if (
        !isUUID(body.conversationId) ||
        typeof body.fileName !== "string" ||
        body.fileName.length > 180 ||
        typeof body.contentType !== "string" ||
        !Number.isSafeInteger(body.fileSize) ||
        body.fileSize <= 0 ||
        body.fileSize > 26214400
      ) {
        return respond({ error: "Invalid file." }, 400);
      }

      const { data, error } = await db.rpc(
        "royals_connect_reserve_upload",
        {
          p_actor_id: actorId,
          p_conversation_id: body.conversationId,
          p_file_name: body.fileName,
          p_content_type: body.contentType,
          p_file_size: body.fileSize,
        }
      );

      if (error) throw error;

      const { data: signed, error: signError } =
        await db.storage
          .from(bucket)
          .createSignedUploadUrl(
            data.storage_path,
            { upsert: false }
          );

      if (signError || !signed?.signedUrl) {
        return respond({ error: "Upload unavailable." }, 500);
      }

      return respond({
        success: true,
        upload_id: data.id,
        upload_url: signed.signedUrl,
        upload_token: signed.token,
        storage_path: data.storage_path,
      });
    }

    if (body.action === "complete") {
      if (!isUUID(body.uploadId)) {
        return respond({ error: "Invalid upload." }, 400);
      }


      const { data: pending, error: pendingError } = await db
        .from("royals_connect_pending_uploads")
        .select("storage_path,file_size,content_type,expires_at,status")
        .eq("id", body.uploadId)
        .eq("user_id", actorId)
        .in("status", ["pending", "uploaded"])
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();

      if (pendingError) throw pendingError;

      if (
        !pending ||
        !pending.storage_path.startsWith(`preview/${actorId}/`)
      ) {
        return respond({ error: "Upload unavailable." }, 403);
      }

      const { data: file, error: fileError } = await db.storage
        .from(bucket)
        .download(pending.storage_path);

      if (fileError || !file) {
        return respond({ error: "File unavailable." }, 400);
      }

      if (
        file.size !== Number(pending.file_size) ||
        file.size > 26214400 ||
        !validFileContent(
          new Uint8Array(await file.arrayBuffer()),
          pending.content_type
        )
      ) {
        return respond({
          error: "File content does not match its declared format.",
        }, 400);
      }

      const { data, error } = await db.rpc(
        "royals_connect_complete_upload",
        {
          p_actor_id: actorId,
          p_upload_id: body.uploadId,
        }
      );

      if (error) throw error;

      return respond({ success: data === true });
    }

    if (body.action === "send") {
      if (
        !isUUID(body.conversationId) ||
        !isUUID(body.clientMessageId) ||
        typeof body.message !== "string" ||
        body.message.length > 10000 ||
        !Array.isArray(body.uploadIds) ||
        body.uploadIds.length < 1 ||
        body.uploadIds.length > 5 ||
        !body.uploadIds.every(isUUID) ||
        (
          body.replyToId != null &&
          !isUUID(body.replyToId)
        )
      ) {
        return respond({ error: "Invalid message." }, 400);
      }

      const { data: valid, error: validationError } =
        await db.rpc(
          "royals_connect_validate_attachment_batch",
          {
            p_actor_id: actorId,
            p_conversation_id: body.conversationId,
            p_upload_ids: body.uploadIds,
          }
        );

      if (validationError) throw validationError;

      if (valid !== true) {
        return respond({ error: "Attachment unavailable." }, 400);
      }

      const { data, error } = await db.rpc(
        "royals_connect_preview_send_attachments",
        {
          p_actor_id: actorId,
          p_conversation_id: body.conversationId,
          p_client_message_id: body.clientMessageId,
          p_body: body.message,
          p_upload_ids: body.uploadIds,
          p_reply_to_id: body.replyToId ?? null,
        }
      );

      if (error) throw error;

      return respond({
        success: true,
        message: data,
      });
    }

    return respond({ error: "Invalid action." }, 400);

  } catch (error) {
    return failure(error);
  }
}
