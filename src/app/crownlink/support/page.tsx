"use client";


import "../member-services.css";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/app/supabase/client";
import CreatorTicketConversation from "./CreatorTicketConversation";

const categories = [
  "Account / Login",
  "Battle Issue",
  "Event Issue",
  "Matchmaking Issue",
  "Discord Notification",
  "Profile Issue",
  "Website Bug",
  "App Bug",
  "Other",
];

type Ticket = {
  id: string;
  user_id: string;
  category: string;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved";
  priority: "low" | "normal" | "high" | "urgent";
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
};

export default function CrownLinkSupportPage() {
  const supabase = createClient();

  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState<Ticket["status"] | "all">("all");

  const [category, setCategory] = useState(categories[0]);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [currentUserId, setCurrentUserId] =
    useState<string | null>(null);

  const [loadingTickets, setLoadingTickets] =
    useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    loadTickets();
  }, []);

  async function loadTickets() {
    setLoadingTickets(true);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setCurrentUserId(null);
      setTickets([]);
      setLoadingTickets(false);
      return;
    }

    setCurrentUserId(user.id);

    // Mark all unread support notifications as read
    // when the creator opens the Support page.
    const { error: notificationError } = await supabase
      .from("crownlink_notifications")
      .update({
        is_read: true,
      })
      .eq("user_id", user.id)
      .eq("type", "support_reply")
      .eq("is_read", false);

    if (notificationError) {
      console.error(
        "Could not mark support notifications as read:",
        notificationError
      );
    }

    const { data, error: ticketError } = await supabase
      .from("crownlink_support_tickets")
      .select(
        `
        id,
        user_id,
        category,
        subject,
        message,
        status,
        priority,
        created_at,
        updated_at,
        resolved_at
        `
      )
      .eq("user_id", user.id)
      .order("created_at", {
        ascending: false,
      });

    if (ticketError) {
      console.error(
        "Support ticket load error:",
        ticketError
      );

      setTickets([]);
      setLoadingTickets(false);
      return;
    }

    setTickets(data ?? []);
    setLoadingTickets(false);
  }

  async function submitTicket(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setSubmitting(true);
    setSuccess("");
    setError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setError(
          "You must be logged in to submit a support request."
        );
        return;
      }

      if (!subject.trim()) {
        setError("Please enter a subject.");
        return;
      }

      if (!message.trim()) {
        setError(
          "Please explain what you need help with."
        );
        return;
      }

      const { error: insertError } = await supabase
        .from("crownlink_support_tickets")
        .insert({
          user_id: user.id,
          category,
          subject: subject.trim(),
          message: message.trim(),
        });

      if (insertError) {
        console.error(insertError);

        setError(
          "Your support request could not be submitted."
        );
        return;
      }

      setSubject("");
      setMessage("");
      setCategory(categories[0]);
      setShowForm(false);
      setFilter("all");

      setSuccess(
        "Your support request was submitted successfully. You can track it below."
      );

      await loadTickets();
    } catch (err) {
      console.error(err);

      setError(
        "Something went wrong while submitting your request."
      );
    } finally {
      setSubmitting(false);
    }
  }


  const statuses = [
    ["open", "Open"],
    ["in_progress", "In Progress"],
    ["resolved", "Resolved"],
  ] as const;

  const visibleTickets = tickets.filter(
    (ticket) => filter === "all" || ticket.status === filter
  );

  return (
    <main className="rb-service-workspace">
      <header className="rb-sw-header">
        <div>
          <p className="rb-sw-eyebrow">Help & Support</p>
          <h1>Support Center</h1>
          <p>Manage your requests and connect with our support team.</p>
        </div>
        <button
          type="button"
          className="rb-sw-primary"
          onClick={() => setShowForm(!showForm)}
          aria-expanded={showForm}
        >
          {showForm ? "Close Form" : "+ New Ticket"}
        </button>
      </header>

      <div className="rb-sw-stats">
        {statuses.map(([status, label]) => (
          <button
            key={status}
            type="button"
            className={filter === status ? "selected" : ""}
            onClick={() => setFilter(status)}
            aria-pressed={filter === status}
          >
            <span>{label}</span>
            <strong>
              {loadingTickets ? "—" : tickets.filter(
                (ticket) => ticket.status === status
              ).length}
            </strong>
          </button>
        ))}
      </div>

      {success && (
        <div className="rb-sw-alert success" role="status">{success}</div>
      )}

      {error && (
        <div className="rb-sw-alert error" role="alert">{error}</div>
      )}

      {showForm && (
        <section className="rb-sw-panel rb-sw-form-panel">
          <div className="rb-sw-panel-header">
            <h2>Create a support ticket</h2>
            <p>Your account information is automatically attached.</p>
          </div>

          <form onSubmit={submitTicket} className="rb-sw-form">
            <div className="rb-sw-fields">
              <label>
                Issue type
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  {categories.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>

              <label>
                Subject
                <input
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="Brief description of the issue"
                  required
                />
              </label>
            </div>

            <label>
              Description
              <textarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Tell us what happened..."
                rows={5}
                required
              />
            </label>

            <div className="rb-sw-actions">
              <button
                type="button"
                className="rb-sw-secondary"
                onClick={() => setShowForm(false)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rb-sw-primary"
                disabled={submitting}
              >
                {submitting ? "Submitting..." : "Submit Ticket"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rb-sw-panel">
        <div className="rb-sw-panel-header">
          <h2>My tickets</h2>
          <p>Review your requests and continue conversations.</p>
        </div>

        <div className="rb-sw-tabs">
          <button
            type="button"
            aria-pressed={filter === "all"}
            className={filter === "all" ? "selected" : ""}
            onClick={() => setFilter("all")}
          >
            All tickets
          </button>

          {statuses.map(([status, label]) => (
            <button
              key={status}
              type="button"
              aria-pressed={filter === status}
              className={filter === status ? "selected" : ""}
              onClick={() => setFilter(status)}
            >
              {label}
            </button>
          ))}
        </div>

        {loadingTickets ? (
          <div className="rb-sw-empty">Loading your tickets...</div>
        ) : visibleTickets.length === 0 ? (
          <div className="rb-sw-empty">
            <div className="rb-sw-empty-icon">?</div>
            <h3>No tickets to display</h3>
            <p>
              {filter === "all"
                ? "Need assistance? Create a support ticket to get started."
                : "There are no tickets with this status."}
            </p>
            <button
              type="button"
              className="rb-sw-secondary"
              onClick={() => {
                setFilter("all");
                setShowForm(true);
              }}
            >
              Create a Ticket
            </button>
          </div>
        ) : (
          <div className="rb-sw-ticket-list">
            {visibleTickets.map((ticket) => (
              <details key={ticket.id} className="rb-sw-ticket">
                <summary>
                  <div className="rb-sw-ticket-title">
                    <strong>{ticket.subject}</strong>
                    <span>{ticket.category}</span>
                  </div>
                  <span className={"rb-sw-status " + ticket.status}>
                    {statuses.find(([value]) => value === ticket.status)?.[1]
                      ?? ticket.status}
                  </span>
                  <time dateTime={ticket.created_at}>
                    {new Date(ticket.created_at).toLocaleDateString()}
                  </time>
                  <span aria-hidden="true">⌄</span>
                </summary>

                <div className="rb-sw-ticket-body">
                  <p className="rb-sw-description">{ticket.message}</p>
                  <CreatorTicketConversation
                    ticketId={ticket.id}
                    ticketOwnerUserId={currentUserId ?? ticket.user_id}
                  />
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
