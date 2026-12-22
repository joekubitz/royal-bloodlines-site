import "server-only";

import { cache } from "react";
import { createClient } from "@/app/supabase/server";
import { hasConnectAccess } from "@/app/portal/connect/access";

export const getPlatformAccess = cache(async () => {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const [roleResult, analyticsResult] = await Promise.all([
    supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle(),

    supabase
      .from("analytics_agent_access")
      .select("backstage_manager, status")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const role = roleResult.error ? null : roleResult.data;
  const analytics = analyticsResult.error
    ? null
    : analyticsResult.data;

  const active = role?.status === "active";

  const isAdmin = active && role?.role === "admin";
  const isAgent = active && role?.role === "agent";
  const isCreator = active && role?.role === "creator";

  const hasBattleAccess = isAdmin || isAgent || isCreator;

  const hasAnalyticsAccess =
    isAdmin ||
    (
      analytics?.status === "active" &&
      Boolean(analytics?.backstage_manager)
    );

  if (!hasBattleAccess && !hasAnalyticsAccess) {
    return null;
  }

  let hasMessagingAccess = false;

  if (hasBattleAccess) {
    try {
      hasMessagingAccess = await hasConnectAccess(user.id);
    } catch {
      hasMessagingAccess = false;
    }
  }

  const displayRole = isAdmin
    ? "Administrator"
    : isAgent
      ? "Agent"
      : isCreator
        ? "Creator"
        : "Analytics User";

  return {
    userId: user.id,
    email: user.email ?? "",
    displayRole,
    isAdmin,
    isAgent,
    isCreator,
    hasBattleAccess,
    hasAnalyticsAccess,
    hasMessagingAccess,
  };
});

export type PlatformAccess = NonNullable<
  Awaited<ReturnType<typeof getPlatformAccess>>
>;
