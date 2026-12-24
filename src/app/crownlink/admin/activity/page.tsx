import "../admin-services-v2.css";
import { redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";

function formatDate(dateString: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(dateString));
}

function getSourceBadge(source: string) {
  switch (source) {
    case "ai":
      return "bg-purple-500/15 text-purple-300 border-purple-500/20";
    case "system":
      return "bg-blue-500/15 text-blue-300 border-blue-500/20";
    default:
      return "bg-orange-500/15 text-orange-300 border-orange-500/20";
  }
}

export default async function ActivityLogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; source?: string }>;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/crownlink/login");
  }

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role, status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    !roleRow ||
    roleRow.role !== "admin" ||
    roleRow.status !== "active"
  ) {
    redirect("/crownlink");
  }

  const { data: activities, error } = await supabase
    .from("crownlink_activity_log")
    .select("*")
    .order("created_at", {
      ascending: false,
    })
    .limit(250);

  if (error) {
    console.error(
      "Failed to load activity log:",
      error
    );
  }

  const params = await searchParams;
  const query = (params.q ?? "").trim().toLowerCase();
  const source = ["ai", "system", "other"].includes(params.source ?? "")
    ? params.source
    : "all";

  const records = activities ?? [];
  const aiCount = records.filter((a) => a.source === "ai").length;
  const systemCount = records.filter((a) => a.source === "system").length;
  const otherCount = records.length - aiCount - systemCount;

  const filters = [
    { value: "all", label: "All activity", count: records.length },
    { value: "ai", label: "AI actions", count: aiCount },
    { value: "system", label: "System", count: systemCount },
    { value: "other", label: "Other", count: otherCount },
  ];

  const filtered = records.filter((activity) => {
    const sourceMatches =
      source === "all" ||
      activity.source === source ||
      (source === "other" &&
        !["ai", "system"].includes(activity.source));

    const searchable = [
      activity.action_label,
      activity.description,
      activity.actor_name,
      activity.actor_role,
      activity.target_name,
      activity.target_type,
      activity.area,
      activity.source,
    ].filter(Boolean).join(" ").toLowerCase();

    return sourceMatches && searchable.includes(query);
  });

  function filterHref(value: string) {
    const next = new URLSearchParams();
    if (value !== "all") next.set("source", value);
    if (params.q) next.set("q", params.q);
    const suffix = next.toString();
    return "/bloodline-arena/admin/activity" +
      (suffix ? "?" + suffix : "");
  }

  return (
    <main className="rb-admin-services rb-audit-center">
      <header className="rb-audit-header">
        <div>
          <span className="rb-audit-eyebrow">ADMINISTRATION / AUDIT</span>
          <h1>Activity Log</h1>
          <p>Monitor administrative, automated and system activity.</p>
        </div>
        <a className="rb-audit-button" href={filterHref(source ?? "all")}>
          Refresh log
        </a>
      </header>

      <div className="rb-audit-metrics">
        {filters.map((item) => (
          <a
            key={item.value}
            href={filterHref(item.value)}
            className={"rb-audit-metric " +
              (source === item.value ? "is-selected" : "")}
          >
            <span>{item.label}</span>
            <strong>{item.count.toLocaleString()}</strong>
            <small>View records</small>
          </a>
        ))}
      </div>

      {error && (
        <div className="rb-audit-error" role="alert">
          Activity records could not be loaded. Please refresh and try again.
        </div>
      )}

      <section className="rb-audit-panel">
        <div className="rb-audit-panel-heading">
          <div>
            <h2>Activity records</h2>
            <p>Review the latest 250 available audit records.</p>
          </div>
          <span className="rb-audit-count">
            {filtered.length} of {records.length} loaded
          </span>
        </div>

        <div className="rb-audit-tabs">
          {filters.map((item) => (
            <a
              key={item.value}
              href={filterHref(item.value)}
              aria-current={source === item.value ? "page" : undefined}
              className={source === item.value ? "is-active" : ""}
            >
              {item.label}
              <span>{item.count}</span>
            </a>
          ))}
        </div>

        <form className="rb-audit-search" method="get">
          {source !== "all" && (
            <input type="hidden" name="source" value={source} />
          )}
          <input
            name="q"
            aria-label="Search activity records"
            defaultValue={params.q ?? ""}
            placeholder="Search actions, actors, targets or descriptions..."
          />
          <button type="submit">Search</button>
          <a href="/bloodline-arena/admin/activity">Reset</a>
        </form>

        <div className="rb-audit-table-wrap">
          <table className="rb-audit-table">
            <thead>
              <tr>
                <th>Action</th>
                <th>Source</th>
                <th>Area</th>
                <th>Actor</th>
                <th>Date & time</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((activity) => (
                <tr key={activity.id}>
                  <td>
                    <details>
                      <summary>{activity.action_label}</summary>
                      <div className="rb-audit-details">
                        {activity.description && <p>{activity.description}</p>}
                        {activity.actor_role && <p>Role: {activity.actor_role}</p>}
                        {activity.target_name && <p>Target: {activity.target_name}</p>}
                        {activity.target_type && <p>Type: {activity.target_type}</p>}
                      </div>
                    </details>
                  </td>
                  <td>
                    <span className={"rb-audit-source " + getSourceBadge(activity.source)}>
                      {activity.source}
                    </span>
                  </td>
                  <td>{activity.area}</td>
                  <td>{activity.actor_name || "System"}</td>
                  <td>{formatDate(activity.created_at)}</td>
                </tr>
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="rb-audit-empty">
                      <div className="rb-audit-empty-icon" aria-hidden="true">◷</div>
                      <h3>
                        {error
                          ? "Activity unavailable"
                          : records.length
                            ? "No matching activity"
                            : "No activity recorded"}
                      </h3>
                      <p>
                        {error
                          ? "Refresh the page to try again."
                          : records.length
                            ? "Try a different search or source filter."
                            : "Recorded administrative, system and AI actions will appear here."}
                      </p>
                      {records.length > 0 && (
                        <a href="/bloodline-arena/admin/activity">
                          Clear filters
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="rb-audit-footer">
          Newest records first · Select an action to view its details
        </footer>
      </section>
    </main>
  );
}
