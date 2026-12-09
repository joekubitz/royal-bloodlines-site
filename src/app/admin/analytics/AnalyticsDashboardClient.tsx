"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import CreatorPerformanceTable from "./CreatorPerformanceTable";
import AgentPerformanceTable from "./AgentPerformanceTable";
import AgentTrendCharts, {
  type AgentTrendPoint,
} from "./AgentTrendCharts";
import DashboardAlerts, {
  type DashboardAlert,
} from "./DashboardAlerts";
import LevelAnalytics from "./LevelAnalytics";
import RankUpAnalytics from "./RankUpAnalytics";
import RBAIChat from "./RBAIChat";

export type CreatorStat = {
  id: string;
  username: string;
  manager: string | null;

  days_since_joining: number | null;

  diamonds: number | null;
  live_days: number | null;
  live_duration: number | null;

  matches: number | null;
  diamonds_from_matches:
    | number
    | null;

  last_month_diamonds:
    | number
    | null;

  last_month_days:
    | number
    | null;

  last_month_hours:
    | number
    | null;

  imported_at: string;
};

export type AgentTrendHistory =
  Record<
    string,
    AgentTrendPoint[]
  >;

export default function AnalyticsDashboardClient({
  creators,
  agentTrendHistory = {},
  isAgentView = false,
  ownManager = null,
  allowedManagers = [],
}: {
  creators: CreatorStat[];
  latestImport?: string | null;
  agentTrendHistory?: AgentTrendHistory;
  isAgentView?: boolean;
  ownManager?: string | null;
  allowedManagers?: string[];
}) {
  const [
    agentFilter,
    setAgentFilter,
  ] = useState("all");


  const [activeView, setActiveView] = useState("overview");

  useEffect(() => {
    function syncView() {
      const hash = window.location.hash.slice(1);

      const viewMap: Record<string, string> = {
        "overview": "overview",
        "creator-performance": "creators",
        "requirements": "requirements",
        "performance-alerts": "alerts",
        "trends": "trends",
        "agents": "agents",
        "all": "all",
      };

      const view = viewMap[hash] ?? "overview";
      setActiveView(isAgentView && view === "agents" ? "overview" : view);
    }

    syncView();
    window.addEventListener("hashchange", syncView);
    window.addEventListener("rb-analytics-navigation", syncView);

    return () => {
      window.removeEventListener("hashchange", syncView);
      window.removeEventListener("rb-analytics-navigation", syncView);
    };
  }, [isAgentView]);





  const effectiveAgentFilter = agentFilter;
  const trendManager =
    agentFilter === "all" && isAgentView
      ? ownManager || "all"
      : agentFilter;

  const normalizedOwnManager = ownManager?.trim().toLowerCase() ?? null;

  /*
    AGENT LIST
  */

  const agents = useMemo(() => {
    // Agent choices come from the server-authorized hierarchy, not creator rows.
    if (isAgentView) {
      return Array.from(new Set([
        ...(normalizedOwnManager ? [normalizedOwnManager] : []),
        ...allowedManagers.map((manager) => manager.trim().toLowerCase()).filter(Boolean),
      ])).sort((a, b) => a.localeCompare(b));
    }

    return Array.from(new Set(
      creators.map((creator) => creator.manager?.trim()).filter(
        (agent): agent is string => Boolean(agent)
      )
    )).sort((a, b) => a.localeCompare(b));
  }, [creators, isAgentView, normalizedOwnManager, allowedManagers]);

  /*
    FILTER DASHBOARD
  */

  const filteredCreators =
    useMemo(() => {
      if (
        effectiveAgentFilter === "all"
      ) {
        return creators;
      }

      return creators.filter(
        (creator) =>
          creator.manager?.trim().toLowerCase() ===
          effectiveAgentFilter.trim().toLowerCase()
      );
    }, [
      creators,
      effectiveAgentFilter,
    ]);

  /*
    SELECTED AGENT HISTORY
  */

  const selectedAgentHistory = useMemo(() => {
    if (trendManager === "all") return [];
    const key = Object.keys(agentTrendHistory).find(
      manager => manager.trim().toLowerCase() ===
        trendManager.trim().toLowerCase()
    );
    return key ? agentTrendHistory[key] : [];
  }, [trendManager, agentTrendHistory]);

  /*
    TOTAL CREATORS
  */

  const totalCreators =
    filteredCreators.length;

  /*
    TOTAL DIAMONDS
  */

  const totalDiamonds =
    filteredCreators.reduce(
      (sum, creator) =>
        sum +
        Number(
          creator.diamonds ?? 0
        ),
      0
    );

  /*
    LAST MONTH DIAMONDS
  */

  const lastMonthDiamonds =
    filteredCreators.reduce(
      (sum, creator) =>
        sum +
        Number(
          creator.last_month_diamonds ??
            0
        ),
      0
    );

  /*
    MATCHES
  */

  const totalMatches =
    filteredCreators.reduce(
      (sum, creator) =>
        sum +
        Number(
          creator.matches ?? 0
        ),
      0
    );

  /*
    MATCH DIAMONDS
  */

  const totalMatchDiamonds =
    filteredCreators.reduce(
      (sum, creator) =>
        sum +
        Number(
          creator.diamonds_from_matches ??
            0
        ),
      0
    );

  /*
    DIAMOND INCREASES
  */

  const diamondIncreases =
    filteredCreators.filter(
      (creator) => {
        const current =
          Number(
            creator.diamonds ??
              0
          );

        const previous =
          Number(
            creator.last_month_diamonds ??
              0
          );

        return (
          current >= 100000 &&
          current > previous
        );
      }
    ).length;

  /*
    REQUIREMENTS
  */

  const meetingDays =
    filteredCreators.filter(
      (creator) =>
        Number(
          creator.live_days ?? 0
        ) >= 12
    ).length;

  const meetingHours =
    filteredCreators.filter(
      (creator) =>
        Number(
          creator.live_duration ??
            0
        ) >= 25
    ).length;

  const complete =
    filteredCreators.filter(
      (creator) =>
        Number(
          creator.live_days ?? 0
        ) >= 12 &&
        Number(
          creator.live_duration ??
            0
        ) >= 25
    ).length;

  const needsAttention =
    totalCreators - complete;

  /*
    DIAMOND CHANGE
  */

  let diamondChangePercent:
    | number
    | null = null;

  if (
    lastMonthDiamonds > 0
  ) {
    diamondChangePercent =
      ((totalDiamonds -
        lastMonthDiamonds) /
        lastMonthDiamonds) *
      100;
  }

  /*
    PROGRESS
  */

  const dayPercent =
    totalCreators > 0
      ? (meetingDays /
          totalCreators) *
        100
      : 0;

  const hourPercent =
    totalCreators > 0
      ? (meetingHours /
          totalCreators) *
        100
      : 0;

  /*
    DASHBOARD ALERTS
  */

  const alerts =
    useMemo<
      DashboardAlert[]
    >(() => {
      const results:
        DashboardAlert[] = [];

      if (
        filteredCreators.length === 0
      ) {
        return results;
      }

      /*
        TEAM DIAMOND CHANGE
      */

      if (
        lastMonthDiamonds > 0 &&
        diamondChangePercent !== null
      ) {
        if (
          diamondChangePercent >= 10
        ) {
          results.push({
            id: "diamond-growth",
            type: "success",
            title:
              "Previous Month Total Exceeded",
            message: `Diamonds have exceeded last month’s total by ${diamondChangePercent.toFixed(
              1
            )}%.`,
          });
        }
      }

      /*
        REQUIREMENT COMPLETION
      */

      const completionRate =
        totalCreators > 0
          ? (complete /
              totalCreators) *
            100
          : 0;

      if (
        completionRate < 25
      ) {
        results.push({
          id: "low-completion",
          type: "warning",
          title:
            "Monthly Requirements In Progress",
          message: `${Math.round(
            completionRate
          )}% of creators currently meet both the 12 day and 25 hour requirements.`,
        });
      } else if (
        completionRate < 50
      ) {
        results.push({
          id: "completion-watch",
          type: "warning",
          title:
            "Monthly Requirement Progress",
          message: `${Math.round(
            completionRate
          )}% of creators currently meet both requirements.`,
        });
      } else if (
        completionRate >= 75
      ) {
        results.push({
          id: "strong-completion",
          type: "success",
          title:
            "Strong Requirement Completion",
          message: `${Math.round(
            completionRate
          )}% of creators currently meet both the 12 day and 25 hour requirements.`,
        });
      }

      /*
        CLOSE TO COMPLETING
      */

      const closeToComplete =
        filteredCreators.filter(
          (creator) => {
            const days =
              Number(
                creator.live_days ??
                  0
              );

            const hours =
              Number(
                creator.live_duration ??
                  0
              );

            const isComplete =
              days >= 12 &&
              hours >= 25;

            if (isComplete) {
              return false;
            }

            return (
              days >= 10 &&
              hours >= 20
            );
          }
        ).length;

      if (
        closeToComplete > 0
      ) {
        results.push({
          id: "close-to-complete",
          type: "info",
          title:
            "Creators Close to Completion",
          message: `${closeToComplete.toLocaleString()} ${
            closeToComplete === 1
              ? "creator is"
              : "creators are"
          } currently at 10+ valid days and 20+ LIVE hours but have not completed both requirements yet.`,
        });
      }

      /*
        HIGH DIAMOND CREATORS
        MISSING REQUIREMENTS
      */

      const highDiamondAttention =
        filteredCreators.filter(
          (creator) => {
            const diamonds =
              Number(
                creator.diamonds ??
                  0
              );

            const days =
              Number(
                creator.live_days ??
                  0
              );

            const hours =
              Number(
                creator.live_duration ??
                  0
              );

            return (
              diamonds >= 100000 &&
              !(
                days >= 12 &&
                hours >= 25
              )
            );
          }
        ).length;

      if (
        highDiamondAttention > 0
      ) {
        results.push({
          id:
            "high-diamond-attention",
          type: "warning",
          title:
            "High Diamond Creators Missing Requirements",
          message: `${highDiamondAttention.toLocaleString()} ${
            highDiamondAttention ===
            1
              ? "creator has"
              : "creators have"
          } at least 100,000 diamonds but have not yet completed both LIVE requirements.`,
        });
      }

      /*
        100K+ DIAMOND INCREASES
      */

      if (
        diamondIncreases > 0
      ) {
        results.push({
          id:
            "diamond-increases",
          type: "success",
          title:
            "100K+ Diamond Increases",
          message: `${diamondIncreases.toLocaleString()} ${
            diamondIncreases === 1
              ? "creator has"
              : "creators have"
          } reached at least 100,000 diamonds and increased from last month.`,
        });
      }

      return results;
    }, [
      filteredCreators,
      totalCreators,
      complete,
      lastMonthDiamonds,
      diamondChangePercent,
      diamondIncreases,
    ]);

  /*
    AGENT RANKING CLICK
  */

  function handleSelectAgent(
    agent: string
  ) {
    setAgentFilter(agent);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  return (
    <div className="text-white" data-current-view={activeView} data-agent-view={isAgentView}>

      {/* AGENT FILTER - ADMIN AND SUPERVISING AGENTS */}

      {(!isAgentView || agents.length > 1) && (
      <div className="rb-team-filter rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-white">
              Dashboard View
            </p>

            <p className="mt-1 text-sm text-gray-400">
              Select an agent to
              recalculate the entire
              dashboard for their
              creator roster.
            </p>
          </div>

          <div className="w-full lg:w-[350px]">
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">
              Agent
            </label>

            <select
              value={
                agentFilter
              }
              onChange={(
                event
              ) =>
                setAgentFilter(
                  event.target
                    .value
                )
              }
              className="w-full rounded-xl border border-white/10 bg-black px-4 py-3 text-sm text-white outline-none transition focus:border-red-500/60"
            >
              <option value="all">
                {isAgentView ? "All My Team" : "All Agents"}
              </option>

              {agents.map(
                (agent) => (
                  <option
                    key={
                      agent
                    }
                    value={
                      agent
                    }
                  >
                    {isAgentView && agent.trim().toLowerCase() === normalizedOwnManager ? "My Analytics" : agent}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        {agentFilter !==
          "all" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <p className="text-sm text-gray-400">
              Viewing analytics
              for{" "}
              <span className="font-semibold text-white">
                {
                  agentFilter
                }
              </span>
            </p>

            <button
              type="button"
              onClick={() =>
                setAgentFilter(
                  "all"
                )
              }
              className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-gray-300 transition hover:bg-white/10"
            >
              {isAgentView ? "All My Team" : "View All Agents"}
            </button>
          </div>
        )}
      </div>

      )}




<section data-analytics-view="alerts" hidden={activeView !== "all" && activeView !== "alerts"}>
{/* DASHBOARD ALERTS */}

      <section id="performance-alerts">
        <DashboardAlerts alerts={alerts} />
      </section>

      </section>

      <section data-analytics-view="overview" hidden={activeView !== "all" && activeView !== "overview"}>
{/* SUMMARY CARDS */}

      <div className="rb-summary-grid">

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-gray-400">
            Creators
          </p>

          <p className="mt-2 text-3xl font-bold">
            {totalCreators.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-gray-400">
            Diamonds
          </p>

          <p className="mt-2 text-3xl font-bold">
            {totalDiamonds.toLocaleString()}
          </p>

          {lastMonthDiamonds > 0 && (
            <p className="mt-2 text-sm font-semibold text-gray-400">
              {((totalDiamonds / lastMonthDiamonds) * 100).toFixed(1)}%
              {" of last month's total"}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-gray-400">
            Last Month
          </p>

          <p className="mt-2 text-3xl font-bold">
            {lastMonthDiamonds.toLocaleString()}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            diamonds
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-gray-400">
            Matches
          </p>

          <p className="mt-2 text-3xl font-bold">
            {totalMatches.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-purple-500/20 bg-purple-500/5 p-5">
          <p className="text-sm text-gray-400">
            Match Diamonds
          </p>

          <p className="mt-2 text-3xl font-bold text-purple-300">
            {totalMatchDiamonds.toLocaleString()}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            diamonds from matches
          </p>
        </div>

        <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5">
          <p className="text-sm text-gray-400">
            Diamond Increases
          </p>

          <p className="mt-2 text-3xl font-bold text-blue-300">
            {diamondIncreases.toLocaleString()}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            100K+ and increased
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-gray-400">
            Meet 12 Days
          </p>

          <p className="mt-2 text-3xl font-bold text-green-300">
            {meetingDays.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <p className="text-sm text-gray-400">
            Meet 25 Hours
          </p>

          <p className="mt-2 text-3xl font-bold text-green-300">
            {meetingHours.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-green-500/20 bg-green-500/5 p-5">
          <p className="text-sm text-gray-400">
            Complete
          </p>

          <p className="mt-2 text-3xl font-bold text-green-300">
            {complete.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5">
          <p className="text-sm text-gray-400">
            Creators Not Yet Complete
          </p>

          <p className="mt-2 text-3xl font-bold text-red-300">
            {needsAttention.toLocaleString()}
          </p>
        </div>

      </div>

      {/* LEVEL + RANK UP ANALYTICS - ADMIN ONLY */}

      {!isAgentView && (
        <>
          <LevelAnalytics
            creators={filteredCreators}
          />

          <RankUpAnalytics
            creators={filteredCreators}
          />
        </>
      )}

      </section>

      <section data-analytics-view="requirements" hidden={activeView !== "all" && activeView !== "requirements"}>
{/* REQUIREMENT PROGRESS */}

      <div id="requirements" className="mt-8 grid gap-4 md:grid-cols-2">

        <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm text-gray-400">
                12 Day Requirement
              </p>

              <p className="mt-1 text-2xl font-bold">
                {meetingDays.toLocaleString()}{" "}
                /{" "}
                {totalCreators.toLocaleString()}
              </p>
            </div>

            <p className="text-sm text-gray-400">
              {Math.round(
                dayPercent
              )}
              %
            </p>
          </div>

          <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-green-500"
              style={{
                width: `${Math.min(
                  dayPercent,
                  100
                )}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm text-gray-400">
                25 Hour Requirement
              </p>

              <p className="mt-1 text-2xl font-bold">
                {meetingHours.toLocaleString()}{" "}
                /{" "}
                {totalCreators.toLocaleString()}
              </p>
            </div>

            <p className="text-sm text-gray-400">
              {Math.round(
                hourPercent
              )}
              %
            </p>
          </div>

          <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-green-500"
              style={{
                width: `${Math.min(
                  hourPercent,
                  100
                )}%`,
              }}
            />
          </div>
        </div>

      </div>

      <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5">
        <h2 className="text-xl font-bold">Closest to Completion</h2>
        <p className="mt-1 text-sm text-gray-400">
          Creators closest to meeting both monthly requirements.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th>Creator</th>
                <th>Days remaining</th>
                <th>Hours remaining</th>
              </tr>
            </thead>
            <tbody>
              {filteredCreators
                .filter(c => Number(c.live_days ?? 0) < 12 || Number(c.live_duration ?? 0) < 25)
                .sort((a, b) => {
                  const score = (c: CreatorStat) =>
                    Math.min(Number(c.live_days ?? 0) / 12, 1) +
                    Math.min(Number(c.live_duration ?? 0) / 25, 1);
                  return score(b) - score(a);
                })
                .slice(0, 10)
                .map(c => (
                  <tr key={c.id}>
                    <td>
                      <a href={`/admin/analytics/creator/${encodeURIComponent(c.username)}`}>
                        @{c.username}
                      </a>
                    </td>
                    <td>{Math.max(0, 12 - Number(c.live_days ?? 0))}</td>
                    <td>{Math.max(0, 25 - Number(c.live_duration ?? 0)).toFixed(2)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {complete === totalCreators && (
            <p className="mt-4 text-sm text-gray-400">
              No outstanding requirements.
            </p>
          )}
        </div>
      </div>

      </section>

      {(activeView === "trends" || activeView === "all") && (
        <section data-analytics-view="trends">
          {trendManager === "all" ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
              <h2 className="text-xl font-bold">Performance Trends</h2>
              <p className="mt-2 text-sm text-gray-400">
                Select an agent to view historical performance.
              </p>
            </div>
          ) : (
            <AgentTrendCharts
              key={trendManager}
              agent={trendManager}
              history={selectedAgentHistory}
            />
          )}
        </section>
      )}

      <section data-analytics-view="agents" hidden={activeView !== "all" && activeView !== "agents"}>
{/* AGENT PERFORMANCE - ADMIN ONLY */}

      {!isAgentView && (
        <AgentPerformanceTable
          creators={
            creators
          }
          selectedAgent={
            agentFilter
          }
          onSelectAgent={
            handleSelectAgent
          }
        />
      )}

      </section>

      <section data-analytics-view="creators" hidden={activeView !== "all" && activeView !== "creators"}>
{/* CREATOR PERFORMANCE */}

      <section id="creator-performance">
      <CreatorPerformanceTable
        creators={
          filteredCreators
        }
        selectedAgent={
          effectiveAgentFilter
        }
        isAgentView={isAgentView}
      />

      </section>

      </section>

      <RBAIChat
        selectedAgent={
          effectiveAgentFilter
        }
      />

    </div>
  );
}
