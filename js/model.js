// js/model.js — CareRoute Lite v2 (In-Browser LightGBM + Platt Calibration)

export const sigmoid = (z) => 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, z))));

function compileTree(node) {
  if (!node || node.leaf_value !== undefined) return;
  if (node.decision_type === '==') {
    node._catSet = new Set(String(node.threshold).split('||').map(Number));
  }
  compileTree(node.left_child);
  compileTree(node.right_child);
}

function evalTree(node, x) {
  while (node.leaf_value === undefined) {
    const v = x[node.split_feature];
    const missing = v === null || v === undefined || Number.isNaN(v);
    if (node.decision_type === '==') {
      node = (missing || v < 0)
        ? (node.default_left ? node.left_child : node.right_child)
        : (node._catSet.has(v) ? node.left_child : node.right_child);
    } else if (
      (node.missing_type === 'NaN' && missing) ||
      (node.missing_type === 'Zero' && (missing || v === 0))
    ) {
      node = node.default_left ? node.left_child : node.right_child;
    } else {
      node = (missing ? 0 : v) <= node.threshold ? node.left_child : node.right_child;
    }
  }
  return node.leaf_value;
}

export async function loadCareRouteData(
  modelUrl = './careroute_v2_lgbm.json',
  reportUrl = './careroute_v2_report.json'
) {
  const [mRes, rRes] = await Promise.all([
    fetch(modelUrl, { cache: 'no-cache' }),
    fetch(reportUrl, { cache: 'no-cache' })
  ]);
  if (!mRes.ok || !rRes.ok) {
    throw new Error(`HTTP ${mRes.status}/${rRes.status} — ensure both JSON files sit next to index.html.`);
  }
  const model = await mRes.json();
  const report = await rRes.json();

  const catLookup = {};
  Object.entries(model.categories_map || {}).forEach(([col, vals]) => {
    catLookup[col] = new Map(vals.map((v, i) => [v, i]));
  });
  model.lgbm_dump.tree_info.forEach((t) => compileTree(t.tree_structure));

  return {
    model,
    report,
    catLookup,
    threshold: model.recommended_threshold ?? 0.28,
    treeCount: model.lgbm_dump.tree_info.length
  };
}

export function normalizeListing(raw) {
  const rawName = String(raw.rawName ?? raw.petName ?? '').trim();
  const desc = String(raw.desc ?? '');
  const dt = desc.trim();
  const num = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  return {
    rawName,
    petName: rawName || 'this pet',
    has_name: rawName.length > 0 ? 1 : 0,
    name_len: rawName.length,
    desc,
    has_desc: dt.length > 0 ? 1 : 0,
    desc_len: dt.length,
    desc_words: dt ? dt.split(/\s+/).length : 0,
    desc_exclam: (desc.match(/!/g) || []).length,
    desc_upper_ratio: desc.length ? (desc.match(/[A-Z]/g) || []).length / desc.length : 0,
    desc_has_contact: /(01\d|\+?60|whatsapp|wa\.me|call|sms|pm\b|dm\b|@|\.com|http|facebook|fb\b|instagram|ig\b|\d{7,})/i.test(desc) ? 1 : 0,
    Type: num(raw.Type, 1),
    Age: Math.max(0, num(raw.Age, 0)),
    Breed1: num(raw.Breed1, 0),
    Breed2: num(raw.Breed2, 0),
    Gender: num(raw.Gender, 2),
    Color1: num(raw.Color1, 2),
    Color2: num(raw.Color2, 0),
    Color3: num(raw.Color3, 0),
    MaturitySize: num(raw.MaturitySize, 2),
    FurLength: num(raw.FurLength, 1),
    Vaccinated: num(raw.Vaccinated, 2),
    Dewormed: num(raw.Dewormed, 2),
    Sterilized: num(raw.Sterilized, 2),
    Health: num(raw.Health, 1),
    Quantity: Math.max(1, num(raw.Quantity, 1)),
    Fee: Math.max(0, num(raw.Fee, 0)),
    State: num(raw.State, 41326),
    VideoAmt: Math.max(0, num(raw.VideoAmt, 0)),
    PhotoAmt: Math.max(0, num(raw.PhotoAmt, 0))
  };
}

export function buildFeatureVec(ctx, rawListing) {
  const d = normalizeListing(rawListing);
  const derived = {
    ...d,
    is_free: d.Fee === 0 ? 1 : 0,
    log_fee: Math.log1p(d.Fee),
    log_age: Math.log1p(d.Age),
    has_breed2: d.Breed2 !== 0 ? 1 : 0,
    num_colors: [d.Color1, d.Color2, d.Color3].filter((c) => c > 0).length,
    photo_per_pet: d.PhotoAmt / Math.max(1, d.Quantity),
    med_code1_cnt: [d.Vaccinated, d.Dewormed, d.Sterilized].filter((v) => v === 1).length
  };

  return ctx.model.feature_order.map((col) => {
    if (ctx.catLookup[col]) {
      const idx = ctx.catLookup[col].get(derived[col]);
      return idx === undefined ? -1 : idx;
    }
    return derived[col];
  });
}

export function predictLongStay(ctx, rawListing) {
  const listing = normalizeListing(rawListing);
  const x = buildFeatureVec(ctx, listing);
  const trees = ctx.model.lgbm_dump.tree_info;
  let logit = 0;
  for (let i = 0; i < trees.length; i++) {
    logit += evalTree(trees[i].tree_structure, x);
  }
  const platt = ctx.model.platt || ctx.report?.platt_params_lgbm || { a: 1, b: 0 };
  const rawProb = sigmoid(logit);
  const calProb = sigmoid(platt.a * logit + platt.b);
  return {
    listing,
    logit,
    rawProb,
    calProb,
    isPriority: calProb >= ctx.threshold
  };
}

export function evaluateCounterfactual(ctx, baseListing, patch) {
  const base = predictLongStay(ctx, baseListing);
  const next = predictLongStay(ctx, { ...baseListing, ...patch });
  return {
    baseProb: base.calProb,
    nextProb: next.calProb,
    deltaPp: (next.calProb - base.calProb) * 100
  };
}
