import Link from "next/link";
import PlatformIcon from "@/components/platform/PlatformIcon";
import "./admin-dashboard.css";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export default async function CrownLinkAdminPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/bloodline-arena/login");
  }

  const { data: userRole, error: roleError } = await supabase
    .from("user_roles")
    .select("role, status")
    .eq("user_id", user.id)
    .single();

  if (
    roleError ||
    !userRole ||
    userRole.role !== "admin" ||
    userRole.status !== "active"
  ) {
    redirect("/bloodline-arena");
  }

  const adminSupabase = createAdminClient();

  const { data: agentCode } = await adminSupabase
    .from("crownlink_agent_codes")
    .select("id, status")
    .eq("agent_user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  const hasAgentAccess = Boolean(agentCode);

  /*
    PENDING CREATOR ANALYTICS LINK REQUESTS
  */
  const {
    count: pendingAnalyticsLinkCount,
    error: pendingAnalyticsLinkError,
  } = await adminSupabase
    .from("creator_analytics_link_requests")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("status", "pending");

  if (pendingAnalyticsLinkError) {
    console.error(
      "Pending analytics link count error:",
      pendingAnalyticsLinkError
    );
  }

  const analyticsLinkCount =
    pendingAnalyticsLinkCount ?? 0;

  /*
    PENDING REWARDS
  */
  const {
    count: pendingRewardCount,
    error: pendingRewardError,
  } = await adminSupabase
    .from("rewards")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("dropped", false);

  if (pendingRewardError) {
    console.error(
      "Pending rewards count error:",
      pendingRewardError
    );
  }

  const rewardCount =
    pendingRewardCount ?? 0;

  const groups = [
    {
      title: "Battle operations",
      description: "Manage events and competitive activity.",
      items: [
        { title: "Events", description: "Create events and manage signups.", path: "events", icon: "calendar" },
        { title: "Matchmaking", description: "Generate and manage creator matchups.", path: "matchmaking", icon: "swords" },
        { title: "Battles", description: "Attendance, scores and replacements.", path: "battles", icon: "swords" },
        { title: "Schedule Export", description: "Export finalized battle schedules.", path: "schedule-export", icon: "calendar" },
      ],
    },
    {
      title: "Network management",
      description: "Manage your people, accounts and access.",
      items: [
        { title: "Creators", description: "Creator accounts, status and access.", path: "creators", icon: "users" },
        { title: "Agents", description: "Registration codes and permissions.", path: "agents", icon: "profile" },
        { title: "Agencies", description: "Manage approved network agencies.", path: "agencies", icon: "globe" },
        { title: "Support Tickets", description: "Review creator and agent requests.", path: "support", icon: "support" },
      ],
    },
    {
      title: "Platform tools",
      description: "Manage content, education and communication.",
      items: [
        { title: "Flyer Studio", description: "Design templates and promotional flyers.", path: "flyers", icon: "image" },
        { title: "Royals Academy", description: "Manage classes and attendance.", path: "academy", icon: "academy" },
        { title: "Notification Center", description: "Manage network announcements.", path: "announcements", icon: "bell" },
        { title: "Website Management", description: "Content, drafts, previews and publishing.", path: "website", icon: "globe" },
      ],
    },
    {
      title: "Reporting and history",
      description: "Review competitive performance and results.",
      items: [
        { title: "Event Leaderboard", description: "Live and final event standings.", path: "leaderboard", icon: "analytics" },
        { title: "Past Events & Results", description: "Archived scores and attendance.", path: "results", icon: "calendar" },
      ],
    },
  ] as const;

  return (
    <main className="rb-admin-dashboard">
      <header className="rb-admin-heading">
        <div>
          <p className="rb-admin-eyebrow">Bloodline Arena / Administration</p>
          <h1>Admin Center</h1>
          <p className="rb-admin-muted">
            Manage your network, competitive events and platform operations.
          </p>
        </div>
        <Link
          href="/bloodline-arena/admin/events"
          className="rb-admin-primary"
        >
          <PlatformIcon name="calendar" />
          Manage events
        </Link>
      </header>

      <section className="rb-admin-metrics" aria-label="Operational overview">
        <Link href="/bloodline-arena/admin/rewards" className="rb-admin-metric">
          <div className="rb-admin-metric-top">
            <span>Pending rewards</span>
            <PlatformIcon name="swords" />
          </div>
          <strong>{pendingRewardError ? "—" : rewardCount.toLocaleString()}</strong>
          <small>{pendingRewardError ? "Count unavailable" : "Rewards awaiting fulfillment"}</small>
        </Link>

        <Link href="/bloodline-arena/admin/analytics-links" className="rb-admin-metric">
          <div className="rb-admin-metric-top">
            <span>Analytics requests</span>
            <PlatformIcon name="analytics" />
          </div>
          <strong>{pendingAnalyticsLinkError ? "—" : analyticsLinkCount.toLocaleString()}</strong>
          <small>{pendingAnalyticsLinkError ? "Count unavailable" : "Pending creator link requests"}</small>
        </Link>

        <div className="rb-admin-metric">
          <div className="rb-admin-metric-top">
            <span>Workspace access</span>
            <PlatformIcon name="settings" />
          </div>
          <strong className="rb-admin-role">Administrator</strong>
          <small>Active administrator account</small>
        </div>
      </section>

      <section className="rb-admin-attention">
        <div className="rb-admin-section-heading">
          <h2>Needs attention</h2>
          <p>Review outstanding requests and operational tasks.</p>
        </div>

        <div className="rb-admin-attention-list">
          <Link href="/bloodline-arena/admin/rewards">
            <span className="rb-admin-icon"><PlatformIcon name="swords" /></span>
            <div>
              <strong>Reward fulfillment</strong>
              <small>Review and process outstanding rewards.</small>
            </div>
            <span className="rb-admin-count">
              {pendingRewardError ? "Unavailable" : rewardCount}
            </span>
            <PlatformIcon name="chevron" />
          </Link>

          <Link href="/bloodline-arena/admin/analytics-links">
            <span className="rb-admin-icon"><PlatformIcon name="analytics" /></span>
            <div>
              <strong>Analytics link requests</strong>
              <small>Review creator account connections.</small>
            </div>
            <span className="rb-admin-count">
              {pendingAnalyticsLinkError ? "Unavailable" : analyticsLinkCount}
            </span>
            <PlatformIcon name="chevron" />
          </Link>

          <Link href="/bloodline-arena/admin/support">
            <span className="rb-admin-icon"><PlatformIcon name="support" /></span>
            <div>
              <strong>Support tickets</strong>
              <small>Review incoming support requests.</small>
            </div>
            <PlatformIcon name="chevron" />
          </Link>
        </div>
      </section>

      <div className="rb-admin-groups">
        {groups.map((group) => (
          <section key={group.title} className="rb-admin-group">
            <div className="rb-admin-section-heading">
              <h2>{group.title}</h2>
              <p>{group.description}</p>
            </div>
            <div className="rb-admin-tools">
              {group.items.map((item) => (
                <Link
                  key={item.path}
                  href={"/bloodline-arena/admin/" + item.path}
                  className="rb-admin-tool"
                >
                  <span className="rb-admin-icon">
                    <PlatformIcon name={item.icon} />
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <small>{item.description}</small>
                  </div>
                  <PlatformIcon name="chevron" />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      <section className="rb-admin-switch">
        <div>
          <h2>Switch workspace</h2>
          <p>Access other available views of the platform.</p>
        </div>
        <div className="rb-admin-switch-links">
          <Link href="/portal">Member Portal</Link>
          <Link href="/bloodline-arena">Creator View</Link>
          {hasAgentAccess && (
            <Link href="/bloodline-arena/agent">Agent Dashboard</Link>
          )}
        </div>
      </section>
    </main>
  );
}
