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


export default function LeadershipPageView({
  published,
  imageResolver = publicProfileImage,
}: {
  published: Awaited<ReturnType<typeof getPublishedPeople>>;
  imageResolver?: typeof publicProfileImage;
}) {

  if (published !== null && published.length === 0) {
    notFound();
  }

  const founder = published?.[0];

  const founderName = founder?.name ?? "CameraKings";
  const founderTitle = founder?.title ?? "Founder & CEO";

  const founderImage = founder
    ? imageResolver(founder)
    : "/leadership/camerakings.png";

  const founderJoinLink = founder
    ? founder.joinLink
    : "https://www.tiktok.com/t/ZS2AxPFhy/";
  return (
    <main className="rbp-page">
      <section className="rbp-founder-hero rbp-container">
        <div className="rbp-founder-copy">
          <span className="rbp-eyebrow">THE LEADERSHIP BEHIND THE CROWN</span>

          <h1>
            Built with vision.
            <span>Led with purpose.</span>
          </h1>

          <p className="rbp-intro">
            Meet the founder behind Royals Bloodline and the vision
            driving a new generation of LIVE creators.
          </p>

          <div className="rbp-founder-identity">
            <span className="rbp-eyebrow">{founderTitle}</span>
            <h2>{founderName}</h2>
            <p>{founder?.shortBio ?? "Royals Bloodline"}</p>
          </div>

          <div className="rbp-actions">
            {founderJoinLink && (
              <a
                href={founderJoinLink}
                target="_blank"
                rel="noopener noreferrer"
                className="rbp-button"
              >
                Join Under {founderName} ↗
              </a>
            )}
            <Link href="/agents" className="rbp-button-secondary">
              Meet Our Agents
            </Link>
          </div>
        </div>

        <div className="rbp-founder-portrait">
          {founderImage ? (
            <img
              src={founderImage}
              alt={founderName}
              className="rbp-portrait-image rbp-cms-profile-image"
            />
          ) : (
            <span className="rbp-cms-placeholder">♛</span>
          )}
          <div className="rbp-portrait-shade" />
          <div className="rbp-portrait-caption">
            <span>THE FOUNDER</span>
            <h2>{founderName}</h2>
            <p>{founderTitle} · Royals Bloodline</p>
          </div>
        </div>
      </section>

      <section className="rbp-principles rbp-container">
        {[
          ["2023", "Talent agent since"],
          ["Strategy", "Built around purpose"],
          ["Growth", "Focused on creators"],
        ].map(([value, label]) => (
          <div key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </section>

      <section className="rbp-story rbp-container">
        <div>
          <span className="rbp-eyebrow">THE STORY</span>
          <h2>Experience.<br />Resilience.<br />Vision.</h2>
        </div>

        <div className="rbp-story-text">
          {founder ? (
            <div className="rbp-cms-biography">{founder.bio}</div>
          ) : (
            <>

          <p>
            Camera Kings is the Founder and CEO of Royals Bloodline,
            a high-performance TikTok LIVE agency built on structure,
            strategy, and elite execution. Since becoming a talent
            agent in 2023, he has dedicated himself to mastering the
            TikTok LIVE ecosystem — from battle mechanics and diamond
            optimization to creator psychology and long-term brand scaling.
          </p>

          <p>
            Before focusing primarily on agency leadership, Camera Kings
            was active in battles and tournaments, gaining firsthand
            experience in competitive LIVE environments. Today, while
            he still enjoys going live and hosting box battles, his
            primary mission is developing creators into high-earning,
            high-impact digital brands.
          </p>

          <p>
            Camera Kings has faced significant adversity throughout
            his life — experiences that shaped his resilience,
            discipline, and leadership philosophy. That resilience
            now defines how he builds.
          </p>

          <p>
            He approaches the platform strategically — analyzing
            patterns, studying gifting behavior, and engineering
            growth systems designed to produce measurable results.
          </p>

            </>
          )}
        </div>
      </section>

      <section className="rbp-section rbp-container">
        <span className="rbp-eyebrow">EXPERIENCE THAT MATTERS</span>
        <h2>Built on expertise.</h2>

        <div className="rbp-expertise-grid">
          {expertise.map(([number, title, description]) => (
            <article className="rbp-card" key={title}>
              <span className="rbp-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rbp-statement rbp-container">
        <div className="rbp-statement-inner">
          <span className="rbp-crown" aria-hidden="true">♛</span>
          <span className="rbp-eyebrow">THE ROYALS PHILOSOPHY</span>
          <h2>
            He doesn’t just build creators.
            <span>He builds empires.</span>
          </h2>
          <p>
            Under his leadership, Royals Bloodline operates as more
            than an agency — a performance-driven network committed
            to growth, structure and excellence.
          </p>
          <p>
            Creators who join are encouraged to elevate their standards,
            operate with purpose and approach their journey with discipline.
          </p>
          <strong>Crowning Creators. Building Empires.</strong>
        </div>
      </section>

      <section className="rbp-story rbp-container">
        <div>
          <span className="rbp-eyebrow">LOOKING FORWARD</span>
          <h2>Building the future of creator support.</h2>
        </div>

        <div className="rbp-story-text">
          <p>
            Royals Bloodline brings people, education, competition
            and technology together in one connected creator experience.
          </p>
          <p>
            From Royal Assist and Bloodline Arena to Royals Connect,
            Royals Academy and the mobile app, our ecosystem is
            designed to support creators throughout their journey.
          </p>
          <Link href="/technology" className="rbp-button-secondary">
            Explore Our Technology ↗
          </Link>
        </div>
      </section>

      <section className="rbp-container rbp-section">
        <div className="rbp-cta">
          <span className="rbp-eyebrow">YOUR CROWN. YOUR JOURNEY.</span>
          <h2>Your next chapter starts here.</h2>
          <p>Discover what it means to be part of Royals Bloodline.</p>
          <div className="rbp-actions">
            <Link href="/join" className="rbp-button">
              Join the Bloodline ↗
            </Link>
            <Link href="/requirements" className="rbp-button-secondary">
              View Requirements
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
