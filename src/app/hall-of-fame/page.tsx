import {
  getPublishedSection,
  sectionText,
  sectionEntries,
  sectionImage,
} from "@/app/lib/website/public-sections";
import Link from "next/link";
import Image from "next/image";
import "../public-home.css";

export const metadata = {
  title: "Hall of Fame | Royals Bloodline",
  description: "Celebrating exceptional creator milestones.",
};

const members = [
  ["Camera Kings", "/camera-kings.jpg"],
  ["WomanMarine1", "/womanmarine1.jpg"],
  ["Jacob Noah Gaines", "/jacon-noah-gaines.jpg"],
  ["Iaana Smalls", "/iaana-smalls.jpg"],
  ["$DominicG", "/doninicg.jpg"],
  ["Cheffi Minaj", "/cheffi-minaj.jpg"],
  ["JR Neal", "/jr.jpg"],
];


import HallOfFameView from "./HallOfFameView";

export default async function HallOfFame() {
  const content = await getPublishedSection("hall-of-fame");
  return <HallOfFameView content={content} />;
}

export const dynamic = "force-dynamic";
