import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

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

  if (!authorization?.startsWith("Bearer ")) {
    return denied();
  }

  const token = authorization.slice(7).trim();

  if (!token) return denied();

  const allowed = new Set(
    (process.env.ROYALS_CONNECT_TEST_USER_IDS ?? "")
      .split(",")
      .map((id) => id.trim().toLowerCase())
      .filter(Boolean)
  );

  try {
    const db = createAdminClient();

    const { data, error } = await db.auth.getUser(token);

    if (
      error ||
      !data.user ||
      !allowed.has(data.user.id.toLowerCase())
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
