# Home

The home page is the public one-pager at `/`. A visitor reads what Ancilla Dynamics does and how to make contact.

## Sub-features

- `home-load` renders `index.html` at `/`.
- `home-nav` reaches About, Services, Text program, Contact, Privacy, and SMS terms.
- `home-overflow` stays within the viewport at 320px and 1280px.

## How to get to it (user POV)

- Open `https://ancilladynamics.com/`.
- Open `/` on a local `http.server`.

## Driving it with verify_site.py

Preconditions:

- Repository root is the site root.
- Playwright Chromium is installed.

- **Load.** Run `python3 scripts/verify_site.py`. Exit code `0` and stdout starts with `PASS`.
- **Overflow.** The same command opens `/` at 320x800 and 1280x800 and fails if `scrollWidth` exceeds `clientWidth` by more than 8px.
- **Legacy booking.** Current `main` uses email contact. Do not pass `--require-booking-link` until the redesign adds `https://calendar.app.google/orfJh9ZgSDmi8wMP6`.

## Gotchas

- Chrome requests `/favicon.ico`. The verify script ignores that 404.
- Hash links such as `#about` are in-page links, not files.
