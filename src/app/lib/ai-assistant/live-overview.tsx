import { getBrowserUseOverview } from "./browser-use";

export default async function LiveBrowserOverview() {
  const overview = await getBrowserUseOverview();

  const cards = [
    {
      label: "Available credits",
      value: overview.balance === null
        ? "Unavailable"
        : `$${overview.balance.toFixed(2)}`,
    },
    {
      label: "Active browsers",
      value: overview.activeSessions ?? "Unavailable",
    },
    {
      label: "Concurrency limit",
      value: overview.sessionLimit ?? "Unavailable",
    },
    {
      label: "API connection",
      value:
        overview.billingConnected && overview.runsConnected
          ? "Connected"
          : overview.billingConnected || overview.runsConnected
            ? "Partial"
            : "Unavailable",
    },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs tracking-widest text-amber-400">
            LIVE PROVIDER CONNECTION
          </p>
          <h2 className="text-2xl font-bold mt-2">
            Browser Use Operations
          </h2>
        </div>
        <a
          href="/portal/ai-assistant"
          className="rounded-xl border border-neutral-700 px-4 py-2 text-sm"
        >
          Refresh data
        </a>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map(card => (
          <div
            key={card.label}
            className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5"
          >
            <p className="text-sm text-neutral-400">
              {card.label}
            </p>
            <p className="text-2xl font-bold text-amber-400 mt-2">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {overview.balance !== null && overview.balance < 2 && (
        <div className="rounded-xl border border-amber-800 bg-amber-950/30 p-4 text-amber-300 text-sm">
          Browser Use credits are below $2. Review the balance
          before launching additional assignments.
        </div>
      )}

      <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
        <h3 className="text-xl font-semibold">
          Recent provider executions
        </h3>
        <p className="text-xs text-neutral-500 mt-2">
          Latest 20 API-visible runs. Run costs exclude browser
          time and proxy charges. Completed does not necessarily
          mean the requested business operation succeeded.
        </p>

        {!overview.runsConnected && (
          <p className="text-amber-400 mt-4 text-sm">
            Unable to retrieve Browser Use execution history.
          </p>
        )}

        {overview.runsConnected && !overview.runs.length && (
          <p className="text-neutral-400 mt-4 text-sm">
            No API-visible executions found.
          </p>
        )}

        <div className="space-y-3 mt-5">
          {overview.runs.map(run => (
            <div
              key={run.id}
              className="rounded-xl border border-neutral-800 p-4"
            >
              <div className="flex flex-wrap justify-between gap-3">
                <p className="font-semibold">
                  {run.model}
                </p>
                <span className={
                  run.status === "completed"
                    ? "text-green-400"
                    : ["failed", "cancelled"].includes(run.status)
                      ? "text-red-400"
                      : "text-amber-400"
                }>
                  {run.status.toUpperCase()}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-3 text-sm text-neutral-400">
                <p>
                  {new Date(run.createdAt).toLocaleString("en-US", {
                    timeZone: "America/Chicago"
                  })} CT
                </p>
                <p>
                  AI/search cost: ${Number.isFinite(run.cost)
                    ? run.cost.toFixed(4)
                    : "Unavailable"}
                </p>
              </div>

              <p className="text-xs text-neutral-600 mt-2 break-all">
                Run ID: {run.id}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
