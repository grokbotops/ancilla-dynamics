# Ancilla Dynamics agent rules

This repository is the public site for Ancilla Dynamics LLC. Read this file before you edit anything. Rebuild `/`, `/clinics/`, and `/trades/` only when a task scopes that work.

## Brand and design lock

Use these values on any homepage redesign. Do not invent a second palette or a second font pair.

- Fonts. `Archivo` for text. `IBM Plex Mono` for labels and code.
- Palette. Ink `#0B0F14`. Gunmetal `#1B2229`. Stone `#E8E2D6`. Lumen `#7EB8C9`.
- Color rule. 60-30-10. About 60 percent ink or stone field, 30 percent gunmetal structure, 10 percent lumen accent.
- Location and support. Humble, Texas, Houston area, and remote. Every build includes post-launch support.
- Booking link. `https://calendar.app.google/orfJh9ZgSDmi8wMP6`

The redesigned site uses Archivo, IBM Plex Mono, the locked palette, and the booking link on `/clinics/`. Run `python3 scripts/verify_site.py --strict-redesign` on every redesign PR.

## Legal rules (Alex Spiro)

- Never use `"HIPAA-compliant AI"` badges or claims.
- Never promise guaranteed patient or revenue numbers.
- State plainly that Ancilla builds GoHighLevel pages and workflows under a signed BAA with zero-PHI handling.
- Publish a client example only after written client OK, and only with zero PHI and zero coaching-group branding.

## Verification rules and hard stops

- Every PR runs `python3 scripts/verify_site.py` and keeps the proof before Klaus reviews.
- Repeat mistakes become automated checks first. Follow `/correct`. Try architecture, then lint, static analysis, or CI, then behavior tests that fail on a real mistake, then this rule-to-enforcer table.
- Never overwrite `CNAME`, `.nojekyll`, `privacy/index.html`, or `terms/index.html` unless the task explicitly scopes that file.
- Proof before done. Never push to `main`. Never force-push. Never commit secrets. Never invent client testimonials, licenses, or reviews.

## Current live site

The redesigned site contains these public files.

- `.nojekyll` (empty on purpose, GitHub Pages skips Jekyll)
- `CNAME` (`ancilladynamics.com`)
- `index.html`
- `clinics/index.html`
- `trades/index.html`
- `404.html`
- `assets/styles.css`, `assets/motion.js`, and `assets/fonts/`
- `privacy/index.html`
- `terms/index.html`

Default verify checks HTML structure, local and external links, 320px and 1280px overflow, walkthrough beat-label wrapping, trades paragraph spacing, banned AI copy, legal-prohibited phrases, and protected-file presence. The booking URL is checked whenever it appears. `--strict-redesign` requires `https://calendar.app.google/orfJh9ZgSDmi8wMP6` on `/`, `/clinics/`, and `/trades/`. Overflow allows 8px of slack so GitHub-hosted Chromium font metrics on the legacy terms page do not fail a 4px difference. A real overflow, such as an 800px block at 320px, still fails. Motion, 3D, reduced-motion, one-tap phone bar, palette, protected hashes, and Lighthouse checks live in `scripts/verify_motion.py`.

## Rule-to-enforcer table

| Rule | Enforcer |
| --- | --- |
| Valid doctype, `<html lang>`, `<title>`, viewport, parseable HTML, no empty links or buttons, non-empty image `alt` | `scripts/verify_site.py` (`html`), `tests/test_verify_site.py`, `.github/workflows/ci.yml` |
| Local `href` and `src` resolve on disk. External URLs are well formed. Booking URL is exact when present | `scripts/verify_site.py` (`links`), `tests/test_verify_site.py`, `.github/workflows/ci.yml` |
| Booking link required on redesign | `scripts/verify_site.py --require-booking-link` or `--strict-redesign` |
| No horizontal overflow at 320x800 or 1280x800. No console or page errors | `scripts/verify_site.py` (`overflow`), `tests/test_verify_site.py`, `.github/workflows/ci.yml` |
| No em dash or en dash as prose punctuation. No AI filler. No placeholder text | `scripts/verify_site.py` (`copy`), `tests/test_verify_site.py`, `.github/workflows/ci.yml` |
| No `HIPAA-compliant AI`, guaranteed patients, guaranteed revenue, guaranteed ROI, guaranteed leads, or `100% HIPAA` | `scripts/verify_site.py` (`legal`), `tests/test_verify_site.py`, `.github/workflows/ci.yml` |
| `.nojekyll`, `CNAME`, `privacy/index.html`, and `terms/index.html` stay present. HTML legal pages and `CNAME` stay non-empty | `scripts/verify_site.py` (`protected`), `tests/test_verify_site.py`, `.github/workflows/ci.yml` |
| Redesign uses Archivo, IBM Plex Mono, and the locked palette | `scripts/verify_site.py --strict-redesign` |
| Homepage, clinics, and trades booking URL is exact | `scripts/verify_site.py --strict-redesign`, `scripts/verify_motion.py`, `tests/test_verify_site.py` |
| Living reel, reduced motion, phone bar, 3D size, palette, protected hashes, Lighthouse | `scripts/verify_motion.py`, `tests/test_verify_site.py`, `.github/workflows/ci.yml` |
| Desktop 3D stage keeps the still's height after the canvas mounts | `scripts/verify_motion.py` (`desktop 3D stage stays tall`) |
| Stone inversion covers Ink hero copy at mid-wipe | `scripts/verify_motion.py` (`inversion p= hits stone`) |
| Clinics beat copy stays hittable beside the engine stage | `scripts/verify_motion.py` (`clinics desktop beat copy hittable`) |
| Clinics price numeral matches the display sentence size | `scripts/verify_motion.py` (`clinics price numeral size`) |
| Clinics status and plate labels meet WCAG contrast | `scripts/verify_motion.py` (`clinics contrast`) |
| Trades emblem keeps its aspect ratio and stays inside the section | `scripts/verify_motion.py` (`trades-WxH emblem aspect`) |
| Portrait tablet hero text does not overlap the emblem plate | `scripts/verify_motion.py` (`home-1024x1366`) |
| Covered Ink hero controls are inert, visible ones stay active | `scripts/verify_motion.py` (`home-desktop inert`) |
| Desktop 3D tail keeps margin above the canvas bottom | `scripts/verify_motion.py` (`desktop 3D tail margin`) |
| `/clinics/` and `/trades/` exist, hour-free walkthrough labels, `2 to 3 business days`, homepage SMS pointer, real estate custom-build line | `scripts/verify_site.py --strict-redesign`, `tests/test_verify_site.py` |
| Walkthrough beat labels stay on one line at 320px, 375px, and 1280px. Consecutive `/trades/` paragraphs keep a visible vertical gap | `scripts/verify_site.py` (`layout`), `tests/test_verify_site.py`, `.github/workflows/ci.yml` |
| 60-30-10 color use, Humble and remote support, GHL plus signed BAA wording, client-example permission | `AGENTS.md` judgment. Klaus review. |
| Every PR runs the verify script with proof before review | `.cursor/skills/verify-site/SKILL.md`, `.github/workflows/ci.yml` |
| Repeat mistakes become automated checks | `/correct` process in this file. New checks land in `scripts/verify_site.py` and `tests/test_verify_site.py` |
| Do not overwrite protected site files unless scoped | `AGENTS.md` hard stop. Diff review. Protected-file presence check |
| No secrets in git | `.github/workflows/ci.yml` gitleaks job step |
| No push to `main`, no force-push, no invented testimonials | `AGENTS.md` hard stop. Human review |

## Commands

```bash
python3 -m pip install -r requirements-dev.txt
python3 -m playwright install chromium
python3 -m pytest -q tests/test_verify_site.py
python3 scripts/verify_site.py
python3 scripts/verify_site.py --strict-redesign
python3 scripts/verify_motion.py --out artifacts/verify
```
