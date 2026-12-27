# Site verification map

This directory lists the user-facing pages of the Ancilla Dynamics site. Read this index, then the matching feature file.

## Baseline preconditions

- The checkout contains `index.html`, `clinics/index.html`, `trades/index.html`, `privacy/index.html`, and `terms/index.html`.
- `python3 scripts/verify_site.py` is the default driver.
- Redesign proof uses `python3 scripts/verify_site.py --strict-redesign`.

## Driving conventions

- Start from the repository root.
- Prefer the verify script over a one-off browser session.
- Keep quoted URLs unchanged.

## Proof and skip reporting

- Capture the verify command and its full output.
- A skipped overflow check is not a pass.

## Features

- [Home](./home.md) covers the public homepage at `/`.
- [Clinics](./clinics.md) covers `/clinics/`.
- [Trades](./trades.md) covers `/trades/`.
- [Privacy](./privacy.md) covers `/privacy/`.
- [SMS terms](./terms.md) covers `/terms/`.
