import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import ChallengeDashboard from "./ChallengeDashboard";

export const dynamic = "force-dynamic";

export default async function AgentChallengesPage() {
  const supabase = await createClient();

  const { data: { user } } =
    await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: role, error } = await supabase
    .from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    error ||
    role?.role !== "admin" ||
    role?.status !== "active"
  ) {
    redirect("/portal");
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-6 p-4 md:p-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-[#d3a33c]">
          Royals Bloodline Analytics
        </p>

        <h1 className="mt-2 text-3xl font-black">
          Agent Challenges
        </h1>

        <p className="mt-2 text-sm opacity-70">
          Competition management and agent performance.
        </p>
      </header>

      <ChallengeDashboard />
    </main>
  );
}
