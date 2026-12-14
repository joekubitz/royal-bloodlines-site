import "server-only";

import { providerRequest } from "./execution";

const MAX_FILE_BYTES = 4 * 1024 * 1024;

function assertId(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error("Invalid workspace identifier");
  }
}

export async function createBackstageWorkspace(taskId: string) {
  assertId(taskId);

  const workspace = await providerRequest(
    "v4/workspaces",
    "POST",
    {
      name: `royals-backstage-${taskId}`
    }
  );

  assertId(workspace.id);

  if (workspace.archived !== false) {
    throw new Error("Workspace is unavailable");
  }

  return workspace.id as string;
}

export async function downloadBackstageWorkspaceReport(
  workspaceId: string
) {
  assertId(workspaceId);

  const result = await providerRequest(
    `v4/workspaces/${workspaceId}/files?limit=100&includeUrls=true`
  );

  if (
    !Array.isArray(result.files) ||
    result.hasMore ||
    result.nextCursor
  ) {
    throw new Error("Unexpected workspace file listing");
  }

  const spreadsheets = result.files.filter(
    (file: { path?: string }) =>
      typeof file.path === "string" &&
      /\.xlsx$/i.test(file.path)
  );

  if (spreadsheets.length !== 1) {
    throw new Error(
      "Exactly one exported Excel report is required"
    );
  }

  const file = spreadsheets[0];

  if (
    !Number.isSafeInteger(file.size) ||
    file.size < 1 ||
    file.size > MAX_FILE_BYTES ||
    typeof file.url !== "string"
  ) {
    throw new Error("Invalid spreadsheet metadata");
  }

  const url = new URL(file.url);

  const allowedHosts = (
    process.env.BROWSER_USE_FILE_DOWNLOAD_HOSTS ?? ""
  )
    .split(",")
    .map(host => host.trim().toLowerCase())
    .filter(Boolean);

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !allowedHosts.includes(url.hostname.toLowerCase())
  ) {
    throw new Error("Unapproved file download host");
  }

  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20000)
  });

  if (!response.ok || !response.body) {
    throw new Error("Spreadsheet download failed");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      bytes += value.byteLength;

      if (bytes > MAX_FILE_BYTES || bytes > file.size) {
        throw new Error("Spreadsheet exceeds expected size");
      }

      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }

  const buffer = Buffer.concat(chunks);

  if (
    buffer.length !== file.size ||
    buffer.length < 4 ||
    buffer.readUInt32LE(0) !== 0x04034b50
  ) {
    throw new Error("Invalid Excel file");
  }

  return {
    buffer,
    filename: file.path.split("/").pop()!,
    size: buffer.length
  };
}

export async function archiveBackstageWorkspace(
  workspaceId: string
) {
  assertId(workspaceId);

  const key = process.env.BROWSER_USE_API_KEY;

  if (!key) {
    throw new Error("Browser Use API key unavailable");
  }

  const response = await fetch(
    `https://api.browser-use.com/api/v4/workspaces/${workspaceId}`,
    {
      method: "DELETE",
      headers: {
        "X-Browser-Use-API-Key": key
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000)
    }
  );

  if (response.status !== 204) {
    throw new Error("Workspace archive failed");
  }
}
