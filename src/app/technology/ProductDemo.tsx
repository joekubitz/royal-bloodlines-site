"use client";

import { useState } from "react";
import type { Product } from "./products";

export default function ProductDemo({ product }: { product: Product }) {
  const [active, setActive] = useState(0);

  return (
    <div className="rbt-demo">
      <div className="rbt-demo-top">
        <div className="rbt-demo-brand">
          <span className="rbt-symbol">{product.symbol}</span>
          <div>
            <strong>{product.name}</strong>
            <small>Royals Bloodline</small>
          </div>
        </div>
        <span className="rbt-demo-badge">DEMO</span>
      </div>

      <div className="rbt-demo-content">
        <div className="rbt-tabs" aria-label="Product demonstration">
          {product.tabs.map((tab, index) => (
            <button
              key={tab}
              type="button"
              aria-pressed={active === index}
              className={active === index ? "rbt-tab active" : "rbt-tab"}
              onClick={() => setActive(index)}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="rbt-demo-heading">
          <small>EXPLORE THE EXPERIENCE</small>
          <h3>{product.tabs[active]}</h3>
        </div>

        {product.slug === "analytics" && active === 0 && (
          <div className="rbt-chart" aria-label="Illustrative performance chart">
            {[24, 38, 30, 57, 48, 74, 65, 92].map((height, index) => (
              <div key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
        )}

        {product.previews[active].map(([title, detail], index) => (
          <div
            key={`${active}-${index}`}
            className={
              product.slug === "royal-assist" || product.slug === "connect"
                ? "rbt-demo-row rbt-message"
                : "rbt-demo-row"
            }
          >
            <span className="rbt-row-icon">
              {product.slug === "royal-assist" ? "✦" : product.symbol}
            </span>
            <div>
              <strong>{title}</strong>
              <p>{detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="rbt-demo-bottom">
        Interactive illustration · Not live account data
      </div>
    </div>
  );
}
