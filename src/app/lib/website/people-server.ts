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
          bio: "",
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
