import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import BattleFlyersClient from "./BattleFlyersClient";

export const dynamic = "force-dynamic";

export default async function BattleFlyersPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/bloodline-arena/login");

  const { data: role } = await supabase
    .from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    role?.status !== "active" ||
    !["admin", "agent", "creator"].includes(role.role)
  ) {
    redirect("/bloodline-arena");
  }

  return <BattleFlyersClient />;
}
