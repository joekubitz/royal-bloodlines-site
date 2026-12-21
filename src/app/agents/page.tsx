"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "../supabase/client";
import "./agents.css";

type Agent = {
  id: number;
  slug: string;
  name: string;
  bio_short: string;
  image: string | null;
  sort_order: number;
};

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    async function loadAgents() {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("agents")
        .select("id, slug, name, bio_short, image, sort_order")
        .order("sort_order", { ascending: true });

      if (error) {
        setErrorMessage("Unable to load agents. Please try again.");
      } else {
        setAgents(data ?? []);
      }

      setLoading(false);
    }

    loadAgents();
  }, []);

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
                  <span className="rba-kicker">ROYALS BLOODLINE</span>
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
