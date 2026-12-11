import { createHash, randomUUID } from "node:crypto";
import { createAdminClient } from "@/app/supabase/admin";
import { loadFlyerMatch, downloadBattlePicture } from "./match-data";
import { renderBattleFlyer } from "./render";
import { validateFlyerLayout } from "./flyer-layout";

export async function generateMatchFlyer(matchId: string) {
  const db = createAdminClient();
  const token = randomUUID();

  const lock = await db.rpc(
    "crownlink_acquire_flyer_lock",
    {
      p_match_id: matchId,
      p_token: token
    }
  );

  if (lock.error) throw lock.error;

  if (!lock.data) {
    throw new Error(
      "This flyer is already being generated. Try again shortly."
    );
  }

  try {
    return await generateUnlockedFlyer(matchId);
  } finally {
    try {
      const released = await db.rpc(
        "crownlink_release_flyer_lock",
        {
          p_match_id: matchId,
          p_token: token
        }
      );

      if (released.error) {
        console.error("FLYER LOCK RELEASE:", released.error);
      }
    } catch (error) {
      console.error("FLYER LOCK RELEASE:", error);
    }
  }
}

async function generateUnlockedFlyer(matchId: string) {
  const db = createAdminClient();
  const battle = await loadFlyerMatch(matchId);

  if (!battle.ready) {
    throw new Error("Both creators need a username and battle picture.");
  }

  const { data: settings, error: settingsError } = await db
    .from("crownlink_flyer_event_settings")
    .select("template_id")
    .eq("event_id", battle.match.event_id)
    .maybeSingle();

  if (settingsError) throw settingsError;

  if (!settings?.template_id) {
    throw new Error("Assign a published template to this event first.");
  }

  const { data: template, error: templateError } = await db
    .from("crownlink_flyer_templates")
    .select("*")
    .eq("id", settings.template_id)
    .eq("status", "published")
    .maybeSingle();

  if (templateError) throw templateError;

  if (!template) {
    throw new Error("The assigned template is not published.");
  }

  const filename = [
    battle.one.username,
    "vs",
    battle.two.username,
    matchId.slice(0, 8)
  ].join("-").replace(/[^a-zA-Z0-9_.-]/g, "") + ".png";


  const fingerprint = createHash("sha256")
    .update(JSON.stringify({
      version: 4,
      matchId,
      templateId: template.id,
      templateUpdatedAt: template.updated_at,
      background: template.background_path,
      layout: template.layout,
      one: battle.one,
      two: battle.two,
      date: battle.date,
      time: battle.time
    }))
    .digest("hex");

  const imagePath =
    `generated/${battle.match.event_id}/${matchId}/${fingerprint}.png`;

  const bucket = db.storage.from("battle-flyers");

  async function trackFlyer(
    status: "generating" | "ready" | "failed",
    generationError: string | null = null
  ) {
    const now = new Date().toISOString();

    const { error } = await db
      .from("crownlink_battle_flyers")
      .upsert({
        match_id: matchId,
        event_id: battle.match.event_id,
        template_id: template.id,
        creator_one_id: battle.one.userId,
        creator_two_id: battle.two.userId,
        creator_one_username: battle.one.username,
        creator_two_username: battle.two.username,
        battle_date: battle.rawDate,
        battle_time: battle.rawTime,
        timezone: "America/New_York",
        image_path: status === "ready" ? imagePath : null,
        status,
        generation_error: generationError,
        generated_at: status === "ready" ? now : null,
        updated_at: now
      }, { onConflict: "match_id" });

    if (error) {
      console.error("FLYER TRACKING:", error);
    }
  }


  // Reuse the current flyer if it already exists.
  const cached = await bucket.download(imagePath);

  if (!cached.error && cached.data) {
    await trackFlyer("ready");
    return {
      png: Buffer.from(await cached.data.arrayBuffer()),
      filename
    };
  }


  await trackFlyer("generating");

  try {
  const [background, photoOne, photoTwo] = await Promise.all([
    db.storage.from("battle-flyers")
      .download(template.background_path),
    downloadBattlePicture(battle.one.photoPath!),
    downloadBattlePicture(battle.two.photoPath!)
  ]);

  if (background.error || !background.data) {
    throw new Error("Unable to load template artwork.");
  }

  const png = await renderBattleFlyer({
    background: Buffer.from(await background.data.arrayBuffer()),
    photoOne,
    photoTwo,
    usernameOne: battle.one.username,
    usernameTwo: battle.two.username,
    date: battle.date,
    time: battle.time,
    layout: validateFlyerLayout(template.layout)
  });


  // Store the rendered image in private storage.
  const upload = await bucket.upload(imagePath, png, {
    contentType: "image/png",
    cacheControl: "3600",
    upsert: true
  });


  if (upload.error) {
    throw new Error("Unable to store generated flyer.");
  }

  await trackFlyer("ready");

  return { png, filename };

  } catch (error) {
    await trackFlyer(
      "failed",
      error instanceof Error
        ? error.message
        : "Flyer generation failed."
    );
    throw error;
  }
}
