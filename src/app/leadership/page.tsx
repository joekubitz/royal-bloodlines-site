import Link from "next/link";
import "./people.css";
import { notFound } from "next/navigation";
import {
  getPublishedPeople,
  publicProfileImage,
} from "@/app/lib/website/public-people";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Meet Our Founder | Royals Bloodline",
  description: "Meet CameraKings, Founder and CEO of Royals Bloodline.",
};

const expertise = [
  ["01", "Battle Strategy", "Battle strategy and box battle hosting."],
  ["02", "Creator Growth", "Diamond scaling, creator positioning and optimization."],
  ["03", "Agency Infrastructure", "Performance accountability and strategic growth systems."],
  ["04", "Leadership Development", "Developing leadership within LIVE environments."],
];


import LeadershipPageView from "./LeadershipPageView";

export default async function LeadershipPage() {
  const published = await getPublishedPeople("leadership");
  return <LeadershipPageView published={published} />;
}
