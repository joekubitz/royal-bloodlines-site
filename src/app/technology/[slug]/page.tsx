import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { products } from "../products";
import ProductDemo from "../ProductDemo";
import "../technology.css";

type Props = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return products.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = products.find((item) => item.slug === slug);

  if (!product) return {};

  return {
    title: `${product.name} | Royals Bloodline`,
    description: product.description
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = products.find((item) => item.slug === slug);

  if (!product) notFound();

  return (
    <main
      className="rbt-page"
      style={{ "--rbt-accent": product.color } as CSSProperties}
    >
      <div className="rbt-container">
        <Link href="/technology" className="rbt-back">
          ← Explore all technology
        </Link>

        <section className="rbt-detail-hero">
          <div className="rbt-detail-copy">
            <span className="rbt-product-label">
              <span>{product.symbol}</span>
              {product.name}
            </span>

            <span className="rbt-kicker">{product.category}</span>
            <h1>{product.headline}</h1>
            <p>{product.description}</p>

            <div className="rbt-actions">
              <Link href="/login" className="rbt-button">Member Login ↗</Link>
              <Link href="/join" className="rbt-secondary">Become a Creator</Link>
            </div>

            <small className="rbt-member-note">
              Part of the Royals Bloodline creator ecosystem.
            </small>
          </div>

          <ProductDemo product={product} />
        </section>

        <section className="rbt-section">
          <span className="rbt-kicker">DESIGNED AROUND YOU</span>
          <h2>Discover what is possible.</h2>

          <div className="rbt-feature-grid">
            {product.features.map(([title, description], index) => (
              <article className="rbt-feature" key={title}>
                <span className="rbt-feature-icon">{product.symbol}</span>
                <small>0{index + 1}</small>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="rbt-section">
          <div className="rbt-cta">
            <span className="rbt-kicker">YOUR NEXT CHAPTER</span>
            <h2>Make the most of your creator journey.</h2>
            <p>Join a community built around support, growth and innovation.</p>

            <div className="rbt-actions">
              <Link href="/join" className="rbt-button">Join the Bloodline ↗</Link>
              <Link href="/requirements" className="rbt-secondary">View Requirements</Link>
            </div>
          </div>
        </section>

        <section className="rbt-section">
          <span className="rbt-kicker">ONE CONNECTED ECOSYSTEM</span>
          <h2>Explore more Royals technology.</h2>

          <div className="rbt-related-grid">
            {products.filter((item) => item.slug !== slug).map((item) => (
              <Link
                key={item.slug}
                href={`/technology/${item.slug}`}
                className="rbt-related"
                style={{ "--rbt-accent": item.color } as CSSProperties}
              >
                <span>{item.symbol}</span>
                <strong>{item.name}</strong>
                <small>↗</small>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
