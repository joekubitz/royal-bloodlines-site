import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import {
  classifyMonitoringCreator,
  type MonitoringCreator,
} from "./creator-monitoring";

export async function loadMonitoringPeriod(
  config: Record<string, unknown>
) {
  const db = createAdminClient();

  const { data: imported, error } = await db
    .from("backstage_imports")
    .select("id, data_period, imported_at, creator_count")
    .eq("is_monthly_snapshot", false)
    .order("imported_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (!imported) return null;

  const match = String(imported.data_period ?? "")
    .match(/^(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})$/);

  if (!match) return null;

  const [, start, end] = match;

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .filter(part => part.type !== "literal")
      .map(part => [part.type, part.value])
  );

  const today =
    `${parts.year}-${parts.month}-${parts.day}`;

  const currentMonth = today.slice(0, 7);

  if (
    start !== `${currentMonth}-01` ||
    end.slice(0, 7) !== currentMonth ||
    end > today
  ) {
    return null;
  }

  const reportingDate = new Date(end + "T00:00:00Z");

  if (
    !Number.isFinite(reportingDate.getTime()) ||
    reportingDate.toISOString().slice(0, 10) !== end
  ) {
    return null;
  }

  const ageDays = (
    new Date(today + "T00:00:00Z").getTime() -
    reportingDate.getTime()
  ) / 86400000;

  if (
    ageDays < 0 ||
    ageDays > Number(config.max_data_age_days ?? 3)
  ) {
    return null;
  }

  const year = Number(end.slice(0, 4));
  const month = Number(end.slice(5, 7));

  const daysInMonth = new Date(
    Date.UTC(year, month, 0)
  ).getUTCDate();

  return {
    importId: imported.id,
    importedAt: imported.imported_at,
    reportingMonth: `${currentMonth}-01`,
    reportingStart: start,
    reportingEnd: end,
    elapsedDays: reportingDate.getUTCDate(),
    daysInMonth,
    ageDays,
    runDate: today,
  };
}

export async function loadMonitoringAgents() {
  const db = createAdminClient();

  const [roles, access, links] = await Promise.all([
    db.from("user_roles")
      .select("user_id")
      .eq("role", "agent")
      .eq("status", "active"),

    db.from("analytics_agent_access")
      .select("user_id, backstage_manager")
      .eq("status", "active"),

    db.from("lark_user_links")
      .select("user_id, lark_open_id")
      .eq("enabled", true),
  ]);

  for (const result of [roles, access, links]) {
    if (result.error) throw result.error;
  }

  const activeAgents = new Set(
    (roles.data ?? []).map(row => row.user_id)
  );

  const linkedAgents = new Map(
    (links.data ?? []).map(row => [
      row.user_id,
      row.lark_open_id,
    ])
  );

  return (access.data ?? [])
    .filter(row =>
      activeAgents.has(row.user_id) &&
      linkedAgents.get(row.user_id) &&
      row.backstage_manager?.trim()
    )
    .map(row => ({
      userId: row.user_id,
      manager: row.backstage_manager.trim(),
      openId: linkedAgents.get(row.user_id)!,
    }));
}

export async function loadAgentMonitoringData(
  agent: {
    userId: string;
    manager: string;
  },
  config: Record<string, unknown>
) {
  const db = createAdminClient();

  const period = await loadMonitoringPeriod(config);

  if (!period) return null;

  const creators: MonitoringCreator[] = [];
  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db
      .from("backstage_creator_stats")
      .select(`
        username,
        manager,
        live_days,
        live_duration,
        diamonds,
        days_since_joining,
        last_live,
        last_month_diamonds
      `)
      .eq("import_id", period.importId)
      .eq("manager", agent.manager)
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;

    creators.push(...(data ?? []));

    if (!data || data.length < pageSize) break;
  }

  const unique = new Map<string, MonitoringCreator>();

  for (const creator of creators) {
    const username = creator.username
      ?.trim()
      .replace(/^@+/, "")
      .toLowerCase();

    if (!username) continue;

    if (unique.has(username)) {
      throw new Error(
        "Duplicate creator in monitoring import."
      );
    }

    unique.set(username, {
      ...creator,
      username,
    });
  }

  const team = Array.from(unique.values());

  const alerts = team.flatMap(creator =>
    classifyMonitoringCreator(
      creator,
      config,
      period
    )
  );

  return {
    agentUserId: agent.userId,
    manager: agent.manager,
    period,
    creators: team,
    creatorCount: team.length,
    alerts,
  };
}
