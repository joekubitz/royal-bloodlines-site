import "../admin-services-v2.css";
import { redirect } from "next/navigation";
import Link from "next/link";

import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

import AnalyticsLinkActions from "./AnalyticsLinkActions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AnalyticsLinksAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const supabase = await createClient();
  const adminSupabase = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: role } = await supabase
    .from("user_roles")
    .select("role, status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    !role ||
    role.role !== "admin" ||
    role.status !== "active"
  ) {
    redirect("/portal");
  }

  const {
    data: requests,
    error,
  } = await adminSupabase
    .from("creator_analytics_link_requests")
    .select(`
      id,
      user_id,
      requested_creator_record_id,
      requested_username,
      status,
      created_at
    `)
    .eq("status", "pending")
    .order("created_at", {
      ascending: true,
    });

  if (error) {
    console.error(
      "Analytics link requests load error:",
      error
    );
  }

  const requestList = requests ?? [];

  const enrichedRequests = await Promise.all(
    requestList.map(async (request) => {
      const { data: profile } =
        await adminSupabase
          .from("crownlink_profiles")
          .select(`
            display_name,
            tiktok_username
          `)
          .eq("user_id", request.user_id)
          .maybeSingle();

      const { data: backstage } =
        await adminSupabase
          .from("backstage_creator_stats")
          .select(`
            creator_id,
            username,
            manager,
            diamonds,
            live_days,
            live_duration
          `)
          .eq(
            "creator_id",
            request.requested_creator_record_id
          )
          .order("imported_at", {
            ascending: false,
          })
          .limit(1)
          .maybeSingle();

      return {
        ...request,
        profile,
        backstage,
      };
    })
  );

  const params = await searchParams;
  const query = (params.q ?? "").trim().toLowerCase();

  const matchedCount = enrichedRequests.filter(
    (request) => Boolean(request.backstage)
  ).length;

  const missingCount = enrichedRequests.length - matchedCount;

  const filtered = enrichedRequests.filter((request) =>
    [
      request.requested_username,
      request.requested_creator_record_id,
      request.profile?.display_name,
      request.profile?.tiktok_username,
      request.backstage?.username,
      request.backstage?.manager,
    ].filter(Boolean).join(" ").toLowerCase().includes(query)
  );

  return (
    <main className="rb-admin-services rb-link-center">
      <header className="rb-link-header">
        <div>
          <span className="rb-link-eyebrow">ADMINISTRATION / ACCOUNT ACCESS</span>
          <h1>Account Linking Center</h1>
          <p>Review requests to connect creator accounts with TikTok Backstage analytics.</p>
        </div>
        <Link href="/bloodline-arena/admin" className="rb-link-button">
          Admin Dashboard
        </Link>
      </header>

      <div className="rb-link-metrics">
        {[
          {
            label: "Pending requests",
            value: enrichedRequests.length,
            description: "Awaiting administrator review",
          },
          {
            label: "Backstage record found",
            value: matchedCount,
            description: "Requests with available analytics records",
          },
          {
            label: "Record unavailable",
            value: missingCount,
            description: "Requests without a matching record",
          },
        ].map((metric) => (
          <div className="rb-link-metric" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value.toLocaleString()}</strong>
            <small>{metric.description}</small>
          </div>
        ))}
      </div>

      {error && (
        <div className="rb-link-error" role="alert">
          Account linking requests could not be loaded. Please refresh and try again.
        </div>
      )}

      <section className="rb-link-panel">
        <div className="rb-link-panel-heading">
          <div>
            <h2>Approval queue</h2>
            <p>Compare creator accounts before approving or rejecting a request.</p>
          </div>
          <span className="rb-link-count">{filtered.length} pending</span>
        </div>

        <form method="get" className="rb-link-search">
          <input
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Search creator, username, manager or creator ID..."
            aria-label="Search account linking requests"
          />
          <button type="submit">Search</button>
          <Link href="/bloodline-arena/admin/analytics-links">Reset</Link>
        </form>

        <div className="rb-link-table-wrap">
          <table className="rb-link-table">
            <thead>
              <tr>
                <th>Creator account</th>
                <th>Requested account</th>
                <th>Manager</th>
                <th>Record status</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((request) => (
                <tr key={request.id}>
                  <td>
                    <strong>{request.profile?.display_name || "Creator"}</strong>
                    <small>
                      {request.profile?.tiktok_username
                        ? "@" + request.profile.tiktok_username
                        : "Username not set"}
                    </small>
                  </td>
                  <td>
                    <details>
                      <summary>@{request.requested_username}</summary>
                      <div className="rb-link-details">
                        <span>Backstage username</span>
                        <strong>
                          {request.backstage?.username
                            ? "@" + request.backstage.username
                            : "Not found"}
                        </strong>
                        <span>Creator ID</span>
                        <strong>{request.requested_creator_record_id}</strong>
                        <span>Diamonds</span>
                        <strong>
                          {request.backstage
                            ? Number(request.backstage.diamonds ?? 0).toLocaleString()
                            : "Unavailable"}
                        </strong>
                        <span>Requested</span>
                        <strong>
                          {new Date(request.created_at).toLocaleDateString("en-US")}
                        </strong>
                      </div>
                    </details>
                  </td>
                  <td>{request.backstage?.manager || "Not listed"}</td>
                  <td>
                    <span className={
                      "rb-link-status " +
                      (request.backstage ? "is-found" : "is-missing")
                    }>
                      {request.backstage ? "Record found" : "Unavailable"}
                    </span>
                  </td>
                  <td>
                    <AnalyticsLinkActions requestId={request.id} />
                  </td>
                </tr>
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="rb-link-empty">
                      <div className="rb-link-empty-icon" aria-hidden="true">
                        {error ? "!" : query ? "⌕" : "✓"}
                      </div>
                      <h3>
                        {error
                          ? "Requests unavailable"
                          : query
                            ? "No matching requests"
                            : "You're all caught up"}
                      </h3>
                      <p>
                        {error
                          ? "Refresh the page to try again."
                          : query
                            ? "Try searching for a different creator or manager."
                            : "There are no pending account linking requests requiring your attention."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="rb-link-footer">
          Oldest requests first · Expand a requested account to review its details.
        </footer>
      </section>

      <section className="rb-link-guidance">
        <span className="rb-link-eyebrow">REVIEW GUIDELINES</span>
        <h2>Before approving a request</h2>
        <div className="rb-link-guidance-grid">
          <div>
            <span>01</span>
            <strong>Verify the creator</strong>
            <p>Confirm the requesting account belongs to the correct creator.</p>
          </div>
          <div>
            <span>02</span>
            <strong>Compare Backstage records</strong>
            <p>Check the username, manager and creator ID for accuracy.</p>
          </div>
          <div>
            <span>03</span>
            <strong>Review and decide</strong>
            <p>Approve verified requests or reject incorrect account links.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
