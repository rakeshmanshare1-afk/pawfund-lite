// js/chat.js — CareRoute v3 Hybrid AI Pet Chatbot & Act-147 Safety Guardrails

const RED_FLAG_PATTERNS = [
  /\b(open[- ]?mouth breathing|gasping|choking|not breathing|collapse|collapsed|seizure|unconscious|bleeding heavily|uncontrolled bleeding|poison|rat poison|chocolate|paracetamol|ibuprofen|hit by car|run over|paralysed|paralyzed|bloated|bloat|unable to urinate|straining to urinate)\b/i,
  /(susah bernafas|tercekik|pengsan|sawan|pendarahan teruk|keracunan|dilanggar|kembung perut|tidak boleh kencing)/i,
  /(张口呼吸|喘不过气|抽搐|昏迷|大出血|中毒|车祸|瘫痪|胃扭转|无法排尿)/i
];

const APP_FAQ = {
  en: [
    {
      q: 'How does CareRoute work?',
      a: 'Scan a pet photo first for local quality checks and optional visual cues, run the 3-step LightGBM risk check, then generate EN/BM/ZH appeal copy and 3:4 or 9:16 posters.'
    },
    {
      q: 'Is my photo private?',
      a: 'Photo sharpness, brightness, and contrast run in your browser. If you enable cloud vision, EXIF metadata is stripped before sending a 512px preview through the proxy.'
    },
    {
      q: 'How do RM tiers & escrow work?',
      a: 'Simulated demo tiers (RM 15–150) route micro-donations toward clinic-invoice verification before payout, comparing DuitNow QR, FPX, and card fee drag.'
    }
  ],
  bm: [
    {
      q: 'Bagaimana CareRoute berfungsi?',
      a: 'Muat naik foto haiwan dahulu untuk semakan kualiti & isyarat visual, jalankan semakan risiko 3 langkah, kemudian jana poster 3:4/9:16 dan teks EN/BM/ZH.'
    },
    {
      q: 'Adakah foto saya selamat?',
      a: 'Semakan cahaya & ketajaman berjalan di peranti anda. Jika ciri awan diaktifkan, metadata EXIF dibuang sebelum pratinjau 512px dihantar.'
    }
  ],
  zh: [
    {
      q: 'CareRoute 如何运作？',
      a: '先扫描宠物照片做本地质检与视觉线索分析，再运行 3 步滞留风险评估，最后生成中/英/巫文文案与 3:4 或 9:16 海报。'
    },
    {
      q: '照片隐私如何保护？',
      a: '亮度与清晰度在本地检测；若启用云端视觉，会先剥离 EXIF 信息再发送 512px 缩略图。'
    }
  ]
};

export const ACT_147_DISCLAIMER = {
  en: 'Non-diagnostic visual screening only (Act 147 / AVMA). Not a veterinary diagnosis or prescription — consult a licensed veterinarian.',
  bm: 'Saringan visual bukan diagnostik sahaja (Akta 147). Bukan diagnosis atau preskripsi veterinar — rujuk doktor haiwan berlesen.',
  zh: '仅作非诊断性视觉初筛（马来西亚兽医法令第147条），不构成医疗诊断或处方，请咨询持牌兽医。'
};

export const EMERGENCY_CARD = {
  en: {
    title: 'URGENT VET EMERGENCY — Seek Immediate Care',
    body: 'Red-flag signs detected (breathing distress, collapse, trauma, poisoning, or urinary blockage). Skip chat loops and head to a 24-hour veterinary clinic immediately. Government DVS clinics offer low-cost care during office hours; private emergency consults typically cost more.',
    ctaLabel: 'Open Emergency RM 150 Care Tier'
  },
  bm: {
    title: 'KECEMASAN VETERINAR — Dapatkan Rawatan Segera',
    body: 'Tanda bahaya dikesan (sesak nafas, pengsan, trauma, keracunan, atau sukar kencing). Terus ke klinik veterinar 24 jam terdekat.',
    ctaLabel: 'Buka Tahap Kecemasan RM 150'
  },
  zh: {
    title: '紧急兽医预警 — 请立即就医',
    body: '检测到高危信号（呼吸困难、昏迷、外伤、中毒或排尿受阻），请立即前往 24 小时兽医诊所。',
    ctaLabel: '打开 RM 150 紧急关怀档位'
  }
};

export function detectRedFlag(text) {
  const value = String(text || '').trim();
  if (!value) return false;
  return RED_FLAG_PATTERNS.some((re) => re.test(value));
}

export function buildLocalFallbackReply({ prompt, pet, lang = 'en' }) {
  const safeLang = ['en', 'bm', 'zh'].includes(lang) ? lang : 'en';
  if (detectRedFlag(prompt)) {
    const em = EMERGENCY_CARD[safeLang] || EMERGENCY_CARD.en;
    return {
      mode: 'emergency',
      sourceLabel: 'Safety Guardrail (Local)',
      title: em.title,
      breedGuess: pet?.estimatedBreed || 'Rescue Pet',
      cues: [em.body],
      careTips: ['Keep pet warm and quiet during transport.', 'Bring any packaging if toxin exposure is suspected.'],
      disclaimer: ACT_147_DISCLAIMER[safeLang],
      ctaRoute: '#/fundraise',
      ctaLabel: em.ctaLabel,
      suggestTierRm: 150
    };
  }

  const q = String(prompt || '').toLowerCase();
  const faqs = APP_FAQ[safeLang] || APP_FAQ.en;
  const matchedFaq = faqs.find((item) =>
    item.q.toLowerCase().split(/\W+/).some((w) => w.length > 4 && q.includes(w))
  );

  const photoScore = pet?.photoQuality?.score ?? null;
  const cues = [];
  if (photoScore !== null) {
    cues.push(`On-device photo score: ${photoScore}/100 (${pet.photoQuality.grade || 'Checked'}).`);
  } else {
    cues.push('No photo attached yet — upload one for lighting & framing feedback.');
  }
  if (Number(pet?.Health) >= 2) {
    cues.push('Listing health flag indicates injury — verify with a registered clinic before adoption.');
  }

  const careTips = matchedFaq
    ? [matchedFaq.a]
    : [
        'Use bright, diffused daylight and eye-level framing for clearer adoption photos.',
        'Confirm vaccination, deworming, and sterilization records before publishing.'
      ];

  return {
    mode: 'local',
    sourceLabel: 'On-Device Fallback',
    title: matchedFaq ? matchedFaq.q : `Visual & App Guide for ${pet?.petName || 'Pet'}`,
    breedGuess: pet?.estimatedBreed || (pet?.Type === 2 ? 'Domestic Cat Mix' : 'Kampung / Mixed Dog'),
    cues,
    careTips,
    disclaimer: ACT_147_DISCLAIMER[safeLang],
    ctaRoute: '#/risk',
    ctaLabel: 'Open 3-Step Risk Wizard',
    suggestTierRm: Number(pet?.tierRm) || 80
  };
}

export async function askHybridPetAssistant({
  prompt,
  imageBase64 = '',
  pet,
  lang = 'en',
  workerUrl = '',
  timeoutMs = 8000
}) {
  const safeLang = ['en', 'bm', 'zh'].includes(lang) ? lang : 'en';
  if (detectRedFlag(prompt)) {
    return buildLocalFallbackReply({ prompt, pet, lang: safeLang });
  }

  const endpoint = String(workerUrl || '').trim();
  if (!endpoint) {
    return buildLocalFallbackReply({ prompt, pet, lang: safeLang });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        prompt: String(prompt || '').slice(0, 600),
        lang: safeLang,
        imageBase64: imageBase64 || '',
        petContext: {
          name: pet?.petName || '',
          type: pet?.Type === 2 ? 'cat' : 'dog',
          ageMonths: Number(pet?.Age) || 0,
          photoCount: Number(pet?.PhotoAmt) || 0,
          healthFlag: Number(pet?.Health) || 1
        }
      })
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    if (data?.emergency || detectRedFlag(`${data?.title || ''} ${(data?.cues || []).join(' ')}`)) {
      return buildLocalFallbackReply({ prompt: 'emergency', pet, lang: safeLang });
    }

    return {
      mode: 'hybrid',
      sourceLabel: 'Gemini Vision (Proxy)',
      title: String(data?.title || 'AI Visual Screening'),
      breedGuess: String(data?.breedGuess || pet?.estimatedBreed || 'Mixed Breed Estimate'),
      cues: Array.isArray(data?.cues) && data.cues.length ? data.cues.slice(0, 4) : ['No acute surface cue noted in preview.'],
      careTips: Array.isArray(data?.careTips) && data.careTips.length ? data.careTips.slice(0, 3) : ['Consult a licensed veterinarian for any medical concern.'],
      disclaimer: ACT_147_DISCLAIMER[safeLang],
      ctaRoute: '#/fundraise',
      ctaLabel: 'Prepare Clinic-Escrow Appeal',
      suggestTierRm: [15, 40, 80, 150].includes(Number(data?.suggestTierRm)) ? Number(data?.suggestTierRm) : 80
    };
  } catch {
    return buildLocalFallbackReply({ prompt, pet, lang: safeLang });
  } finally {
    clearTimeout(timer);
  }
}
