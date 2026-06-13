import { evaluateDiamond, compareDiamonds } from "./engine/rules.js";

const FIELDS = [
  { id: "shape", label: "Shape", type: "select", options: ["Round", "Princess", "Oval", "Cushion", "Emerald", "Radiant", "Pear", "Marquise"], defaultValue: "Round" },
  { id: "carat", label: "Carat", type: "number", step: "0.01", min: 0.1, max: 20, defaultValue: 1.0, placeholder: "1.00" },
  { id: "lab", label: "Lab", type: "select", options: ["GIA", "AGS", "IGI", "HRD", "Other"], defaultValue: "GIA" },
  { id: "cutGrade", label: "Cut Grade", type: "select", options: ["Excellent", "Ideal", "Very Good", "Good", "Fair"], defaultValue: "Excellent" },
  { id: "color", label: "Color", type: "select", options: ["D", "E", "F", "G", "H", "I", "J", "K"], defaultValue: "H" },
  { id: "clarity", label: "Clarity", type: "select", options: ["FL", "IF", "VVS1", "VVS2", "VS1", "VS2", "SI1", "SI2", "I1"], defaultValue: "VS2" },
  { id: "tablePct", label: "Table %", type: "number", step: "0.1", min: 45, max: 75, defaultValue: 56.0, required: true, placeholder: "56.0", hint: "Table size, from the Proportions diagram." },
  { id: "depthPct", label: "Depth %", type: "number", step: "0.1", min: 50, max: 75, defaultValue: 61.8, required: true, placeholder: "61.8", hint: "Total depth percentage." },
  { id: "crownAngle", label: "Crown Angle", type: "number", step: "0.1", min: 25, max: 45, defaultValue: 34.5, required: true, placeholder: "34.5", hint: "Crown angle in degrees (Proportions diagram)." },
  { id: "pavilionAngle", label: "Pavilion Angle", type: "number", step: "0.1", min: 38, max: 43, defaultValue: 40.8, required: true, placeholder: "40.8", hint: "Pavilion angle in degrees (Proportions diagram)." },
  {
    id: "girdle",
    label: "Girdle",
    type: "select",
    options: ["Thin", "Thin-Medium", "Medium", "Medium-Slightly Thick", "Slightly Thick", "Very Thin", "Very Thick"],
    defaultValue: "Medium",
  },
  { id: "culet", label: "Culet", type: "select", options: ["None", "Very Small", "Small", "Medium", "Large"], defaultValue: "None" },
  { id: "starPct", label: "Star %", type: "number", step: "1", min: 0, max: 100, defaultValue: 50, placeholder: "50", hint: "Star-facet length %, if listed." },
  { id: "lowerHalvesPct", label: "Lower Halves %", type: "number", step: "1", min: 0, max: 100, defaultValue: 78, placeholder: "78", hint: "Lower-half facet length %, if listed." },
  { id: "polish", label: "Polish", type: "select", options: ["Excellent", "Very Good", "Good", "Fair"], defaultValue: "Excellent" },
  { id: "symmetry", label: "Symmetry", type: "select", options: ["Excellent", "Very Good", "Good", "Fair"], defaultValue: "Excellent" },
  { id: "fluorescence", label: "Fluorescence", type: "select", options: ["None", "Faint", "Medium", "Strong", "Very Strong"], defaultValue: "None" },
  { id: "avgDiameterMm", label: "Avg Diameter (mm)", type: "number", step: "0.01", min: 2, max: 20, placeholder: "6.45", hint: "Average of the two diameters; enables spread analysis." },
  { id: "measurements", label: "Measurements (optional)", type: "text", placeholder: "6.40-6.45 x 3.95" },
  { id: "price", label: "Price", type: "number", step: "1", min: 0, placeholder: "7000" },
  { id: "currency", label: "Currency", type: "select", options: ["USD", "EUR", "GBP", "CAD"], defaultValue: "USD" },
  { id: "hazyMilky", label: "Hazy / Milky?", type: "checkbox" },
  { id: "cloudsNote", label: "Clouds Note", type: "text", placeholder: "Optional comments" },
];

const REQUIRED_FIELD_IDS = FIELDS.filter((field) => field.required).map((field) => field.id);

const benchmarkState = {
  bands: [],
  metadata: null,
  loaded: false,
  loadError: null,
};

let benchmarksReady = Promise.resolve();

const RESEARCH_CRITERIA = {
  roundScreening: {
    table: { min: 52, max: 62 },
    crownAngle: { min: 31.5, max: 36.5 },
    pavilionAngle: { min: 40.6, max: 41.8 },
    hcaLikeMax: 2.5,
  },
};

const INPUT_LIMITS = {
  carat: { min: 0.1, max: 20, label: "Carat" },
  tablePct: { min: 45, max: 75, label: "Table %" },
  depthPct: { min: 50, max: 75, label: "Depth %" },
  crownAngle: { min: 25, max: 45, label: "Crown angle" },
  pavilionAngle: { min: 38, max: 43, label: "Pavilion angle" },
  starPct: { min: 0, max: 100, label: "Star %" },
  lowerHalvesPct: { min: 0, max: 100, label: "Lower halves %" },
  avgDiameterMm: { min: 2, max: 20, label: "Average diameter (mm)" },
  price: { min: 0, max: 100000000, label: "Price" },
};

// Friendly labels for the engine's internal spread status tokens.
const SPREAD_LABELS = {
  excellent: "Excellent spread",
  balanced: "Spread as expected",
  "slightly-hidden": "Slightly hidden weight",
  "hidden-weight": "Hidden weight",
  unknown: "Spread not assessed",
};

// Near-ideal reference used for the single-form default and "Load Sample".
const SAMPLE_PROFILE = {
  shape: "Round",
  carat: 1.0,
  lab: "GIA",
  cutGrade: "Excellent",
  color: "H",
  clarity: "VS2",
  tablePct: 56.0,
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
  avgDiameterMm: null,
  measurements: "",
  price: null,
  currency: "USD",
  hazyMilky: false,
  cloudsNote: "",
};

// Compare-mode samples: a near-ideal stone vs. a deliberately weaker one, both
// fully specified so every comparison category (cut, risk, spread, value) is
// demonstrated in one click instead of "Too close to call" across the board.
const COMPARE_SAMPLE_A = {
  ...SAMPLE_PROFILE,
  avgDiameterMm: 6.45,
  price: 7200,
};

const COMPARE_SAMPLE_B = {
  shape: "Round",
  carat: 1.0,
  lab: "GIA",
  cutGrade: "Very Good",
  color: "H",
  clarity: "SI1",
  tablePct: 61,
  depthPct: 63.4,
  crownAngle: 36.2,
  pavilionAngle: 41.3,
  girdle: "Very Thick",
  culet: "Small",
  starPct: 60,
  lowerHalvesPct: 70,
  polish: "Good",
  symmetry: "Good",
  fluorescence: "Strong",
  avgDiameterMm: 6.30,
  measurements: "",
  price: 4800,
  currency: "USD",
  hazyMilky: false,
  cloudsNote: "",
};

function fieldDomId(prefix, fieldId) {
  return `${prefix}_${fieldId}`;
}

function describedBy(prefix, field, { withError = false } = {}) {
  const ids = [];
  if (field.hint) ids.push(`${fieldDomId(prefix, field.id)}-hint`);
  if (withError) ids.push(`${fieldDomId(prefix, field.id)}-error`);
  return ids.join(" ");
}

function createField(prefix, field) {
  const wrapper = document.createElement("div");
  wrapper.className = field.type === "checkbox" ? "field checkbox-row" : "field";

  const id = fieldDomId(prefix, field.id);

  if (field.type === "checkbox") {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    input.name = id;

    const label = document.createElement("label");
    label.setAttribute("for", id);
    label.textContent = field.label;

    wrapper.append(input, label);
    return wrapper;
  }

  const label = document.createElement("label");
  label.setAttribute("for", id);
  label.textContent = field.label;
  if (field.required) {
    const star = document.createElement("span");
    star.className = "req";
    star.textContent = " *";
    star.setAttribute("aria-hidden", "true");
    label.appendChild(star);
    const sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = " (required)";
    label.appendChild(sr);
  }
  wrapper.appendChild(label);

  let input;
  if (field.type === "select") {
    input = document.createElement("select");
    field.options.forEach((optionValue) => {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = optionValue;
      input.appendChild(option);
    });
    if (field.defaultValue !== undefined) input.value = field.defaultValue;
  } else {
    input = document.createElement("input");
    input.type = field.type;
    if (field.step) input.step = field.step;
    if (field.min !== undefined) input.min = String(field.min);
    if (field.max !== undefined) input.max = String(field.max);
    if (field.defaultValue !== undefined) input.value = String(field.defaultValue);
    if (field.placeholder) input.placeholder = field.placeholder;
  }

  input.id = id;
  input.name = id;
  if (field.required) input.required = true;
  // The visible <label for> supplies the accessible name; no aria-label needed.
  wrapper.appendChild(input);

  if (field.hint) {
    const hint = document.createElement("p");
    hint.className = "field-hint";
    hint.id = `${id}-hint`;
    hint.textContent = field.hint;
    input.setAttribute("aria-describedby", hint.id);
    wrapper.appendChild(hint);
  }

  return wrapper;
}

function renderFields(containerId, prefix) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const fragment = document.createDocumentFragment();
  FIELDS.forEach((field) => fragment.appendChild(createField(prefix, field)));
  container.appendChild(fragment);
}

function parseNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeText(value) {
  return String(value || "").trim();
}

function parseAverageDiameterFromMeasurements(measurements) {
  const values = normalizeText(measurements)
    .match(/\d+(?:\.\d+)?/g)
    ?.map((part) => Number(part));
  if (!values || values.length < 2) return null;
  const avg = (values[0] + values[1]) / 2;
  return Number.isFinite(avg) ? Number(avg.toFixed(2)) : null;
}

function getValue(form, prefix, id) {
  return form.elements[fieldDomId(prefix, id)];
}

function numericNear(a, b, tolerance = 0.01) {
  if (a === null || b === null) return a === b;
  if (typeof a !== "number" || typeof b !== "number") return false;
  return Math.abs(a - b) <= tolerance;
}

function matchesSampleProfile(diamond) {
  const requiredMatches = [
    diamond.shape === SAMPLE_PROFILE.shape,
    numericNear(diamond.carat, SAMPLE_PROFILE.carat),
    normalizeText(diamond.lab).toUpperCase() === SAMPLE_PROFILE.lab,
    normalizeText(diamond.cutGrade).toUpperCase() === SAMPLE_PROFILE.cutGrade.toUpperCase(),
    diamond.color === SAMPLE_PROFILE.color,
    diamond.clarity === SAMPLE_PROFILE.clarity,
    numericNear(diamond.tablePct, SAMPLE_PROFILE.tablePct),
    numericNear(diamond.depthPct, SAMPLE_PROFILE.depthPct),
    numericNear(diamond.crownAngle, SAMPLE_PROFILE.crownAngle),
    numericNear(diamond.pavilionAngle, SAMPLE_PROFILE.pavilionAngle),
    normalizeText(diamond.girdle).toUpperCase() === SAMPLE_PROFILE.girdle.toUpperCase(),
    normalizeText(diamond.culet).toUpperCase() === SAMPLE_PROFILE.culet.toUpperCase(),
    numericNear(diamond.starPct, SAMPLE_PROFILE.starPct),
    numericNear(diamond.lowerHalvesPct, SAMPLE_PROFILE.lowerHalvesPct),
    normalizeText(diamond.polish).toUpperCase() === SAMPLE_PROFILE.polish.toUpperCase(),
    normalizeText(diamond.symmetry).toUpperCase() === SAMPLE_PROFILE.symmetry.toUpperCase(),
    normalizeText(diamond.fluorescence).toUpperCase() === SAMPLE_PROFILE.fluorescence.toUpperCase(),
  ];

  return requiredMatches.every(Boolean);
}

function setFieldValue(form, prefix, id, value) {
  const field = getValue(form, prefix, id);
  if (!field) return;
  if (field.type === "checkbox") {
    field.checked = Boolean(value);
    return;
  }
  field.value = value === null || value === undefined ? "" : String(value);
}

function applySampleProfile(form, prefix, profile = SAMPLE_PROFILE) {
  Object.entries(profile).forEach(([key, value]) => {
    setFieldValue(form, prefix, key, value);
  });
  clearFieldErrors(form, prefix);
}

// "Clear Form" leaves dropdowns at their sensible configured defaults (e.g.
// H / VS2 / Medium) and blanks the numeric/text fields, so the user starts
// from a neutral state rather than from best-case grades or sample numbers.
function clearDiamondFields(form, prefix) {
  FIELDS.forEach((field) => {
    const input = getValue(form, prefix, field.id);
    if (!input) return;
    if (field.type === "checkbox") {
      input.checked = false;
      return;
    }
    if (field.type === "select") {
      input.value = field.defaultValue ?? input.options[0]?.value ?? "";
      return;
    }
    input.value = "";
  });
  clearFieldErrors(form, prefix);
}

function readDiamond(form, prefix) {
  const measurements = normalizeText(getValue(form, prefix, "measurements")?.value);
  const typedAvgDiameter = parseNumber(getValue(form, prefix, "avgDiameterMm")?.value);
  const parsedAvgDiameter = typedAvgDiameter ?? parseAverageDiameterFromMeasurements(measurements);

  return {
    shape: getValue(form, prefix, "shape")?.value,
    carat: parseNumber(getValue(form, prefix, "carat")?.value),
    lab: getValue(form, prefix, "lab")?.value,
    cutGrade: getValue(form, prefix, "cutGrade")?.value,
    color: normalizeText(getValue(form, prefix, "color")?.value).toUpperCase(),
    clarity: normalizeText(getValue(form, prefix, "clarity")?.value).toUpperCase(),
    tablePct: parseNumber(getValue(form, prefix, "tablePct")?.value),
    depthPct: parseNumber(getValue(form, prefix, "depthPct")?.value),
    crownAngle: parseNumber(getValue(form, prefix, "crownAngle")?.value),
    pavilionAngle: parseNumber(getValue(form, prefix, "pavilionAngle")?.value),
    girdle: getValue(form, prefix, "girdle")?.value,
    culet: getValue(form, prefix, "culet")?.value,
    starPct: parseNumber(getValue(form, prefix, "starPct")?.value),
    lowerHalvesPct: parseNumber(getValue(form, prefix, "lowerHalvesPct")?.value),
    polish: getValue(form, prefix, "polish")?.value,
    symmetry: getValue(form, prefix, "symmetry")?.value,
    fluorescence: getValue(form, prefix, "fluorescence")?.value,
    avgDiameterMm: parsedAvgDiameter,
    measurements,
    price: parseNumber(getValue(form, prefix, "price")?.value),
    currency: normalizeText(getValue(form, prefix, "currency")?.value).toUpperCase(),
    hazyMilky: Boolean(getValue(form, prefix, "hazyMilky")?.checked),
    cloudsNote: normalizeText(getValue(form, prefix, "cloudsNote")?.value),
    _parsedDiameterFromMeasurements: typedAvgDiameter === null && parsedAvgDiameter !== null,
    _sampleProfileLikely: false,
  };
}

function validateRange(value, fieldId, rule, errors) {
  if (value === null) return;
  if (value < rule.min || value > rule.max) {
    errors.push({ fieldId, message: `${rule.label} must be between ${rule.min} and ${rule.max}.` });
  }
}

function validateDiamondInput(diamond, label) {
  const errors = [];
  const warnings = [];
  const notes = [];
  const sampleProfileLikely = matchesSampleProfile(diamond);
  diamond._sampleProfileLikely = sampleProfileLikely;

  if (diamond._parsedDiameterFromMeasurements) {
    notes.push(`Average diameter was auto-derived from measurements: ${diamond.avgDiameterMm} mm.`);
  }

  if (sampleProfileLikely) {
    warnings.push("Input matches the built-in sample profile. Replace with certificate values for purchase decisions.");
  }

  if (diamond.tablePct === null) errors.push({ fieldId: "tablePct", message: "Table % is required." });
  if (diamond.depthPct === null) errors.push({ fieldId: "depthPct", message: "Depth % is required." });
  if (diamond.crownAngle === null) errors.push({ fieldId: "crownAngle", message: "Crown angle is required." });
  if (diamond.pavilionAngle === null) errors.push({ fieldId: "pavilionAngle", message: "Pavilion angle is required." });

  validateRange(diamond.carat, "carat", INPUT_LIMITS.carat, errors);
  validateRange(diamond.tablePct, "tablePct", INPUT_LIMITS.tablePct, errors);
  validateRange(diamond.depthPct, "depthPct", INPUT_LIMITS.depthPct, errors);
  validateRange(diamond.crownAngle, "crownAngle", INPUT_LIMITS.crownAngle, errors);
  validateRange(diamond.pavilionAngle, "pavilionAngle", INPUT_LIMITS.pavilionAngle, errors);
  validateRange(diamond.starPct, "starPct", INPUT_LIMITS.starPct, errors);
  validateRange(diamond.lowerHalvesPct, "lowerHalvesPct", INPUT_LIMITS.lowerHalvesPct, errors);
  validateRange(diamond.avgDiameterMm, "avgDiameterMm", INPUT_LIMITS.avgDiameterMm, errors);
  validateRange(diamond.price, "price", INPUT_LIMITS.price, errors);

  if (diamond.measurements && diamond.avgDiameterMm === null) {
    warnings.push("Measurements format could not be parsed. Use something like 6.40-6.45 x 3.95.");
  }

  if (diamond.price !== null && diamond.carat === null) {
    warnings.push("Price was entered without carat. Value check needs both.");
  }

  if (diamond.carat !== null && diamond.price === null) {
    warnings.push("Price missing: value check will be skipped.");
  }

  if (diamond.currency && diamond.currency !== "USD") {
    warnings.push("Benchmarks are USD-only. Value comparison will be unavailable for non-USD currency.");
  }

  if (diamond.avgDiameterMm === null && !diamond.measurements) {
    warnings.push("No diameter or measurements provided: spread analysis may be limited.");
  }

  if (diamond.tablePct !== null && (diamond.tablePct > 60 || diamond.tablePct < 53)) {
    warnings.push("Table is in avoid-list territory (<53 or >60).");
  }

  if (diamond.depthPct !== null && (diamond.depthPct > 63 || diamond.depthPct < 59)) {
    warnings.push("Depth is in avoid-list territory (<59 or >63).");
  }

  if (diamond.pavilionAngle !== null && diamond.pavilionAngle >= 41.2) {
    warnings.push("Pavilion angle is 41.2 or higher (leakage risk).");
  }

  if (diamond.hazyMilky) {
    warnings.push("Hazy/milky was checked and will strongly increase risk.");
  }

  return { label, errors, warnings, notes, sampleProfileLikely };
}

function clearFieldErrors(form, prefix) {
  if (!form) return;
  FIELDS.forEach((field) => {
    const input = getValue(form, prefix, field.id);
    if (!input) return;
    input.removeAttribute("aria-invalid");
    const errorNode = document.getElementById(`${fieldDomId(prefix, field.id)}-error`);
    if (errorNode) errorNode.remove();
    const baseDescribedBy = describedBy(prefix, field);
    if (baseDescribedBy) input.setAttribute("aria-describedby", baseDescribedBy);
    else input.removeAttribute("aria-describedby");
  });
}

// Marks invalid inputs, renders an inline message under each, wires
// aria-invalid / aria-describedby, and returns the first invalid input.
function showFieldErrors(form, prefix, errors) {
  const byField = new Map();
  errors.forEach((error) => {
    if (!error.fieldId) return;
    if (!byField.has(error.fieldId)) byField.set(error.fieldId, []);
    byField.get(error.fieldId).push(error.message);
  });

  let firstInvalid = null;
  byField.forEach((messages, fieldId) => {
    const input = getValue(form, prefix, fieldId);
    if (!input) return;
    const field = FIELDS.find((item) => item.id === fieldId);
    input.setAttribute("aria-invalid", "true");

    const errorNode = document.createElement("p");
    errorNode.className = "field-error";
    errorNode.id = `${fieldDomId(prefix, fieldId)}-error`;
    errorNode.textContent = messages.join(" ");
    input.insertAdjacentElement("afterend", errorNode);

    if (field) input.setAttribute("aria-describedby", describedBy(prefix, field, { withError: true }));
    if (!firstInvalid) firstInvalid = input;
  });

  return firstInvalid;
}

function setStatus(node, message) {
  if (node) node.textContent = message;
}

function gradeClass(status) {
  if (status === "pass") return "status-pass";
  if (status === "near") return "status-near";
  if (status === "fail") return "status-fail";
  return "";
}

function hcaToneClass(score) {
  if (score === null || Number.isNaN(score)) return "tone-warn";
  if (score <= 2.5) return "tone-good";
  if (score <= 4.0) return "tone-warn";
  return "tone-bad";
}

// HCA component points use a lower-is-better scale (Excellent 0.5 ... Poor 3.6),
// distinct from the total-score thresholds used by hcaToneClass.
function hcaPointsToneClass(points) {
  if (points === null || Number.isNaN(points)) return "tone-muted";
  if (points <= 1.0) return "tone-good";
  if (points <= 2.6) return "tone-warn";
  return "tone-bad";
}

function spreadToneClass(status) {
  if (status === "excellent" || status === "balanced") return "tone-good";
  if (status === "slightly-hidden") return "tone-warn";
  if (status === "hidden-weight") return "tone-bad";
  return "tone-muted";
}

function valueToneClass(status) {
  if (status === "below") return "tone-good";
  if (status === "fair") return "tone-warn";
  if (status === "above") return "tone-bad";
  return "tone-muted";
}

function decisionFromEvaluation(evaluation) {
  const hcaScore = evaluation.hcaLike?.score ?? null;
  const redFlagCount = evaluation.redFlags.length;
  const isRound = String(evaluation.input.shape || "").toLowerCase() === "round";

  if (evaluation.overall.grade === "F" || redFlagCount >= 3 || (hcaScore !== null && hcaScore > 4.5)) {
    return {
      title: "Reject — Keep Searching",
      subtitle: "The cut geometry shows too many warning signs.",
      toneClass: "tone-bad",
    };
  }

  if ((hcaScore !== null && hcaScore <= 2.5) && evaluation.risk.score <= 30 && redFlagCount === 0) {
    return {
      title: "Strong Candidate",
      subtitle: "Passes our strictest light-performance checks with high confidence.",
      toneClass: "tone-good",
    };
  }

  if (!isRound && evaluation.risk.score <= 35 && redFlagCount <= 1) {
    return {
      title: "Promising Fancy Shape",
      subtitle: "Not eligible for round-only scoring — confirm with images and video next.",
      toneClass: "tone-warn",
    };
  }

  return {
    title: "Promising — Verify Carefully",
    subtitle: "Worth a shortlist review with imagery and vendor confirmation.",
    toneClass: "tone-warn",
  };
}

function formatMetric(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a";
  if (typeof value !== "number") return String(value);
  return value.toFixed(digits);
}

function metricPill(labelText, valueText, toneClass = "") {
  const pill = document.createElement("div");
  pill.className = `metric-pill ${toneClass}`.trim();
  const span = document.createElement("span");
  span.textContent = labelText;
  const strong = document.createElement("strong");
  strong.textContent = valueText;
  pill.append(span, strong);
  return pill;
}

function buildResultHero(evaluation, labelText, inputDiagnostics = null) {
  const hero = document.createElement("section");
  hero.className = "result-hero";

  const decision = decisionFromEvaluation(evaluation);

  const left = document.createElement("div");
  left.className = "result-hero-left";

  const title = document.createElement("h3");
  title.className = "card-title";
  title.tabIndex = -1;
  title.textContent = labelText;

  const mode = document.createElement("p");
  const isSample = Boolean(inputDiagnostics?.sampleProfileLikely);
  mode.className = `mode-tag ${isSample ? "tone-warn" : "tone-good"}`;
  mode.textContent = isSample ? "Demo data — load your certificate values for a real result" : "Based on your input";

  const verdict = document.createElement("p");
  verdict.className = `hero-verdict ${decision.toneClass}`;
  verdict.textContent = decision.title;

  const subtitle = document.createElement("p");
  subtitle.className = "hero-subtitle";
  subtitle.textContent = decision.subtitle;

  left.append(title, mode, verdict, subtitle);

  const right = document.createElement("div");
  right.className = "result-hero-right";

  const hcaValue = evaluation.hcaLike.available ? String(evaluation.hcaLike.score) : "n/a";
  right.append(
    metricPill("Shine Grade", evaluation.overall.grade),
    metricPill("Overall", String(evaluation.overall.score)),
    metricPill("HCA-like", hcaValue, hcaToneClass(evaluation.hcaLike.available ? evaluation.hcaLike.score : null))
  );

  hero.append(left, right);
  return hero;
}

function buildSpecSnapshotBlock(evaluation) {
  const block = document.createElement("section");
  block.className = "status-block";
  const heading = document.createElement("h4");
  heading.textContent = "Key Inputs Snapshot";
  block.appendChild(heading);

  const grid = document.createElement("div");
  grid.className = "snapshot-grid";
  const specs = [
    { label: "Table %", value: formatMetric(evaluation.input.tablePct, 1) },
    { label: "Depth %", value: formatMetric(evaluation.input.depthPct, 1) },
    { label: "Crown", value: formatMetric(evaluation.input.crownAngle, 1) },
    { label: "Pavilion", value: formatMetric(evaluation.input.pavilionAngle, 1) },
    { label: "Polish", value: evaluation.input.polish || "n/a" },
    { label: "Symmetry", value: evaluation.input.symmetry || "n/a" },
  ];

  specs.forEach((item) => {
    const cell = document.createElement("div");
    cell.className = "snapshot-cell";
    const k = document.createElement("span");
    k.textContent = item.label;
    const v = document.createElement("strong");
    v.textContent = item.value;
    cell.append(k, v);
    grid.appendChild(cell);
  });

  block.appendChild(grid);
  return block;
}

function scoreSignal(label, value) {
  if (label === "Risk") {
    if (value <= 25) return { text: "Low", toneClass: "tone-good" };
    if (value <= 45) return { text: "Moderate", toneClass: "tone-warn" };
    return { text: "High", toneClass: "tone-bad" };
  }
  if (value >= 85) return { text: "Strong", toneClass: "tone-good" };
  if (value >= 70) return { text: "Balanced", toneClass: "tone-warn" };
  return { text: "Weak", toneClass: "tone-bad" };
}

function renderMeterRow(label, value) {
  const row = document.createElement("div");
  row.className = "meter-row";

  const labelNode = document.createElement("span");
  labelNode.textContent = label;

  const bar = document.createElement("div");
  bar.className = "meter-bar";
  bar.setAttribute("aria-hidden", "true");
  const inner = document.createElement("span");
  inner.style.width = `${Math.max(0, Math.min(100, value))}%`;
  if (label === "Risk") inner.style.background = "linear-gradient(90deg, #76b57d, #d7bc6d, #d57f7f)";
  bar.appendChild(inner);

  const valNode = document.createElement("strong");
  const signal = scoreSignal(label, value);
  valNode.className = signal.toneClass;
  valNode.textContent = `${value}/100 — ${signal.text}`;

  row.append(labelNode, bar, valNode);
  return row;
}

function formatChecklistItem(item) {
  const actual = typeof item.actual === "number" ? item.actual.toFixed(2) : item.actual;
  return `${item.label}: ${actual} (target ${item.target})`;
}

function evaluateRangeStatus(value, min, max, nearTolerance = 0.2) {
  if (value === null || value === undefined || Number.isNaN(value)) return "unknown";
  if (value >= min && value <= max) return "pass";
  if (value >= min - nearTolerance && value <= max + nearTolerance) return "near";
  return "fail";
}

function appendCriteriaItem(list, label, status, detail) {
  const item = document.createElement("li");
  const badgeClass = status === "unknown" ? "status-near" : gradeClass(status);
  const badgeText = status === "unknown" ? "Unknown" : status === "pass" ? "Pass" : status === "near" ? "Borderline" : "Fail";

  const badge = document.createElement("span");
  badge.className = `criteria-badge ${badgeClass}`;
  badge.textContent = badgeText;
  item.append(badge, document.createTextNode(` ${label}: ${detail}`));
  list.appendChild(item);
}

function buildResearchCriteriaBlock(evaluation) {
  const block = document.createElement("section");
  block.className = "status-block criteria-block";
  const heading = document.createElement("h4");
  heading.textContent = "Research-Based Screening (Round)";
  block.appendChild(heading);

  const note = document.createElement("p");
  note.className = "note";
  note.textContent = "External screen only: uses broader GIA ranges + HCA-style threshold. Final verdict still follows the internal strict rubric.";
  block.appendChild(note);

  const list = document.createElement("ul");
  list.className = "criteria-list";

  const isRound = String(evaluation.input.shape || "").toLowerCase() === "round";
  appendCriteriaItem(list, "Shape", isRound ? "pass" : "fail", isRound ? "Round" : "Non-round");

  if (!isRound) {
    appendCriteriaItem(list, "Round-only ranges", "unknown", "Skipped for fancy shapes");
    const internalStatus = evaluation.passMaximumShineZone ? "pass" : "fail";
    appendCriteriaItem(list, "Internal max-shine checklist", internalStatus, evaluation.passMaximumShineZone ? "Pass on provided fields" : "One or more misses");
    block.appendChild(list);
    return block;
  }

  const tableRange = RESEARCH_CRITERIA.roundScreening.table;
  const tableStatus = evaluateRangeStatus(evaluation.input.tablePct, tableRange.min, tableRange.max, 0.4);
  appendCriteriaItem(list, "Table %", tableStatus, `${formatMetric(evaluation.input.tablePct, 1)} (target ${tableRange.min}-${tableRange.max})`);

  const crownRange = RESEARCH_CRITERIA.roundScreening.crownAngle;
  const crownStatus = evaluateRangeStatus(evaluation.input.crownAngle, crownRange.min, crownRange.max, 0.2);
  appendCriteriaItem(list, "Crown angle", crownStatus, `${formatMetric(evaluation.input.crownAngle, 1)} (target ${crownRange.min}-${crownRange.max})`);

  const pavilionRange = RESEARCH_CRITERIA.roundScreening.pavilionAngle;
  const pavilionStatus = evaluateRangeStatus(evaluation.input.pavilionAngle, pavilionRange.min, pavilionRange.max, 0.1);
  appendCriteriaItem(list, "Pavilion angle", pavilionStatus, `${formatMetric(evaluation.input.pavilionAngle, 1)} (target ${pavilionRange.min}-${pavilionRange.max})`);

  const hcaMax = RESEARCH_CRITERIA.roundScreening.hcaLikeMax;
  const hcaStatus = evaluation.hcaLike.available
    ? (evaluation.hcaLike.score <= hcaMax ? "pass" : evaluation.hcaLike.score <= hcaMax + 1 ? "near" : "fail")
    : "unknown";
  const hcaDetail = evaluation.hcaLike.available
    ? `${formatMetric(evaluation.hcaLike.score, 1)} (target <= ${hcaMax})`
    : "Not available for non-round";
  appendCriteriaItem(list, "HCA-like score", hcaStatus, hcaDetail);

  const internalStatus = evaluation.passMaximumShineZone ? "pass" : "fail";
  appendCriteriaItem(list, "Internal max-shine checklist", internalStatus, evaluation.passMaximumShineZone ? "Pass on provided fields" : "One or more misses");

  block.appendChild(list);
  return block;
}

function buildHcaLikeBlock(hcaLike) {
  const block = document.createElement("section");
  block.className = "status-block hca-block";

  const heading = document.createElement("h4");
  heading.textContent = "HCA-like Result";
  block.appendChild(heading);

  const intro = document.createElement("p");
  intro.className = "note";
  intro.textContent = "An angle-based estimate of light performance for round brilliants. Lower is better.";
  block.appendChild(intro);

  const summary = document.createElement("p");
  if (!hcaLike.available) {
    summary.textContent = hcaLike.recommendation;
    block.appendChild(summary);
    return block;
  }

  const total = document.createElement("strong");
  total.textContent = String(hcaLike.score);
  const band = document.createElement("strong");
  band.textContent = hcaLike.band;
  summary.append(
    document.createTextNode("Total "),
    total,
    document.createTextNode(` (${hcaLike.scale}) • `),
    band,
    document.createTextNode(` • ${hcaLike.recommendation}`)
  );
  block.appendChild(summary);

  const list = document.createElement("ul");
  list.className = "hca-list";
  hcaLike.components.forEach((part) => {
    const item = document.createElement("li");
    item.className = `hca-item ${hcaPointsToneClass(part.points)}`;
    const name = document.createElement("span");
    name.textContent = part.name;
    const rating = document.createElement("strong");
    rating.textContent = part.rating;
    const points = document.createElement("em");
    points.textContent = part.points === null ? "not scored" : `${part.points} pts`;
    item.append(name, rating, points);
    list.appendChild(item);
  });
  block.appendChild(list);

  const note = document.createElement("p");
  note.className = "note";
  note.textContent = hcaLike.explanation;
  block.appendChild(note);

  return block;
}

function buildShineChecklistBlock(evaluation) {
  const block = document.createElement("section");
  block.className = "status-block";
  const heading = document.createElement("h4");
  heading.textContent = "Maximum Shine Zone";
  block.appendChild(heading);

  const checklist = document.createElement("ul");
  checklist.className = "checklist shine-checklist";

  const verdict = document.createElement("li");
  verdict.className = evaluation.passMaximumShineZone ? "status-pass" : "status-fail";
  verdict.textContent = evaluation.passMaximumShineZone
    ? "Pass: all provided criteria are inside the Maximum Shine Zone."
    : "Fail: one or more provided criteria are outside the Maximum Shine Zone.";
  checklist.appendChild(verdict);

  evaluation.checklist.forEach((entry) => {
    const item = document.createElement("li");
    item.className = gradeClass(entry.status);
    item.textContent = formatChecklistItem(entry);
    checklist.appendChild(item);
  });

  block.appendChild(checklist);
  return block;
}

function buildRedFlagsBlock(evaluation) {
  const block = document.createElement("section");
  block.className = "status-block";
  const heading = document.createElement("h4");
  heading.textContent = "Red Flags";
  block.appendChild(heading);

  const flagList = document.createElement("ul");
  flagList.className = "red-flags";
  if (!evaluation.redFlags.length) {
    const cleanItem = document.createElement("li");
    cleanItem.className = "status-pass";
    cleanItem.textContent = "No avoid-list red flags triggered.";
    flagList.appendChild(cleanItem);
  } else {
    evaluation.redFlags.forEach((flag) => {
      const item = document.createElement("li");
      item.className = "status-fail";
      item.textContent = flag;
      flagList.appendChild(item);
    });
  }

  block.appendChild(flagList);
  return block;
}

function buildSpreadBlock(evaluation) {
  const block = document.createElement("section");
  block.className = "status-block";
  const heading = document.createElement("h4");
  heading.textContent = "Spread / Face-up";
  block.appendChild(heading);

  const spread = evaluation.spread;
  const para = document.createElement("p");
  para.className = "spread";

  const friendly = SPREAD_LABELS[spread.status] ?? spread.status;
  const labelEl = document.createElement("strong");
  labelEl.className = spreadToneClass(spread.status);
  labelEl.textContent = friendly;

  let detail = ` — ${spread.explanation}`;
  if (spread.actualDiameterMm !== null && spread.expectedDiameterMm !== null) {
    detail += ` Actual ${spread.actualDiameterMm}mm vs expected ${spread.expectedDiameterMm}mm.`;
  }
  para.append(labelEl, document.createTextNode(detail));
  block.appendChild(para);
  return block;
}

function buildValueBlock(evaluation) {
  const block = document.createElement("section");
  block.className = "status-block";
  const heading = document.createElement("h4");
  heading.textContent = "Value Check";
  block.appendChild(heading);

  const value = evaluation.value;
  const para = document.createElement("p");
  para.className = "value";

  const labelEl = document.createElement("strong");
  labelEl.className = valueToneClass(value.status);

  const currency = evaluation.input.currency || "USD";
  const ppcText = value.pricePerCarat ? `${value.pricePerCarat.toLocaleString()} ${currency}/ct` : null;

  if (value.status === "no-reference" && benchmarkState.loadError) {
    labelEl.textContent = "Reference data unavailable";
    const detail = ppcText
      ? ` — price reference data could not be loaded. Your price is ${ppcText}.`
      : " — price reference data could not be loaded.";
    para.append(labelEl, document.createTextNode(detail));
    block.appendChild(para);
    return block;
  }

  labelEl.textContent = value.label;
  let detail = "";
  if (ppcText) detail += ` • ${ppcText}`;
  if (typeof value.deltaPct === "number") {
    detail += ` (${value.deltaPct > 0 ? "+" : ""}${value.deltaPct}% vs band midpoint)`;
  }
  detail += `. ${value.explanation}`;
  para.append(labelEl, document.createTextNode(detail));
  block.appendChild(para);
  return block;
}

function buildInputQualityBlock(inputDiagnostics) {
  if (!inputDiagnostics) return null;
  if (!inputDiagnostics.warnings.length && !inputDiagnostics.notes.length) return null;

  const block = document.createElement("section");
  block.className = "status-block";
  const heading = document.createElement("h4");
  heading.textContent = "Input Quality";
  block.appendChild(heading);

  const list = document.createElement("ul");
  list.className = "checklist";

  inputDiagnostics.warnings.forEach((warning) => {
    const item = document.createElement("li");
    item.className = "status-near";
    item.textContent = warning;
    list.appendChild(item);
  });

  inputDiagnostics.notes.forEach((note) => {
    const item = document.createElement("li");
    item.className = "status-pass";
    item.textContent = note;
    list.appendChild(item);
  });

  block.appendChild(list);
  return block;
}

function renderInputIssues(container, issueSets) {
  container.textContent = "";
  const block = document.createElement("section");
  block.className = "compare-summary";
  const title = document.createElement("h3");
  title.textContent = "Fix Input Issues";
  block.appendChild(title);

  issueSets.forEach((set) => {
    if (!set.errors.length) return;
    const sectionTitle = document.createElement("p");
    sectionTitle.className = "note";
    sectionTitle.textContent = set.label;
    block.appendChild(sectionTitle);

    const list = document.createElement("ul");
    set.errors.forEach((error) => {
      const item = document.createElement("li");
      item.className = "status-fail";
      if (error.fieldId && set.prefix) {
        const link = document.createElement("a");
        link.href = `#${fieldDomId(set.prefix, error.fieldId)}`;
        link.textContent = error.message;
        link.addEventListener("click", (event) => {
          event.preventDefault();
          const target = document.getElementById(fieldDomId(set.prefix, error.fieldId));
          if (target) {
            target.focus();
            target.scrollIntoView({ block: "center", behavior: "smooth" });
          }
        });
        item.appendChild(link);
      } else {
        item.textContent = error.message;
      }
      list.appendChild(item);
    });
    block.appendChild(list);
  });

  container.appendChild(block);
}

function renderReportCard(evaluation, labelText = "Diamond", inputDiagnostics = null) {
  const card = document.createElement("article");
  card.className = "report-card";

  card.appendChild(buildResultHero(evaluation, labelText, inputDiagnostics));

  const meterGroup = document.createElement("div");
  meterGroup.className = "meter-group";
  meterGroup.appendChild(renderMeterRow("Brightness", evaluation.brightness.score));
  meterGroup.appendChild(renderMeterRow("Fire", evaluation.fire.score));
  meterGroup.appendChild(renderMeterRow("Risk", evaluation.risk.score));
  card.appendChild(meterGroup);

  card.appendChild(buildRedFlagsBlock(evaluation));
  card.appendChild(buildSpreadBlock(evaluation));
  card.appendChild(buildValueBlock(evaluation));

  const details = document.createElement("details");
  details.className = "breakdown";
  const summary = document.createElement("summary");
  summary.textContent = "Show full breakdown";
  details.appendChild(summary);
  details.appendChild(buildHcaLikeBlock(evaluation.hcaLike));
  details.appendChild(buildResearchCriteriaBlock(evaluation));
  details.appendChild(buildSpecSnapshotBlock(evaluation));
  details.appendChild(buildShineChecklistBlock(evaluation));
  const qualityBlock = buildInputQualityBlock(inputDiagnostics);
  if (qualityBlock) details.appendChild(qualityBlock);
  card.appendChild(details);

  return card;
}

function categoryDifferenceText(item) {
  // Hide the noisy "(difference 0)" suffix and skip it for non-numeric winners
  // like "N/A (round-only metric)" or "Diamond A (only comparable one)".
  if (!item.difference || item.difference <= 0) return item.winner;
  return `${item.winner} (difference ${item.difference})`;
}

function renderCompare(compareData, diagnostics = null) {
  const container = document.getElementById("compare-result");
  container.textContent = "";

  const cards = document.createElement("div");
  cards.className = "result-grid";
  cards.append(
    renderReportCard(compareData.diamondA, "Diamond A", diagnostics?.diamondA || null),
    renderReportCard(compareData.diamondB, "Diamond B", diagnostics?.diamondB || null)
  );

  const summary = document.createElement("section");
  summary.className = "compare-summary";
  const h3 = document.createElement("h3");
  h3.textContent = "Winner by Category";
  const list = document.createElement("ul");
  list.className = "compare-pill-list";

  compareData.winnerByCategory.forEach((item) => {
    const li = document.createElement("li");
    li.className = "compare-pill";
    li.textContent = `${item.category}: ${categoryDifferenceText(item)}`;
    list.appendChild(li);
  });

  const overall = document.createElement("p");
  overall.className = "note";
  overall.textContent = `Overall comparison: ${categoryDifferenceText(compareData.overall)}.`;
  summary.append(h3, list, overall);

  const tradeoffs = document.createElement("section");
  tradeoffs.className = "tradeoffs";
  const tHead = document.createElement("h3");
  tHead.textContent = "Tradeoffs";

  const tList = document.createElement("ul");
  const pushTradeoff = (label, items) => {
    const li = document.createElement("li");
    li.textContent = `${label}: ${items.length ? items.join(" | ") : "No strong signals"}`;
    tList.appendChild(li);
  };

  pushTradeoff("Diamond A Pros", compareData.diamondA.tradeoffs.pros);
  pushTradeoff("Diamond A Cons", compareData.diamondA.tradeoffs.cons);
  pushTradeoff("Diamond B Pros", compareData.diamondB.tradeoffs.pros);
  pushTradeoff("Diamond B Cons", compareData.diamondB.tradeoffs.cons);

  tradeoffs.append(tHead, tList);

  container.append(cards, summary, tradeoffs);
}

function renderRuntimeError(container, context, error) {
  container.textContent = "";
  const block = document.createElement("section");
  block.className = "compare-summary";
  const title = document.createElement("h3");
  title.textContent = "Runtime Error";
  const detail = document.createElement("p");
  const message = error instanceof Error ? error.message : String(error);
  detail.textContent = `${context}: ${message}`;
  block.append(title, detail);
  container.appendChild(block);
  console.error(context, error);
}

function focusFirstCardTitle(container) {
  const firstTitle = container.querySelector(".card-title");
  if (firstTitle) firstTitle.focus();
}

function bindTabs() {
  const buttons = [...document.querySelectorAll(".tab-btn")];
  const panels = {
    single: document.getElementById("panel-single"),
    compare: document.getElementById("panel-compare"),
  };

  const activateTab = (button, { focusButton = true } = {}) => {
    const tab = button.dataset.tab;
    buttons.forEach((btn) => {
      const active = btn === button;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      // Roving tabindex: only the active tab is in the Tab order (WAI-ARIA tabs).
      btn.setAttribute("tabindex", active ? "0" : "-1");
      if (active && focusButton) btn.focus();
    });

    Object.entries(panels).forEach(([key, panel]) => {
      panel.classList.toggle("is-active", key === tab);
    });
  };

  buttons.forEach((button, index) => {
    button.setAttribute("tabindex", button.classList.contains("is-active") ? "0" : "-1");
    button.addEventListener("click", () => activateTab(button, { focusButton: false }));
    button.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        activateTab(buttons[(index + 1) % buttons.length]);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        activateTab(buttons[(index - 1 + buttons.length) % buttons.length]);
      } else if (event.key === "Home") {
        event.preventDefault();
        activateTab(buttons[0]);
      } else if (event.key === "End") {
        event.preventDefault();
        activateTab(buttons[buttons.length - 1]);
      }
    });
  });
}

async function loadBenchmarks() {
  try {
    const response = await fetch("./data/benchmarks.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    benchmarkState.bands = Array.isArray(payload.bands) ? payload.bands : [];
    benchmarkState.metadata = payload.metadata || null;
    benchmarkState.loaded = true;
    benchmarkState.loadError = null;
  } catch (error) {
    benchmarkState.bands = [];
    benchmarkState.metadata = null;
    benchmarkState.loaded = false;
    benchmarkState.loadError = error;
  }
}

function renderBenchmarkStatus() {
  const notice = document.getElementById("app-notice");
  if (notice) {
    if (benchmarkState.loadError) {
      notice.hidden = false;
      notice.textContent =
        "Price reference data could not be loaded, so value checks are unavailable. Cut, fire, brightness, and risk scoring still work.";
    } else {
      notice.hidden = true;
    }
  }

  const dateNode = document.getElementById("benchmark-date");
  if (dateNode && benchmarkState.metadata?.updated_on) {
    dateNode.textContent = benchmarkState.metadata.updated_on;
  }
}

function bindFormUtilities() {
  const singleForm = document.getElementById("single-form");
  const compareForm = document.getElementById("compare-form");
  if (!singleForm || !compareForm) return;

  document.getElementById("single-use-sample")?.addEventListener("click", () => applySampleProfile(singleForm, "single", SAMPLE_PROFILE));
  document.getElementById("single-clear")?.addEventListener("click", () => clearDiamondFields(singleForm, "single"));
  document.getElementById("compare-a-use-sample")?.addEventListener("click", () => applySampleProfile(compareForm, "a", COMPARE_SAMPLE_A));
  document.getElementById("compare-a-clear")?.addEventListener("click", () => clearDiamondFields(compareForm, "a"));
  document.getElementById("compare-b-use-sample")?.addEventListener("click", () => applySampleProfile(compareForm, "b", COMPARE_SAMPLE_B));
  document.getElementById("compare-b-clear")?.addEventListener("click", () => clearDiamondFields(compareForm, "b"));
}

function init() {
  renderFields("single-fields", "single");
  renderFields("compare-a-fields", "a");
  renderFields("compare-b-fields", "b");
  const singleForm = document.getElementById("single-form");
  const compareForm = document.getElementById("compare-form");
  if (singleForm) applySampleProfile(singleForm, "single", SAMPLE_PROFILE);
  if (compareForm) {
    applySampleProfile(compareForm, "a", COMPARE_SAMPLE_A);
    applySampleProfile(compareForm, "b", COMPARE_SAMPLE_B);
  }
  bindFormUtilities();
  bindTabs();

  const singleResult = document.getElementById("single-result");
  const singleStatus = document.getElementById("single-status");
  if (singleForm && singleResult) {
    singleForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFieldErrors(singleForm, "single");
      try {
        const diamond = readDiamond(singleForm, "single");
        const diagnostics = validateDiamondInput(diamond, "Diamond");
        if (diagnostics.errors.length) {
          renderInputIssues(singleResult, [{ ...diagnostics, prefix: "single" }]);
          const firstInvalid = showFieldErrors(singleForm, "single", diagnostics.errors);
          if (firstInvalid) {
            firstInvalid.focus();
            firstInvalid.scrollIntoView({ block: "center", behavior: "smooth" });
          }
          setStatus(singleStatus, `Found ${diagnostics.errors.length} input issue(s). Please correct the highlighted fields.`);
          return;
        }

        await benchmarksReady;
        const evaluation = evaluateDiamond(diamond, benchmarkState.bands);

        singleResult.textContent = "";
        const grid = document.createElement("div");
        grid.className = "result-grid";
        grid.appendChild(renderReportCard(evaluation, "Diamond", diagnostics));
        singleResult.appendChild(grid);
        focusFirstCardTitle(singleResult);

        const decision = decisionFromEvaluation(evaluation);
        setStatus(singleStatus, `Report ready: ${decision.title}, grade ${evaluation.overall.grade}, overall ${evaluation.overall.score} of 100.`);
      } catch (error) {
        renderRuntimeError(singleResult, "Failed to evaluate the diamond", error);
        setStatus(singleStatus, "Something went wrong while evaluating the diamond.");
      }
    });
  }

  const compareResult = document.getElementById("compare-result");
  const compareStatus = document.getElementById("compare-status");
  if (compareForm && compareResult) {
    compareForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFieldErrors(compareForm, "a");
      clearFieldErrors(compareForm, "b");
      try {
        const diamondA = readDiamond(compareForm, "a");
        const diamondB = readDiamond(compareForm, "b");
        const diagnosticsA = validateDiamondInput(diamondA, "Diamond A");
        const diagnosticsB = validateDiamondInput(diamondB, "Diamond B");
        if (diagnosticsA.errors.length || diagnosticsB.errors.length) {
          renderInputIssues(compareResult, [
            { ...diagnosticsA, prefix: "a" },
            { ...diagnosticsB, prefix: "b" },
          ]);
          const firstInvalid =
            showFieldErrors(compareForm, "a", diagnosticsA.errors) ||
            showFieldErrors(compareForm, "b", diagnosticsB.errors);
          if (firstInvalid) {
            firstInvalid.focus();
            firstInvalid.scrollIntoView({ block: "center", behavior: "smooth" });
          }
          const total = diagnosticsA.errors.length + diagnosticsB.errors.length;
          setStatus(compareStatus, `Found ${total} input issue(s). Please correct the highlighted fields.`);
          return;
        }

        await benchmarksReady;
        const compareData = compareDiamonds(diamondA, diamondB, benchmarkState.bands);
        renderCompare(compareData, { diamondA: diagnosticsA, diamondB: diagnosticsB });
        focusFirstCardTitle(compareResult);
        setStatus(compareStatus, `Comparison ready. Overall: ${categoryDifferenceText(compareData.overall)}.`);
      } catch (error) {
        renderRuntimeError(compareResult, "Failed to compare diamonds", error);
        setStatus(compareStatus, "Something went wrong while comparing the diamonds.");
      }
    });
  }

  // Inputs and handlers are wired immediately; benchmark data loads in parallel
  // and the submit handlers await it before computing a value check.
  benchmarksReady.then(renderBenchmarkStatus);
}

benchmarksReady = loadBenchmarks();
init();
