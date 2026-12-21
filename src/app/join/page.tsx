import {
  getPublishedSection,
  sectionText,
  sectionEntries,
  sectionImage,
} from "@/app/lib/website/public-sections";

export const dynamic = "force-dynamic";

import Link from "next/link";
import EligibilityChecker from "./EligibilityChecker";
import "./recruitment.css";

export const metadata = {
  title: "Join the Bloodline | Royals Bloodline",
  description: "Discover your next chapter as a TikTok LIVE creator with Royals Bloodline.",
};


import JoinPageView from "./JoinPageView";

export default async function JoinPage() {
  const content = await getPublishedSection("recruitment");
  return <JoinPageView content={content} />;
}
