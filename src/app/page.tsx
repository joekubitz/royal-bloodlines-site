import Link from "next/link";
import Image from "next/image";
import "./public-home.css";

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

export default function Home() {
  return (
    <main className="rb2-home">

      <section className="rb2-hero">
        <div className="rb2-hero-grid rb2-container">

          <div className="rb2-hero-copy">
            <div className="rb2-eyebrow">
              <span className="rb2-dot" />
              THE NEXT GENERATION OF CREATORS
            </div>

            <h1>
              Your Crown.
              <span>Your Journey.</span>
            </h1>

            <p className="rb2-hero-description">
              More than a TikTok LIVE agency. A community built
              for creators ready to grow, connect and create
              something extraordinary.
            </p>

            <div className="rb2-actions">
              <Link href="/join" className="rb2-button rb2-primary">
                Become a Creator <span>↗</span>
              </Link>

              <Link href="/agents" className="rb2-button rb2-secondary">
                Meet Our Agents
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

      <section id="about" className="rb2-section rb2-container">
        <div className="rb2-section-heading">
          <div>
            <div className="rb2-kicker">THE ROYALS DIFFERENCE</div>
            <h2>More than an agency.</h2>
          </div>

          <p>
            The support, community and tools you need to
            take your next step as a LIVE creator.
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

      <section id="technology" className="rb2-platform">
        <div className="rb2-container rb2-platform-grid">

          <div>
            <div className="rb2-kicker">THE ROYALS EXPERIENCE</div>

            <h2>
              Everything you need.
              <span>One connected experience.</span>
            </h2>

            <p>
              Our dedicated digital platform keeps creators
              connected to their agency, opportunities and
              personal progress.
            </p>

            <Link href="/login" className="rb2-button rb2-primary">
              Member Portal Login ↗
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

      <section className="rb2-section rb2-container">
        <div className="rb2-section-heading">
          <div>
            <div className="rb2-kicker">RECOGNIZING EXCELLENCE</div>
            <h2>The Diamond Club.</h2>
          </div>

          <p>
            Celebrating Royals Bloodline creators who have
            achieved the one-million-diamond monthly milestone.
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


      <div className="rb2-container rb2-hall-link">
        <Link href="/hall-of-fame" className="rb2-button rb2-secondary">
          Explore the Hall of Fame ↗
        </Link>
      </div>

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
            <div className="rb2-kicker">THE VISION BEHIND THE BLOODLINE</div>
            <h2>Built with purpose.</h2>
            <h3>CameraKings</h3>
            <p>
              Founder of Royals Bloodline. Building a community
              centered around creator development, leadership
              and opportunity.
            </p>
            <Link href="/leadership" className="rb2-button rb2-secondary">
              Meet Our Founder ↗
            </Link>
          </div>
        </div>
      </section>

      <section className="rb2-section rb2-container">
        <div className="rb2-kicker">YOUR NEXT CHAPTER</div>
        <h2>Start your journey.</h2>

        <div className="rb2-steps">
          {[
            ["01", "Check your eligibility", "Review our creator requirements.", "/requirements"],
            ["02", "Find your agent", "Choose the right support for your goals.", "/agents"],
            ["03", "Join the Bloodline", "Begin your next chapter with Royals.", "/join"],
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

      <section className="rb2-final">
        <div className="rb2-container">
          <div className="rb2-kicker">THE FUTURE IS YOURS</div>
          <h2>Ready to claim<br />your crown?</h2>
          <p>Your next chapter starts here.</p>

          <div className="rb2-actions">
            <Link href="/join" className="rb2-button rb2-primary">
              Join Royals Bloodline ↗
            </Link>
            <Link href="/apply" className="rb2-button rb2-secondary">
              Become an Agent
            </Link>
          </div>
        </div>
      </section>

      

    </main>
  );
}
