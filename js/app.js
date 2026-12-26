// js/app.js — CareRoute Lite v2 Main UI Controller (ES Module)

import { loadCareRouteData, predictLongStay } from './model.js';
import { analyzePetPhoto, buildListingCoachTips } from './photoCoach.js';
import {
  CARE_TIERS,
  recommendCareTier,
  computeFeeComparison,
  generateAppealCopy,
  buildWhatsAppShareUrl
} from './fundraiser.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

let CTX = null;
let lastScore = null;
let lastCoachTips = [];
let selectedTier = { ...CARE_TIERS[2] };
let manualTierOverride = false;
let activeLang = 'en';
let previewObjectUrl = null;

function readFormInput() {
  const num = (id) => Number($(id)?.value);
  return {
    rawName: $('petName')?.value.trim() || '',
    desc: $('desc')?.value || '',
    Type: num('Type'),
    Age: num('Age'),
    Breed1: num('Breed1'),
    Breed2: num('Breed2'),
    Gender: num('Gender'),
    Color1: num('Color1'),
    Color2: num('Color2'),
    Color3: num('Color3'),
    MaturitySize: num('MaturitySize'),
    FurLength: num('FurLength'),
    Vaccinated: num('Vaccinated'),
    Dewormed: num('Dewormed'),
    Sterilized: num('Sterilized'),
    Health: num('Health'),
    Quantity: num('Quantity'),
    Fee: num('Fee'),
    State: num('State'),
    VideoAmt: num('VideoAmt'),
    PhotoAmt: num('PhotoAmt')
  };
}

function populateSelect(id, values, preferred, labelFn) {
  const sel = $(id);
  if (!sel || !Array.isArray(values)) return;
  sel.innerHTML = values
    .map((v) => `<option value="${v}">${esc(labelFn(v))}</option>`)
    .join('');
  if (values.includes(preferred)) sel.value = String(preferred);
}

function setActiveTier(rm) {
  const found = CARE_TIERS.find((t) => t.rm === Number(rm)) || CARE_TIERS[2];
  selectedTier = { ...found };
  document.querySelectorAll('.tier').forEach((el) => {
    el.classList.toggle('active', Number(el.dataset.rm) === selectedTier.rm);
  });
  if ($('donAmt')) $('donAmt').value = String(selectedTier.rm);
  renderFeeTable();
  renderCopy();
}

function renderFeeTable() {
  const amt = Number($('donAmt')?.value) || 15;
  const { rows, savedVsCard } = computeFeeComparison(amt);
  if ($('donAmtVal')) $('donAmtVal').textContent = `RM ${amt}`;
  if ($('feeRows')) {
    $('feeRows').innerHTML = rows
      .map(
        (r) =>
          `<tr class="${r.highlight ? 'hl' : ''}">` +
          `<td>${esc(r.name)}</td>` +
          `<td>RM ${r.fee.toFixed(2)} (${r.feePct.toFixed(1)}%)</td>` +
          `<td>RM ${r.net.toFixed(2)} (${r.netPct.toFixed(1)}%)</td>` +
          `</tr>`
      )
      .join('');
  }
  if ($('feeSavingsNote')) {
    $('feeSavingsNote').textContent =
      `DuitNow QR saves ~RM ${savedVsCard.toFixed(2)} vs Card on a RM ${amt} micro-donation (illustrative).`;
  }
}

function renderCopy() {
  const listing = lastScore ? lastScore.listing : readFormInput();
  const text = generateAppealCopy({
    listing,
    calProb: lastScore?.calProb,
    tier: selectedTier,
    lang: activeLang
  });
  if ($('copyOut')) $('copyOut').value = text;
}

function renderCoachList(tips) {
  lastCoachTips = tips;
  const ul = $('coachList');
  if (!ul) return;

  if (!tips.length) {
    ul.innerHTML =
      '<li><strong>Strong listing fundamentals!</strong> Keep photos fresh and share your RM sponsorship ask across local rescue groups.</li>';
    return;
  }

  ul.innerHTML = tips
    .map((t, idx) => {
      const sign = t.deltaPp >= 0 ? '+' : '';
      const deltaClass = t.deltaPp < -0.5 ? 'low' : t.deltaPp > 0.5 ? 'high' : 'mid';
      return (
        `<li class="coach-item">` +
        `<div class="coach-top">` +
        `<div>` +
        `<strong>${esc(t.title)}</strong> ` +
        `<span class="badge ${deltaClass}">${(t.nextProb * 100).toFixed(1)}% (${sign}${t.deltaPp.toFixed(1)} pp)</span>` +
        `</div>` +
        `<button type="button" class="chip-btn apply-coach-btn" data-coach-idx="${idx}">Apply</button>` +
        `</div>` +
        (t.note ? `<div class="small" style="margin-top:4px;">${esc(t.note)}</div>` : '') +
        `</li>`
      );
    })
    .join('');
}

function updateScoreUI() {
  if (!CTX) return;
  const raw = readFormInput();
  const res = predictLongStay(CTX, raw);
  lastScore = res;

  const thr = CTX.threshold;
  const pct = res.calProb * 100;
  $('calProb').textContent = `${pct.toFixed(1)}%`;
  $('rawProb').textContent = `${(res.rawProb * 100).toFixed(1)}%`;
  $('rawLogit').textContent = res.logit.toFixed(3);
  $('photoPerPet').textContent = (res.listing.PhotoAmt / Math.max(1, res.listing.Quantity)).toFixed(1);
  $('thrLabel').textContent = `${Math.round(thr * 100)}%`;

  const fill = $('meterFill');
  const badge = $('riskBadge');
  fill.style.width = `${Math.min(100, pct)}%`;
  $('meterThr').style.left = `${thr * 100}%`;

  if (res.calProb >= 0.45) {
    badge.className = 'badge high';
    badge.textContent = 'High Priority';
    fill.style.background = '#b42318';
  } else if (res.calProb >= thr) {
    badge.className = 'badge mid';
    badge.textContent = 'Elevated Risk (≥ Threshold)';
    fill.style.background = '#c26d1f';
  } else {
    badge.className = 'badge low';
    badge.textContent = 'Lower Risk';
    fill.style.background = '#067647';
  }

  const tips = buildListingCoachTips(CTX, res);
  renderCoachList(tips);

  const rec = recommendCareTier(res.listing, res.calProb);
  if ($('tierRecNote')) {
    $('tierRecNote').textContent = `RM ${rec.rm} (${rec.label}) — ${rec.reason}`;
  }
  if (!manualTierOverride) {
    setActiveTier(rec.rm);
  } else {
    renderCopy();
  }
}

function applyPatchToForm(patch) {
  Object.entries(patch || {}).forEach(([key, val]) => {
    const el = $(key);
    if (el) el.value = String(val);
  });
  updateScoreUI();
}

function applyPreset(p) {
  const map = {
    petName: p.name,
    Type: p.Type,
    Age: p.Age,
    PhotoAmt: p.PhotoAmt,
    Quantity: p.Quantity,
    Fee: p.Fee,
    VideoAmt: p.VideoAmt,
    Vaccinated: p.Vaccinated,
    Sterilized: p.Sterilized,
    Dewormed: p.Dewormed,
    Health: p.Health,
    desc: p.desc
  };
  Object.entries(map).forEach(([id, v]) => {
    if ($(id)) $(id).value = String(v);
  });
  if (CTX?.model?.categories_map?.Breed1?.includes(p.Breed1) && $('Breed1')) {
    $('Breed1').value = String(p.Breed1);
  }
  manualTierOverride = false;
  updateScoreUI();
}

async function handlePhotoUpload(file) {
  const out = $('photoResult');
  if (!file || !out) return;
  out.style.display = 'block';
  out.innerHTML = '<p class="small" style="margin:0;">Analyzing photo pixels in-browser...</p>';

  try {
    const stats = await analyzePetPhoto(file);
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = URL.createObjectURL(file);

    const badgeCls = stats.score >= 80 ? 'low' : stats.score >= 55 ? 'mid' : 'high';
    out.innerHTML =
      `<div class="photo-report">` +
      `<img src="${previewObjectUrl}" alt="Uploaded pet photo preview" class="photo-thumb" />` +
      `<div style="flex:1;min-width:0;">` +
      `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
      `<strong>Photo Quality: ${stats.score}/100</strong>` +
      `<span class="badge ${badgeCls}">${esc(stats.grade)}</span>` +
      `</div>` +
      `<div class="small" style="margin:4px 0;">${stats.width}×${stats.height}px · Light ${stats.brightness} · Sharpness ${stats.sharpness} · Contrast ${stats.contrast}</div>` +
      `<ul class="photo-tips">${stats.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` +
      `<button type="button" class="chip-btn" id="bumpPhotoBtn" style="margin-top:6px;">+1 Photo Count &amp; Re-Score</button>` +
      `</div>` +
      `</div>`;

    $('bumpPhotoBtn')?.addEventListener('click', () => {
      const inp = $('PhotoAmt');
      if (!inp) return;
      inp.value = String(Math.min(30, (Number(inp.value) || 0) + 1));
      updateScoreUI();
    });
  } catch (err) {
    out.innerHTML = `<div class="note err" style="margin:0;">${esc(err.message)}</div>`;
  }
}

function renderReport() {
  const REPORT = CTX?.report;
  if (!REPORT) return;
  $('cvMeta').textContent =
    `CV: ${REPORT.cv_strategy} · Rows: ${REPORT.rows} · Long-stay rate: ${(REPORT.long_stay_rate * 100).toFixed(2)}%`;

  $('benchRows').innerHTML = REPORT.results
    .map(
      (r) =>
        `<tr class="${r.model === 'LightGBM Platt' ? 'hl' : ''}">` +
        `<td>${esc(r.model)}</td>` +
        `<td>${Number(r.roc_auc).toFixed(4)}</td>` +
        `<td>${Number(r.pr_auc).toFixed(4)}</td>` +
        `<td>${Number(r.logloss).toFixed(4)}</td>` +
        `<td>${Number(r.brier).toFixed(4)}</td>` +
        `<td>${Number(r.ece).toFixed(4)}</td>` +
        `</tr>`
    )
    .join('');

  const maxGain = Math.max(1, ...REPORT.top_features.map((f) => f.gain));
  $('featBars').innerHTML = REPORT.top_features
    .slice(0, 12)
    .map(
      (f) =>
        `<div class="bar-row">` +
        `<span style="overflow:hidden;text-overflow:ellipsis;">${esc(f.feature)}</span>` +
        `<div class="bar-track"><div class="bar-fill" style="width:${(f.gain / maxGain) * 100}%"></div></div>` +
        `<span style="text-align:right;color:var(--muted);">${Math.round(f.gain)}</span>` +
        `</div>`
    )
    .join('');

  renderSlice();
}

function renderSlice() {
  const REPORT = CTX?.report;
  if (!REPORT?.error_analysis) return;
  const data = REPORT.error_analysis[$('sliceSelect').value] || {};
  $('sliceChart').innerHTML = Object.entries(data)
    .map(
      ([k, v]) =>
        `<div class="bar-row" style="grid-template-columns:90px 1fr 125px;">` +
        `<span><strong>${esc(k)}</strong> <span class="small">(n=${v.n})</span></span>` +
        `<div>` +
        `<div class="bar-track" style="height:10px;"><div class="bar-fill coral" style="width:${Math.min(100, v.actual * 100)}%"></div></div>` +
        `<div class="bar-track" style="height:6px;margin-top:3px;"><div class="bar-fill" style="background:#334155;width:${Math.min(100, v.pred * 100)}%"></div></div>` +
        `</div>` +
        `<span class="small" style="text-align:right;">Act ${(v.actual * 100).toFixed(1)}% / Pred ${(v.pred * 100).toFixed(1)}%</span>` +
        `</div>`
    )
    .join('');
}

function bindEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) =>
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn, .panel').forEach((el) => el.classList.remove('active'));
      btn.classList.add('active');
      $(`tab-${btn.dataset.tab}`)?.classList.add('active');
    })
  );

  document.querySelectorAll('.tier').forEach((t) =>
    t.addEventListener('click', () => {
      manualTierOverride = true;
      setActiveTier(Number(t.dataset.rm));
    })
  );

  document.querySelectorAll('.lang-btn').forEach((b) =>
    b.addEventListener('click', () => {
      document.querySelectorAll('.lang-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      activeLang = b.dataset.lang;
      renderCopy();
    })
  );

  $('donAmt')?.addEventListener('input', renderFeeTable);
  $('sliceSelect')?.addEventListener('change', renderSlice);

  $('coachList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.apply-coach-btn');
    if (!btn) return;
    const tip = lastCoachTips[Number(btn.dataset.coachIdx)];
    if (tip?.patch) applyPatchToForm(tip.patch);
  });

  $('photoFile')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handlePhotoUpload(file);
  });

  $('copyBtn')?.addEventListener('click', async () => {
    const ta = $('copyOut');
    if (!ta) return;
    try {
      await navigator.clipboard.writeText(ta.value);
    } catch {
      ta.select();
      document.execCommand('copy');
    }
    $('copyStatus').textContent = 'Copied!';
    setTimeout(() => {
      $('copyStatus').textContent = '';
    }, 2000);
  });

  $('waShareBtn')?.addEventListener('click', () => {
    const text = $('copyOut')?.value || '';
    if (!text) return;
    window.open(buildWhatsAppShareUrl(text), '_blank', 'noopener,noreferrer');
  });

  $('presetUrgent')?.addEventListener('click', () =>
    applyPreset({
      name: 'Kopi', Type: 1, Age: 36, PhotoAmt: 0, Quantity: 1, Fee: 0, VideoAmt: 0,
      Vaccinated: 2, Sterilized: 2, Dewormed: 2, Health: 1, Breed1: 307,
      desc: 'Friendly older rescue looking for a calm home.'
    })
  );
  $('presetMid')?.addEventListener('click', () =>
    applyPreset({
      name: 'Milo', Type: 2, Age: 12, PhotoAmt: 2, Quantity: 1, Fee: 0, VideoAmt: 0,
      Vaccinated: 1, Sterilized: 1, Dewormed: 1, Health: 1, Breed1: 266,
      desc: 'Calm indoor cat who enjoys sunny windows and gentle pats. Message us on WhatsApp to visit.'
    })
  );
  $('presetFast')?.addEventListener('click', () =>
    applyPreset({
      name: 'Oren', Type: 1, Age: 2, PhotoAmt: 6, Quantity: 1, Fee: 0, VideoAmt: 1,
      Vaccinated: 1, Sterilized: 2, Dewormed: 1, Health: 1, Breed1: 307,
      desc: 'Playful healthy puppy raised with foster kids and socialized with pets. Dewormed and vaccinated with clinic card. WhatsApp 0123456789 to arrange a weekend meet-and-greet.'
    })
  );

  $('petForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    updateScoreUI();
  });
  $('petForm')?.addEventListener('change', updateScoreUI);

  // Tab 3: Anti-bot guard + clinic payout simulation
  let recentTs = [];
  const seen = new Set();
  const gLog = $('guardLog');
  const logG = (m) => {
    if (!gLog) return;
    gLog.innerHTML = `[${new Date().toLocaleTimeString()}] ${esc(m)}<br/>` + gLog.innerHTML;
  };

  $('pledgeForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const now = Date.now();
    recentTs = recentTs.filter((t) => now - t < 60000);
    const hp = $('simBot').checked ? 'spam-bot.tld' : $('hpWebsite').value;
    const name = $('donorName').value.trim();
    const rm = Number($('pledgeRm').value) || 0;
    const sig = `${name}|${rm}|${$('pledgeNote').value.trim()}`.toLowerCase();

    if (hp.trim()) return logG('BLOCKED: Honeypot field filled (likely bot).');
    if (recentTs.length >= 3) return logG('BLOCKED: Velocity limit hit (max 3 pledges / 60s).');
    if (seen.has(sig)) return logG('BLOCKED: Duplicate pledge payload detected.');
    recentTs.push(now);
    seen.add(sig);
    logG(`ACCEPTED (demo): RM ${rm.toFixed(2)} from ${name || 'Anonymous'}.`);
  });

  $('clearLogBtn')?.addEventListener('click', () => {
    recentTs = [];
    seen.clear();
    if (gLog) gLog.textContent = 'Guard state cleared.';
  });

  let payoutStage = 0;
  const stageNotes = [
    '<strong>Stage 1 — Funds Held:</strong> RM 80.00 pledged in escrow simulation. Payout locked until vet invoice is reviewed.',
    '<strong>Stage 2 — Clinic Invoice Attached:</strong> Clinic registration ID &amp; itemized receipt (RM 80.00) submitted for verification.',
    '<strong>Stage 3 — Verified Match:</strong> Pet ID, vaccination date, and itemized receipt confirmed by shelter moderator.',
    '<strong>Stage 4 — Direct Clinic Payout Released (Demo):</strong> RM 80.00 routed directly to registered vet clinic account.'
  ];
  const renderPayout = (flagged = false) => {
    document.querySelectorAll('#payoutSteps .step').forEach((el) => {
      const s = Number(el.dataset.s);
      el.className = 'step' + (s < payoutStage ? ' done' : s === payoutStage ? ' cur' : '');
    });
    const box = $('payoutStatus');
    if (!box) return;
    box.className = flagged ? 'note err' : 'note';
    box.innerHTML = flagged
      ? '<strong>HOLD — Invoice Flagged:</strong> Potential duplicate/mismatch detected. Funds remain locked.'
      : stageNotes[payoutStage];
  };

  $('nextStageBtn')?.addEventListener('click', () => {
    if (payoutStage < 3) payoutStage += 1;
    renderPayout(false);
  });
  $('flagStageBtn')?.addEventListener('click', () => renderPayout(true));
  $('resetStageBtn')?.addEventListener('click', () => {
    payoutStage = 0;
    renderPayout(false);
  });
}

async function init() {
  bindEvents();
  renderFeeTable();

  try {
    CTX = await loadCareRouteData('./careroute_v2_lgbm.json', './careroute_v2_report.json');
    populateSelect('Breed1', CTX.model.categories_map?.Breed1, 307, (v) => `Code ${v}`);
    populateSelect('Breed2', CTX.model.categories_map?.Breed2, 0, (v) => (v === 0 ? '0 (None)' : `Code ${v}`));
    populateSelect('State', CTX.model.categories_map?.State, 41326, (v) => `Code ${v}`);

    $('statusDot').className = 'dot ok';
    $('statusText').textContent = `LGBM + Platt Live (${CTX.treeCount} trees)`;
    updateScoreUI();
    renderReport();
  } catch (err) {
    $('statusDot').className = 'dot err';
    $('statusText').textContent = 'Model load error';
    const box = $('loadError');
    if (box) {
      box.style.display = 'block';
      box.innerHTML =
        `<strong>Could not load local JSON model:</strong> ${esc(err.message)} (Open via GitHub Pages HTTPS.)`;
    }
  }
}

init();
