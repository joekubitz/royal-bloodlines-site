import type { ReactNode } from "react";
import type { SectionContent } from "@/app/lib/website/content";
import PublicNavigation from "@/components/public/PublicNavigation";
import PublicFooter from "@/components/public/PublicFooter";

export default function PreviewSiteShell({
  children,
  pathname,
  branding,
  logoUrl,
}: {
  children: ReactNode;
  pathname: string;
  branding: SectionContent | null;
  logoUrl: string;
}) {
  const preview = { pathname, branding, logoUrl };

  return (
    <div inert>
      <div className="public-site-navigation">
        <PublicNavigation preview={preview} />
      </div>
      {children}
      <PublicFooter preview={preview} />
    </div>
  );
}
