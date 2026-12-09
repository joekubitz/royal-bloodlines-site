import "server-only";
import { createAdminClient } from "@/app/supabase/admin";

export async function hasConnectAccess(userId: string) {
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.ROYALS_CONNECT_ENABLED !== "true"
  ) return false;

  const allowed = new Set(
    (process.env.ROYALS_CONNECT_TEST_USER_IDS ?? "")
      .split(",")
      .map(id => id.trim().toLowerCase())
      .filter(Boolean)
  );

  if (!allowed.has(userId.toLowerCase())) return false;

  try {
    const db = createAdminClient();

    const { data, error } = await db.rpc(
      "royals_connect_is_tester",
      { p_user_id: userId }
    );

    return !error && data === true;
  } catch {
    return false;
  }
}
