import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getWebsiteAdminContext,
  getWebsiteOverview,
} from "@/app/lib/website/admin";
import "./website.css";
import "./website-center-v2.css";

export const dynamic = "force-dynamic";


export const metadata = {
  title: "Website Management | Royals Bloodline",
  robots: { index: false, follow: false },
};

function formatDate(value: string | null) {
  if (!value) return "Not yet recorded";

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Chicago",
  }).format(new Date(value)) + " CT";
}

export default async function WebsiteManagementPage() {
  const context = await getWebsiteAdminContext();

  if (context.status === 401) {
    redirect("/bloodline-arena/login");
  }

  if (context.status === 403) {
    redirect("/bloodline-arena");
  }

  if (context.status !== 200) {
    return (
      <main className="wm-shell">
        <div className="wm-container">


          <h1>Website Management unavailable</h1>
          <p>Administrator authorization could not be verified.</p>
          <Link href="/bloodline-arena/admin">
            Return to Admin Center
          </Link>
        </div>
      </main>
    );
  }

  let overview: Awaited<ReturnType<typeof getWebsiteOverview>>;

  try {
    overview = await getWebsiteOverview(context.db);
  } catch {
    return (
      <main className="wm-shell">
        <div className="wm-container">
          <h1>Unable to load website content</h1>
          <p>Please try again shortly.</p>
          <Link href="/bloodline-arena/admin">
            Return to Admin Center
          </Link>
        </div>
      </main>
    );
  }

  const metrics = [
    ["Managed sections", overview.metrics.sections],
    ["Unpublished changes", overview.metrics.drafts],
    ["Published sections", overview.metrics.published],
    ["Publication history", overview.metrics.versions],
  ] as const;

  return (
    <main className="rb-website-center">
      <header className="rb-wc-header">
        <div>
          <span className="rb-wc-eyebrow">ADMINISTRATION / WEBSITE</span>
          <h1>Website Management</h1>
          <p>Manage public content, draft revisions and publication history.</p>
        </div>
        <a className="rb-wc-button" href="/" target="_blank" rel="noopener noreferrer">
          View live website ↗
        </a>
      </header>

      <section className="rb-wc-metrics">
        {metrics.map(([label, value]) => (
          <article key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </article>
        ))}
      </section>

      <section className="rb-wc-publishing">
        <div>
          <span className="rb-wc-eyebrow">PUBLICATION WORKFLOW</span>
          <h2>Publishing Control Center</h2>
          <p>Review drafts, preview changes and manage publication history.</p>
          <div className="rb-wc-steps">
            {["Draft", "Preview", "Publish", "History"].map((step, index) => (
              <span key={step}>{index + 1}. {step}</span>
            ))}
          </div>
        </div>
        <Link className="rb-wc-primary" href="/bloodline-arena/admin/website/publishing">
          Open Publishing Center →
        </Link>
      </section>

      <section className="rb-wc-panel">
        <div className="rb-wc-panel-heading">
          <div>
            <h2>Content directory</h2>
            <p>Manage individual sections of the public website.</p>
          </div>
          <span>{overview.sections.length} sections</span>
        </div>

        <div className="rb-wc-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Website section</th>
                <th>Status</th>
                <th>Revision</th>
                <th>Last edited</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {overview.sections.map(section => (
                <tr key={section.key}>
                  <td>
                    <div className="rb-wc-section">
                      <span className="rb-wc-symbol">{section.symbol}</span>
                      <div>
                        <strong>{section.title}</strong>
                        <small>{section.description}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`rb-wc-status ${
                      section.hasChanges ? "draft" :
                      section.hasPublished ? "published" : "default"
                    }`}>
                      {section.hasChanges ? "Unpublished changes" :
                        section.hasPublished ? "Published" : "Default content"}
                    </span>
                  </td>
                  <td>{section.version ?? "—"}</td>
                  <td>{formatDate(section.updatedAt)}</td>
                  <td>
                    <div className="rb-wc-actions">
                      <a href={section.path} target="_blank" rel="noopener noreferrer">
                        View ↗
                      </a>
                      <Link
                        href={
                          ["homepage", "agents", "recruiters", "leadership"].includes(section.key)
                            ? "/bloodline-arena/admin/website/" + section.key
                            : "/bloodline-arena/admin/website/content/" + section.key
                        }
                      >
                        Edit →
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rb-wc-panel">
        <div className="rb-wc-panel-heading">
          <div>
            <h2>Recent activity</h2>
            <p>Website edits and publication activity.</p>
          </div>
        </div>
        {overview.activity.length === 0 ? (
          <div className="rb-wc-empty">
            <strong>No activity recorded yet</strong>
            <p>Content management activity will appear here.</p>
          </div>
        ) : (
          <div className="rb-wc-activity">
            {overview.activity.map(item => (
              <article key={item.id}>
                <span className="rb-wc-activity-dot" />
                <div>
                  <strong>{item.action}</strong>
                  <small>{item.section_key ?? "Website"}</small>
                </div>
                <time>{formatDate(item.created_at)}</time>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="rb-wc-footer">
        Draft changes remain private until published by an authorized administrator.
      </footer>
    </main>
  );
}
