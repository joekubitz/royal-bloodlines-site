import {
  buildCreatorIntelligence,
  intelligenceToday,
} from "@/lib/royals-intelligence/analytics";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function normalize(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: NextRequest) {
  try {
    const admin = createAdminClient();

    const authorization = request.headers.get("authorization");
    const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      return respond({ success: false, error: "Unauthorized." }, 401);
    }

    const { data: { user }, error: authError } =
      await admin.auth.getUser(token);

    if (authError || !user) {
      return respond({ success: false, error: "Unauthorized." }, 401);
    }

    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (role?.role !== "agent" || role.status !== "active") {
      return respond({
        success: false,
        error: "Active agent access required.",
      }, 403);
    }

    const { data: access, error: accessError } = await admin
      .from("analytics_agent_access")
      .select("backstage_manager, status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (accessError) throw accessError;

    const ownManager = normalize(access?.backstage_manager);

    if (access?.status !== "active" || !ownManager) {
      return respond({
        success: true,
        state: "not_connected",
        manager: null,
        managers: [],
        manager_names: {},
        creators: [],
        reporting_period: null,
        imported_at: null,
      });
    }

    const visibleManagers = new Set<string>([ownManager]);

    const [websiteReports, backstageReports] = await Promise.all([
      admin
        .from("analytics_agent_hierarchy")
        .select("child_agent_id")
        .eq("parent_agent_id", user.id)
        .limit(1000),

      admin
        .from("analytics_backstage_hierarchy")
        .select("underagent_manager")
        .eq("supervisor_manager", ownManager)
        .limit(1000),
    ]);

    if (websiteReports.error) throw websiteReports.error;
    if (backstageReports.error) throw backstageReports.error;

    if (
      websiteReports.data.length >= 1000 ||
      backstageReports.data.length >= 1000
    ) {
      throw new Error("Hierarchy exceeds supported size.");
    }

    const childIds = (websiteReports.data ?? [])
      .map(row => row.child_agent_id);

    if (childIds.length) {
      const { data: childRoles, error: childRoleError } = await admin
        .from("user_roles")
        .select("user_id")
        .in("user_id", childIds)
        .eq("role", "agent")
        .eq("status", "active");

      if (childRoleError) throw childRoleError;

      const activeIds = (childRoles ?? []).map(row => row.user_id);

      if (activeIds.length) {
        const { data: childAccess, error: childError } = await admin
          .from("analytics_agent_access")
          .select("backstage_manager")
          .in("user_id", activeIds)
          .eq("status", "active");

        if (childError) throw childError;

        for (const child of childAccess ?? []) {
          const manager = normalize(child.backstage_manager);
          if (manager) visibleManagers.add(manager);
        }
      }
    }

    for (const report of backstageReports.data ?? []) {
      const manager = normalize(report.underagent_manager);
      if (manager) visibleManagers.add(manager);
    }

    const managerNames: Record<string, string> = {};

    const { data: namedAccess, error: namedAccessError } = await admin
      .from("analytics_agent_access")
      .select("user_id, backstage_manager")
      .eq("status", "active")
      .in("backstage_manager", [...visibleManagers]);

    if (namedAccessError) throw namedAccessError;

    await Promise.all((namedAccess ?? []).map(async (entry) => {
      const manager = normalize(entry.backstage_manager);

      if (!visibleManagers.has(manager)) return;

      const { data, error } = await admin.auth.admin.getUserById(
        entry.user_id
      );

      if (error || !data.user) return;

      const metadata = data.user.user_metadata ?? {};

      const name = [
        metadata.display_name,
        metadata.full_name,
        metadata.name
      ].find(value =>
        typeof value === "string" && value.trim().length > 0
      );

      if (typeof name === "string") {
        managerNames[manager] = name.trim();
      }
    }));

    const { data: latest, error: importError } = await admin
      .from("backstage_imports")
      .select("id, data_period, imported_at, creator_count")
      .order("imported_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (importError) throw importError;

    if (!latest) {
      return respond({
        success: true,
        state: "no_data",
        manager: ownManager,
        managers: [...visibleManagers],
        manager_names: managerNames,
        creators: [],
        reporting_period: null,
        imported_at: null,
      });
    }

    const creatorMap = new Map<string, any>();
    const pageSize = 500;
    let rowsRead = 0;

    for (let offset = 0; ; offset += pageSize) {
      const { data: rows, error: statsError } = await admin
        .from("backstage_creator_stats")
        .select(`
          id,
          creator_id,
          username,
          manager,
          group_name,
          diamonds,
          live_days,
          live_duration,
          matches,
          diamonds_from_matches,
          last_month_diamonds,
          last_month_days,
          last_month_hours,
          days_since_joining,
          last_live,
          imported_at
        `)
        .eq("import_id", latest.id)
        .order("id")
        .range(offset, offset + pageSize - 1);

      if (statsError) throw statsError;

      rowsRead += rows.length;

      for (const row of rows) {
        const manager = normalize(row.manager);

        if (!visibleManagers.has(manager)) continue;

        const key = row.creator_id?.trim();

        if (!key || creatorMap.has(key)) {
          throw new Error("Invalid or duplicate creator ID.");
        }

        creatorMap.set(key, { ...row, manager });
      }

      if (rows.length < pageSize) break;
    }

    if (rowsRead !== latest.creator_count) {
      throw new Error("Reporting snapshot is incomplete.");
    }

    const today = intelligenceToday();

    const creators = [...creatorMap.values()].map(row => ({
      ...row,
      intelligence: buildCreatorIntelligence(
        row,
        latest.data_period,
        undefined,
        today
      ),
    })).sort(
      (a, b) => Number(b.diamonds ?? 0) - Number(a.diamonds ?? 0)
    );

    return respond({
      success: true,
      state: "connected",
      manager: ownManager,
      managers: [...visibleManagers].sort(),
      manager_names: managerNames,
      reporting_period: latest.data_period,
      imported_at: latest.imported_at,
      creators,
    });

  } catch {
    return respond({
      success: false,
      error: "Unable to load Agent Command Center.",
    }, 500);
  }
}
