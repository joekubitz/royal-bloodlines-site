import {
  getPublishedSection,
  sectionText,
  sectionEntries,
  sectionImage,
} from "@/app/lib/website/public-sections";

export const dynamic = "force-dynamic";

import Link from "next/link";
import "../join/recruitment.css";

export const metadata = {
  title: "Creator Requirements | Royals Bloodline",
  description: "Learn the requirements and activity expectations for Royals Bloodline creators.",
};


export default function RequirementsPageView({
  content,
  imageResolver = sectionImage,
}: {
  content: Awaited<ReturnType<typeof getPublishedSection>>;
  imageResolver?: typeof sectionImage;
}) {

  const managedRequirements = sectionEntries(
    content, "requirements"
  );

  const managedExpectations = sectionEntries(
    content, "expectations"
  );

  return (
    <main className="rbr-page">
      <section className="rbr-hero rbr-container">
        <div className="rbr-eyebrow">{sectionText(content, "eyebrow", "STANDARDS. CONSISTENCY. GROWTH.")}</div>
        <h1>{content
          ? sectionText(content, "headline")
          : <>Great journeys begin<br/><em>with strong foundations.</em></>
        }</h1>
        <p>{sectionText(
          content,
          "description",
          "Understand what it takes to become part of Royals Bloodline and build a consistent LIVE presence."
        )}</p>
        <div className="rbr-actions">
          <Link href="/join#eligibility" className="rbr-button">Check Your Eligibility ↗</Link>
          <Link href="/agents" className="rbr-secondary">Meet Our Agents</Link>
        </div>
      </section>

      <section className="rbr-container rbr-section">
        <div className="rbr-eyebrow">THE ESSENTIALS</div>
        <h2>What you need to join.</h2>
        <div className="rbr-grid">
          {[
            ["18+", "Age requirement", "You must be at least 18 years old."],
            ["US & CA", "Location requirement", "You must reside in the United States or Canada."],
            ["$0", "Membership fees", "There is no membership fee to join Royals Bloodline."],
            ["Open", "Follower count", "Royals Bloodline does not impose a minimum follower count. TikTok eligibility rules still apply."],
          ].map(([value, title, description]) => (
            <article className="rbr-card" key={title}>
              <strong className="rbr-card-value">{value}</strong>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rbr-container rbr-section">
        <div className="rbr-cta">
          <div className="rbr-eyebrow">MONTHLY ACTIVE STANDARD</div>
          <h2>Consistency creates opportunity.</h2>
          <p>Our monthly activity expectations help creators develop a consistent LIVE routine.</p>
          <div className="rbr-activity">
            <div><strong>12</strong><span>LIVE days</span></div>
            <div><strong>25</strong><span>LIVE hours</span></div>
          </div>
          <p>Speak with your agent if you need guidance meeting these expectations.</p>
        </div>
      </section>

      {content && managedRequirements.length > 0 && (
        <section className="rbr-container rbr-section">
          <div className="rbr-eyebrow">ADDITIONAL GUIDANCE</div>
          <h2>Understanding our requirements.</h2>
          <div className="rbr-grid">
            {managedRequirements.map(entry => (
              <article className="rbr-card" key={entry.id}>
                <h3>{entry.title}</h3>
                <p>{entry.description}</p>
                {entry.link && <Link href={entry.link}>Learn more ↗</Link>}
              </article>
            ))}
          </div>
        </section>
      )}

      {content && managedExpectations.length > 0 && (
        <section className="rbr-container rbr-section">
          <div className="rbr-eyebrow">CREATOR EXPECTATIONS</div>
          <h2>Build consistent habits.</h2>
          <div className="rbr-grid">
            {managedExpectations.map(entry => (
              <article className="rbr-card" key={entry.id}>
                <h3>{entry.title}</h3>
                <p>{entry.description}</p>
                {entry.link && <Link href={entry.link}>Learn more ↗</Link>}
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="rbr-container rbr-section">
        <div className="rbr-eyebrow">COMMON QUESTIONS</div>
        <h2>Before you get started.</h2>

        <div className="rbr-faq">
          {(content
            ? sectionEntries(content, "faq").map(entry => [
                entry.title, entry.description
              ])
            : [
            ["Do I need a large following?", "No. Royals Bloodline does not impose a minimum follower count. You must still meet applicable TikTok LIVE and agency eligibility requirements."],
            ["Can I join from outside the US or Canada?", "Our network currently supports creators located in the United States and Canada."],
            ["How do I choose an agent?", "Visit our agent directory, explore the available teams and select an agent whose approach fits your goals."],
            ["Does passing the eligibility checker guarantee acceptance?", "No. The checker provides general guidance. Final eligibility is subject to TikTok and agency review."],
            ["What happens after I choose an agent?", "Use their invitation link and follow the TikTok onboarding instructions."],
          ]).map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="rbr-container rbr-section">
        <div className="rbr-cta">
          <div className="rbr-eyebrow">YOUR CROWN. YOUR JOURNEY.</div>
          <h2>Ready to take the next step?</h2>
          <Link href="/join" className="rbr-button">{sectionText(content, "ctaText", "Join the Bloodline")} ↗</Link>
        </div>
      </section>
    </main>
  );
}
