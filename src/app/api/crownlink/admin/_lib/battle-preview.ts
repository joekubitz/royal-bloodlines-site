import { NextResponse } from "next/server";

export function battlePreviewGuard(
  userId: string,
  eventId: string
) {
  if (process.env.VERCEL_ENV === "production") {
    return null;
  }

  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.BATTLE_TEST_WRITES_ENABLED !== "true" ||
    !process.env.BATTLE_TEST_USER_ID ||
    !process.env.BATTLE_TEST_EVENT_ID ||
    userId !== process.env.BATTLE_TEST_USER_ID ||
    eventId !== process.env.BATTLE_TEST_EVENT_ID
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "Battle management is restricted to the designated test event.",
      },
      { status: 403 }
    );
  }

  return null;
}
