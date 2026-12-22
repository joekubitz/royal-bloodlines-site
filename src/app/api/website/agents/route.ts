import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  getPublishedPeople,
  publicProfileImage,
} from "@/app/lib/website/public-people";

export const dynamic = "force-dynamic";

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function GET() {
  try {
    const profiles = await getPublishedPeople("agents");

    if (profiles !== null) {
      return reply({
        agents: profiles.map(profile => ({
          id: profile.id,
          slug: profile.slug,
          name: profile.name,
          title: profile.title,
          bio_short: profile.shortBio,
          image: publicProfileImage(profile),
          sort_order: profile.sortOrder,
        })),
      });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;

    if (!url || !key) {
      return reply({ error: "Directory unavailable." }, 503);
    }

    const db = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data, error } = await db
      .from("agents")
      .select("id,slug,name,bio_short,image,sort_order")
      .order("sort_order")
      .order("id");

    if (error) {
      return reply({ error: "Directory unavailable." }, 503);
    }

    return reply({ agents: data ?? [] });
  } catch {
    return reply({ error: "Directory unavailable." }, 503);
  }
}
