import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { getLarkToken } from "@/app/lib/lark/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { data: role, error } = await supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (
      error ||
      role?.role !== "admin" ||
      role?.status !== "active"
    ) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    if (
      !process.env.LARK_APP_ID ||
      !process.env.LARK_APP_SECRET
    ) {
      return NextResponse.json(
        { error: "Lark credentials are missing." },
        { status: 503 }
      );
    }

    await getLarkToken();

    return NextResponse.json({
      success: true,
      message: "Lark authentication successful.",
      testedAt: new Date().toISOString(),
    });

  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Lark authentication failed. Check credentials and application status.",
      },
      { status: 502 }
    );
  }
}
