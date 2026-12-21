import { redirect } from "next/navigation";
import { getWebsiteAdminContext } from "@/app/lib/website/admin";
import PublishingCenter from "./PublishingCenter";
import "./publishing.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Website Publishing | Royals Bloodline",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PublishingPage() {
  const context = await getWebsiteAdminContext();

  if (context.status === 401) {
    redirect("/bloodline-arena/login");
  }

  if (context.status === 403) {
    redirect("/bloodline-arena");
  }

  if (context.status !== 200) {
    return (
      <main className="wpc-shell">
        <p>Publishing services are temporarily unavailable.</p>
      </main>
    );
  }

  return <PublishingCenter />;
}
