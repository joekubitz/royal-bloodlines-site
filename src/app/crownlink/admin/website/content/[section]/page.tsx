import { redirect, notFound } from "next/navigation";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import { isContentSection } from "@/app/lib/website/content";
import ContentStudio from "./ContentStudio";
import "../../website.css";
import "./studio.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Website Content Studio",
  robots: { index: false, follow: false },
};

export default async function ContentPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const auth = await getWebsiteAdminContext();

  if (auth.status === 401) {
    redirect("/bloodline-arena/login");
  }

  if (auth.status === 403) {
    redirect("/bloodline-arena");
  }

  if (auth.status !== 200) {
    return <main className="wm-shell">
      Administrator verification unavailable.
    </main>;
  }

  const { section } = await params;

  if (!isContentSection(section)) notFound();

  return <ContentStudio section={section} />;
}
