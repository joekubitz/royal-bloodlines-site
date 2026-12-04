import { NextRequest } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";
import { createClient } from "@/app/supabase/server";

export async function authenticateSupport(request: NextRequest) {
  const admin = createAdminClient();
  const authorization = request.headers.get("authorization");

  let userId: string;

  if (authorization !== null) {
    const token = authorization.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) return null;

    const { data, error } = await admin.auth.getUser(token);

    if (error || !data.user) return null;

    userId = data.user.id;
  } else {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) return null;

    userId = data.user.id;
  }

  const { data: role, error: roleError } = await admin
    .from("user_roles")
    .select("role, status")
    .eq("user_id", userId)
    .maybeSingle();

  if (roleError) throw roleError;

  if (
    !role ||
    role.status !== "active" ||
    !["admin", "agent", "creator"].includes(role.role)
  ) {
    return null;
  }

  let canManageSupport = false;

  if (role.role === "admin") {
    const { data, error } = await admin
      .from("crownlink_support_admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw error;

    canManageSupport = Boolean(data);
  }

  return {
    admin,
    userId,
    role: role.role,
    canManageSupport,
  };
}
