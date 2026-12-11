import { NextResponse } from "next/server";
import { getAcademyAuthenticatedUser } from "@/app/supabase/academy-auth";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request) {
  // Disabled until isolated testing is available.
  if (
    !["preview", "production"].includes(process.env.VERCEL_ENV ?? "") ||
    process.env.ACADEMY_INSTRUCTOR_WRITES_ENABLED !== "true"
  ) {
    return NextResponse.json(
      { error: "Instructor management is locked." },
      { status: 403 }
    );
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await getAcademyAuthenticatedUser(request);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();

    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role,status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      role?.role !== "admin" ||
      role.status !== "active" ||
      (process.env.VERCEL_ENV === "preview" && user.id !== process.env.ACADEMY_TEST_USER_ID)
    ) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);

    if (
      !body ||
      typeof body.userId !== "string" ||
      !UUID.test(body.userId) ||
      typeof body.agencyId !== "string" ||
      !UUID.test(body.agencyId) ||
      !["approve", "revoke"].includes(body.action)
    ) {
      return NextResponse.json(
        { error: "Invalid instructor request." },
        { status: 400 }
      );
    }

    // Restrict development mutations to a designated test account.
    if (
      (process.env.VERCEL_ENV === "preview" && !process.env.ACADEMY_TEST_INSTRUCTOR_ID) ||
      (process.env.VERCEL_ENV === "preview" && body.userId !== process.env.ACADEMY_TEST_INSTRUCTOR_ID)
    ) {
      return NextResponse.json(
        { error: "Only the designated test instructor may be modified." },
        { status: 403 }
      );
    }

    const { data: result, error } = await admin.rpc(
      "academy_manage_instructor",
      {
        p_admin_id: user.id,
        p_user_id: body.userId,
        p_agency_id: body.agencyId,
        p_action: body.action,
      }
    );

    if (error) {
      console.error("ACADEMY INSTRUCTOR RPC:", error);

      return NextResponse.json(
        {
          error:
            "Instructor update rejected. Check account eligibility and existing class assignments.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });

  } catch (error) {
    console.error("ACADEMY INSTRUCTOR MANAGEMENT:", error);

    return NextResponse.json(
      { error: "Unable to update instructor." },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const {
      data: { user },
      error: authError,
    } = await getAcademyAuthenticatedUser(request);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();

    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role,status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      role?.role !== "admin" ||
      role.status !== "active"
    ) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    async function paginate<T>(
      fetchPage: (
        from: number,
        to: number
      ) => PromiseLike<{
        data: T[] | null;
        error: unknown;
      }>
    ): Promise<T[]> {
      const rows: T[] = [];
      const size = 500;

      for (let offset = 0; ; offset += size) {
        const { data, error } = await fetchPage(
          offset,
          offset + size - 1
        );

        if (error) throw error;

        rows.push(...(data ?? []));

        if ((data?.length ?? 0) < size) break;
      }

      return rows;
    }

    const [assignments, roles, agencies, classes, profiles] =
      await Promise.all([
        paginate((from, to) =>
          admin
            .from("academy_instructors")
            .select("id,user_id,agency_id,status,approved_at,approved_by,revoked_at")
            .order("id")
            .range(from, to)
        ),

        paginate((from, to) =>
          admin
            .from("user_roles")
            .select("user_id,role,status,agency_id")
            .order("user_id")
            .range(from, to)
        ),

        paginate((from, to) =>
          admin
            .from("crownlink_agencies")
            .select("id,name,status")
            .order("id")
            .range(from, to)
        ),

        paginate((from, to) =>
          admin
            .from("academy_classes")
            .select("id,title,instructor_id,agency_id,status,starts_at")
            .in("status", ["draft", "published", "live"])
            .order("id")
            .range(from, to)
        ),

        paginate((from, to) =>
          admin
            .from("crownlink_profiles")
            .select("id,user_id,display_name,tiktok_username")
            .order("id")
            .range(from, to)
        ),
      ]);

    const roleMap = new Map(
      roles.map(row => [row.user_id, row])
    );

    const agencyMap = new Map(
      agencies.map(row => [row.id, row])
    );

    const profileMap = new Map(
      profiles.map(row => [row.user_id, row])
    );

    function nameFor(id: string): string {
      const profile = profileMap.get(id);

      return (
        profile?.display_name?.trim() ||
        profile?.tiktok_username?.trim() ||
        `Account ${id.slice(0, 8)}`
      );
    }

    function isEligible(
      userId: string,
      agencyId: string | null
    ): boolean {
      const account = roleMap.get(userId);
      const agency = agencyId
        ? agencyMap.get(agencyId)
        : undefined;

      return Boolean(
        account &&
        account.status === "active" &&
        ["agent", "creator"].includes(account.role) &&
        account.agency_id === agencyId &&
        agency?.status === "active"
      );
    }

    const instructors = assignments.map(row => {
      const assignedClasses = classes
        .filter(item =>
          item.instructor_id === row.user_id &&
          item.agency_id === row.agency_id
        )
        .map(item => ({
          id: item.id,
          title: item.title,
          status: item.status,
          startsAt: item.starts_at,
        }));

      return {
        id: row.id,
        userId: row.user_id,
        name: nameFor(row.user_id),
        agencyId: row.agency_id,
        agencyName:
          agencyMap.get(row.agency_id)?.name ??
          "Unknown Agency",
        role:
          roleMap.get(row.user_id)?.role ?? "unknown",
        accountStatus:
          roleMap.get(row.user_id)?.status ?? "unknown",
        status: row.status,
        approvedAt: row.approved_at,
        revokedAt: row.revoked_at,
        eligible: isEligible(row.user_id, row.agency_id),
        assignedClasses,
        canRevoke:
          row.status === "approved" &&
          assignedClasses.length === 0,
      };
    });

    const approvedKeys = new Set(
      assignments
        .filter(row =>
          row.status === "approved" &&
          row.revoked_at === null
        )
        .map(row => `${row.user_id}:${row.agency_id}`)
    );

    const candidates = roles
      .filter(row =>
        isEligible(row.user_id, row.agency_id) &&
        !approvedKeys.has(
          `${row.user_id}:${row.agency_id}`
        )
      )
      .map(row => ({
        id: row.user_id,
        name: nameFor(row.user_id),
        role: row.role,
        agencyId: row.agency_id,
        agencyName:
          agencyMap.get(row.agency_id)?.name ??
          "Unknown Agency",
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    instructors.sort(
      (a, b) => a.name.localeCompare(b.name)
    );

    return NextResponse.json(
      {
        success: true,
        instructors,
        candidates,
        totals: {
          approved: instructors.filter(
            row => row.status === "approved"
          ).length,
          revoked: instructors.filter(
            row => row.status === "revoked"
          ).length,
          agencies: new Set(
            instructors
              .filter(row =>
                row.status === "approved" &&
                row.agencyId !== null
              )
              .map(row => row.agencyId)
          ).size,
          assignedClasses: instructors.reduce(
            (sum, row) => sum + row.assignedClasses.length,
            0
          ),
          eligibleCandidates: candidates.length,
        },
        writesEnabled:
          ["preview", "production"].includes(process.env.VERCEL_ENV ?? "") &&
          process.env.ACADEMY_INSTRUCTOR_WRITES_ENABLED === "true" &&
          (process.env.VERCEL_ENV === "production" || Boolean(process.env.ACADEMY_TEST_INSTRUCTOR_ID)) &&
          (process.env.VERCEL_ENV === "production" || user.id === process.env.ACADEMY_TEST_USER_ID),
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );

  } catch (error) {
    console.error("ACADEMY INSTRUCTOR DIRECTORY:", error);

    return NextResponse.json(
      { error: "Unable to load instructor directory." },
      { status: 500 }
    );
  }
}
