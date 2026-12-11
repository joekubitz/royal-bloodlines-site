import "server-only";
import { createHash } from "node:crypto";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

function firebaseApp() {
  const existing = getApps().find(
    app => app.name === "royals-messaging"
  );

  if (existing) return existing;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (!raw) {
    throw new Error("Firebase credentials are not configured.");
  }

  return initializeApp({
    credential: cert(JSON.parse(raw)),
  }, "royals-messaging");
}

export async function sendAndroidPush(input: {
  token: string;
  title: string;
  body: string;
  type: string;
  href?: string | null;
}) {
  try {
    const messageId = await getMessaging(firebaseApp()).send({
      token: input.token,
      data: {
        type: input.type,
        deviceFingerprint: createHash("sha256")
          .update(input.token)
          .digest("hex"),
      },
      android: {
        priority: "high",
        ttl: 300000,
      },
    });

    return {
      success: true,
      messageId,
      invalidToken: false,
    };
  } catch (error) {
    const code = (error as { code?: string }).code;

    return {
      success: false,
      messageId: null,
      invalidToken:
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token",
    };
  }
}
