import "server-only";

import {
  makeProfile,
  type PeopleContent,
  type PeopleSection,
} from "./people";

import {
  recruiterDefaults,
} from "./people-defaults";

import {
  getWebsiteAdminContext,
} from "./admin";

type AdminContext = Extract<
  Awaited<ReturnType<typeof getWebsiteAdminContext>>,
  { status: 200 }
>;

export async function loadPeopleDefaults(
  db: AdminContext["db"],
  section: PeopleSection
): Promise<PeopleContent> {
  if (section === "recruiters") {
    return recruiterDefaults;
  }

  if (section === "leadership") {
    return {
      profiles: [
        makeProfile({
          id: "founder-camerakings",
          slug: "camerakings",
          name: "CameraKings",
          title: "Founder & CEO",
          shortBio:
            "Founder and CEO of Royals Bloodline.",
          bio: "Camera Kings is the Founder and CEO of Royals Bloodline, a high-performance TikTok LIVE agency built on structure, strategy, and elite execution. Since becoming a talent agent in 2023, he has dedicated himself to mastering the TikTok LIVE ecosystem — from battle mechanics and diamond optimization to creator psychology and long-term brand scaling.\n\nBefore focusing primarily on agency leadership, Camera Kings was active in battles and tournaments, gaining firsthand experience in competitive LIVE environments. Today, while he still enjoys going live and hosting box battles, his primary mission is developing creators into high-earning, high-impact digital brands.\n\nHis expertise spans:\n• Battle strategy & box battle hosting\n• Diamond scaling systems\n• Creator positioning & optimization\n• Agency infrastructure & performance accountability\n• Leadership development within LIVE environments\n\nCamera Kings has faced significant adversity throughout his life — experiences that shaped his resilience, discipline, and leadership philosophy. That resilience now defines how he builds. While life has tested him, the TikTok LIVE arena is a space he understands instinctively. He approaches the platform strategically — analyzing patterns, studying gifting behavior, and engineering growth systems that produce measurable results.\n\nHe doesn’t just build creators. He builds empires.\n\nUnder his leadership, Royals Bloodline operates as more than an agency — it is a performance-driven network committed to growth, structure, and excellence. Creators who join are expected to execute with discipline, elevate their standards, and operate with purpose.\n\nThis isn’t for the weak.\nThis is for creators ready to level up.\n\nCrowning Creators. Building Empires.",
          image: "/leadership/camerakings.png",
          joinLink:
            "https://www.tiktok.com/t/ZS2AxPFhy/",
        }),
      ],
    };
  }

  const { data, error } = await db
    .from("agents")
    .select(
      "id,slug,name,bio_short,bio,image,join_link,sort_order"
    )
    .order("sort_order")
    .order("id");

  if (error) throw error;

  return {
    profiles: (data ?? []).map((p, index) =>
      makeProfile({
        id: String(p.id),
        slug: p.slug,
        name: p.name,
        title: "Royals Bloodline Agent",
        shortBio: p.bio_short ?? "",
        bio: p.bio ?? "",
        image: p.image ?? "",
        joinLink: p.join_link ?? "",
        sortOrder: index,
      })
    ),
  };
}
