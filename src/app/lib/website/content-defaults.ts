import { hallOfFameMembers } from "./hall-of-fame-defaults";
import {
  emptyContent,
  type ContentEntry,
  type ContentSection,
  type SectionContent,
} from "./content";

function entry(
  id: string,
  title: string,
  description: string,
  link = ""
): ContentEntry {
  return {
    id,
    title,
    description,
    link,
    imagePath: "",
    visible: true,
  };
}

const defaults: Record<ContentSection, SectionContent> = {
  "hall-of-fame": {
    eyebrow: "CELEBRATING OUR CREATORS",
    headline: "Hall of Fame",
    description:
      "Recognizing the achievements and milestones of Royals Bloodline creators.",
    enabled: true,
    achievements: hallOfFameMembers.map(member =>
      entry(member.id, member.name, "1M Diamond Club")
    ),
  },

  technology: {
    eyebrow: "THE ROYALS ECOSYSTEM",
    headline: "Technology built for creators.",
    description:
      "Discover the connected tools that support the Royals Bloodline creator journey.",
    enabled: true,
    products: [
      entry(
        "mobile",
        "Royals Mobile App",
        "Access your Royals Bloodline experience, notifications, upcoming battles and creator resources from your mobile device.",
        "/technology/mobile"
      ),
      entry(
        "arena",
        "Bloodline Arena",
        "Discover battle opportunities, participate in events and manage your competitive LIVE journey.",
        "/technology/arena"
      ),
      entry(
        "royal-assist",
        "Royal Assist",
        "Intelligent creator support, personalized performance insights and assistance navigating the Royals ecosystem.",
        "/technology/royal-assist"
      ),
      entry(
        "connect",
        "Royals Connect",
        "Stay connected with your team and the Royals Bloodline community.",
        "/technology/connect"
      ),
      entry(
        "academy",
        "Royals Academy",
        "Creator education, professional development and opportunities to strengthen your LIVE skills.",
        "/technology/academy"
      ),
      entry(
        "analytics",
        "Creator Analytics",
        "Understand your performance, monitor your progress and identify opportunities for growth.",
        "/technology/analytics"
      ),
    ],
  },

  requirements: {
    eyebrow: "STANDARDS. CONSISTENCY. GROWTH.",
    headline: "Great journeys begin with strong foundations.",
    description:
      "Understand what it takes to become part of Royals Bloodline and build a consistent LIVE presence.",

    requirements: [
      entry(
        "age",
        "18+",
        "You must be at least 18 years old."
      ),
      entry(
        "location",
        "US & CA",
        "You must reside in the United States or Canada."
      ),
      entry(
        "membership",
        "$0 membership",
        "There is no membership fee to join Royals Bloodline."
      ),
      entry(
        "followers",
        "Open follower count",
        "Royals Bloodline does not impose a minimum follower count. TikTok eligibility rules still apply."
      ),
    ],

    expectations: [
      entry(
        "live-days",
        "12 LIVE days",
        "Monthly active standard."
      ),
      entry(
        "live-hours",
        "25 LIVE hours",
        "Monthly active standard."
      ),
      entry(
        "agent-guidance",
        "Consistency creates opportunity.",
        "Speak with your agent if you need guidance meeting these expectations."
      ),
    ],

    faq: [
      entry(
        "following",
        "Do I need a large following?",
        "No. Royals Bloodline does not impose a minimum follower count. You must still meet applicable TikTok LIVE and agency eligibility requirements."
      ),
      entry(
        "country",
        "Can I join from outside the US or Canada?",
        "Our network currently supports creators located in the United States and Canada."
      ),
      entry(
        "agent",
        "How do I choose an agent?",
        "Visit our agent directory, explore the available teams and select an agent whose approach fits your goals.",
        "/agents"
      ),
      entry(
        "acceptance",
        "Does passing the eligibility checker guarantee acceptance?",
        "No. The checker provides general guidance. Final eligibility is subject to TikTok and agency review."
      ),
      entry(
        "onboarding",
        "What happens after I choose an agent?",
        "Use their invitation link and follow the TikTok onboarding instructions."
      ),
    ],

    ctaText: "Join the Bloodline",
  },

  recruitment: {
    eyebrow: "BECOME A ROYALS CREATOR",
    headline: "Your crown. Your next chapter.",
    description:
      "Whether you're just starting out or ready to take your LIVE journey further, discover a network built around your growth.",

    benefits: [
      entry(
        "education",
        "Creator education",
        "Develop your skills through Royals Academy.",
        "/technology/academy"
      ),
      entry(
        "battles",
        "Battle opportunities",
        "Discover competitive LIVE opportunities through Bloodline Arena.",
        "/technology/arena"
      ),
      entry(
        "insights",
        "Performance insights",
        "Understand your progress with creator analytics.",
        "/technology/analytics"
      ),
      entry(
        "assistance",
        "Intelligent assistance",
        "Access creator support through Royal Assist.",
        "/technology/royal-assist"
      ),
      entry(
        "community",
        "Connected community",
        "Stay connected throughout your creator journey.",
        "/technology/connect"
      ),
    ],

    steps: [
      entry(
        "discover",
        "Discover Royals",
        "Explore our creator benefits and connected technology.",
        "/technology"
      ),
      entry(
        "requirements",
        "Review Requirements",
        "Understand the standards and expectations of our network.",
        "/requirements"
      ),
      entry(
        "agent",
        "Find Your Agent",
        "Choose the agent and team that feel right for your journey.",
        "/agents"
      ),
      entry(
        "join",
        "Join the Bloodline",
        "Open your chosen agent's invitation and follow the TikTok onboarding process.",
        "/agents"
      ),
    ],

    faq: [],
    ctaText: "Check Your Eligibility",
  },

  application: {
    eyebrow: "ROYALS BLOODLINE • LEADERSHIP OPPORTUNITIES",
    headline: "Build your team. Build your legacy.",
    description:
      "Become a Royals Bloodline agent and help shape the next generation of LIVE creators.",

    instructions: [
      entry(
        "application",
        "Complete your application",
        "Complete all six application stages."
      ),
      entry(
        "review",
        "Review your information",
        "Review your answers before submitting your application."
      ),
      entry(
        "leadership",
        "Leadership review",
        "Leadership will review your application."
      ),
    ],

    expectations: [
      entry(
        "age",
        "Age requirement",
        "Applicants must be at least 18 years old."
      ),
      entry(
        "recruitment",
        "Creator recruitment",
        "Be prepared to meet the recruitment commitments described in the application."
      ),
      entry(
        "policies",
        "Agency policies",
        "Applicants must agree to follow applicable agency policies."
      ),
    ],

    successMessage:
      "Your application has been submitted. Submission does not guarantee acceptance.",
  },

  branding: {
    brandName: "ROYALS BLOODLINE",
    tagline: "Your Crown. Your Journey.",
    description:
      "Building a stronger community of LIVE creators through support, opportunity and innovation.",
    logoPath: "",
    footerText:
      "© {year} Royals Bloodline. All rights reserved.",

    socialLinks: [
      entry(
        "discord",
        "Join Discord",
        "Connect with the Royals Bloodline community.",
        "https://discord.gg/bFqUE388"
      ),
    ],

    announcementEnabled: false,
    announcementText: "",
  },
};

export function getContentDefaults(
  section: ContentSection
): SectionContent {
  return JSON.parse(
    JSON.stringify({
      ...emptyContent(section),
      ...defaults[section],
    })
  );
}
