import { NextRequest, NextResponse } from "next/server";

import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function getAuthenticatedUser(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  /*
    IOS / MOBILE APP AUTH
  */
  if (authorization?.toLowerCase().startsWith("bearer ")) {
    const accessToken = authorization.slice(7).trim();

    if (!accessToken) {
      return null;
    }

    const adminSupabase = createAdminClient();

    const {
      data: { user },
      error,
    } = await adminSupabase.auth.getUser(accessToken);

    if (error || !user) {
      return null;
    }

    return user;
  }

  /*
    WEBSITE SESSION AUTH
  */
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
}


async function getLatestAnalyticsImport(
  db: ReturnType<typeof createAdminClient>
) {
  const { data, error } = await db
    .from("backstage_imports")
    .select("id, data_period")
    .order("imported_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized",
        },
        {
          status: 401,
        }
      );
    }

    const adminSupabase = createAdminClient();

    /*
      VERIFY ACTIVE AGENT ROLE
    */
    const {
      data: userRole,
      error: roleError,
    } = await adminSupabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) {
      console.error(
        "Agent analytics role error:",
        roleError
      );

      return NextResponse.json(
        {
          success: false,
          error: "Unable to verify account access.",
        },
        {
          status: 500,
        }
      );
    }

    if (
      !userRole ||
      userRole.status !== "active" ||
      userRole.role !== "agent"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Agent access required.",
        },
        {
          status: 403,
        }
      );
    }

    /*
      FIND AGENT'S BACKSTAGE MANAGER
    */
    const {
      data: agentAccess,
      error: accessError,
    } = await adminSupabase
      .from("analytics_agent_access")
      .select(`
        backstage_manager,
        status
      `)
      .eq("user_id", user.id)
      .maybeSingle();

    if (accessError) {
      console.error(
        "Agent analytics access error:",
        accessError
      );

      return NextResponse.json(
        {
          success: false,
          error: "Unable to load agent analytics access.",
        },
        {
          status: 500,
        }
      );
    }

    if (
      !agentAccess ||
      agentAccess.status !== "active" ||
      !agentAccess.backstage_manager
    ) {
      return NextResponse.json({
        success: true,
        state: "not_connected",
        manager: null,
        creators: [],
        totals: {
          creators: 0,
          diamonds: 0,
          requirements_met: 0,
          matches: 0,
          match_diamonds: 0,
          last_month_diamonds: 0,
        },
      });
    }


    const manager = agentAccess.backstage_manager;

    const latestImport =
      await getLatestAnalyticsImport(adminSupabase);

    const ownManager = manager.trim().toLowerCase();
    const visibleManagers = new Set([ownManager]);

    const { data: reports, error: reportsError } =
      await adminSupabase
        .from("analytics_agent_hierarchy")
        .select("child_agent_id")
        .eq("parent_agent_id", user.id);

    if (reportsError) throw reportsError;

    const childIds = (reports ?? [])
      .map(row => row.child_agent_id);

    if (childIds.length) {
      const { data: childAccess, error: childError } =
        await adminSupabase
          .from("analytics_agent_access")
          .select("backstage_manager")
          .in("user_id", childIds)
          .eq("status", "active");

      if (childError) throw childError;

      for (const row of childAccess ?? []) {
        const name = row.backstage_manager
          ?.trim().toLowerCase();

        if (name) visibleManagers.add(name);
      }
    }

    const { data: backstageReports, error: hierarchyError } =
      await adminSupabase
        .from("analytics_backstage_hierarchy")
        .select("underagent_manager")
        .eq("supervisor_manager", ownManager);

    if (hierarchyError) throw hierarchyError;

    for (const row of backstageReports ?? []) {
      const name = row.underagent_manager
        ?.trim().toLowerCase();

      if (name) visibleManagers.add(name);
    }

    const loadPage = (from: number) =>
      adminSupabase
        .from("backstage_creator_stats")
        .select(`
          creator_id,
          username,
          manager,
          diamonds,
          live_days,
          live_duration,
          matches,
          diamonds_from_matches,
          last_month_diamonds,
          last_month_days,
          last_month_hours,
          days_since_joining,
          imported_at
        `)
        .eq("import_id", latestImport!.id)
        .order("id", { ascending: true })
        .range(from, from + 999);

    type StatsRow = NonNullable<
      Awaited<ReturnType<typeof loadPage>>["data"]
    >[number];

    const creators: StatsRow[] = [];

    if (latestImport) {
      for (let from = 0; ; from += 1000) {
        const { data, error } = await loadPage(from);

        if (error) throw error;

        const rows = data ?? [];

        creators.push(
          ...rows.filter(row =>
            visibleManagers.has(
              row.manager?.trim().toLowerCase() ?? ""
            )
          )
        );

        if (rows.length < 1000) break;
      }
    }

    creators.sort(
      (a, b) =>
        Number(b.diamonds ?? 0) -
        Number(a.diamonds ?? 0)
    );

    const totals = creators.reduce(
      (result, creator) => {
        result.creators += 1;

        /*
          CREATOR REQUIREMENT:
          Must have BOTH 12+ LIVE days
          AND 25+ LIVE hours.
        */
        if (
          Number(creator.live_days ?? 0) >= 12 &&
          Number(creator.live_duration ?? 0) >= 25
        ) {
          result.requirements_met += 1;
        }

        result.diamonds += Number(
          creator.diamonds ?? 0
        );

        result.matches += Number(
          creator.matches ?? 0
        );

        result.match_diamonds += Number(
          creator.diamonds_from_matches ?? 0
        );

        result.last_month_diamonds += Number(
          creator.last_month_diamonds ?? 0
        );

        return result;
      },
      {
        creators: 0,
        diamonds: 0,
        requirements_met: 0,
        matches: 0,
        match_diamonds: 0,
        last_month_diamonds: 0,
      }
    );

    /*
      RESPONSE
    */
    return NextResponse.json({
      success: true,
      state: "connected",
      manager,
      totals,
      creators,
    });
  } catch (error) {
    console.error(
      "Agent analytics API error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          "Something went wrong while loading agent analytics.",
      },
      {
        status: 500,
      }
    );
  }
}