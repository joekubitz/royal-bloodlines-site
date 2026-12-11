import { createClient } from "@/app/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export async function createRequestClient(request: Request) {
  const authorization = request.headers.get("authorization");

  if (authorization !== null) {
    const token = authorization.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      throw new Error("Invalid authorization header.");
    }

    return createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );
  }

  return createClient();
}
