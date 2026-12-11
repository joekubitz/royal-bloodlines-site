import "server-only";
import { createAdminClient } from "@/app/supabase/admin";
import { sendApplePush } from "@/app/lib/apns";
import { sendAndroidPush } from "@/app/lib/fcm";

type PushInput = Parameters<typeof sendApplePush>[0];

export async function sendMobilePush(
  platform: string,
  input: PushInput
) {
  if (platform === "android") {
    if (process.env.ROYALS_ANDROID_PUSH_ENABLED !== "true") {
      throw new Error("Android push is disabled.");
    }

    const result = await sendAndroidPush({
      token: input.token,
      title: "Royals Bloodline",
      body: "You have a new update.",
      type: input.type ?? "notification",
      href: input.href,
    });

    if (result.invalidToken) {
      const db = createAdminClient();

      const { error } = await db
        .from("push_device_tokens")
        .update({
          enabled: false,
          updated_at: new Date().toISOString(),
        })
        .eq("platform", "android")
        .eq("token", input.token);

      if (error) throw error;
    }

    return {
      success: result.success,
      apnsId: null,
      invalidToken: result.invalidToken,
    };
  }

  if (platform !== "ios") {
    throw new Error("Unsupported device platform.");
  }

  const result = await sendApplePush(input);

  return {
    success: result.success,
    apnsId: result.apnsId,
    invalidToken: false,
  };
}
