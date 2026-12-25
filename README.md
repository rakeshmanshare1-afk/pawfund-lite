# CareRoute Lite — Zero-Cost AI Pet Fundraising

A zero-backend, browser-based AI triage and micro-fundraising assistant built for **PetFinder.my - AI Fur Good**.

* **Live Demo:** https://rakeshmanshare1-afk.github.io/pawfund-lite/
* **Kaggle Notebook:** `Lalalalaji` (linked on the PetFinder.my - AI Fur Good Hackathon Writeup)
* **License:** [MIT License](./LICENSE)

## Problem

Small animal shelters and independent rescuers on PetFinder.my spend most of their time caring for animals, leaving limited time for listing optimization and marketing. Paid cloud servers and LLM APIs can exceed what small rescues raise, while micro-donations (RM 5–RM 20) can lose a noticeable share to fixed checkout fees on standard card gateways.

## Solution

CareRoute Lite v2 runs directly in the browser on static GitHub Pages hosting with no backend server, database, or paid API keys required:

* **In-Browser LightGBM + Platt Scoring:** Evaluates a 229-tree LightGBM tabular model (`careroute_v2_lgbm.json`) across 34 listing and derived features with Platt calibration (`a = 1.031488`, `b = 0.013119`) to estimate long-stay risk (`AdoptionSpeed == 4`).
* **Photo & Listing Coach (Counterfactual What-If):** Re-runs the live model inside the browser to show how adding photos, completing vaccinations, or expanding the description shifts predicted long-stay risk.
* **Malaysia Micro-Fundraising Tools:** Recommends Malaysian Ringgit care tiers (RM 15, RM 40, RM 80, RM 150), compares illustrative DuitNow QR / FPX / Card micro-donation fees, and generates copy-ready **EN / BM / ZH** appeal posts.
* **Interactive Model & Error Analysis:** Displays 5-fold CV benchmarks, top gain features, and slice-level actual vs. predicted rates directly from `careroute_v2_report.json`.
* **Simulated Trust Safeguards:** Demonstrates client-side anti-bot checks (honeypot field, 3 pledges / 60s velocity cap, duplicate detection) and a 4-stage invoice-gated veterinary clinic payout flow.

## Validation Results (`Lalalalaji` Notebook)

Models were evaluated on **14,993** PetFinder listings using leakage-free **5-fold `StratifiedGroupKFold(groups=RescuerID)`** (long-stay rate: **27.99%**):

| Model | ROC-AUC | PR-AUC | LogLoss | Brier | ECE |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Dummy (Mean Rate) | 0.4995 | 0.2797 | 0.5929 | 0.2016 | 0.0000 |
| LogReg (OHE + Num) | 0.7362 | 0.5153 | 0.5221 | 0.1729 | 0.0145 |
| TF-IDF (Desc Only) | 0.6280 | 0.3712 | 0.5736 | 0.1944 | 0.0185 |
| LightGBM (Tabular) | 0.7564 | 0.5487 | 0.5055 | 0.1667 | 0.0075 |
| **LightGBM Platt (Deployed)** | **0.7562** | **0.5483** | **0.5056** | **0.1667** | **0.0060** |
| LGBM+TFIDF Blend | 0.7587 | 0.5505 | 0.5050 | 0.1665 | 0.0160 |
| Blend Platt Calib | 0.7583 | 0.5493 | 0.5042 | 0.1663 | 0.0063 |

* **Why LightGBM Platt (Tabular) is deployed:** Adding TF-IDF text nudged ROC-AUC only slightly (0.7587 vs. 0.7564) while increasing complexity and pre-calibration error (ECE 0.0160). Pure tabular LightGBM + Platt stays lightweight, well-calibrated (ECE 0.0060), and mobile-friendly in-browser.
* **Top Features (Gain):** `Age` (9531), `Breed1` (8679), `photo_per_pet` (5931), `Sterilized` (3659), `desc_upper_ratio` (2658), `log_age` (2073), `State` (2038), `desc_len` (1799).

### Error Analysis Highlight (`PhotoBin`)

| Photo Count | Listings (`n`) | Actual Long-Stay | Predicted Mean |
| :--- | :---: | :---: | :---: |
| 0 photos | 341 | 62.5% | 56.4% |
| 1 photo | 3,075 | 32.9% | 34.0% |
| 2–3 photos | 5,029 | 29.3% | 29.4% |
| 4–5 photos | 4,028 | 25.7% | 24.6% |
| 6+ photos | 2,520 | 18.5% | 19.4% |

## Repository Contents

* `index.html` — Static v2 web app (pure-JS LightGBM evaluator, triage UI, Photo Coach, RM tools, analytics charts, and trust demos).
* `careroute_v2_lgbm.json` — Exported 229-tree LightGBM tabular model, categorical maps, and Platt parameters.
* `careroute_v2_report.json` — 5-fold CV benchmark table, feature importances, and slice error-analysis data.
* `LICENSE` — MIT License (`Copyright (c) 2026 rakeshmanshare1-afk`).
* `README.md` — Project overview, validation summary, limitations, and future scope.

## Cost & Limitations

* **Hosting Cost:** Designed for **$0/month** infrastructure cost on standard static GitHub Pages hosting.
* **Simulated Flows & Fees:** Anti-bot pledge checks, clinic payout verification stages, and micro-donation fee comparisons (sample card 3.0% + RM 1.00 vs. FPX RM 1.00 flat vs. DuitNow QR 0.5% scenario) are **illustrative simulations** for hackathon review; actual bank, PayNet, and payment gateway rates vary.
* **Observational Correlations:** Model counterfactual shifts reflect historical PetFinder.my associations rather than causal guarantees. For example, older pets already marked `Sterilized = Yes` can show a slightly higher predicted long-stay score in historical data because longer-stay shelter animals are more likely to have been sterilized while waiting; rescues should treat veterinary care decisions independently of listing scores.

## Next Steps (Post-Hackathon)

* Connect server-side payment webhooks and live Malaysian DuitNow QR / FPX merchant onboarding.
* Add backend rate-limiting, audit logs, and OCR-assisted veterinary clinic invoice verification.
* Evaluate lightweight image-quality / Pawpularity signals directly in the browser via quantized models.

## License

Released under the [MIT License](./LICENSE).
