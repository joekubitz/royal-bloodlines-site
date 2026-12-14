import { createHmac } from "node:crypto";

export async function sendAssistantNotification(text: string) {
  const webhook = process.env.LARK_AI_ASSISTANT_WEBHOOK_URL;
  const secret = process.env.LARK_AI_ASSISTANT_SIGNING_SECRET;

  if (!webhook || !secret) {
    throw new Error("Lark configuration missing");
  }

  const url = new URL(webhook);

  if (
    url.protocol !== "https:" ||
    url.hostname !== "open.larksuite.com" ||
    !url.pathname.startsWith("/open-apis/bot/v2/hook/")
  ) {
    throw new Error("Invalid webhook configuration");
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();

  const sign = createHmac(
    "sha256",
    `${timestamp}\n${secret}`
  ).update("").digest("base64");

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      timestamp,
      sign,
      msg_type: "text",
      content: { text },
    }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });

  const result = await response.json();

  if (
    !response.ok ||
    (result.code ?? result.StatusCode) !== 0
  ) {
    throw new Error("Lark rejected notification");
  }
}
