
import {
  makeProfile,
  slugify,
  type PeopleContent,
} from "./people";

const existingRecruiters = [
  {
    name: "ExoticBlaze",
    username: "@exoticblaze",
    bio: "Dedicated to helping creators grow, build their brand, and succeed inside Royals Bloodline.",
    image: "/recruiters/exoticblaze.png",
  },
  {
    name: "Chelsea G",
    username: "@chelseag",
    bio: "Focused on guiding new creators and helping them unlock their full potential.",
    image: "/recruiters/chelsea.png",
  },
  {
    name: "Kaitlin",
    username: "@kaitlin",
    bio: "Passionate about building strong creators and supporting their growth journey.",
    image: "/recruiters/kaitlin.png",
  },
  {
    name: "Kennywright_01",
    username: "@kennywright_01",
    bio: "Helping creators join the Bloodline and scale their presence with real support.",
    image: "/recruiters/kenny.png",
  },
  {
    name: "Halfrican Knight",
    username: "@halfricanknight",
    bio: "Committed to helping creators grow faster and become successful live creators.",
    image: "/recruiters/halfrican.png",
  },
];

export const recruiterDefaults: PeopleContent = {
  profiles: existingRecruiters.map((p, i) =>
    makeProfile({
      id: "recruiter-" + slugify(p.name),
      slug: slugify(p.name),
      name: p.name,
      title: "Royals Bloodline Recruiter",
      shortBio: p.bio,
      bio: p.bio,
      image: p.image,
      sortOrder: i,
    })
  ),
};
