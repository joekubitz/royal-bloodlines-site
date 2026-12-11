
import { NextResponse } from "next/server";
import { getAcademyAuthenticatedUser } from "@/app/supabase/academy-auth";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = {
  params: Promise<{ id: string }>;
};

type Enrollment = {
  user_id: string;
  status: string;
};


type Attendance = {
  user_id: string;
  joined_at: string;
  left_at: string | null;
  display_name: string | null;
};


type Participant = {
  userId: string;
  registered: boolean;
  minutes: number;
  firstJoined: string | null;
  lastLeft: string | null;
  connections: number;
  inRoom: boolean;
};

function isValidUUID(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

function fallbackName(userId: string) {
  return `Participant ${userId.slice(0, 8)}`;
}

function isValidDisplayName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  );
}

export async function GET(
  request: Request,
  context: Context
) {
  try {
    // 1. Validate class ID.
    const { id: classId } = await context.params;

    if (!isValidUUID(classId)) {
      return NextResponse.json(
        { error: "Invalid class ID." },
        { status: 400 }
      );
    }

    // 2. Authenticate the current website user.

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

    // 3. Verify existing Crown Link account permissions.
    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role, status, agency_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (roleError) throw roleError;

    if (
      !role ||
      role.status !== "active" ||
      !["admin", "agent", "creator"].includes(role.role)
    ) {
      return NextResponse.json(
        { error: "Access denied." },
        { status: 403 }
      );
    }

    // 4. Load the class.
    const { data: academyClass, error: classError } =
      await admin
        .from("academy_classes")
        .select(
          "id, title, starts_at, ends_at, instructor_id, agency_id, class_mode, status"
        )
        .eq("id", classId)
        .maybeSingle();

    if (classError) throw classError;

    if (!academyClass) {
      return NextResponse.json(
        { error: "Class not found." },
        { status: 404 }
      );
    }

    // 5. Verify instructor or administrator permissions.
    const isAdmin = role.role === "admin";
    let isInstructor = false;

    if (
      !isAdmin &&
      academyClass.instructor_id === user.id &&
      academyClass.agency_id &&
      role.agency_id === academyClass.agency_id
    ) {
      const { data: instructor, error: instructorError } =
        await admin
          .from("academy_instructors")
          .select("id")
          .eq("status", "approved")
          .is("revoked_at", null)
          .eq("user_id", user.id)
          .eq("agency_id", academyClass.agency_id)
          .eq("status", "approved")
          .maybeSingle();

      if (instructorError) throw instructorError;

      if (instructor) {
        const { data: agency, error: agencyError } =
          await admin
            .from("crownlink_agencies")
            .select("status")
            .eq("id", academyClass.agency_id)
            .maybeSingle();

        if (agencyError) throw agencyError;

        isInstructor = agency?.status === "active";
      }
    }

    if (!isAdmin && !isInstructor) {
      return NextResponse.json(
        {
          error:
            "Instructor or administrator access required.",
        },
        { status: 403 }
      );
    }

    // 6. Load class registrations.
    const enrollments: Enrollment[] = [];

    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await admin
        .from("academy_enrollments")
        .select("user_id, status")
        .eq("class_id", classId)
        .in("status", ["registered", "completed"])
        .order("user_id", { ascending: true })
        .range(offset, offset + 999);

      if (error) throw error;

      enrollments.push(...(data ?? []));

      if (!data || data.length < 1000) break;
    }

    // 7. Load LiveKit attendance records.
    const sessions: Attendance[] = [];

    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await admin

.from("academy_attendance")
.select("user_id, joined_at, left_at, display_name")

        .eq("class_id", classId)
        .order("joined_at", { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + 999);

      if (error) throw error;

      sessions.push(...(data ?? []));

      if (!data || data.length < 1000) break;
    }

    // 8. Build the participant report.
    const participants = new Map<string, Participant>();

    // Capture names used during actual classroom sessions.
    const classroomNames = new Map<string, string>();

    for (const session of sessions) {
      const name = session.display_name?.trim();

      if (
        name &&
        name.length >= 2 &&
        name.length <= 40 &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)
      ) {
        // Sessions are ordered by join time, so the
        // latest valid name is retained.
        classroomNames.set(session.user_id, name);
      }
    }

    for (const enrollment of enrollments) {
      participants.set(enrollment.user_id, {
        userId: enrollment.user_id,
        registered: true,
        minutes: 0,
        firstJoined: null,
        lastLeft: null,
        connections: 0,
        inRoom: false,
      });
    }

    const now = Date.now();
    const classEnd = Date.parse(academyClass.ends_at);

    // Calculate total attendance from separate connections.
    for (const session of sessions) {
      let participant = participants.get(session.user_id);

      if (!participant) {
        participant = {
          userId: session.user_id,
          registered: false,
          minutes: 0,
          firstJoined: null,
          lastLeft: null,
          connections: 0,
          inRoom: false,
        };

        participants.set(session.user_id, participant);
      }

      const joined = Date.parse(session.joined_at);
      const left = session.left_at
        ? Date.parse(session.left_at)
        : Math.min(
            now,
            Number.isFinite(classEnd) ? classEnd : now
          );

      if (
        Number.isFinite(joined) &&
        Number.isFinite(left) &&
        left >= joined
      ) {
        participant.minutes += (left - joined) / 60000;
      }

      participant.connections += 1;

      // An open attendance record may indicate a live user.
      // LiveKit room reconciliation will be added later.
      if (!session.left_at) {
        participant.inRoom = true;
      }

      if (
        !participant.firstJoined ||
        session.joined_at < participant.firstJoined
      ) {
        participant.firstJoined = session.joined_at;
      }

      if (
        session.left_at &&
        (!participant.lastLeft ||
          session.left_at > participant.lastLeft)
      ) {
        participant.lastLeft = session.left_at;
      }
    }

    // 9. Load participant display names.
    // Never use email addresses as display labels.
    const participantIds = [...participants.keys()];
    const names = new Map<string, string>();

    for (let i = 0; i < participantIds.length; i += 10) {
      const batch = participantIds.slice(i, i + 10);

      const results = await Promise.all(
        batch.map(async (userId) => {
          const { data, error } =
            await admin.auth.admin.getUserById(userId);

          if (error || !data.user) {
            return {
              userId,
              name: fallbackName(userId),
            };
          }

          const metadata = data.user.user_metadata ?? {};

          const candidates: unknown[] = [
            metadata.display_name,
            metadata.full_name,
            metadata.name,
          ];

          const foundName = candidates.find(
            isValidDisplayName
          );

          return {
            userId,
            name: foundName
              ? foundName.trim()
              : fallbackName(userId),
          };
        })
      );

      for (const result of results) {
        names.set(result.userId, result.name);
      }
    }

    // Load agency assignments for report participants.
    const participantAgencies = new Map<string, string | null>();
    const administratorIds = new Set<string>();
    const agencyIds = new Set<string>();

    for (let i = 0; i < participantIds.length; i += 100) {
      const batch = participantIds.slice(i, i + 100);

      const { data: memberRoles, error: memberError } =
        await admin
          .from("user_roles")
          .select("user_id, agency_id, role, status")
          .in("user_id", batch);

      if (memberError) throw memberError;

      for (const member of memberRoles ?? []) {
        if (member.role === "admin" && member.status === "active") {
          administratorIds.add(member.user_id);
        }

        participantAgencies.set(
          member.user_id,
          member.agency_id
        );

        if (member.agency_id) {
          agencyIds.add(member.agency_id);
        }
      }
    }

    const agencyNames = new Map<string, string>();
    const agencyIdList = [...agencyIds];

    for (let i = 0; i < agencyIdList.length; i += 100) {
      const batch = agencyIdList.slice(i, i + 100);

      const { data: agencyRows, error: agencyError } =
        await admin
          .from("crownlink_agencies")
          .select("id, name")
          .in("id", batch);

      if (agencyError) throw agencyError;

      for (const agency of agencyRows ?? []) {
        agencyNames.set(agency.id, agency.name);
      }
    }

    // 10. Prepare attendance rows.
    
    const rows = [...participants.values()]
      .map((participant) => {
        const agencyId =
          participantAgencies.get(participant.userId) ?? null;

        return {
          ...participant,

          name:
            classroomNames.get(participant.userId) ??
            names.get(participant.userId) ??
            fallbackName(participant.userId),

          agencyId,
          agencyName: agencyId
            ? agencyNames.get(agencyId) ?? "Unknown Agency"
            : "No Agency Assigned",

          minutes:
            Math.round(participant.minutes * 100) / 100,

          attended: participant.connections > 0,

          isInstructor:
            participant.userId === academyClass.instructor_id ||
            administratorIds.has(participant.userId),
        };
      })
      .sort(
        (a, b) =>
          Number(b.attended) - Number(a.attended) ||
          a.name.localeCompare(b.name)
      );


    // 11. Calculate report summary.
    const registered = rows.filter(
      participant => participant.registered && !participant.isInstructor
    ).length;

    const attendedRows = rows.filter(
      (participant) =>
        participant.registered &&
        participant.attended &&
        !participant.isInstructor
    );

    const attended = attendedRows.length;

    const totalMinutes = attendedRows.reduce(
      (total, participant) =>
        total + participant.minutes,
      0
    );

    const report = {
      registered,
      attended,
      absent: Math.max(0, registered - attended),
      attendanceRate:
        registered > 0
          ? Math.round((attended / registered) * 100)
          : 0,
      averageMinutes:
        attended > 0
          ? Math.round(
              (totalMinutes / attended) * 100
            ) / 100
          : 0,
    };

    return NextResponse.json(
      {
        success: true,
        academyClass,
        report,
        participants: rows,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "ROYALS ACADEMY ATTENDANCE REPORT ERROR:",
      error
    );

    return NextResponse.json(
      {
        error: "Unable to load attendance report.",
      },
      { status: 500 }
    );
  }
}
