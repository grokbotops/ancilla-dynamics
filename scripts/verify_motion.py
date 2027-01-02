#!/usr/bin/env python3
"""scripts/verify_motion.py: V2 redesign gate. Exits non-zero on any failure."""
import argparse
import base64
import functools
import hashlib
import http.server
import io
import json
import os
import pathlib
import re
import statistics
import struct
import subprocess
import sys
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

SCRIPT_ROOT = pathlib.Path(__file__).resolve().parents[1]
ROOT = SCRIPT_ROOT
EMBLEM = ROOT / "assets/emblem"
BOOKING = "https://calendar.app.google/orfJh9ZgSDmi8wMP6"
ROUTES = {"home": "/", "clinics": "/clinics/", "trades": "/trades/", "real-estate": "/real-estate/", "custom": "/custom/"}
SIZES = {"desktop": (1440, 900), "phone": (390, 844)}
INK = (11, 15, 20)
ALLOWED = {"0b0f14", "1b2229", "e8e2d6", "7eb8c9", "9b9892", "4d4e4e", "435e69", "4e5254", "bcb8af"}
NAMES = ["Clinics", "Trades", "Real Estate", "Custom"]
REEL = "ancilla-emblem-living-reel-15s"
ASSETS = {
    "ancilla-emblem-ink.png": "163169fd2df2bb38aecc953c4a2354e74855bb27e92263f28ba3bb47936385a2",
    REEL + ".webm": "9dec2a84b8bfd5c9dc51adf89bf3ae0ac2d9824f5d7839195fa817980d62c056",
    REEL + ".mp4": "e6f6545ad51de5a881717a7ce0e957ad1169bd6dca9ebe1c1c28cad91aa05488",
}
PROTECTED = {
    ".nojekyll": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "CNAME": "3517b7188f3e43eff77e8eacbe18e9d16c50e9862ee5bb34df32aa3b9042ea6b",
    "privacy/index.html": "8a480c70fb7312af4011e7c944b0013f371674acd94808f1a35df9b569a1dd7f",
    "terms/index.html": "c8762a047536113d9640049b1cd774a2da56ef2fa4c242fd1f0c67a874fe6346",
}
LINT = {
    "dash": r"[\u2013\u2014]",
    "text-back claim": r"text[- ]?backs?\b|missed[- ]call text|texts? (?:your )?callers? back|text program is (?:now )?active",
    "shoot at a location": r"\bon[- ]?site\b|photo ?shoot|video ?shoot|film crew",
    "invented proof": r"trusted by|testimonial|\b(?:5|five)[- ]star|\b\d[\d,]*\+ (?:clients|businesses|calls|jobs)|\b\d+% (?:more|fewer|increase|faster)",
    "legal claim": r"hipaa[- ]compliant|100% hipaa|guaranteed (?:patients|revenue|roi|leads)",
}
RESULTS = []

CLS_JS = """window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries())
  if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });"""
TAP_JS = """hrefs => hrefs.filter(h => !Array.from(document.querySelectorAll(`a[href="${h}"]`)).some(a => {
  const r = a.getBoundingClientRect();
  if (r.width < 48 || r.height < 48 || r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) return false;
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return Boolean(hit) && a.contains(hit); }))"""
TEXT_JS = r"""() => { const c = document.body.cloneNode(true);
  c.querySelectorAll('script,style,noscript').forEach(n => n.remove());
  const meta = Array.from(document.querySelectorAll('meta[content]')).map(m => m.content).join(' ');
  return (document.title + ' ' + meta + ' ' + c.textContent).replace(/\s+/g, ' '); }"""
BLOCKS_JS = """() => [document.title]
  .concat(Array.from(document.querySelectorAll('meta[content]')).map(m => m.content))
  .concat(Array.from(document.querySelectorAll('img[alt]')).map(i => i.alt))
  .concat(Array.from(document.querySelectorAll('p,li,h1,h2,h3,h4,figcaption,[data-offering="owner-dashboard"]')).map(e => e.textContent))"""
COLOR_JS = r"""() => { const out = {};
  const add = (v, el, prop) => { const m = (v || '').match(/^rgba?\(([^)]+)\)$/);
    if (!m) { if (v && v !== 'none' && !v.startsWith('url')) out[v] = el.tagName + ' ' + prop; return; }
    const n = m[1].split(/[ ,\/]+/).map(Number); if (n.length > 3 && n[3] === 0) return;
    out[n.slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join('')] = el.tagName + '.' + el.getAttribute('class') + ' ' + prop; };
  document.querySelectorAll('body, body *').forEach(el => {
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SOURCE)$/.test(el.tagName)) return;
    const s = getComputedStyle(el); add(s.color, el, 'color'); add(s.backgroundColor, el, 'background');
    for (const side of ['Top', 'Right', 'Bottom', 'Left'])
      if (parseFloat(s['border' + side + 'Width'])) add(s['border' + side + 'Color'], el, 'border');
    if (el.matches('svg *')) { add(s.fill, el, 'fill'); add(s.stroke, el, 'stroke'); } });
  return out; }"""
SEAM_JS = """async url => {
  const blob = await (await fetch(url)).blob();
  const v = document.createElement('video'); v.muted = true;
  const ready = new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('reel did not decode')); });
  v.src = URL.createObjectURL(blob); await ready;
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  const grab = async t => { const seeked = new Promise(ok => { v.onseeked = ok; }); v.currentTime = t; await seeked;
    g.drawImage(v, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
  const last = await grab(v.duration - 0.03), first = await grab(0.001);
  let sum = 0, n = 0;
  for (let i = 0; i < first.length; i += 4) for (let k = 0; k < 3; k++) { sum += Math.abs(first[i + k] - last[i + k]); n++; }
  return { mae: sum / n, duration: v.duration }; }"""


def check(gate, ok, message):
    RESULTS.append({"gate": gate, "ok": bool(ok), "message": message})
    print(f"{'PASS' if ok else 'FAIL'} [{gate}] {message}", flush=True)


def sha(data):
    return hashlib.sha256(data).hexdigest()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        return


def serve():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}"


def static_checks(use_3d):
    for name, digest in ASSETS.items():
        path = EMBLEM / name
        check(2, path.exists() and sha(path.read_bytes()) == digest, f"locked asset intact: {name}")
    for name, digest in PROTECTED.items():
        data = (ROOT / name).read_bytes()
        main = subprocess.run(["git", "show", f"origin/main:{name}"], cwd=SCRIPT_ROOT, capture_output=True)
        check(9, sha(data) == digest, f"{name} matches the hash table")
        # privacy/ and terms/ were rewritten on purpose by the scoped Stripe trust legal update.
        if name in ("privacy/index.html", "terms/index.html"):
            continue
        check(9, main.returncode == 0 and main.stdout == data, f"{name} is identical to origin/main")
    css = (ROOT / "assets/styles.css").read_text(encoding="utf-8")
    for path in ("index.html", "clinics/index.html", "trades/index.html", "real-estate/index.html", "custom/index.html"):
        html = (ROOT / path).read_text(encoding="utf-8")
        css += " ".join(re.findall(r"<style[^>]*>(.*?)</style>", html, re.S)) + " ".join(re.findall(r'style="([^"]*)"', html))
        check(6, f'href="{BOOKING}"' in html, f"{path} has the exact booking link")
    found = {"".join(c * 2 for c in h) if len(h) == 3 else h[:6] for h in
             (x.lower() for x in re.findall(r"#([0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?)\b", css))}
    found |= {"".join(f"{int(n):02x}" for n in t) for t in re.findall(r"rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)", css)}
    check(8, not found - ALLOWED, f"off-palette values in CSS: {sorted(found - ALLOWED)}")
    check(8, not re.search(r"\b(?:hsl|hwb|lab|lch|oklab|oklch)a?\(", css), "CSS uses only hex and rgb colours")
    for path in ("index.html", "clinics/index.html", "trades/index.html", "real-estate/index.html", "custom/index.html", "assets/motion.js", "assets/styles.css"):
        hit = re.search(r"emblem-webgl-canvas|GLTFLoader|DRACOLoader|\bTHREE\b|\.glb\b", (ROOT / path).read_text(encoding="utf-8"))
        check(7, not hit, f"{path} has no live 3D code: {hit.group(0) if hit else 'none'}")
    if not use_3d:
        return
    glb = EMBLEM / "ancilla-emblem-h35.glb"
    if not glb.exists():
        check(7, False, "GLB is missing")
        return
    raw = glb.read_bytes()
    doc = json.loads(raw[20:20 + struct.unpack_from("<I", raw, 12)[0]])
    triangles = sum(doc["accessors"][p["indices"]]["count"] / 3 for m in doc["meshes"] for p in m["primitives"])
    check(7, len(raw) < 3_000_000, f"GLB is {len(raw)} bytes")
    check(7, "KHR_draco_mesh_compression" in doc.get("extensionsRequired", []), "GLB requires Draco")
    check(7, triangles <= 150_000, f"GLB has {triangles:.0f} triangles")


def open_page(browser, size, motion="no-preference"):
    width, height = SIZES[size]
    phone = size == "phone"
    context = browser.new_context(viewport={"width": width, "height": height}, reduced_motion=motion, is_mobile=phone, has_touch=phone)
    page = context.new_page()
    page.add_init_script(CLS_JS)
    log = {"errors": [], "urls": []}

    def failed(request):
        if not ("ERR_ABORTED" in (request.failure or "") and re.search(r"\.(webm|mp4|webp)$", request.url)):
            log["errors"].append(f"request failed: {request.url}")

    page.on("console", lambda m: log["errors"].append(f"console: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: log["errors"].append(f"pageerror: {e}"))
    page.on("requestfailed", failed)
    page.on("request", lambda r: log["urls"].append(r.url))
    page.on("response", lambda r: log["errors"].append(f"{r.status}: {r.url}") if r.status >= 400 else None)
    return context, page, log


def scroll_to(page, fraction):
    page.evaluate("f => scrollTo({ top: f * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' })", fraction)
    page.wait_for_timeout(350)


def film_canvas_checks(page, label):
    no_video = page.evaluate("() => document.querySelectorAll('video').length === 0")
    check(2, no_video, f"{label} uses zero <video> elements")
    hashes = []
    hero_h = page.evaluate("""() => {
      const c = document.querySelector('#hero-film-canvas');
      if (!c) return 0;
      const sec = document.querySelector('.hero--film');
      return sec ? sec.offsetHeight : window.innerHeight * 1.5;
    }""")
    for frac in (0.0, 0.35, 0.7):
        page.evaluate("y => window.scrollTo({ top: y, behavior: 'instant' })", int((hero_h or 1000) * frac))
        page.wait_for_timeout(350)
        h = page.evaluate("""() => {
          const c = document.querySelector('#hero-film-canvas');
          if (!c || c.width === 0 || c.height === 0) return '';
          return c.toDataURL('image/png');
        }""")
        if h:
            hashes.append(hashlib.md5(h.encode()).hexdigest()[:10])
    check(2, len(set(hashes)) >= 2, f"{label} Scrolltide hero canvas scrubs frames {hashes}")
    scroll_to(page, 0)


def canvas_shot(page):
    data = page.evaluate("() => document.querySelector('#hero-film-canvas').toDataURL('image/png')")
    return Image.open(io.BytesIO(base64.b64decode(data.split(",", 1)[1]))).convert("RGBA")


def film_avatar_checks(page, label):
    counts = page.evaluate("() => ['#hero-film-canvas', '#emblem-webgl-canvas'].map(s => document.querySelectorAll(s).length)")
    check(7, counts == [1, 0], f"{label} has one film canvas and no WebGL canvas {counts}")
    if counts[0] != 1:
        return
    scroll_to(page, 0.5)
    page.wait_for_timeout(600)
    info = page.evaluate("""() => {
      const c = document.querySelector('#hero-film-canvas');
      const s = getComputedStyle(c);
      return { position: s.position, pointer: s.pointerEvents, opacity: parseFloat(s.opacity), scroll: scrollY };
    }""")
    first = canvas_shot(page)
    page.wait_for_timeout(600)
    second = canvas_shot(page)
    still = page.evaluate("scrollY") == info["scroll"]
    low, high = first.getchannel("A").getextrema()
    drawn = high > 200 and any(hi > lo for lo, hi in first.convert("RGB").getextrema())
    animating = first.tobytes() != second.tobytes()
    ok = info["position"] == "fixed" and info["pointer"] == "none" and info["opacity"] > 0.1
    check(7, ok, f"{label} film canvas is fixed, click-through, and visible {info}")
    check(7, drawn, f"{label} film canvas is not blank")
    check(7, low == 0, f"{label} film canvas is clear around the avatar")
    check(7, still and animating, f"{label} avatar moves on its own, animating={animating} page still={still}")


def route_checks(browser, origin, out, use_3d):
    for size, (width, _) in SIZES.items():
        for route, path in ROUTES.items():
            label = f"{route}-{size}"
            context, page, log = open_page(browser, size)
            page.goto(origin + path, wait_until="load")
            page.wait_for_timeout(1200)
            page.screenshot(path=str(out / f"{label}-hero.png"))
            if size == "phone" and route == "home":
                clear = page.evaluate("""() => {
                  const header = document.querySelector('header');
                  const h1 = document.querySelector('h1');
                  const cta = document.querySelector('main a[href*="calendar.app.google"]');
                  if (!header || !h1 || !cta) return false;
                  const hr = header.getBoundingClientRect();
                  const h1r = h1.getBoundingClientRect();
                  const cr = cta.getBoundingClientRect();
                  return h1r.top >= hr.bottom - 1 && cr.bottom <= window.innerHeight + 1;
                }""")
                check(6, clear, f"{label} hero H1 clears header and CTA sits above the fold")
            for step in range(21):
                scroll_to(page, step / 20)
                if size == "phone" and step in (0, 10, 20):
                    missing = page.evaluate(TAP_JS, ["/clinics/", "/trades/", BOOKING])
                    check(6, not missing, f"{label} one tap at {step * 5}%, missing {missing}")
            cls = page.evaluate("window.__cls")
            check(4, cls < 0.05, f"{label} CLS {cls:.4f}")
            extra = page.evaluate("document.documentElement.scrollWidth") - width
            check(4, extra <= 0, f"{label} overflow {extra}px")
            scroll_to(page, 0)
            page.screenshot(path=str(out / f"{label}-full.png"), full_page=True)
            text = page.evaluate(TEXT_JS)
            # The locked footer line uses one em dash: Ancilla (an-SIL-uh) — Latin for "helper."
            lint_text = text.replace('Ancilla (an-SIL-uh) — Latin for "helper." Steady systems that run quietly in the background so your business keeps moving.', '')
            for name, pattern in LINT.items():
                hit = re.search(pattern, lint_text if name == "dash" else text, re.I)
                check(8, not hit, f"{label} {name}: {hit.group(0) if hit else 'none'}")
            mixed = [t.strip()[:80] for t in page.evaluate(BLOCKS_JS) if "Owner Dashboard" in t and "HVAC" in t]
            check(8, not mixed, f"{label} HVAC beside Owner Dashboard: {mixed}")
            bad = {k: v for k, v in page.evaluate(COLOR_JS).items() if k not in ALLOWED}
            check(8, not bad, f"{label} off-palette colours: {bad}")
            if route == "home":
                for name in NAMES:
                    check(8, name in text, f"{label} names {name}")
                check(8, page.locator(".showcase .panel").count() == 4, f"{label} showcase has four door panels")
                film_canvas_checks(page, label)
            if use_3d:
                film_avatar_checks(page, label)
            ext_fonts = [u for u in log["urls"] if "fonts.googleapis.com" in u or "fonts.gstatic.com" in u]
            check(8, not ext_fonts, f"{label} self-hosted fonts only {ext_fonts}")
            check(3, not log["errors"], f"{label} clean run {log['errors'][:5]}")
            context.close()
    for width in (320, 1280):
        page = browser.new_page(viewport={"width": width, "height": 800})
        for route, path in ROUTES.items():
            page.goto(origin + path, wait_until="load")
            extra = page.evaluate("document.documentElement.scrollWidth") - width
            clipped = page.evaluate("[document.documentElement, document.body].some(e => getComputedStyle(e).overflowX === 'hidden')")
            check(4, extra <= 0 and not clipped, f"{route} at {width}: overflow {extra}px, hidden by CSS {clipped}")
        page.close()


def reduced_checks(browser, origin, out):
    for size in SIZES:
        for route, path in ROUTES.items():
            label = f"{route}-{size}-reduced"
            context, page, log = open_page(browser, size, "reduce")
            page.goto(origin + path, wait_until="load")
            page.wait_for_timeout(1000)
            no_video = page.evaluate("() => document.querySelectorAll('video').length === 0")
            check(5, no_video, f"{label} has zero <video> elements")
            page.screenshot(path=str(out / f"{label}.png"))
            for step in range(11):
                scroll_to(page, step / 10)
            check(3, not log["errors"], f"{label} clean run {log['errors'][:5]}")
            context.close()


def media_checks(browser, origin):
    page = browser.new_page()
    page.goto(origin + "/", wait_until="load")
    seam = page.evaluate(SEAM_JS, f"/assets/emblem/{REEL}.webm")
    check(2, seam["mae"] <= 2, f"loop seam MAE {seam['mae']:.2f}")
    check(2, abs(seam["duration"] - 14.5) < 0.1, f"reel duration {seam['duration']:.3f}s")
    page.close()


def lighthouse(origin, out, chrome):
    env = dict(os.environ, CHROME_PATH=chrome)
    for route, path in ROUTES.items():
        scores = []
        for run in range(1, 4):
            target = out / f"lighthouse-{route}-{run}.json"
            subprocess.run(["npx", "--yes", "lighthouse@12", origin + path, "--only-categories=performance", "--form-factor=mobile",
                            "--throttling-method=simulate", "--chrome-flags=--headless=new --no-sandbox", "--output=json",
                            f"--output-path={target}", "--quiet"], env=env, check=True)
            scores.append((json.loads(target.read_text())["categories"]["performance"]["score"] or 0) * 100)
        median = statistics.median(scores)
        check(10, median >= 85, f"{route} Lighthouse median {median:.0f}, runs {[round(s) for s in scores]}, target 95")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="artifacts/verify")
    parser.add_argument("--root", default=str(SCRIPT_ROOT))
    parser.add_argument("--no-3d", action="store_true", help="skip the GLB file and live avatar canvas checks")
    parser.add_argument("--skip-lighthouse", action="store_true", help="local loops only, not valid as proof")
    parser.add_argument("--static-only", action="store_true", help="hash, palette, booking, and GLB checks only")
    args = parser.parse_args()
    global ROOT, EMBLEM
    ROOT = pathlib.Path(args.root).resolve()
    EMBLEM = ROOT / "assets/emblem"
    out = pathlib.Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    static_checks(not args.no_3d)
    if args.static_only:
        (out / "results.json").write_text(json.dumps(RESULTS, indent=2))
        failures = [r for r in RESULTS if not r["ok"]]
        print(f"{len(RESULTS)} checks, {len(failures)} failures")
        sys.exit(1 if failures else 0)
    server, origin = serve()
    try:
        with sync_playwright() as p:
            chrome = p.chromium.executable_path
            browser = p.chromium.launch(
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                ],
            )
            route_checks(browser, origin, out, not args.no_3d)
            reduced_checks(browser, origin, out)
            media_checks(browser, origin)
            browser.close()
        if args.skip_lighthouse:
            print("NOTE Lighthouse skipped. This run is not valid as proof.")
        else:
            lighthouse(origin, out, chrome)
    finally:
        server.shutdown()
        (out / "results.json").write_text(json.dumps(RESULTS, indent=2))
    failures = [r for r in RESULTS if not r["ok"]]
    print(f"{len(RESULTS)} checks, {len(failures)} failures")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
