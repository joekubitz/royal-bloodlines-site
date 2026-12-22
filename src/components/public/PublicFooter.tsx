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
import { isPublicPage } from "./PublicNavigation";

export default function PublicFooter({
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

  const logo = preview
    ? preview.logoUrl
    : contentImage(contentText(branding, "logoPath"));

  const socialLinks = contentEntries(
    branding, "socialLinks"
  );

  const footerText = contentText(
    branding,
    "footerText",
    "© {year} Royals Bloodline. All rights reserved."
  ).replaceAll("{year}", String(new Date().getFullYear()));


  if (!isPublicPage(pathname)) return null;

  return (
    <footer className="rb2-shared-footer">
      <div className="rb2-footer-content">
        <div className="rb2-footer-brand">
          {logo ? (
            <img
              src={logo}
              alt={brandName}
              className="rb2-cms-brand-logo"
            />
          ) : (
            <span className="rb2-nav-crown">♛</span>
          )}
          <h2>{brandName.toUpperCase()}</h2>
          <p>{contentText(
            branding, "tagline", "Your Crown. Your Journey."
          )}</p>
          <p>{contentText(
            branding,
            "description",
            "Building a stronger community of LIVE creators through support, opportunity and innovation."
          )}</p>
        </div>

        <div>
          <h3>Discover</h3>
          <Link href="/#about">About Royals</Link>
          <Link href="/requirements">Requirements</Link>
          <Link href="/hall-of-fame">Hall of Fame</Link>
          <Link href="/technology">Our Technology</Link>
        </div>

        <div>
          <h3>Our People</h3>
          <Link href="/agents">Meet Our Agents</Link>
          <Link href="/leadership">Our Founder</Link>
          <Link href="/recruiters">Recruiters</Link>
          <Link href="/apply">Become an Agent</Link>
        </div>

        <div>
          <h3>Get Connected</h3>
          <Link href="/join">Become a Creator</Link>
          <Link href="/login">Member Login</Link>
          {branding ? (
            socialLinks.filter(entry => entry.link).map(entry => (
              <a
                key={entry.id}
                href={entry.link}
                target="_blank"
                rel="noopener noreferrer"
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
        </div>
      </div>

      <div className="rb2-footer-bottom">
        <span>{footerText}</span>

        <div>
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/terms-of-service">Terms of Service</Link>
        </div>
      </div>
    </footer>
  );
}
