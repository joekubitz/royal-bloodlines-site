import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/app/supabase/server";
import { hasConnectAccess } from "./access";
import ConnectWorkspace from "./ConnectWorkspace";
import { createAdminClient } from "@/app/supabase/admin";


export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ConnectPage() {
  console.info("[CONNECT PAGE]", {
    environment: process.env.VERCEL_ENV ?? "missing",
    enabled: process.env.ROYALS_CONNECT_ENABLED === "true",
  });

  if (
    !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
    process.env.ROYALS_CONNECT_ENABLED !== "true"
  ) notFound();

  const supabase = await createClient();

  const { data: { user }, error } =
    await supabase.auth.getUser();

  if (error || !user) redirect("/login");

  if (!(await hasConnectAccess(user.id))) notFound();

  const db = createAdminClient();

  const { data: moderator, error: moderatorError } =
    await db.rpc("royals_connect_can_moderate", {
      p_actor_id: user.id,
    });

  const canModerate = !moderatorError && moderator === true;


  return (
    <div className="connect-shell flex h-dvh min-h-0 flex-col overflow-hidden bg-[#09090b]">
      <div className="shrink-0 border-b border-white/10 bg-[#111114] px-4 py-3 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/portal"
            className="text-xs font-bold text-amber-400 hover:underline"
          >
            ← Member Portal
          </Link>

          <span className="font-bold tracking-wide text-amber-400">
            ♛ Royals Connect
          </span>

          {canModerate && (
            <Link
              href="/portal/connect/moderation"
              className="rounded-lg border border-amber-500/20 px-3 py-2 text-xs font-bold text-amber-400"
            >
              Moderation Center
            </Link>
          )}

          <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-[10px] font-bold text-amber-400">
            {process.env.VERCEL_ENV === "production" ? "MEMBER MESSAGING" : "PRIVATE PREVIEW"}
          </span>
        </div>
      </div>

      <ConnectWorkspace />
    </div>
  );
}
