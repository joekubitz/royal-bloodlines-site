"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/app/supabase/client";

type Notification = {
  id: string;
  title: string;
  message: string;
  href: string | null;
  type: string;
};

export default function LiveNotifications() {
  const [notifications, setNotifications] =
    useState<Notification[]>([]);

  useEffect(() => {
    const supabase = createClient();
    let disposed = false;
    let cleanup = () => {};
    let generation = 0;

    async function subscribe(userId: string | null) {
      const current = ++generation;
      cleanup();
      setNotifications([]);

      if (!userId || disposed) return;

      const channel = supabase
        .channel(`live-notifications-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "crownlink_notifications",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (disposed || current !== generation) return;

            const notification =
              payload.new as Notification;

            setNotifications((previous) => {
              if (previous.some(
                (item) => item.id === notification.id
              )) return previous;

              return [...previous, notification].slice(-5);
            });
          }
        )
        .subscribe((status) => {
          console.log("Live notifications:", status);
        });

      cleanup = () => {
        void supabase.removeChannel(channel);
      };
    }

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((event, session) => {
        if (
          event === "INITIAL_SESSION" ||
          event === "SIGNED_IN" ||
          event === "SIGNED_OUT"
        ) {
          const userId = session?.user.id ?? null;

          if (userId !== activeUserId) {
            activeUserId = userId;
            void subscribe(userId);
          }
        }
      });

    let activeUserId: string | null | undefined;

    return () => {
      disposed = true;
      generation++;
      subscription.unsubscribe();
      cleanup();
    };
  }, []);

  function dismiss(id: string) {
    setNotifications((previous) =>
      previous.filter((item) => item.id !== id)
    );
  }

  function safeHref(href: string | null) {
    if (
      href &&
      href.startsWith("/") &&
      !href.startsWith("//") &&
      !href.includes("\\")
    ) {
      return href;
    }

    return "/bloodline-arena/notifications";
  }

  async function openNotification(
    notification: Notification
  ) {
    try {
      await fetch("/api/crownlink/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "mark_read",
          notification_id: notification.id,
        }),
      });
    } finally {
      dismiss(notification.id);
      window.location.assign(
        safeHref(notification.href)
      );
    }
  }

  return (
    <div
      aria-live="polite"
      style={{
        position: "fixed",
        top: 24,
        right: 20,
        zIndex: 9999,
        display: "grid",
        gap: 12,
        width: "min(380px, calc(100vw - 40px))",
      }}
    >
      {notifications.map((notification) => (
        <section
          key={notification.id}
          style={{
            padding: 20,
            borderRadius: 18,
            border: "1px solid rgba(201,151,50,0.45)",
            background:
              "linear-gradient(145deg, #251717, #0b0909)",
            boxShadow: "0 15px 50px rgba(0,0,0,0.65)",
            color: "#f7f1e8",
            overflowWrap: "anywhere",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              marginBottom: 12,
            }}
          >
            <span
              style={{
                color: "#d9b15c",
                fontSize: 10,
                fontWeight: 900,
                letterSpacing: 1.5,
              }}
            >
              ROYALS BLOODLINE · NOTIFICATION
            </span>

            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dismiss(notification.id)}
              style={{
                background: "transparent",
                border: "none",
                color: "#aaa",
                cursor: "pointer",
                fontSize: 22,
              }}
            >
              ×
            </button>
          </div>

          <h3 style={{
            margin: "0 0 8px",
            fontSize: 18,
            fontWeight: 900,
          }}>
            {notification.title}
          </h3>

          <p style={{
            color: "#c8bfb6",
            fontSize: 13,
            lineHeight: 1.6,
            whiteSpace: "pre-wrap",
            maxHeight: 180,
            overflowY: "auto",
          }}>
            {notification.message}
          </p>

          <button
            type="button"
            onClick={() => openNotification(notification)}
            style={{
              background: "rgba(201,151,50,0.15)",
              border: "1px solid rgba(201,151,50,0.5)",
              borderRadius: 10,
              padding: "10px 14px",
              color: "#e8bc60",
              fontWeight: 800,
              fontSize: 12,
              cursor: "pointer",
              width: "100%",
            }}
          >
            View Notification
          </button>
        </section>
      ))}
    </div>
  );
}
