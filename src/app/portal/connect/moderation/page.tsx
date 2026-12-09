import { notFound, redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import { hasConnectAccess } from "../access";
import ModerationWorkspace from "./ModerationWorkspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ModerationPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");
  if (!(await hasConnectAccess(user.id))) notFound();

  const db = createAdminClient();

  const { data, error } = await db.rpc(
    "royals_connect_can_moderate",
    { p_actor_id: user.id }
  );

  if (error || data !== true) notFound();

  return <ModerationWorkspace />;
}
