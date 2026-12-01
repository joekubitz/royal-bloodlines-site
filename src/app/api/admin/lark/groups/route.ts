import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import { listLarkGroups } from "@/app/lib/lark/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const purposes = [
  "general",
  "announcements",
  "battle_schedules",
  "leadership",
  "agency",
];

async function isAuthorized() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return false;

  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .eq("status", "active")
    .limit(1);

  return !error && Boolean(data?.length);
}

export async function GET(request: NextRequest) {
  try {
    if (!(await isAuthorized())) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const db = createAdminClient();

    const { data: linkedGroups, error } = await db
      .from("lark_chat_links")
      .select("*")
      .order("chat_name");

    if (error) throw error;

    const { data: agencies, error: agencyError } = await db
      .from("crownlink_agencies")
      .select("id, name")
      .eq("status", "active")
      .order("name");

    if (agencyError) throw agencyError;

    const discover =
      request.nextUrl.searchParams.get("discover") === "true";

    let discoveredGroups: Awaited<ReturnType<typeof listLarkGroups>> = [];
    let discoveryError: string | null = null;

    if (discover) {
      try {
        discoveredGroups = await listLarkGroups();
      } catch {
        discoveryError =
          "Unable to discover Lark groups. Check application approval, permissions and bot membership.";
      }
    }

    return NextResponse.json({
      success: true,
      linkedGroups: linkedGroups ?? [],
      discoveredGroups,
      agencies: agencies ?? [],
      discoveryError,
    }, {
      headers: { "Cache-Control": "no-store" },
    });

  } catch {
    return NextResponse.json(
      { error: "Could not load Lark groups." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await isAuthorized())) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const body = await request.json();

    const chatId = String(body.chatId ?? "").trim();
    const purpose = String(body.purpose ?? "general");
    const agencyId = purpose === "agency"
      ? String(body.agencyId ?? "").trim()
      : null;

    if (
      !/^oc_[a-zA-Z0-9_-]+$/.test(chatId) ||
      !purposes.includes(purpose) ||
      (purpose === "agency" && !agencyId)
    ) {
      return NextResponse.json(
        { error: "Invalid group configuration." },
        { status: 400 }
      );
    }

    const db = createAdminClient();

    if (agencyId) {
      const { data: agency, error } = await db
        .from("crownlink_agencies")
        .select("id")
        .eq("id", agencyId)
        .eq("status", "active")
        .maybeSingle();

      if (error || !agency) {
        return NextResponse.json(
          { error: "Invalid or inactive agency." },
          { status: 400 }
        );
      }
    }

    const groups = await listLarkGroups();

    const group = groups.find(
      item => item.chatId === chatId
    );

    if (!group) {
      return NextResponse.json(
        { error: "The bot does not have access to this group." },
        { status: 400 }
      );
    }

    const { error } = await db
      .from("lark_chat_links")
      .insert({
        chat_id: group.chatId,
        chat_name: group.name,
        purpose,
        agency_id: agencyId,
        enabled: false,
      });

    if (error?.code === "23505") {
      return NextResponse.json(
        { error: "This group is already connected." },
        { status: 409 }
      );
    }

    if (error) throw error;

    return NextResponse.json({
      success: true,
      message: "Group connected. Awaiting verification.",
    });

  } catch {
    return NextResponse.json(
      { error: "Could not connect Lark group." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    if (!(await isAuthorized())) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const chatId = String(body.chatId ?? "").trim();
    const enabled = body.enabled;

    if (
      !/^oc_[a-zA-Z0-9_-]+$/.test(chatId) ||
      typeof enabled !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Invalid group update." },
        { status: 400 }
      );
    }

    if (enabled) {
      if (body.verified !== true) {
        return NextResponse.json(
          { error: "Group verification required." },
          { status: 400 }
        );
      }

      const groups = await listLarkGroups();

      if (!groups.some(group => group.chatId === chatId)) {
        return NextResponse.json(
          { error: "The bot no longer has access to this group." },
          { status: 400 }
        );
      }
    }

    const db = createAdminClient();

    const { data, error } = await db
      .from("lark_chat_links")
      .update({
        enabled,
        updated_at: new Date().toISOString(),
      })
      .eq("chat_id", chatId)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return NextResponse.json(
        { error: "Group not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: enabled
        ? "Lark group activated."
        : "Lark group disabled.",
    });

  } catch {
    return NextResponse.json(
      { error: "Could not update Lark group." },
      { status: 500 }
    );
  }
}
