import Link from "next/link";
import Image from "next/image";
import "../public-home.css";

export const metadata = {
  title: "Hall of Fame | Royals Bloodline",
  description: "Celebrating exceptional creator milestones.",
};

const members = [
  ["Camera Kings", "/camera-kings.jpg"],
  ["WomanMarine1", "/womanmarine1.jpg"],
  ["Jacob Noah Gaines", "/jacon-noah-gaines.jpg"],
  ["Iaana Smalls", "/iaana-smalls.jpg"],
  ["$DominicG", "/doninicg.jpg"],
  ["Cheffi Minaj", "/cheffi-minaj.jpg"],
  ["JR Neal", "/jr.jpg"],
];

export default function HallOfFame() {
  return (
    <main className="rb2-home">
      <section className="rb2-hall-hero">
        <div className="rb2-container">
          <div className="rb2-kicker">THE ROYALS LEGACY</div>
          <h1>Hall of <span>Fame.</span></h1>
          <p>
            Recognizing the creators who have reached
            extraordinary milestones on their LIVE journey.
          </p>
        </div>
      </section>

      <section className="rb2-section rb2-container">
        <div className="rb2-section-heading">
          <div>
            <div className="rb2-kicker">MILESTONE ACHIEVEMENT</div>
            <h2>1M Diamond Club.</h2>
          </div>
          <p>
            Celebrating creators who achieved one million
            diamonds in a single month.
          </p>
        </div>

        <div className="rb2-diamond-grid">
          {members.map(([name, image]) => (
            <article className="rb2-diamond-card" key={name}>
              <div className="rb2-diamond-image">
                <Image
                  src={image}
                  alt={name + " milestone recognition"}
                  fill
                  sizes="(max-width: 600px) 50vw, 300px"
                />
              </div>
              <div className="rb2-diamond-info">
                <small>◆ 1M DIAMOND CLUB</small>
                <h3>{name}</h3>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rb2-final">
        <div className="rb2-container">
          <div className="rb2-kicker">YOUR LEGACY STARTS HERE</div>
          <h2>Every journey<br />starts somewhere.</h2>
          <div className="rb2-actions">
            <Link href="/join" className="rb2-button rb2-primary">
              Join the Bloodline ↗
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
