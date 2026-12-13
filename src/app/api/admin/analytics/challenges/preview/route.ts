import { saveChallengeStandings } from "@/lib/agent-challenges/standings";
import {
  selectChallengeImports,
  validateChallengePeriods,
} from "@/lib/agent-challenges/periods";
import { resolveChallengeRules } from "@/lib/agent-challenges/rules";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";
import { createClient } from "@/app/supabase/server";
import {
  calculateChallengePreview,
  getChallengeImports,
} from "@/lib/agent-challenges/backstage";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const supabase = await createClient();

  const { data: { user } } =
    await supabase.auth.getUser();

  if (!user) return false;

  const { data, error } = await supabase
    .from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    !error &&
    data?.role === "admin" &&
    data?.status === "active"
  );
}

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403 }
    );
  }

  try {
    return NextResponse.json({
      imports: await getChallengeImports(),
    });
  } catch (error) {
    console.error("Challenge imports:", error);

    return NextResponse.json(
      { error: "Unable to load imports." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();

    const challengeId = String(body.challengeId ?? "");

    const db = createAdminClient();

    const { data: challenge, error } = await db
      .from("analytics_challenges")
      .select("*")
      .eq("id", challengeId)
      .single();

    if (error || !challenge || challenge.status !== "active") {
      throw new Error("Select an active challenge.");
    }

    const imports = body.automatic === true
      ? await selectChallengeImports(challenge)
      : {
          currentImportId: String(body.currentImportId ?? ""),
          baselineImportId: String(body.baselineImportId ?? ""),
        };

    const result = await calculateChallengePreview(
      imports.currentImportId,
      imports.baselineImportId,
      challengeId,
      resolveChallengeRules(
        challenge.scoring_rules,
        Number(challenge.minimum_recruits),
        Number(challenge.minimum_diamonds)
      )
    );

    const previousMonth = new Date(
      Date.UTC(
        Number(challenge.start_date.slice(0, 4)),
        Number(challenge.start_date.slice(5, 7)) - 2,
        1
      )
    ).toISOString().slice(0, 7);

    if (
      String(result.baselineImport.snapshot_month ?? "")
        .slice(0, 7) !== previousMonth
    ) {
      throw new Error(
        "The baseline must be the previous calendar month."
      );
    }

    validateChallengePeriods(
      challenge,
      result.currentImport.data_period,
      result.baselineImport.data_period
    );

    if (body.automatic === true) {
      await saveChallengeStandings(
        challengeId,
        result
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Challenge preview:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to calculate standings.",
      },
      { status: 400 }
    );
  }
}
