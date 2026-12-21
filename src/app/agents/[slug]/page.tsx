import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "../../supabase/server";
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
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("agents")
      .select("id, slug, name, bio_short, bio, join_link, image")
      .eq("slug", slug)
      .single();

    if (error || !data) notFound();

    agent = data;
  }

  const [agentName, ...teamParts] = agent.name.split(" - ");
  const teamName = teamParts.join(" - ");

  return (
    <main className="rba-page">
      <div className="rba-container rba-profile">
        <Link href="/agents" className="rba-back">
          ← Explore all agents
        </Link>

        <section className="rba-profile-hero">
          <div className="rba-profile-art">
            {agent.image ? (
              <img src={agent.image} alt={`${agent.name} team logo`} />
            ) : (
              <span className="rba-placeholder">♛</span>
            )}
          </div>

          <div className="rba-profile-copy">
            <span className="rba-kicker">{agent.title || "MEET YOUR AGENT"}</span>
            <h1>{agentName}</h1>
            {teamName && <h2>{teamName}</h2>}
            <p>{agent.bio_short}</p>

            <div className="rba-actions">
              {agent.join_link ? (
                <TrackedJoinButton
                  href={agent.join_link}
                  agentSlug={agent.slug}
                  label={`Join ${teamName || agentName}`}
                />
              ) : (
                <span>Recruitment link currently unavailable.</span>
              )}
              <Link href="/requirements" className="rba-secondary">
                View Requirements
              </Link>
            </div>

            <div className="rba-profile-note">
              <span>✓ USA & Canada</span>
              <span>✓ 18+</span>
              <span>✓ No membership fees</span>
            </div>
          </div>
        </section>

        <section className="rba-profile-details">
          <article className="rba-panel">
            <span className="rba-kicker">GET TO KNOW US</span>
            <h2>About {agentName}</h2>
            <div className="rba-bio">{agent.bio}</div>
          </article>

          <aside className="rba-panel">
            <span className="rba-kicker">START YOUR JOURNEY</span>
            <h2>How to join</h2>
            {[
              ["Review the requirements", "Make sure you meet the creator eligibility requirements."],
              ["Choose your team", "Find an agent whose approach aligns with your goals."],
              ["Submit your application", "Use the agent's recruitment link to begin onboarding."]
            ].map(([title, description], index) => (
              <div className="rba-step" key={title}>
                <span>{index + 1}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </div>
            ))}
          </aside>
        </section>

        <section className="rba-cta">
          <span className="rba-kicker">YOUR CROWN. YOUR JOURNEY.</span>
          <h2>Your next chapter starts here.</h2>
          <p>Build your future with Royals Bloodline.</p>
          {agent.join_link ? (
            <TrackedJoinButton
              href={agent.join_link}
              agentSlug={agent.slug}
              label={`Join ${teamName || agentName}`}
            />
          ) : (
            <Link href="/agents" className="rba-button">
              Explore Other Agents
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}
