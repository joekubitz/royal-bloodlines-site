import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getWebsiteAdminContext,
  getWebsiteOverview,
} from "@/app/lib/website/admin";
import "./website.css";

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
    <main className="wm-shell">
      <div className="wm-container">

        <div className="wm-topbar">
          <Link href="/bloodline-arena/admin">
            ← Admin Center
          </Link>

          <a href="/" target="_blank" rel="noopener noreferrer">
            View current website ↗
          </a>
        </div>

        <header className="wm-hero">
          <div className="wm-eyebrow">
            ROYALS BLOODLINE / ADMINISTRATION
          </div>

          <div className="wm-hero-row">
            <div>
              <h1>Website Management</h1>
              <p>
                Your central workspace for managing the
                public Royals Bloodline experience.
              </p>
            </div>

            <span className="wm-pill">
              Publishing locked
            </span>
          </div>
        </header>

        <section className="wm-metrics">
          {metrics.map(([label, value]) => (
            <article className="wm-metric" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </article>
          ))}
        </section>

        <section className="wm-notice">
          <strong>Content Studio is ready.</strong>
          <div style={{ marginTop: 16 }}>
            <Link
              href="/bloodline-arena/admin/website/publishing"
              style={{
                display: "inline-flex",
                padding: "12px 20px",
                borderRadius: 10,
                background: "#d4b675",
                color: "#17120b",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              Publishing Control Center ↗
            </Link>
          </div>

          <p>
            The current website remains available.
            Content editors, draft previews and publishing
            will be enabled after their safeguards are tested.
          </p>
        </section>

        <div className="wm-section-heading">
          <div>
            <div className="wm-eyebrow">CONTENT STUDIO</div>
            <h2>Manage your website</h2>
            <p>All public website sections in one place.</p>
          </div>
        </div>

        <section className="wm-grid">
          {overview.sections.map(section => (
            <article className="wm-card" key={section.key}>
              <div className="wm-card-top">
                <span className="wm-symbol">
                  {section.symbol}
                </span>

                <span className="wm-status">
                  {section.hasChanges
                    ? "Unpublished changes"
                    : section.hasPublished
                    ? "Published"
                    : "Default content"}
                </span>
              </div>

              <h3>{section.title}</h3>
              <p>{section.description}</p>

              <div className="wm-card-details">
                <span>
                  Last edited: {formatDate(section.updatedAt)}
                </span>
                <span>
                  CMS version: {section.version ?? "Not published"}
                </span>
              </div>

              <div className="wm-card-actions">
                <a
                  href={section.path}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View page ↗
                </a>

                {["homepage", "agents", "recruiters", "leadership"].includes(section.key) ? (
                  <Link href={"/bloodline-arena/admin/website/" + section.key}>
                    Edit content →
                  </Link>
                ) : (
                  <Link
  href={"/bloodline-arena/admin/website/content/" + section.key}
  style={{ color: "#d8bd79", fontWeight: 600 }}
>
  Edit content →
</Link>
                )}
              </div>
            </article>
          ))}
        </section>

        <section className="wm-bottom-grid">
          <article className="wm-panel">
            <div className="wm-eyebrow">PUBLICATION CENTER</div>
            <h2>Publishing workflow</h2>

            <div className="wm-workflow">
              {["Draft", "Preview", "Publish", "History"].map(
                (step, index) => (
                  <div key={step}>
                    <span>{index + 1}</span>
                    <strong>{step}</strong>
                  </div>
                )
              )}
            </div>

            <p>
              Changes will remain private until explicitly
              published by an authorized administrator.
            </p>

            <button className="wm-disabled" disabled>
              Publishing not enabled
            </button>
          </article>

          <article className="wm-panel">
            <div className="wm-eyebrow">AUDIT HISTORY</div>
            <h2>Recent activity</h2>

            {overview.activity.length === 0 ? (
              <div className="wm-empty">
                <strong>No activity recorded yet</strong>
                <p>
                  Website edits and publication activity
                  will appear here.
                </p>
              </div>
            ) : (
              <div className="wm-activity">
                {overview.activity.map(item => (
                  <div key={item.id}>
                    <strong>{item.action}</strong>
                    <span>{item.section_key ?? "Website"}</span>
                    <small>{formatDate(item.created_at)}</small>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>

        <footer className="wm-footer">
          Royals Bloodline Website Management · Administrator access
        </footer>
      </div>

</main>
  );
}
