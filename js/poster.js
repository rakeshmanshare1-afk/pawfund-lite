// js/poster.js — CareRoute v3 Canvas Poster Generator & 3-Tier Mobile Sharing

const SPECS = {
  '3:4': { width: 1080, height: 1440, photoH: 790, cardY: 790, cardH: 430 },
  '9:16': { width: 1080, height: 1920, photoH: 960, cardY: 960, cardH: 520 }
};

function waitFontsReady(timeoutMs = 600) {
  if (!document.fonts?.ready) return Promise.resolve();
  return Promise.race([
    document.fonts.ready.catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, timeoutMs))
  ]);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function drawCoverCrop(ctx, img, x, y, w, h, anchorY = 0.25) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = Math.max(0, (iw - sw) / 2);
  const maxSy = Math.max(0, ih - sh);
  const sy = Math.min(maxSy, Math.max(0, maxSy * anchorY));
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export async function renderPosterCanvas({ pet, ratio = '3:4', lang = 'en' }) {
  await waitFontsReady(600);
  const spec = SPECS[ratio] || SPECS['3:4'];
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');

  const fontStack = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans CJK SC", "PingFang SC", sans-serif';

  ctx.fillStyle = '#F8F6F1';
  ctx.fillRect(0, 0, spec.width, spec.height);

  let drewPhoto = false;
  if (pet?.photoDataUrl) {
    try {
      const img = await loadImage(pet.photoDataUrl);
      drawCoverCrop(ctx, img, 0, 0, spec.width, spec.photoH, 0.22);
      drewPhoto = true;
    } catch {
      drewPhoto = false;
    }
  }

  if (!drewPhoto) {
    const grad = ctx.createLinearGradient(0, 0, spec.width, spec.photoH);
    grad.addColorStop(0, '#0D6B68');
    grad.addColorStop(1, '#1A8884');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, spec.width, spec.photoH);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 68px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText(pet?.Type === 2 ? 'CAT RESCUE' : 'DOG RESCUE', spec.width / 2, spec.photoH * 0.52);
    ctx.textAlign = 'start';
  }

  const riskPct = pet?.lastRisk?.calProb != null
    ? `${Math.round(pet.lastRisk.calProb * 100)}% STAY RISK`
    : 'RESCUE APPEAL';
  ctx.fillStyle = 'rgba(20, 32, 34, 0.78)';
  roundRectPath(ctx, 48, 48, 360, 68, 34);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 30px ${fontStack}`;
  ctx.fillText(`CareRoute · ${riskPct}`, 74, 93);

  const cardX = 36;
  const cardY = spec.cardY - 24;
  const cardW = spec.width - 72;
  const cardH = spec.cardH;

  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fill();
  ctx.strokeStyle = '#E2DDD3';
  ctx.lineWidth = 3;
  ctx.stroke();

  const name = pet?.petName || 'Rescue Pet';
  const age = Number(pet?.Age) || 0;
  const ageLabel =
    lang === 'bm' ? `${age} bulan` : lang === 'zh' ? `${age}个月` : `${age}m old`;
  const speciesLabel =
    pet?.Type === 2
      ? (lang === 'bm' ? 'Kucing' : lang === 'zh' ? '猫咪' : 'Cat')
      : (lang === 'bm' ? 'Anjing' : lang === 'zh' ? '狗狗' : 'Dog');

  ctx.fillStyle = '#142022';
  ctx.font = `800 68px ${fontStack}`;
  ctx.fillText(name, cardX + 44, cardY + 104);

  ctx.fillStyle = '#465659';
  ctx.font = `600 36px ${fontStack}`;
  ctx.fillText(`${speciesLabel} · ${ageLabel} · ${pet?.estimatedBreed || 'Local Mix'}`, cardX + 44, cardY + 162);

  const rm = Number(pet?.tierRm) || 80;
  const tierCopy = {
    en: `Sponsor RM ${rm} Care Tier`,
    bm: `Tajaan RM ${rm} Penjagaan`,
    zh: `赞助 RM ${rm} 医疗关怀`
  };
  ctx.fillStyle = '#B5441F';
  roundRectPath(ctx, cardX + 44, cardY + 206, cardW - 88, 104, 24);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 44px ${fontStack}`;
  ctx.fillText(tierCopy[lang] || tierCopy.en, cardX + 74, cardY + 273);

  ctx.fillStyle = '#465659';
  ctx.font = `600 30px ${fontStack}`;
  const subNote =
    lang === 'bm'
      ? 'PetFinder.my · Tajaan berpandukan invois klinik (demo)'
      : lang === 'zh'
        ? 'PetFinder.my · 诊所账单核实后拨款（演示）'
        : 'PetFinder.my · Clinic-invoice escrow flow (demo)';
  ctx.fillText(subNote, cardX + 44, cardY + 372);

  const footY = spec.height - 156;
  ctx.fillStyle = '#0D6B68';
  roundRectPath(ctx, 36, footY, spec.width - 72, 108, 24);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 32px ${fontStack}`;
  ctx.fillText('Verified Clinic Escrow (Demo) · #PetFinderMY', 68, footY + 65);

  return canvas;
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG export failed'));
    }, 'image/png');
  });
}

export function triggerBlobDownload(blob, filename = 'careroute-poster.png') {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyTextSafely(text) {
  const value = String(text || '');
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export async function sharePosterNative({ blob, filename, caption }) {
  if (!navigator.share) return { ok: false, reason: 'unsupported' };
  const file = new File([blob], filename, { type: 'image/png' });
  const canFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

  try {
    if (canFiles) {
      await navigator.share({ files: [file], text: caption, title: '' });
    } else {
      await navigator.share({ text: caption, url: window.location.href });
    }
    return { ok: true };
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false, reason: 'aborted' };
    return { ok: false, reason: 'error' };
  }
}
