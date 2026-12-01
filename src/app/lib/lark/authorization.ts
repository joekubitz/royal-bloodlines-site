import { createAdminClient } from "@/app/supabase/admin";

export async function authorizeLarkAnnouncement(job: {
  id: string;
  recipient_type: string;
  recipient_id: string;
}): Promise<boolean> {
  const db = createAdminClient();

  const { data: queueRow, error: queueError } = await db
    .from("lark_notification_queue")
    .select("announcement_id, status")
    .eq("id", job.id)
    .maybeSingle();

  if (queueError) throw queueError;

  if (
    !queueRow?.announcement_id ||
    queueRow.status !== "processing"
  ) {
    return false;
  }

  const { data: announcement, error } = await db
    .from("crownlink_announcements")
    .select(`
      id,
      audience,
      agency_id,
      created_by,
      status,
      send_lark,
      lark_delivery_mode
    `)
    .eq("id", queueRow.announcement_id)
    .maybeSingle();

  if (error) throw error;

  if (
    !announcement ||
    announcement.status !== "published" ||
    !announcement.send_lark
  ) {
    return false;
  }

  if (job.recipient_type === "open_id") {
    if (announcement.lark_delivery_mode !== "dm") {
      return false;
    }

    const { data: link, error: linkError } = await db
      .from("lark_user_links")
      .select("user_id")
      .eq("lark_open_id", job.recipient_id)
      .eq("enabled", true)
      .maybeSingle();

    if (linkError) throw linkError;
    if (!link) return false;

    let query = db
      .from("user_roles")
      .select("user_id")
      .eq("user_id", link.user_id)
      .eq("status", "active")
      .in("role", ["admin", "agent"]);

    switch (announcement.audience) {
      case "self":
        if (link.user_id !== announcement.created_by) {
          return false;
        }
        break;

      case "agents":
        query = query.eq("role", "agent");
        break;

      case "agency":
        if (!announcement.agency_id) return false;
        query = query.eq(
          "agency_id",
          announcement.agency_id
        );
        break;

      case "everyone":
        break;

      default:
        return false;
    }

    const { data: roles, error: roleError } =
      await query.limit(1);

    if (roleError) throw roleError;

    return Boolean(roles?.length);
  }

  if (job.recipient_type === "chat_id") {
    if (announcement.lark_delivery_mode !== "group") {
      return false;
    }

    const { data: group, error: groupError } = await db
      .from("lark_chat_links")
      .select("purpose, agency_id")
      .eq("chat_id", job.recipient_id)
      .eq("enabled", true)
      .maybeSingle();

    if (groupError) throw groupError;
    if (!group) return false;

    if (announcement.audience === "agency") {
      return Boolean(
        announcement.agency_id &&
        group.purpose === "agency" &&
        group.agency_id === announcement.agency_id
      );
    }

    if (announcement.audience === "everyone") {
      return (
        group.purpose === "announcements" &&
        group.agency_id === null
      );
    }
  }

  return false;
}
