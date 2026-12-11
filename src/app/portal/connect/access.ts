import "server-only";
import { createAdminClient } from "@/app/supabase/admin";

export async function hasConnectAccess(userId: string) {
  const preview = process.env.VERCEL_ENV === "preview";
  const enabled = process.env.ROYALS_CONNECT_ENABLED === "true";

  const allowed = new Set(
    (process.env.ROYALS_CONNECT_TEST_USER_IDS ?? "")
      .split(",")
      .map(id => id.trim().toLowerCase())
      .filter(Boolean)
  );

  const allowlisted = allowed.has(userId.toLowerCase());

  console.info("[CONNECT ACCESS]", {
    environment: process.env.VERCEL_ENV ?? "missing",
    preview,
    enabled,
    testerCount: allowed.size,
    allowlisted,
    supabaseUrlConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    secretKeyConfigured: Boolean(process.env.SUPABASE_SECRET_KEY),
  });

  if (!preview || !enabled || !allowlisted) return false;

  try {
    const db = createAdminClient();

    const { data, error } = await db.rpc(
      "royals_connect_is_tester",
      { p_user_id: userId }
    );

    console.info("[CONNECT DATABASE]", {
      authorized: data === true,
      errorCode: error?.code ?? null,
    });

    return !error && data === true;
  } catch {
    console.error("[CONNECT DATABASE] Client or RPC failure");
    return false;
  }
}
