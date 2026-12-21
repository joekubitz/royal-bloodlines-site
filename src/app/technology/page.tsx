import Link from "next/link";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { products } from "./products";
import "./technology.css";

export const metadata: Metadata = {
  title: "Our Technology | Royals Bloodline",
  description: "Explore the connected technology ecosystem built for Royals Bloodline creators."
};

export default function TechnologyPage() {
  return (
    <main className="rbt-page">
      <section className="rbt-container rbt-overview-hero">
        <span className="rbt-kicker">THE ROYALS TECHNOLOGY ECOSYSTEM</span>
        <h1>More than an agency.<br /><em>Built for your future.</em></h1>
        <p>
          One connected ecosystem bringing creator support, competition,
          education, communication and performance insights together.
        </p>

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

          {products.map((product) => (
            <Link
              key={product.slug}
              href={`/technology/${product.slug}`}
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

        <div className="rbt-product-grid">
          {products.map((product) => (
            <Link
              key={product.slug}
              href={`/technology/${product.slug}`}
              className="rbt-product-card"
              style={{ "--rbt-accent": product.color } as CSSProperties}
            >
              <div className="rbt-product-art">
                <div className="rbt-art-ring" />
                <span>{product.symbol}</span>
              </div>
              <div className="rbt-product-body">
                <span className="rbt-kicker">{product.category}</span>
                <h3>{product.name}</h3>
                <p>{product.description}</p>
                <strong>Explore product ↗</strong>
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
