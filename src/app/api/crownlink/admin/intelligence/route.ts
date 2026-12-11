import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";
import {
  buildCreatorIntelligence,
  intelligenceToday,
} from "@/lib/royals-intelligence/analytics";

export const dynamic = "force-dynamic";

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
    const token = request.headers
      .get("authorization")
      ?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      return respond({
        success: false,
        error: "Unauthorized.",
      }, 401);
    }

    const db = createAdminClient();

    const { data: { user }, error: authError } =
      await db.auth.getUser(token);

    if (authError || !user) {
      return respond({
        success: false,
        error: "Unauthorized.",
      }, 401);
    }

    const { data: role, error: roleError } = await db
      .from("user_roles")
      .select("role,status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (role?.role !== "admin" || role.status !== "active") {
      return respond({
        success: false,
        error: "Administrator access required.",
      }, 403);
    }

    const { data: latest, error: importError } = await db
      .from("backstage_imports")
      .select("id,data_period,creator_count,imported_at")
      .order("imported_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (importError) throw importError;

    if (!latest) {
      return respond({
        success: true,
        reporting_period: null,
        imported_at: null,
        creators: [],
      });
    }

    const rows = [];
    const pageSize = 500;

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db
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
        .eq("import_id", latest.id)
        .order("id")
        .range(offset, offset + pageSize - 1);

      if (error) throw error;

      rows.push(...(data ?? []));

      if ((data?.length ?? 0) < pageSize) break;
    }

    const ids = new Set<string>();

    for (const row of rows) {
      const id = String(row.creator_id ?? "").trim();

      if (!id || ids.has(id)) {
        return respond({
          success: false,
          error: "Analytics snapshot contains invalid or duplicate creator IDs.",
        }, 409);
      }

      ids.add(id);
    }

    if (rows.length !== Number(latest.creator_count)) {
      return respond({
        success: false,
        error: "Analytics snapshot is incomplete.",
      }, 409);
    }

    const today = intelligenceToday();

    const creators = rows.map(row => ({
      ...row,
      intelligence: buildCreatorIntelligence(
        row,
        latest.data_period,
        undefined,
        today
      ),
    }));

    return respond({
      success: true,
      reporting_period: latest.data_period,
      imported_at: latest.imported_at,
      creators,
    });

  } catch {
    return respond({
      success: false,
      error: "Unable to load Network Intelligence.",
    }, 500);
  }
}
