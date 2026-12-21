export const websiteSections = [
  {
    key: "homepage",
    title: "Homepage",
    symbol: "⌂",
    description: "Manage headlines, announcements, benefits and public statistics.",
    path: "/",
  },
  {
    key: "agents",
    title: "Agent Directory",
    symbol: "♟",
    description: "Manage public agent profiles and recruitment information.",
    path: "/agents",
  },
  {
    key: "recruiters",
    title: "Recruiters",
    symbol: "✦",
    description: "Manage recruiter profiles, photographs and biographies.",
    path: "/recruiters",
  },
  {
    key: "leadership",
    title: "Leadership",
    symbol: "♛",
    description: "Manage founder information and leadership content.",
    path: "/leadership",
  },
  {
    key: "hall-of-fame",
    title: "Hall of Fame",
    symbol: "★",
    description: "Manage public creator recognition and achievements.",
    path: "/hall-of-fame",
  },
  {
    key: "technology",
    title: "Technology",
    symbol: "◈",
    description: "Manage platform showcases and product descriptions.",
    path: "/technology",
  },
  {
    key: "requirements",
    title: "Requirements",
    symbol: "✓",
    description: "Manage public eligibility and membership information.",
    path: "/requirements",
  },
  {
    key: "recruitment",
    title: "Recruitment",
    symbol: "↗",
    description: "Manage creator recruitment and onboarding content.",
    path: "/join",
  },
  {
    key: "application",
    title: "Agent Application",
    symbol: "▤",
    description: "Manage public application instructions and introductory content.",
    path: "/apply",
  },
  {
    key: "branding",
    title: "Navigation & Branding",
    symbol: "◎",
    description: "Manage website branding, navigation and public links.",
    path: "/",
  },
] as const;

export type WebsiteSectionKey =
  typeof websiteSections[number]["key"];
