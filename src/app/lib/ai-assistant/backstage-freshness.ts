import "server-only";

import { createAdminClient } from "@/app/supabase/admin";
import { sendAssistantNotification } from "./lark";

export async function monitorBackstageFreshness() {
  const db = createAdminClient();

  const { data: settings, error: settingsError } = await db
    .from("ai_assistant_settings")
    .select("*")
    .eq("id", 1)
    .single();

  if (settingsError) throw settingsError;

  if (
    settings.backstage_freshness_enabled !== true ||
    settings.backstage_auto_publish !== true ||
    settings.backstage_import_enabled !== true ||
    settings.daily_automation_enabled !== true ||
    settings.backstage_access_authorized !== true
  ) {
    return { status: "disabled" };
  }

  const now = new Date();

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now);

  const part = (name: string) =>
    parts.find(p => p.type === name)?.value ?? "";

  const hour = Number(part("hour"));

  if (hour < 10) {
    return { status: "before_check_window" };
  }

  const today = new Date(
    `${part("year")}-${part("month")}-${part("day")}T00:00:00Z`
  );

  const yesterday = new Date(
    today.getTime() - 86400000
  ).toISOString().slice(0, 10);

  const monthStart = yesterday.slice(0, 7) + "-01";
  const expected = `${monthStart} ~ ${yesterday}`;

  const { data: latest, error: importError } = await db
    .from("backstage_imports")
    .select("id,data_period,creator_count,imported_at,import_source")
    .or("is_monthly_snapshot.is.null,is_monthly_snapshot.eq.false")
    .order("imported_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (importError) throw importError;

  const actual = latest?.data_period ?? "No analytics imported";

  const current =
    actual === expected &&
    Number(latest?.creator_count ?? 0) > 0;

  const status = current ? "current" : "outdated";

  const previousStatus = settings.backstage_freshness_status;

  const notificationKey = current
    ? `recovered:${expected}`
    : `outdated:${expected}`;

  const shouldNotify = current
    ? previousStatus === "outdated"
    : settings.backstage_freshness_notification_key !== notificationKey;

  const { error: updateError } = await db
    .from("ai_assistant_settings")
    .update({
      backstage_freshness_status: status,
      backstage_freshness_checked_at: now.toISOString(),
      backstage_freshness_expected_period: expected,
      backstage_freshness_actual_period: actual
    })
    .eq("id", 1);

  if (updateError) throw updateError;

  if (!shouldNotify) {
    return { status, expected, actual };
  }

  if (
    settings.backstage_freshness_notification_key === notificationKey
  ) {
    return { status, expected, actual };
  }

  let claim = db
    .from("ai_assistant_settings")
    .update({
      backstage_freshness_notification_key: notificationKey,
      backstage_freshness_notification_status: "sending",
      backstage_freshness_notification_at: now.toISOString()
    })
    .eq("id", 1)
    .eq("backstage_freshness_enabled", true)
    .eq("backstage_auto_publish", true)
    .eq("daily_automation_enabled", true);

  claim = settings.backstage_freshness_notification_key == null
    ? claim.is("backstage_freshness_notification_key", null)
    : claim.eq(
        "backstage_freshness_notification_key",
        settings.backstage_freshness_notification_key
      );

  const { data: claimed, error: claimError } = await claim
    .select("id")
    .maybeSingle();

  if (claimError) throw claimError;

  if (!claimed) {
    return { status: "notification_already_claimed" };
  }

  const lines = [
    "ROYALS AI ASSISTANT",
    "",
    current
      ? "RECOVERED — Analytics Up to Date"
      : "WARNING — Analytics Outdated",
    "",
    `Expected reporting period: ${expected}`,
    `Actual reporting period: ${actual}`,
    `Creators: ${Number(latest?.creator_count ?? 0).toLocaleString("en-US")}`,
    `Import source: ${latest?.import_source ?? "Unknown"}`,
    "",
    current
      ? "Analytics freshness has been restored."
      : "Review the Backstage execution history or request a manual sync.",
    "",
    "https://www.royalsbloodline.com/portal/ai-assistant"
  ];

  let deliveryStatus = "sent";

  try {
    await sendAssistantNotification(lines.join("\n"));
  } catch {
    deliveryStatus = "uncertain";
  }

  const { error: deliveryError } = await db
    .from("ai_assistant_settings")
    .update({
      backstage_freshness_notification_status: deliveryStatus
    })
    .eq("id", 1)
    .eq("backstage_freshness_notification_key", notificationKey);

  if (deliveryError) throw deliveryError;

  return {
    status,
    expected,
    actual,
    notification: deliveryStatus
  };
}

export async function refreshBackstageLastSuccess() {
  const db = createAdminClient();

  const { data, error } = await db
    .from("backstage_imports")
    .select("verified_at")
    .eq("import_source", "ai_assistant")
    .not("verified_at", "is", null)
    .or("is_monthly_snapshot.is.null,is_monthly_snapshot.eq.false")
    .order("verified_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;

  if (!data?.verified_at) return;

  const { error: updateError } = await db
    .from("ai_assistant_settings")
    .update({
      backstage_last_success_at: data.verified_at
    })
    .eq("id", 1)
    .or(
      `backstage_last_success_at.is.null,backstage_last_success_at.lt.${data.verified_at}`
    );

  if (updateError) throw updateError;
}
