import "server-only";

import { createClient } from "@supabase/supabase-js";
import { applicationPublishingEnabled } from "./publication-lock";

export function createWebsitePublishingClient() {
  if (!applicationPublishingEnabled()) {
    throw new Error("Application publishing is locked.");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    throw new Error("Publishing configuration unavailable.");
  }

  return createClient(url, key, {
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
          signal: AbortSignal.timeout(15000),
        }),
    },
  });
}
