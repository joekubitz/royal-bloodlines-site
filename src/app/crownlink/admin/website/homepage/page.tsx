import { redirect } from "next/navigation";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import HomepageEditor from "./HomepageEditor";
import "../website.css";
import "./editor.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Homepage Content Studio | Royals Bloodline",
  robots: { index: false, follow: false },
};

export default async function HomepageEditorPage() {
  const context = await getWebsiteAdminContext();

  if (context.status === 401) {
    redirect("/bloodline-arena/login");
  }

  if (context.status === 403) {
    redirect("/bloodline-arena");
  }

  if (context.status !== 200) {
    return <main className="wm-shell">Unable to verify administrator access.</main>;
  }

  return <HomepageEditor />;
}
