import {
  getPublishedSection,
  sectionText,
  sectionEntries,
  sectionImage,
} from "@/app/lib/website/public-sections";

export const dynamic = "force-dynamic";

import Link from "next/link";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { products } from "./products";
import "./technology.css";

export const metadata: Metadata = {
  title: "Our Technology | Royals Bloodline",
  description: "Explore the connected technology ecosystem built for Royals Bloodline creators."
};


import TechnologyPageView from "./TechnologyPageView";

export default async function TechnologyPage() {
  const content = await getPublishedSection("technology");
  return <TechnologyPageView content={content} />;
}
