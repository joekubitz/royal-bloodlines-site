import Link from "next/link";
import Image from "next/image";
import "../leadership/people.css";
import {
  getPublishedPeople,
  publicProfileImage,
} from "@/app/lib/website/public-people";
import { slugify } from "@/app/lib/website/people";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Meet Our Recruiters | Royals Bloodline",
  description: "Meet the recruiters helping creators discover Royals Bloodline.",
};

const recruiters = [
  {
    name: "ExoticBlaze",
    username: "@exoticblaze",
    bio: "Dedicated to helping creators grow, build their brand, and succeed inside Royals Bloodline.",
    image: "/recruiters/exoticblaze.png",
  },
  {
    name: "Chelsea G",
    username: "@chelseag",
    bio: "Focused on guiding new creators and helping them unlock their full potential.",
    image: "/recruiters/chelsea.png",
  },
  {
    name: "Kaitlin",
    username: "@kaitlin",
    bio: "Passionate about building strong creators and supporting their growth journey.",
    image: "/recruiters/kaitlin.png",
  },
  {
    name: "Kennywright_01",
    username: "@kennywright_01",
    bio: "Helping creators join the Bloodline and scale their presence with real support.",
    image: "/recruiters/kenny.png",
  },
  {
    name: "Halfrican Knight",
    username: "@halfricanknight",
    bio: "Committed to helping creators grow faster and become successful live creators.",
    image: "/recruiters/halfrican.png",
  },
];


import RecruitersPageView from "./RecruitersPageView";

export default async function RecruitersPage() {
  const published = await getPublishedPeople("recruiters");
  return <RecruitersPageView published={published} />;
}
