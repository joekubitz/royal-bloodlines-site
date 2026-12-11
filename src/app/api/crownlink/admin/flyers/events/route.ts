import { NextResponse } from "next/server";
import { getFlyerAccess } from "@/app/lib/flyers/auth";

export const dynamic = "force-dynamic";

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" }
  });
}

export async function GET(request: Request) {
  try {
    const access = await getFlyerAccess(request);

    if (!access || access.role.role !== "admin") {
      return respond({ error: "Admin access required." }, 403);
    }

    const [events, settings] = await Promise.all([
      access.db
        .from("crownlink_events")
        .select("id,name,event_date,status")
        .order("event_date", { ascending: false }),

      access.db
        .from("crownlink_flyer_event_settings")
        .select("*")
    ]);

    if (events.error) throw events.error;
    if (settings.error) throw settings.error;

    return respond({
      success: true,
      events: events.data ?? [],
      settings: settings.data ?? []
    });
  } catch (error) {
    console.error("FLYER EVENT LOAD:", error);
    return respond({ error: "Unable to load events." }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const access = await getFlyerAccess(request);

    if (!access || access.role.role !== "admin") {
      return respond({ error: "Admin access required." }, 403);
    }

    const body = await request.json();
    const eventId = String(body.eventId ?? "");
    const templateId = String(body.templateId ?? "");

    if (!eventId || !templateId) {
      return respond({
        error: "Select an event and a template."
      }, 400);
    }

    const [event, template] = await Promise.all([
      access.db
        .from("crownlink_events")
        .select("id")
        .eq("id", eventId)
        .maybeSingle(),

      access.db
        .from("crownlink_flyer_templates")
        .select("id,status")
        .eq("id", templateId)
        .maybeSingle()
    ]);

    if (event.error) throw event.error;
    if (template.error) throw template.error;

    if (!event.data || template.data?.status !== "published") {
      return respond({
        error: "Select a valid event and published template."
      }, 400);
    }

    const previous = await access.db
      .from("crownlink_flyer_event_settings")
      .select("auto_generate")
      .eq("event_id", eventId)
      .maybeSingle();

    if (previous.error) throw previous.error;

    const { error } = await access.db
      .from("crownlink_flyer_event_settings")
      .upsert({
        event_id: eventId,
        template_id: templateId,
        auto_generate:
          typeof body.autoGenerate === "boolean"
            ? body.autoGenerate
            : previous.data?.auto_generate ?? false,
        updated_at: new Date().toISOString()
      }, { onConflict: "event_id" });

    if (error) throw error;

    return respond({ success: true });
  } catch (error) {
    console.error("FLYER EVENT ASSIGNMENT:", error);
    return respond({ error: "Unable to assign template." }, 500);
  }
}
