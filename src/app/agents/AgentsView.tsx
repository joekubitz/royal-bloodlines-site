"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import "./agents.css";

type Agent = {
  id: number | string;
  title?: string;
  slug: string;
  name: string;
  bio_short: string;
  image: string | null;
  sort_order: number;
};

export default function AgentsPage({
  initialAgents,
}: {
  initialAgents?: Agent[];
} = {}) {
  const [agents, setAgents] = useState<Agent[]>(initialAgents ?? []);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(initialAgents === undefined);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (initialAgents !== undefined) return;
    const controller = new AbortController();

    async function loadAgents() {
      try {
        const response = await fetch("/api/website/agents", {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Directory unavailable");
        }

        const result = await response.json();

        if (!Array.isArray(result.agents)) {
          throw new Error("Invalid directory response");
        }

        if (!controller.signal.aborted) {
          setAgents(result.agents);
        }
      } catch {
        if (!controller.signal.aborted) {
          setErrorMessage(
            "Unable to load agents. Please try again."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadAgents();

    return () => controller.abort();
  }, [initialAgents]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return agents.filter((agent) =>
      `${agent.name} ${agent.bio_short} ${agent.slug}`
        .toLowerCase()
        .includes(query)
    );
  }, [agents, q]);

  return (
    <main className="rba-page">
      <section className="rba-container rba-directory-hero">
        <span className="rba-kicker">THE PEOPLE BEHIND YOUR JOURNEY</span>
        <h1>Find your team.<br /><em>Build your legacy.</em></h1>
        <p>
          Every creator has a different journey. Find an agent
          who understands your vision and supports your growth.
        </p>
        <div className="rba-search">
          <label htmlFor="agent-search">Find your agent</label>
          <input
            id="agent-search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search by agent or team name..."
          />
        </div>
      </section>

      <section className="rba-container rba-directory">
        <div className="rba-section-heading">
          <h2>Meet our agents</h2>
          {!loading && !errorMessage && (
            <span>{filtered.length} agents</span>
          )}
        </div>

        {loading ? (
          <p role="status">Loading our agents...</p>
        ) : errorMessage ? (
          <p role="alert">{errorMessage}</p>
        ) : (
          <div className="rba-grid">
            {filtered.map((agent) => (
              <Link
                key={agent.id}
                href={`/agents/${agent.slug}`}
                className="rba-card"
              >
                <div className="rba-card-image">
                  {agent.image ? (
                    <img
                      src={agent.image}
                      alt={`${agent.name} team logo`}
                      loading="lazy"
                    />
                  ) : (
                    <span className="rba-placeholder">♛</span>
                  )}
                </div>
                <div className="rba-card-body">
                  <span className="rba-kicker">{agent.title || "ROYALS BLOODLINE"}</span>
                  <h3>{agent.name}</h3>
                  <p>{agent.bio_short}</p>
                  <span className="rba-card-link">Explore team ↗</span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {!loading && !errorMessage && filtered.length === 0 && (
          <div className="rba-empty">
            <h3>No matching agents</h3>
            <p>Try another name or search term.</p>
            <button onClick={() => setQ("")}>Clear search</button>
          </div>
        )}

        <div className="rba-cta">
          <span className="rba-kicker">YOUR NEXT CHAPTER</span>
          <h2>Ready to claim your crown?</h2>
          <p>Discover what it takes to become a Royals Bloodline creator.</p>
          <Link href="/requirements" className="rba-button">
            View Requirements ↗
          </Link>
        </div>
      </section>
    </main>
  );
}
