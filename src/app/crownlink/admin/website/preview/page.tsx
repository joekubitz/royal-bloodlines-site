import { redirect } from "next/navigation";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import PreviewWorkspace from "./PreviewWorkspace";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Website Preview | Royals Bloodline",
  robots: { index: false, follow: false },
};

export default async function WebsitePreviewPage() {
  const context = await getWebsiteAdminContext();

  if (context.status === 401) {
    redirect("/bloodline-arena/login");
  }

  if (context.status === 403) {
    redirect("/bloodline-arena");
  }

  if (context.status !== 200) {
    return <main>Unable to verify administrator access.</main>;
  }

  return <PreviewWorkspace />;
}
