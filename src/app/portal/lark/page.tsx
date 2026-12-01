import NewCreatorConfiguration from "./NewCreatorConfiguration";
import MonitoringConfiguration from "./MonitoringConfiguration";
import BattleConfiguration from "./BattleConfiguration";
import Link from "next/link";
import ConnectionTest from "./ConnectionTest";
import AccountLinking from "./AccountLinking";
import GroupManagement from "./GroupManagement";
import TestMessaging from "./TestMessaging";
import AutomationToggle from "./AutomationToggle";
import ReportConfiguration from "./ReportConfiguration";
import ReportSchedule from "./ReportSchedule";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const features = [
  {
    key: "automated_announcements",
    title: "Automated Announcements",
    description: "Publish website announcements to Lark.",
    icon: "📢",
  },
  {
    key: "agent_performance_reports",
    title: "Agent Performance Reports",
    description: "Send personalized performance reports via DM.",
    icon: "📊",
  },
  {
    key: "battle_scheduling",
    title: "Battle Scheduling",
    description: "Distribute battle schedules and updates.",
    icon: "⚔️",
  },
  {
    key: "creator_monitoring",
    title: "Creator Monitoring",
    description: "Alert agents when creators need attention.",
    icon: "📈",
  },
  {
    key: "new_creator_alerts",
    title: "New Creator Alerts",
    description: "Notify agents about newly assigned creators.",
    icon: "👤",
  },
];

const panel = {
  padding: 22,
  borderRadius: 20,
  border: "1px solid rgba(201,151,50,0.16)",
  background:
    "linear-gradient(145deg, rgba(18,15,15,0.94), rgba(5,5,5,0.98))",
};

const muted = {
  color: "rgba(247,241,232,0.55)",
  fontSize: 12,
  lineHeight: 1.6,
};

export default async function LarkIntegrationPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: role, error: roleError } = await supabase
    .from("user_roles")
    .select("role, status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    roleError ||
    role?.role !== "admin" ||
    role?.status !== "active"
  ) {
    redirect("/portal");
  }

  const db = createAdminClient();

  const [users, chats, sent, failed, pending, settings, history] =
    await Promise.all([
      db.from("lark_user_links")
        .select("id", { count: "exact", head: true })
        .eq("enabled", true),

      db.from("lark_chat_links")
        .select("id", { count: "exact", head: true })
        .eq("enabled", true),

      db.from("lark_notification_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "sent"),

      db.from("lark_notification_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "failed"),

      db.from("lark_notification_queue")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "processing"]),

      db.from("lark_integration_settings")
        .select("feature_key, enabled"),

      db.from("lark_notification_queue")
        .select("id, title, status, attempts, created_at, last_error")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  const loadError = [
    users, chats, sent, failed, pending, settings, history,
  ].some(result => Boolean(result.error));

  const credentialsConfigured = Boolean(
    process.env.LARK_APP_ID &&
    process.env.LARK_APP_SECRET
  );

  const stats = [
    { title: "Linked Accounts", value: users.count },
    { title: "Connected Groups", value: chats.count },
    { title: "Messages Sent", value: sent.count },
    { title: "Pending Messages", value: pending.count },
    { title: "Failed Messages", value: failed.count },
  ];

  return (
    <main style={{
      minHeight: "100vh",
      padding: "30px 20px 70px",
      color: "#f7f1e8",
      background:
        "radial-gradient(circle at 14% 7%, rgba(88,7,12,0.42), transparent 35%), #050505",
    }}>
      <div style={{
        maxWidth: 1100,
        margin: "0 auto",
        display: "grid",
        gap: 22,
      }}>

        <header>
          <Link href="/portal"
            style={{ color: "#d9b15c", fontSize: 12 }}>
            ← Member Portal
          </Link>

          <p style={{
            color: "#c99732",
            fontSize: 10,
            letterSpacing: 2.5,
            fontWeight: 900,
            marginTop: 24,
          }}>
            ROYALS BLOODLINE ADMINISTRATION
          </p>

          <h1 style={{
            fontSize: "clamp(30px,5vw,46px)",
            margin: "6px 0",
            fontWeight: 950,
          }}>
            Lark Integration Center
          </h1>

          <p style={muted}>
            Manage communication, agent reporting,
            battle notifications and creator monitoring.
          </p>
        </header>

        {loadError && (
          <section style={{ ...panel, color: "#fca5a5" }}>
            Some integration data could not be loaded.
          </section>
        )}

        <section style={panel}>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 20 }}>
                Integration Status
              </h2>
              <p style={muted}>
                Credentials and application readiness
              </p>
            </div>
            <span style={{
              color: credentialsConfigured
                ? "#4ade80" : "#fbbf24",
              fontSize: 12,
              fontWeight: 800,
            }}>
              {credentialsConfigured
                ? "Credentials Configured"
                : "Credentials Missing"}
            </span>
          </div>
          <p style={muted}>
            Test authentication with the Lark API.
            Message delivery requires separate verification.
          </p>
          <ConnectionTest />
        </section>

        <section style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit,minmax(145px,1fr))",
          gap: 12,
        }}>
          {stats.map(stat => (
            <div key={stat.title} style={panel}>
              <div style={muted}>{stat.title}</div>
              <div style={{
                fontSize: 32,
                color: "#d9b15c",
                fontWeight: 950,
                marginTop: 8,
              }}>
                {stat.value ?? "—"}
              </div>
            </div>
          ))}
        </section>

        <section style={panel}>
          <h2 style={{ marginTop: 0 }}>
            Automation Settings
          </h2>

          {features.map(feature => {
            const setting = settings.data?.find(
              item => item.feature_key === feature.key
            );

            return (
              <div key={feature.key} style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "18px 0",
                borderTop: "1px solid rgba(201,151,50,0.10)",
              }}>
                <span style={{ fontSize: 23 }}>
                  {feature.icon}
                </span>

                <div style={{ flex: 1 }}>
                  <strong>{feature.title}</strong>
                  <div style={muted}>
                    {feature.description}
                  </div>
                </div>

                <AutomationToggle
                  key={`${feature.key}:${setting?.enabled}`}
                  featureKey={feature.key}
                  title={feature.title}
                  enabled={Boolean(setting?.enabled)}
                  available={
                    Boolean(setting) &&
                    [
                      "automated_announcements",
                      "agent_performance_reports",
                      "battle_scheduling",
                      "creator_monitoring",
                      "new_creator_alerts",
                    ].includes(feature.key)
                  }
                />
              </div>
            );
          })}

          <p style={muted}>
            Automations require successful Lark message testing.
            Unfinished features cannot be activated.
            The scheduled delivery processor is managed separately.
          </p>
        </section>

        <section style={panel}>
          <h2 style={{ marginTop: 0 }}>
            Integration Management
          </h2>

          <AccountLinking />

          <GroupManagement />

          <TestMessaging />

          <ReportSchedule />

          <ReportConfiguration />

      <BattleConfiguration />
      <MonitoringConfiguration />
      <NewCreatorConfiguration />
        </section>

        <section style={panel}>
          <h2 style={{ marginTop: 0 }}>
            Recent Message History
          </h2>

          {history.error ? (
            <p style={muted}>History unavailable.</p>
          ) : !history.data?.length ? (
            <p style={muted}>
              No Lark messages have been queued yet.
            </p>
          ) : (
            history.data.map(item => (
              <div key={item.id} style={{
                borderTop: "1px solid rgba(201,151,50,0.10)",
                padding: "16px 0",
              }}>
                <strong>{item.title}</strong>
                <p style={muted}>
                  {item.status.toUpperCase()} ·
                  {" "}{item.attempts} attempts
                </p>
                <p style={muted}>
                  {new Date(item.created_at).toLocaleString(
                    "en-US",
                    { timeZone: "America/Chicago" }
                  )} CT
                </p>
                {item.last_error && (
                  <p style={{ color: "#fca5a5", fontSize: 12 }}>
                    {item.last_error}
                  </p>
                )}
              </div>
            ))
          )}
        </section>

      </div>
    </main>
  );
}
