# Home

The home page is the public front door at `/`. A visitor reads what Ancilla Dynamics does, then chooses clinics, trades, or email contact.

## Sub-features

- `home-load` renders `index.html` at `/`.
- `home-nav` reaches Clinics, Trades, How we work, and Contact.
- `home-sms` points Front Desk Alerts SMS disclosures to `/trades/#text-program-heading` and `/terms/`.
- `home-overflow` stays within the viewport at 320px and 1280px.

## How to get to it (user POV)

- Open `https://ancilladynamics.com/`.
- Open `/` on a local `http.server`.

## Driving it with verify_site.py

Preconditions:

- Repository root is the site root.
- Playwright Chromium is installed.

- **Load.** Run `python3 scripts/verify_site.py --strict-redesign`. Exit code `0` and stdout starts with `PASS`.
- **Overflow.** The same command opens `/` at 320x800 and 1280x800 and fails if `scrollWidth` exceeds `clientWidth` by more than 8px.
- **SMS pointer.** The homepage must contain `Front Desk Alerts SMS disclosures live on` and `href="/trades/#text-program-heading"`.

## Gotchas

- Chrome requests `/favicon.ico`. The verify script ignores that 404.
- Hash links such as `#how-we-work` are in-page links, not files.
- The homepage keeps email contact and the exact booking URL `https://calendar.app.google/orfJh9ZgSDmi8wMP6`.
