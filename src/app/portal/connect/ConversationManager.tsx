"use client";

import { useEffect, useState } from "react";

type Member = {
  id?: string;
  user_id?: string;
  display_name?: string;
  name?: string;
  member_role?: string;
  role?: string;
};

type Props = {
  conversation: {
    id: string;
    kind: string;
    name: string;
    opponent_id?: string;
  };
  request: <T>(
    endpoint: string,
    body?: Record<string, unknown>
  ) => Promise<T>;
  onClose: () => void;
  onUpdated: () => void;
};

export default function ConversationManager({
  conversation,
  request,
  onClose,
  onUpdated,
}: Props) {
  const [members, setMembers] = useState<Member[]>([]);
  const [directory, setDirectory] = useState<Member[]>([]);
  const [query, setQuery] = useState("");
  const [name, setName] = useState(conversation.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const group = conversation.kind === "group";

  const button =
    "rounded-lg border border-white/10 px-3 py-2 text-xs hover:bg-white/10 disabled:opacity-40";

  async function loadMembers() {
    if (!group) return;

    try {
      const data = await request<{ members: Member[] }>(
        `manage?operation=members&conversationId=${encodeURIComponent(conversation.id)}`
      );

      setMembers(data.members || []);
    } catch (e) {
      setMembers([]);
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    let cancelled = false;

    if (group) {
      request<{ members: Member[] }>(
        `manage?operation=members&conversationId=${encodeURIComponent(conversation.id)}`
      ).then(data => {
        if (!cancelled) setMembers(data.members || []);
      }).catch(e => {
        if (!cancelled) setError(e.message);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [conversation.id, group, request]);

  async function update(action: string, extra = {}) {
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      await request("manage", {
        action,
        conversationId: conversation.id,
        ...extra,
      });

      onUpdated();

      if (action === "leave" || action === "block") {
        onClose();
      } else {
        await loadMembers();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function searchDirectory() {
    setError("");

    try {
      const data = await request<{ members: Member[] }>(
        `manage?operation=directory&search=${encodeURIComponent(query)}`
      );

      const existing = new Set(
        members.map(m => m.user_id || m.id)
      );

      setDirectory(
        data.members.filter(m => !existing.has(m.user_id || m.id))
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Manage conversation"
        className="max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/10 bg-zinc-950 p-6"
      >
        <div className="mb-5 flex justify-between">
          <h2 className="text-xl font-bold text-amber-400">
            Conversation settings
          </h2>
          <button disabled={busy} onClick={onClose}>Close</button>
        </div>

        {group && (
          <>
            <h3 className="mb-2 font-semibold">Group name</h3>

            <div className="mb-6 flex gap-2">
              <input
                value={name}
                maxLength={100}
                disabled={busy}
                onChange={e => setName(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 p-3 text-sm"
              />
              <button
                className={button}
                disabled={busy || !name.trim()}
                onClick={() => void update("rename", {
                  value: name.trim(),
                })}
              >Save</button>
            </div>

            <h3 className="mb-3 font-semibold">
              Members ({members.length})
            </h3>

            <div className="mb-6 space-y-2">
              {members.map(member => {
                const id = member.user_id || member.id;

                return (
                  <div
                    key={id}
                    className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {member.display_name || member.name || "Member"}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {member.member_role || member.role || "Member"}
                      </p>
                    </div>

                    {id && member.member_role !== "owner" && (
                      <>
                        <button
                          className={button}
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm("Transfer group ownership?")) {
                              void update("transfer", { targetId: id });
                            }
                          }}
                        >Transfer</button>

                        <button
                          className={`${button} text-red-300`}
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm("Remove this member?")) {
                              void update("remove", { targetId: id });
                            }
                          }}
                        >Remove</button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <h3 className="mb-3 font-semibold">Invite members</h3>

            <form
              className="mb-3 flex gap-2"
              onSubmit={e => {
                e.preventDefault();
                void searchDirectory();
              }}
            >
              <input
                value={query}
                maxLength={100}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search members"
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 p-3 text-sm"
              />
              <button className={button}>Search</button>
            </form>

            {directory.map(member => {
              const id = member.user_id || member.id;

              return (
                <div key={id} className="mb-2 flex items-center justify-between rounded-lg bg-white/5 p-3 text-sm">
                  <span>{member.display_name || member.name || "Member"}</span>
                  <button
                    className={button}
                    disabled={busy || !id}
                    onClick={() => void update("invite", {
                      targetId: id,
                    })}
                  >Invite</button>
                </div>
              );
            })}

            <button
              className="mt-6 w-full rounded-xl border border-red-500/20 bg-red-950/30 p-3 text-sm text-red-300"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Leave this group?")) {
                  void update("leave");
                }
              }}
            >Leave group</button>
          </>
        )}

        {conversation.kind === "direct" && conversation.opponent_id && (
          <div className="space-y-3">
            <button
              className="w-full rounded-xl bg-red-950/30 p-3 text-sm text-red-300"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Block this member?")) {
                  void update("block", {
                    targetId: conversation.opponent_id,
                  });
                }
              }}
            >Block member</button>

            <button
              className="w-full rounded-xl bg-white/5 p-3 text-sm"
              disabled={busy}
              onClick={() => void update("unblock", {
                targetId: conversation.opponent_id,
              })}
            >Unblock member</button>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-300">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
