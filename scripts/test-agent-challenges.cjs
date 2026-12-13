const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync(
  "src/lib/agent-challenges/scoring.ts",
  "utf8"
);

const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const loaded = { exports: {} };

new Function(
  "module",
  "exports",
  "require",
  compiled
)(loaded, loaded.exports, require);

const {
  scoreAgent,
  projectedWinners,
} = loaded.exports;

let passed = 0;

function test(name, run) {
  run();
  passed++;
  console.log("PASS:", name);
}

function creator(id, diamonds, days, hours, recruit) {
  return {
    creatorId: String(id),
    username: "test_creator_" + id,
    diamonds,
    liveDays: days,
    liveHours: hours,
    isNewRecruit: recruit,
  };
}

test("100K recruit milestone does not stack", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 100000, 0, 0, true),
  ], 100000);

  assert.equal(result.calculated_points, 40);
});

test("50K recruit milestone awards 20 plus 10", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 50000, 0, 0, true),
  ], 50000);

  assert.equal(result.calculated_points, 30);
});

test("Recruit below 50K receives recruitment points", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 49999, 0, 0, true),
  ], 49999);

  assert.equal(result.calculated_points, 10);
});

test("Existing creator receives no recruit points", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 100000, 0, 0, false),
  ], 100000);

  assert.equal(result.calculated_points, 0);
});

test("Higher LIVE milestone does not stack", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 0, 23, 80, false),
  ], 0);

  assert.equal(result.calculated_points, 10);
});

test("Lower LIVE milestone awards five points", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 0, 15, 50, false),
  ], 0);

  assert.equal(result.calculated_points, 5);
});

test("Both LIVE requirements must be met", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 0, 15, 49, false),
  ], 0);

  assert.equal(result.calculated_points, 0);
});

test("Team diamond milestone", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 2000000, 0, 0, false),
  ], 2000000);

  assert.equal(result.calculated_points, 20);
});

test("Diamond growth uses completed increments", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 199999, 0, 0, false),
  ], 50000);

  assert.equal(result.calculated_points, 20);
});

test("Negative growth does not deduct points", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 100000, 0, 0, false),
  ], 200000);

  assert.equal(result.calculated_points, 0);
});

test("Missing baseline is not counted as zero", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 500000, 0, 0, false),
  ], null);

  assert.equal(result.diamond_growth, null);
  assert.equal(result.calculated_points, 0);
});

test("Five recruits and 250K diamonds qualifies", () => {
  const creators = Array.from(
    { length: 5 },
    (_, i) => creator(i, 50000, 0, 0, true)
  );

  const result = scoreAgent(
    "Test Agent", creators, 250000
  );

  assert.equal(result.qualified, true);
});

test("Four recruits does not qualify", () => {
  const creators = Array.from(
    { length: 4 },
    (_, i) => creator(i, 100000, 0, 0, true)
  );

  const result = scoreAgent(
    "Test Agent", creators, 400000
  );

  assert.equal(result.qualified, false);
});

test("Five recruits below 250K does not qualify", () => {
  const creators = Array.from(
    { length: 5 },
    (_, i) => creator(i, 40000, 0, 0, true)
  );

  const result = scoreAgent(
    "Test Agent", creators, 200000
  );

  assert.equal(result.qualified, false);
});

test("Duplicate creator does not inflate totals", () => {
  const person = creator(1, 100000, 0, 0, true);

  const result = scoreAgent(
    "Test Agent", [person, person], 100000
  );

  assert.equal(result.team_diamonds, 100000);
  assert.equal(result.qualified_recruits, 1);
});

test("Manual point deductions work", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 100000, 0, 0, true),
  ], 100000, -5);

  assert.equal(result.total_points, 35);
});

test("Unqualified agents cannot win cash prizes", () => {
  const result = scoreAgent("Test Agent", [
    creator(1, 10000000, 0, 0, false),
  ], 0);

  const winners = projectedWinners([result]);

  assert.equal(winners.first, null);
});

console.log("");
console.log("ALL", passed, "SCORING TESTS PASSED");

function qualifiedAgent(name, diamonds, baseline, adjustment = 0) {
  return scoreAgent(
    name,
    Array.from({ length: 5 }, (_, i) =>
      creator(
        name + "_" + i,
        diamonds / 5,
        23,
        80,
        true
      )
    ),
    baseline,
    adjustment
  );
}

test("Growth bonus excludes top three agents", () => {
  const agents = [
    qualifiedAgent("First", 5000000, 4500000, 1000),
    qualifiedAgent("Second", 4000000, 3500000, 800),
    qualifiedAgent("Third", 3000000, 2500000, 600),
    qualifiedAgent("Growth Winner", 2000000, 1000000),
    qualifiedAgent("Fifth", 1000000, 900000),
  ];

  const winners = projectedWinners(agents);

  assert.equal(winners.first.manager_name, "First");
  assert.equal(winners.second.manager_name, "Second");
  assert.equal(winners.third.manager_name, "Third");

  assert.equal(
    winners.growthWinner.manager_name,
    "Growth Winner"
  );
});

test("Winning agent receives three creator awards", () => {
  const winner = scoreAgent("Winning Agent", [
    creator(1, 500000, 23, 80, true),
    creator(2, 400000, 23, 80, true),
    creator(3, 300000, 23, 80, true),
    creator(4, 200000, 23, 80, true),
    creator(5, 100000, 23, 80, true),
  ], 1000000);

  const result = projectedWinners([winner]);

  assert.equal(result.topCreators.length, 3);

  assert.deepEqual(
    result.topCreators.map(c => c.creatorId),
    ["1", "2", "3"]
  );
});

test("Tied agent points require review", () => {
  const result = projectedWinners([
    qualifiedAgent("Agent A", 1000000, 1000000),
    qualifiedAgent("Agent B", 1000000, 1000000),
  ]);

  assert.equal(result.requiresTieReview, true);
});

test("Missing eligible agent baseline requires review", () => {
  const result = projectedWinners([
    qualifiedAgent("New Agent", 1000000, null),
  ]);

  assert.equal(result.missingBaseline, true);
});

test("Custom qualification requirements work", () => {
  const rules = {
    ...loaded.exports.ROYAL_GRIND_RULES,
    minimumRecruits: 2,
    minimumDiamonds: 100000,
  };

  const result = scoreAgent(
    "Custom Challenge Agent",
    [
      creator(1, 50000, 0, 0, true),
      creator(2, 50000, 0, 0, true),
    ],
    100000,
    0,
    rules
  );

  assert.equal(result.qualified, true);
});

console.log("");
console.log("TOTAL:", passed, "TESTS PASSED");
