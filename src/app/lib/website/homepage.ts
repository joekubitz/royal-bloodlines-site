export const homepageDefaults = {
  announcementEnabled: false,
  announcementText: "",
  heroEyebrow: "THE NEXT GENERATION OF CREATORS",
  heroHeadline: "Your Crown.",
  heroAccent: "Your Journey.",
  heroDescription: "More than a TikTok LIVE agency. A community built for creators ready to grow, connect and create something extraordinary.",
  heroPrimaryButton: "Become a Creator",
  heroSecondaryButton: "Meet Our Agents",

  aboutEnabled: true,
  aboutKicker: "THE ROYALS DIFFERENCE",
  aboutHeadline: "More than an agency.",
  aboutDescription: "The support, community and tools you need to take your next step as a LIVE creator.",

  technologyEnabled: true,
  technologyKicker: "THE ROYALS EXPERIENCE",
  technologyHeadline: "Everything you need.",
  technologyAccent: "One connected experience.",
  technologyDescription: "Our dedicated digital platform keeps creators connected to their agency, opportunities and personal progress.",
  technologyButton: "Member Portal Login",

  diamondClubEnabled: true,
  diamondClubKicker: "RECOGNIZING EXCELLENCE",
  diamondClubHeadline: "The Diamond Club.",
  diamondClubDescription: "Celebrating Royals Bloodline creators who have achieved the one-million-diamond monthly milestone.",
  diamondClubButton: "Explore the Hall of Fame",

  founderEnabled: true,
  founderKicker: "THE VISION BEHIND THE BLOODLINE",
  founderHeadline: "Built with purpose.",
  founderName: "CameraKings",
  founderDescription: "Founder of Royals Bloodline. Building a community centered around creator development, leadership and opportunity.",
  founderButton: "Meet Our Founder",

  journeyEnabled: true,
  journeyKicker: "YOUR NEXT CHAPTER",
  journeyHeadline: "Start your journey.",
  journeyStep1Title: "Check your eligibility",
  journeyStep1Description: "Review our creator requirements.",
  journeyStep2Title: "Find your agent",
  journeyStep2Description: "Choose the right support for your goals.",
  journeyStep3Title: "Join the Bloodline",
  journeyStep3Description: "Begin your next chapter with Royals.",

  finalKicker: "THE FUTURE IS YOURS",
  finalHeadline: "Ready to claim your crown?",
  finalDescription: "Your next chapter starts here.",
  finalPrimaryButton: "Join Royals Bloodline",
  finalSecondaryButton: "Become an Agent",
};

export type HomepageContent = typeof homepageDefaults;
export type HomepageKey = keyof HomepageContent;

export function normalizeHomepage(
  input: unknown
): HomepageContent {
  const result = { ...homepageDefaults };

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return result;
  }

  const source = input as Record<string, unknown>;
  const target = result as Record<string, string | boolean>;

  for (const key of Object.keys(homepageDefaults) as HomepageKey[]) {
    const value = source[key];

    if (typeof homepageDefaults[key] === "boolean") {
      if (typeof value === "boolean") target[key] = value;
    } else if (typeof value === "string") {
      target[key] = value.slice(0, 1200);
    }
  }

  return result;
}

export function validateHomepage(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid homepage content.");
  }

  const source = input as Record<string, unknown>;

  for (const key of Object.keys(source)) {
    if (!Object.prototype.hasOwnProperty.call(homepageDefaults, key)) {
      throw new Error("Unsupported homepage field.");
    }
  }

  for (const key of Object.keys(homepageDefaults) as HomepageKey[]) {
    const value = source[key];

    if (typeof value !== typeof homepageDefaults[key]) {
      throw new Error("Invalid or missing field: " + key);
    }

    if (typeof value === "string") {
      const limit = key.endsWith("Description") ? 1200 : 240;

      if (value.length > limit) {
        throw new Error("Field is too long: " + key);
      }

      if (key !== "announcementText" && !value.trim()) {
        throw new Error("Required field: " + key);
      }
    }
  }

  const content = normalizeHomepage(input);

  if (content.announcementEnabled && !content.announcementText.trim()) {
    throw new Error("Enter announcement text before enabling the banner.");
  }

  return content;
}

export const homepageGroups: {
  title: string;
  description: string;
  fields: [HomepageKey, string][];
}[] = [
  {
    title: "Announcement Banner",
    description: "Display an optional announcement above the homepage.",
    fields: [
      ["announcementEnabled", "Show announcement"],
      ["announcementText", "Announcement text"],
    ],
  },
  {
    title: "Hero Section",
    description: "The first impression visitors receive.",
    fields: [
      ["heroEyebrow", "Eyebrow"],
      ["heroHeadline", "Main headline"],
      ["heroAccent", "Accent headline"],
      ["heroDescription", "Description"],
      ["heroPrimaryButton", "Primary button"],
      ["heroSecondaryButton", "Secondary button"],
    ],
  },
  {
    title: "About Royals",
    description: "Introduce the Royals Bloodline experience.",
    fields: [
      ["aboutEnabled", "Show section"],
      ["aboutKicker", "Eyebrow"],
      ["aboutHeadline", "Headline"],
      ["aboutDescription", "Description"],
    ],
  },
  {
    title: "Technology Showcase",
    description: "Introduce the Royals digital ecosystem.",
    fields: [
      ["technologyEnabled", "Show section"],
      ["technologyKicker", "Eyebrow"],
      ["technologyHeadline", "Headline"],
      ["technologyAccent", "Accent headline"],
      ["technologyDescription", "Description"],
      ["technologyButton", "Button label"],
    ],
  },
  {
    title: "Diamond Club",
    description: "Recognize existing creator achievements.",
    fields: [
      ["diamondClubEnabled", "Show section"],
      ["diamondClubKicker", "Eyebrow"],
      ["diamondClubHeadline", "Headline"],
      ["diamondClubDescription", "Description"],
      ["diamondClubButton", "Button label"],
    ],
  },
  {
    title: "Founder Spotlight",
    description: "Introduce the founder and agency vision.",
    fields: [
      ["founderEnabled", "Show section"],
      ["founderKicker", "Eyebrow"],
      ["founderHeadline", "Headline"],
      ["founderName", "Founder name"],
      ["founderDescription", "Description"],
      ["founderButton", "Button label"],
    ],
  },
  {
    title: "Recruitment Journey",
    description: "Explain the three steps to joining Royals.",
    fields: [
      ["journeyEnabled", "Show section"],
      ["journeyKicker", "Eyebrow"],
      ["journeyHeadline", "Headline"],
      ["journeyStep1Title", "Step one title"],
      ["journeyStep1Description", "Step one description"],
      ["journeyStep2Title", "Step two title"],
      ["journeyStep2Description", "Step two description"],
      ["journeyStep3Title", "Step three title"],
      ["journeyStep3Description", "Step three description"],
    ],
  },
  {
    title: "Final Call to Action",
    description: "Encourage visitors to take their next step.",
    fields: [
      ["finalKicker", "Eyebrow"],
      ["finalHeadline", "Headline"],
      ["finalDescription", "Description"],
      ["finalPrimaryButton", "Primary button"],
      ["finalSecondaryButton", "Secondary button"],
    ],
  },
];
