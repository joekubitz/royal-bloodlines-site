
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Agency = {
  id: string;
  name: string;
};

type AcademyClass = {
  id: string;
  title: string;
  class_mode: string;
  visibility: string;
  status: string;
  agency_id: string | null;
  starts_at: string;
  ends_at: string;
  max_students: number | null;
};

type FormValues = {
  title: string;
  description: string;
  agency_id: string;
  class_mode: "interactive" | "webinar";
  starts_at: string;
  ends_at: string;
  max_students: number;
};

const initialForm: FormValues = {
  title: "",
  description: "",
  agency_id: "",
  class_mode: "interactive",
  starts_at: "",
  ends_at: "",
  max_students: 50,
};

const inputStyle =
  "w-full rounded-lg border border-white/15 bg-black/40 " +
  "px-4 py-3 text-white outline-none focus:border-amber-500";

const labelStyle =
  "mb-2 block text-sm font-medium text-gray-300";

export default function AcademyAdminPage() {
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [classes, setClasses] = useState<AcademyClass[]>([]);
  const [form, setForm] = useState<FormValues>(initialForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingClassId, setUpdatingClassId] =
    useState<string | null>(null);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    try {
      const response = await fetch("/api/academy/classes", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ?? "Unable to load Academy."
        );
      }

      setAgencies(data.agencies ?? []);
      setClasses(data.classes ?? []);

      setForm((current) => ({
        ...current,
        agency_id:
          current.agency_id ||
          data.agencies?.[0]?.id ||
          "",
      }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Academy."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function update<K extends keyof FormValues>(
    key: K,
    value: FormValues[K]
  ) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function createClass(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    setError("");
    setMessage("");
    setSaving(true);

    try {
      if (!form.agency_id) {
        throw new Error("Please select an agency.");
      }

      const start = new Date(form.starts_at);
      const end = new Date(form.ends_at);

      if (
        !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime())
      ) {
        throw new Error("Please enter valid class dates.");
      }

      if (end.getTime() <= start.getTime()) {
        throw new Error(
          "End time must be after the start time."
        );
      }

      const response = await fetch("/api/academy/classes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          agency_id: form.agency_id,
          class_mode: form.class_mode,
          visibility: "network",
          starts_at: start.toISOString(),
          ends_at: end.toISOString(),
          max_students: Number(form.max_students),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ?? "Unable to create class."
        );
      }

      setMessage("Class draft created successfully!");

      setForm((current) => ({
        ...initialForm,
        agency_id: current.agency_id,
      }));

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create class."
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateClassStatus(
    classId: string,
    action: "publish" | "cancel"
  ) {
    if (updatingClassId) return;

    if (
      action === "cancel" &&
      !window.confirm(
        "Are you sure you want to cancel this class?"
      )
    ) {
      return;
    }

    setError("");
    setMessage("");
    setUpdatingClassId(classId);

    try {
      const response = await fetch(
        "/api/academy/classes/status",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            classId,
            action,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ?? "Unable to update class."
        );
      }

      setMessage(
        action === "publish"
          ? "Class published successfully!"
          : "Class cancelled successfully."
      );

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update class."
      );
    } finally {
      setUpdatingClassId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#09090d] px-4 py-10 text-white">
      <div className="mx-auto max-w-6xl space-y-8">

        {/* Header */}
        <header className="rounded-2xl border border-amber-500/20 bg-gradient-to-r from-[#300b16] to-[#111015] p-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">
            Royals Bloodline
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            👑 Royals Academy
          </h1>

          <p className="mt-2 text-gray-300">
            Create and manage training classes for the
            entire Crown Link network.
          </p>
        </header>

        {/* Messages */}
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-950/40 p-4 text-red-200"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="rounded-lg border border-green-500/40 bg-green-950/40 p-4 text-green-200"
          >
            {message}
          </div>
        )}

        {loading ? (
          <p className="text-gray-400">
            Loading Royals Academy...
          </p>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">

            {/* Create Class */}
            <section className="rounded-2xl border border-white/10 bg-[#15151b] p-6">
              <h2 className="mb-6 text-xl font-semibold">
                Create New Class
              </h2>

              <form
                onSubmit={createClass}
                className="space-y-5"
              >
                {/* Class Title */}
                <div>
                  <label className={labelStyle}>
                    Class Title
                  </label>

                  <input
                    className={inputStyle}
                    value={form.title}
                    onChange={(e) =>
                      update("title", e.target.value)
                    }
                    placeholder="TikTok LIVE Beginner Training"
                    maxLength={120}
                    required
                  />
                </div>

                {/* Description */}
                <div>
                  <label className={labelStyle}>
                    Description
                  </label>

                  <textarea
                    className={inputStyle}
                    rows={4}
                    maxLength={5000}
                    value={form.description}
                    onChange={(e) =>
                      update("description", e.target.value)
                    }
                    placeholder="What will students learn?"
                  />
                </div>

                {/* Hosting Agency */}
                <div>
                  <label className={labelStyle}>
                    Hosting Agency
                  </label>

                  <select
                    className={inputStyle}
                    value={form.agency_id}
                    onChange={(e) =>
                      update("agency_id", e.target.value)
                    }
                    required
                  >
                    <option value="">
                      Select an agency
                    </option>

                    {agencies.map((agency) => (
                      <option
                        key={agency.id}
                        value={agency.id}
                      >
                        {agency.name}
                      </option>
                    ))}
                  </select>

                  <p className="mt-2 text-xs text-gray-500">
                    The hosting agency is displayed on
                    the class listing. All eligible agencies
                    can still attend.
                  </p>
                </div>

                {/* Class Format */}
                <div>
                  <label className={labelStyle}>
                    Class Format
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(
                      ["interactive", "webinar"] as const
                    ).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          update("class_mode", mode)
                        }
                        className={`rounded-xl border p-4 text-left transition ${
                          form.class_mode === mode
                            ? "border-amber-500 bg-amber-500/10"
                            : "border-white/10 bg-black/20 hover:border-white/30"
                        }`}
                      >
                        <div className="font-semibold">
                          {mode === "interactive"
                            ? "🎥 Interactive"
                            : "📡 Webinar"}
                        </div>

                        <p className="mt-2 text-xs leading-5 text-gray-400">
                          {mode === "interactive"
                            ? "Participants can use cameras and microphones."
                            : "Instructor-led presentation. Students watch and listen."}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Network-Wide Information */}
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🌐</span>

                    <p className="font-semibold text-amber-400">
                      Network-Wide Class
                    </p>
                  </div>

                  <p className="mt-2 text-sm leading-6 text-gray-300">
                    This class will be available to eligible
                    creators and agents from all participating
                    Crown Link agencies.
                  </p>
                </div>

                {/* Class Schedule */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelStyle}>
                      Start Date & Time
                    </label>

                    <input
                      type="datetime-local"
                      className={inputStyle}
                      value={form.starts_at}
                      onChange={(e) =>
                        update("starts_at", e.target.value)
                      }
                      required
                    />
                  </div>

                  <div>
                    <label className={labelStyle}>
                      End Date & Time
                    </label>

                    <input
                      type="datetime-local"
                      className={inputStyle}
                      value={form.ends_at}
                      onChange={(e) =>
                        update("ends_at", e.target.value)
                      }
                      required
                    />
                  </div>
                </div>

                <p className="text-xs text-gray-500">
                  Times are entered in your browser&apos;s
                  local timezone and saved in UTC.
                </p>

                {/* Capacity */}
                <div>
                  <label className={labelStyle}>
                    Maximum Attendees
                  </label>

                  <input
                    type="number"
                    className={inputStyle}
                    min={1}
                    max={500}
                    value={form.max_students}
                    onChange={(e) =>
                      update(
                        "max_students",
                        Number(e.target.value)
                      )
                    }
                    required
                  />
                </div>

                {/* Save */}
                <button
                  type="submit"
                  disabled={
                    saving || agencies.length === 0
                  }
                  className="w-full rounded-xl bg-amber-500 px-5 py-3 font-bold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : "Create Class Draft"}
                </button>
              </form>
            </section>

            {/* Scheduled Classes */}
            <section className="rounded-2xl border border-white/10 bg-[#15151b] p-6">
              <div className="mb-5 flex items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">
                  Scheduled Classes
                </h2>

                <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-gray-300">
                  {classes.length} Total
                </span>
              </div>

              {classes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-gray-400">
                  No classes have been created yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {classes.map((item) => {
                    const hostingAgency = agencies.find(
                      (agency) =>
                        agency.id === item.agency_id
                    );

                    return (
                      <article
                        key={item.id}
                        className="rounded-xl border border-white/10 bg-black/30 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-semibold">
                            {item.title}
                          </h3>

                          <span className="rounded-full bg-amber-500/10 px-2 py-1 text-xs capitalize text-amber-400">
                            {item.status}
                          </span>
                        </div>

                        <p className="mt-2 text-sm text-gray-400">
                          📅{" "}
                          {new Date(
                            item.starts_at
                          ).toLocaleString([], {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </p>

                        <p className="mt-2 text-xs text-gray-400">
                          Hosted by{" "}
                          {hostingAgency?.name ??
                            "Unknown Agency"}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <span className="rounded-full bg-white/5 px-3 py-1 text-xs capitalize text-gray-300">
                            {item.class_mode}
                          </span>

                          <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-gray-300">
                            {item.visibility === "network"
                              ? "Network-Wide"
                              : "Agency Only"}
                          </span>

                          <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-gray-300">
                            Capacity:{" "}
                            {item.max_students ??
                              "Unlimited"}
                          </span>
                        </div>

                        {/* Class Actions */}
                        <div className="mt-4 flex flex-wrap gap-2">

{item.status === "published" && (
  <button
    type="button"
    onClick={async () => {
      const url = window.location.origin +
        "/bloodline-arena/academy?class=" +
        encodeURIComponent(item.id);

      try {
        await navigator.clipboard.writeText(url);
        window.alert("Class link copied!");
      } catch {
        window.prompt("Copy class link:", url);
      }
    }}
    className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-black hover:bg-amber-400"
  >
    🔗 Copy Class Link
  </button>
)}

{/* Join Classroom */}
{item.status === "published" &&
  Date.now() >=
    new Date(item.starts_at).getTime() -
      15 * 60 * 1000 &&
  Date.now() <
    new Date(item.ends_at).getTime() && (
    <Link
      href={`/crownlink/academy/${item.id}/room`}
      className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-green-500"
    >
      🎥 Enter Classroom
    </Link>
  )}

<Link
  href={`/crownlink/admin/academy/${item.id}/attendance`}
  className="rounded-lg border border-amber-500/40 px-4 py-2 text-sm font-semibold text-amber-400 transition hover:bg-amber-500/10"
>
  📋 Attendance Report
</Link>

                          {item.status === "draft" && (
                            <button
                              type="button"
                              disabled={
                                updatingClassId !== null
                              }
                              onClick={() =>
                                updateClassStatus(
                                  item.id,
                                  "publish"
                                )
                              }
                              className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-black transition hover:bg-amber-400 disabled:opacity-50"
                            >
                              {updatingClassId === item.id
                                ? "Publishing..."
                                : "Publish Class"}
                            </button>
                          )}

                          {item.status === "published" && (
                            <button
                              type="button"
                              disabled={
                                updatingClassId !== null
                              }
                              onClick={() =>
                                updateClassStatus(
                                  item.id,
                                  "cancel"
                                )
                              }
                              className="rounded-lg border border-red-500/40 px-4 py-2 text-sm text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                            >
                              {updatingClassId === item.id
                                ? "Cancelling..."
                                : "Cancel Class"}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
