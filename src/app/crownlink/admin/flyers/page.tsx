import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import FlyerStudio from "./FlyerStudio";

export const dynamic = "force-dynamic";

export default async function FlyerStudioPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/bloodline-arena/login");

  const { data: role } = await supabase
    .from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (role?.role !== "admin" || role.status !== "active") {
    redirect("/bloodline-arena");
  }


  return (
    <>
      <div className="mx-auto max-w-6xl px-4 py-4">
        <a
          href="/bloodline-arena/admin/flyers/production"
          className="inline-block rounded-xl bg-amber-400 px-5 py-3 font-bold text-black"
        >
          Open Event Flyer Production →
        </a>
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-4">
        <a href="/bloodline-arena/flyers/pictures"
          className="inline-block rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-3 font-bold text-amber-400">
          Manage Creator Battle Pictures
        </a>
      </div>
      <FlyerStudio />
    </>
  );

}
