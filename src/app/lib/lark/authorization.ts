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

export async function authorizeLarkAgentReport(job: {
  id: string;
  recipient_type: string;
  recipient_id: string;
}): Promise<boolean> {
  if (job.recipient_type !== "open_id") {
    return false;
  }

  const db = createAdminClient();

  const { data: queued, error: queueError } = await db
    .from("lark_notification_queue")
    .select(`
      status,
      notification_type,
      report_agent_user_id,
      report_import_id,
      report_manager
    `)
    .eq("id", job.id)
    .maybeSingle();

  if (queueError) throw queueError;

  if (
    !queued ||
    queued.status !== "processing" ||
    queued.notification_type !== "agent_performance_reports" ||
    !queued.report_agent_user_id ||
    !queued.report_import_id ||
    !queued.report_manager
  ) {
    return false;
  }

  const [role, access, link, imported, settings] =
    await Promise.all([
      db.from("user_roles")
        .select("user_id")
        .eq("user_id", queued.report_agent_user_id)
        .eq("role", "agent")
        .eq("status", "active")
        .maybeSingle(),

      db.from("analytics_agent_access")
        .select("backstage_manager")
        .eq("user_id", queued.report_agent_user_id)
        .eq("status", "active")
        .maybeSingle(),

      db.from("lark_user_links")
        .select("lark_open_id")
        .eq("user_id", queued.report_agent_user_id)
        .eq("enabled", true)
        .maybeSingle(),

      db.from("backstage_imports")
        .select("id")
        .eq("id", queued.report_import_id)
        .maybeSingle(),

      db.from("lark_integration_settings")
        .select("enabled")
        .eq("feature_key", "agent_performance_reports")
        .maybeSingle(),
    ]);

  for (const result of [
    role, access, link, imported, settings
  ]) {
    if (result.error) throw result.error;
  }

  return Boolean(
    role.data &&
    access.data &&
    link.data &&
    imported.data &&
    settings.data?.enabled &&
    access.data.backstage_manager === queued.report_manager &&
    link.data.lark_open_id === job.recipient_id
  );
}
