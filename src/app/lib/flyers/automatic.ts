import { createAdminClient } from "@/app/supabase/admin";
import { generateMatchFlyer } from "./generate";

export async function automaticallyGenerateFlyers(
  matchIds: string[]
) {
  const db = createAdminClient();

  for (const matchId of new Set(matchIds)) {
    try {
      const { data: match, error } = await db
        .from("crownlink_matches")
        .select("event_id,status")
        .eq("id", matchId)
        .maybeSingle();

      if (error) throw error;
      if (!match || match.status !== "approved") continue;

      const settings = await db
        .from("crownlink_flyer_event_settings")
        .select("auto_generate,template_id")
        .eq("event_id", match.event_id)
        .maybeSingle();

      if (settings.error) throw settings.error;

      if (
        !settings.data?.auto_generate ||
        !settings.data.template_id
      ) continue;

      await generateMatchFlyer(matchId);
    } catch (error) {
      console.error("AUTOMATIC FLYER:", matchId, error);
    }
  }
}
