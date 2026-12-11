import { after, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getFlyerAccess } from "@/app/lib/flyers/auth";
import { normalizeFlyerImage } from "@/app/lib/flyers/images";
import { automaticallyGenerateFlyers } from "@/app/lib/flyers/automatic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" }
  });
}

type Profile = {
  user_id: string;
  tiktok_username: string | null;
  display_name: string | null;
  agency_name: string | null;
  agent_user_id: string | null;
};

export async function GET(request: Request) {
  try {
    const access = await getFlyerAccess(request);

    if (!access || !["admin", "agent"].includes(access.role.role)) {
      return respond({ error: "Management access required." }, 403);
    }

    const { db, user, role } = access;
    const profiles: Profile[] = [];

    for (let offset = 0; ; offset += 500) {
      let query = db.from("crownlink_profiles")
        .select("user_id,tiktok_username,display_name,agency_name,agent_user_id")
        .order("user_id")
        .range(offset, offset + 499);

      if (role.role === "agent") {
        query = query.eq("agent_user_id", user.id);
      }

      const { data, error } = await query;
      if (error) throw error;
      profiles.push(...(data ?? []));
      if (!data || data.length < 500) break;
    }

    const creators = [];

    for (let offset = 0; offset < profiles.length; offset += 100) {
      const group = profiles.slice(offset, offset + 100);
      const ids = group.map(p => p.user_id);

      const [roles, pictures] = await Promise.all([
        db.from("user_roles")
          .select("user_id")
          .eq("role", "creator")
          .eq("status", "active")
          .in("user_id", ids),
        db.from("crownlink_flyer_photos")
          .select("user_id,storage_path,updated_at")
          .in("user_id", ids)
      ]);

      if (roles.error) throw roles.error;
      if (pictures.error) throw pictures.error;

      const active = new Set(
        (roles.data ?? []).map(r => r.user_id)
      );

      const photos = new Map(
        (pictures.data ?? []).map(p => [p.user_id, p])
      );

      for (const profile of group) {
        if (!active.has(profile.user_id)) continue;

        const photo = photos.get(profile.user_id);

        creators.push({
          userId: profile.user_id,
          username: profile.tiktok_username,
          displayName: profile.display_name,
          agency: profile.agency_name || "Unassigned",
          hasPicture: Boolean(photo),
          updatedAt: photo?.updated_at ?? null
        });
      }
    }

    return respond({ creators });
  } catch (error) {
    console.error("PICTURE MANAGER GET:", error);
    return respond({ error: "Unable to load creators." }, 500);
  }
}

async function authorizedCreator(
  request: Request,
  creatorId: string
) {
  const access = await getFlyerAccess(request);

  if (!access || !["admin", "agent"].includes(access.role.role)) {
    return null;
  }

  if (!/^[0-9a-f-]{36}$/i.test(creatorId)) return null;

  const { db, user, role } = access;

  const [profile, creatorRole] = await Promise.all([
    db.from("crownlink_profiles")
      .select("user_id,agent_user_id")
      .eq("user_id", creatorId)
      .maybeSingle(),
    db.from("user_roles")
      .select("role,status")
      .eq("user_id", creatorId)
      .maybeSingle()
  ]);

  if (profile.error || creatorRole.error) return null;
  if (!profile.data) return null;

  if (
    creatorRole.data?.role !== "creator" ||
    creatorRole.data.status !== "active"
  ) return null;

  if (
    role.role === "agent" &&
    profile.data.agent_user_id !== user.id
  ) return null;

  return access;
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const creatorId = String(form.get("creatorId") ?? "");
    const access = await authorizedCreator(request, creatorId);

    if (!access) {
      return respond({ error: "Creator access denied." }, 403);
    }

    const { db, user } = access;

    if (form.get("action") === "preview") {
      const { data, error } = await db
        .from("crownlink_flyer_photos")
        .select("storage_path")
        .eq("user_id", creatorId)
        .maybeSingle();

      if (error) throw error;
      if (!data) return respond({ photo: null });

      const signed = await db.storage
        .from("battle-photos")
        .createSignedUrl(data.storage_path, 300);

      if (signed.error) throw signed.error;

      return respond({ photo: signed.data.signedUrl });
    }

    const file = form.get("photo");

    if (!(file instanceof File)) {
      return respond({ error: "Select a picture." }, 400);
    }

    let image: Buffer;

    try {
      image = await normalizeFlyerImage(file, 1600);
    } catch {
      return respond({
        error: "Choose a valid JPG, PNG or WebP under 4 MB."
      }, 400);
    }

    const path = `${creatorId}/${randomUUID()}.png`;
    const bucket = db.storage.from("battle-photos");

    const upload = await bucket.upload(path, image, {
      contentType: "image/png",
      cacheControl: "3600",
      upsert: false
    });

    if (upload.error) throw upload.error;

    const saved = await db.from("crownlink_flyer_photos")
      .upsert({
        user_id: creatorId,
        storage_path: path,
        updated_by: user.id,
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });

    if (saved.error) {
      await bucket.remove([path]);
      throw saved.error;
    }

    after(async () => {
      try {
        const { data, error } = await db
          .from("crownlink_matches")
          .select("id")
          .eq("status", "approved")
          .or(
            `creator_one_id.eq.${creatorId},creator_two_id.eq.${creatorId}`
          );

        if (error) throw error;

        await automaticallyGenerateFlyers(
          (data ?? []).map(match => match.id)
        );
      } catch (error) {
        console.error("MANAGED PICTURE REFRESH:", error);
      }
    });

    return respond({ success: true });
  } catch (error) {
    console.error("PICTURE MANAGER POST:", error);
    return respond({ error: "Unable to save battle picture." }, 500);
  }
}
