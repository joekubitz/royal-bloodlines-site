import "server-only";

import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import {
  homepageDefaults,
  validateHomepage,
  type HomepageContent,
} from "./homepage";
import type { WebsiteSectionKey } from "./sections";

export const getPublishedWebsiteContent = cache(
  async (section: WebsiteSectionKey): Promise<unknown | null> => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;

    if (!url || !key) {
      throw new Error("Website content configuration unavailable.");
    }

    try {
      const db = createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: (input, init) =>
            fetch(input, {
              ...init,
              cache: "no-store",
              signal: AbortSignal.timeout(5000),
            }),
        },
      });

      const { data, error } = await db
        .from("website_published")
        .select("content")
        .eq("section_key", section)
        .maybeSingle();

      if (error) {
        throw new Error("Published website content unavailable.");
      }

      if (!data) return null;

      return data.content;
    } catch {
      throw new Error("Published website content unavailable.");
    }
  }
);

export async function getPublicHomepage(): Promise<HomepageContent> {
  const published = await getPublishedWebsiteContent("homepage");

  if (published === null) return { ...homepageDefaults };

  try {
    return validateHomepage(published);
  } catch {
    throw new Error("Invalid published homepage content.");
  }
}
