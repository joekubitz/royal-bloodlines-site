"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { PlatformNavGroup } from "@/lib/platform/navigation";
import { createClient } from "@/app/supabase/client";
import PlatformIcon from "./PlatformIcon";

type Props = {
  children: ReactNode;
  groups: PlatformNavGroup[];
  email: string;
  displayRole: string;
};

function normalizePath(path: string) {
  return path.replace(/^\/crownlink(?=\/|$)/, "/bloodline-arena");
}

const sidebarEvent = "rb-platform-sidebar-change";

function subscribeSidebar(callback: () => void) {
  window.addEventListener(sidebarEvent, callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener(sidebarEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

function readSidebarPreference() {
  try {
    return localStorage.getItem("rb-platform-collapsed") === "true";
  } catch {
    return false;
  }
}

function serverSidebarPreference() {
  return false;
}

export default function PlatformShell({
  children,
  groups,
  email,
  displayRole,
}: Props) {
  const pathname = normalizePath(usePathname() || "");
  const router = useRouter();
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    readSidebarPreference,
    serverSidebarPreference
  );
  const [groupOverrides, setGroupOverrides] =
    useState<Record<string, boolean>>({});
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const drawer = useRef<HTMLDialogElement>(null);

  const items = groups.flatMap((group) => group.items);

  const current = items
    .filter((item) =>
      pathname === item.href ||
      (item.href !== "/portal" &&
        pathname.startsWith(item.href + "/"))
    )
    .sort((a, b) => b.href.length - a.href.length)[0];

  function toggleSidebar() {
    const next = !collapsed;
    try {
      localStorage.setItem("rb-platform-collapsed", String(next));
      window.dispatchEvent(new Event(sidebarEvent));
    } catch {}
  }

  async function signOut() {
    setSigningOut(true);
    setSignOutError("");

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      router.replace("/login");
      router.refresh();
    } catch {
      setSignOutError("Unable to sign out. Please try again.");
      setSigningOut(false);
    }
  }

  function navigation(mobile = false) {
    return (
      <nav aria-label="Platform navigation" className="rb-platform-nav">
        {groups.map((group) => {
          const expandable = group.label !== "Workspace";
          const activeGroup = group.items.some(
            (item) => item.href === current?.href
          );
          const expanded =
            !expandable ||
            (groupOverrides[group.label] ??
              (activeGroup || group.label === "Battle Operations"));

          const showItems =
            expanded || (!mobile && collapsed);

          return (
            <div
              className="rb-platform-nav-group"
              key={group.label}
            >
              {expandable ? (
                <button
                  type="button"
                  className="rb-platform-nav-group-toggle"
                  aria-expanded={showItems}
                  onClick={() =>
                    setGroupOverrides((previous) => ({
                      ...previous,
                      [group.label]: !expanded,
                    }))
                  }
                >
                  <span>{group.label}</span>
                  <span
                    className={
                      "rb-platform-group-chevron" +
                      (expanded ? " is-expanded" : "")
                    }
                  >
                    <PlatformIcon name="chevron" size={13}/>
                  </span>
                </button>
              ) : (
                <div className="rb-platform-nav-label">
                  {group.label}
                </div>
              )}

              {showItems && group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  title={item.label}
                  aria-current={
                    current?.href === item.href
                      ? "page"
                      : undefined
                  }
                  className={
                    "rb-platform-nav-link" +
                    (current?.href === item.href
                      ? " is-active"
                      : "")
                  }
                  onClick={() => {
                    if (mobile) drawer.current?.close();
                  }}
                >
                  <PlatformIcon name={item.icon}/>
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          );
        })}
      </nav>
    );
  }

  const brand = (
    <Link href="/portal" className="rb-platform-brand">
      <span className="rb-platform-brand-icon">♛</span>
      <span className="rb-platform-brand-copy">
        <strong>ROYALS BLOODLINE</strong>
        <small>PLATFORM</small>
      </span>
    </Link>
  );

  return (
    <div className={"rb-platform" + (collapsed ? " is-collapsed" : "")}>
      <aside className="rb-platform-sidebar">
        {brand}
        {navigation()}

        <div className="rb-platform-sidebar-bottom">
          <button
            type="button"
            className="rb-platform-nav-link"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            <PlatformIcon name="collapse"/>
            <span>Collapse sidebar</span>
          </button>

          <div className="rb-platform-version">
            Royals Bloodline · Platform 2.0
          </div>
        </div>
      </aside>

      <dialog ref={drawer} className="rb-platform-mobile-drawer">
        <div className="rb-platform-drawer-header">
          {brand}
          <button
            type="button"
            className="rb-platform-icon-button"
            aria-label="Close navigation"
            onClick={() => drawer.current?.close()}
          >
            <PlatformIcon name="close"/>
          </button>
        </div>
        {navigation(true)}
      </dialog>

      <div className="rb-platform-main">
        <header className="rb-platform-header">
          <div className="rb-platform-header-left">
            <button
              type="button"
              className="rb-platform-icon-button rb-platform-mobile-toggle"
              aria-label="Open navigation"
              onClick={() => drawer.current?.showModal()}
            >
              <PlatformIcon name="menu" size={22}/>
            </button>

            <div className="rb-platform-breadcrumb">
              <span>Workspace</span>
              <PlatformIcon name="chevron" size={13}/>
              <strong>{current?.label || "Overview"}</strong>
            </div>
          </div>

          <div className="rb-platform-account">
            <button
              type="button"
              className="rb-platform-account-button"
              aria-expanded={accountOpen}
              aria-controls="rb-platform-account-menu"
              onClick={() => setAccountOpen(!accountOpen)}
            >
              <span className="rb-platform-avatar">
                {email.charAt(0).toUpperCase() || "R"}
              </span>
              <span className="rb-platform-account-copy">
                <strong>{email.split("@")[0] || "Account"}</strong>
                <small>{displayRole}</small>
              </span>
              <PlatformIcon name="chevron" size={14}/>
            </button>

            {accountOpen && (
              <div
                className="rb-platform-account-menu"
                id="rb-platform-account-menu"
              >
                <div className="rb-platform-account-details">
                  <strong>{displayRole}</strong>
                  <small>{email}</small>
                </div>

                <button
                  type="button"
                  className="rb-platform-nav-link"
                  onClick={signOut}
                  disabled={signingOut}
                >
                  <PlatformIcon name="logout"/>
                  <span>{signingOut ? "Signing out..." : "Sign out"}</span>
                </button>

                {signOutError && <p role="alert">{signOutError}</p>}
              </div>
            )}
          </div>
        </header>

        <div className="rb-platform-content">
          {children}
        </div>
      </div>
    </div>
  );
}
