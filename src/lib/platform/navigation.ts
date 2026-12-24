import type { PlatformAccess } from "./access";

export type PlatformIcon =
  | "dashboard"
  | "swords"
  | "analytics"
  | "messages"
  | "academy"
  | "image"
  | "users"
  | "globe"
  | "bot"
  | "settings"
  | "bell"
  | "support"
  | "profile"
  | "calendar"
  | "logout";

export type PlatformNavItem = {
  label: string;
  href: string;
  icon: PlatformIcon;
};

export type PlatformNavGroup = {
  label: string;
  items: PlatformNavItem[];
};

export function getPlatformNavigation(
  access: PlatformAccess
): PlatformNavGroup[] {
  const workspace: PlatformNavItem[] = [
    {
      label: "Overview",
      href: "/portal",
      icon: "dashboard",
    },
  ];

  const operations: PlatformNavItem[] = [];
  const administration: PlatformNavItem[] = [];
  const account: PlatformNavItem[] = [];
  const battleOperations: PlatformNavItem[] = access.isAdmin
    ? [
        {
          label: "Events",
          href: "/bloodline-arena/admin/events",
          icon: "calendar",
        },
        {
          label: "Matchmaking",
          href: "/bloodline-arena/admin/matchmaking",
          icon: "swords",
        },
        {
          label: "Battles",
          href: "/bloodline-arena/admin/battles",
          icon: "swords",
        },
        {
          label: "Schedule Export",
          href: "/bloodline-arena/admin/schedule-export",
          icon: "calendar",
        },
      ]
    : [];

  if (access.hasBattleAccess) {
    workspace.push({
      label: "Bloodline Arena",
      href: access.isAdmin
        ? "/bloodline-arena/admin"
        : access.isAgent
          ? "/bloodline-arena/agent"
          : "/bloodline-arena",
      icon: "swords",
    });
  }


  if (access.hasBattleAccess) {
    workspace.push({
      label: "Notifications",
      href: "/bloodline-arena/notifications",
      icon: "bell",
    });
  }

  if (access.hasAnalyticsAccess) {
    workspace.push({
      label: "Backstage Analytics",
      href: "/admin/analytics",
      icon: "analytics",
    });
  }

  if (access.hasMessagingAccess) {
    workspace.push({
      label: "Royals Connect",
      href: "/portal/connect",
      icon: "messages",
    });
  }

  if (access.isAdmin || access.isCreator) {
    operations.push({
      label: "Royals Academy",
      href: access.isAdmin
        ? "/bloodline-arena/admin/academy"
        : "/bloodline-arena/academy",
      icon: "academy",
    });
  }

  if (access.hasBattleAccess) {
    operations.push({
      label: "Battle Flyers",
      href: "/bloodline-arena/flyers",
      icon: "image",
    });

    account.push({
      label: "Support Center",
      href: "/bloodline-arena/support",
      icon: "support",
    });

    account.push({
      label: "Profile Picture",
      href: "/bloodline-arena/profile/battle-picture",
      icon: "profile",
    });
  }

  if (access.isAdmin || access.isAgent) {
    operations.push({
      label: "Picture Manager",
      href: "/bloodline-arena/flyers/pictures",
      icon: "image",
    });
  }

  if (access.isAdmin) {
    operations.push({
      label: "Flyer Studio",
      href: "/bloodline-arena/admin/flyers",
      icon: "image",
    });

    administration.push(
      {
        label: "Website Management",
        href: "/bloodline-arena/admin/website",
        icon: "globe",
      },
      {
        label: "Legacy Website Admin",
        href: "/dashboard",
        icon: "settings",
      },
      {
        label: "AI Assistant Center",
        href: "/portal/ai-assistant",
        icon: "bot",
      },
      {
        label: "Lark Integration",
        href: "/portal/lark",
        icon: "messages",
      }
    );
  }

  return [
    { label: "Workspace", items: workspace },
    { label: "Battle Operations", items: battleOperations },
    {
      label: "Agent Tools",
      items: access.isAgent || access.isAdmin
        ? [
            {
              label: "Team Events",
              href: "/bloodline-arena/agent/events",
              icon: "calendar" as const,
            },
          ]
        : [],
    },
    {
      label: "Reporting & Results",
      items: access.isAdmin
        ? [
            {
              label: "Rewards",
              href: "/bloodline-arena/admin/rewards",
              icon: "dashboard" as const,
            },
            {
              label: "Event Leaderboard",
              href: "/bloodline-arena/admin/leaderboard",
              icon: "analytics" as const,
            },
            {
              label: "Event History",
              href: "/bloodline-arena/admin/results",
              icon: "calendar" as const,
            },
          ]
        : [],
    },
    {
      label: "Creator Tools",
      items: access.isCreator || access.isAgent
        ? [
            {
              label: "Upcoming Events",
              href: "/bloodline-arena/events",
              icon: "calendar" as const,
            },
            {
              label: "My Battles",
              href: "/bloodline-arena/battles",
              icon: "swords" as const,
            },
            {
              label: "Matchmaking",
              href: "/bloodline-arena/matchmaking",
              icon: "swords" as const,
            },
          ]
        : [],
    },
    { label: "Tools", items: operations },

    {
      label: "Administration Services",
      items: access.isAdmin
        ? [
            {
              label: "Announcements",
              href: "/bloodline-arena/admin/announcements",
              icon: "bell" as const,
            },
            {
              label: "Activity Log",
              href: "/bloodline-arena/admin/activity",
              icon: "settings" as const,
            },
            {
              label: "Account Linking",
              href: "/bloodline-arena/admin/analytics-links",
              icon: "users" as const,
            },
          ]
        : [],
    },
    { label: "Administration", items: administration },
    { label: "Account", items: account },
  ].filter((group) => group.items.length > 0);
}
