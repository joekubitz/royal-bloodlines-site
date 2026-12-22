import type { ReactNode } from "react";
import { getPlatformAccess } from "@/lib/platform/access";
import { getPlatformNavigation } from "@/lib/platform/navigation";
import PlatformShell from "./PlatformShell";
import "./platform.css";

export default async function PlatformWorkspace({
  children,
}: {
  children: ReactNode;
}) {
  const access = await getPlatformAccess();

  // Existing page-level authentication and authorization remain authoritative.
  if (!access) return <>{children}</>;

  return (
    <PlatformShell
      groups={getPlatformNavigation(access)}
      email={access.email}
      displayRole={access.displayRole}
    >
      {children}
    </PlatformShell>
  );
}
