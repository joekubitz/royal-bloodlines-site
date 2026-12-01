import { createAdminClient } from "@/app/supabase/admin";

type Audience =
  | "self"
  | "everyone"
  | "creators"
  | "agents"
  | "agency";

type DeliveryMode = "dm" | "group";

type Recipient = {
  recipient_type: "open_id" | "chat_id";
  recipient_id: string;
};

export async function getLarkAnnouncementRecipients({
  audience,
  agencyId,
  userIds,
  deliveryMode,
}: {
  audience: Audience;
  agencyId: string | null;
  userIds: string[];
  deliveryMode: DeliveryMode;
}): Promise<Recipient[]> {
  const db = createAdminClient();

  const { data: setting, error: settingsError } = await db
    .from("lark_integration_settings")
    .select("enabled")
    .eq("feature_key", "automated_announcements")
    .maybeSingle();

  if (settingsError) throw settingsError;

  if (!setting?.enabled) {
    throw new Error("Lark announcements are disabled.");
  }

  if (deliveryMode === "dm") {
    if (!userIds.length) return [];

    const { data: staff, error: staffError } = await db
      .from("user_roles")
      .select("user_id")
      .eq("status", "active")
      .in("role", ["admin", "agent"])
      .in("user_id", userIds);

    if (staffError) throw staffError;

    const eligibleIds = Array.from(
      new Set((staff ?? []).map(item => item.user_id))
    );

    if (!eligibleIds.length) return [];

    const { data: links, error } = await db
      .from("lark_user_links")
      .select("lark_open_id")
      .in("user_id", eligibleIds)
      .eq("enabled", true);

    if (error) throw error;

    return (links ?? []).map(link => ({
      recipient_type: "open_id",
      recipient_id: link.lark_open_id,
    }));
  }

  if (deliveryMode !== "group") {
    throw new Error("Invalid Lark delivery mode.");
  }

  if (audience !== "everyone" && audience !== "agency") {
    throw new Error(
      "Group delivery is only available for everyone or specific agencies."
    );
  }

  let query = db
    .from("lark_chat_links")
    .select("chat_id")
    .eq("enabled", true);

  if (audience === "agency") {
    if (!agencyId) {
      throw new Error("An agency is required.");
    }

    query = query
      .eq("purpose", "agency")
      .eq("agency_id", agencyId);

  } else {
    query = query
      .eq("purpose", "announcements")
      .is("agency_id", null);
  }

  const { data: groups, error } = await query;

  if (error) throw error;

  return (groups ?? []).map(group => ({
    recipient_type: "chat_id",
    recipient_id: group.chat_id,
  }));
}

export async function queueLarkAnnouncement({
  announcementId,
  recipients,
  title,
  message,
  href,
}: {
  announcementId: string;
  recipients: Recipient[];
  title: string;
  message: string;
  href: string;
}) {
  if (!recipients.length) return 0;

  const db = createAdminClient();

  const rows = recipients.map(recipient => ({
    announcement_id: announcementId,
    notification_type: "automated_announcements",
    recipient_type: recipient.recipient_type,
    recipient_id: recipient.recipient_id,
    title,
    message,
    href,
    dedupe_key:
      `announcement:${announcementId}:${recipient.recipient_type}:${recipient.recipient_id}`,
    status: "pending",
  }));

  const { error } = await db
    .from("lark_notification_queue")
    .upsert(rows, {
      onConflict: "dedupe_key",
      ignoreDuplicates: true,
    });

  if (error) throw error;

  const { count, error: countError } = await db
    .from("lark_notification_queue")
    .select("id", { count: "exact", head: true })
    .eq("announcement_id", announcementId)
    .eq("notification_type", "automated_announcements");

  if (countError) throw countError;

  return count ?? 0;
}
