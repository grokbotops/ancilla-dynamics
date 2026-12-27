# Clinics

The clinics page at `/clinics/` is the GoHighLevel offer for independent medical and wellness clinics.

## Sub-features

- `clinics-load` renders `clinics/index.html` at `/clinics/`.
- `clinics-book` uses `https://calendar.app.google/orfJh9ZgSDmi8wMP6` on both Book a call buttons.
- `clinics-walkthrough` uses the labels Request, Page, Follow-up, and Calendar.
- `clinics-overflow` stays within the viewport at 320px and 1280px.
- `clinics-beat-labels` keeps Request, Page, Follow-up, and Calendar on one line at 320px, 375px, and 1280px.

## How to get to it (user POV)

- Choose Clinics or For clinics on `/`.
- Open `https://ancilladynamics.com/clinics/`.

## Driving it with verify_site.py

Preconditions:

- `clinics/index.html` exists.
- Playwright Chromium is installed.

- **Load.** Run `python3 scripts/verify_site.py --strict-redesign`. The overflow check opens `/clinics/` at 320x800 and 1280x800. The layout check keeps each beat label on one line at 320px, 375px, and 1280px.
- **Turnaround.** The page says `2 to 3 business days` and does not say `48 to 72`.
- **Clinic only.** The page does not mention real estate.

## Gotchas

- Root-relative links such as `/privacy/` need the local HTTP server.
- Reduced motion and a viewport shorter than 440px keep the finished walkthrough drawing.
