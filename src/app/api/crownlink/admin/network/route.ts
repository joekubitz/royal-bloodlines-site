import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.toLowerCase().startsWith("bearer ")) {
      return respond({
        success: false,
        error: "Unauthorized",
      }, 401);
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      return respond({
        success: false,
        error: "Unauthorized",
      }, 401);
    }

    const admin = createAdminClient();

    const {
      data: { user },
      error: authError,
    } = await admin.auth.getUser(token);

    if (authError || !user) {
      return respond({
        success: false,
        error: "Unauthorized",
      }, 401);
    }

    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) {
      return respond({
        success: false,
        error: "Unable to verify access.",
      }, 500);
    }

    if (role?.role !== "admin" || role?.status !== "active") {
      return respond({
        success: false,
        error: "Administrator access required.",
      }, 403);
    }

    const agencies = [];
    const roles = [];
    const profiles = [];
    const hierarchy = [];

    const pageSize = 500;

    for (let from = 0; ; from += pageSize) {
      const { data, error } = await admin
        .from("crownlink_agencies")
        .select("id, name, status")
        .order("id")
        .range(from, from + pageSize - 1);

      if (error) throw error;

      agencies.push(...(data ?? []));

      if ((data?.length ?? 0) < pageSize) break;
    }

    for (let from = 0; ; from += pageSize) {
      const { data, error } = await admin
        .from("user_roles")
        .select("user_id, role, status, agency_id")
        .in("role", ["agent", "creator"])
        .order("user_id")
        .range(from, from + pageSize - 1);

      if (error) throw error;

      roles.push(...(data ?? []));

      if ((data?.length ?? 0) < pageSize) break;
    }

    for (let from = 0; ; from += pageSize) {
      const { data, error } = await admin
        .from("crownlink_profiles")
        .select(`
          user_id,
          display_name,
          tiktok_username,
          agency_name,
          diamond_level,
          profile_status,
          agent_user_id
        `)
        .order("user_id")
        .range(from, from + pageSize - 1);

      if (error) throw error;

      profiles.push(...(data ?? []));

      if ((data?.length ?? 0) < pageSize) break;
    }

    for (let from = 0; ; from += pageSize) {
      const { data, error } = await admin
        .from("analytics_agent_hierarchy")
        .select("parent_agent_id, child_agent_id")
        .order("child_agent_id")
        .range(from, from + pageSize - 1);

      if (error) throw error;

      hierarchy.push(...(data ?? []));

      if ((data?.length ?? 0) < pageSize) break;
    }

    const profileMap = new Map(
      profiles.map(profile => [profile.user_id, profile])
    );

    const agencyMap = new Map(
      agencies.map(agency => [agency.id, agency.name])
    );

    const members = roles.map(account => {
      const profile = profileMap.get(account.user_id);

      return {
        user_id: account.user_id,
        role: account.role,
        status: account.status,
        agency_id: account.agency_id ?? null,
        agency_name:
          agencyMap.get(account.agency_id) ??
          profile?.agency_name ??
          "Unassigned",
        display_name: profile?.display_name ?? null,
        tiktok_username: profile?.tiktok_username ?? null,
        diamond_level: profile?.diamond_level ?? null,
        profile_status: profile?.profile_status ?? null,
        agent_user_id: profile?.agent_user_id ?? null,
        has_profile: Boolean(profile),
      };
    });

    const agents = members.filter(
      member => member.role === "agent"
    );

    const creators = members.filter(
      member => member.role === "creator"
    );

    return respond({
      success: true,

      totals: {
        agencies: agencies.length,
        active_agencies: agencies.filter(
          agency => agency.status === "active"
        ).length,
        agents: agents.length,
        active_agents: agents.filter(
          agent => agent.status === "active"
        ).length,
        creators: creators.length,
        active_creators: creators.filter(
          creator => creator.status === "active"
        ).length,
        missing_profiles: creators.filter(
          creator => !creator.has_profile
        ).length,
        missing_usernames: creators.filter(
          creator => creator.has_profile &&
            !creator.tiktok_username?.trim()
        ).length,
        suspended_creators: creators.filter(
          creator => creator.status === "suspended"
        ).length,
      },

      agencies,
      agents,
      creators,
      hierarchy,
    });

  } catch (error) {
    console.error("Admin network API error:", error);

    return respond({
      success: false,
      error: "Unable to load network directory.",
    }, 500);
  }
}
