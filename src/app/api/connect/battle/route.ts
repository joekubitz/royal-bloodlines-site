import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "Battle messaging is temporarily unavailable during development.",
    },
    {
      status: 403,
      headers: { "Cache-Control": "private, no-store" },
    }
  );
}
