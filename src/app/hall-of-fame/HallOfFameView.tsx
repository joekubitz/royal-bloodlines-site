import {
  getPublishedSection,
  sectionText,
  sectionEntries,
  sectionImage,
} from "@/app/lib/website/public-sections";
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


export default function HallOfFameView({
  content,
  imageResolver = sectionImage,
}: {
  content: Awaited<ReturnType<typeof getPublishedSection>>;
  imageResolver?: typeof sectionImage;
}) {

  const achievements = content
    ? sectionEntries(content, "achievements").map(entry => ({
        id: entry.id,
        name: entry.title,
        description: entry.description,
        image: imageResolver(entry.imagePath),
        managed: true,
      }))
    : members.map(([name, image]) => ({
        id: name,
        name,
        description: "1M Diamond Club",
        image,
        managed: false,
      }));

  if (content?.enabled === false) {
    return (
      <main className="rb2-home">
        <section className="rb2-hall-hero">
          <div className="rb2-container">
            <h1>Hall of Fame</h1>
            <p>Creator recognition is currently unavailable.</p>
            <Link href="/">Return Home</Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="rb2-home">
      <section className="rb2-hall-hero">
        <div className="rb2-container">
          <div className="rb2-kicker">{sectionText(content, "eyebrow", "THE ROYALS LEGACY")}</div>
          <h1>
            {content
              ? sectionText(content, "headline", "Hall of Fame")
              : <>Hall of <span>Fame.</span></>}
          </h1>
          <p>{sectionText(
            content,
            "description",
            "Recognizing the creators who have reached extraordinary milestones on their LIVE journey."
          )}</p>
        </div>
      </section>

      <section className="rb2-section rb2-container">
        <div className="rb2-section-heading">
          <div>
            <div className="rb2-kicker">MILESTONE ACHIEVEMENT</div>
            <h2>{content ? "Creator achievements." : "1M Diamond Club."}</h2>
          </div>
          <p>{content
            ? "Celebrating the achievements of Royals Bloodline creators."
            : "Celebrating creators who achieved one million diamonds in a single month."}</p>
        </div>

        {achievements.length === 0 && (
          <p>New creator achievements will appear here.</p>
        )}
        <div className="rb2-diamond-grid">
          {achievements.map(({ id, name, image, description, managed }) => (
            <article className="rb2-diamond-card" key={id}>
              <div className="rb2-diamond-image">
                {image ? (
                  managed ? (
                    <img
                      src={image}
                      alt={name + " milestone recognition"}
                      className="rb2-managed-achievement-image"
                    />
                  ) : (
                    <Image
                      src={image}
                      alt={name + " milestone recognition"}
                      fill
                      sizes="(max-width: 600px) 50vw, 300px"
                    />
                  )
                ) : (
                  <div className="rb2-achievement-placeholder">♛</div>
                )}
              </div>
              <div className="rb2-diamond-info">
                <small>◆ {managed ? "ROYALS RECOGNITION" : "1M DIAMOND CLUB"}</small>
                <h3>{name}</h3>
                {managed && description && <p>{description}</p>}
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
