export const products = [
  {
    slug: "mobile",
    name: "Royals Mobile App",
    category: "YOUR AGENCY IN YOUR POCKET",
    headline: "Your journey. Anywhere.",
    description: "Stay connected to your creator journey with the Royals Bloodline mobile experience.",
    symbol: "▣",
    color: "#dfbd73",
    features: [
      ["Creator Dashboard", "Access your creator information from one convenient destination."],
      ["Battle Notifications", "Stay informed about upcoming battles and opportunities."],
      ["Rewards", "Keep track of your rewards and achievements."],
      ["Agency Updates", "Stay connected with important announcements."]
    ],
    tabs: ["Dashboard", "Battles", "Rewards"],
    previews: [
      [["Welcome to Royals", "Your creator dashboard"], ["Upcoming battle", "View your schedule"], ["Agency announcements", "Stay connected"]],
      [["Battle Center", "Explore upcoming events"], ["Your schedule", "Manage your participation"], ["Event updates", "Stay informed"]],
      [["Your rewards", "Celebrate your achievements"], ["Milestones", "Keep progressing"], ["Reward history", "Review your journey"]]
    ]
  },
  {
    slug: "royal-assist",
    name: "Royal Assist",
    category: "INTELLIGENT CREATOR SUPPORT",
    headline: "Support that moves with you.",
    description: "Meet the intelligent assistant designed to help Royals Bloodline creators navigate their agency experience.",
    symbol: "✦",
    color: "#b5a0f0",
    features: [
      ["Agency Knowledge", "Find answers to common agency questions."],
      ["Personalized Insights", "Understand your creator performance through connected information."],
      ["Creator Guidance", "Get help navigating your creator journey."],
      ["Human Support", "Connect with your assigned agent when additional assistance is needed."]
    ],
    tabs: ["Ask a question", "Performance", "Support"],
    previews: [
      [["You", "How can I prepare for my next LIVE?"], ["Royal Assist", "Plan your content, check your setup and prepare a topic to engage your audience."], ["Your next step", "Explore creator education resources."]],
      [["You", "Where can I review my progress?"], ["Royal Assist", "Your creator dashboard brings your performance information together."], ["Your next step", "Visit your creator dashboard."]],
      [["You", "I need help from my agent."], ["Royal Assist", "Your assigned agent can provide additional personalized support."], ["Your next step", "Connect with your agent."]]
    ]
  },
  {
    slug: "arena",
    name: "Bloodline Arena",
    category: "BUILT FOR COMPETITION",
    headline: "Enter the arena.",
    description: "Discover organized creator battles, competitive opportunities and events built around the LIVE experience.",
    symbol: "⚔",
    color: "#e88d75",
    features: [
      ["Organized Battles", "Participate in scheduled creator competitions."],
      ["Creator Matchmaking", "Discover competitive opportunities through organized matchmaking."],
      ["Event Registration", "Explore events and register through the platform."],
      ["Battle Schedules", "Keep track of upcoming matches and event information."]
    ],
    tabs: ["Events", "Matchup", "Schedule"],
    previews: [
      [["Royal Showdown", "Example creator competition"], ["Community Battle Night", "Example community event"], ["Event registration", "Explore opportunities"]],
      [["Creator A", "VS"], ["Creator B", "Illustrative matchup"], ["Battle details", "Review your scheduled event"]],
      [["Upcoming event", "Example battle schedule"], ["Match information", "Prepare for your competition"], ["Event reminders", "Stay informed"]]
    ]
  },
  {
    slug: "connect",
    name: "Royals Connect",
    category: "COMMUNITY WITHOUT DISTANCE",
    headline: "Stay connected. Grow together.",
    description: "A connected communication experience designed around the Royals Bloodline community.",
    symbol: "◎",
    color: "#8abedc",
    features: [
      ["Creator Communication", "Stay connected within your agency experience."],
      ["Agent Connections", "Keep communication close to your creator journey."],
      ["Community", "Build meaningful connections across the Royals ecosystem."],
      ["Connected Platform", "Access communication tools alongside your agency resources."]
    ],
    tabs: ["Messages", "Community", "Updates"],
    previews: [
      [["Your agent", "Welcome to the team!"], ["Creator", "Thank you! Excited to get started."], ["Your agent", "Reach out whenever you need guidance."]],
      [["Royals community", "Connect with your network"], ["Creator connections", "Grow together"], ["Team communication", "Stay in touch"]],
      [["Agency updates", "Important information"], ["Community news", "Stay connected"], ["Your conversations", "Continue the discussion"]]
    ]
  },
  {
    slug: "academy",
    name: "Royals Academy",
    category: "KNOWLEDGE IS YOUR ADVANTAGE",
    headline: "Learn more. Become more.",
    description: "Creator education designed to help you build confidence, develop skills and navigate the LIVE experience.",
    symbol: "◇",
    color: "#8ec8aa",
    features: [
      ["Creator Education", "Explore learning opportunities designed for LIVE creators."],
      ["Interactive Learning", "Participate in educational experiences with instructors."],
      ["Webinar Experiences", "Learn through structured presentations and discussions."],
      ["Skill Development", "Build knowledge that supports your creator journey."]
    ],
    tabs: ["Learning", "Classroom", "Resources"],
    previews: [
      [["LIVE fundamentals", "Example learning topic"], ["Audience engagement", "Example learning topic"], ["Creator development", "Example learning topic"]],
      [["Instructor", "Illustrative classroom experience"], ["Learning session", "Explore creator education"], ["Discussion", "Learn alongside your community"]],
      [["Creator preparation", "Develop your skills"], ["LIVE strategies", "Build your confidence"], ["Agency guidance", "Continue learning"]]
    ]
  },
  {
    slug: "analytics",
    name: "Creator Analytics",
    category: "TURN INSIGHTS INTO PROGRESS",
    headline: "Know your progress.",
    description: "Understand your creator journey with connected performance insights and goal tracking.",
    symbol: "↗",
    color: "#dfbd73",
    features: [
      ["Performance Insights", "Review your individual creator performance."],
      ["Goal Tracking", "Understand your progress toward creator milestones."],
      ["Activity Overview", "Keep track of your LIVE activity."],
      ["Reward Visibility", "Stay informed about your rewards and achievements."]
    ],
    tabs: ["Overview", "Goals", "Rewards"],
    previews: [
      [["Performance overview", "Illustrative dashboard"], ["Creator activity", "Review your progress"], ["Your milestones", "Understand your journey"]],
      [["Creator goals", "Track your personal objectives"], ["Progress review", "Identify your next steps"], ["Agent guidance", "Work toward your goals"]],
      [["Reward overview", "Review your achievements"], ["Milestones", "Celebrate your progress"], ["Reward information", "Stay informed"]]
    ]
  }
];

export type Product = (typeof products)[number];
