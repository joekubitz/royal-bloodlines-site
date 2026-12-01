import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import {
  generateAgentPerformanceReport,
} from "@/app/lib/lark/reports";

import {
  queueAgentPerformanceReport,
} from "@/app/lib/lark/report-delivery";

export const dynamic = "force-dynamic";

async function isAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return false;

  const { data: role, error } = await supabase
    .from("user_roles")
    .select("role, status")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    !error &&
    role?.role === "admin" &&
    role?.status === "active"
  );
}

export async function GET() {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const db = createAdminClient();

    const { data: access, error: accessError } =
      await db
        .from("analytics_agent_access")
        .select("user_id, backstage_manager")
        .eq("status", "active")
        .order("backstage_manager");

    if (accessError) throw accessError;

    const { data: roles, error: roleError } =
      await db
        .from("user_roles")
        .select("user_id")
        .eq("role", "agent")
        .eq("status", "active");

    if (roleError) throw roleError;

    const activeAgents = new Set(
      (roles ?? []).map(row => row.user_id)
    );

    const { data: links, error: linkError } =
      await db
        .from("lark_user_links")
        .select("user_id, enabled");

    if (linkError) throw linkError;

    const linkMap = new Map(
      (links ?? []).map(link => [
        link.user_id,
        link.enabled,
      ])
    );

    const agents = (access ?? [])
      .filter(agent =>
        activeAgents.has(agent.user_id)
      )
      .map(agent => ({
        user_id: agent.user_id,
        manager: agent.backstage_manager,
        lark_linked: linkMap.has(agent.user_id),
        lark_enabled:
          linkMap.get(agent.user_id) === true,
      }));

    return NextResponse.json({
      success: true,
      agents,
    });

  } catch (error) {
    console.error("LARK REPORT LIST ERROR:", error);

    return NextResponse.json(
      { error: "Could not load eligible agents." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await isAdmin())) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    if (
      body.action !== "preview" &&
      body.action !== "send"
    ) {
      return NextResponse.json(
        { error: "Invalid report action." },
        { status: 400 }
      );
    }

    const userId = String(body.user_id || "");

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        .test(userId)
    ) {
      return NextResponse.json(
        { error: "Select a valid agent." },
        { status: 400 }
      );
    }

    if (body.action === "send") {
      if (body.confirmed !== true) {
        return NextResponse.json(
          { error: "Report delivery confirmation required." },
          { status: 400 }
        );
      }

      const result = await queueAgentPerformanceReport({
        userId,
        trigger: "manual",
        requestId: String(body.request_id || ""),
      });

      return NextResponse.json({
        success: true,
        ...result,
      });
    }

    const report =
      await generateAgentPerformanceReport(userId);

    return NextResponse.json({
      success: true,
      report,
      preview_only: true,
    });

  } catch (error) {
    console.error("LARK REPORT PREVIEW ERROR:", error);

    return NextResponse.json(
      {
        error:
          "Could not generate report. Verify the agent's analytics access and latest Backstage import.",
      },
      { status: 500 }
    );
  }
}
