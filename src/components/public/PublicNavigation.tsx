"use client";

import type { SectionContent } from "@/app/lib/website/content";

import {
  usePublishedContent,
  contentText,
  contentEntries,
  contentImage,
} from "@/components/public/usePublishedContent";


import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import Navbar from "@/components/Navbar";
import "./public-shell.css";

const groups = [
  {
    title: "Discover",
    links: [
      { label: "About Royals", href: "/#about" },
      { label: "Creator Benefits", href: "/#benefits" },
      { label: "Requirements", href: "/requirements" },
      { label: "Hall of Fame", href: "/hall-of-fame" },
    ],
  },
  {
    title: "Our People",
    links: [
      { label: "Meet Our Agents", href: "/agents" },
      { label: "Our Founder", href: "/leadership" },
      { label: "Recruiters", href: "/recruiters" },
      { label: "Become an Agent", href: "/apply" },
    ],
  },
  {
    title: "Technology",
    links: [
      { label: "Royals Platform", href: "/technology" },
      { label: "Royals Mobile App", href: "/technology/mobile" },
      { label: "Bloodline Arena", href: "/technology/arena" },
      { label: "Royal Assist", href: "/technology/royal-assist" },
      { label: "Royals Connect", href: "/technology/connect" },
      { label: "Royals Academy", href: "/technology/academy" },
      { label: "Creator Analytics", href: "/technology/analytics" },
    ],
  },
];

export function isPublicPage(path: string) {
  return [
    "/",
    "/agents",
    "/requirements",
    "/leadership",
    "/recruiters",
    "/apply",
    "/join",
    "/hall-of-fame",
    "/privacy-policy",
    "/terms-of-service",
    "/handbook",
   ].includes(path)
    || path.startsWith("/agents/")
    || path === "/technology"
    || path.startsWith("/technology/");
}

export default function PublicNavigation({
  preview,
}: {
  preview?: {
    pathname: string;
    branding: SectionContent | null;
    logoUrl: string;
  };
} = {}) {
  const currentPathname = usePathname();
  const pathname = preview?.pathname ?? currentPathname;

  const liveBranding = usePublishedContent(
    "branding",
    !preview && isPublicPage(pathname)
  );

  const branding = preview
    ? preview.branding
    : liveBranding;



  const brandName = contentText(
    branding, "brandName", "Royals Bloodline"
  );

  const tagline = contentText(
    branding, "tagline", "Your Crown. Your Journey."
  );

  const logo = preview
    ? preview.logoUrl
    : contentImage(contentText(branding, "logoPath"));

  const socialLinks = contentEntries(
    branding, "socialLinks"
  );

  const [open, setOpen] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const header = useRef<HTMLElement>(null);

  function close() {
    setOpen(null);
    setMobile(false);
  }

  useEffect(() => {
    setOpen(null);
    setMobile(false);
  }, [pathname]);

  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!header.current?.contains(e.target as Node)) {
        setOpen(null);
        setMobile(false);
      }
    }

    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(null);
        setMobile(false);
      }
    }

    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  if (!isPublicPage(pathname)) return <Navbar />;

  return (
    <header className="rb2-nav" ref={header}>
      <div className="rb2-nav-inner">
        <Link href="/" className="rb2-nav-brand" onClick={close}>
          {logo ? (
              <img
                src={logo}
                alt={brandName}
                className="rb2-cms-brand-logo"
              />
            ) : (
              <span className="rb2-nav-crown">♛</span>
            )}
          <span>
            <strong>{brandName.toUpperCase()}</strong>
            <small>{tagline.toUpperCase()}</small>
          </span>
        </Link>

        <nav className="rb2-nav-desktop" aria-label="Main navigation">
          <Link href="/" onClick={close}>Home</Link>

          {groups.map((group) => (
            <div className="rb2-nav-group" key={group.title}>
              <button
                type="button"
                aria-expanded={open === group.title}
                onClick={() =>
                  setOpen(open === group.title ? null : group.title)
                }
              >
                {group.title}
                <span className="rb2-chevron">⌄</span>
              </button>

              {open === group.title && (
                <div className="rb2-dropdown">
                  <small>EXPLORE {group.title.toUpperCase()}</small>

                  {group.links.map((link) => (
                    <Link
                      href={link.href}
                      key={link.label}
                      onClick={close}
                    >
                      {link.label}
                      <span>↗</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>

        <div className="rb2-nav-actions">
          <Link href="/login" className="rb2-nav-login">
            Member Login
          </Link>

          <Link href="/join" className="rb2-nav-join">
            Join the Bloodline ↗
          </Link>

          <button
            type="button"
            className="rb2-menu-toggle"
            aria-label="Toggle navigation"
            aria-expanded={mobile}
            onClick={() => setMobile(!mobile)}
          >
            {mobile ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {branding?.announcementEnabled === true &&
        contentText(branding, "announcementText") && (
        <div className="rb2-cms-global-announcement">
          {contentText(branding, "announcementText")}
        </div>
      )}

      {mobile && (
        <nav className="rb2-mobile-nav" aria-label="Mobile navigation">
          <Link href="/" onClick={close}>Home</Link>

          {groups.map((group) => (
            <div key={group.title}>
              <h3>{group.title}</h3>
              {group.links.map((link) => (
                <Link
                  href={link.href}
                  key={link.label}
                  onClick={close}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          ))}

          <Link href="/login" onClick={close}>Member Login</Link>

          {branding ? (
            socialLinks.filter(entry => entry.link).map(entry => (
              <a
                key={entry.id}
                href={entry.link}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
              >
                {entry.title} ↗
              </a>
            ))
          ) : (
            <a
              href="https://discord.gg/bFqUE388"
              target="_blank"
              rel="noopener noreferrer"
            >
              Join Discord ↗
            </a>
          )}

          <Link href="/join" className="rb2-nav-join" onClick={close}>
            Join the Bloodline ↗
          </Link>
        </nav>
      )}
    </header>
  );
}
