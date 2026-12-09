import { createClient } from "@/app/supabase/client";

type Request = <T>(
  endpoint: string,
  body?: Record<string, unknown>
) => Promise<T>;

export const allowedTypes = [
  "image/jpeg",
  "image/png",
  "application/pdf",
  "text/plain",
];

export function validateFiles(files: File[]) {
  if (files.length > 5) {
    throw new Error("Select no more than five attachments.");
  }

  if (files.some(file =>
    !allowedTypes.includes(file.type) ||
    file.size <= 0 ||
    file.size > 25 * 1024 * 1024 ||
    file.name.length > 180
  )) {
    throw new Error(
      "Use JPG, PNG, PDF or TXT files up to 25 MB each."
    );
  }

  if (
    files.reduce((total, file) => total + file.size, 0) >
    50 * 1024 * 1024
  ) {
    throw new Error("Combined attachments cannot exceed 50 MB.");
  }
}

export async function uploadAttachment(
  request: Request,
  conversationId: string,
  file: File
): Promise<string> {
  validateFiles([file]);

  const reservation = await request<{
    upload_id: string;
    upload_token: string;
    storage_path: string;
  }>("attachments", {
    action: "reserve",
    conversationId,
    fileName: file.name,
    contentType: file.type,
    fileSize: file.size,
  });

  if (
    !reservation.storage_path.startsWith("preview/") ||
    reservation.storage_path.includes("..")
  ) {
    throw new Error("Invalid attachment destination.");
  }

  const supabase = createClient();

  const { error } = await supabase.storage
    .from("royals-connect-attachments")
    .uploadToSignedUrl(
      reservation.storage_path,
      reservation.upload_token,
      file,
      {
        contentType: file.type,
        upsert: false,
      }
    );

  if (error) {
    throw new Error("Unable to upload attachment.");
  }

  await request("attachments", {
    action: "complete",
    uploadId: reservation.upload_id,
  });

  return reservation.upload_id;
}
