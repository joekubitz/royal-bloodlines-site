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


export default function JoinPageView({
  content,
  imageResolver = sectionImage,
}: {
  content: Awaited<ReturnType<typeof getPublishedSection>>;
  imageResolver?: typeof sectionImage;
}) {

  const benefits = sectionEntries(content, "benefits");
  const faq = sectionEntries(content, "faq");

  return (
    <main className="rbr-page">
      <section className="rbr-hero rbr-container">
        <div className="rbr-eyebrow">{sectionText(content, "eyebrow", "BECOME A ROYALS CREATOR")}</div>
        <h1>{content
          ? sectionText(content, "headline")
          : <>Your crown.<br/><em>Your next chapter.</em></>
        }</h1>
        <p>{sectionText(
          content,
          "description",
          "Whether you're just starting out or ready to take your LIVE journey further, discover a network built around your growth."
        )}</p>
        <div className="rbr-actions">
          <a href="#eligibility" className="rbr-button">{sectionText(content, "ctaText", "Check Your Eligibility")} ↓</a>
          <Link href="/agents" className="rbr-secondary">Explore Our Agents</Link>
        </div>
      </section>

      <section className="rbr-container rbr-stats">
        {[
          ["18+", "Minimum age"],
          ["US & CA", "Supported regions"],
          ["$0", "Membership fees"],
          ["No minimum", "Agency follower requirement"],
        ].map(([value, label]) => (
          <div key={label}><strong>{value}</strong><span>{label}</span></div>
        ))}
      </section>

      <div className="rbr-container rbr-section">
        <EligibilityChecker />
      </div>

      <section className="rbr-container rbr-section">
        <div className="rbr-eyebrow">THE ROAD TO YOUR CROWN</div>
        <h2>{content ? "Your path to Royals Bloodline." : "Four steps. One new beginning."}</h2>

        <div className="rbr-grid">
          {(content
            ? sectionEntries(content, "steps").map((entry, index) => [
                String(index + 1).padStart(2, "0"),
                entry.title,
                entry.description,
                entry.link || "/agents"
              ])
            : [
            ["01", "Discover Royals", "Explore our creator benefits and connected technology.", "/technology"],
            ["02", "Review Requirements", "Understand the standards and expectations of our network.", "/requirements"],
            ["03", "Find Your Agent", "Choose the agent and team that feel right for your journey.", "/agents"],
            ["04", "Join the Bloodline", "Open your chosen agent's invitation and follow the TikTok onboarding process.", "/agents"],
          ]).map(([number, title, description, href]) => (
            <Link className="rbr-card" key={number} href={href}>
              <small>{number}</small>
              <h3>{title}</h3>
              <p>{description}</p>
              <span>Explore ↗</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="rbr-container rbr-section">
        <div className="rbr-split">
          <div>
            <div className="rbr-eyebrow">MORE THAN AN AGENCY</div>
            <h2>Support for every stage of your journey.</h2>
          </div>
          <div>
            <p>
              Access creator education, battle opportunities, performance insights,
              intelligent assistance and a connected community through the Royals ecosystem.
            </p>
            <Link href="/technology" className="rbr-secondary">Discover Our Technology ↗</Link>
          </div>
        </div>
      </section>

      {content && benefits.length > 0 && (
        <section className="rbr-container rbr-section">
          <div className="rbr-eyebrow">THE ROYALS EXPERIENCE</div>
          <h2>Built around your growth.</h2>
          <div className="rbr-grid">
            {benefits.map(entry => (
              <article className="rbr-card" key={entry.id}>
                <h3>{entry.title}</h3>
                <p>{entry.description}</p>
                {entry.link && <Link href={entry.link}>Explore ↗</Link>}
              </article>
            ))}
          </div>
        </section>
      )}

      {content && faq.length > 0 && (
        <section className="rbr-container rbr-section">
          <div className="rbr-eyebrow">COMMON QUESTIONS</div>
          <h2>Before you join.</h2>
          <div className="rbr-faq">
            {faq.map(entry => (
              <details key={entry.id}>
                <summary>{entry.title}</summary>
                <p>{entry.description}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      <section className="rbr-container rbr-section">
        <div className="rbr-cta">
          <div className="rbr-eyebrow">A DIFFERENT KIND OF OPPORTUNITY</div>
          <h2>Ready to lead instead?</h2>
          <p>Explore opportunities to become an agent and help develop the next generation of creators.</p>
          <Link href="/apply" className="rbr-button">Become an Agent ↗</Link>
        </div>
      </section>
    </main>
  );
}
