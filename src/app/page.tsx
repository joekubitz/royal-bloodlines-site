import Link from "next/link";
import Image from "next/image";
import "./public-home.css";
import { getPublicHomepage } from "@/app/lib/website/public-content";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Royals Bloodline | Your Crown. Your Journey.",
  description:
    "A creator-first TikTok LIVE agency built around growth, community, strategy and opportunity.",
};

const benefits = [
  {
    number: "01",
    title: "Dedicated Support",
    description:
      "Work alongside an agent who understands your goals and supports your journey.",
  },
  {
    number: "02",
    title: "Creator Growth",
    description:
      "Develop your presence, strengthen your community and build your confidence on LIVE.",
  },
  {
    number: "03",
    title: "Competitive Opportunities",
    description:
      "Participate in organized battles, special events and creator competitions.",
  },
  {
    number: "04",
    title: "Connected Community",
    description:
      "Surround yourself with creators who share your ambition and drive.",
  },
  {
    number: "05",
    title: "Powerful Technology",
    description:
      "Stay connected through our dedicated creator platform and mobile experience.",
  },
  {
    number: "06",
    title: "Your Independence",
    description:
      "Your content, your personality and your journey. Build your brand your way.",
  },
];

const diamondClub = [
  { name: "Camera Kings", handle: "@CameraKings", image: "/camera-kings.jpg" },
  { name: "WomanMarine1", handle: "@WomanMarine1", image: "/womanmarine1.jpg" },
  { name: "Jacob Noah Gaines", handle: "@JacobNoahGaines", image: "/jacon-noah-gaines.jpg" },
  { name: "Iaana Smalls", handle: "@IaanaSmalls", image: "/iaana-smalls.jpg" },
  { name: "$DominicG", handle: "@SDominicG", image: "/doninicg.jpg" },
  { name: "Cheffi Minaj", handle: "@CheffiMinaj", image: "/cheffi-minaj.jpg" },
  { name: "Jr Neal", handle: "@jrneal74", image: "/jr.jpg" },
];

import HomepageView from "./HomepageView";

export default async function Home() {
  const content = await getPublicHomepage();
  return <HomepageView content={content} />;
}
