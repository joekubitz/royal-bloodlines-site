import { finalizeChallenge } from "@/lib/agent-challenges/finalize";
import {
  ROYAL_GRIND_PRIZES,
  validatePrizes,
  encodePrizes,
} from "@/lib/agent-challenges/prizes";
import {
  validateChallengePeriods,
} from "@/lib/agent-challenges/periods";
import { resolveChallengeRules } from "@/lib/agent-challenges/rules";
import { NextResponse } from "next/server";
import { createClient } from "@/app/supabase/server";
import { createAdminClient } from "@/app/supabase/admin";
import { ROYAL_GRIND_RULES } from "@/lib/agent-challenges/scoring";
import { calculateChallengePreview } from "@/lib/agent-challenges/backstage";

export const dynamic = "force-dynamic";

async function getAdmin() {
  const supabase = await createClient();

  const { data: { user } } =
    await supabase.auth.getUser();

  if (!user) return null;

  const { data, error } = await supabase
    .from("user_roles")
    .select("role,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    error ||
    data?.role !== "admin" ||
    data?.status !== "active"
  ) return null;

  return user;
}

export async function GET() {
  const user = await getAdmin();

  if (!user) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403 }
    );
  }

  const db = createAdminClient();

  const { data, error } = await db
    .from("analytics_challenges")
    .select("*")
    .order("start_date", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    challenges: data ?? [],
  });
}

export async function POST(request: Request) {
  const user = await getAdmin();

  if (!user) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403 }
    );
  }

  const db = createAdminClient();

  try {
    const body = await request.json();

    if (body.action === "create") {
      const name = String(body.name ?? "").trim();
      const month = String(body.month ?? "");

      if (
        !name ||
        name.length > 120 ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)
      ) {
        throw new Error(
          "Enter a valid challenge name and month."
        );
      }

      const [year, monthNumber] =
        month.split("-").map(Number);

      if (year < 2020 || year > 2100) {
        throw new Error("Invalid challenge year.");
      }


      const customRules = body.scoringRules ?? ROYAL_GRIND_RULES;

      const rules = resolveChallengeRules(
        customRules,
        Number(
          customRules.minimumRecruits ??
          ROYAL_GRIND_RULES.minimumRecruits
        ),
        Number(
          customRules.minimumDiamonds ??
          ROYAL_GRIND_RULES.minimumDiamonds
        )
      );

      const startDate = month + "-01";

      const endDate = new Date(
        Date.UTC(year, monthNumber, 0)
      ).toISOString().slice(0, 10);

      const { data, error } = await db
        .from("analytics_challenges")
        .insert({
          name,
          description:
            "Monthly Royal Grind agent competition.",
          start_date: startDate,
          end_date: endDate,
          status: "active",
          minimum_recruits:
            rules.minimumRecruits,
          minimum_diamonds:
            rules.minimumDiamonds,
          scoring_rules: rules,
          prizes: encodePrizes(
            validatePrizes(
              body.prizes ?? ROYAL_GRIND_PRIZES
            )
          ),
          agent_visibility: false,
          created_by: user.id,
        })
        .select()
        .single();

      if (error) throw new Error(error.message);

      return NextResponse.json({
        challenge: data,
      });
    }

    if (body.action === "reviewRecruit") {
      const challengeId = String(
        body.challengeId ?? ""
      );

      const status = String(body.status ?? "");

      if (!["verified", "excluded", "pending"].includes(status)) {
        throw new Error(
          "Invalid recruitment status."
        );
      }

      const { data: challenge, error } = await db
        .from("analytics_challenges")
        .select("*")
        .eq("id", challengeId)
        .single();

      if (error || !challenge) {
        throw new Error("Challenge not found.");
      }

      if (challenge.status !== "active") {
        throw new Error(
          "Only active challenges can be modified."
        );
      }

      const preview = await calculateChallengePreview(
        String(body.currentImportId ?? ""),
        String(body.baselineImportId ?? ""),
        challengeId,
        resolveChallengeRules(
          challenge.scoring_rules,
          Number(challenge.minimum_recruits),
          Number(challenge.minimum_diamonds)
        )
      );

      validateChallengePeriods(
        challenge,
        preview.currentImport.data_period,
        preview.baselineImport.data_period
      );

      const expectedBaseline = new Date(
        Date.UTC(
          Number(challenge.start_date.slice(0, 4)),
          Number(challenge.start_date.slice(5, 7)) - 2,
          1
        )
      ).toISOString().slice(0, 7);

      if (
        String(
          preview.baselineImport.snapshot_month ?? ""
        ).slice(0, 7) !== expectedBaseline
      ) {
        throw new Error(
          "Select the correct previous-month baseline."
        );
      }

      const candidate =
        preview.recruitmentCandidates.find(
          (row) =>
            row.creatorId === body.creatorId &&
            row.managerKey === body.managerKey
        );

      if (!candidate) {
        throw new Error(
          "Recruitment candidate not found."
        );
      }

      if (
        candidate.previousManager &&
        candidate.previousManager.trim()
      ) {
        throw new Error(
          "Transferred creators are automatically excluded from recruitment."
        );
      }


      const joinedDate = String(
        body.joinedDate ?? ""
      );

      if (
        status === "verified" &&
        (
          !/^\d{4}-\d{2}-\d{2}$/.test(joinedDate) ||
          !Number.isFinite(Date.parse(joinedDate)) ||
          new Date(joinedDate).toISOString().slice(0, 10) !== joinedDate ||
          joinedDate < challenge.start_date ||
          joinedDate > challenge.end_date
        )
      ) {
        throw new Error(
          "Enter a confirmed team joining date within the challenge month."
        );
      }

      const { error: saveError } = await db
        .from("analytics_challenge_recruits")
        .upsert({
          challenge_id: challengeId,
          creator_id: candidate.creatorId,
          username: candidate.username,
          manager_key: candidate.managerKey,
          joined_team_date:
            status === "verified"
              ? joinedDate
              : null,
          verification_status: status,
          source: "admin_review",
          verified_by: user.id,
          verified_at: new Date().toISOString(),
          notes: candidate.reason,
        }, {
          onConflict:
            "challenge_id,creator_id,manager_key",
        });

      if (saveError) {
        throw new Error(saveError.message);
      }

      return NextResponse.json({
        success: true,
      });
    }


    if (body.action === "adjustPoints") {
      const challengeId = String(body.challengeId ?? "");
      const managerKey = String(body.managerKey ?? "")
        .trim().toLowerCase();

      const reason = String(body.reason ?? "").trim();
      const points = Number(body.points);

      if (
        !managerKey ||
        !Number.isSafeInteger(points) ||
        points === 0 ||
        Math.abs(points) > 100000 ||
        !reason ||
        reason.length > 500
      ) {
        throw new Error(
          "Enter valid points and an adjustment reason."
        );
      }

      const { data: challenge, error } = await db
        .from("analytics_challenges")
        .select("*")
        .eq("id", challengeId)
        .single();

      if (
        error ||
        !challenge ||
        challenge.status !== "active"
      ) {
        throw new Error(
          "Select an active challenge."
        );
      }

      const preview = await calculateChallengePreview(
        String(body.currentImportId ?? ""),
        String(body.baselineImportId ?? ""),
        challengeId,
        resolveChallengeRules(
          challenge.scoring_rules,
          Number(challenge.minimum_recruits),
          Number(challenge.minimum_diamonds)
        )
      );

      validateChallengePeriods(
        challenge,
        preview.currentImport.data_period,
        preview.baselineImport.data_period
      );

      const previousMonth = new Date(
        Date.UTC(
          Number(challenge.start_date.slice(0, 4)),
          Number(challenge.start_date.slice(5, 7)) - 2,
          1
        )
      ).toISOString().slice(0, 7);

      if (
        String(preview.baselineImport.snapshot_month ?? "")
          .slice(0, 7) !== previousMonth
      ) {
        throw new Error(
          "Select the correct previous-month baseline."
        );
      }

      if (
        !preview.standings.some(
          (agent) => agent.manager_key === managerKey
        )
      ) {
        throw new Error("Agent not found.");
      }

      const { error: insertError } = await db
        .from("analytics_challenge_adjustments")
        .insert({
          challenge_id: challengeId,
          manager_key: managerKey,
          points,
          reason,
          created_by: user.id,
        });

      if (insertError) {
        throw new Error(insertError.message);
      }

      return NextResponse.json({
        success: true,
      });
    }

    if (body.action === "adjustmentHistory") {
      const { data, error } = await db
        .from("analytics_challenge_adjustments")
        .select("id,manager_key,points,reason,created_at")
        .eq("challenge_id", String(body.challengeId ?? ""))
        .eq("manager_key", String(body.managerKey ?? ""))
        .order("created_at", { ascending: false })
        .limit(500);

      if (error) throw new Error(error.message);

      return NextResponse.json({
        adjustments: data ?? [],
      });
    }


    if (body.action === "finalize") {
      if (body.confirm !== true) {
        throw new Error(
          "Finalization confirmation is required."
        );
      }

      return NextResponse.json(
        await finalizeChallenge(
          String(body.challengeId ?? ""),
          user.id
        )
      );
    }

    if (body.action === "history") {
      const { data, error } = await db
        .from("analytics_challenges")
        .select("id,name,status,finalized_at,final_results")
        .eq("id", String(body.challengeId ?? ""))
        .eq("status", "finalized")
        .single();

      if (error || !data) {
        throw new Error(
          "Finalized challenge not found."
        );
      }

      const awards = await db
        .from("analytics_challenge_awards")
        .select("*")
        .eq("challenge_id", data.id)
        .order("created_at", {
          ascending: true
        });

      if (awards.error) {
        throw new Error(awards.error.message);
      }

      return NextResponse.json({
        challenge: data,
        awards: awards.data ?? [],
      });
    }


    if (
      body.action === "approveAward" ||
      body.action === "markAwardPaid"
    ) {
      if (body.confirm !== true) {
        throw new Error(
          "Award confirmation is required."
        );
      }

      const awardId = String(body.awardId ?? "");

      if (!awardId) {
        throw new Error("Select an award.");
      }

      const { data, error } = await db.rpc(
        "process_challenge_award",
        {
          p_award_id: awardId,
          p_admin_id: user.id,
          p_action:
            body.action === "approveAward"
              ? "approve"
              : "markPaid",
          p_notes: String(body.notes ?? "").trim(),
        }
      );

      if (error) throw new Error(error.message);

      return NextResponse.json(data);
    }

    throw new Error("Unknown action.");
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error
        ? error.message
        : "Challenge operation failed.",
    }, { status: 400 });
  }
}
