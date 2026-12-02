import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export async function getAcademyAuthenticatedUser(request: Request) {
  const authorization = request.headers.get("authorization");

  if (authorization !== null) {
    const match = authorization.match(/^Bearer ([^\\s]+)$/i);

    if (!match) {
      return {
        data: { user: null },
        error: new Error("Invalid authorization header."),
      };
    }

    return createAdminClient().auth.getUser(match[1]);
  }

  const supabase = await createClient();
  return supabase.auth.getUser();
}
