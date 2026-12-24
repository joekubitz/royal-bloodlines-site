import "./reward-center.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import RewardActions from "./RewardActions";
import RewardProofButton from "./RewardProofButton";

type Reward = {
  id: string;
  reward_month: string | null;
  who_drop: string | null;
  reward_type: string | null;
  reward_name: string | null;
  handle: string;
  level: string | null;
  gift: string | null;
  coins: number | null;
  money: number | string | null;
  agent: string | null;
  receiving_agent: string | null;
  dropped: boolean;
  dropped_at: string | null;
  dropped_by: string | null;
  dropped_by_name: string | null;
  proof_url: string | null;
  drop_notes: string | null;
  typical_live_times: {
    text?: string;
  } | null;
  live_timezone: string | null;
  live_times_updated_at: string | null;
  created_at: string;
};

function formatMoney(value: number | string | null) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function formatNumber(value: number | null) {
  return new Intl.NumberFormat("en-US").format(value ?? 0);
}

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatTimezone(value: string | null) {
  switch (value) {
    case "America/New_York":
      return "Eastern Time";
    case "America/Chicago":
      return "Central Time";
    case "America/Denver":
      return "Mountain Time";
    case "America/Los_Angeles":
      return "Pacific Time";
    default:
      return value || "—";
  }
}

type SearchParams = Promise<{
  tab?: string;
  q?: string;
}>;

export default async function RewardsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;

  const activeTab =
    params.tab === "dropped"
      ? "dropped"
      : "pending";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/crownlink/login");
  }

  const { data: roleRow, error: roleError } =
    await supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

  if (roleError) {
    console.error(
      "Rewards role lookup error:",
      roleError
    );

    redirect("/crownlink");
  }

  if (
    !roleRow ||
    roleRow.status !== "active" ||
    roleRow.role !== "admin"
  ) {
    redirect("/crownlink");
  }

  const admin = createAdminClient();

  const { data: rewardsData, error } =
    await admin
      .from("rewards")
      .select(
        `
        id,
        reward_month,
        who_drop,
        reward_type,
        reward_name,
        handle,
        level,
        gift,
        coins,
        money,
        agent,
        receiving_agent,
        dropped,
        dropped_at,
        dropped_by,
        dropped_by_name,
        proof_url,
        drop_notes,
        typical_live_times,
        live_timezone,
        live_times_updated_at,
        created_at
        `
      )
      .order("dropped", {
        ascending: true,
      })
      .order("created_at", {
        ascending: false,
      });

  if (error) {
    console.error(
      "Rewards load error:",
      error
    );
  }

  const rewards =
    (rewardsData ?? []) as Reward[];

  const pendingRewards =
    rewards.filter(
      (reward) => !reward.dropped
    );

  const droppedRewards =
    rewards.filter(
      (reward) => reward.dropped
    );

  const pendingCoins =
    pendingRewards.reduce(
      (total, reward) =>
        total +
        Number(reward.coins ?? 0),
      0
    );

  const pendingMoney =
    pendingRewards.reduce(
      (total, reward) =>
        total +
        Number(reward.money ?? 0),
      0
    );

  const query =
    typeof params.q === "string" ? params.q.trim() : "";

  const normalizedQuery = query.toLowerCase().replace(/^@/, "");

  const displayedRewards = (
    activeTab === "dropped"
      ? droppedRewards
      : pendingRewards
  ).filter((reward) =>
    !normalizedQuery ||
    [
      reward.handle,
      reward.gift,
      reward.agent,
      reward.receiving_agent,
      reward.reward_name,
      reward.reward_type,
      reward.reward_month,
      reward.level,
    ].some((value) =>
      String(value ?? "").toLowerCase().includes(normalizedQuery)
    )
  );

  const base = "/bloodline-arena/admin/rewards";

  const metrics = [
    { label: "Pending rewards", value: pendingRewards.length },
    { label: "Fulfilled rewards", value: droppedRewards.length },
    { label: "Outstanding coins", value: formatNumber(pendingCoins) },
    { label: "Outstanding value", value: formatMoney(pendingMoney) },
  ];

  return (
    <main className="rb-reward-center">
      <header className="rb-reward-header">
        <div>
          <p className="rb-reward-eyebrow">Reporting &amp; Results</p>
          <h1>Reward Management</h1>
          <p>Manage creator rewards and track fulfillment.</p>
        </div>
        <Link href={`${base}/import`} className="rb-reward-primary">
          + Import Rewards
        </Link>
      </header>

      <div className="rb-reward-metrics">
        {metrics.map((metric) => (
          <div key={metric.label} className="rb-reward-metric">
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
          </div>
        ))}
      </div>

      {error && (
        <div role="alert" className="rb-reward-error">
          Rewards could not be loaded. Please refresh and try again.
        </div>
      )}

      <div className="rb-reward-panel">
        <nav className="rb-reward-tabs" aria-label="Reward status">
          <Link
            href={`${base}?tab=pending&q=${encodeURIComponent(query)}`}
            aria-current={activeTab === "pending" ? "page" : undefined}
          >
            Pending <span>{pendingRewards.length}</span>
          </Link>
          <Link
            href={`${base}?tab=dropped&q=${encodeURIComponent(query)}`}
            aria-current={activeTab === "dropped" ? "page" : undefined}
          >
            Fulfilled <span>{droppedRewards.length}</span>
          </Link>
        </nav>

        <div className="rb-reward-toolbar">
          <form action={base} method="get">
            <input type="hidden" name="tab" value={activeTab} />
            <input
              type="search"
              name="q"
              aria-label="Search rewards"
              placeholder="Search creator, gift or agent..."
              defaultValue={query}
              key={query}
            />
            <button type="submit">Search</button>
            {query && (
              <Link href={`${base}?tab=${activeTab}`}>Clear</Link>
            )}
          </form>
          <span>{displayedRewards.length} rewards</span>
        </div>

        {displayedRewards.length === 0 ? (
          <div className="rb-reward-empty">
            <h2>
              {error
                ? "Unable to load rewards"
                : query
                  ? "No matching rewards"
                  : activeTab === "dropped"
                    ? "No fulfilled rewards yet"
                    : "You're all caught up"}
            </h2>
            <p>
              {query
                ? "Try a different search."
                : "Reward records will appear here."}
            </p>
          </div>
        ) : (
          <div className="rb-reward-list">
            <div className="rb-reward-columns" aria-hidden="true">
              <span>Creator / Reward</span>
              <span>Gift</span>
              <span>Coins</span>
              <span>Value</span>
              <span>Status</span>
              <span>Details</span>
            </div>

            {displayedRewards.map((reward) => (
              <details className="rb-reward-record" key={reward.id}>
                <summary className="rb-reward-row">
                  <div className="rb-reward-identity">
                    <strong>@{reward.handle}</strong>
                    <small>{reward.reward_name || "Reward"}</small>
                  </div>

                  <span className="rb-reward-gift">
                    {reward.gift || "—"}
                  </span>

                  <span className="rb-reward-coins">
                    {formatNumber(reward.coins)}
                  </span>

                  <strong className="rb-reward-value">
                    {formatMoney(reward.money)}
                  </strong>

                  <span className={
                    "rb-reward-status " +
                    (reward.dropped
                      ? "fulfilled"
                      : reward.typical_live_times?.text
                        ? "ready"
                        : "waiting")
                  }>
                    {reward.dropped
                      ? "Fulfilled"
                      : reward.typical_live_times?.text
                        ? "LIVE times submitted"
                        : "Waiting on creator"}
                  </span>

                  <span className="rb-reward-expand">
                    <span className="rb-reward-expand-label">Details</span>
                    <span aria-hidden="true">⌄</span>
                  </span>
                </summary>

                <div className="rb-reward-detail">
                  <div className="rb-reward-detail-grid">
                    {[
                      ["Reward type", reward.reward_type],
                      ["Month", reward.reward_month],
                      ["Agent", reward.agent],
                      ["Receiving agent", reward.receiving_agent],
                      ["Level", reward.level],
                      ["Responsible party", reward.who_drop],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <small>{label}</small>
                        <strong>{value || "—"}</strong>
                      </div>
                    ))}

                    {reward.dropped && (
                      <>
                        <div>
                          <small>Dropped on</small>
                          <strong>{formatDate(reward.dropped_at)}</strong>
                        </div>
                        <div>
                          <small>Dropped by</small>
                          <strong>{reward.dropped_by_name || "Admin"}</strong>
                        </div>
                      </>
                    )}
                  </div>

                  {!reward.dropped && (
                    <div className="rb-reward-live">
                      <h3>Creator LIVE availability</h3>
                      {reward.typical_live_times?.text ? (
                        <>
                          <p className="rb-reward-pre">
                            {reward.typical_live_times.text}
                          </p>
                          <p>{formatTimezone(reward.live_timezone)}</p>
                          {reward.live_times_updated_at && (
                            <small>
                              Submitted {formatDate(reward.live_times_updated_at)}
                            </small>
                          )}
                        </>
                      ) : (
                        <p>The creator has not submitted LIVE times yet.</p>
                      )}
                      <small>
                        Availability is a guide, not a guaranteed delivery time.
                      </small>
                    </div>
                  )}

                  {reward.dropped && reward.drop_notes && (
                    <div className="rb-reward-live">
                      <h3>Delivery notes</h3>
                      <p className="rb-reward-pre">{reward.drop_notes}</p>
                    </div>
                  )}

                  <div className="rb-reward-actions">
                    {reward.dropped ? (
                      <RewardProofButton proofPath={reward.proof_url} />
                    ) : (
                      <RewardActions
                        rewardId={reward.id}
                        dropped={reward.dropped}
                      />
                    )}
                  </div>
                </div>
              </details>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
