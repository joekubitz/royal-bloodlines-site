import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Certificate Verification | Royals Academy",
  description: "Verify official Royals Academy training certificates.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function VerificationLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
