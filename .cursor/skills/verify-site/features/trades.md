# Trades

The trades page at `/trades/` holds the trade-shop offer, founding pilot, Front Desk Alerts disclosure, and the sales-business custom build.

## Sub-features

- `trades-load` renders `trades/index.html` at `/trades/`.
- `trades-sms` keeps `#text-program-heading` on the Front Desk Alerts section.
- `trades-overflow` stays within the viewport at 320px and 1280px.
- `trades-paragraph-gap` keeps a visible vertical gap between consecutive paragraphs at 320px and 1280px.

## How to get to it (user POV)

- Choose Trades or For trades on `/`.
- Open the homepage SMS disclosure link to `/trades/#text-program-heading`.
- Open `https://ancilladynamics.com/trades/`.

## Driving it with verify_site.py

Preconditions:

- `trades/index.html` exists and contains `id="text-program-heading"`.

- **Load.** Run `python3 scripts/verify_site.py --strict-redesign`. The overflow check opens `/trades/` at 320x800 and 1280x800. The layout check requires a visible gap between consecutive paragraphs.
- **SMS anchor.** `/trades/#text-program-heading` must resolve to the Front Desk Alerts heading.

## Gotchas

- Privacy and SMS terms links on this page are root-relative: `/privacy/` and `/terms/`.
- Do not edit `privacy/index.html` or `terms/index.html` when moving the disclosure.
