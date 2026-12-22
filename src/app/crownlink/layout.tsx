import ArenaWorkspaceBoundary from "@/components/platform/ArenaWorkspaceBoundary";
import { getPlatformAccess } from "@/lib/platform/access";
import { getPlatformNavigation } from "@/lib/platform/navigation";
import "@/components/platform/platform.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import LiveNotifications from "./LiveNotifications";

export const metadata: Metadata = {
  title: {
    default: "Bloodline Arena | Royals Bloodline",
    template: "%s | Bloodline Arena",
  },
  description:
    "Bloodline Arena by Royals Bloodline: creator battles, events, matchmaking, schedules, and support.",
  openGraph: {
    title: "Bloodline Arena | Royals Bloodline",
    description:
      "Your home for creator battles, events, matchmaking, schedules, and support.",
    siteName: "Bloodline Arena",
  },
  twitter: {
    card: "summary",
    title: "Bloodline Arena | Royals Bloodline",
    description:
      "Your home for creator battles, events, matchmaking, schedules, and support.",
  },
};

export default async function ArenaLayout({
  children,
}: {
  children: ReactNode;
}) {
  const access = await getPlatformAccess();

  if (!access?.hasBattleAccess) {
    return (
      <>
        {children}
        <LiveNotifications />
      </>
    );
  }

  return (
    <>
      <ArenaWorkspaceBoundary
        groups={getPlatformNavigation(access)}
        email={access.email}
        displayRole={access.displayRole}
      >
        {children}
      </ArenaWorkspaceBoundary>

      <LiveNotifications />
    </>
  );
}
