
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

          <div inert>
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
          </div>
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

        <div inert>
          <HomepageView content={content} />
        </div>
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
