// js/photoCoach.js — Real In-Browser Photo Quality Analyzer + Live Counterfactual Coach

import { evaluateCounterfactual } from './model.js';

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

/**
 * Analyzes an uploaded pet photo directly in the browser using Canvas pixel stats.
 * Checks resolution, brightness, contrast, Laplacian sharpness (blur), and center focus.
 */
export async function analyzePetPhoto(file) {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const img = await loadImageFromFile(file);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const minDim = Math.min(origW, origH);
  const aspectRatio = origW / Math.max(1, origH);

  // Downscale for fast, battery-friendly mobile analysis
  const maxSide = 320;
  const scale = Math.min(1, maxSide / Math.max(origW, origH));
  const w = Math.max(32, Math.round(origW * scale));
  const h = Math.max(32, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);

  const { data } = ctx.getImageData(0, 0, w, h);
  const n = w * h;
  const gray = new Float32Array(n);

  let sumLuma = 0;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const y = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    gray[i] = y;
    sumLuma += y;
  }
  const brightness = sumLuma / n;

  let sumVar = 0;
  for (let i = 0; i < n; i++) {
    const diff = gray[i] - brightness;
    sumVar += diff * diff;
  }
  const contrast = Math.sqrt(sumVar / n);

  // Laplacian variance for sharpness + center vs border focus check
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  let centerEdge = 0;
  let centerCnt = 0;
  let borderEdge = 0;
  let borderCnt = 0;

  const x1 = Math.floor(w * 0.2);
  const x2 = Math.ceil(w * 0.8);
  const y1 = Math.floor(h * 0.2);
  const y2 = Math.ceil(h * 0.8);

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const lap =
        gray[idx - 1] +
        gray[idx + 1] +
        gray[idx - w] +
        gray[idx + w] -
        4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;

      const mag = Math.abs(lap);
      if (x >= x1 && x <= x2 && y >= y1 && y <= y2) {
        centerEdge += mag;
        centerCnt++;
      } else {
        borderEdge += mag;
        borderCnt++;
      }
    }
  }

  const lapMean = lapSum / Math.max(1, lapCount);
  const sharpness = Math.max(0, lapSqSum / Math.max(1, lapCount) - lapMean * lapMean);
  const centerRatio =
    (centerEdge / Math.max(1, centerCnt)) /
    Math.max(1, borderEdge / Math.max(1, borderCnt));

  // Score calculation (0 - 100)
  let score = 100;
  const tips = [];

  if (minDim < 400) {
    score -= 20;
    tips.push(`Low resolution (${origW}×${origH}px). Use original camera photo instead of compressed thumbnails.`);
  }

  if (brightness < 65) {
    score -= 22;
    tips.push('Photo looks too dark. Move near a window or shoot outdoors in soft daylight (avoid flash).');
  } else if (brightness > 215) {
    score -= 16;
    tips.push('Photo is overexposed. Step out of harsh direct sunlight so fur details stay visible.');
  }

  if (contrast < 30) {
    score -= 12;
    tips.push('Low contrast / washed out. Use a plain contrasting background (e.g., light wall for dark fur).');
  }

  if (sharpness < 60) {
    score -= 28;
    tips.push('Image appears blurry. Tap to focus on the pet’s eyes and hold steady or use burst mode.');
  } else if (sharpness < 120) {
    score -= 10;
    tips.push('Slightly soft focus. Getting closer at eye-level will make the pet stand out more.');
  }

  if (centerRatio < 0.85) {
    score -= 10;
    tips.push('Busy background competes with the pet. Crop tighter around the pet’s face and chest.');
  }

  if (aspectRatio < 0.55 || aspectRatio > 2.0) {
    score -= 8;
    tips.push('Extreme crop ratio. A 4:3 or 1:1 square frame displays cleanly on PetFinder.my cards.');
  }

  score = Math.max(10, Math.min(100, Math.round(score)));
  const grade = score >= 80 ? 'Great' : score >= 55 ? 'Okay' : 'Needs Retake';

  if (!tips.length) {
    tips.push('Crisp, well-lit photo! Great candidate for the main PetFinder.my cover image.');
  }

  return {
    fileName: file.name,
    width: origW,
    height: origH,
    brightness: Math.round(brightness),
    contrast: Math.round(contrast),
    sharpness: Math.round(sharpness),
    centerRatio: Number(centerRatio.toFixed(2)),
    score,
    grade,
    tips
  };
}

/**
 * Generates live counterfactual listing improvements by re-running the LightGBM model.
 * Each item includes an optional `patch` so the UI can support 1-click "Apply What-If".
 */
export function buildListingCoachTips(ctx, baseResult) {
  const d = baseResult.listing;
  const tips = [];

  const pushScenario = ({ id, title, patch, note = '', onlyIfImproves = false }) => {
    const cf = evaluateCounterfactual(ctx, d, patch);
    if (onlyIfImproves && cf.deltaPp >= -0.2) return;
    tips.push({
      id,
      title,
      patch,
      note,
      nextProb: cf.nextProb,
      deltaPp: cf.deltaPp
    });
  };

  if (d.PhotoAmt < 6) {
    pushScenario({
      id: 'photos_6',
      title: `Upload more photos (${d.PhotoAmt} → 6)`,
      patch: { PhotoAmt: 6 },
      note: 'In PetFinder.my data, 0-photo listings had 62.5% long-stay vs 18.5% with 6+ photos.'
    });
  }

  if (d.VideoAmt === 0) {
    pushScenario({
      id: 'video_1',
      title: 'Add a short 10s personality video (0 → 1)',
      patch: { VideoAmt: 1 },
      note: 'Short clips showing walking or playfulness build adopter trust quickly.',
      onlyIfImproves: true
    });
  }

  if (d.Vaccinated !== 1) {
    pushScenario({
      id: 'vaccinate',
      title: 'Complete vaccination (Vaccinated = Yes)',
      patch: { Vaccinated: 1 },
      note: 'Listing verified clinic vaccination lowers adopter hesitation.'
    });
  }

  if (d.Dewormed !== 1) {
    pushScenario({
      id: 'deworm',
      title: 'Complete deworming (Dewormed = Yes)',
      patch: { Dewormed: 1 },
      onlyIfImproves: true
    });
  }

  if (d.desc_len < 160 || d.desc_has_contact === 0) {
    const expanded = `${d.desc.trim()} Gentle temperament, house-trained routine, rescue story, and WhatsApp contact 0123456789 to arrange a meet-and-greet.`.trim();
    pushScenario({
      id: 'expand_desc',
      title: `Expand story & add contact (${d.desc_len} → ${expanded.length} chars)`,
      patch: { desc: expanded },
      note: 'Clear temperament + direct WhatsApp contact reduces back-and-forth drop-offs.'
    });
  }

  if (d.desc_upper_ratio > 0.25) {
    const calmDesc = d.desc.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (m) => m.toUpperCase());
    pushScenario({
      id: 'calm_caps',
      title: `Reduce ALL-CAPS text (${Math.round(d.desc_upper_ratio * 100)}% uppercase)`,
      patch: { desc: calmDesc },
      note: 'High uppercase ratio is one of the top tabular signals in the LightGBM model.'
    });
  }

  if (d.Sterilized !== 1) {
    pushScenario({
      id: 'sterilize',
      title: 'Spay / neuter (Sterilized = Yes)',
      patch: { Sterilized: 1 },
      note: 'Observational caveat: older long-stay shelter pets are often sterilized while waiting, so historical score shifts may look small or positive. Always follow vet advice.'
    });
  }

  // Sort biggest risk-reducing actions first
  tips.sort((a, b) => a.deltaPp - b.deltaPp);
  return tips;
}
