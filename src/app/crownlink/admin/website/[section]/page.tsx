import { notFound, redirect } from "next/navigation";

import {
  getWebsiteAdminContext,
} from "@/app/lib/website/admin";

import {
  isPeopleSection,
} from "@/app/lib/website/people";

import PeopleEditor from "./PeopleEditor";

import "../website.css";
import "./people-editor.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "People Content Studio",
  robots: { index: false, follow: false },
};

export default async function Page({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const auth = await getWebsiteAdminContext();

  if (auth.status === 401) {
    redirect("/bloodline-arena/login");
  }

  if (auth.status === 403) {
    redirect("/bloodline-arena");
  }

  if (auth.status !== 200) {
    return <main>Unable to verify administrator access.</main>;
  }

  const { section } = await params;

  if (!isPeopleSection(section)) notFound();

  return <PeopleEditor section={section} />;
}
