import "server-only";

async function browserUseGet(path: string) {
  const key = process.env.BROWSER_USE_API_KEY;

  if (!key) {
    throw new Error("Browser Use API key not configured");
  }

  const response = await fetch(
    `https://api.browser-use.com/api/${path}`,
    {
      headers: {
        "X-Browser-Use-API-Key": key,
        Accept: "application/json",
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!response.ok) {
    throw new Error(`Browser Use HTTP ${response.status}`);
  }

  return response.json();
}

export async function getBrowserUseOverview() {
  const [billing, execution] = await Promise.allSettled([
    browserUseGet("v3/billing/account"),
    browserUseGet("v4/runs?limit=20"),
  ]);

  const account =
    billing.status === "fulfilled" ? billing.value : null;

  const data =
    execution.status === "fulfilled" ? execution.value : null;

  const runs = Array.isArray(data?.runs)
    ? data.runs.map((run: any) => ({
        id: String(run.id),
        model: String(run.model ?? "Unknown"),
        status: String(run.status ?? "unknown"),
        cost: Number(run.totalCostUsd ?? 0),
        createdAt: String(run.createdAt),
      }))
    : [];

  return {
    billingConnected: billing.status === "fulfilled",
    runsConnected: execution.status === "fulfilled",
    balance:
      typeof account?.totalCreditsBalanceUsd === "number"
        ? account.totalCreditsBalanceUsd
        : null,
    activeSessions: account?.activeSessionCount ?? null,
    sessionLimit: account?.concurrentSessionLimit ?? null,
    runs: runs as {
      id: string;
      model: string;
      status: string;
      cost: number;
      createdAt: string;
    }[],
  };
}
