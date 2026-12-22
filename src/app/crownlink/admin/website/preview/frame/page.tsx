import AgentProfileView from "@/app/agents/[slug]/AgentProfileView";
import ApplicationView from "@/app/apply/ApplicationView";
import PreviewSiteShell from "./PreviewSiteShell";

import AgentsView from "@/app/agents/AgentsView";
import RecruitersPageView from "@/app/recruiters/RecruitersPageView";
import LeadershipPageView from "@/app/leadership/LeadershipPageView";
import {
  getPublishedPeople,
  publicProfileImage,
} from "@/app/lib/website/public-people";
import {
  validatePeople,
  type PeopleContent,
} from "@/app/lib/website/people";
import { loadPeopleDefaults } from "@/app/lib/website/people-server";

import HallOfFameView from "@/app/hall-of-fame/HallOfFameView";
import TechnologyPageView from "@/app/technology/TechnologyPageView";
import RequirementsPageView from "@/app/requirements/RequirementsPageView";
import JoinPageView from "@/app/join/JoinPageView";
import { getPublishedSection } from "@/app/lib/website/public-sections";
import {
  isContentSection,
  validateSectionContent,
  type SectionContent,
} from "@/app/lib/website/content";
import { redirect } from "next/navigation";
import HomepageView from "@/app/HomepageView";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import { getPublicHomepage } from "@/app/lib/website/public-content";
import { validateHomepage } from "@/app/lib/website/homepage";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Private Website Preview",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
  },
};

export default async function PreviewFrame({
  searchParams,
}: {
  searchParams: Promise<{
    section?: string;
    mode?: string;
    profile?: string;
  }>;
}) {
  const context = await getWebsiteAdminContext();

  if (context.status === 401) {
    redirect("/bloodline-arena/login");
  }

  if (context.status === 403) {
    return <main>Administrator access required.</main>;
  }

  if (context.status !== 200) {
    return <main>Preview authorization unavailable.</main>;
  }

  const params = await searchParams;
  const section = params.section ?? "homepage";
  const mode = params.mode ?? "draft";

  if (!["draft", "live"].includes(mode)) {
    return <main>Invalid preview mode.</main>;
  }


  let branding = await getPublishedSection("branding");
  let brandingSource = "Current public branding";
  let brandingDraft = false;

  try {
    if (mode === "draft") {
      const draft = await context.db
        .from("website_drafts")
        .select("content,revision")
        .eq("section_key", "branding")
        .maybeSingle();

      if (draft.error) {
        throw new Error("Branding draft unavailable.");
      }

      if (draft.data) {
        if (validateSectionContent("branding", draft.data.content)) {
          throw new Error("Invalid branding draft.");
        }

        branding = draft.data.content as SectionContent;
        brandingDraft = true;
        brandingSource = `Saved branding draft · Revision ${draft.data.revision}`;
      } else {
        brandingSource = "No saved branding draft · Showing public branding";
      }
    }
  } catch {
    return <main>Branding preview unavailable.</main>;
  }

  const logoPath = typeof branding?.logoPath === "string"
    ? branding.logoPath
    : "";

  let logoUrl = "";

  if (logoPath) {
    if (brandingDraft) {
      const result = await context.db.storage
        .from("website-assets")
        .createSignedUrl(logoPath, 300);

      if (result.error || !result.data?.signedUrl) {
        return <main>Private branding image unavailable.</main>;
      }

      logoUrl = result.data.signedUrl;
    } else {
      logoUrl = "/api/website/assets?path=" +
        encodeURIComponent(logoPath);
    }
  }

  const paths: Record<string, string> = {
    homepage: "/",
    agents: "/agents",
    recruiters: "/recruiters",
    leadership: "/leadership",
    "hall-of-fame": "/hall-of-fame",
    technology: "/technology",
    requirements: "/requirements",
    recruitment: "/join",
    application: "/apply",
    branding: "/",
  };

  const shellProps = {
    pathname: paths[section] ?? "/",
    branding,
    logoUrl,
  };

  if (section === "application" || section === "branding") {
    try {
      let source = brandingSource;
      let application = await getPublishedSection("application");

      if (section === "application") {
        source = "Current public application";

        if (mode === "draft") {
          const draft = await context.db
            .from("website_drafts")
            .select("content,revision")
            .eq("section_key", "application")
            .maybeSingle();

          if (draft.error) {
            throw new Error("Application draft unavailable.");
          }

          if (draft.data) {
            if (validateSectionContent("application", draft.data.content)) {
              throw new Error("Invalid application draft.");
            }

            application = draft.data.content as SectionContent;
            source = `Saved draft · Revision ${draft.data.revision}`;
          } else {
            source = "No saved draft · Showing public content";
          }
        }
      }

      return (
        <>
          <div style={{
            padding: "10px 16px",
            background: "#282116",
            color: "#e4c681",
            fontSize: 12,
            textAlign: "center",
          }}>
            PRIVATE PREVIEW · {source}
          </div>

          {section === "application" && (
            <div style={{
              padding: 12,
              textAlign: "center",
              background: "#18181b",
              color: "#ddd",
              fontSize: 12,
            }}>
              Read-only application preview. Submissions are disabled.
            </div>
          )}

          <PreviewSiteShell {...shellProps}>
            {section === "application" ? (
              <ApplicationView previewContent={application} />
            ) : (
              <HomepageView content={await getPublicHomepage()} />
            )}
          </PreviewSiteShell>
        </>
      );
    } catch {
      return <main>Selected preview unavailable.</main>;
    }
  }

  if (
    isContentSection(section) &&
    ["hall-of-fame", "technology", "requirements", "recruitment"]
      .includes(section)
  ) {
    try {
      let content = await getPublishedSection(section);
      let source = "Current public content";

      if (mode === "draft") {
        const draft = await context.db
          .from("website_drafts")
          .select("content,revision")
          .eq("section_key", section)
          .maybeSingle();

        if (draft.error) {
          throw new Error("Unable to load draft.");
        }

        if (draft.data) {
          const validation = validateSectionContent(
            section,
            draft.data.content
          );

          if (validation) {
            throw new Error("Invalid saved content.");
          }

          content = draft.data.content as SectionContent;
          source = `Saved draft · Revision ${draft.data.revision}`;
        } else {
          source = "No saved draft · Showing public content";
        }
      }

      const images = new Map<string, string>();

      if (content && mode === "draft") {
        const paths = new Set<string>();

        for (const value of Object.values(content)) {
          if (!Array.isArray(value)) continue;

          for (const entry of value) {
            if (entry.visible && entry.imagePath) {
              paths.add(entry.imagePath);
            }
          }
        }

        await Promise.all(
          [...paths].map(async path => {
            const result = await context.db.storage
              .from("website-assets")
              .createSignedUrl(path, 300);

            if (result.data?.signedUrl) {
              images.set(path, result.data.signedUrl);
            }
          })
        );
      }

      const imageResolver = (path: string) => {
        if (!path) return "";
        if (mode === "draft") return images.get(path) ?? "";
        return "/api/website/assets?path=" +
          encodeURIComponent(path);
      };

      return (
        <>
          <div style={{
            padding: "10px 16px",
            background: "#282116",
            color: "#e4c681",
            fontSize: 12,
            textAlign: "center",
          }}>
            PRIVATE PREVIEW · {source}
          </div>

          <PreviewSiteShell {...shellProps}>
            {section === "hall-of-fame" && (
              <HallOfFameView
                content={content}
                imageResolver={imageResolver}
              />
            )}

            {section === "technology" && (
              <TechnologyPageView
                content={content}
                imageResolver={imageResolver}
              />
            )}

            {section === "requirements" && (
              <RequirementsPageView content={content} />
            )}

            {section === "recruitment" && (
              <JoinPageView content={content} />
            )}
          </PreviewSiteShell>
        </>
      );
    } catch {
      return (
        <main style={{ padding: 48 }}>
          <h1>Preview unavailable</h1>
          <p>The selected content could not be loaded safely.</p>
        </main>
      );
    }
  }


  if (
    section === "agents" ||
    section === "recruiters" ||
    section === "leadership"
  ) {
    try {
      let profiles = await getPublishedPeople(section);
      let source = "Current public content";
      let usingDraft = false;

      if (mode === "draft") {
        const draft = await context.db
          .from("website_drafts")
          .select("content,revision")
          .eq("section_key", section)
          .maybeSingle();

        if (draft.error) {
          throw new Error("Unable to load people draft.");
        }

        if (draft.data) {
          const validation = validatePeople(
            section,
            draft.data.content
          );

          if (validation) {
            throw new Error("Invalid people draft.");
          }

          const content = draft.data.content as PeopleContent;

          profiles = [...content.profiles]
            .filter(profile => profile.visible)
            .sort((a, b) => a.sortOrder - b.sortOrder);

          usingDraft = true;
          source = `Saved draft · Revision ${draft.data.revision}`;
        } else {
          source = "No saved draft · Showing public content";
        }
      }

      if (section === "agents" && profiles === null) {
        const defaults = await loadPeopleDefaults(
          context.db,
          "agents"
        );

        profiles = [...defaults.profiles]
          .filter(profile => profile.visible)
          .sort((a, b) => a.sortOrder - b.sortOrder);
      }

      const images = new Map<string, string>();

      if (usingDraft && profiles) {
        const paths = new Set(
          profiles
            .map(profile => profile.imagePath)
            .filter(Boolean)
        );

        await Promise.all(
          [...paths].map(async path => {
            const result = await context.db.storage
              .from("website-assets")
              .createSignedUrl(path, 300);

            if (result.error || !result.data?.signedUrl) {
              throw new Error("Private profile image unavailable.");
            }

            images.set(path, result.data.signedUrl);
          })
        );
      }

      const imageResolver: typeof publicProfileImage = profile => {
        if (usingDraft && profile.imagePath) {
          return images.get(profile.imagePath) ?? "";
        }

        return publicProfileImage(profile);
      };

      const agents = (profiles ?? []).map(profile => ({
        id: profile.id,
        slug: profile.slug,
        name: profile.name,
        title: profile.title,
        bio_short: profile.shortBio,
        image: imageResolver(profile) || null,
        sort_order: profile.sortOrder,
      }));

      return (
        <>
          <div style={{
            padding: "10px 16px",
            background: "#282116",
            color: "#e4c681",
            fontSize: 12,
            textAlign: "center",
          }}>
            PRIVATE PREVIEW · {source}
          </div>

          <PreviewSiteShell {...shellProps}>
            {section === "agents" && (
              params.profile
                ? (() => {
                    const profile = profiles?.find(
                      item => item.slug === params.profile
                    );

                    if (!profile) {
                      return (
                        <main style={{ padding: 48 }}>
                          <h1>Profile unavailable</h1>
                          <p>This profile is not visible in the selected preview.</p>
                        </main>
                      );
                    }

                    return (
                      <AgentProfileView
                        preview
                        agent={{
                          slug: profile.slug,
                          name: profile.name,
                          title: profile.title,
                          bio_short: profile.shortBio,
                          bio: profile.bio,
                          join_link: profile.joinLink,
                          image: imageResolver(profile) || null,
                        }}
                      />
                    );
                  })()
                : <AgentsView initialAgents={agents} />
            )}

            {section === "recruiters" && (
              <RecruitersPageView
                published={profiles}
                imageResolver={imageResolver}
              />
            )}

            {section === "leadership" && (
              profiles !== null && profiles.length === 0
                ? (
                  <main style={{ padding: 48 }}>
                    <h1>Leadership page hidden</h1>
                    <p>No visible founder profile.</p>
                  </main>
                )
                : (
                  <LeadershipPageView
                    published={profiles}
                    imageResolver={imageResolver}
                  />
                )
            )}
          </PreviewSiteShell>
        </>
      );
    } catch {
      return (
        <main style={{ padding: 48 }}>
          <h1>Preview unavailable</h1>
          <p>The selected profiles or images could not be loaded safely.</p>
        </main>
      );
    }
  }

  if (section !== "homepage") {
    return (
      <main style={{ padding: 48, textAlign: "center" }}>
        <h1>Preview connection pending</h1>
        <p>This section will be connected next.</p>
      </main>
    );
  }

  try {
    let content = await getPublicHomepage();
    let source = "Current public homepage";

    if (mode === "draft") {
      const draft = await context.db
        .from("website_drafts")
        .select("content,revision")
        .eq("section_key", "homepage")
        .maybeSingle();

      if (draft.error) {
        throw new Error("Unable to load saved draft.");
      }

      if (draft.data) {
        content = validateHomepage(draft.data.content);
        source = `Saved draft · Revision ${draft.data.revision}`;
      } else {
        source = "No saved draft · Showing public content";
      }
    }

    return (
      <>
        <div style={{
          padding: "10px 16px",
          background: "#282116",
          color: "#e4c681",
          fontSize: 12,
          textAlign: "center",
        }}>
          PRIVATE PREVIEW · {source}
        </div>

        <PreviewSiteShell {...shellProps}>
          <HomepageView content={content} />
        </PreviewSiteShell>
      </>
    );
  } catch {
    return (
      <main style={{ padding: 48 }}>
        <h1>Preview unavailable</h1>
        <p>The selected content could not be loaded safely.</p>
      </main>
    );
  }
}
