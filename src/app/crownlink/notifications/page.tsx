import "../member-center.css";
import Link from "next/link";
import { redirect } from "next/navigation";

import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

import {
  markAllNotificationsRead,
  openNotification,
} from "./actions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function formatDate(
  dateString: string
) {
  return new Intl.DateTimeFormat(
    "en-US",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }
  ).format(new Date(dateString));
}

function getNotificationIcon(
  type: string
) {
  switch (type) {
    case "support_reply":
      return "?";

    case "battle_assigned":
      return "⚔";

    case "battle_changed":
      return "↻";

    case "battle_cancelled":
      return "×";

    case "announcement":
      return "✦";

    case "event":
    case "new_event":
      return "◇";

    default:
      return "!";
  }
}

function getTypeLabel(
  type: string
) {
  switch (type) {
    case "support_reply":
      return "Support";

    case "battle_assigned":
      return "Battle Assigned";

    case "battle_changed":
      return "Battle Update";

    case "battle_cancelled":
      return "Battle Cancelled";

    case "announcement":
      return "Announcement";

    case "event":
    case "new_event":
      return "Event";

    default:
      return "Notification";
  }
}

export default async function NotificationsPage() {
  const supabase =
    await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: userRole } =
    await supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

  if (
    !userRole ||
    userRole.status !== "active" ||
    ![
      "creator",
      "agent",
      "admin",
    ].includes(userRole.role)
  ) {
    redirect("/portal");
  }

  const db =
    createAdminClient();

  const {
    data: notifications,
    error,
  } = await db
    .from("crownlink_notifications")
    .select(`
      id,
      type,
      title,
      message,
      href,
      is_read,
      created_at
    `)
    .eq("user_id", user.id)
    .order("created_at", {
      ascending: false,
    })
    .limit(100);

  if (error) {
    console.error(
      "NOTIFICATION CENTER LOAD ERROR:",
      error
    );
  }

  const notificationList =
    notifications ?? [];

  const unreadCount =
    notificationList.filter(
      (notification) =>
        !notification.is_read
    ).length;


  return (
    <main className="rb-member-center rb-member-notifications">
      <header className="rb-mc-header">
        <div>
          <p className="rb-mc-eyebrow">Your workspace</p>
          <h1>Notification Center</h1>
          <p>Stay informed about battles, events and agency updates.</p>
        </div>

        {unreadCount > 0 && (
          <form action={markAllNotificationsRead}>
            <button className="rb-mc-primary" type="submit">
              Mark All Read
            </button>
          </form>
        )}
      </header>

      <div className="rb-mc-stats">
        {[
          ["Recent notifications", notificationList.length],
          ["Unread", unreadCount],
          ["Read", notificationList.length - unreadCount],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <section className="rb-mc-panel">
        <div className="rb-mc-panel-heading">
          <h2>Recent notifications</h2>
          <p>Showing up to your latest 100 notifications.</p>
        </div>

        {error ? (
          <div className="rb-mc-empty">
            <h2>Unable to load notifications</h2>
            <p>Please refresh the page to try again.</p>
          </div>
        ) : notificationList.length === 0 ? (
          <div className="rb-mc-empty">
            <div className="rb-mc-symbol">✓</div>
            <h2>No notifications</h2>
            <p>New updates will appear here.</p>
            <Link href="/bloodline-arena" className="rb-mc-secondary">
              Back to Bloodline Arena
            </Link>
          </div>
        ) : (
          <div className="rb-mc-notification-list">
            {notificationList.map((notification) => (
              <form
                key={notification.id}
                action={async () => {
                  "use server";
                  await openNotification(
                    notification.id,
                    notification.href
                  );
                }}
              >
                <button
                  type="submit"
                  className={
                    "rb-mc-notification " +
                    (notification.is_read ? "is-read" : "is-unread")
                  }
                >
                  <span className="rb-mc-symbol">
                    {getNotificationIcon(notification.type)}
                  </span>

                  <div className="rb-mc-notification-content">
                    <div className="rb-mc-notification-meta">
                      <span>{getTypeLabel(notification.type)}</span>
                      <time dateTime={notification.created_at}>
                        {formatDate(notification.created_at)}
                      </time>
                    </div>

                    <h3>{notification.title}</h3>
                    <p>{notification.message}</p>

                    <span className="rb-mc-open">
                      Open notification →
                    </span>
                  </div>

                  {!notification.is_read && (
                    <span className="rb-mc-unread">New</span>
                  )}
                </button>
              </form>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
