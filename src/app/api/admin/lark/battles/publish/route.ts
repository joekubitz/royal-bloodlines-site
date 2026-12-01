import {
  normalizePublicationRecipients,
  publicationRecipientRevision,
} from "@/app/lib/lark/publication-recipients";
import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import { loadPublishedSchedule } from "@/app/lib/lark/published-schedules";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Not authenticated." },
        { status: 401 }
      );
    }

    const db = createAdminClient();

    const { data: roles, error: roleError } = await db
      .from("user_roles")
      .select("role, status")
      .eq("user_id", user.id);

    if (roleError) throw roleError;

    if (
      !roles?.some(
        role =>
          role.role === "admin" &&
          role.status === "active"
      )
    ) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const eventId = String(
      body.eventId ?? ""
    ).trim();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(eventId)
    ) {
      return NextResponse.json(
        { error: "Valid event ID required." },
        { status: 400 }
      );
    }

    const { data: settings, error: settingsError } = await db
      .from("lark_integration_settings")
      .select("enabled, configuration")
      .eq("feature_key", "battle_scheduling")
      .single();

    if (settingsError) throw settingsError;

    const config = settings.configuration ?? {};

    if (
      !settings.enabled ||
      config.published_schedule_announcements !== true ||
      config.agency_groups !== true
    ) {
      return NextResponse.json(
        {
          error:
            "Published schedule announcements are not enabled in the Lark Integration Center.",
        },
        { status: 409 }
      );
    }

    const schedule = await loadPublishedSchedule(eventId);

    if (!schedule) {
      return NextResponse.json(
        {
          error:
            "No upcoming approved battles were found for this event.",
        },
        { status: 409 }
      );
    }

    const agencyIds = [
      ...new Set(
        schedule.battles.map(
          battle => battle.agency_id
        )
      ),
    ];

    const { data: groups, error: groupError } = await db
      .from("lark_battle_group_directory")
      .select("chat_id, agency_id, agency_name")
      .in("agency_id", agencyIds);

    if (groupError) throw groupError;

    if (!groups?.length) {
      return NextResponse.json(
        {
          error:
            "No eligible Lark agency groups are connected.",
        },
        { status: 409 }
      );
    }

    const connectedAgencies = new Set(
      groups.map(group => group.agency_id)
    );

    const missingAgencies = Array.from(
      new Set(
        schedule.battles
          .filter(
            battle =>
              !connectedAgencies.has(battle.agency_id)
          )
          .map(battle => battle.agency_name)
      )
    );

    const recipientSnapshot =
      normalizePublicationRecipients(groups);

    const recipientRevision =
      publicationRecipientRevision(recipientSnapshot);

    const details = {
      recipientRevision,
      eventName: schedule.event.name,
      revision: schedule.revision,
      battleCount: schedule.battleCount,
      agencyCount: schedule.agencyCount,
      connectedAgencyCount: connectedAgencies.size,
      recipientCount: groups.length,
      missingAgencies,
    };

    if (body.preview === true) {
      return NextResponse.json({
        success: true,
        preview: true,
        ...details,
      });
    }

    if (
      body.revision !== schedule.revision ||
      body.recipientRevision !== recipientRevision
    ) {
      return NextResponse.json(
        {
          error:
            "The schedule must be previewed again before publication.",
        },
        { status: 409 }
      );
    }

    const { data: publication, error: publishError } =
      await db
        .from("lark_event_announcements")
        .insert({
          event_id: eventId,
          announcement_kind: "published_schedule",
          revision: schedule.revision,
          recipient_snapshot: recipientSnapshot,
          recipient_revision: recipientRevision,
          status: "pending",
          published_by: user.id,
          published_at: new Date().toISOString(),
          next_attempt_at: new Date().toISOString(),
        })
        .select("id")
        .single();

    if (publishError?.code === "23505") {
      return NextResponse.json(
        {
          error:
            "This schedule revision has already been registered for publication.",
        },
        { status: 409 }
      );
    }

    if (publishError) throw publishError;

    return NextResponse.json({
      success: true,
      publicationId: publication.id,
      ...details,
      message:
        "Battle schedule registered for Lark publication.",
    });

  } catch (error) {
    console.error("LARK SCHEDULE PUBLICATION ERROR:", error);

    return NextResponse.json(
      { error: "Unable to publish the battle schedule." },
      { status: 500 }
    );
  }
}
