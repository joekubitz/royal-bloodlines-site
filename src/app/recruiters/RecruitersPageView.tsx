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


export default function RecruitersPageView({
  published,
  imageResolver = publicProfileImage,
}: {
  published: Awaited<ReturnType<typeof getPublishedPeople>>;
  imageResolver?: typeof publicProfileImage;
}) {

  const displayRecruiters = published === null
    ? recruiters.map(recruiter => ({
        ...recruiter,
        id: slugify(recruiter.name),
        title: "ROYALS RECRUITER",
        joinLink: "/join",
      }))
    : published.map(profile => {
        const original = recruiters.find(
          recruiter =>
            "recruiter-" + slugify(recruiter.name) === profile.id
        );

        return {
          id: profile.id,
          name: profile.name,
          username: original?.username ?? "",
          bio: profile.bio || profile.shortBio,
          image: imageResolver(profile),
          title: profile.title,
          joinLink: profile.joinLink || "/join",
        };
      });
  return (
    <main className="rbp-page">
      <section className="rbp-centered-hero rbp-container">
        <span className="rbp-eyebrow">THE PEOPLE BEHIND YOUR FIRST STEP</span>

        <h1>
          Your journey begins
          <span>with a connection.</span>
        </h1>

        <p className="rbp-intro">
          Meet the Royals Bloodline recruiters helping creators
          discover new opportunities and take the next step
          in their LIVE journey.
        </p>

        <div className="rbp-actions">
          <a href="#recruiter-team" className="rbp-button">
            Meet Our Recruiters ↓
          </a>
          <Link href="/requirements" className="rbp-button-secondary">
            View Requirements
          </Link>
        </div>
      </section>

      <section className="rbp-container">
        <div className="rbp-recruiter-banner">
          <Image
            src="/recruiters/recruiters.png"
            alt="Royals Bloodline Recruiters"
            width={1600}
            height={600}
            sizes="(max-width: 800px) 100vw, 1200px"
            style={{ width: "100%", height: "auto" }}
          />
        </div>
      </section>

      <section
        className="rbp-section rbp-container"
        id="recruiter-team"
      >
        <span className="rbp-eyebrow">MEET THE TEAM</span>
        <h2>People who open doors.</h2>
        <p className="rbp-section-description">
          Get to know the team helping introduce creators
          to the Royals Bloodline experience.
        </p>

        <div className="rbp-recruiter-grid">
          {displayRecruiters.map((recruiter) => (
            <article
              className="rbp-recruiter-card"
              key={recruiter.id}
            >
              <div className="rbp-recruiter-photo">
                {recruiter.image ? (
                  <img
                    src={recruiter.image}
                    alt={recruiter.name}
                    loading="lazy"
                    className="rbp-cms-profile-image"
                  />
                ) : (
                  <span className="rbp-cms-placeholder">♛</span>
                )}
                <div className="rbp-recruiter-shade" />
                <span className="rbp-role-label">
                  {recruiter.title || 'ROYALS RECRUITER'}
                </span>
              </div>

              <div className="rbp-recruiter-content">
                <h3>{recruiter.name}</h3>
                {recruiter.username && (
                  <span className="rbp-handle">
                    {recruiter.username}
                  </span>
                )}
                <p>{recruiter.bio}</p>
                <Link href={recruiter.joinLink} className="rbp-text-link">
                  Explore joining Royals ↗
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rbp-section rbp-container">
        <span className="rbp-eyebrow">FROM CONNECTION TO OPPORTUNITY</span>
        <h2>Take your first step.</h2>

        <div className="rbp-expertise-grid rbp-three-columns">
          {[
            ["01", "Discover Royals", "Learn about our agency, creator benefits and connected technology."],
            ["02", "Find Your Fit", "Explore our agents and review the requirements for joining."],
            ["03", "Begin Your Journey", "Take the next step toward becoming part of Royals Bloodline."],
          ].map(([number, title, description]) => (
            <article className="rbp-card" key={title}>
              <span className="rbp-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rbp-section rbp-container">
        <div className="rbp-cta">
          <span className="rbp-eyebrow">MAKE YOUR MOVE</span>
          <h2>Ready to claim your crown?</h2>
          <p>Your next opportunity begins with a single step.</p>

          <div className="rbp-actions">
            <a
              href="https://www.tiktok.com/t/ZThPkCPs4/"
              target="_blank"
              rel="noopener noreferrer"
              className="rbp-button"
            >
              Join Royals Bloodline ↗
            </a>

            <Link href="/agents" className="rbp-button-secondary">
              Explore Our Agents
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
