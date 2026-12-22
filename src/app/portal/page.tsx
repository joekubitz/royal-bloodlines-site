import Link from "next/link";
import { redirect } from "next/navigation";
import { getPlatformAccess } from "@/lib/platform/access";
import { getPlatformNavigation } from "@/lib/platform/navigation";
import { createAdminClient } from "@/app/supabase/admin";
import PlatformWorkspace from "@/components/platform/PlatformWorkspace";
import PlatformIcon from "@/components/platform/PlatformIcon";

const descriptions: Record<string, string> = {
  "Bloodline Arena":
    "Manage battles, events, matchmaking and schedules.",
  "Backstage Analytics":
    "Explore performance, diamonds, LIVE activity and goals.",
  "Royals Connect":
    "Stay connected with your Royals Bloodline network.",
  "Royals Academy":
    "Access training, educational sessions and classes.",
  "Battle Flyers":
    "View and manage your personalized battle flyers.",
  "Flyer Studio":
    "Create professional flyers and event artwork.",
  "Website Management":
    "Manage public website content and publishing.",
  "Legacy Website Admin":
    "Access existing website administration tools.",
  "AI Assistant Center":
    "Manage Royal Assist, automation and AI operations.",
  "Lark Integration":
    "Manage communication integrations and delivery.",
};

export default async function PortalPage() {
  const access = await getPlatformAccess();

  if (!access) redirect("/login");

  const groups = getPlatformNavigation(access);

  const toolGroups = groups
    .filter((group) => group.label !== "Account")
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => item.href !== "/portal"
      ),
    }))
    .filter((group) => group.items.length > 0);

  const toolCount = toolGroups.reduce(
    (count, group) => count + group.items.length,
    0
  );

  let accountPicture: string | null = null;

  if (access.hasBattleAccess) {
    const db = createAdminClient();

    const { data: picture } = await db
      .from("crownlink_flyer_photos")
      .select("storage_path")
      .eq("user_id", access.userId)
      .maybeSingle();

    if (picture?.storage_path) {
      const signed = await db.storage
        .from("battle-photos")
        .createSignedUrl(picture.storage_path, 300);

      accountPicture = signed.data?.signedUrl ?? null;
    }
  }

  const subtitle = access.isAdmin
    ? "Manage your network, operations and platform tools from one workspace."
    : access.isAgent
      ? "Manage your team and access your available performance tools."
      : access.isCreator
        ? "Your battles, growth and creator resources in one place."
        : "Access your available performance and analytics tools.";

  return (
    <PlatformWorkspace>
      <main className="rb-portal-dashboard">
        <div className="rb-portal-page-heading">
          <div>
            <p className="rb-platform-eyebrow">
              {access.displayRole} workspace
            </p>

            <h1>Overview</h1>
            <p>{subtitle}</p>
          </div>

          <Link
            href="/"
            className="rb-platform-button"
          >
            <PlatformIcon name="globe" size={16}/>
            Public website
          </Link>
        </div>

        <section className="rb-portal-welcome">
          <div className="rb-portal-welcome-copy">
            <p className="rb-platform-eyebrow">
              Royals Bloodline
            </p>

            <h2>Welcome back.</h2>

            <p>
              Your crown. Your journey.
              Everything you need to move forward.
            </p>

            <span className="rb-portal-role">
              <span/>
              {access.displayRole}
            </span>
          </div>

          <span
            className="rb-portal-welcome-crown"
            aria-hidden="true"
          >
            ♛
          </span>
        </section>

        <div className="rb-portal-summary">
          <div className="rb-platform-card rb-portal-stat">
            <div className="rb-portal-tool-icon">
              <PlatformIcon name="dashboard"/>
            </div>
            <div>
              <span>Available tools</span>
              <strong>{toolCount}</strong>
            </div>
          </div>

          <div className="rb-platform-card rb-portal-stat">
            <div className="rb-portal-tool-icon">
              <PlatformIcon name="profile"/>
            </div>
            <div>
              <span>Account role</span>
              <strong className="rb-portal-stat-text">
                {access.displayRole}
              </strong>
            </div>
          </div>

          <div className="rb-platform-card rb-portal-stat">
            <div className="rb-portal-tool-icon">
              <PlatformIcon name="settings"/>
            </div>
            <div>
              <span>Workspace</span>
              <strong className="rb-portal-stat-text">
                Platform 2.0
              </strong>
            </div>
          </div>
        </div>

        {toolGroups.map((group) => (
          <section
            className="rb-portal-section"
            key={group.label}
          >
            <div className="rb-portal-section-heading">
              <h2>{group.label}</h2>
              <span>{group.items.length} tools</span>
            </div>

            <div className="rb-portal-tool-grid">
              {group.items.map((item) => (
                <Link
                  href={item.href}
                  key={item.href}
                  className="rb-portal-tool-card"
                  prefetch={false}
                >
                  <div className="rb-portal-tool-icon">
                    <PlatformIcon name={item.icon}/>
                  </div>

                  <div className="rb-portal-tool-copy">
                    <h3>{item.label}</h3>
                    <p>
                      {descriptions[item.label] ||
                        "Open your workspace."}
                    </p>
                  </div>

                  <span className="rb-portal-tool-arrow">
                    <PlatformIcon
                      name="chevron"
                      size={16}
                    />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}

        {access.hasBattleAccess && (
          <section className="rb-portal-section">
            <div className="rb-portal-section-heading">
              <h2>Your account</h2>
            </div>

            <Link
              href="/bloodline-arena/profile/battle-picture"
              className="rb-portal-tool-card rb-portal-profile"
            >
              <div className="rb-portal-profile-picture">
                {accountPicture ? (
                  // Signed private storage URL.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={accountPicture}
                    alt="Your profile picture"
                  />
                ) : (
                  <PlatformIcon name="profile" size={24}/>
                )}
              </div>

              <div className="rb-portal-tool-copy">
                <h3>Profile picture</h3>
                <p>
                  Manage your account and battle flyer photo.
                </p>
              </div>

              <PlatformIcon name="chevron" size={16}/>
            </Link>
          </section>
        )}

        <div className="rb-portal-footer">
          Royals Bloodline · Your crown. Your journey.
        </div>
      </main>
    </PlatformWorkspace>
  );
}
