import {
  getPublishedSection,
  sectionText,
  sectionEntries,
  sectionImage,
} from "@/app/lib/website/public-sections";

export const dynamic = "force-dynamic";

import Link from "next/link";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { products } from "./products";
import "./technology.css";

export const metadata: Metadata = {
  title: "Our Technology | Royals Bloodline",
  description: "Explore the connected technology ecosystem built for Royals Bloodline creators."
};


export default function TechnologyPageView({
  content,
  imageResolver = sectionImage,
}: {
  content: Awaited<ReturnType<typeof getPublishedSection>>;
  imageResolver?: typeof sectionImage;
}) {

  const displayProducts = content
    ? sectionEntries(content, "products").map(entry => {
        const original = products.find(
          product => product.slug === entry.id
        );

        return {
          slug: entry.id,
          name: entry.title,
          description: entry.description,
          symbol: original?.symbol ?? "♛",
          category: original?.category ?? "ROYALS TECHNOLOGY",
          color: original?.color ?? "#d4af37",
          href: entry.link || (
            original ? `/technology/${original.slug}` : ""
          ),
          image: imageResolver(entry.imagePath),
        };
      })
    : products.map(product => ({
        ...product,
        href: `/technology/${product.slug}`,
        image: "",
      }));

  if (content?.enabled === false) {
    return (
      <main className="rbt-page">
        <section className="rbt-container rbt-overview-hero">
          <h1>Our Technology</h1>
          <p>Technology information is currently unavailable.</p>
          <Link href="/" className="rbt-button">Return Home</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="rbt-page">
      <section className="rbt-container rbt-overview-hero">
        <span className="rbt-kicker">{sectionText(content, "eyebrow", "THE ROYALS TECHNOLOGY ECOSYSTEM")}</span>
        <h1>{content
          ? sectionText(content, "headline")
          : <>More than an agency.<br /><em>Built for your future.</em></>
        }</h1>
        <p>{sectionText(
          content,
          "description",
          "One connected ecosystem bringing creator support, competition, education, communication and performance insights together."
        )}</p>

        <div className="rbt-actions">
          <Link href="#explore" className="rbt-button">Explore Our Technology ↓</Link>
          <Link href="/login" className="rbt-secondary">Member Login</Link>
        </div>

        <div className="rbt-ecosystem">
          <div className="rbt-ecosystem-center">
            <span>♛</span>
            <strong>ROYALS BLOODLINE</strong>
            <small>ONE CONNECTED EXPERIENCE</small>
          </div>

          {displayProducts.map((product) => (
            <Link
              key={product.slug}
              href={product.href || "#explore"}
              className="rbt-ecosystem-node"
              style={{ "--rbt-accent": product.color } as CSSProperties}
            >
              <span>{product.symbol}</span>
              <strong>{product.name}</strong>
            </Link>
          ))}
        </div>
      </section>

      <section id="explore" className="rbt-container rbt-section">
        <span className="rbt-kicker">INNOVATION WITH PURPOSE</span>
        <h2>Discover the Royals ecosystem.</h2>
        <p>Technology designed around every stage of your creator journey.</p>

        {displayProducts.length === 0 && (
          <p>New technology information will appear here.</p>
        )}
        <div className="rbt-product-grid">
          {displayProducts.map((product) => (
            <Link
              key={product.slug}
              href={product.href || "#explore"}
              className="rbt-product-card"
              style={{ "--rbt-accent": product.color } as CSSProperties}
            >
              <div className="rbt-product-art">
                <div className="rbt-art-ring" />
                {product.image ? (
                  <img
                    src={product.image}
                    alt={product.name}
                    className="rbt-managed-product-image"
                    loading="lazy"
                  />
                ) : <span>{product.symbol}</span>}
              </div>
              <div className="rbt-product-body">
                <span className="rbt-kicker">{product.category}</span>
                <h3>{product.name}</h3>
                <p>{product.description}</p>
                {product.href && <strong>Explore product ↗</strong>}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="rbt-container rbt-section">
        <div className="rbt-cta">
          <span className="rbt-kicker">YOUR CROWN. YOUR JOURNEY.</span>
          <h2>Experience the difference.</h2>
          <p>Discover what it means to be part of Royals Bloodline.</p>
          <div className="rbt-actions">
            <Link href="/join" className="rbt-button">Become a Creator ↗</Link>
            <Link href="/agents" className="rbt-secondary">Meet Our Agents</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
