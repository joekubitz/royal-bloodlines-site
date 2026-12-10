import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export async function getFlyerAccess(request: Request) {
  const db = createAdminClient();
  const authorization = request.headers.get("authorization");

  const result = authorization?.toLowerCase().startsWith("bearer ")
    ? await db.auth.getUser(authorization.slice(7).trim())
    : await (await createClient()).auth.getUser();

  const user = result.data.user;

  if (result.error || !user) return null;

  const { data: role, error } = await db
    .from("user_roles")
    .select("role,status,agency_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !role || role.status !== "active") return null;

  return { db, user, role };
}
