import "server-only";
import * as XLSX from "xlsx";
import { createHash } from "node:crypto";
import { parseReportPeriod } from "@/lib/agent-challenges/periods";

const HEADERS = [
  "Data period",
  "Creator ID",
  "Creator's username",
  "Creator Network manager",
  "Days since joining",
  "Diamonds",
  "LIVE duration",
  "Valid go LIVE days",
  "Matches",
  "Diamonds from matches",
  "Diamonds last month",
  "LIVE duration (hours) last month",
  "Valid go LIVE days last month"
] as const;

function text(value: unknown) {
  return String(value ?? "").trim();
}

function normalize(value: unknown) {
  return text(value).toLowerCase().replace(/\s+/g, " ");
}

function numberValue(
  value: unknown,
  label: string,
  integer = false
) {
  const original = text(value);

  if (
    original.includes(",") &&
    !/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(original)
  ) {
    throw new Error(`Invalid ${label}`);
  }

  const raw = original.replace(/,/g, "");

  if (!/^\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid ${label}`);
  }

  const result = Number(raw);

  if (
    !Number.isFinite(result) ||
    result < 0 ||
    result > Number.MAX_SAFE_INTEGER ||
    (integer && !Number.isSafeInteger(result))
  ) {
    throw new Error(`Invalid ${label}`);
  }

  return result;
}

function duration(value: unknown, label: string) {
  const raw = text(value).toLowerCase();

  if (/^\d+(\.\d+)?$/.test(raw)) {
    return numberValue(raw, label);
  }

  const match = raw.match(
    /^(?:(\d+)\s*h\s*)?(?:(\d+)\s*m\s*)?(?:(\d+)\s*s\s*)?$/
  );

  if (!match || !raw || !match.slice(1).some(Boolean)) {
    throw new Error(`Invalid ${label}`);
  }

  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);

  const result = hours + minutes / 60 + seconds / 3600;

  if (
    !Number.isFinite(result) ||
    result > Number.MAX_SAFE_INTEGER ||
    minutes >= 60 ||
    seconds >= 60
  ) {
    throw new Error(`Invalid ${label}`);
  }

  return result;
}

export function validateBackstageWorkbook(buffer: Buffer) {
  if (!buffer.length || buffer.length > 4_000_000) {
    throw new Error("Invalid spreadsheet size");
  }

  const workbook = XLSX.read(buffer, {
    type: "buffer",
    nodim: true
  });

  const sheet = workbook.Sheets[workbook.SheetNames[0]];

  if (!sheet || !sheet["!ref"]) {
    throw new Error("No readable worksheet");
  }

  const range = XLSX.utils.decode_range(sheet["!ref"]);

  if (range.e.r > 10000 || range.e.c > 100) {
    throw new Error("Spreadsheet exceeds validation limits");
  }

  for (const [address, cell] of Object.entries(sheet)) {
    if (address.startsWith("!")) continue;

    if (cell && typeof cell === "object") {
      if (cell.f || cell.t === "e") {
        throw new Error("Spreadsheet contains formulas or error cells");
      }
    }
  }

  const source = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: "",
    blankrows: false
  });

  if (source.length < 2) {
    throw new Error("No creator records found");
  }

  const headers = source[0].map(normalize);

  const indexes = HEADERS.map(header => {
    const matches = headers
      .map((value, index) =>
        value === normalize(header) ? index : -1
      )
      .filter(index => index !== -1);

    if (matches.length !== 1) {
      throw new Error(`Missing or duplicate column: ${header}`);
    }

    return matches[0];
  });

  const seen = new Set<string>();
  let dataPeriod = "";
  let excludedRecords = 0;
  let historicalMissing = 0;
  let missingManagers = 0;

  const rows = [];

  for (const sourceRow of source.slice(1)) {
    const get = (index: number) =>
      sourceRow[indexes[index]];

    const period = parseReportPeriod(get(0));

    if (!period) {
      throw new Error("Invalid reporting period");
    }

    const normalizedPeriod =
      `${period.start} ~ ${period.end}`;

    if (dataPeriod && dataPeriod !== normalizedPeriod) {
      throw new Error("Inconsistent reporting periods");
    }

    dataPeriod = normalizedPeriod;

    const creatorId = text(get(1));

    if (
      typeof get(1) !== "string" ||
      !/^\d{19}$/.test(creatorId)
    ) {
      throw new Error("Invalid or potentially rounded creator ID");
    }

    if (seen.has(creatorId)) {
      throw new Error("Duplicate creator ID detected");
    }

    seen.add(creatorId);

    const username = text(get(2)).replace(/^@/, "");
    const manager = text(get(3)) || null;

    const historical = (
      index: number,
      label: string,
      isDuration = false
    ) => {
      const value = get(index);

      if (["", "-", "—"].includes(text(value))) {
        historicalMissing++;
        return 0;
      }

      return isDuration
        ? duration(value, label)
        : numberValue(value, label, true);
    };

    const row = {
      creator_id: creatorId,
      username,
      manager,
      days_since_joining:
        numberValue(get(4), "days since joining", true),
      diamonds:
        numberValue(get(5), "diamonds", true),
      live_duration:
        duration(get(6), "LIVE duration"),
      live_days:
        numberValue(get(7), "LIVE days", true),
      matches:
        numberValue(get(8), "matches", true),
      diamonds_from_matches:
        numberValue(get(9), "match diamonds", true),
      last_month_diamonds:
        historical(10, "previous month diamonds"),
      last_month_hours:
        historical(11, "previous month hours", true),
      last_month_days:
        historical(12, "previous month days")
    };

    if (
      row.days_since_joining > 2147483647 ||
      row.matches > 2147483647
    ) {
      throw new Error("Creator metrics exceed database limits");
    }

    if (!username) {
      excludedRecords++;
      continue;
    }

    if (!manager) missingManagers++;

    rows.push(row);
  }

  if (!rows.length) {
    throw new Error("No eligible creator records");
  }

  rows.sort((a, b) =>
    a.creator_id.localeCompare(b.creator_id)
  );

  const warnings: string[] = [];
  const warningCodes: string[] = [];

  if (excludedRecords) {
    warningCodes.push("MISSING_USERNAMES");
    warnings.push(
      `${excludedRecords} records missing usernames`
    );
  }

  if (historicalMissing) {
    warningCodes.push("MISSING_HISTORICAL_METRICS");
    warnings.push(
      `${historicalMissing} unavailable historical metric cells`
    );
  }

  if (missingManagers) {
    warningCodes.push("MISSING_MANAGERS");
    warnings.push(
      `${missingManagers} eligible creators missing managers`
    );
  }

  const totalDiamonds = rows.reduce(
    (sum, row) => sum + row.diamonds, 0
  );

  if (!Number.isSafeInteger(totalDiamonds)) {
    throw new Error("Diamond total exceeds safe numeric limits");
  }

  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ dataPeriod, rows }))
    .digest("hex");

  return {
    dataPeriod,
    rows,
    totalRecords: seen.size,
    eligibleRecords: rows.length,
    excludedRecords,
    totalDiamonds,
    totalLiveHours: rows.reduce(
      (sum, row) => sum + row.live_duration, 0
    ),
    fingerprint,
    warnings,
    warningCodes,
    requiresReview: warnings.length > 0
  };
}
