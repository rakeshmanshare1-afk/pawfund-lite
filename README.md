# CareRoute Lite — Zero-Cost AI Pet Fundraising

A zero-backend, browser-based AI fundraising assistant built for **PetFinder.my - AI Fur Good**.

* **Live Demo:** https://rakeshmanshare1-afk.github.io/pawfund-lite/
* **Kaggle Notebook:** `Lalalalaji` (linked on the PetFinder.my - AI Fur Good Hackathon Writeup)
* **License:** [MIT License](./LICENSE)

## Problem

Small animal shelters and independent rescuers on PetFinder.my spend most of their time caring for animals, leaving little time for marketing. Paid cloud servers and LLM APIs often cost more than small shelters can raise, and small micro-donations (RM 5–RM 20) can lose a large share to fixed checkout fees on standard card gateways.

## Solution

**CareRoute Lite** runs directly in the browser on static GitHub Pages hosting with no backend server, database, or paid API keys required. It estimates adoption urgency (`AdoptionSpeed` / long-stay risk) from pet listing attributes so shelters can highlight overlooked animals with a clearer sponsorship ask and listing tips.

## Validation Results (`Lalalalaji` Notebook)

Models were evaluated on **14,993 PetFinder listings** using **5-fold `GroupKFold(groups=RescuerID)`** to prevent rescuer leakage between train and validation splits:

| Model | 5-Fold GroupKFold CV MAE | CV R² |
| --- | --- | --- |
| **Dummy (Mean Baseline)** | `1.0410` | `-0.0004` |
| **Ridge (Linear Baseline)** | `0.9863` | `0.0597` |
| **HistGradientBoosting (Main)** | `0.9107` | `0.1513` |

* **Notebook Weight Export:** Standardized linear Ridge weights are exported from the Kaggle notebook as `careroute_weights.json` (358 B) using five features: `Type`, `Age`, `Vaccinated`, `PhotoAmt`, and `desc_len`.

## Repository Contents

* `index.html` — Static frontend live demo hosted via GitHub Pages.
* `LICENSE` — MIT License (`Copyright (c) 2026 rakeshmanshare1-afk`).
* `README.md` — Project overview, validation summary, and roadmap.

## Cost & Limitations

* **Hosting Cost:** Designed for `$0/month` infrastructure cost under standard static GitHub Pages hosting.
* **Simulated Flows:** Payment and shelter payout flows in the live demo are simulated for hackathon review.
* **Interim Build Status:** Currently migrating from the 5-feature linear export to upgraded modeling and localized fundraising features before the final hackathon deadline.

## Roadmap

* Upgrade to a Platt-calibrated LightGBM binary long-stay model (`AdoptionSpeed == 4`) with proper categorical encoding, Pawpularity photo-coach signals, and error analysis.
* Sync the upgraded pure-JS model directly into `index.html`.
* Add Malaysian Ringgit (RM) vet care tiers, simulated **DuitNow QR / FPX** fee routing, and EN/BM/ZH language support.
* Add client-side anti-bot safeguards (honeypot, velocity rate-limiting, duplicate checks) and an invoice-gated clinic payout workflow.

## License

Released under the [MIT License](./LICENSE).
