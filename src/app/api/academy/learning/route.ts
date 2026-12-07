import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const admin = createAdminClient();

    const authorization = request.headers.get("authorization");

    let userId: string | undefined;

    if (authorization) {
      const match = authorization.match(/^Bearer\s+(\S+)$/i);

      if (!match) {
        return NextResponse.json(
          { error: "Invalid authorization." },
          { status: 401 }
        );
      }

      const { data, error } =
        await admin.auth.getUser(match[1]);

      if (!error) userId = data.user?.id;

    } else {
      const supabase = await createClient();

      const { data, error } =
        await supabase.auth.getUser();

      if (!error) userId = data.user?.id;
    }

    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role, status")
      .eq("user_id", userId)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      role?.status !== "active" ||
      !["admin", "agent", "creator"].includes(role.role)
    ) {
      return NextResponse.json(
        { error: "Active account required." },
        { status: 403 }
      );
    }

    const [completions, certificates, badges] =
      await Promise.all([
        admin
          .from("academy_completions")
          .select(
            "id,class_id,class_title,student_name," +
            "attendance_seconds,class_duration_seconds," +
            "attendance_percentage,required_percentage," +
            "status,completed_at,evaluated_at"
          )
          .eq("user_id", userId)
          .order("evaluated_at", { ascending: false })
          .limit(200),

        admin
          .from("academy_certificates")
          .select(
            "id,class_id,completion_id,verification_code," +
            "certificate_title,class_title,recipient_name," +
            "instructor_name,agency_name,attendance_percentage," +
            "issued_at,status,revoked_at"
          )
          .eq("user_id", userId)
          .order("issued_at", { ascending: false })
          .limit(200),

        admin
          .from("academy_badges")
          .select(
            "id,class_id,completion_id,badge_title," +
            "badge_description,badge_icon,class_title,earned_at"
          )
          .eq("user_id", userId)
          .order("earned_at", { ascending: false })
          .limit(200),
      ]);

    if (completions.error) throw completions.error;
    if (certificates.error) throw certificates.error;
    if (badges.error) throw badges.error;

    return NextResponse.json(
      {
        success: true,
        completions: completions.data ?? [],
        certificates: certificates.data ?? [],
        badges: badges.data ?? [],
        recordLimit: 200,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );

  } catch (error) {
    console.error("ACADEMY LEARNING ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load learning history." },
      { status: 500 }
    );
  }
}
