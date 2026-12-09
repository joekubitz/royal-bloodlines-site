import AnalyticsWorkspace from "./AnalyticsWorkspace";
import { createClient } from "@/app/supabase/server";
import "./analytics.css";

export default async function AnalyticsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isAdmin = false;

  if (user) {
    const { data: userRole, error } = await supabase
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id)
      .maybeSingle();

    isAdmin =
      !error &&
      userRole?.role === "admin" &&
      userRole?.status === "active";
  }

  return (
    <AnalyticsWorkspace isAdmin={isAdmin}>
      {children}
    </AnalyticsWorkspace>
  );
}
