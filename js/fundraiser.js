// js/fundraiser.js — Malaysia Micro-Fundraising Tiers, Fee Comparison & Tri-Lingual Copy

export const CARE_TIERS = [
  {
    rm: 15,
    label: 'Basic Meals & Deworming',
    shortDesc: 'Meals & deworming'
  },
  {
    rm: 40,
    label: 'Vaccination Booster',
    shortDesc: 'Vaccination booster'
  },
  {
    rm: 80,
    label: 'Medical Checkup & Care',
    shortDesc: 'Vet checkup & care'
  },
  {
    rm: 150,
    label: 'Spay/Neuter Sponsorship',
    shortDesc: 'Spay / neuter fund'
  }
];

/**
 * Recommends an RM care tier based on predicted long-stay risk and medical gaps.
 */
export function recommendCareTier(listing, calProb = 0.3) {
  const health = Number(listing?.Health ?? 1);
  const vaccinated = Number(listing?.Vaccinated ?? 2);
  const sterilized = Number(listing?.Sterilized ?? 2);
  const age = Number(listing?.Age ?? 0);

  if (sterilized !== 1 && age >= 6 && (calProb >= 0.4 || health > 1)) {
    return {
      ...CARE_TIERS[3],
      reason: 'Recommended: adult pet not yet sterilized with elevated long-stay risk.'
    };
  }
  if (health > 1 || calProb >= 0.4) {
    return {
      ...CARE_TIERS[2],
      reason: health > 1
        ? 'Recommended: listing reports an injury or health condition needing vet care.'
        : 'Recommended: high long-stay risk — comprehensive vet checkup boosts adopter trust.'
    };
  }
  if (vaccinated !== 1) {
    return {
      ...CARE_TIERS[1],
      reason: 'Recommended: vaccination is incomplete; a clinic booster improves adoption speed.'
    };
  }
  return {
    ...CARE_TIERS[0],
    reason: 'Recommended: core medical care is covered; micro-donations support daily meals.'
  };
}

/**
 * Computes illustrative Malaysian micro-donation fee breakdown.
 */
export function computeFeeComparison(amountRm) {
  const amt = Math.max(5, Number(amountRm) || 15);
  const channels = [
    {
      id: 'card',
      name: 'Standard Card (3.0% + RM 1.00)*',
      fee: amt * 0.03 + 1.0,
      highlight: false
    },
    {
      id: 'fpx',
      name: 'FPX Online Banking (RM 1.00 flat)*',
      fee: 1.0,
      highlight: false
    },
    {
      id: 'duitnow',
      name: 'DuitNow QR Scenario (0.5%)*',
      fee: amt * 0.005,
      highlight: true
    }
  ];

  const rows = channels.map((c) => {
    const net = Math.max(0, amt - c.fee);
    return {
      ...c,
      feePct: (c.fee / amt) * 100,
      net,
      netPct: (net / amt) * 100
    };
  });

  const savedVsCard = Math.max(0, rows[0].fee - rows[2].fee);
  return { amount: amt, rows, savedVsCard };
}

/**
 * Generates copy-ready EN / BM / ZH micro-fundraising appeal text.
 */
export function generateAppealCopy({ listing, calProb, tier, lang = 'en' }) {
  const name = listing?.petName || 'this pet';
  const age = Number(listing?.Age ?? 0);
  const isDog = Number(listing?.Type ?? 1) === 1;
  const pct = Number.isFinite(calProb) ? `${Math.round(calProb * 100)}%` : 'high';
  const rm = tier?.rm ?? 80;
  const label = tier?.label ?? 'Medical Checkup & Care';

  const typeEn = isDog ? 'dog' : 'cat';
  const typeBm = isDog ? 'anjing' : 'kucing';
  const typeZh = isDog ? '狗狗' : '猫咪';

  const templates = {
    en:
      `Help ${name} (${age}-month-old rescue ${typeEn}) find a home faster!\n` +
      `Our CareRoute Lite model estimates a ${pct} long-stay risk on PetFinder.my, so ${name} needs extra visibility.\n` +
      `Sponsor RM ${rm} (${label}) — funds go to verified clinic care before payout (demo). Every share & small micro-donation helps! #PetFinderMY #AdoptDontShop`,
    bm:
      `Bantu ${name} (${typeBm} penyelamat berumur ${age} bulan) mendapat rumah lebih cepat!\n` +
      `Model CareRoute Lite menganggarkan risiko tinggal lama sekitar ${pct} di PetFinder.my.\n` +
      `Taja RM ${rm} (${label}) — dana disahkan bersama invois klinik veterinar sebelum bayaran dibuat (demo). Kongsikan untuk bantu ${name}! #PetFinderMY`,
    zh:
      `一起帮助 ${name}（${age} 个月大的救助${typeZh}）更快找到温暖的家！\n` +
      `CareRoute Lite 模型预估其长期滞留风险约为 ${pct}。\n` +
      `仅需赞助 RM ${rm}（${label}），款项将在核实诊所账单后支付（演示流程）。欢迎转发与小额支持！#PetFinderMY`
  };

  return templates[lang] || templates.en;
}

/**
 * Builds a pre-filled WhatsApp share link for shelter volunteers on mobile.
 */
export function buildWhatsAppShareUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(String(text || ''))}`;
}
