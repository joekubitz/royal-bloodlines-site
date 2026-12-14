import BackstageManager from "@/app/lib/ai-assistant/backstage-manager";
import ScheduleManager from "@/app/lib/ai-assistant/schedule-manager";
import TaskManager from "@/app/lib/ai-assistant/task-manager";
import LiveBrowserOverview from "@/app/lib/ai-assistant/live-overview";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";

export default async function AIAssistantPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const db = createAdminClient();

  const { data: roles, error: roleError } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .eq("status", "active")
    .limit(1);

  if (roleError || !roles?.length) redirect("/portal");

  const { data, error } = await db
    .from("ai_assistant_runs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  const runs = data ?? [];
  const imports = runs.filter(
    r => r.task_type === "backstage_sync"
  );
  const latest = imports[0];

  const successful = imports.filter(
    r => r.status === "success"
  ).length;

  const review = imports.filter(
    r => r.status === "review_required"
  ).length;

  const cost = runs.reduce(
    (sum, r) => sum + Number(r.cost_usd ?? 0), 0
  );

  const cards = [
    ["Latest reported status", latest?.status ?? "No activity"],
    ["Successful reports", successful],
    ["Review required", review],
    ["Reported costs", `$${cost.toFixed(2)}`],
  ];

  return (
    <main className="min-h-screen bg-neutral-950 text-white p-5 md:p-10">
      <div className="max-w-7xl mx-auto space-y-8">
        <Link href="/portal" className="text-sm text-neutral-400">
          ← Return to portal
        </Link>

        <header className="rounded-3xl border border-amber-900/60 bg-gradient-to-br from-red-950 to-neutral-950 p-8">
          <p className="text-xs tracking-widest text-amber-400">
            ROYALS BLOODLINE · ADMINISTRATION
          </p>
          <h1 className="text-3xl md:text-5xl font-bold mt-3">
            AI Assistant Center
          </h1>
          <p className="text-neutral-400 mt-3">
            Automation reports, operational history and Lark delivery.
          </p>
        </header>

          <LiveBrowserOverview />

          <TaskManager />
          <ScheduleManager />
        <BackstageManager />

        {error && (
          <p className="text-red-400">
            Unable to load execution history.
          </p>
        )}

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
              <p className="text-sm text-neutral-400">{label}</p>
              <p className="text-2xl font-bold text-amber-400 mt-2 capitalize">
                {String(value).replaceAll("_", " ")}
              </p>
            </div>
          ))}
        </section>

        <p className="text-xs text-neutral-500">
          Metrics reflect the latest 100 execution reports.
          Costs and outcomes are provider-reported.
        </p>

        <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
          <h2 className="text-xl font-semibold mb-4">
            Assistant capabilities
          </h2>
          <div className="space-y-3 text-sm">
            <p>Backstage Analytics — Manual approval workflow</p>
            <p>Lark Notifications — Signed webhook integration</p>
            <p>Execution History — Enabled</p>
            <p>Daily Automation — Not enabled by this release</p>
          </div>
        </section>

        <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
          <h2 className="text-xl font-semibold mb-5">
            Execution history
          </h2>

          {!runs.length && (
            <p className="text-neutral-400">
              No execution reports recorded yet.
            </p>
          )}

          <div className="space-y-4">
            {runs.map(run => (
              <article key={run.id} className="rounded-xl border border-neutral-800 p-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <h3 className="font-semibold capitalize">
                    {String(run.task_type).replaceAll("_", " ")}
                  </h3>
                  <span className={
                    run.status === "success"
                      ? "text-green-400"
                      : run.status === "failed"
                        ? "text-red-400"
                        : "text-amber-400"
                  }>
                    {String(run.status).replaceAll("_", " ").toUpperCase()}
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mt-2">
                  {new Date(run.created_at).toLocaleString("en-US", {
                    timeZone: "America/Chicago"
                  })} CT
                </p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 text-sm">
                  <p>Period: {run.reporting_period ?? "—"}</p>
                  <p>Imported: {run.imported_records?.toLocaleString() ?? "—"}</p>
                  <p>Diamonds: {run.total_diamonds?.toLocaleString() ?? "—"}</p>
                  <p>Lark: {run.notification_status}</p>
                </div>
                {run.summary && (
                  <p className="mt-4 text-sm text-neutral-300">
                    {run.summary}
                  </p>
                )}
                {Array.isArray(run.warnings) && run.warnings.map(
                  (warning: string, index: number) => (
                    <p key={index} className="mt-2 text-sm text-amber-400">
                      {warning}
                    </p>
                  )
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
