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

export default function HomepageView({
  content,
}: {
  content: Awaited<ReturnType<typeof getPublicHomepage>>;
}) {
  return (
    <main className="rb2-home">

      {content.announcementEnabled && (
        <div className="rb2-public-announcement" role="status">
          <div className="rb2-container">
            {content.announcementText}
          </div>
        </div>
      )}

      <section className="rb2-hero">
        <div className="rb2-hero-grid rb2-container">

          <div className="rb2-hero-copy">
            <div className="rb2-eyebrow">
              <span className="rb2-dot" />
              {content.heroEyebrow}
            </div>

            <h1>
              {content.heroHeadline}
              <span>{content.heroAccent}</span>
            </h1>

            <p className="rb2-hero-description">
              {content.heroDescription}
            </p>

            <div className="rb2-actions">
              <Link href="/join" className="rb2-button rb2-primary">
                {content.heroPrimaryButton} <span>↗</span>
              </Link>

              <Link href="/agents" className="rb2-button rb2-secondary">
                {content.heroSecondaryButton}
              </Link>
            </div>

            <div className="rb2-hero-note">
              <span>USA & Canada</span>
              <span>18+</span>
              <span>No membership fees</span>
            </div>
          </div>

          <div className="rb2-hero-art">
            <div className="rb2-orbit rb2-orbit-one" />
            <div className="rb2-orbit rb2-orbit-two" />

            <div className="rb2-logo-wrap">
              <Image
                src="/rb-logo.jpg"
                alt="Royals Bloodline"
                width={1024}
                height={1536}
                priority
                className="rb2-hero-logo"
              />
            </div>

            <div className="rb2-art-label">
              <span>ESTABLISH YOUR LEGACY</span>
              <strong>ROYALS BLOODLINE</strong>
            </div>
          </div>

        </div>
      </section>

      <section className="rb2-brand-strip">
        <div className="rb2-container rb2-strip-content">
          <span>CREATOR FIRST</span>
          <i />
          <span>BUILT FOR GROWTH</span>
          <i />
          <span>STRONGER TOGETHER</span>
          <i />
          <span>YOUR CROWN. YOUR JOURNEY.</span>
        </div>
      </section>

      {content.aboutEnabled && (
<section id="about" className="rb2-section rb2-container">
        <div className="rb2-section-heading">
          <div>
            <div className="rb2-kicker">{content.aboutKicker}</div>
            <h2>{content.aboutHeadline}</h2>
          </div>

          <p>
            {content.aboutDescription}
          </p>
        </div>

        <div id="benefits" className="rb2-benefits">
          {benefits.map((benefit) => (
            <article className="rb2-benefit" key={benefit.number}>
              <span className="rb2-benefit-icon" aria-hidden="true">
                {["◎", "↗", "♜", "◇", "✧", "♛"][Number(benefit.number) - 1]}
              </span>
              <h3>{benefit.title}</h3>
              <p>{benefit.description}</p>
            </article>
          ))}
        </div>
      </section>
      )}

      {content.technologyEnabled && (
<section id="technology" className="rb2-platform">
        <div className="rb2-container rb2-platform-grid">

          <div>
            <div className="rb2-kicker">{content.technologyKicker}</div>

            <h2>
              {content.technologyHeadline}
              <span>{content.technologyAccent}</span>
            </h2>

            <p>
              {content.technologyDescription}
            </p>

            <Link href="/login" className="rb2-button rb2-primary">
              {content.technologyButton} ↗
            </Link>
          </div>

          <div className="rb2-platform-preview">
            <div className="rb2-preview-header">
              <Image
                src="/rb-logo.jpg"
                alt=""
                width={44}
                height={60}
              />
              <div>
                <strong>Royals Bloodline</strong>
                <small>YOUR CREATOR EXPERIENCE</small>
              </div>
              <span className="rb2-online" />
            </div>

            {[
              ["01", "Bloodline Arena", "Battles & competitions"],
              ["02", "Royal Assist", "Intelligent creator support"],
              ["03", "Royals Connect", "Stay connected with your team"],
              ["04", "Creator Dashboard", "Your personal progress"],
              ["05", "Royals Academy", "Education and creator development"],
            ].map(([number, title, description]) => (
              <div className="rb2-preview-row" key={number}>
                <span>{number}</span>
                <div>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </div>
                <b>↗</b>
              </div>
            ))}
          </div>

        </div>
      </section>
      )}

      {content.diamondClubEnabled && (
<section className="rb2-section rb2-container">
        <div className="rb2-section-heading">
          <div>
            <div className="rb2-kicker">{content.diamondClubKicker}</div>
            <h2>{content.diamondClubHeadline}</h2>
          </div>

          <p>
            {content.diamondClubDescription}
          </p>
        </div>

        <div className="rb2-diamond-grid">
          {diamondClub.slice(0, 4).map((creator) => (
            <article className="rb2-diamond-card" key={creator.name}>
              <div className="rb2-diamond-image">
                <Image
                  src={creator.image}
                  alt={creator.name}
                  fill
                  sizes="(max-width: 600px) 50vw, 250px"
                />
              </div>
              <div className="rb2-diamond-info">
                <small>◆ 1M DIAMOND CLUB</small>
                <h3>{creator.name}</h3>

              </div>
            </article>
          ))}
        </div>
      </section>
      )}


      {content.diamondClubEnabled && (
      <div className="rb2-container rb2-hall-link">
        <Link href="/hall-of-fame" className="rb2-button rb2-secondary">
          {content.diamondClubButton} ↗
        </Link>
      </div>
      )}

      {content.founderEnabled && (
<section className="rb2-founder">
        <div className="rb2-container rb2-founder-grid">
          <div className="rb2-founder-photo">
            <Image
              src="/leadership/camerakings.png"
              alt="Royals Bloodline founder"
              fill
              sizes="(max-width: 900px) 90vw, 420px"
            />
          </div>
          <div>
            <div className="rb2-kicker">{content.founderKicker}</div>
            <h2>{content.founderHeadline}</h2>
            <h3>{content.founderName}</h3>
            <p>
              {content.founderDescription}
            </p>
            <Link href="/leadership" className="rb2-button rb2-secondary">
              {content.founderButton} ↗
            </Link>
          </div>
        </div>
      </section>
      )}

      {content.journeyEnabled && (
<section className="rb2-section rb2-container">
        <div className="rb2-kicker">{content.journeyKicker}</div>
        <h2>{content.journeyHeadline}</h2>

        <div className="rb2-steps">
          {[
            ["01", content.journeyStep1Title, content.journeyStep1Description, "/requirements"],
            ["02", content.journeyStep2Title, content.journeyStep2Description, "/agents"],
            ["03", content.journeyStep3Title, content.journeyStep3Description, "/join"],
          ].map(([number, title, description, href]) => (
            <Link href={href} className="rb2-step" key={number}>
              <span>{number} /</span>
              <h3>{title}</h3>
              <p>{description}</p>
              <b>↗</b>
            </Link>
          ))}
        </div>
      </section>
      )}

      <section className="rb2-final">
        <div className="rb2-container">
          <div className="rb2-kicker">{content.finalKicker}</div>
          <h2>
            {content.finalHeadline === "Ready to claim your crown?"
              ? <>Ready to claim<br />your crown?</>
              : content.finalHeadline}
          </h2>
          <p>{content.finalDescription}</p>

          <div className="rb2-actions">
            <Link href="/join" className="rb2-button rb2-primary">
              {content.finalPrimaryButton} ↗
            </Link>
            <Link href="/apply" className="rb2-button rb2-secondary">
              {content.finalSecondaryButton}
            </Link>
          </div>
        </div>
      </section>



    </main>
  );
}
