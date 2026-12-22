import "./agent-dashboard.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import AgentBattleProfileForm from "./AgentBattleProfileForm";

export default async function CrownLinkAgentDashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/bloodline-arena/login");
  }

  const { data: userRole } = await supabase
    .from("user_roles")
    .select(`
      role,
      status,
      can_manage_events,
      can_run_matchmaking,
      can_export_schedule,
      can_view_leaderboard
    `)
    .eq("user_id", user.id)
    .single();

  if (
    !userRole ||
    !["agent", "admin"].includes(userRole.role) ||
    userRole.status !== "active"
  ) {
    redirect("/bloodline-arena/login");
  }

  const adminSupabase = createAdminClient();

  const [
    { data: agentProfile },
    { data: agentCode },
    { data: creators },
  ] = await Promise.all([
    adminSupabase
      .from("crownlink_profiles")
      .select(`
        user_id,
        display_name,
        tiktok_username,
        agency_name,
        diamond_level,
        profile_photo_url,
        profile_status
      `)
      .eq("user_id", user.id)
      .maybeSingle(),

    adminSupabase
      .from("crownlink_agent_codes")
      .select(`
        code,
        status
      `)
      .eq("agent_user_id", user.id)
      .maybeSingle(),

    adminSupabase
      .from("crownlink_profiles")
      .select(`
        user_id,
        display_name,
        tiktok_username,
        agency_name,
        diamond_level,
        profile_photo_url,
        profile_status
      `)
      .eq("agent_user_id", user.id)
      .order("display_name", { ascending: true }),
  ]);

  const activeCreators =
    creators?.filter(
      (creator) => creator.profile_status === "active"
    ) ?? [];

  const displayName =
    agentProfile?.display_name?.trim() ||
    (agentProfile?.tiktok_username
      ? `@${agentProfile.tiktok_username}`
      : "Agent");

  const isAdmin = userRole.role === "admin";

  const hasAdminTools =
    userRole.can_manage_events ||
    userRole.can_run_matchmaking ||
    userRole.can_export_schedule ||
    userRole.can_view_leaderboard;


  const tools = [
    { title: "Team Events", description: "Manage your team's event participation.", href: "/bloodline-arena/agent/events", icon: "◫" },
    { title: "Available Events", description: "Explore upcoming network events.", href: "/bloodline-arena/events", icon: "◷" },
    { title: "Battle Flyers", description: "View and access battle flyers.", href: "/bloodline-arena/flyers", icon: "▧" },
    { title: "Flyer Pictures", description: "Manage battle flyer pictures.", href: "/bloodline-arena/flyers/pictures", icon: "◎" },
  ];

  const permissions = [
    { enabled: userRole.can_manage_events, title: "Event Management", href: "/bloodline-arena/admin/events" },
    { enabled: userRole.can_run_matchmaking, title: "Matchmaking", href: "/bloodline-arena/admin/matchmaking" },
    { enabled: userRole.can_export_schedule, title: "Schedule Export", href: "/bloodline-arena/admin/schedule-export" },
    { enabled: userRole.can_view_leaderboard, title: "Leaderboard", href: "/bloodline-arena/admin/leaderboard" },
  ];

  return (
    <div className="rb-agent-dashboard">
      <header className="rb-agent-heading">
        <div>
          <p className="rb-agent-eyebrow">BLOODLINE ARENA / AGENT WORKSPACE</p>
          <h1>Agent Dashboard</h1>
          <p>Welcome back, {displayName}. Manage your team and battle activity.</p>
        </div>
        <div className="rb-agent-actions">
          {isAdmin && (
            <Link href="/bloodline-arena/admin">Admin Center</Link>
          )}
          <Link href="/bloodline-arena">Creator View</Link>
        </div>
      </header>

      <section className="rb-agent-stats">
        <div className="rb-agent-card">
          <span>Assigned creators</span>
          <strong>{creators?.length ?? 0}</strong>
          <small>Your creator roster</small>
        </div>
        <div className="rb-agent-card">
          <span>Active creators</span>
          <strong>{activeCreators.length}</strong>
          <small>Active creator profiles</small>
        </div>
        <div className="rb-agent-card">
          <span>Agency</span>
          <strong className="rb-agent-stat-text">{agentProfile?.agency_name || "Not set"}</strong>
          <small>Assigned organization</small>
        </div>
        <div className="rb-agent-card">
          <span>Registration code</span>
          <strong className="rb-agent-code">{agentCode?.code || "Not assigned"}</strong>
          <small>{agentCode?.status || "No code assigned"}</small>
        </div>
      </section>

      <div className="rb-agent-columns">
        <section className="rb-agent-section">
          <div className="rb-agent-section-heading">
            <h2>Quick actions</h2>
            <p>Access your everyday agent tools.</p>
          </div>
          <div className="rb-agent-tools">
            {tools.map((tool) => (
              <Link key={tool.href} href={tool.href} className="rb-agent-tool">
                <span className="rb-agent-tool-icon" aria-hidden="true">{tool.icon}</span>
                <div>
                  <h3>{tool.title}</h3>
                  <p>{tool.description}</p>
                </div>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="rb-agent-section">
          <div className="rb-agent-section-heading">
            <h2>My battle profile</h2>
            <p>Manage your personal battle information.</p>
          </div>
          <div className="rb-agent-profile">
            <strong>{displayName}</strong>
            <p>{agentProfile?.agency_name || "Agency not set"}</p>
            <AgentBattleProfileForm
              initialDiamondLevel={Number(agentProfile?.diamond_level || 0)}
            />
          </div>
        </section>
      </div>

      {hasAdminTools && (
        <section className="rb-agent-section">
          <div className="rb-agent-section-heading">
            <h2>Management tools</h2>
            <p>Additional tools authorized for your account.</p>
          </div>
          <div className="rb-agent-permissions">
            {permissions.filter((item) => item.enabled).map((item) => (
              <Link key={item.href} href={item.href}>
                {item.title}<span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="rb-agent-section">
        <div className="rb-agent-section-heading">
          <h2>My creators</h2>
          <p>{activeCreators.length} active creators assigned to your team.</p>
        </div>
        <div className="rb-agent-table-wrap">
          <table className="rb-agent-table">
            <thead>
              <tr>
                <th>Creator</th>
                <th>Agency</th>
                <th>Typical diamonds</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(creators ?? []).map((creator) => (
                <tr key={creator.user_id}>
                  <td>
                    <strong>{creator.display_name?.trim() || `@${creator.tiktok_username}`}</strong>
                    <small>@{creator.tiktok_username}</small>
                  </td>
                  <td>{creator.agency_name || agentProfile?.agency_name || "—"}</td>
                  <td>{Number(creator.diamond_level || 0).toLocaleString()}</td>
                  <td>
                    <span className={`rb-agent-status ${creator.profile_status === "active" ? "is-active" : ""}`}>
                      {creator.profile_status || "Unknown"}
                    </span>
                  </td>
                </tr>
              ))}
              {!creators?.length && (
                <tr><td colSpan={4}>No creators assigned to your account.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
