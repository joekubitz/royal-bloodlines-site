"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/app/supabase/client";
import ConversationManager from "./ConversationManager";
import {
  uploadAttachment,
  validateFiles,
} from "./attachment-upload";

type Conversation = {
  id: string;
  kind: string;
  name: string;
  display_name?: string;
  agency_name?: string;
  channel_scope?: string;
  sort_order?: number;
  description?: string;
  last_message?: string;
  unread_count?: number;
  can_send?: boolean;
  is_muted?: boolean;
  is_opponent_online?: boolean;
  opponent_id?: string;
};

type Message = {
  id: string;
  body: string;
  sender_id?: string;
  sender_name?: string;
  created_at: string;
  edited_at?: string;
  deleted_at?: string;
  is_mine?: boolean;
  is_pinned?: boolean;
  reply_preview?: {
    body?: string;
    sender_name?: string;
  };
  reactions?: {
    emoji: string;
    count?: number;
    reacted_by_me?: boolean;
  }[];
  attachments?: {
    id: string;
    file_name: string;
  }[];
  read_by?: { user_id: string; display_name: string }[];
};

type Member = {
  id: string;
  display_name?: string;
  name?: string;
  role?: string;
};

const supabase = createClient();

async function request<T>(
  endpoint: string,
  body?: Record<string, unknown>
): Promise<T> {
  const { data } = await supabase.auth.getSession();

  if (!data.session) throw new Error("Please sign in again.");

  const response = await fetch(`/api/connect/${endpoint}`, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const result = await response.json();

  if (!response.ok || result.success !== true) {
    throw new Error(result.error || "Unable to complete request.");
  }

  return result as T;
}

function title(c: Conversation) {
  return c.display_name || c.name || "Conversation";
}

function section(c: Conversation) {
  if (c.kind === "direct") return "Direct messages";
  if (c.kind === "group") return "Group conversations";
  if (c.channel_scope === "leadership" || c.kind === "leadership") {
    return "Leadership";
  }
  if (c.agency_name) return c.agency_name;
  return "Royals Network";
}

const button =
  "rounded-lg border border-white/10 px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-40";

const field =
  "w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm outline-none focus:border-amber-500/60";

export default function ConnectWorkspace() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState("");
  const [mobileChat, setMobileChat] = useState(false);
  const [historyPage, setHistoryPage] = useState(false);
  const messageList = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [writes, setWrites] = useState(false);
  const [writable, setWritable] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadedFiles = useRef(new Map<File, string>());
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [typing, setTyping] = useState<string[]>([]);
  const [directory, setDirectory] = useState<Member[]>([]);
  const [creating, setCreating] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [groupName, setGroupName] = useState("");
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Message[] | null>(null);

  const [managerOpen, setManagerOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [privacy, setPrivacy] = useState<{
    show_online_status: boolean;
    share_read_receipts: boolean;
  } | null>(null);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const [hasOlder, setHasOlder] = useState(true);

  const generation = useRef(0);
  const active = useRef("");
  const bottom = useRef<HTMLDivElement>(null);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const lastRead = useRef("");
  const historyBusy = useRef(false);
  const inboxBusy = useRef(false);

  const conversation = conversations.find(c => c.id === selected);

  const canWrite = Boolean(
    writes &&
    conversation?.can_send &&
    writable.includes(selected)
  );

  const loadInbox = useCallback(async () => {
    if (inboxBusy.current) return;
    inboxBusy.current = true;

    try {
      const data = await request<{
        conversations: Conversation[];
        writes_enabled: boolean;
        writable_conversation_ids: string[];
      }>("inbox");

      setConversations(data.conversations || []);
      setWrites(data.writes_enabled);
      setWritable(data.writable_conversation_ids || []);

      if (
        active.current &&
        !data.conversations.some(c => c.id === active.current)
      ) {
        generation.current++;
        active.current = "";
        setSelected("");
        setMessages([]);
        setResults(null);
        setDraft("");
        setFiles([]);
        uploadedFiles.current.clear();
        setReply(null);
        setEditing(null);
        setTyping([]);
        setManagerOpen(false);
        pending.current = null;
      }
    } catch (e) {
      generation.current++;
      setConversations([]);
      setMessages([]);
      setResults(null);
      setDraft("");
      setFiles([]);
      uploadedFiles.current.clear();
      setReply(null);
      setEditing(null);
      setTyping([]);
      setManagerOpen(false);
      pending.current = null;
      setWrites(false);
      setWritable([]);
      active.current = "";
      setSelected("");
      setError((e as Error).message);
    } finally {
      inboxBusy.current = false;
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async (id: string) => {
    if (!id || historyBusy.current) return;

    const version = generation.current;

    historyBusy.current = true;

    try {
      const data = await request<{
        messages: Message[];
        typing_users?: { display_name?: string }[];
      }>(`inbox?conversationId=${encodeURIComponent(id)}`);

      if (
        active.current !== id ||
        generation.current !== version
      ) return;

      const recent = data.messages || [];

      setMessages(recent);

      setHasOlder(recent.length === 50);
      setTyping(
        (data.typing_users || []).map(m => m.display_name || "Someone")
      );
    } catch (e) {
      if (
        active.current === id &&
        generation.current === version
      ) {
        setMessages([]);
        setResults(null);
        setTyping([]);
        setError((e as Error).message);
      }
    } finally {
      historyBusy.current = false;
    }
  }, []);

  useEffect(() => {
    void loadInbox();

    const timer = window.setInterval(() => {
      if (!document.hidden) void loadInbox();
    }, 12000);

    return () => window.clearInterval(timer);
  }, [loadInbox]);

  useEffect(() => {
    if (!selected || historyPage) return;

    void loadHistory(selected);

    const timer = window.setInterval(() => {
      if (!document.hidden) void loadHistory(selected);
    }, 3000);

    return () => window.clearInterval(timer);
  }, [selected, loadHistory, historyPage]);

  const latestId = messages.at(-1)?.id;

  useEffect(() => {
    if (historyPage || results !== null) return;

    const list = messageList.current;

    if (!list || list.clientHeight === 0) return;

    const nearBottom =
      list.scrollHeight - list.scrollTop - list.clientHeight < 180;

    if (!nearBottom) return;

    bottom.current?.scrollIntoView({ behavior: "smooth" });

    if (
      !writes || !selected || !latestId ||
      document.hidden ||
      !document.hasFocus() ||
      lastRead.current === latestId
    ) return;

    void request("inbox", {
      action: "read",
      conversationId: selected,
      messageId: latestId,
    }).then(() => {
      lastRead.current = latestId;
    }).catch(() => {});
  }, [latestId, selected, writes, historyPage, results, mobileChat]);

  function openConversation(id: string) {
    if (busy) return;

    generation.current++;
    setMobileChat(true);
    setHistoryPage(false);
    setFiles([]);
    uploadedFiles.current.clear();
    setUploadProgress("");
    setManagerOpen(false);
    setHasOlder(true);
    active.current = id;
    setSelected(id);
    setMessages([]);
    setDraft("");
    setReply(null);
    setEditing(null);
    setResults(null);
    setSearch("");
    setTyping([]);
    setError("");
    lastRead.current = "";
    pending.current = null;
  }

  async function loadOlder() {
    if (!selected || !messages.length || olderBusy || !hasOlder) return;

    const id = selected;
    const version = generation.current;

    setOlderBusy(true);

    try {
      const data = await request<{ messages: Message[] }>(
        `inbox?conversationId=${encodeURIComponent(id)}` +
        `&beforeId=${encodeURIComponent(messages[0].id)}`
      );

      if (active.current !== id || generation.current !== version) return;

      if (data.messages.length) {
        setHistoryPage(true);
        setMessages(data.messages);
      }

      setHasOlder(data.messages.length === 50);
    } catch (e) {
      if (active.current === id) setError((e as Error).message);
    } finally {
      setOlderBusy(false);
    }
  }

  async function openPrivacy() {
    setPrivacyOpen(true);
    setPrivacy(null);
    setPrivacyBusy(true);

    try {
      const data = await request<{
        privacy: {
          show_online_status: boolean;
          share_read_receipts: boolean;
        };
      }>("presence");

      setPrivacy(data.privacy);
    } catch (e) {
      setError((e as Error).message);
      setPrivacyOpen(false);
    } finally {
      setPrivacyBusy(false);
    }
  }

  async function savePrivacy() {
    if (!privacy || privacyBusy || !writes) return;

    setPrivacyBusy(true);

    try {
      await request("presence", {
        action: "privacy",
        showOnlineStatus: privacy.show_online_status,
        shareReadReceipts: privacy.share_read_receipts,
      });

      setPrivacyOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPrivacyBusy(false);
    }
  }

  useEffect(() => {
    if (!writes) return;

    const heartbeat = () => {
      if (!document.hidden && document.hasFocus()) {
        void request("presence", {
          action: "heartbeat",
        }).catch(() => {});
      }
    };

    heartbeat();

    const timer = window.setInterval(heartbeat, 30000);
    return () => window.clearInterval(timer);
  }, [writes]);

  useEffect(() => {
    if (!canWrite || !selected || !draft.trim() || editing) return;

    const timer = window.setTimeout(() => {
      if (!document.hidden && document.hasFocus()) {
        void request("inbox", {
          action: "typing",
          conversationId: selected,
          typing: true,
        }).catch(() => {});
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [draft, selected, canWrite, editing]);

  useEffect(() => {
    if (!canWrite || !selected || draft.trim()) return;

    void request("inbox", {
      action: "typing",
      conversationId: selected,
      typing: false,
    }).catch(() => {});
  }, [draft, selected, canWrite]);

  async function send() {
    if (
      !canWrite || busy ||
      (!draft.trim() && !files.length)
    ) return;

    if (editing && files.length) {
      setError("Attachments cannot be added while editing.");
      return;
    }

    const id = selected;
    const body = draft.trim();

    setBusy(true);
    setError("");

    try {
      if (editing) {
        await request("manage", {
          action: "edit",
          messageId: editing.id,
          value: body,
        });
      } else {
        validateFiles(files);

        const uploadIds: string[] = [];

        for (let index = 0; index < files.length; index++) {
          const file = files[index];

          setUploadProgress(
            `Uploading ${index + 1} of ${files.length}: ${file.name}`
          );

          let uploadId = uploadedFiles.current.get(file);

          if (!uploadId) {
            uploadId = await uploadAttachment(request, id, file);
            uploadedFiles.current.set(file, uploadId);
          }

          if (active.current !== id) {
            throw new Error("Conversation is no longer available.");
          }

          uploadIds.push(uploadId);
        }

        const key = JSON.stringify([
          id, body, reply?.id, uploadIds,
        ]);

        if (pending.current?.key !== key) {
          pending.current = { key, id: crypto.randomUUID() };
        }

        await request(uploadIds.length ? "attachments" : "inbox", {
          action: "send",
          conversationId: id,
          message: body,
          clientMessageId: pending.current.id,
          replyToId: reply?.id ?? null,
          ...(uploadIds.length ? { uploadIds } : {}),
        });
      }

      if (active.current === id) {
        setDraft("");
        setFiles([]);
        uploadedFiles.current.clear();
        setUploadProgress("");
        setReply(null);
        setEditing(null);
        pending.current = null;
        await loadHistory(id);
      }

      await loadInbox();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploadProgress("");
      setBusy(false);
    }
  }

  async function manage(body: Record<string, unknown>) {
    setError("");

    try {
      await request("manage", body);
      setResults(null);
      setHistoryPage(false);
      await loadHistory(active.current);
      await loadInbox();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function findMembers(query: string) {
    try {
      const data = await request<{ members: Member[] }>(
        `manage?search=${encodeURIComponent(query)}`
      );

      setDirectory(data.members || []);
    } catch (e) {
      setDirectory([]);
      setError((e as Error).message);
    }
  }

  async function createConversation() {
    if (!writes || !members.length || busy) return;

    setBusy(true);

    try {
      const data = await request<{ conversation_id: string }>("manage", {
        action: "create",
        kind: members.length === 1 ? "direct" : "group",
        memberIds: members,
        name: members.length > 1 ? groupName.trim() : null,
      });

      setCreating(false);
      setMembers([]);
      setGroupName("");
      await loadInbox();
      openConversation(data.conversation_id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function searchMessages(pinned = false) {
    const id = selected;

    try {
      const data = await request<{ messages: Message[] }>(
        `manage?operation=${pinned ? "pinned" : "search"}` +
        `&conversationId=${encodeURIComponent(id)}` +
        `&search=${encodeURIComponent(search)}`
      );

      if (active.current === id) setResults(data.messages || []);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const visible = conversations.filter(c =>
    `${title(c)} ${c.agency_name || ""}`
      .toLowerCase().includes(filter.toLowerCase())
  );

  const [categoryOverrides, setCategoryOverrides] =
    useState<Record<string, boolean>>({});

  const categoryRank = (group: string) => {
    if (group === "Direct Messages") return 0;
    if (group === "Group Messages" || group === "Groups") return 1;
    if (group === "Royals Network") return 2;
    if (group === "Leadership") return 3;
    return 4;
  };

  const sections = [...new Set(visible.map(section))]
    .sort((a, b) =>
      categoryRank(a) - categoryRank(b) ||
      a.localeCompare(b)
    );

  function categoryOpen(group: string) {
    return !!filter.trim() ||
      (categoryOverrides[group] ?? categoryRank(group) < 3);
  }

  function toggleCategory(group: string) {
    setCategoryOverrides(previous => ({
      ...previous,
      [group]: !categoryOpen(group),
    }));
  }

  return (
    <div className="connect-workspace flex min-h-0 flex-1 flex-col overflow-hidden text-white">
      {error && (
        <div role="alert" className="mb-4 flex justify-between rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-sm">
          {error}
          <button onClick={() => setError("")}>Dismiss</button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 overflow-hidden bg-zinc-950 md:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={`${mobileChat && selected ? "hidden md:flex" : "flex"} min-h-0 flex-col border-r border-white/10 bg-[#101013] p-3`}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Conversations</h2>
            <button
              className={button}
              disabled={!writes || busy}
              onClick={() => {
                setCreating(true);
                void findMembers("");
              }}
            >+ New</button>
          </div>

          <input
            className={field}
            placeholder="Find a conversation"
            value={filter}
            onChange={e => setFilter(e.target.value)}
          />

          {writes && (
            <button
              className="mt-3 text-xs text-amber-400 hover:underline"
              onClick={() => void openPrivacy()}
            >
              Privacy & Activity
            </button>
          )}

          <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {loading && <p className="text-sm text-zinc-500">Loading conversations...</p>}

            {!loading && !visible.length && (
              <p className="text-sm text-zinc-500">No conversations available.</p>
            )}

            {sections.map(group => (
              <section key={group}>
                <button
                  type="button"
                  aria-expanded={categoryOpen(group)}
                  onClick={() => toggleCategory(group)}
                  className="mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-zinc-400 hover:bg-white/5 hover:text-white"
                >
                  <span className="text-amber-400">
                    {categoryOpen(group) ? "▾" : "▸"}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{group}</span>
                  {!categoryOpen(group) &&
                    visible.some(c =>
                      section(c) === group && !!c.unread_count
                    ) && (
                      <span className="rounded-full bg-amber-500 px-2 py-1 text-black">
                        {visible.filter(c => section(c) === group)
                          .reduce((sum, c) => sum + (c.unread_count || 0), 0)}
                      </span>
                    )}
                </button>

                {categoryOpen(group) && visible
                  .filter(c => section(c) === group)
                  .sort((a, b) =>
                    (a.sort_order ?? 100) - (b.sort_order ?? 100)
                  )
                  .map(c => (
                  <button
                    key={c.id}
                    disabled={busy}
                    onClick={() => openConversation(c.id)}
                    className={`mb-1 flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left ${
                      selected === c.id
                        ? "bg-amber-500/10 ring-1 ring-amber-500/30"
                        : "hover:bg-white/5"
                    }`}
                  >
                    <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/5 font-bold text-amber-400">
                      {c.kind === "direct" ? title(c).slice(0, 1).toUpperCase() : "#"}
                      {c.is_opponent_online && (
                        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-green-500 ring-2 ring-zinc-950" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{title(c)}</span>
                      <span className="block truncate text-xs text-zinc-500">
                        {c.last_message || c.description || "No messages yet"}
                      </span>
                    </span>
                    {!!c.unread_count && (
                      <span className="rounded-full bg-amber-500 px-2 py-1 text-xs font-bold text-black">
                        {c.unread_count}
                      </span>
                    )}
                  </button>
                ))}
              </section>
            ))}
          </div>
        </aside>

        <main className={`${mobileChat && selected ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-col overflow-hidden`}>
          {!conversation ? (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
              <div className="mb-4 text-5xl text-amber-400">♛</div>
              <h2 className="text-xl font-semibold">Welcome to Royals Connect</h2>
              <p className="mt-2 text-sm text-zinc-500">
                Select a conversation to get started.
              </p>
            </div>
          ) : (
            <>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
                <div>
                  <button
                    className="mb-2 text-xs text-amber-400 md:hidden"
                    onClick={() => {
                      setMobileChat(false);
                      setHistoryPage(false);
                      setResults(null);
                    }}
                  >← Conversations</button>

                  <h2 className="text-lg font-bold">{title(conversation)}</h2>
                  <p className="text-xs text-zinc-500">
                    {conversation.agency_name ? `${conversation.agency_name} · ` : ""}{conversation.description || section(conversation)}
                    {!canWrite && " · Read only"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button className={button} onClick={() => void searchMessages(true)}>Pinned</button>

                  {writes && ["direct", "group"].includes(conversation.kind) && (
                    <button
                      className={button}
                      onClick={() => setManagerOpen(true)}
                    >Manage</button>
                  )}
                  <button
                    className={button}
                    disabled={!writes}
                    onClick={() => void manage({
                      action: conversation.is_muted ? "unmute" : "mute",
                      conversationId: selected,
                    })}
                  >
                    {conversation.is_muted ? "Unmute" : "Mute"}
                  </button>
                </div>
              </header>

              <form
                className="flex gap-2 border-b border-white/5 p-3"
                onSubmit={e => {
                  e.preventDefault();
                  void searchMessages();
                }}
              >
                <input className={field} value={search} placeholder="Search messages" onChange={e => setSearch(e.target.value)} />
                <button className={button} disabled={!search.trim()}>Search</button>
                {results !== null && (
                  <button type="button" className={button} onClick={() => setResults(null)}>Close</button>
                )}
              </form>

              <div
                ref={messageList}
                className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 md:p-5"
              >
                {historyPage && (
                  <button
                    className="mx-auto block rounded-lg bg-amber-500/10 px-4 py-2 text-xs text-amber-400"
                    onClick={() => {
                      setHistoryPage(false);
                      setHasOlder(true);
                      void loadHistory(selected);
                    }}
                  >Return to latest messages</button>
                )}
                {!results && hasOlder && messages.length >= 50 && (
                  <button
                    className="mx-auto block rounded-lg bg-white/5 px-4 py-2 text-xs text-amber-400"
                    disabled={olderBusy}
                    onClick={() => void loadOlder()}
                  >
                    {olderBusy ? "Loading..." : "Load older messages"}
                  </button>
                )}

                {(results || messages).map(message => (
                  <div key={message.id} className={`flex ${message.is_mine ? "justify-end" : "justify-start"}`}>
                    <div className="max-w-[85%]">
                      <div className="mb-1 flex flex-wrap gap-2 text-xs text-zinc-500">
                        <span>{message.is_mine ? "You" : message.sender_name || "Member"}</span>
                        <span>{new Date(message.created_at).toLocaleString()}</span>
                        {message.edited_at && <span>Edited</span>}
                        {message.is_pinned && <span>Pinned</span>}
                      </div>

                      <div className={`rounded-2xl px-4 py-3 ${
                        message.is_mine ? "bg-amber-500/15" : "bg-white/5"
                      }`}>
                        {message.reply_preview && (
                          <div className="mb-2 border-l-2 border-amber-500/60 pl-3 text-xs text-zinc-400">
                            {message.reply_preview.sender_name}: {message.reply_preview.body}
                          </div>
                        )}
                        <p className="whitespace-pre-wrap break-words text-sm">
                          {message.deleted_at ? "Message deleted" : message.body}
                        </p>

                        {!message.deleted_at && message.attachments?.map(file => (
                          <button
                            key={file.id}
                            className="mt-2 block text-sm text-amber-400 underline"
                            onClick={async () => {
                              try {
                                const data = await request<{ download_url: string }>(
                                  `attachments?operation=download&attachmentId=${encodeURIComponent(file.id)}`
                                );

                                const url = new URL(data.download_url);
                                const storage = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);

                                if (
                                  url.protocol !== "https:" ||
                                  url.origin !== storage.origin ||
                                  !url.pathname.startsWith("/storage/v1/object/sign/royals-connect-attachments/preview/")
                                ) throw new Error("Invalid download URL.");

                                window.location.assign(url.href);
                              } catch (e) {
                                setError((e as Error).message);
                              }
                            }}
                          >{file.file_name}</button>
                        ))}
                      </div>

                      {!message.deleted_at && (
                        <div className="mt-1 flex flex-wrap gap-3 text-xs text-zinc-500">
                          {canWrite && (
                            <>
                              <button onClick={() => {
                                setEditing(null);
                                setReply(message);
                              }}>Reply</button>
                              <button onClick={() => void manage({
                                action: "react",
                                messageId: message.id,
                                value: "❤️",
                              })}>❤️</button>
                            </>
                          )}

                          {canWrite && conversation.kind === "group" && (
                            <button onClick={() => void manage({
                              action: message.is_pinned ? "unpin" : "pin",
                              messageId: message.id,
                            })}>
                              {message.is_pinned ? "Unpin" : "Pin"}
                            </button>
                          )}

                          {writes && message.is_mine && (
                            <>
                              {canWrite && <button onClick={() => {
                                setReply(null);
                                setFiles([]);
                                uploadedFiles.current.clear();
                                setEditing(message);
                                setDraft(message.body);
                              }}>Edit</button>}

                              <button onClick={() => {
                                if (window.confirm("Delete this message?")) {
                                  void manage({ action: "delete", messageId: message.id });
                                }
                              }}>Delete</button>
                            </>
                          )}

                          {writes && !message.is_mine && (
                            <button onClick={() => {
                              const reason = window.prompt("Why are you reporting this message?");
                              if (reason?.trim()) {
                                void manage({
                                  action: "report",
                                  messageId: message.id,
                                  value: reason.trim(),
                                });
                              }
                            }}>Report</button>
                          )}

                          {message.reactions?.map((reaction, index) => (
                            <button
                              key={`${reaction.emoji}-${index}`}
                              disabled={!canWrite}
                              onClick={() => void manage({
                                action: reaction.reacted_by_me ? "unreact" : "react",
                                messageId: message.id,
                                value: reaction.emoji,
                              })}
                            >{reaction.emoji} {reaction.count || ""}</button>
                          ))}
                        </div>
                      )}

                      {message.is_mine && !!message.read_by?.length && (
                        <p className="mt-1 text-right text-xs text-zinc-500">
                          Seen by {message.read_by.length}
                        </p>
                      )}
                    </div>
                  </div>
                ))}

                {!(results || messages).length && (
                  <p className="py-12 text-center text-sm text-zinc-500">
                    {results ? "No matching messages." : "No messages yet."}
                  </p>
                )}

                <div ref={bottom} />
              </div>

              <footer className="border-t border-white/10 p-4">
                {!!typing.length && (
                  <p className="mb-2 text-xs text-zinc-500">{typing.join(", ")} typing...</p>
                )}

                {(reply || editing) && (
                  <div className="mb-3 flex justify-between rounded-lg bg-white/5 p-3 text-sm">
                    <span className="truncate">
                      {editing ? "Editing" : "Replying to"}: {(editing || reply)?.body}
                    </span>
                    <button onClick={() => {
                      if (editing) setDraft("");
                      setEditing(null);
                      setReply(null);
                    }}>Cancel</button>
                  </div>
                )}

                {files.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {files.map((file, index) => (
                      <div
                        key={index}
                        className="flex max-w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                      >
                        <span className="text-xl">
                          {file.type.startsWith("image/") ? "🖼️" : "📄"}
                        </span>

                        <div className="min-w-0">
                          <p className="max-w-[180px] truncate text-xs font-semibold">
                            {file.name}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {(file.size / 1024 / 1024).toFixed(2)} MB
                          </p>
                        </div>

                        <button
                          disabled={busy}
                          aria-label={`Remove ${file.name}`}
                          onClick={() => {
                            uploadedFiles.current.delete(file);
                            setFiles(previous =>
                              previous.filter((_, i) => i !== index)
                            );
                          }}
                          className="text-zinc-500 hover:text-red-400"
                        >✕</button>
                      </div>
                    ))}
                  </div>
                )}

                {uploadProgress && (
                  <p role="status" className="mb-3 text-xs text-amber-400">
                    {uploadProgress}
                  </p>
                )}

                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,application/pdf,text/plain"
                  className="hidden"
                  onChange={e => {
                    const next = [
                      ...files,
                      ...Array.from(e.target.files || []),
                    ];

                    try {
                      validateFiles(next);
                      setFiles(next);
                      setError("");
                    } catch (error) {
                      setError((error as Error).message);
                    }

                    e.target.value = "";
                  }}
                />

                <form className="flex items-end gap-3" onSubmit={e => {
                  e.preventDefault();
                  void send();
                }}>
                  <button
                    type="button"
                    aria-label="Attach files"
                    title="Attach photos or documents"
                    disabled={!canWrite || busy || !!editing || files.length >= 5}
                    onClick={() => fileInput.current?.click()}
                    className="rounded-xl border border-white/10 px-3 py-3 text-xl disabled:opacity-40"
                  >📎</button>

                  <textarea
                    className={field}
                    rows={2}
                    maxLength={4000}
                    disabled={!canWrite || busy}
                    value={draft}
                    placeholder={canWrite ? "Write a message..." : "This conversation is read only."}
                    onChange={e => setDraft(e.target.value)}
                  />
                  <button
                    disabled={!canWrite || busy || (!draft.trim() && !files.length)}
                    className="rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-black disabled:opacity-40"
                  >
                    {busy ? "Sending..." : editing ? "Save" : "Send"}
                  </button>
                </form>
              </footer>
            </>
          )}
        </main>
      </div>

      {managerOpen && conversation && writes && (
        <ConversationManager
          key={conversation.id}
          conversation={conversation}
          request={request}
          onClose={() => setManagerOpen(false)}
          onUpdated={() => {
            void loadInbox();
            void loadHistory(active.current);
          }}
        />
      )}

      {privacyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div role="dialog" aria-modal="true" aria-label="Privacy settings"
            className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-950 p-6">

            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-bold text-amber-400">
                Privacy & Activity
              </h2>
              <button
                disabled={privacyBusy}
                onClick={() => setPrivacyOpen(false)}
              >Close</button>
            </div>

            {!privacy && <p className="text-sm text-zinc-500">Loading preferences...</p>}

            {privacy && (
              <>
                <label className="mb-3 flex items-center justify-between gap-4 rounded-xl bg-white/5 p-4">
                  <span>
                    <span className="block font-semibold">Online status</span>
                    <span className="text-xs text-zinc-500">
                      Share activity with eligible private conversation members.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    disabled={privacyBusy}
                    checked={privacy.show_online_status}
                    className="h-5 w-5 accent-amber-500"
                    onChange={e => setPrivacy({
                      ...privacy,
                      show_online_status: e.target.checked,
                    })}
                  />
                </label>

                <label className="mb-3 flex items-center justify-between gap-4 rounded-xl bg-white/5 p-4">
                  <span>
                    <span className="block font-semibold">Read receipts</span>
                    <span className="text-xs text-zinc-500">
                      Allow eligible members to see when messages are read.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    disabled={privacyBusy}
                    checked={privacy.share_read_receipts}
                    className="h-5 w-5 accent-amber-500"
                    onChange={e => setPrivacy({
                      ...privacy,
                      share_read_receipts: e.target.checked,
                    })}
                  />
                </label>

                <button
                  disabled={privacyBusy || !writes}
                  onClick={() => void savePrivacy()}
                  className="mt-3 w-full rounded-xl bg-amber-500 p-3 font-bold text-black disabled:opacity-40"
                >
                  {privacyBusy ? "Saving..." : "Save preferences"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div role="dialog" aria-label="New conversation" className="w-full max-w-lg rounded-2xl border border-white/10 bg-zinc-950 p-5">
            <div className="mb-4 flex justify-between">
              <h2 className="text-lg font-bold">New conversation</h2>
              <button disabled={busy} onClick={() => setCreating(false)}>Close</button>
            </div>

            <form className="flex gap-2" onSubmit={e => {
              e.preventDefault();
              void findMembers(memberSearch);
            }}>
              <input className={field} value={memberSearch} placeholder="Find members" onChange={e => setMemberSearch(e.target.value)} />
              <button className={button}>Search</button>
            </form>

            <div className="my-4 max-h-64 overflow-y-auto">
              {directory.map(member => (
                <label key={member.id} className="flex cursor-pointer items-center gap-3 rounded-lg p-3 hover:bg-white/5">
                  <input
                    type="checkbox"
                    checked={members.includes(member.id)}
                    onChange={e => setMembers(previous =>
                      e.target.checked
                        ? [...previous, member.id]
                        : previous.filter(id => id !== member.id)
                    )}
                  />
                  <span>
                    {member.display_name || member.name || "Member"}
                    <span className="block text-xs text-zinc-500">{member.role}</span>
                  </span>
                </label>
              ))}
            </div>

            {members.length > 1 && (
              <input className={field} maxLength={100} value={groupName} placeholder="Group name" onChange={e => setGroupName(e.target.value)} />
            )}

            <button
              className="mt-4 w-full rounded-xl bg-amber-500 p-3 font-bold text-black disabled:opacity-40"
              disabled={busy || !members.length || (members.length > 1 && !groupName.trim())}
              onClick={() => void createConversation()}
            >
              {members.length > 1 ? "Create group" : "Start conversation"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
