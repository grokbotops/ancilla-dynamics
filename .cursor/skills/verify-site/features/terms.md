# SMS terms

The SMS terms page at `/terms/` describes the planned Front Desk Alerts text program.

## Sub-features

- `terms-load` renders `terms/index.html`.
- `terms-home` returns to `/` through the Home link.
- `terms-overflow` stays within the viewport at 320px and 1280px.

## How to get to it (user POV)

- Choose SMS terms in the home nav or footer.
- Open `https://ancilladynamics.com/terms/`.

## Driving it with verify_site.py

Preconditions:

- `terms/index.html` exists and is non-empty.

- **Load.** Run `python3 scripts/verify_site.py`. The protected-file check fails if this page is missing or empty.
- **Links.** Local links such as `../` and `../privacy/` must resolve.

## Gotchas

- Do not overwrite `terms/index.html` unless the task names that file.
