"use server";

import { sendMobilePush } from "@/app/lib/mobile-push";


import { revalidatePath } from "next/cache";
import {
  getLarkAnnouncementRecipients,
  queueLarkAnnouncement,
} from "@/app/lib/lark/announcements";
import { sendApplePush } from "@/app/lib/apns";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

type Audience =
  | "self"
  | "everyone"
  | "creators"
  | "agents"
  | "agency";

async function requireAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error(
      "You are no longer signed in."
    );
  }

  const { data: roleRow, error: roleError } =
    await supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

  if (
    roleError ||
    !roleRow ||
    roleRow.role !== "admin" ||
    roleRow.status !== "active"
  ) {
    throw new Error(
      "Admin access required."
    );
  }

  return user;
}

async function getRecipients({
  db,
  audience,
  agencyId,
}: {
  db: ReturnType<typeof createAdminClient>;
  audience: Audience;
  agencyId: string | null;
}) {
  if (audience === "agency" && !agencyId) {
    throw new Error("An agency is required.");
  }

  const recipients = [];
  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    let query = db
      .from("user_roles")
      .select("user_id, role, agency_id")
      .eq("status", "active");

    if (audience === "agency") {
      query = query.eq("agency_id", agencyId);
    } else if (audience === "creators") {
      query = query.eq("role", "creator");
    } else if (audience === "agents") {
      query = query.eq("role", "agent");
    }

    const { data, error } = await query
      .order("user_id", { ascending: true })
      .order("role", { ascending: true })
      .order("agency_id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error("Could not load notification recipients.");
    }

    recipients.push(...(data ?? []));

    if (!data || data.length < pageSize) break;
  }

  return recipients;
}

async function sendDiscordDM({
  discordUserId,
  title,
  message,
  href,
}: {
  discordUserId: string;
  title: string;
  message: string;
  href: string;
}) {
  const token =
    process.env.DISCORD_BOT_TOKEN;

  if (!token) {
    return {
      success: false,
      reason:
        "DISCORD_BOT_TOKEN is missing.",
    };
  }

  try {
    const channelResponse =
      await fetch(
        "https://discord.com/api/v10/users/@me/channels",
        {
          method: "POST",
          headers: {
            Authorization:
              `Bot ${token}`,
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            recipient_id:
              discordUserId,
          }),
          cache: "no-store",
          signal:
            AbortSignal.timeout(
              10000
            ),
        }
      );

    if (!channelResponse.ok) {
      const text =
        await channelResponse.text();

      console.error(
        "DISCORD CHANNEL ERROR:",
        channelResponse.status,
        text
      );

      return {
        success: false,
        reason:
          `Discord channel request returned ${channelResponse.status}.`,
      };
    }

    const channel =
      await channelResponse.json();

    if (!channel?.id) {
      return {
        success: false,
        reason:
          "Discord did not return a DM channel.",
      };
    }

    const fullUrl =
      href.startsWith("http")
        ? href
        : `https://royalsbloodline.com${href}`;

    const content = [
      "**Royals Bloodline Announcement**",
      "",
      `**${title}**`,
      message,
      "",
      `View on Bloodline Arena: ${fullUrl}`,
    ].join("\n");

    const messageResponse =
      await fetch(
        `https://discord.com/api/v10/channels/${channel.id}/messages`,
        {
          method: "POST",
          headers: {
            Authorization:
              `Bot ${token}`,
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            content,
            allowed_mentions: {
              parse: [],
            },
          }),
          cache: "no-store",
          signal:
            AbortSignal.timeout(
              10000
            ),
        }
      );

    if (!messageResponse.ok) {
      const text =
        await messageResponse.text();

      console.error(
        "DISCORD MESSAGE ERROR:",
        messageResponse.status,
        text
      );

      return {
        success: false,
        reason:
          `Discord message returned ${messageResponse.status}.`,
      };
    }

    return {
      success: true,
      reason: null,
    };
  } catch (error) {
    console.error(
      "DISCORD ANNOUNCEMENT ERROR:",
      error
    );

    return {
      success: false,
      reason:
        error instanceof Error
          ? error.message
          : "Unknown Discord error.",
    };
  }
}

export async function createAnnouncement(
  formData: FormData
) {
  const user =
    await requireAdmin();

  const db =
    createAdminClient();

  const title = String(
    formData.get("title") || ""
  ).trim();

  const message = String(
    formData.get("message") || ""
  ).trim();

  const audience = String(
    formData.get("audience") ||
      "everyone"
  ) as Audience;

  const agencyIdRaw = String(
    formData.get("agency_id") || ""
  ).trim();

  const hrefRaw = String(
    formData.get("href") || ""
  ).trim();

  const sendNotification =
    formData.get(
      "send_notification"
    ) === "on";

  const sendIosPush =
    formData.get("send_ios_push") === "on";

  const sendDiscord =
    formData.get(
      "send_discord"
    ) === "on";

  if (
    !title ||
    title.length > 150
  ) {
    throw new Error(
      "Title must be between 1 and 150 characters."
    );
  }

  if (
    !message ||
    message.length > 5000
  ) {
    throw new Error(
      "Message must be between 1 and 5000 characters."
    );
  }

  if (
    ![
      "self",
      "everyone",
      "creators",
      "agents",
      "agency",
    ].includes(audience)
  ) {
    throw new Error(
      "Invalid audience."
    );
  }

  if (
    audience === "agency" &&
    !agencyIdRaw
  ) {
    throw new Error(
      "Choose an agency."
    );
  }

  if (sendIosPush) {
    const payloadSize = Buffer.byteLength(
      JSON.stringify({
        aps: {
          alert: { title, body: message },
          sound: "default",
        },
      }),
      "utf8"
    );

    if (payloadSize > 4096) {
      throw new Error("The iOS notification message is too long.");
    }
  }

  const agencyId =
    audience === "agency"
      ? agencyIdRaw
      : null;

  const selectedEventId = String(
    formData.get("event_id") || ""
  ).trim();

  let href =
    hrefRaw ||
    "/bloodline-arena/notifications";

  if (selectedEventId) {
    const { data: selectedEvent, error: eventError } =
      await db
        .from("crownlink_events")
        .select("id")
        .eq("id", selectedEventId)
        .eq("status", "active")
        .gte("event_date", new Date().toISOString().slice(0, 10))
        .maybeSingle();

    if (eventError || !selectedEvent) {
      throw new Error("Selected battle event is unavailable.");
    }

    href = `/bloodline-arena/events#event-${selectedEvent.id}`;
  }

  const safeDestination = (() => {
    try {
      if (!href.startsWith("/") || href.startsWith("//")) {
        return false;
      }

      if (
        Array.from(href).some((char) =>
          char.charCodeAt(0) < 32 ||
          char.charCodeAt(0) === 127 ||
          char.charCodeAt(0) === 92
        )
      ) {
        return false;
      }

      const url = new URL(href, "https://internal.invalid");

      return url.origin === "https://internal.invalid";
    } catch {
      return false;
    }
  })();

  if (!safeDestination) {
    throw new Error("Please enter a valid internal website link.");
  }

  const sendLark =
    formData.get("send_lark") === "on";

  const larkDeliveryMode =
    String(formData.get("lark_delivery_mode") || "dm");

  if (
    sendLark &&
    larkDeliveryMode !== "dm" &&
    larkDeliveryMode !== "group"
  ) {
    throw new Error("Invalid Lark delivery mode.");
  }

  if (!sendNotification && !sendIosPush && !sendDiscord && !sendLark) {
    throw new Error("Select at least one delivery method.");
  }

  /*
   * STEP 1:
   * Load recipients BEFORE
   * publishing the announcement.
   *
   * This prevents us from storing an
   * announcement for an audience that
   * resolves to nobody without knowing.
   */
  const requestId = String(
    formData.get("request_id") || ""
  );

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {
    throw new Error("Invalid notification request.");
  }

  const recipients =
    audience === "self"
      ? [{ user_id: user.id }]
      : await getRecipients({
          db,
          audience,
          agencyId,
        });

  const uniqueUserIds =
    Array.from(
      new Set(
        recipients
          .map(
            (recipient) =>
              recipient.user_id
          )
          .filter(Boolean)
      )
    );

  if (
    uniqueUserIds.length === 0
  ) {
    throw new Error(
      "No active users were found for the selected audience."
    );
  }

  const larkRecipients = sendLark
    ? await getLarkAnnouncementRecipients({
        audience,
        agencyId,
        userIds: uniqueUserIds,
        deliveryMode: larkDeliveryMode as "dm" | "group",
      })
    : [];

  if (sendLark && !larkRecipients.length) {
    throw new Error("No eligible Lark recipients.");
  }

  // Initial broadcast safety limits.
  if (uniqueUserIds.length > 500) {
    throw new Error("Maximum 500 recipients per announcement.");
  }

  if (sendIosPush && uniqueUserIds.length > 100) {
    throw new Error("iOS broadcasts are limited to 100 accounts.");
  }

  if (sendDiscord && uniqueUserIds.length > 10) {
    throw new Error("Discord broadcasts are limited to 10 accounts.");
  }

  /*
   * STEP 2:
   * Create announcement.
   */
  const {
    data: announcement,
    error: announcementError,
  } = await db
    .from(
      "crownlink_announcements"
    )
    .insert({
      title,
      message,
      created_by: user.id,
      request_id: requestId,
      audience,
      agency_id: agencyId,
      href,
      send_notification:
        sendNotification,
      send_discord:
        sendDiscord,
      send_ios_push: sendIosPush,
      send_lark: sendLark,
      lark_delivery_mode: sendLark
        ? larkDeliveryMode
        : null,
      status: "published",
      published_at:
        new Date().toISOString(),
    })
    .select("id")
    .single();

  if (
    announcementError ||
    !announcement
  ) {
    console.error(
      "CREATE ANNOUNCEMENT ERROR:",
      announcementError
    );

    throw new Error(
      announcementError?.message ||
        "The announcement could not be created."
    );
  }

  let larkQueuedCount = 0;
  let larkQueueError: string | null = null;

  if (sendLark) {
    try {
      larkQueuedCount = await queueLarkAnnouncement({
        announcementId: announcement.id,
        recipients: larkRecipients,
        title,
        message,
        href,
      });

      const { error: larkCountError } = await db
        .from("crownlink_announcements")
        .update({
          lark_queued_count: larkQueuedCount,
        })
        .eq("id", announcement.id);

      if (larkCountError) {
        larkQueueError =
          "Lark messages queued, but count recording failed.";
      }
    } catch {
      larkQueueError =
        "Lark queueing could not be confirmed. Check delivery history before retrying.";
    }
  }

  let websiteNotificationCount =
    0;

  let iosPushSentCount = 0;
  let iosPushFailedCount = 0;
  let iosPushAttemptedCount = 0;

  let discordSentCount = 0;

  let discordSkippedCount = 0;

  let discordFailedCount = 0;

  /*
   * STEP 3:
   * Website notifications.
   */
  if (sendNotification) {
    const rows =
      uniqueUserIds.map(
        (userId) => ({
          user_id: userId,
          type: "announcement",
          title,
          message,
          href,
          is_read: false,
        })
      );

    const {
      data: insertedNotifications,
      error:
        notificationError,
    } = await db
      .from(
        "crownlink_notifications"
      )
      .insert(rows)
      .select("id");

    if (notificationError) {
      console.error(
        "ANNOUNCEMENT NOTIFICATION INSERT ERROR:",
        notificationError
      );

      throw new Error(
        `The announcement was saved, but website notifications failed: ${notificationError.message}`
      );
    }

    websiteNotificationCount =
      insertedNotifications?.length ??
      0;
  }

  /*
   * STEP 4:
   * Discord DMs.
   */

  // Android announcement delivery.
  if (
    sendIosPush &&
    process.env.ROYALS_ANDROID_PUSH_ENABLED === "true"
  ) {
    let androidSent = 0;
    let androidFailed = 0;

    for (let i = 0; i < uniqueUserIds.length; i += 100) {
      const { data: devices, error } = await db
        .from("push_device_tokens")
        .select("token")
        .in("user_id", uniqueUserIds.slice(i, i + 100))
        .eq("platform", "android")
        .eq("enabled", true);

      if (error) {
        console.error("ANDROID ANNOUNCEMENT LOOKUP FAILED");
        continue;
      }

      const tokens = [...new Set(
        (devices ?? []).map(device => device.token)
      )];

      for (let j = 0; j < tokens.length; j += 10) {
        const results = await Promise.allSettled(
          tokens.slice(j, j + 10).map(token =>
            sendMobilePush("android", {
              token,
              title,
              body: message,
              href: href || undefined,
              type: "announcement",
              environment: "production",
            })
          )
        );

        for (const result of results) {
          if (result.status === "fulfilled" && result.value.success) {
            androidSent++;
          } else {
            androidFailed++;
          }
        }
      }
    }

    console.log("ANDROID ANNOUNCEMENT RESULTS", {
      sent: androidSent,
      failed: androidFailed,
    });
  }

  // Manual iOS push notifications.
  if (sendIosPush) {
    const tokens = new Map<string, "sandbox" | "production">();

    for (let i = 0; i < uniqueUserIds.length; i += 100) {
      const { data: devices, error: deviceError } = await db
        .from("push_device_tokens")
        .select("token, apns_environment")
        .in("user_id", uniqueUserIds.slice(i, i + 100))
        .eq("platform", "ios")
        .eq("enabled", true);

      if (deviceError) {
        throw new Error(
          "Announcement saved, but iOS devices could not be loaded."
        );
      }

      for (const device of devices ?? []) {
        if (
          device.token &&
          (device.apns_environment === "sandbox" ||
           device.apns_environment === "production")
        ) {
          tokens.set(device.token, device.apns_environment);
        }
      }
    }

    const deviceTokens = Array.from(tokens.entries());
    iosPushAttemptedCount = deviceTokens.length;

    for (let i = 0; i < deviceTokens.length; i += 10) {
      const results = await Promise.allSettled(
        deviceTokens.slice(i, i + 10).map(([token, environment]) =>
          sendApplePush({
            token,
            title,
            body: message,
            href: href || undefined,
            type: "announcement",
            environment,
          })
        )
      );

      for (const result of results) {
        if (
          result.status === "fulfilled" &&
          result.value.success
        ) {
          iosPushSentCount++;
        } else {
          iosPushFailedCount++;

          console.error(
            "MANUAL IOS PUSH FAILED:",
            result.status === "rejected"
              ? result.reason
              : result.value
          );
        }
      }
    }

    const { error: countError } = await db
      .from("crownlink_announcements")
      .update({
        ios_push_sent_count: iosPushSentCount,
        ios_push_failed_count: iosPushFailedCount,
        ios_push_attempted_count: iosPushAttemptedCount,
      })
      .eq("id", announcement.id);

    if (countError) {
      console.error("PUSH DELIVERY HISTORY ERROR:", countError);
    }
  }

  if (sendDiscord) {
    const {
      data: profiles,
      error: profileError,
    } = await db
      .from(
        "crownlink_profiles"
      )
      .select(
        "user_id, discord_user_id"
      )
      .in(
        "user_id",
        uniqueUserIds
      );

    if (profileError) {
      console.error(
        "DISCORD PROFILE LOAD ERROR:",
        profileError
      );

      throw new Error(
        `Announcement published, but Discord profiles could not be loaded: ${profileError.message}`
      );
    }

    const discordMap =
      new Map(
        (profiles ?? []).map(
          (profile) => [
            profile.user_id,
            profile.discord_user_id,
          ]
        )
      );

    for (
      const userId
      of uniqueUserIds
    ) {
      const discordUserId =
        discordMap.get(userId);

      if (!discordUserId) {
        discordSkippedCount++;
        continue;
      }

      const result =
        await sendDiscordDM({
          discordUserId,
          title,
          message,
          href,
        });

      if (result.success) {
        discordSentCount++;
      } else {
        discordFailedCount++;

        console.error(
          `DISCORD ANNOUNCEMENT FAILED FOR USER ${userId}:`,
          result.reason
        );
      }
    }
  }

  revalidatePath(
    "/bloodline-arena/admin/announcements"
  );

  revalidatePath(
    "/bloodline-arena"
  );

  revalidatePath(
    "/bloodline-arena/notifications"
  );

  revalidatePath("/portal/lark");

  return {
    success: true,
    announcementId:
      announcement.id,

    recipientCount:
      uniqueUserIds.length,

    larkQueuedCount,
    larkQueueError,

    websiteNotificationCount,
    iosPushSentCount,
    iosPushFailedCount,
    iosPushAttemptedCount,

    discordSentCount,
    discordSkippedCount,
    discordFailedCount,
  };
}

export async function previewRecipients(formData: FormData) {
  const user = await requireAdmin();
  const db = createAdminClient();

  const audience = String(
    formData.get("audience") || "self"
  ) as Audience;

  const agencyId = String(
    formData.get("agency_id") || ""
  ).trim() || null;

  if (
    !["self", "everyone", "creators", "agents", "agency"]
      .includes(audience)
  ) {
    throw new Error("Invalid audience.");
  }

  if (audience === "agency" && !agencyId) {
    throw new Error("Select an agency.");
  }

  const recipients = audience === "self"
    ? [{ user_id: user.id }]
    : await getRecipients({
        db,
        audience,
        agencyId: audience === "agency" ? agencyId : null,
      });

  const userIds = Array.from(
    new Set(
      recipients.map(recipient => recipient.user_id)
        .filter(Boolean)
    )
  );

  let larkCount = 0;
  let larkError: string | null = null;

  const sendLark = formData.get("send_lark") === "on";

  if (sendLark) {
    try {
      const mode = String(
        formData.get("lark_delivery_mode") || "dm"
      );

      if (mode !== "dm" && mode !== "group") {
        throw new Error("Invalid Lark delivery mode.");
      }

      if (userIds.length > 500) {
        throw new Error("Maximum 500 recipient accounts.");
      }

      const larkRecipients =
        await getLarkAnnouncementRecipients({
          audience,
          agencyId: audience === "agency" ? agencyId : null,
          userIds,
          deliveryMode: mode,
        });

      larkCount = larkRecipients.length;

      if (!larkCount) {
        larkError = "No eligible Lark destinations.";
      }

    } catch (error) {
      larkError = error instanceof Error
        ? error.message
        : "Unable to calculate Lark recipients.";
    }
  }

  return {
    count: userIds.length,
    larkCount,
    larkError,
  };
}
