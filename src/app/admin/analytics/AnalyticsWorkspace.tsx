"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export default function AnalyticsWorkspace({
  children,
  isAdmin,
}: {
  children: React.ReactNode;
  isAdmin: boolean;
}) {
  const pathname = usePathname();
  const [theme, setTheme] = useState("light");
  const [activeHash, setActiveHash] = useState("overview");

  useEffect(() => {
    const sync = () => setActiveHash(
      window.location.hash.slice(1) || "overview"
    );
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("rb-analytics-navigation", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("rb-analytics-navigation", sync);
    };
  }, [pathname]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("rb-analytics-theme");
      if (saved === "dark") setTheme("dark");
    } catch {}
  }, []);

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    try {
      localStorage.setItem("rb-analytics-theme", next);
    } catch {}
  }

  return (
    <div className="rb-analytics" data-theme={theme} data-section={activeHash} data-admin={isAdmin}>
      <aside className="rb-analytics-sidebar">
        <div className="rb-analytics-brand">
          <img src="/rb-logo.jpg" alt="Royals Bloodline" />
          <div>
            <strong>ROYALS</strong>
            <span>ANALYTICS</span>
          </div>
        </div>

        <div className="rb-nav-label">WORKSPACE</div>

        <nav
          aria-label="Analytics navigation"
          onClick={(event) => {
            const link = (event.target as HTMLElement).closest("a");
            if (!link || pathname !== "/admin/analytics") return;
            const hash = new URL(link.href).hash;
            if (!hash) return;
            event.preventDefault();
            window.history.pushState(null, "", hash);
            window.dispatchEvent(new Event("rb-analytics-navigation"));
            window.scrollTo({ top: 0, behavior: "instant" });
          }}
        >
          <Link
            href="/admin/analytics#overview"
            aria-current={pathname === "/admin/analytics" && activeHash === "overview" ? "page" : undefined}
          >
            <span>▦</span> Team Overview
          </Link>

          <Link href="/admin/analytics#creator-performance" aria-current={((pathname === "/admin/analytics" && activeHash === "creator-performance") || pathname.startsWith("/admin/analytics/creator/")) ? "page" : undefined}>
            <span>◎</span> Creators
          </Link>

          <Link href="/admin/analytics#requirements" aria-current={pathname === "/admin/analytics" && activeHash === "requirements" ? "page" : undefined}>
            <span>✓</span> Requirements
          </Link>

          <Link href="/admin/analytics#trends" aria-current={pathname === "/admin/analytics" && activeHash === "trends" ? "page" : undefined}>
            <span>↗</span> Performance Trends
          </Link>

          <Link href="/admin/analytics#performance-alerts" aria-current={pathname === "/admin/analytics" && activeHash === "performance-alerts" ? "page" : undefined}>
            <span>!</span> Performance Alerts
          </Link>
          {isAdmin && (<Link className="rb-admin-navigation" href="/admin/analytics#agents"
            aria-current={pathname === "/admin/analytics" && activeHash === "agents" ? "page" : undefined}>
            <span>♙</span> Agent Performance
          </Link>)}
          <Link href="/admin/analytics#all"
            aria-current={pathname === "/admin/analytics" && activeHash === "all" ? "page" : undefined}>
            <span>▤</span> All Data
          </Link>
        </nav>


        {isAdmin && (
        <div className="rb-admin-tools">
          <div className="rb-nav-label">ADMINISTRATION</div>
          <nav aria-label="Administration">
            <Link href="/admin/analytics/upload" className="rb-admin-upload" aria-current={pathname === "/admin/analytics/upload" ? "page" : undefined}><span>↑</span> Upload Backstage Data</Link>
            <Link href="/admin/analytics/imports" aria-current={pathname.startsWith("/admin/analytics/imports") ? "page" : undefined}><span>◷</span> Import History</Link>
            <Link href="/admin/analytics/goals" aria-current={pathname === "/admin/analytics/goals" ? "page" : undefined}><span>◎</span> Diamond Goals</Link>
            <Link href="/admin/analytics/challenges" aria-current={pathname.startsWith("/admin/analytics/challenges") ? "page" : undefined}><span>♛</span> Agent Challenges</Link>
            <Link href="/admin/analytics/agents" aria-current={pathname === "/admin/analytics/agents" ? "page" : undefined}><span>♙</span> Manage Agent Access</Link>
          </nav>
        </div>

        )}

        <div className="rb-nav-label">PREFERENCES</div>

        <button onClick={toggleTheme} type="button">
          <span>{theme === "light" ? "☾" : "☀"}</span>
          {theme === "light" ? "Dark Mode" : "Light Mode"}
        </button>

        <div className="rb-sidebar-bottom">
          <Link href="/portal">← Return to Portal</Link>
          <small>ROYALS BLOODLINE · 2.0</small>
        </div>
      </aside>

      <div className="rb-analytics-content">
        <div className="rb-workspace-topbar">
          <span>Royals Bloodline / Analytics</span>
          <button type="button" onClick={toggleTheme}>
            {theme === "light" ? "☾ Dark" : "☀ Light"}
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
