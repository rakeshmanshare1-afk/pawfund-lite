export const CARE_TIERS = [15, 40, 80, 150];

export function recommendTier(_pet, risk) {
  const score = Number(risk?.calProb ?? risk?.prob ?? risk ?? 0);
  if (score >= 0.72) return 150;
  if (score >= 0.48) return 80;
  if (score >= 0.25) return 40;
  return 15;
}

export function buildAppealCopy(pet, risk, lang = "en") {
  const name = pet?.name || "Rescue Pet";
  const tier = recommendTier(pet, risk);
  const pct = Math.round((Number(risk?.calProb ?? risk?.prob ?? 0.5)) * 100);
  if (lang === "bm") {
    return `Bantu ${name} (risiko inap lama: ${pct}%). Cadangan sokongan klinik: RM ${tier}. Saringan visual sahaja (Akta 147).`;
  }
  if (lang === "zh") {
    return `协助 ${name}（长期滞留风险 ${pct}%），建议诊所支持档位：RM ${tier}。仅作非诊断视觉筛查。`;
  }
  return `Help ${name} (long-stay risk ${pct}%). Suggested clinic care tier: RM ${tier}. Non-diagnostic screening only (Act 147).`;
}

export function calcFeeComparison(rm = 80) {
  const amt = Number(rm) || 80;
  return [
    { rail: "DuitNow QR", fee: 0, feeText: "RM 0.00 (Demo)" },
    { rail: "FPX", fee: +(amt * 0.015).toFixed(2), feeText: `RM ${(amt * 0.015).toFixed(2)}` },
    { rail: "Card", fee: +(amt * 0.025 + 0.5).toFixed(2), feeText: `RM ${(amt * 0.025 + 0.5).toFixed(2)}` }
  ];
}
