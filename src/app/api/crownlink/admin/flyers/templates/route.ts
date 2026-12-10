import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getFlyerAccess } from "@/app/lib/flyers/auth";
import { normalizeFlyerImage } from "@/app/lib/flyers/images";
import { validateFlyerLayout } from "@/app/lib/flyers/flyer-layout";

export const runtime = "nodejs";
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

    const { data, error } = await access.db
      .from("crownlink_flyer_templates")
      .select("*")
      .neq("status", "archived")
      .order("updated_at", { ascending: false });

    if (error) throw error;

    const templates = await Promise.all(
      (data ?? []).map(async template => {
        const signed = await access.db.storage
          .from("battle-flyers")
          .createSignedUrl(template.background_path, 900);

        return {
          ...template,
          background_url: signed.data?.signedUrl ?? null
        };
      })
    );

    return respond({ success: true, templates });
  } catch (error) {
    console.error("FLYER TEMPLATE LOAD:", error);
    return respond({ error: "Unable to load templates." }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const access = await getFlyerAccess(request);

    if (!access || access.role.role !== "admin") {
      return respond({ error: "Admin access required." }, 403);
    }

    const form = await request.formData();

    const name = String(form.get("name") ?? "").trim().slice(0, 120);
    const theme = String(form.get("theme") ?? "").trim().slice(0, 120);
    const existingId = String(form.get("id") ?? "").trim();
    const status = form.get("status") === "published"
      ? "published" : "draft";

    const background = form.get("background");

    if (!name) {
      return respond({ error: "Enter a template name." }, 400);
    }

    let layout;

    try {
      layout = validateFlyerLayout(
        JSON.parse(String(form.get("layout")))
      );
    } catch {
      return respond({ error: "Invalid template layout." }, 400);
    }

    let existing = null;

    if (existingId) {
      const result = await access.db
        .from("crownlink_flyer_templates")
        .select("*")
        .eq("id", existingId)
        .maybeSingle();

      if (result.error) throw result.error;

      if (!result.data) {
        return respond({ error: "Template not found." }, 404);
      }

      existing = result.data;
    }

    const id = existing?.id ?? randomUUID();

    let backgroundPath = existing?.background_path ?? "";
    let uploadedPath = "";

    if (background instanceof File && background.size > 0) {
      const image = await normalizeFlyerImage(background, 1080);

      uploadedPath = `templates/${id}/${randomUUID()}.png`;

      const upload = await access.db.storage
        .from("battle-flyers")
        .upload(uploadedPath, image, {
          contentType: "image/png",
          upsert: false
        });

      if (upload.error) throw upload.error;

      backgroundPath = uploadedPath;
    }

    if (!backgroundPath) {
      return respond({ error: "Upload background artwork." }, 400);
    }

    const record = {
      id,
      name,
      theme,
      background_path: backgroundPath,
      width: 1080,
      height: 1080,
      layout,
      status,
      source: existing?.source ?? "upload",
      created_by: existing?.created_by ?? access.user.id,
      updated_at: new Date().toISOString()
    };

    const { data, error } = await access.db
      .from("crownlink_flyer_templates")
      .upsert(record, { onConflict: "id" })
      .select("*")
      .single();

    if (error) {
      if (uploadedPath) {
        await access.db.storage
          .from("battle-flyers")
          .remove([uploadedPath]);
      }

      throw error;
    }

    return respond({ success: true, template: data });
  } catch (error) {
    console.error("FLYER TEMPLATE SAVE:", error);
    return respond({ error: "Unable to save template." }, 500);
  }
}
