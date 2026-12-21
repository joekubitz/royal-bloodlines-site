"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isPublicPage } from "./PublicNavigation";

export default function PublicFooter() {
  const pathname = usePathname();

  if (!isPublicPage(pathname)) return null;

  return (
    <footer className="rb2-shared-footer">
      <div className="rb2-footer-content">
        <div className="rb2-footer-brand">
          <span className="rb2-nav-crown">♛</span>
          <h2>ROYALS BLOODLINE</h2>
          <p>Your Crown. Your Journey.</p>
          <p>
            Building a stronger community of LIVE creators
            through support, opportunity and innovation.
          </p>
        </div>

        <div>
          <h3>Discover</h3>
          <Link href="/#about">About Royals</Link>
          <Link href="/requirements">Requirements</Link>
          <Link href="/hall-of-fame">Hall of Fame</Link>
          <Link href="/#technology">Our Technology</Link>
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
          <a
            href="https://discord.gg/bFqUE388"
            target="_blank"
            rel="noopener noreferrer"
          >
            Join Discord ↗
          </a>
        </div>
      </div>

      <div className="rb2-footer-bottom">
        <span>
          © {new Date().getFullYear()} Royals Bloodline.
          All rights reserved.
        </span>

        <div>
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/terms-of-service">Terms of Service</Link>
        </div>
      </div>
    </footer>
  );
}
