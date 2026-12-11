import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import PictureManager from "./PictureManager";

export const dynamic = "force-dynamic";

export default async function Page() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();

  if (!user) redirect("/bloodline-arena/login");

  const { data: role } = await db.from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    !role ||
    role.status !== "active" ||
    !["admin", "agent"].includes(role.role)
  ) redirect("/bloodline-arena");

  return <PictureManager role={role.role} />;
}
