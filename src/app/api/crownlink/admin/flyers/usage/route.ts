import { NextResponse } from "next/server";
import { getFlyerAccess } from "@/app/lib/flyers/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await getFlyerAccess(request);

  if (!access || access.role.role !== "admin") {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403 }
    );
  }

  const [config, usage] = await Promise.all([
    access.db
      .from("crownlink_flyer_ai_settings")
      .select("*")
      .eq("id", 1)
      .single(),
    access.db
      .from("crownlink_flyer_ai_usage")
      .select("event_title,model,status,estimated_cost_cents,created_at")
      .gte("created_at", new Date(Date.now() - 32 * 86400000).toISOString())
      .order("created_at", { ascending: false })
      .limit(10000)
  ]);

  if (config.error || usage.error) {
    return NextResponse.json(
      { error: "Unable to load AI usage." },
      { status: 500 }
    );
  }

  const dayKey = (value: string | Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date(value));

  const today = dayKey(new Date());
  const month = today.slice(0, 7);

  const rows = usage.data ?? [];
  const monthly = rows.filter(
    row => dayKey(row.created_at).slice(0, 7) === month
  );

  return NextResponse.json({
    enabled: config.data.enabled,
    dailyLimit: config.data.daily_limit,
    monthlyLimit: config.data.monthly_limit,
    dailyUsed: rows.filter(
      row => dayKey(row.created_at) === today
    ).length,
    monthlyUsed: monthly.length,
    estimatedCost: monthly.reduce(
      (sum, row) => sum + row.estimated_cost_cents, 0
    ) / 100,
    history: rows.slice(0, 20)
  }, {
    headers: { "Cache-Control": "private, no-store" }
  });
}
