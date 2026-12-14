"use client";

import { useCallback, useEffect, useState } from "react";

type Task = {
  id: string;
  title: string;
  instructions: string;
  status: string;
  budget_usd: number;
  model: string;
  created_at: string;
  provider_run_id?: string;
  actual_cost_usd?: number;
  result_summary?: string;
  error_message?: string;
};

const templates = [
  {
    title: "Website Health Check",
    instructions:
      "Inspect the public Royals Bloodline website. Report broken pages, visible errors and navigation problems. Do not log in, submit forms or modify anything."
  },
  {
    title: "Public Website Review",
    instructions:
      "Review the public Royals Bloodline website for usability, readability and mobile layout. Return recommendations only. Do not make changes."
  },
  {
    title: "Backstage Analytics Sync — Planning",
    instructions:
      "Prepare a proposed checklist for downloading, validating and importing Backstage creator analytics. Do not access Backstage or modify creator data."
  }
];

export default function TaskManager() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [budget, setBudget] = useState("1.00");
  const [busy, setBusy] = useState(false);
  const [launchEnabled, setLaunchEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch(
        "/api/ai-assistant/tasks",
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load tasks");
      }

      setTasks(data.tasks || []);
      setLaunchEnabled(
        data.settings?.task_launching_enabled === true
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Request failed"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function action(
    payload: Record<string, unknown>
  ) {
    if (busy) return;

    setBusy(true);
    setMessage("");

    try {
      const response = await fetch(
        "/api/ai-assistant/tasks",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Request failed");
      }

      if (payload.action === "create") {
        setTitle("");
        setInstructions("");
        setMessage("Assignment saved as a draft.");
      } else if (payload.action === "approve") {
        setMessage("Assignment approved. No AI run started.");
      } else if (payload.action === "disable_launching") {
        setMessage("Future launches and daily automation disabled.");
      } else if (payload.action === "cancel_running") {
        setMessage("Provider confirmed execution ended.");
      } else if (payload.action === "launch") {
        setMessage("Provider execution started.");
      } else if (payload.action === "sync") {
        setMessage("Provider status refreshed.");
      } else {
        setMessage("Assignment cancelled.");
      }

      await load();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Request failed"
      );
    } finally {
      setBusy(false);
    }
  }

  const field =
    "w-full rounded-xl border border-neutral-700 bg-black/40 p-3 text-white";

  const button =
    "rounded-xl border border-neutral-700 px-4 py-2 text-sm disabled:opacity-40";

  return (
    <section className="space-y-5">
      <div>
        <p className="text-xs tracking-widest text-amber-400">
          ASSISTANT MANAGEMENT
        </p>
        <h2 className="mt-2 text-2xl font-bold">
          Task Center
        </h2>
        <p className="mt-2 text-sm text-neutral-400">
          Create and approve assignments before execution.
          {launchEnabled ? 'Paid launching is enabled.' : 'Paid launching is disabled.'}
        </p>
      </div>


      <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 space-y-3">
        <h3 className="font-semibold">Emergency controls</h3>

        <p className="text-sm text-neutral-400">
          Paid launching: {launchEnabled ? "Enabled" : "Disabled"}
        </p>

        <button
          type="button"
          disabled={busy || !launchEnabled}
          className="rounded-xl border border-red-800 bg-red-950 px-4 py-2 text-sm text-red-300 disabled:opacity-40"
          onClick={() => {
            if (window.confirm(
              "Disable future launches and daily automation?"
            )) {
              void action({
                action: "disable_launching"
              });
            }
          }}
        >
          Disable future launches
        </button>

        <p className="text-xs text-neutral-500">
          Existing executions must be cancelled separately.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          ["Drafts", "draft"],
          ["Approved", "approved"],
          ["Running", "running"]
        ].map(([label, status]) => (
          <div
            key={status}
            className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5"
          >
            <p className="text-sm text-neutral-400">{label}</p>
            <p className="mt-2 text-3xl font-bold text-amber-400">
              {tasks.filter(t => t.status === status).length}
            </p>
          </div>
        ))}
      </div>

      <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
        <h3 className="text-xl font-semibold">
          Create an assignment
        </h3>

        <p className="text-sm text-neutral-400">
          Choose a template or write custom instructions.
        </p>

        <div className="flex flex-wrap gap-2">
          {templates.map(template => (
            <button
              key={template.title}
              type="button"
              disabled={busy}
              className={button}
              onClick={() => {
                setTitle(template.title);
                setInstructions(template.instructions);
              }}
            >
              {template.title}
            </button>
          ))}
        </div>

        <form
          className="space-y-4"
          onSubmit={event => {
            event.preventDefault();
            void action({
              action: "create",
              title,
              instructions,
              budget: Number(budget)
            });
          }}
        >
          <label className="block space-y-2">
            <span className="text-sm text-neutral-400">
              Assignment title
            </span>
            <input
              className={field}
              value={title}
              maxLength={120}
              required
              onChange={e => setTitle(e.target.value)}
              placeholder="What should the assistant do?"
            />
          </label>

          <label className="block space-y-2">
            <span className="text-sm text-neutral-400">
              Instructions
            </span>
            <textarea
              className={field}
              rows={6}
              maxLength={8000}
              required
              value={instructions}
              onChange={e => setInstructions(e.target.value)}
              placeholder="Describe the assignment and restrictions..."
            />
          </label>

          <label className="block space-y-2">
            <span className="text-sm text-neutral-400">
              Proposed AI/search budget (USD)
            </span>
            <input
              className={field}
              type="number"
              min="0.25"
              max="2"
              step="0.01"
              required
              value={budget}
              onChange={e => setBudget(e.target.value)}
            />
          </label>

          <p className="text-xs text-neutral-500">
            Browser time and proxy charges are separate.
            Do not include passwords, API keys or private creator data.
          </p>

          <button
            type="submit"
            disabled={busy || !title.trim() || !instructions.trim()}
            className="rounded-xl bg-amber-500 px-5 py-3 font-semibold text-black disabled:opacity-40"
          >
            {busy ? "Please wait..." : "Save assignment"}
          </button>
        </form>

        {message && (
          <p role="status" className="text-sm text-amber-300">
            {message}
          </p>
        )}
      </div>

      <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xl font-semibold">
            Assignment history
          </h3>
          <button
            type="button"
            disabled={busy}
            className={button}
            onClick={() => void load()}
          >
            Refresh
          </button>
        </div>

        {loading && <p>Loading assignments...</p>}

        {!loading && !tasks.length && (
          <p className="text-sm text-neutral-400">
            No assignments created yet.
          </p>
        )}

        {tasks.map(task => (
          <div
            key={task.id}
            className="space-y-3 rounded-xl border border-neutral-700 p-4"
          >
            <div className="flex flex-wrap justify-between gap-2">
              <p className="font-semibold">{task.title}</p>
              <span className="text-sm text-amber-400">
                {task.status.replaceAll("_", " ").toUpperCase()}
              </span>
            </div>

            <p className="text-sm text-neutral-400">
              {task.model} · Proposed budget:
              ${Number(task.budget_usd).toFixed(2)}
            </p>


            {task.actual_cost_usd != null && (
              <p className="text-sm text-neutral-400">
                Reported AI/search cost:
                ${Number(task.actual_cost_usd).toFixed(4)}
              </p>
            )}

            {task.error_message && (
              <p className="text-sm text-amber-400">
                {task.error_message}
              </p>
            )}

            {task.result_summary && (
              <details>
                <summary className="cursor-pointer text-sm">
                  View execution result
                </summary>
                <p className="mt-3 whitespace-pre-wrap break-words text-sm text-neutral-300">
                  {task.result_summary}
                </p>
              </details>
            )}

            <details>
              <summary className="cursor-pointer text-sm">
                View instructions
              </summary>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm text-neutral-300">
                {task.instructions}
              </p>
            </details>

            <div className="flex flex-wrap gap-2">
              {task.status === "draft" && (
                <button
                  type="button"
                  disabled={busy}
                  className={button}
                  onClick={() => {
                    if (window.confirm(
                      "Approve this assignment? No paid run will start."
                    )) {
                      void action({
                        action: "approve",
                        id: task.id
                      });
                    }
                  }}
                >
                  Approve assignment
                </button>
              )}


              {task.status === "approved" && (
                <button
                  type="button"
                  disabled={busy || !launchEnabled}
                  className="rounded-xl bg-amber-500 px-4 py-2 font-semibold text-black disabled:opacity-40"
                  onClick={() => {
                    if (window.confirm(
                      "Launch this paid assignment? Browser and proxy charges are additional."
                    )) {
                      void action({
                        action: "launch",
                        id: task.id
                      });
                    }
                  }}
                >
                  Launch assignment
                </button>
              )}

              {task.provider_run_id && (
                <button
                  type="button"
                  disabled={busy}
                  className={button}
                  onClick={() => void action({
                    action: "sync",
                    id: task.id
                  })}
                >
                  Refresh execution status
                </button>
              )}


              {task.status === "running" && (
                <button
                  type="button"
                  className="rounded-xl border border-red-800 bg-red-950 px-4 py-2 text-sm text-red-300"
                  onClick={() => {
                    if (window.confirm("Request cancellation of this AI execution?")) {
                      void action({
                        action: "cancel_running",
                        id: task.id
                      });
                    }
                  }}
                >
                  Stop execution
                </button>
              )}

              {["draft", "approved"].includes(task.status) && (
                <button
                  type="button"
                  disabled={busy}
                  className={button}
                  onClick={() => void action({
                    action: "cancel",
                    id: task.id
                  })}
                >
                  Cancel assignment
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
