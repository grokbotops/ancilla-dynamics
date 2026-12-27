# Privacy

The privacy page at `/privacy/` states how Ancilla Dynamics handles demo-call information and the planned text program.

## Sub-features

- `privacy-load` renders `privacy/index.html`.
- `privacy-home` returns to `/` through the Home link.
- `privacy-overflow` stays within the viewport at 320px and 1280px.

## How to get to it (user POV)

- Choose Privacy in the home nav or footer.
- Open `https://ancilladynamics.com/privacy/`.

## Driving it with verify_site.py

Preconditions:

- `privacy/index.html` exists and is non-empty.

- **Load.** Run `python3 scripts/verify_site.py`. The protected-file check fails if this page is missing or empty.
- **Links.** Local links such as `../` and `../terms/` must resolve.

## Gotchas

- Do not overwrite `privacy/index.html` unless the task names that file.
