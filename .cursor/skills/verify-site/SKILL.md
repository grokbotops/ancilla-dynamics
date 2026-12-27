---
name: verify-site
description: Drive the Ancilla Dynamics static site in Chromium and run scripts/verify_site.py. Use before claiming a site or harness change is done, and on every PR before Klaus reviews.
---

# Verify the Ancilla Dynamics site

The user-facing surface is a static GitHub Pages site. There is no app server in this repo. Verification serves the checkout with Python `http.server` and drives Chromium through Playwright.

Read `AGENTS.md` before you change copy, layout, or protected files.

## Launch

From the repository root:

```bash
python3 -m pip install -r requirements-dev.txt
python3 -m playwright install chromium
python3 scripts/verify_site.py
```

`scripts/verify_site.py` starts its own local server on a free port, waits until `http://127.0.0.1:<port>/` returns 200, then opens each HTML page. Ready means that homepage response, not merely a bound socket.

To inspect a page by hand:

```bash
python3 -m http.server 8765
```

Then open `http://127.0.0.1:8765/`, `http://127.0.0.1:8765/clinics/`, `http://127.0.0.1:8765/trades/`, `http://127.0.0.1:8765/privacy/`, and `http://127.0.0.1:8765/terms/`.

Teardown: stop the hand-run server with Ctrl+C. The verify script shuts down the server it started.

## Doctor

```bash
python3 scripts/verify_site.py --skip-browser --check protected --check html --check links
```

This confirms the protected files exist and the HTML and links parse. If Playwright is missing, install it before the overflow check. Do not skip the browser check on a PR.

## Drive

Default proof command, including the 320px and 1280px overflow check, walkthrough beat-label wrapping, and trades paragraph spacing:

```bash
python3 scripts/verify_site.py
python3 scripts/verify_motion.py --out artifacts/verify
python3 scripts/verify_motion.py --static-only --out artifacts/verify-static
```

Useful flags:

- `--root PATH` points at a fixture or another checkout.
- `--require-booking-link` fails unless `https://calendar.app.google/orfJh9ZgSDmi8wMP6` is present.
- `--strict-redesign` requires the exact booking link on `/`, `/clinics/`, and `/trades/`, plus Archivo, IBM Plex Mono, the locked palette, `/clinics/`, `/trades/`, and the locked redesign strings.
- `--check-external` live-checks external URLs. Offline network errors warn and do not fail.
- `--skip-browser` is for fast unit work only.

Default mode still checks every HTML page. Redesign proof uses `--strict-redesign`.

Unit tests that prove each check fails on a bad fixture:

```bash
python3 -m pytest -q tests/test_verify_site.py
```

Feature recipes live in `.cursor/skills/verify-site/features/`.

## Evidence

Keep the command, stdout, stderr, and exit code. A pass prints `PASS` and the check list. A fail prints `FAIL` and one line per finding.

For a layout change, also capture Chromium screenshots at 320x800 and 1280x800 for `/`, `/clinics/`, and `/trades/`.

Do not treat a successful HTML parse as overflow proof. Overflow proof is the Playwright check. The check allows 8px of slack for hosted-Chromium font metrics. An 800px-wide block at 320px still fails.

The layout check fails when a walkthrough beat label wraps onto more than one line, or when consecutive `/trades/` paragraphs have less than 8px of vertical gap.

## Cleanup

The verify script closes Chromium and the local server. If a hand-run `http.server` is still listening, stop that process. Do not delete proof logs.

## Helpers

`scripts/verify_site.py` is the helper. It is executable. Run it with `python3 scripts/verify_site.py` or `./scripts/verify_site.py`.
