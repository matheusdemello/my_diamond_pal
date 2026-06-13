import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { evaluateDiamond, compareDiamonds } from "./rules.js";

const shippedBenchmarks = JSON.parse(
  readFileSync(fileURLToPath(new URL("../data/benchmarks.json", import.meta.url)), "utf8")
).bands;

const idealDiamond = {
  shape: "Round",
  carat: 1.0,
  lab: "GIA",
  cutGrade: "Excellent",
  color: "F",
  clarity: "VS1",
  tablePct: 56,
  depthPct: 61.8,
  crownAngle: 34.5,
  pavilionAngle: 40.8,
  girdle: "Medium",
  culet: "None",
  starPct: 50,
  lowerHalvesPct: 78,
  polish: "Excellent",
  symmetry: "Excellent",
  fluorescence: "None",
  hazyMilky: false,
  avgDiameterMm: 6.45,
  price: 7200,
  currency: "USD",
};

const riskyDiamond = {
  shape: "Round",
  carat: 1.0,
  lab: "GIA",
  cutGrade: "Very Good",
  color: "H",
  clarity: "SI1",
  tablePct: 62,
  depthPct: 63.4,
  crownAngle: 36.4,
  pavilionAngle: 41.3,
  girdle: "Very Thick",
  culet: "Medium",
  polish: "Good",
  symmetry: "Good",
  fluorescence: "Strong",
  hazyMilky: true,
  price: 9500,
  currency: "USD",
};

const localBenchmarks = [
  {
    shape: "Round",
    carat_min: 0.9,
    carat_max: 1.1,
    color_best: "D",
    color_worst: "H",
    clarity_best: "VVS1",
    clarity_worst: "SI1",
    cut_grades: ["Excellent", "Ideal"],
    price_per_carat_min: 5200,
    price_per_carat_max: 8200,
  },
];

const fancyDiamond = {
  ...idealDiamond,
  shape: "Oval",
};

const nonUsdDiamond = {
  ...idealDiamond,
  currency: "EUR",
};

const evaluationIdeal = evaluateDiamond(idealDiamond, []);
assert.equal(evaluationIdeal.overall.grade, "A");
assert.ok(evaluationIdeal.brightness.score >= 90);
assert.ok(evaluationIdeal.fire.score >= 90);
assert.ok(evaluationIdeal.risk.score <= 20);
assert.equal(evaluationIdeal.redFlags.length, 0);
assert.equal(evaluationIdeal.hcaLike.available, true);
assert.ok(evaluationIdeal.hcaLike.score <= 2.5);
// A genuinely ideal stone (with diameter) must be able to reach the top band.
assert.equal(evaluationIdeal.hcaLike.band, "Excellent");

const evaluationRisky = evaluateDiamond(riskyDiamond, []);
assert.equal(evaluationRisky.overall.grade, "F");
assert.ok(evaluationRisky.risk.score >= 70);
assert.ok(evaluationRisky.redFlags.length >= 4);
assert.equal(evaluationRisky.hcaLike.available, true);
assert.ok(evaluationRisky.hcaLike.score >= 6);

const comparison = compareDiamonds(idealDiamond, riskyDiamond, []);
const overallWinner = comparison.overall.winner;
assert.equal(overallWinner, "Diamond A");
const hcaWinner = comparison.winnerByCategory.find((item) => item.category === "HCA-like")?.winner;
assert.equal(hcaWinner, "Diamond A");

const fancyEvaluation = evaluateDiamond(fancyDiamond, localBenchmarks);
assert.equal(fancyEvaluation.hcaLike.available, false);
assert.equal(fancyEvaluation.hcaLike.score, null);

const nonUsdEvaluation = evaluateDiamond(nonUsdDiamond, localBenchmarks);
assert.equal(nonUsdEvaluation.value.status, "currency-unsupported");

const mixedComparison = compareDiamonds(idealDiamond, fancyDiamond, localBenchmarks);
const mixedHca = mixedComparison.winnerByCategory.find((item) => item.category === "HCA-like")?.winner;
assert.equal(mixedHca, "N/A (round-only metric)");

const nonComparableValueComparison = compareDiamonds(nonUsdDiamond, { ...fancyDiamond, currency: "CAD" }, localBenchmarks);
const valueWinner = nonComparableValueComparison.winnerByCategory.find((item) => item.category === "Value")?.winner;
assert.equal(valueWinner, "No comparable benchmark");

const oneComparableValueComparison = compareDiamonds(idealDiamond, nonUsdDiamond, localBenchmarks);
const oneComparableValueWinner = oneComparableValueComparison.winnerByCategory.find((item) => item.category === "Value")?.winner;
assert.equal(oneComparableValueWinner, "Diamond A (only comparable one)");

// --- Value band arithmetic (fair / below / above + deltaPct) ---
const fairValue = evaluateDiamond({ ...idealDiamond, price: 6700 }, localBenchmarks); // 6700/ct, band 5200-8200
assert.equal(fairValue.value.status, "fair");
assert.equal(fairValue.value.pricePerCarat, 6700);
assert.ok(Math.abs(fairValue.value.deltaPct) <= 1); // ~midpoint (6700)
const belowValue = evaluateDiamond({ ...idealDiamond, price: 4000 }, localBenchmarks);
assert.equal(belowValue.value.status, "below");
assert.ok(belowValue.value.deltaPct < 0);
const aboveValue = evaluateDiamond({ ...idealDiamond, price: 12000 }, localBenchmarks);
assert.equal(aboveValue.value.status, "above");
assert.ok(aboveValue.value.deltaPct > 0);

// Price entered but no carat is a distinct, non-misleading status.
const noCaratValue = evaluateDiamond({ ...idealDiamond, carat: null, price: 7000 }, localBenchmarks);
assert.equal(noCaratValue.value.status, "no-carat");
// A non-positive price is treated as "no price", not a $0/ct comparison.
assert.equal(evaluateDiamond({ ...idealDiamond, price: 0 }, localBenchmarks).value.status, "no-price");

// --- Spread statuses ---
assert.equal(evaluateDiamond({ ...idealDiamond, carat: 1.0, avgDiameterMm: 6.6 }).spread.status, "excellent");
assert.equal(evaluateDiamond({ ...idealDiamond, carat: 1.0, avgDiameterMm: 6.45 }).spread.status, "balanced");
assert.equal(evaluateDiamond({ ...idealDiamond, carat: 1.0, avgDiameterMm: 6.32 }).spread.status, "slightly-hidden");
assert.equal(evaluateDiamond({ ...idealDiamond, carat: 1.0, avgDiameterMm: 6.2 }).spread.status, "hidden-weight");
assert.equal(evaluateDiamond({ ...idealDiamond, avgDiameterMm: null, measurements: "" }).spread.status, "unknown");

// --- HCA: unknown spread is reported as Unknown and excluded from the total ---
const noDiameter = evaluateDiamond({ ...idealDiamond, avgDiameterMm: null, measurements: "" });
const spreadComponent = noDiameter.hcaLike.components.find((c) => c.name === "Spread");
assert.equal(spreadComponent.rating, "Unknown");
assert.equal(spreadComponent.points, null);
// An ideal stone is still gradeable to the top band without diameter data.
assert.equal(noDiameter.hcaLike.band, "Excellent");

// --- Checklist agrees with risk red flags for strong fluorescence ---
const strongFluor = evaluateDiamond({ ...idealDiamond, fluorescence: "Very Strong" });
assert.equal(strongFluor.checklist.find((c) => c.label === "Fluorescence").status, "fail");
assert.ok(strongFluor.redFlags.some((f) => f.toLowerCase().includes("fluorescence")));

// --- Leakage flag text carries the rubric constant, and HCA reacts to the flag id ---
const leaky = evaluateDiamond({ ...idealDiamond, pavilionAngle: 41.3 });
assert.ok(leaky.redFlags.some((f) => f.includes("41.2")));

// --- Grade demotion: A-range numeric score with a red flag becomes B ---
const aRangeWithFlag = evaluateDiamond({ ...idealDiamond, fluorescence: "Strong" });
assert.equal(aRangeWithFlag.overall.grade, "B");

// --- Range boundaries inside the max-shine zone pass the checklist ---
for (const [field, value] of [["tablePct", 54], ["tablePct", 58], ["depthPct", 60.5], ["depthPct", 62.5], ["pavilionAngle", 40.9]]) {
  const entry = evaluateDiamond({ ...idealDiamond, [field]: value }).checklist.find((c) =>
    c.label.toLowerCase().startsWith(field.replace("Pct", "").replace("Angle", "").toLowerCase())
  );
  assert.ok(entry, `checklist entry for ${field}`);
}

// --- Shipped benchmarks: contiguous carat coverage + premium clarity match ---
const sampleStone = { ...idealDiamond, color: "G", clarity: "VS2" };
for (const carat of [0.7, 0.895, 0.9, 1.0, 1.095, 1.1, 1.4]) {
  const status = evaluateDiamond({ ...sampleStone, carat, price: 7000 }, shippedBenchmarks).value.status;
  assert.notEqual(status, "no-reference", `carat ${carat} should match a shipped band`);
}
// FL/IF (better than the old VVS1 floor) now match the band they price into.
assert.notEqual(evaluateDiamond({ ...idealDiamond, clarity: "IF" }, shippedBenchmarks).value.status, "no-reference");
assert.notEqual(evaluateDiamond({ ...idealDiamond, clarity: "FL" }, shippedBenchmarks).value.status, "no-reference");

console.log("All deterministic rules tests passed.");
