import {
  getPublishedSection,
  sectionText,
  sectionEntries,
  sectionImage,
} from "@/app/lib/website/public-sections";

export const dynamic = "force-dynamic";

import Link from "next/link";
import "../join/recruitment.css";

export const metadata = {
  title: "Creator Requirements | Royals Bloodline",
  description: "Learn the requirements and activity expectations for Royals Bloodline creators.",
};


import RequirementsPageView from "./RequirementsPageView";

export default async function RequirementsPage() {
  const content = await getPublishedSection("requirements");
  return <RequirementsPageView content={content} />;
}
