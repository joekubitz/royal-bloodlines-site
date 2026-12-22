"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { PlatformNavGroup } from "@/lib/platform/navigation";
import PlatformShell from "./PlatformShell";

type Props = {
  children: ReactNode;
  groups: PlatformNavGroup[];
  email: string;
  displayRole: string;
};

export default function ArenaWorkspaceBoundary({
  children,
  groups,
  email,
  displayRole,
}: Props) {
  const pathname = (usePathname() || "").replace(
    /^\/crownlink(?=\/|$)/,
    "/bloodline-arena"
  );

  const standaloneRoutes = [
    "/bloodline-arena/login",
    "/bloodline-arena/register",
    "/bloodline-arena/forgot-password",
    "/bloodline-arena/reset-password",
    "/bloodline-arena/privacy",
    "/bloodline-arena/terms",
    "/bloodline-arena/profile/setup",
    "/bloodline-arena/admin/website/preview",
  ];

  const standalone =
    standaloneRoutes.some(
      (route) =>
        pathname === route ||
        pathname.startsWith(route + "/")
    ) ||
    /^\/bloodline-arena\/academy\/[^/]+\/room(?:\/|$)/.test(
      pathname
    );

  if (standalone || !pathname) {
    return <>{children}</>;
  }

  return (
    <PlatformShell
      groups={groups}
      email={email}
      displayRole={displayRole}
    >
      {children}
    </PlatformShell>
  );
}
