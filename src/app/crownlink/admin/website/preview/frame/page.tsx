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
