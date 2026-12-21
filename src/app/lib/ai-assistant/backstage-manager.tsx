"use client";

import {
  useCallback,
  useEffect,
  useState
} from "react";

type Review = {
  id: string;
  task_id: string;
  data_period: string;
  total_records: number;
  eligible_records: number;
  excluded_records: number;
  total_diamonds: number;
  warnings: string[];
  status: string;
  original_filename: string | null;
  created_at: string;
  expires_at: string | null;
  reviewed_at: string | null;
  import_id: string | null;
  error_message: string | null;
  challenge_refresh: {
    refreshed: number;
    failed: number;
    skipped: boolean;
  } | null;
  notification_status: string | null;
};

type Execution = {
  id: string;
  title: string;
  status: string;
  backstage_stage: string | null;
  backstage_outcome: string | null;
  scheduled_for: string | null;
  started_at: string | null;
  completed_at: string | null;
  total_cost_usd: number | null;
  actual_cost_usd: number | null;
  notification_status: string | null;
  browser_closed_at: string | null;
};

type Settings = {
  backstage_import_enabled: boolean;
  backstage_auto_publish: boolean;
  backstage_cleanup_enabled: boolean;
  backstage_retention_confirmed: boolean;
  backstage_profile_configured: boolean;
  backstage_network_policy_configured: boolean;
  backstage_file_download_configured: boolean;
  backstage_access_authorized: boolean;
  daily_automation_enabled: boolean;
  require_admin_approval: boolean;
};

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleString("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short"
  });
}

function formatNumber(value: number) {
  return Number(value ?? 0).toLocaleString();
}

function statusColor(status: string) {
  if (status === "imported") {
    return "bg-green-500/10 text-green-300";
  }

  if (status === "approved") {
    return "bg-blue-500/10 text-blue-300";
  }

  if (status === "pending") {
    return "bg-amber-500/10 text-amber-300";
  }

  return "bg-white/10 text-gray-400";
}

export default function BackstageManager() {
  const [executions, setExecutions] =
    useState<Execution[]>([]);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] =
    useState<Settings | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch(
        "/api/ai-assistant/backstage",
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load reviews"
        );
      }

      setExecutions(result.executions ?? []);
      setReviews(result.reviews ?? []);
      setSettings(result.settings ?? null);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Backstage reviews"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !busy) {
        void load();
      }
    }, 15000);

    return () => window.clearInterval(timer);
  }, [load, busy]);

  async function perform(
    review: Review,
    action: "approve" | "reject" | "import"
  ) {
    const prompts = {
      approve:
        "Approve this validated report and its listed warnings?",
      reject:
        "Reject this report? No creator data will be imported.",
      import:
        "Import this approved report into production analytics?"
    };

    if (!window.confirm(prompts[action])) return;

    setBusy(review.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        "/api/ai-assistant/backstage",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            action,
            reviewId: review.id,
            confirm: true
          })
        }
      );

      const result = await response.json();

      if (!response.ok || result.success !== true) {
        throw new Error(
          result.error ||
          result.message ||
          "Backstage action failed"
        );
      }

      if (action === "import") {
        setMessage(
          `${formatNumber(
            result.result.creator_count
          )} creators imported and verified.`
        );
      } else {
        setMessage(
          action === "approve"
            ? "Report approved."
            : "Report rejected."
        );
      }

      await load();
    } catch (err) {
      await load();

      setError(
        err instanceof Error
          ? err.message
          : "Unable to complete action"
      );
    } finally {
      setBusy(null);
    }
  }

  async function runBackstageNow() {
    if (busy !== null) return;

    if (!window.confirm(
      "Run Backstage Analytics Sync now? This may consume up to $2 in AI execution credits, plus applicable browser charges. The regular daily schedule will remain unchanged."
    )) return;

    setBusy("run_now");
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        "/api/ai-assistant/backstage",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            action: "run_now",
            confirm: true
          })
        }
      );

      const result = await response.json();

      if (!response.ok || result.success !== true) {
        throw new Error(
          result.error || "Unable to queue Backstage sync"
        );
      }

      await load();

      setMessage(
        "Backstage sync queued successfully. The execution monitor will pick it up automatically. Check execution history for progress."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Manual execution could not be confirmed. Refresh history before retrying."
      );
    } finally {
      setBusy(null);
    }
  }

  async function emergencyPause() {
    if (!window.confirm(
      "Pause daily Backstage automation and disable automatic imports? An active browser may still need to be stopped separately."
    )) return;

    setBusy("emergency_pause");
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        "/api/ai-assistant/backstage",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            action: "emergency_pause",
            confirm: true
          })
        }
      );

      const result = await response.json();

      if (!response.ok || result.success !== true) {
        throw new Error(
          result.error || "Emergency pause failed"
        );
      }

      setMessage(
        `Automation and publishing paused. Cancellation status: ${
          result.cancellation?.status?.replaceAll("_", " ") ??
          "unconfirmed"
        }.`
      );

      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Emergency pause failed"
      );
    } finally {
      setBusy(null);
    }
  }

  const pending = reviews.filter(
    review => review.status === "pending"
  ).length;

  const approved = reviews.filter(
    review => review.status === "approved"
  ).length;

  const imported = reviews.filter(
    review => review.status === "imported"
  ).length;

  return (
    <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.03] p-5 md:p-7">

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-400">
            Analytics Automation
          </p>

          <h2 className="mt-2 text-2xl font-bold text-white">
            Backstage Analytics Automation
          </h2>

          <p className="mt-2 text-sm text-gray-400">
            Monitor automatic analytics imports, validation results and exceptions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm"
        >
          Refresh Reviews
        </button>

        <button
          type="button"
          disabled={
            busy !== null ||
            loading ||
            !settings?.backstage_auto_publish ||
            !settings?.backstage_import_enabled ||
            !settings?.backstage_access_authorized ||
            !settings?.daily_automation_enabled ||
            executions.some(execution =>
              ["approved", "launching", "running", "review_required"]
                .includes(execution.status)
            )
          }
          onClick={() => void runBackstageNow()}
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-amber-300 disabled:opacity-40"
        >
          {busy === "run_now"
            ? "Queuing Sync..."
            : "Run Backstage Sync Now"}
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void emergencyPause()}
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300 disabled:opacity-50"
        >
          Emergency Pause
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

        {[
          ["Pending Review", pending],
          ["Approved", approved],
          ["Imported", imported],
          ["Daily Schedule", "9:05 AM CT"]
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-white/10 bg-black/30 p-4"
          >
            <p className="text-xs text-gray-400">
              {label}
            </p>

            <p className="mt-2 text-2xl font-bold text-white">
              {value}
            </p>
          </div>
        ))}

      </div>

      {settings && (
        <div className="mt-5 grid gap-3 rounded-2xl border border-white/10 bg-black/20 p-4 sm:grid-cols-2">

          {[
            [
              "Backstage access authorization",
              settings.backstage_access_authorized
            ],
            [
              "Production imports",
              settings.backstage_import_enabled
            ],
            [
              "Daily scheduler",
              settings.daily_automation_enabled
            ],
            [
              "Automatic publishing",
              settings.backstage_auto_publish
            ],
            [
              "Spreadsheet cleanup",
              settings.backstage_cleanup_enabled
            ],
            [
              "Retention confirmed",
              settings.backstage_retention_confirmed
            ],
            [
              "Browser profile configured",
              settings.backstage_profile_configured
            ],
            [
              "Network policy configured",
              settings.backstage_network_policy_configured
            ],
            [
              "File downloads configured",
              settings.backstage_file_download_configured
            ]
          ].map(([label, enabled]) => (
            <div
              key={String(label)}
              className="flex items-center justify-between gap-3 text-sm"
            >
              <span className="text-gray-400">
                {label}
              </span>

              <span className={
                enabled
                  ? "text-green-300"
                  : "text-gray-500"
              }>
                {enabled ? "Enabled" : "Disabled"}
              </span>
            </div>
          ))}

        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {message && (
        <div className="mt-4 rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-300">
          {message}
        </div>
      )}

      <div className="mt-8 space-y-3">
        <h3 className="text-lg font-bold text-white">
          Automated Execution History
        </h3>

        <p className="text-xs text-gray-500">
          Refreshes every 15 seconds while this page is visible.
        </p>

        {executions.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/10 p-5 text-sm text-gray-400">
            No automated Backstage executions recorded yet.
          </div>
        )}

        {executions.map(execution => (
          <div
            key={execution.id}
            className="rounded-2xl border border-white/10 bg-black/30 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-white">
                  {execution.title || "Daily Backstage Analytics Sync"}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {execution.title === "Manual Backstage Analytics Sync"
                    ? "Requested"
                    : "Scheduled"}: {formatDate(execution.scheduled_for)}
                </p>
              </div>

              <span className={
                "rounded-full px-3 py-1 text-xs font-semibold uppercase " +
                statusColor(
                  execution.status === "completed"
                    ? "imported"
                    : execution.status
                )
              }>
                {execution.status.replaceAll("_", " ")}
              </span>
            </div>

            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs text-gray-500">Stage</p>
                <p>{execution.backstage_stage?.replaceAll("_", " ") ?? "Pending"}</p>
              </div>

              <div>
                <p className="text-xs text-gray-500">Outcome</p>
                <p>{execution.backstage_outcome?.replaceAll("_", " ") ?? "Pending"}</p>
              </div>

              <div>
                <p className="text-xs text-gray-500">Execution cost</p>
                <p>
                  {execution.total_cost_usd != null
                    ? "$" + Number(execution.total_cost_usd).toFixed(4)
                    : execution.actual_cost_usd != null
                      ? "$" + Number(execution.actual_cost_usd).toFixed(4) + " preliminary"
                      : "Pending"}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">Lark notification</p>
                <p>{execution.notification_status ?? "Pending"}</p>
              </div>
            </div>

            <p className="mt-3 text-xs text-gray-500">
              Browser shutdown: {execution.browser_closed_at
                ? "Confirmed"
                : "Not confirmed"}
            </p>
          </div>
        ))}
      </div>

      <h3 className="mt-8 text-lg font-bold text-white">
        Report Validation & Import History
      </h3>

      <div className="mt-6 space-y-4">

        {loading && (
          <p className="text-sm text-gray-400">
            Loading Backstage reviews...
          </p>
        )}

        {!loading && reviews.length === 0 && (
          <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center">
            <h3 className="font-semibold text-white">
              No reports awaiting review
            </h3>

            <p className="mt-2 text-sm text-gray-400">
              Validated Backstage reports will appear here.
            </p>
          </div>
        )}

        {reviews.map(review => {
          const expired =
            !review.expires_at ||
            Date.parse(review.expires_at) <= Date.now();

          return (
            <article
              key={review.id}
              className="rounded-2xl border border-white/10 bg-black/30 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-white">
                    {review.data_period}
                  </h3>

                  <p className="mt-1 text-xs text-gray-500">
                    {formatDate(review.created_at)}
                  </p>
                </div>

                <span className={
                  "rounded-full px-3 py-1 text-xs font-semibold uppercase " +
                  statusColor(review.status)
                }>
                  {expired &&
                   ["pending", "approved"].includes(review.status)
                    ? "Expired"
                    : review.status}
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">

                {[
                  ["Total Records", review.total_records],
                  ["Eligible Creators", review.eligible_records],
                  ["Excluded Records", review.excluded_records],
                  ["Total Diamonds", review.total_diamonds]
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-white/5 p-3">
                    <p className="text-xs text-gray-400">
                      {label}
                    </p>

                    <p className="mt-1 text-lg font-bold text-white">
                      {formatNumber(Number(value))}
                    </p>
                  </div>
                ))}

              </div>

              {Array.isArray(review.warnings) &&
               review.warnings.length > 0 && (
                <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                  <p className="text-sm font-semibold text-amber-300">
                    Validation Warnings
                  </p>

                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-300">
                    {review.warnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-4 space-y-1 break-all text-xs text-gray-500">
                <p>
                  File: {review.original_filename || "—"}
                </p>

                <p>
                  Review expires: {formatDate(review.expires_at)}
                </p>

                {review.import_id && (
                  <p>Import ID: {review.import_id}</p>
                )}

                {review.challenge_refresh && (
                  <p>
                    Challenges refreshed: {review.challenge_refresh.refreshed}
                    {" · "}
                    Failed: {review.challenge_refresh.failed}
                  </p>
                )}

                {review.notification_status && (
                  <p>
                    Lark: {review.notification_status}
                  </p>
                )}
              </div>

              {review.error_message && (
                <p className="mt-3 text-sm text-red-300">
                  {review.error_message}
                </p>
              )}

              <div className="mt-5 flex flex-wrap gap-2">

                {review.status === "pending" && !expired && (
                  <>
                    <button
                      disabled={busy !== null}
                      onClick={() => void perform(review, "approve")}
                      className="rounded-xl bg-green-700 px-4 py-2 text-sm font-semibold disabled:opacity-40"
                    >
                      Approve Report
                    </button>

                    <button
                      disabled={busy !== null}
                      onClick={() => void perform(review, "reject")}
                      className="rounded-xl border border-red-500/30 px-4 py-2 text-sm text-red-300 disabled:opacity-40"
                    >
                      Reject Report
                    </button>
                  </>
                )}

                {review.status === "approved" && !expired && (
                  <button
                    disabled={
                      busy !== null ||
                      !settings?.backstage_import_enabled
                    }
                    onClick={() => void perform(review, "import")}
                    className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold disabled:opacity-40"
                  >
                    Import Approved Report
                  </button>
                )}

                {review.import_id && (
                  <a
                    href={`/admin/analytics/imports/${review.import_id}`}
                    className="rounded-xl border border-white/10 px-4 py-2 text-sm"
                  >
                    View Saved Import
                  </a>
                )}

              </div>
            </article>
          );
        })}

      </div>
    </section>
  );
}
