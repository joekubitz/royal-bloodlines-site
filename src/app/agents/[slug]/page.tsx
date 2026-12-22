import AgentProfileView from "./AgentProfileView";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/app/supabase/admin";
import TrackedJoinButton from "./TrackedJoinButton";
import "../agents.css";
import {
  getPublishedAgent,
  publicProfileImage,
} from "@/app/lib/website/public-people";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export default async function AgentProfile({ params }: PageProps) {
  const { slug } = await params;
  const published = await getPublishedAgent(slug);

  let agent: {
    slug: string;
    name: string;
    bio_short: string;
    bio: string;
    join_link: string | null;
    image: string | null;
    title?: string;
  };

  if (published.managed) {
    if (!published.profile) notFound();

    const profile = published.profile;

    agent = {
      slug: profile.slug,
      name: profile.name,
      bio_short: profile.shortBio,
      bio: profile.bio,
      join_link: profile.joinLink,
      image: publicProfileImage(profile),
      title: profile.title,
    };
  } else {
    const supabase = createAdminClient();

    const { data, error } = await supabase
      .from("agents")
      .select("id, slug, name, bio_short, bio, join_link, image")
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      throw new Error("Agent profile unavailable.");
    }

    if (!data) notFound();

    agent = data;
  }

  return <AgentProfileView agent={agent} />;
}
