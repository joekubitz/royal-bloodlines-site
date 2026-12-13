"use client";

import { useEffect, useState } from "react";
import {
  ROYAL_GRIND_PRIZES,
  decodePrizes,
  cashPrizeTotal,
  formatCash,
  type ChallengePrizes,
} from "@/lib/agent-challenges/prizes";

import {
  ROYAL_GRIND_RULES,
  type ChallengeRules,
} from "@/lib/agent-challenges/scoring";

import type {
  calculateChallengePreview,
} from "@/lib/agent-challenges/backstage";

type Preview = Awaited<
  ReturnType<typeof calculateChallengePreview>
>;

type ImportRecord = {
  id: string;
  data_period: string | null;
  imported_at: string;
  creator_count: number | null;
  snapshot_month: string | null;
  is_monthly_snapshot: boolean;
};

const format = (value: number | null) =>
  value === null
    ? "Unavailable"
    : value.toLocaleString("en-US");

const panel =
  "rounded-2xl border border-gray-500/20 bg-gray-500/5 p-5";

const inputClass =
  "w-full rounded-xl border border-gray-500/30 bg-transparent p-3 text-sm";

export default function ChallengeDashboard() {
  const [imports, setImports] =
    useState<ImportRecord[]>([]);

  const [currentId, setCurrentId] = useState("");
  const [baselineId, setBaselineId] = useState("");
  const [preview, setPreview] =
    useState<Preview | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState("");
  const [qualifiedOnly, setQualifiedOnly] =
    useState(false);

  const [search, setSearch] = useState("");
  type FinalAward = {
    id: string;
    award_name: string;
    recipient_name: string;
    reward_type: string;
    cash_amount: number | null;
    gift_name: string | null;
    status: string;
    reward_id: string | null;
    approved_at: string | null;
    paid_at: string | null;
    payment_notes: string | null;
  };

  const [finalAwards, setFinalAwards] =
    useState<FinalAward[]>([]);

  const [finalPreview, setFinalPreview] =
    useState<Preview | null>(null);

  async function loadFinalHistory(id: string) {
    setLoading(true);
    setError("");
    setFinalAwards([]);
    setFinalPreview(null);

    try {
      const res = await fetch(
        "/api/admin/analytics/challenges",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "history",
            challengeId: id,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      setFinalAwards(data.awards ?? []);
      setFinalPreview(data.challenge.final_results);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load final results."
      );
    } finally {
      setLoading(false);
    }
  }


  async function processAward(
    award: FinalAward,
    action: "approveAward" | "markAwardPaid"
  ) {
    let notes = "";

    if (action === "markAwardPaid") {
      const value = window.prompt(
        "Enter payment confirmation, method or reference. " +
        "Only continue if payment has already been completed."
      );

      if (!value?.trim()) return;
      notes = value.trim();
    }

    const confirmation =
      action === "approveAward"
        ? "Approve this award for " + award.recipient_name + "?"
        : "Confirm that payment has already been sent to " +
          award.recipient_name + "?";

    if (!window.confirm(confirmation)) return;

    setSaving(true);
    setError("");

    try {
      const res = await fetch(
        "/api/admin/analytics/challenges",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            awardId: award.id,
            confirm: true,
            notes,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      await loadFinalHistory(challengeId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process award."
      );
    } finally {
      setSaving(false);
    }
  }

  async function finalizeSelectedChallenge() {
    if (!window.confirm(
      "Finalize this challenge? Results will be locked " +
      "and prize records will be created for approval."
    )) return;

    setSaving(true);
    setError("");

    try {
      const res = await fetch(
        "/api/admin/analytics/challenges",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "finalize",
            challengeId,
            confirm: true,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      setPreview(null);
      await loadChallenges();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to finalize competition."
      );
    } finally {
      setSaving(false);
    }
  }


  const [customPrizes, setCustomPrizes] =
    useState<ChallengePrizes>({
      ...ROYAL_GRIND_PRIZES,
    });

  const [customRules, setCustomRules] =
    useState<ChallengeRules>({
      ...ROYAL_GRIND_RULES,
    });

  const scoringFields: {
    key: keyof ChallengeRules;
    label: string;
  }[] = [
    { key: "teamDiamondStep", label: "Team diamond milestone" },
    { key: "teamDiamondPoints", label: "Points per team milestone" },
    { key: "growthStep", label: "Diamond growth milestone" },
    { key: "growthPoints", label: "Points per growth milestone" },
    { key: "recruitPoints", label: "Points per verified recruit" },
    { key: "recruitLowerThreshold", label: "Recruit diamond milestone 1" },
    { key: "recruitLowerPoints", label: "Recruit milestone 1 points" },
    { key: "recruitUpperThreshold", label: "Recruit diamond milestone 2" },
    { key: "recruitUpperPoints", label: "Recruit milestone 2 points" },
    { key: "liveLowerDays", label: "LIVE milestone 1 days" },
    { key: "liveLowerHours", label: "LIVE milestone 1 hours" },
    { key: "liveLowerPoints", label: "LIVE milestone 1 points" },
    { key: "liveUpperDays", label: "LIVE milestone 2 days" },
    { key: "liveUpperHours", label: "LIVE milestone 2 hours" },
    { key: "liveUpperPoints", label: "LIVE milestone 2 points" },
    { key: "minimumRecruits", label: "Minimum qualified recruits" },
    { key: "minimumDiamonds", label: "Minimum team diamonds" },
  ];

  const [adjustmentPoints, setAdjustmentPoints] =
    useState("");

  const [adjustmentReason, setAdjustmentReason] =
    useState("");

  type Adjustment = {
    id: string;
    points: number;
    reason: string;
    created_at: string;
  };

  const [adjustmentHistory, setAdjustmentHistory] =
    useState<Adjustment[]>([]);

  async function loadAdjustmentHistory(
    managerKey: string
  ) {
    setAdjustmentHistory([]);

    try {
      const res = await fetch(
        "/api/admin/analytics/challenges",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "adjustmentHistory",
            challengeId,
            managerKey,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      setAdjustmentHistory(data.adjustments ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load adjustment history."
      );
    }
  }

  async function adjustPoints(managerKey: string) {
    const points = Number(adjustmentPoints);

    if (
      !Number.isSafeInteger(points) ||
      points === 0 ||
      !adjustmentReason.trim()
    ) {
      setError("Enter points and a reason.");
      return;
    }

    if (!window.confirm(
      "Apply " + points + " points to this agent?"
    )) return;

    setSaving(true);
    setError("");

    try {
      const res = await fetch(
        "/api/admin/analytics/challenges",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "adjustPoints",
            challengeId,
            managerKey,
            points,
            reason: adjustmentReason,
            currentImportId: currentId,
            baselineImportId: baselineId,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      setAdjustmentPoints("");
      setAdjustmentReason("");

      await calculate(true);
      await loadAdjustmentHistory(managerKey);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to adjust points."
      );
    } finally {
      setSaving(false);
    }
  }


  type SavedChallenge = {
    id: string;
    name: string;
    start_date: string;
    end_date: string;
    status: string;
    minimum_recruits: number;
    minimum_diamonds: number;
    scoring_rules: ChallengeRules;
    prizes: unknown;
  };

  const [challenges, setChallenges] =
    useState<SavedChallenge[]>([]);

  const [challengeId, setChallengeId] = useState("");
  const [challengeName, setChallengeName] =
    useState("The Royal Grind");

  const [challengeMonth, setChallengeMonth] =
    useState("");

  const [saving, setSaving] = useState(false);
  const [recruitDates, setRecruitDates] =
    useState<Record<string, string>>({});

  const selectedChallenge = challenges.find(
    (item) => item.id === challengeId
  );

  const activePrizes = selectedChallenge
    ? decodePrizes(selectedChallenge.prizes)
    : ROYAL_GRIND_PRIZES;


  async function loadChallenges() {
    try {
      const res = await fetch(
        "/api/admin/analytics/challenges",
        { cache: "no-store" }
      );

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      const saved: SavedChallenge[] =
        data.challenges ?? [];

      setChallenges(saved);

      setChallengeId((previous) =>
        previous ||
        saved.find((item) =>
          item.status === "active"
        )?.id ||
        ""
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load challenges."
      );
    }
  }

  useEffect(() => {
    void loadChallenges();
  }, []);

  async function createChallenge() {
    setSaving(true);
    setError("");

    try {
      const res = await fetch(
        "/api/admin/analytics/challenges",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "create",
            name: challengeName,
            month: challengeMonth,
            scoringRules: customRules,
            prizes: customPrizes,

          }),
        }
      );

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      setChallengeId(data.challenge.id);
      setPreview(null);
      setCurrentId("");
      setBaselineId("");
      await loadChallenges();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create challenge."
      );
    } finally {
      setSaving(false);
    }
  }

  async function reviewRecruit(
    creatorId: string,
    managerKey: string,
    status: "verified" | "excluded" | "pending"
  ) {
    setSaving(true);
    setError("");

    try {
      const res = await fetch(
        "/api/admin/analytics/challenges",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "reviewRecruit",
            challengeId,
            creatorId,
            managerKey,
            status,
            currentImportId: currentId,
            baselineImportId: baselineId,
            joinedDate:
              recruitDates[managerKey + ":" + creatorId],
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      await calculate(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to review recruit."
      );
    } finally {
      setSaving(false);
    }
  }


  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(
          "/api/admin/analytics/challenges/preview",
          { cache: "no-store" }
        );

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error);
        }

        setImports(data.imports ?? []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load imports."
        );
      }
    }

    void load();
  }, []);

  async function calculate(automatic = false) {
    setLoading(true);
    setError("");
    setPreview(null);

    try {
      const res = await fetch(
        "/api/admin/analytics/challenges/preview",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            currentImportId: currentId,
            baselineImportId: baselineId,
            challengeId,
            automatic,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error);
      }

      setCurrentId(data.currentImport.id);
      setBaselineId(data.baselineImport.id);
      setPreview(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Calculation failed."
      );
    } finally {
      setLoading(false);
    }
  }


  useEffect(() => {
    if (!challengeId || !selectedChallenge) return;

    setFinalPreview(null);
    setFinalAwards([]);

    if (selectedChallenge.status === "finalized") {
      setPreview(null);
      void loadFinalHistory(challengeId);
    } else if (selectedChallenge.status === "active") {
      void calculate(true);
    }
    // Refresh when the selected competition changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeId, selectedChallenge?.status]);

  function exportLeaderboard() {
    if (!preview) return;

    const rows = [
      [
        "Rank",
        "Agent",
        "Team Diamonds",
        "Previous Month",
        "Diamond Growth",
        "Creators",
        "Verified Recruits",
        "50K Recruits",
        "100K Recruits",
        "15 Days 50 Hours",
        "23 Days 80 Hours",
        "Points",
        "Qualified",
      ],
      ...preview.standings.map((agent) => [
        agent.ranking,
        agent.manager_name,
        agent.team_diamonds,
        agent.previous_month_diamonds ?? "",
        agent.diamond_growth ?? "",
        agent.creator_count,
        agent.qualified_recruits,
        agent.recruit_50k,
        agent.recruit_100k,
        agent.live_15_50,
        agent.live_23_80,
        agent.total_points,
        agent.qualified ? "Yes" : "No",
      ]),
    ];

    const csv = rows.map((row) =>
      row.map((value) => {
        let text = String(value);
        if (
          typeof value === "string" &&
          /^[\s]*[=+\-@]/.test(text)
        ) {
          text = "'" + text;
        }
        return '"' +
          text.replace(/"/g, '""') +
          '"';
      }).join(",")
    ).join("\r\n");

    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], {
        type: "text/csv;charset=utf-8;",
      })
    );

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "Royal-Grind-Preview.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const standings = preview?.standings ?? [];

  const visible = standings.filter(
    (agent) =>
      (!qualifiedOnly || agent.qualified) &&
      agent.manager_name.toLowerCase().includes(
        search.toLowerCase()
      )
  );

  const qualified = standings.filter(
    (agent) => agent.qualified
  ).length;

  const totalDiamonds = standings.reduce(
    (sum, agent) => sum + agent.team_diamonds,
    0
  );

  const recruits = standings.reduce(
    (sum, agent) => sum + agent.qualified_recruits,
    0
  );

  const labels: Record<string, string> = {
    teamDiamonds: "Team Diamonds",
    diamondGrowth: "Diamond Growth",
    recruitment: "Recruitment",
    recruit50k: "50K Recruit Milestones",
    recruit100k: "100K Recruit Milestones",
    live15_50: "15 Days / 50 Hours",
    live23_80: "23 Days / 80 Hours",
  };

  return (
    <div className="space-y-6">

      <section className="rounded-3xl border border-[#d3a33c]/30 bg-gradient-to-br from-[#190606] via-black to-[#211506] p-8 text-white">
        <p className="text-xs font-black uppercase tracking-[0.3em] text-[#d3a33c]">
          Royals Bloodline Competition Center
        </p>

        <h2 className="mt-3 text-4xl font-black">
          {selectedChallenge?.name ?? "The Royal Grind"}
        </h2>

        <p className="mt-2 text-gray-400">
          Recruit. Grow. Perform. Win.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-gray-400">
              Cash Prize Pool
            </p>
            <p className="text-3xl font-black text-[#d3a33c]">
              {formatCash(cashPrizeTotal(activePrizes))}
            </p>
          </div>
          <div>
            <p className="text-sm text-gray-400">
              Creator Rewards
            </p>
            <p className="text-3xl font-black text-[#d3a33c]">
              {activePrizes.creatorGift
                ? "3 × " + activePrizes.creatorGift
                : "No creator gifts"}
            </p>
          </div>
        </div>
      </section>

      <section className={panel}>
        <h2 className="text-xl font-black">
          Challenge Management
        </h2>

        <label className="mt-4 block text-sm font-bold">
          Select Saved Challenge
        </label>

        <select
          className={inputClass}
          value={challengeId}
          disabled={saving || loading}
          onChange={(e) => {
            setChallengeId(e.target.value);
            setPreview(null);
            setCurrentId("");
            setBaselineId("");
            setRecruitDates({});
          }}
        >
          <option value="">Select a challenge</option>

          {challenges.map((item) => (
            <option
              key={item.id}
              value={item.id}
              disabled={!["active", "finalized"].includes(item.status)}
            >
              {item.name} · {item.start_date.slice(0, 7)}
              {" · "}{item.status}
            </option>
          ))}
        </select>

        {selectedChallenge && (
          <p className="mt-3 text-sm opacity-70">
            {selectedChallenge.start_date}
            {" through "}
            {selectedChallenge.end_date}
          </p>
        )}

        <details className="mt-5 rounded-xl border border-gray-500/20 p-4">
          <summary className="cursor-pointer font-bold">
            + Create Monthly Challenge
          </summary>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label>
              <span className="text-sm font-bold">
                Challenge Name
              </span>
              <input
                className={inputClass}
                value={challengeName}
                onChange={(e) =>
                  setChallengeName(e.target.value)
                }
              />
            </label>

            <label>
              <span className="text-sm font-bold">
                Competition Month
              </span>
              <input
                type="month"
                className={inputClass}
                value={challengeMonth}
                onChange={(e) =>
                  setChallengeMonth(e.target.value)
                }
              />
            </label>
          </div>

          <details className="mt-5 rounded-xl border border-[#d3a33c]/30 p-4">
            <summary className="cursor-pointer font-black">
              Customize Scoring Rules
            </summary>

            <p className="mt-2 text-sm opacity-60">
              Default values match The Royal Grind.
              Higher milestones replace lower milestones.
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {scoringFields.map((field) => (
                <label key={field.key}>
                  <span className="mb-1 block text-sm font-bold">
                    {field.label}
                  </span>

                  <input
                    type="number"
                    min="0"
                    step="1"
                    className={inputClass}
                    value={customRules[field.key]}
                    disabled={saving || loading}
                    onChange={(e) =>
                      setCustomRules((previous) => ({
                        ...previous,
                        [field.key]: Number(e.target.value),
                      }))
                    }
                  />
                </label>
              ))}
            </div>

            <button
              type="button"
              disabled={saving || loading}
              onClick={() =>
                setCustomRules({
                  ...ROYAL_GRIND_RULES,
                })
              }
              className="mt-4 rounded-lg border border-gray-500/30 px-4 py-2 text-sm font-bold"
            >
              Reset to Royal Grind Defaults
            </button>
          </details>

          <details className="mt-5 rounded-xl border border-[#d3a33c]/30 p-4">
            <summary className="cursor-pointer font-black">
              Customize Prizes
            </summary>

            <p className="mt-2 text-sm opacity-60">
              Set cash prizes in USD. Use zero
              to disable a cash award.
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {([
                ["first", "First Place"],
                ["second", "Second Place"],
                ["third", "Third Place"],
                ["growth", "Diamond Growth Bonus"],
              ] as const).map(([key, label]) => (
                <label key={key}>
                  <span className="mb-1 block text-sm font-bold">
                    {label}
                  </span>

                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    step="0.01"
                    className={inputClass}
                    value={customPrizes[key]}
                    disabled={saving || loading}
                    onChange={(e) =>
                      setCustomPrizes((previous) => ({
                        ...previous,
                        [key]: Number(e.target.value),
                      }))
                    }
                  />
                </label>
              ))}
            </div>

            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-bold">
                Winning Agent's Top 3 Creator Gifts
              </span>

              <input
                className={inputClass}
                value={customPrizes.creatorGift}
                maxLength={100}
                disabled={saving || loading}
                placeholder="Leave blank for no creator gifts"
                onChange={(e) =>
                  setCustomPrizes((previous) => ({
                    ...previous,
                    creatorGift: e.target.value,
                  }))
                }
              />
            </label>

            <div className="mt-5 rounded-xl border border-[#d3a33c]/20 p-4">
              <p className="text-sm opacity-60">
                Total Cash Prize Pool
              </p>

              <p className="mt-1 text-2xl font-black text-[#d3a33c]">
                {formatCash(cashPrizeTotal(customPrizes))}
              </p>

              <p className="mt-1 text-sm opacity-70">
                {customPrizes.creatorGift
                  ? "Plus 3 × " + customPrizes.creatorGift
                  : "No creator gifts"}
              </p>
            </div>

            <button
              type="button"
              disabled={saving || loading}
              onClick={() =>
                setCustomPrizes({
                  ...ROYAL_GRIND_PRIZES,
                })
              }
              className="mt-4 rounded-lg border border-gray-500/30 px-4 py-2 text-sm font-bold"
            >
              Reset to Royal Grind Prizes
            </button>
          </details>

          <button
            type="button"
            disabled={
              saving || loading ||
              !challengeName.trim() ||
              !challengeMonth
            }
            onClick={createChallenge}
            className="mt-4 rounded-xl bg-[#a51d25] px-5 py-3 font-bold text-white disabled:opacity-40"
          >
            {saving ? "Saving..." : "Create Challenge"}
          </button>
        </details>
      </section>

      <section className={panel}>
        <h2 className="text-xl font-black">
          Calculate Challenge Standings
        </h2>

        <p className="mt-1 text-sm opacity-70">
          Select the competition month report and
          the previous full month's official snapshot.
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="space-y-2">
            <span className="text-sm font-bold">
              Current Performance Import
            </span>
            <select
              className={inputClass}
              value={currentId}
              disabled={loading || saving}
              onChange={(e) => {
                setCurrentId(e.target.value);
                setPreview(null);
              }}
            >
              <option value="">
                Select current import
              </option>

              {imports.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.data_period ?? item.imported_at}
                  {" · "}
                  {item.creator_count ?? 0} creators
                  {" · "}
                  {new Date(item.imported_at).toLocaleString()}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-2">
            <span className="text-sm font-bold">
              Previous Month Baseline
            </span>
            <select
              className={inputClass}
              value={baselineId}
              disabled={loading || saving}
              onChange={(e) => {
                setBaselineId(e.target.value);
                setPreview(null);
              }}
            >
              <option value="">
                Select monthly snapshot
              </option>

              {imports
                .filter((item) => item.is_monthly_snapshot)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.snapshot_month ?? item.data_period}
                    {" · "}
                    {item.creator_count ?? 0} creators
                  </option>
                ))}
            </select>
          </label>
        </div>

        <button
          type="button"
          disabled={
            loading || saving ||
            selectedChallenge?.status !== "active" ||
            !challengeId ||
            !currentId ||
            !baselineId ||
            currentId === baselineId
          }
          onClick={() => void calculate()}
          className="mt-5 rounded-xl bg-[#a51d25] px-5 py-3 font-bold text-white disabled:opacity-40"
        >
          {loading
            ? "Calculating..."
            : "Calculate Standings"}
        </button>

        <button
          type="button"
          disabled={loading || saving || selectedChallenge?.status !== "active"}
          onClick={() => void calculate(true)}
          className="ml-3 mt-5 rounded-xl border border-[#d3a33c]/40 bg-[#d3a33c]/10 px-5 py-3 font-bold disabled:opacity-40"
        >
          {loading
            ? "Updating..."
            : "Refresh Latest Backstage Data"}
        </button>

        {preview && (
          <div className="mt-4 rounded-xl border border-gray-500/20 p-4 text-sm">
            <p>
              <strong>Current report:</strong>
              {" "}{preview.currentImport.data_period}
            </p>
            <p className="mt-1">
              <strong>Previous month:</strong>
              {" "}{preview.baselineImport.data_period}
            </p>
            <p className="mt-1 text-xs opacity-60">
              Last calculated:
              {" "}
              {new Date(preview.calculatedAt).toLocaleString()}
            </p>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-500">
            {error}
          </p>
        )}
      </section>

      {selectedChallenge?.status === "finalized" && (
        <section className={panel}>
          <p className="text-sm font-bold text-green-500">
            FINALIZED · RESULTS LOCKED
          </p>

          <h2 className="mt-2 text-2xl font-black">
            Competition History
          </h2>

          {finalPreview && (
            <>
              <p className="mt-3 text-sm opacity-70">
                Final report: {finalPreview.currentImport.data_period}
              </p>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left text-sm">
                  <thead>
                    <tr>
                      {["Rank", "Agent", "Diamonds", "Recruits",
                        "Points", "Qualified"].map((label) => (
                        <th key={label} className="p-3">{label}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {finalPreview.standings.map((agent) => (
                      <tr key={agent.manager_key}
                        className="border-t border-gray-500/20">
                        <td className="p-3">{agent.ranking}</td>
                        <td className="p-3 font-bold">{agent.manager_name}</td>
                        <td className="p-3">{format(agent.team_diamonds)}</td>
                        <td className="p-3">{agent.qualified_recruits}</td>
                        <td className="p-3 font-black text-[#d3a33c]">
                          {agent.total_points}
                        </td>
                        <td className="p-3">
                          {agent.qualified ? "Yes" : "No"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <h3 className="mt-6 text-xl font-black">
            Final Prize Recipients
          </h3>

          {finalAwards.map((award) => (
            <div key={award.id}
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d3a33c]/25 p-4">
              <div>
                <p className="text-xs opacity-60">
                  {award.award_name}
                </p>
                <p className="font-bold">
                  {award.recipient_name}
                </p>
              </div>

              <div>
                <p className="font-black text-[#d3a33c]">
                  {award.reward_type === "cash"
                    ? formatCash(Number(award.cash_amount))
                    : award.gift_name}
                </p>
                <p className="text-xs font-bold uppercase opacity-70">
                  {award.status === "paid"
                    ? "Delivered / Paid"
                    : award.status === "pending"
                      ? "Pending Delivery"
                      : award.status === "approved"
                        ? "Approved - Awaiting Payment"
                        : "Awaiting Approval"}
                </p>

                {award.approved_at && (
                  <p className="mt-1 text-xs opacity-60">
                    Approved: {new Date(
                      award.approved_at
                    ).toLocaleString()}
                  </p>
                )}

                {award.paid_at && (
                  <p className="mt-1 text-xs text-green-600">
                    Completed: {new Date(
                      award.paid_at
                    ).toLocaleString()}
                  </p>
                )}

                {award.payment_notes && (
                  <p className="mt-1 text-xs opacity-70">
                    {award.payment_notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {award.status === "projected" && (
                  <button
                    type="button"
                    disabled={saving || loading}
                    onClick={() =>
                      processAward(award, "approveAward")
                    }
                    className="rounded-lg bg-green-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                  >
                    Approve Award
                  </button>
                )}

                {award.status === "approved" &&
                  award.reward_type === "cash" && (
                  <button
                    type="button"
                    disabled={saving || loading}
                    onClick={() =>
                      processAward(award, "markAwardPaid")
                    }
                    className="rounded-lg bg-[#a51d25] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                  >
                    Confirm Payment
                  </button>
                )}

                {award.reward_id && (
                  <a
                    href="/crownlink/admin/rewards"
                    className="rounded-lg border border-[#d3a33c]/30 px-4 py-2 text-sm font-bold"
                  >
                    Open Rewards Center
                  </a>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {preview && selectedChallenge?.status === "active" && (
        <section className={panel}>
          <h2 className="text-xl font-black">
            Competition Finalization
          </h2>
          <p className="mt-2 text-sm opacity-70">
            Finalization requires a completed monthly
            snapshot and all recruitment reviews.
            No payments are automatically issued.
          </p>

          <button
            type="button"
            disabled={saving || loading ||
              preview.pendingRecruitCount > 0 ||
              preview.winners.requiresTieReview ||
              preview.winners.missingBaseline}
            onClick={finalizeSelectedChallenge}
            className="mt-4 rounded-xl bg-[#a51d25] px-5 py-3 font-bold text-white disabled:opacity-40"
          >
            Finalize and Lock Competition
          </button>
        </section>
      )}

      {preview && (
        <>
          <section className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
            <strong>Provisional results.</strong>
            {" "}
            {preview.pendingRecruitCount} potential
            recruits require verification.
            Results are not final and no rewards
            have been issued.
            {preview.winners.missingBaseline && (
              <p className="mt-1">
                Some agents have no confirmed
                previous-month diamond baseline.
              </p>
            )}
          </section>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              ["Participating Agents", standings.length],
              ["Qualified Agents", qualified],
              ["Team Diamonds", totalDiamonds],
              ["Verified Recruits", recruits],
            ].map(([label, value]) => (
              <section key={label} className={panel}>
                <p className="text-xs font-bold uppercase opacity-60">
                  {label}
                </p>
                <p className="mt-2 text-2xl font-black">
                  {Number(value).toLocaleString()}
                </p>
              </section>
            ))}
          </div>

          <section className={panel}>
            <h2 className="text-xl font-black">
              Projected Prize Positions
            </h2>

            <p className="mt-1 text-xs opacity-60">
              Based on verified qualifications only.
            </p>

            <div className="mt-4 grid gap-3 md:grid-cols-4">
              {[
                {
                  label: "First Place",
                  prize: formatCash(activePrizes.first),
                  agent: preview.winners.first,
                },
                {
                  label: "Second Place",
                  prize: formatCash(activePrizes.second),
                  agent: preview.winners.second,
                },
                {
                  label: "Third Place",
                  prize: formatCash(activePrizes.third),
                  agent: preview.winners.third,
                },
                {
                  label: "Growth Bonus",
                  prize: formatCash(activePrizes.growth),
                  agent: preview.winners.growthWinner,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-[#d3a33c]/25 p-4"
                >
                  <p className="text-xs font-bold opacity-60">
                    {item.label}
                  </p>
                  <p className="my-2 text-2xl font-black text-[#d3a33c]">
                    {item.prize}
                  </p>
                  <p className="font-bold">
                    {item.agent?.manager_name ??
                      "Not qualified yet"}
                  </p>
                </div>
              ))}
            </div>

            {preview.winners.requiresTieReview && (
              <p className="mt-3 text-sm text-amber-600">
                Equal results detected. Admin review
                is required before awarding prizes.
              </p>
            )}

            {activePrizes.creatorGift && preview.winners.topCreators.length > 0 && (
              <div className="mt-5">
                <h3 className="font-bold">
                  Projected {activePrizes.creatorGift} Recipients
                </h3>
                {preview.winners.topCreators.map(
                  (creator) => (
                    <p
                      key={creator.creatorId}
                      className="mt-2 text-sm"
                    >
                      @{creator.username}
                      {" · "}
                      {format(creator.diamonds)} diamonds
                    </p>
                  )
                )}
              </div>
            )}
          </section>

          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-black">
                Agent Leaderboard
              </h2>

              <button
                onClick={exportLeaderboard}
                className="rounded-lg border border-gray-500/30 px-4 py-2 text-sm font-bold"
              >
                Export CSV
              </button>
            </div>

            <div className="my-4 flex flex-wrap gap-3">
              <input
                className="rounded-lg border border-gray-500/30 bg-transparent p-2"
                placeholder="Search agents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={qualifiedOnly}
                  onChange={(e) =>
                    setQualifiedOnly(e.target.checked)
                  }
                />
                Qualified agents only
              </label>
            </div>

            {visible.map((agent) => (
              <div
                key={agent.manager_key}
                className="mb-3 overflow-hidden rounded-xl border border-gray-500/20"
              >
                <button
                  type="button"
                  disabled={saving || loading}
                  onClick={() => {
                    setAdjustmentPoints("");
                    setAdjustmentReason("");
                    setAdjustmentHistory([]);

                    if (expanded === agent.manager_key) {
                      setExpanded("");
                    } else {
                      setExpanded(agent.manager_key);
                      void loadAdjustmentHistory(agent.manager_key);
                    }
                  }}
                  className="grid w-full grid-cols-2 items-center gap-4 p-4 text-left lg:grid-cols-5"
                >
                  <div>
                    <p className="text-xs opacity-60">
                      Rank #{agent.ranking}
                    </p>
                    <p className="font-black">
                      {agent.manager_name}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs opacity-60">
                      Diamonds
                    </p>
                    <p className="font-bold">
                      {format(agent.team_diamonds)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs opacity-60">
                      Growth
                    </p>
                    <p className="font-bold">
                      {format(agent.diamond_growth)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs opacity-60">
                      Qualification
                    </p>
                    <p className={
                      agent.qualified
                        ? "font-bold text-green-500"
                        : "font-bold text-amber-600"
                    }>
                      {agent.qualified
                        ? "Qualified"
                        : "Not Qualified"}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl font-black text-[#d3a33c]">
                      {format(agent.total_points)}
                    </p>
                    <p className="text-xs opacity-60">
                      Points
                    </p>
                  </div>
                </button>

                {expanded === agent.manager_key && (
                  <div className="space-y-5 border-t border-gray-500/20 p-5">

                    <div>
                      <h3 className="font-black">
                        Qualification Progress
                      </h3>

                      {[
                        {
                          label: "Verified New Recruits",
                          value: agent.qualified_recruits,
                          target: selectedChallenge?.minimum_recruits ?? 5,
                        },
                        {
                          label: "Team Diamonds",
                          value: agent.team_diamonds,
                          target: selectedChallenge?.minimum_diamonds ?? 250000,
                        },
                      ].map((goal) => (
                        <div
                          key={goal.label}
                          className="mt-3"
                        >
                          <div className="mb-2 flex justify-between text-sm">
                            <span>{goal.label}</span>
                            <strong>
                              {format(goal.value)}
                              {" / "}
                              {format(goal.target)}
                            </strong>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-gray-500/20">
                            <div
                              className="h-full rounded-full bg-[#d3a33c]"
                              style={{
                                width:
                                  Math.min(
                                    100,
                                    goal.target === 0 ? 100 : goal.value /
                                      goal.target * 100
                                  ) + "%",
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div>
                      <h3 className="font-black">
                        Points Breakdown
                      </h3>

                      {Object.entries(
                        agent.points_breakdown
                      ).map(([key, points]) => (
                        <div
                          key={key}
                          className="flex justify-between border-b border-gray-500/10 py-2 text-sm"
                        >
                          <span>
                            {labels[key] ?? key}
                          </span>
                          <strong>
                            {format(points)} pts
                          </strong>
                        </div>
                      ))}
                    </div>

                    <section className="rounded-xl border border-gray-500/20 p-4">
                      <div className="flex justify-between">
                        <h3 className="font-black">
                          Manual Point Adjustments
                        </h3>
                        <strong>
                          {agent.adjustment_points > 0 ? "+" : ""}
                          {agent.adjustment_points} pts
                        </strong>
                      </div>

                      <p className="mt-2 text-sm opacity-60">
                        Award or deduct points with
                        a documented reason.
                      </p>

                      <div className="mt-4 grid gap-3 md:grid-cols-3">
                        <input
                          type="number"
                          step="1"
                          className={inputClass}
                          placeholder="Points, e.g. -10"
                          value={adjustmentPoints}
                          onChange={(e) =>
                            setAdjustmentPoints(e.target.value)
                          }
                        />

                        <input
                          className={inputClass + " md:col-span-2"}
                          placeholder="Required adjustment reason"
                          value={adjustmentReason}
                          maxLength={500}
                          onChange={(e) =>
                            setAdjustmentReason(e.target.value)
                          }
                        />
                      </div>

                      <button
                        type="button"
                        disabled={
                          saving || loading ||
                          !adjustmentPoints ||
                          !adjustmentReason.trim()
                        }
                        onClick={() =>
                          adjustPoints(agent.manager_key)
                        }
                        className="mt-3 rounded-xl bg-[#a51d25] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
                      >
                        Apply Adjustment
                      </button>

                      <h4 className="mt-5 text-sm font-bold">
                        Adjustment History
                      </h4>

                      {adjustmentHistory.length === 0 && (
                        <p className="mt-2 text-xs opacity-60">
                          No adjustment history loaded.
                        </p>
                      )}

                      {adjustmentHistory.map((item) => (
                        <div
                          key={item.id}
                          className="mt-3 border-t border-gray-500/10 pt-3 text-sm"
                        >
                          <div className="flex justify-between">
                            <strong>{item.reason}</strong>
                            <strong>
                              {item.points > 0 ? "+" : ""}
                              {item.points} pts
                            </strong>
                          </div>
                          <p className="text-xs opacity-60">
                            {new Date(item.created_at).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </section>

                    <div className="overflow-x-auto">
                      <h3 className="mb-3 font-black">
                        Creator Contributions
                      </h3>

                      <table className="w-full whitespace-nowrap text-left text-sm">
                        <thead>
                          <tr className="opacity-60">
                            {[
                              "Creator",
                              "Diamonds",
                              "LIVE Days",
                              "LIVE Hours",
                              "New Recruit",
                              "Points",
                            ].map((label) => (
                              <th
                                key={label}
                                className="p-2"
                              >
                                {label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {agent.creator_breakdown.map(
                            (creator) => (
                              <tr
                                key={creator.creatorId}
                                className="border-t border-gray-500/10"
                              >
                                <td className="p-2">
                                  @{creator.username}
                                </td>
                                <td className="p-2">
                                  {format(creator.diamonds)}
                                </td>
                                <td className="p-2">
                                  {creator.liveDays}
                                </td>
                                <td className="p-2">
                                  {creator.liveHours.toFixed(1)}
                                </td>
                                <td className="p-2">
                                  {creator.isNewRecruit
                                    ? "Yes"
                                    : "No"}
                                </td>
                                <td className="p-2 font-bold">
                                  {creator.totalPoints}
                                </td>
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {visible.length === 0 && (
              <p className="p-4 text-sm opacity-60">
                No agents match your filters.
              </p>
            )}
          </section>

          <section className={panel}>
            <h2 className="text-xl font-black">
              Recruitment Review
            </h2>

            <p className="mt-1 text-sm opacity-60">
              Potential additions to agent teams
              detected by comparing snapshots.
            </p>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left text-sm">
                <thead>
                  <tr className="opacity-60">
                    {[
                      "Creator",
                      "Current Agent",
                      "Previous Agent",
                      "Status",
                      "Review",
                    ].map((label) => (
                      <th key={label} className="p-3">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {preview.recruitmentCandidates
                    .filter((candidate) =>
                      !candidate.previousManager?.trim()
                    )
                    .map(
                    (creator) => (
                      <tr
                        key={creator.managerKey + ":" + creator.creatorId}
                        className="border-t border-gray-500/10"
                      >
                        <td className="p-3 font-bold">
                          @{creator.username}
                        </td>
                        <td className="p-3">
                          {creator.managerName}
                        </td>
                        <td className="p-3">
                          {creator.previousManager ?? "New"}
                        </td>
                        <td className="p-3 text-amber-600">
                          {creator.status}
                        </td>

                        <td className="p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="date"
                              min={selectedChallenge?.start_date}
                              max={selectedChallenge?.end_date}
                              value={
                                recruitDates[
                                  creator.managerKey + ":" + creator.creatorId
                                ] ?? ""
                              }
                              onChange={(e) =>
                                setRecruitDates((previous) => ({
                                  ...previous,
                                  [creator.managerKey + ":" + creator.creatorId]:
                                    e.target.value,
                                }))
                              }
                              className="rounded-lg border border-gray-500/30 bg-transparent p-2"
                            />

                            <button
                              disabled={saving || loading}
                              onClick={() =>
                                reviewRecruit(
                                  creator.creatorId,
                                  creator.managerKey,
                                  "verified"
                                )
                              }
                              className="rounded-lg bg-green-700 px-3 py-2 text-xs font-bold text-white"
                            >
                              Verify
                            </button>

                            <button
                              disabled={saving || loading}
                              onClick={() =>
                                reviewRecruit(
                                  creator.creatorId,
                                  creator.managerKey,
                                  "excluded"
                                )
                              }
                              className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white"
                            >
                              Exclude
                            </button>

                            <button
                              disabled={saving || loading}
                              onClick={() =>
                                reviewRecruit(
                                  creator.creatorId,
                                  creator.managerKey,
                                  "pending"
                                )
                              }
                              className="rounded-lg border border-gray-500/30 px-3 py-2 text-xs font-bold"
                            >
                              Reset
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>

            <p className="mt-3 text-xs opacity-60">
              Verify the date each creator joined
              their agent's team before approving.
              Points recalculate after each review.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
