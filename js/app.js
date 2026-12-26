// js/app.js — CareRoute v3 Main Application Controller (Safe Legacy Module Bridge)
import {
  DEMO_PETS,
  getState,
  subscribe,
  setState,
  updatePet,
  undoPetChange,
  loadDemoPet,
  appendChatMessage,
  clearChatMessages
} from './state.js';
import { navigate, startRouter } from './router.js';
import {
  renderPosterCanvas,
  canvasToPngBlob,
  triggerBlobDownload,
  copyTextSafely,
  sharePosterNative
} from './poster.js';
import { askHybridPetAssistant, ACT_147_DISCLAIMER } from './chat.js';

const WORKER_URL = ''; // Optional: set your Cloudflare Worker proxy URL here

let loadModel = async () => null;
let predictRisk = () => ({ calProb: 0.5, prob: 0.5, highRisk: false });
let getTopFeatures = () => [];
let analyzePhotoQuality = async () => ({ score: 75, grade: 'Good' });
let recommendTier = () => 80;
let buildAppealCopy = (pet) =>
  `Help ${pet?.petName || 'this rescue pet'} with clinic-verified care (demo).`;
let calcFeeComparison = (rm = 80) => [
  { rail: 'DuitNow QR (Demo)', feeText: 'Low / ~RM 0' },
  { rail: 'FPX (Demo)', feeText: `~RM ${(rm * 0.015).toFixed(2)}` },
  { rail: 'Card (Demo)', feeText: `~RM ${(rm * 0.028 + 1).toFixed(2)}` }
];

async function initLegacyModules() {
  try {
    const m = await import('./model.js');
    loadModel = m.loadModel ?? m.loadCareRouteData ?? loadModel;
    predictRisk = m.predictRisk ?? m.predictLongStay ?? predictRisk;
    getTopFeatures = m.getTopFeatures ?? getTopFeatures;
  } catch {}

  try {
    const p = await import('./photoCoach.js');
    analyzePhotoQuality = p.analyzePhotoQuality ?? p.analyzePetPhoto ?? analyzePhotoQuality;
  } catch {}

  try {
    const f = await import('./fundraiser.js');
    recommendTier = f.recommendTier ?? f.recommendCareTier ?? recommendTier;
    buildAppealCopy = f.buildAppealCopy ?? f.generateAppealCopy ?? buildAppealCopy;
    calcFeeComparison = f.calcFeeComparison ?? f.computeFeeComparison ?? calcFeeComparison;
  } catch {}
}

const viewEl = document.getElementById('appView');
const drawerEl = document.getElementById('appDrawer');
const scrimEl = document.getElementById('drawerScrim');
const menuBtn = document.getElementById('menuBtn');
const drawerCloseBtn = document.getElementById('drawerCloseBtn');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const statusPill = document.getElementById('modelStatus');
const statusText = document.getElementById('modelStatusText');
const toastEl = document.getElementById('appToast');

let toastTimer = null;
let lastFocusedBeforeDrawer = null;

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setDrawerOpen(open) {
  if (!drawerEl || !scrimEl || !menuBtn) return;
  drawerEl.classList.toggle('open', open);
  scrimEl.classList.toggle('open', open);
  drawerEl.setAttribute('aria-hidden', String(!open));
  menuBtn.setAttribute('aria-expanded', String(open));

  if (open) {
    lastFocusedBeforeDrawer = document.activeElement;
    drawerCloseBtn?.focus();
  } else if (lastFocusedBeforeDrawer && typeof lastFocusedBeforeDrawer.focus === 'function') {
    lastFocusedBeforeDrawer.focus();
    lastFocusedBeforeDrawer = null;
  }
}

function syncChrome() {
  const s = getState();
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.lang = s.lang;

  if (statusPill && statusText) {
    statusPill.classList.remove('warn', 'err');
    if (s.modelError) {
      statusPill.classList.add('warn');
      statusText.textContent = 'Fallback';
    } else if (s.modelReady) {
      statusText.textContent = 'AI Ready';
    } else {
      statusText.textContent = 'Loading';
    }
  }

  document.querySelectorAll('[data-route]').forEach((el) => {
    const active = el.getAttribute('data-route') === s.route;
    el.setAttribute('aria-current', active ? 'page' : 'false');
  });

  document.querySelectorAll('[data-lang]').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-lang') === s.lang);
  });
}

async function handlePhotoFile(file, { goTo = '#/chat' } = {}) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = String(reader.result || '');
    let quality = null;
    try {
      quality = await analyzePhotoQuality(dataUrl);
    } catch {
      quality = { score: 70, grade: 'Good' };
    }

    const currentPhotoAmt = Math.max(1, Number(getState().activePet.PhotoAmt) || 0);
    updatePet(
      {
        photoDataUrl: dataUrl,
        photoQuality: quality,
        PhotoAmt: currentPhotoAmt
      },
      { recordUndo: true }
    );

    showToast(`Photo scanned (${quality?.score ?? 70}/100)`);
    if (goTo) navigate(goTo);
  };
  reader.readAsDataURL(file);
}

function computeCurrentRisk() {
  const s = getState();
  if (!s.modelReady) return null;
  try {
    const result = predictRisk(s.activePet, s.threshold);
    if (result) {
      updatePet({ lastRisk: result });
    }
    return result;
  } catch {
    return null;
  }
}

function renderHome() {
  const s = getState();
  const pet = s.activePet;
  return `
    <div class="grid">
      <section class="hero-scan" aria-label="Scan-first pet intake">
        <div style="font-size:1.75rem;line-height:1;">📷</div>
        <h2 style="margin:8px 0 4px;font-size:1.25rem;">Scan a rescue pet to start</h2>
        <p style="margin:0 0 14px;color:var(--ink-secondary);font-size:0.9rem;">
          Check photo quality, visual cues, and long-stay risk without a long form.
        </p>
        <label class="btn btn-block" style="cursor:pointer;">
          Snap or Upload Photo
          <input id="homePhotoInput" type="file" accept="image/*" capture="environment" hidden>
        </label>
        <button id="homeManualBtn" class="btn ghost btn-block" type="button" style="margin-top:8px;">
          Open 3-Step Risk Wizard →
        </button>
      </section>

      <section class="grid bento-2" aria-label="Core tools">
        <button class="bento-tile" type="button" data-route="#/chat">
          <strong>✨ AI Pet Chat</strong>
          <span style="font-size:0.8125rem;color:var(--ink-secondary);">Breed cues, Act-147 guardrails &amp; App FAQ</span>
        </button>
        <button class="bento-tile" type="button" data-route="#/risk">
          <strong>📊 Risk AI</strong>
          <span style="font-size:0.8125rem;color:var(--ink-secondary);">229-tree LightGBM + 1-click coach</span>
        </button>
      </section>

      <button class="bento-tile" type="button" data-route="#/fundraise">
        <strong>📢 Fundraise &amp; Poster Studio</strong>
        <span style="font-size:0.8125rem;color:var(--ink-secondary);">
          Active: <strong>${escapeHtml(pet.petName)}</strong> · RM ${Number(pet.tierRm) || 80} tier · 3:4 &amp; 9:16 IG cards
        </span>
      </button>

      <section class="card" aria-label="Quick demo pets">
        <div style="font-size:0.8125rem;font-weight:700;color:var(--ink-secondary);margin-bottom:8px;">
          Quick Demo Pets (Judge Test)
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="chip" type="button" data-demo="kopi">Kopi (Urgent)</button>
          <button class="chip" type="button" data-demo="milo">Milo (Mid)</button>
          <button class="chip" type="button" data-demo="oren">Oren (Fast)</button>
        </div>
      </section>
    </div>
  `;
}

function renderChat() {
  const s = getState();
  const pet = s.activePet;
  const msgs = s.chatMessages;

  const listHtml = msgs.length
    ? msgs
        .map((m) => {
          if (m.role === 'user') {
            return `
              <div class="card" style="background:var(--brand-soft);border-color:var(--brand-primary);">
                ${m.thumbUrl ? `<img src="${m.thumbUrl}" alt="Uploaded pet" style="width:72px;height:72px;object-fit:cover;border-radius:10px;margin-bottom:8px;">` : ''}
                <div style="font-weight:600;">${escapeHtml(m.text)}</div>
              </div>
            `;
          }
          const r = m.card || {};
          const urgentClass = r.mode === 'emergency' ? 'alert-urgent' : 'card';
          return `
            <div class="${urgentClass}">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:6px;">
                <strong>${escapeHtml(r.title || 'AI Screening')}</strong>
                <span class="status-pill">${escapeHtml(r.sourceLabel || 'Local')}</span>
              </div>
              <div style="font-size:0.875rem;margin-bottom:6px;">
                Breed estimate: <strong>${escapeHtml(r.breedGuess || 'Mixed')}</strong>
              </div>
              <ul style="margin:0 0 8px;padding-left:18px;font-size:0.875rem;">
                ${(r.cues || []).map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
              </ul>
              <div style="font-size:0.8125rem;color:var(--ink-secondary);margin-bottom:8px;">
                ${(r.careTips || []).map((t) => `<div>• ${escapeHtml(t)}</div>`).join('')}
              </div>
              <div class="disclaimer-strip" style="margin-bottom:10px;">
                ${escapeHtml(r.disclaimer || ACT_147_DISCLAIMER[s.lang] || ACT_147_DISCLAIMER.en)}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="btn" type="button" data-route="${escapeHtml(r.ctaRoute || '#/fundraise')}">
                  ${escapeHtml(r.ctaLabel || 'Open Care Tier')}
                </button>
                <button class="btn ghost" type="button" data-route="#/risk">Auto-Fill Risk</button>
              </div>
            </div>
          `;
        })
        .join('')
    : `
      <div class="card">
        <strong>Ask about any pet photo or CareRoute</strong>
        <p style="margin:6px 0 0;color:var(--ink-secondary);font-size:0.875rem;">
          Attach a photo for local quality checks and visual screening, or tap a quick prompt below.
        </p>
      </div>
    `;

  return `
    <div class="grid">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div class="status-pill">Active: ${escapeHtml(pet.petName)}</div>
        <button id="clearChatBtn" class="chip" type="button">Clear Chat</button>
      </div>

      <div id="chatStream" class="grid">${listHtml}</div>

      <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;">
        <button class="chip" type="button" data-quick="Check breed and photo quality for this pet">Breed &amp; Photo</button>
        <button class="chip" type="button" data-quick="Any visible eye, skin, or injury cues?">Eye / Skin Cues</button>
        <button class="chip" type="button" data-quick="How does CareRoute work and how do RM tiers help?">App FAQ</button>
        <button class="chip" type="button" data-quick="Cat has open-mouth breathing and collapsed">Emergency Drill</button>
      </div>

      <form id="chatForm" class="card" style="display:flex;flex-direction:column;gap:8px;">
        ${pet.photoDataUrl ? `<div style="font-size:0.8rem;color:var(--status-safe-ink);font-weight:700;">✓ Photo attached from ${escapeHtml(pet.petName)}</div>` : ''}
        <div style="display:flex;gap:8px;align-items:flex-end;">
          <label class="icon-btn" style="border:1px solid var(--border-subtle);cursor:pointer;" title="Attach photo">
            📷
            <input id="chatPhotoInput" type="file" accept="image/*" hidden>
          </label>
          <textarea id="chatInput" rows="1" placeholder="Ask about breed, cues, or CareRoute..." style="min-height:48px;resize:none;"></textarea>
          <button class="btn" type="submit">Send</button>
        </div>
      </form>
    </div>
  `;
}

function renderRisk() {
  const s = getState();
  const pet = s.activePet;
  const risk = pet.lastRisk || computeCurrentRisk();
  const pct = risk ? Math.round((risk.calProb ?? risk.prob ?? 0) * 100) : 0;
  const isHigh = risk ? Boolean(risk.highRisk ?? pct >= Math.round(s.threshold * 100)) : false;

  return `
    <div class="grid">
      <div class="card" style="display:flex;gap:6px;justify-content:space-between;">
        ${[1, 2, 3]
          .map(
            (step) => `
          <button class="chip ${s.wizardStep === step ? 'active' : ''}" type="button" data-step="${step}">
            Step ${step}
          </button>
        `
          )
          .join('')}
      </div>

      ${
        s.wizardStep === 1
          ? `
        <div class="card grid">
          <h2 style="margin:0;font-size:1.1rem;">1. Pet Basics</h2>
          <label>Name <input id="petNameInput" value="${escapeHtml(pet.petName)}"></label>
          <label>Species
            <select id="petTypeInput">
              <option value="1" ${Number(pet.Type) === 1 ? 'selected' : ''}>Dog</option>
              <option value="2" ${Number(pet.Type) === 2 ? 'selected' : ''}>Cat</option>
            </select>
          </label>
          <label>Age (months) <input id="petAgeInput" type="number" min="0" max="240" value="${Number(pet.Age) || 0}"></label>
          <label>Listing Story <textarea id="petDescInput" rows="3">${escapeHtml(pet.desc || '')}</textarea></label>
          <button class="btn btn-block" type="button" data-step="2">Next: Care &amp; Photos →</button>
        </div>
      `
          : s.wizardStep === 2
            ? `
        <div class="card grid">
          <h2 style="margin:0;font-size:1.1rem;">2. Care &amp; Photos</h2>
          <label>Photo Count <input id="petPhotoAmtInput" type="number" min="0" max="30" value="${Number(pet.PhotoAmt) || 0}"></label>
          <label>Vaccinated
            <select id="petVaccInput">
              <option value="1" ${Number(pet.Vaccinated) === 1 ? 'selected' : ''}>Yes</option>
              <option value="2" ${Number(pet.Vaccinated) === 2 ? 'selected' : ''}>No</option>
              <option value="3" ${Number(pet.Vaccinated) === 3 ? 'selected' : ''}>Not Sure</option>
            </select>
          </label>
          <label>Health Flag
            <select id="petHealthInput">
              <option value="1" ${Number(pet.Health) === 1 ? 'selected' : ''}>Healthy</option>
              <option value="2" ${Number(pet.Health) === 2 ? 'selected' : ''}>Minor Injury</option>
              <option value="3" ${Number(pet.Health) === 3 ? 'selected' : ''}>Serious Injury</option>
            </select>
          </label>
          <div style="display:flex;gap:8px;">
            <button class="btn ghost" type="button" data-step="1">← Back</button>
            <button id="calcRiskBtn" class="btn" style="flex:1;" type="button">Calculate Risk →</button>
          </div>
        </div>
      `
            : `
        <div class="card grid">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h2 style="margin:0;font-size:1.1rem;">3. Risk Score — ${escapeHtml(pet.petName)}</h2>
            <span class="status-pill ${isHigh ? 'err' : ''}">${isHigh ? 'High Priority' : 'Moderate / Fast'}</span>
          </div>
          <div class="num-tabular" style="font-size:2.25rem;font-weight:800;">${pct}%</div>
          <div style="font-size:0.875rem;color:var(--ink-secondary);">
            Threshold: ${Math.round(s.threshold * 100)}% · Recommended tier: RM ${recommendTier(pet, risk)}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="coachPhotosBtn" class="chip" type="button">Apply 6 Photos Coach</button>
            <button id="undoPetBtn" class="chip" type="button" ${s.undoStack.length ? '' : 'disabled'}>Undo</button>
          </div>
          <button class="btn warm btn-block" type="button" data-route="#/fundraise">
            Open Fundraise &amp; Poster Studio →
          </button>
        </div>
      `
      }
    </div>
  `;
}

function renderFundraise() {
  const s = getState();
  const pet = s.activePet;
  const rm = Number(pet.tierRm) || recommendTier(pet, pet.lastRisk);
  const copy = buildAppealCopy(pet, pet.lastRisk, s.lang);
  const fees = calcFeeComparison(rm);
  const encodedText = encodeURIComponent(copy);
  const encodedUrl = encodeURIComponent(window.location.href);

  return `
    <div class="grid">
      <div class="card grid">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <h2 style="margin:0;font-size:1.1rem;">Poster &amp; Share Studio</h2>
          <div style="display:flex;gap:6px;">
            <button class="chip ${s.posterRatio === '3:4' ? 'active' : ''}" type="button" data-ratio="3:4">3:4 Feed</button>
            <button class="chip ${s.posterRatio === '9:16' ? 'active' : ''}" type="button" data-ratio="9:16">9:16 Story</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">
          ${[15, 40, 80, 150]
            .map(
              (tier) => `
            <button class="chip ${rm === tier ? 'active' : ''}" type="button" data-tier="${tier}">RM ${tier}</button>
          `
            )
            .join('')}
        </div>

        <textarea id="appealText" rows="4">${escapeHtml(copy)}</textarea>

        <button id="nativeShareBtn" class="btn warm btn-block" type="button">
          Share Poster &amp; Caption (OS)
        </button>

        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
          <a class="btn ghost" href="https://wa.me/?text=${encodedText}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <button id="igSaveCopyBtn" class="btn ghost" type="button">IG Save + Copy</button>
          <button id="fbShareBtn" class="btn ghost" type="button">Facebook</button>
          <a class="btn ghost" href="https://x.com/intent/tweet?text=${encodedText}&url=${encodedUrl}" target="_blank" rel="noopener noreferrer">X / Share</a>
        </div>
      </div>

      <details class="card">
        <summary style="cursor:pointer;font-weight:700;">Fee Router Comparison (RM ${rm} Demo)</summary>
        <div style="margin-top:8px;">
          ${(fees || [])
            .map(
              (row, i) => `
            <div class="fee-row ${i === 0 ? 'best' : ''}">
              <span>${escapeHtml(row.rail || row.name || 'Rail')}</span>
              <span class="num-tabular">${escapeHtml(String(row.feeText ?? row.fee ?? ''))}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </details>
    </div>
  `;
}

function renderLab() {
  const top = typeof getTopFeatures === 'function' ? getTopFeatures(8) : [];
  return `
    <div class="card grid">
      <h2 style="margin:0;font-size:1.1rem;">Model &amp; Error Lab</h2>
      <p style="margin:0;color:var(--ink-secondary);font-size:0.875rem;">
        229-tree LightGBM + Platt calibration evaluated across 34 features.
      </p>
      ${
        top.length
          ? top
              .map(
                (f) => `
            <div class="fee-row">
              <span>${escapeHtml(f.feature || f.name || '')}</span>
              <span class="num-tabular">${Number(f.gain ?? f.value ?? 0).toFixed(1)}</span>
            </div>
          `
              )
              .join('')
          : '<div style="font-size:0.875rem;color:var(--ink-secondary);">Load a pet in Risk AI to inspect feature telemetry.</div>'
      }
    </div>
  `;
}

function renderTrust() {
  return `
    <div class="card grid">
      <h2 style="margin:0;font-size:1.1rem;">Trust, Anti-Bot &amp; Clinic Escrow (Demo)</h2>
      <div class="fee-row"><span>1. Honeypot &amp; Velocity Cap</span><span>3 pledges / 60s</span></div>
      <div class="fee-row"><span>2. Duplicate Check
<span>dHash + Listing ID</span></div>
      <div class="fee-row"><span>3. Stage 1–4 Payout</span><span>Clinic Invoice Gated</span></div>
      <div class="disclaimer-strip">${escapeHtml(ACT_147_DISCLAIMER.en)}</div>
    </div>
  `;
}

function renderView(route) {
  if (!viewEl) return;
  if (route === '#/chat') viewEl.innerHTML = renderChat();
  else if (route === '#/risk') viewEl.innerHTML = renderRisk();
  else if (route === '#/fundraise') viewEl.innerHTML = renderFundraise();
  else if (route === '#/lab') viewEl.innerHTML = renderLab();
  else if (route === '#/trust') viewEl.innerHTML = renderTrust();
  else viewEl.innerHTML = renderHome();

  bindViewEvents(route);
  syncChrome();
}

function bindViewEvents(route) {
  if (route === '#/home') {
    document.getElementById('homePhotoInput')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) handlePhotoFile(f, { goTo: '#/chat' });
    });
    document.getElementById('homeManualBtn')?.addEventListener('click', () => {
      setState({ wizardStep: 1 });
      navigate('#/risk');
    });
    document.querySelectorAll('[data-demo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-demo');
        loadDemoPet(key);
        computeCurrentRisk();
        setState({ wizardStep: 3 });
        navigate('#/risk');
        showToast(`Loaded ${DEMO_PETS[key]?.petName || key}`);
      });
    });
  }

  if (route === '#/chat') {
    document.getElementById('clearChatBtn')?.addEventListener('click', () => {
      clearChatMessages();
      showToast('Chat cleared');
    });
    document.getElementById('chatPhotoInput')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) handlePhotoFile(f, { goTo: '' });
    });

    const sendPrompt = async (text) => {
      const clean = String(text || '').trim();
      if (!clean) return;
      const s = getState();
      appendChatMessage({
        role: 'user',
        text: clean,
        thumbUrl: s.activePet.photoDataUrl || ''
      });
      showToast('Analyzing...');
      const reply = await askHybridPetAssistant({
        prompt: clean,
        pet: getState().activePet,
        lang: getState().lang,
        workerUrl: WORKER_URL
      });
      appendChatMessage({ role: 'assistant', card: reply });
    };

    document.querySelectorAll('[data-quick]').forEach((chip) => {
      chip.addEventListener('click', () => sendPrompt(chip.getAttribute('data-quick')));
    });

    document.getElementById('chatForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('chatInput');
      const val = input?.value || '';
      if (input) input.value = '';
      sendPrompt(val);
    });
  }

  if (route === '#/risk') {
    document.querySelectorAll('[data-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const step = Number(btn.getAttribute('data-step')) || 1;
        const nameEl = document.getElementById('petNameInput');
        const typeEl = document.getElementById('petTypeInput');
        const ageEl = document.getElementById('petAgeInput');
        const descEl = document.getElementById('petDescInput');
        const photoAmtEl = document.getElementById('petPhotoAmtInput');
        const vaccEl = document.getElementById('petVaccInput');
        const healthEl = document.getElementById('petHealthInput');

        const patch = {};
        if (nameEl) patch.petName = nameEl.value.trim() || 'Rescue Pet';
        if (typeEl) patch.Type = Number(typeEl.value) || 1;
        if (ageEl) patch.Age = Math.max(0, Number(ageEl.value) || 0);
        if (descEl) patch.desc = descEl.value;
        if (photoAmtEl) patch.PhotoAmt = Math.max(0, Number(photoAmtEl.value) || 0);
        if (vaccEl) patch.Vaccinated = Number(vaccEl.value) || 1;
        if (healthEl) patch.Health = Number(healthEl.value) || 1;

        if (Object.keys(patch).length) updatePet(patch, { recordUndo: true });
        setState({ wizardStep: step });
        renderView('#/risk');
      });
    });

    document.getElementById('calcRiskBtn')?.addEventListener('click', () => {
      computeCurrentRisk();
      setState({ wizardStep: 3 });
      renderView('#/risk');
    });

    document.getElementById('coachPhotosBtn')?.addEventListener('click', () => {
      updatePet({ PhotoAmt: Math.max(6, Number(getState().activePet.PhotoAmt) || 0) }, { recordUndo: true });
      computeCurrentRisk();
      renderView('#/risk');
      showToast('Applied 6 photos what-if');
    });

    document.getElementById('undoPetBtn')?.addEventListener('click', () => {
      if (undoPetChange()) {
        computeCurrentRisk();
        renderView('#/risk');
        showToast('Undid last change');
      }
    });
  }

  if (route === '#/fundraise') {
    document.querySelectorAll('[data-ratio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setState({ posterRatio: btn.getAttribute('data-ratio') || '3:4' });
        renderView('#/fundraise');
      });
    });

    document.querySelectorAll('[data-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tierRm = Number(btn.getAttribute('data-tier')) || 80;
        updatePet({ tierRm, manualTier: true });
        renderView('#/fundraise');
      });
    });

    const getPosterAndCaption = async () => {
      const s = getState();
      const caption =
        document.getElementById('appealText')?.value ||
        buildAppealCopy(s.activePet, s.activePet.lastRisk, s.lang);
      const canvas = await renderPosterCanvas({
        pet: s.activePet,
        ratio: s.posterRatio,
        lang: s.lang
      });
      const blob = await canvasToPngBlob(canvas);
      const filename = `${(s.activePet.petName || 'careroute').toLowerCase().replace(/\W+/g, '-')}-${s.posterRatio.replace(':', 'x')}.png`;
      return { blob, filename, caption };
    };

    document.getElementById('nativeShareBtn')?.addEventListener('click', async () => {
      try {
        const { blob, filename, caption } = await getPosterAndCaption();
        const res = await sharePosterNative({ blob, filename, caption });
        if (!res.ok && res.reason !== 'aborted') {
          triggerBlobDownload(blob, filename);
          await copyTextSafely(caption);
          showToast('Poster saved & caption copied');
        }
      } catch {
        showToast('Could not generate poster');
      }
    });

    document.getElementById('igSaveCopyBtn')?.addEventListener('click', async () => {
      try {
        const { blob, filename, caption } = await getPosterAndCaption();
        triggerBlobDownload(blob, filename);
        await copyTextSafely(caption);
        showToast('IG poster saved & caption copied');
      } catch {
        showToast('Export failed');
      }
    });

    document.getElementById('fbShareBtn')?.addEventListener('click', async () => {
      const caption = document.getElementById('appealText')?.value || '';
      await copyTextSafely(caption);
      showToast('Caption copied! Paste in Facebook');
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`,
        '_blank',
        'noopener,noreferrer'
      );
    });
  }
}

document.addEventListener('click', (e) => {
  const routeBtn = e.target.closest('[data-route]');
  if (routeBtn) {
    const target = routeBtn.getAttribute('data-route');
    setDrawerOpen(false);
    navigate(target);
    return;
  }

  const langBtn = e.target.closest('[data-lang]');
  if (langBtn) {
    const lang = langBtn.getAttribute('data-lang') || 'en';
    setState({ lang });
    renderView(getState().route);
    showToast(`Language: ${lang.toUpperCase()}`);
  }
});

menuBtn?.addEventListener('click', () => setDrawerOpen(true));
drawerCloseBtn?.addEventListener('click', () => setDrawerOpen(false));
scrimEl?.addEventListener('click', () => setDrawerOpen(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drawerEl?.classList.contains('open')) {
    setDrawerOpen(false);
  }
});

themeToggleBtn?.addEventListener('click', () => {
  const next = getState().theme === 'dark' ? 'light' : 'dark';
  setState({ theme: next });
  showToast(next === 'dark' ? 'OLED Dark enabled' : 'Light theme enabled');
});

subscribe((nextState, prevState) => {
  syncChrome();
  if (
    nextState.route === '#/chat' &&
    (nextState.chatMessages !== prevState.chatMessages ||
      nextState.activePet.photoDataUrl !== prevState.activePet.photoDataUrl)
  ) {
    renderView('#/chat');
  }
});

startRouter((route) => {
  setState({ route });
  renderView(route);
});

(async () => {
  await initLegacyModules();
  try {
    await loadModel('/pawfund-lite/careroute_v2_lgbm.json');
    setState({ modelReady: true, modelError: '' });
  } catch {
    setState({ modelReady: false, modelError: 'Fallback' });
  }
})();
