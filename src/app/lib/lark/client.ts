const LARK_API = "https://open.larksuite.com/open-apis";

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

export async function getLarkToken(): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  const appId = process.env.LARK_APP_ID;
  const appSecret = process.env.LARK_APP_SECRET;

  if (!appId || !appSecret) {
    throw new Error("Lark credentials are not configured.");
  }

  const response = await fetch(
    `${LARK_API}/auth/v3/tenant_access_token/internal`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        app_id: appId,
        app_secret: appSecret,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    }
  );

  const data = await response.json();

  if (!response.ok || data.code !== 0 ||
      !data.tenant_access_token) {
    throw new Error(
      `Lark authentication failed (${data.code ?? response.status}).`
    );
  }

  const token: string = data.tenant_access_token;

  cachedToken = token;
  tokenExpiresAt =
    Date.now() + Math.max(0, (data.expire - 300) * 1000);

  return token;
}

export async function sendLarkMessage({
  receiveId,
  receiveIdType,
  text,
  dedupeKey,
}: {
  receiveId: string;
  receiveIdType: "open_id" | "user_id" | "chat_id";
  text: string;
  dedupeKey?: string;
}) {
  const token = await getLarkToken();

  const response = await fetch(
    `${LARK_API}/im/v1/messages?receive_id_type=${receiveIdType}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        receive_id: receiveId,
        msg_type: "text",
        content: JSON.stringify({ text }),
        ...(dedupeKey ? { uuid: dedupeKey } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    }
  );

  const data = await response.json();

  if (!response.ok || data.code !== 0) {
    throw new Error(
      `Lark message failed (${data.code ?? response.status}).`
    );
  }

  return {
    success: true,
    messageId: data.data?.message_id,
  };
}

export async function lookupLarkUserByEmail(
  email: string
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();

  if (
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    throw new Error("Invalid Lark email address.");
  }

  const token = await getLarkToken();

  const response = await fetch(
    `${LARK_API}/contact/v3/users/batch_get_id?user_id_type=open_id`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        emails: [normalizedEmail],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    }
  );

  const data = await response.json();

  if (!response.ok || data.code !== 0) {
    throw new Error(
      `Lark user lookup failed (${data.code ?? response.status}).`
    );
  }

  const matches = (data.data?.user_list ?? []).filter(
    (item: {
      email?: string;
      user_id?: string;
    }) =>
      item.email?.toLowerCase() === normalizedEmail &&
      item.user_id?.startsWith("ou_")
  );

  if (matches.length !== 1) {
    throw new Error(
      "No unique accessible Lark account was found for this email."
    );
  }

  return matches[0].user_id;
}

export type LarkGroup = {
  chatId: string;
  name: string;
};

export async function listLarkGroups(): Promise<LarkGroup[]> {
  const token = await getLarkToken();

  const groups = new Map<string, LarkGroup>();
  let pageToken = "";
  const seenTokens = new Set<string>();

  do {
    const params = new URLSearchParams({
      page_size: "100",
    });

    if (pageToken) {
      params.set("page_token", pageToken);
    }

    const response = await fetch(
      `${LARK_API}/im/v1/chats?${params.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const data = await response.json();

    if (!response.ok || data.code !== 0) {
      throw new Error(
        `Lark group lookup failed (${data.code ?? response.status}).`
      );
    }

    for (const item of data.data?.items ?? []) {
      if (
        typeof item.chat_id !== "string" ||
        !item.chat_id.startsWith("oc_")
      ) continue;

      groups.set(item.chat_id, {
        chatId: item.chat_id,
        name: item.name || "Unnamed Group",
      });
    }

    if (!data.data?.has_more) break;

    pageToken = data.data?.page_token ?? "";

    if (!pageToken || seenTokens.has(pageToken)) {
      throw new Error("Invalid Lark pagination response.");
    }

    seenTokens.add(pageToken);

    if (seenTokens.size >= 20) {
      throw new Error("Lark group lookup exceeded its page limit.");
    }
  } while (pageToken);

  return Array.from(groups.values()).sort(
    (a, b) => a.name.localeCompare(b.name)
  );
}
