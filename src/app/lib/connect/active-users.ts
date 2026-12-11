import "server-only";
import { createAdminClient } from "@/app/supabase/admin";

export async function getActiveConnectUsers() {
  const db = createAdminClient();
  const allowed = new Set<string>();
  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db
      .from("user_roles")
      .select("user_id")
      .eq("status", "active")
      .in("role", ["admin", "agent", "creator"])
      .order("user_id")
      .range(offset, offset + pageSize - 1);

    if (error) throw error;

    for (const row of data ?? []) {
      allowed.add(row.user_id.toLowerCase());
    }

    if (!data || data.length < pageSize) break;
  }

  return allowed;
}
