import "server-only";

import { createAdminClient } from "@/app/supabase/admin";

export async function processNewCreatorImports() {
  const db = createAdminClient();

  const summary = {
    importsProcessed: 0,
    creatorsScanned: 0,
    newCreators: 0,
    managerTransfers: 0,
    failed: 0,
  };

  const { data: settings, error: settingsError } =
    await db
      .from("lark_integration_settings")
      .select("enabled, configuration")
      .eq("feature_key", "new_creator_alerts")
      .single();

  if (settingsError) throw settingsError;
  if (!settings.enabled) return summary;

  const { data: imports, error: importError } =
    await db
      .from("backstage_imports")
      .select("id, imported_at, creator_count")
      .eq("is_monthly_snapshot", false)
      .order("imported_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(50);

  if (importError) throw importError;
  if (!imports?.length) return summary;

  const { data: runs, error: runError } =
    await db
      .from("lark_creator_import_runs")
      .select("*")
      .in("import_id", imports.map(row => row.id));

  if (runError) throw runError;

  const existing = new Map(
    (runs ?? []).map(run => [run.import_id, run])
  );

  const chronological = [...imports].reverse();

  for (const imported of chronological.slice()) {
    if (summary.importsProcessed >= 3) break;

    const previous = existing.get(imported.id);

    if (
      previous &&
      ["processed", "skipped"].includes(previous.status)
    ) {
      continue;
    }

    if (previous?.status === "failed") break;

    if (
      previous?.next_attempt_at &&
      new Date(previous.next_attempt_at).getTime() > Date.now()
    ) {
      break;
    }

    if (previous?.status === "processing") {
      const started = new Date(
        previous.processing_started_at ?? 0
      ).getTime();

      if (Date.now() - started < 10 * 60 * 1000) {
        break;
      }
    }

    const attempts = Number(previous?.attempts ?? 0);

    if (attempts >= 3) {
      const { error } = await db
        .from("lark_creator_import_runs")
        .update({
          status: "failed",
          processing_started_at: null,
          last_error: "Maximum processing attempts reached.",
        })
        .eq("import_id", imported.id);

      if (error) throw error;
      break;
    }

    const { error: claimError } = await db
      .from("lark_creator_import_runs")
      .upsert({
        import_id: imported.id,
        status: "processing",
        attempts: attempts + 1,
        processing_started_at: new Date().toISOString(),
        last_error: null,
      }, {
        onConflict: "import_id",
      });

    if (claimError) throw claimError;

    try {
      const { count: actualCount, error: validationError } =
        await db
          .from("backstage_creator_stats")
          .select("id", { count: "exact", head: true })
          .eq("import_id", imported.id);

      if (validationError) throw validationError;

      if (
        !actualCount ||
        actualCount !== Number(imported.creator_count)
      ) {
        throw new Error("Backstage import is incomplete.");
      }

      const { error: detectionError } = await db.rpc(
        "detect_lark_creator_changes",
        {
          p_import_id: imported.id,
        }
      );

      if (detectionError) throw detectionError;

      // Count persisted events so retries retain accurate totals.
      const { data: events, error: eventError } =
        await db
          .from("lark_new_creator_events")
          .select("event_type")
          .eq("import_id", imported.id)
          .limit(1000);

      if (eventError) throw eventError;

      if ((events?.length ?? 0) >= 1000) {
        throw new Error("Creator event count requires pagination.");
      }

      const newCreators = (events ?? []).filter(
        event => event.event_type === "new_creator"
      ).length;

      const transfers = (events ?? []).filter(
        event => event.event_type === "manager_transfer"
      ).length;

      const { count, error: countError } = await db
        .from("backstage_creator_stats")
        .select("id", {
          count: "exact",
          head: true,
        })
        .eq("import_id", imported.id);

      if (countError) throw countError;

      const { error: updateError } = await db
        .from("lark_creator_import_runs")
        .update({
          status: "processed",
          creator_count: count ?? 0,
          new_creator_count: newCreators,
          transfer_count: transfers,
          processing_started_at: null,
          processed_at: new Date().toISOString(),
          last_error: null,
        })
        .eq("import_id", imported.id);

      if (updateError) throw updateError;

      summary.importsProcessed++;
      summary.creatorsScanned += count ?? 0;
      summary.newCreators += newCreators;
      summary.managerTransfers += transfers;

    } catch (error) {
      summary.failed++;

      const { error: retryError } = await db
        .from("lark_creator_import_runs")
        .update({
          status: attempts + 1 >= 3
            ? "failed"
            : "pending",
          processing_started_at: null,
          next_attempt_at: new Date(
            Date.now() + (attempts + 1) * 5 * 60000
          ).toISOString(),
          last_error: "Creator import processing failed.",
        })
        .eq("import_id", imported.id);

      if (retryError) throw retryError;

      console.error(
        "LARK CREATOR IMPORT ERROR:",
        imported.id,
        error
      );

      // Preserve chronological processing.
      break;
    }
  }

  return summary;
}
