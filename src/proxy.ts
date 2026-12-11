import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";
import { createClient } from "@/app/supabase/server";

export async function proxy(request: NextRequest) {
  if (process.env.ROYALS_PRIVATE_BETA !== "true") {
    return NextResponse.next();
  }

  const denied = () =>
    NextResponse.json(
      { success: false, error: "Private beta access required." },
      {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      }
    );

  if (process.env.VERCEL_ENV !== "preview") {
    return denied();
  }

  const authorization = request.headers.get("authorization");

  try {
    const db = createAdminClient();

    let result;

    if (authorization) {
      if (!authorization.toLowerCase().startsWith("bearer ")) {
        return denied();
      }

      const token = authorization.slice(7).trim();

      if (!token) return denied();

      result = await db.auth.getUser(token);
    } else {
      const supabase = await createClient();
      result = await supabase.auth.getUser();
    }

    const { data, error } = result;

    if (
      error ||
      !data.user
    ) {
      return denied();
    }

    const { data: authorized, error: accessError } =
      await db.rpc("royals_connect_is_tester", {
        p_user_id: data.user.id,
      });

    if (accessError || authorized !== true) {
      return denied();
    }

    return NextResponse.next();
  } catch {
    return denied();
  }
}

export const config = {
  matcher: ["/api/:path*"],
};
