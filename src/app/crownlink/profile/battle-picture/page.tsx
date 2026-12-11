import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import BattlePictureClient from "./BattlePictureClient";

export const dynamic = "force-dynamic";

export default async function BattlePicturePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/bloodline-arena/login");

  const db = createAdminClient();
  const { data: role } = await db
    .from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!role || !["creator", "agent", "admin"].includes(role.role) || role.status !== "active") {
    redirect("/bloodline-arena");
  }

  return <BattlePictureClient />;
}
