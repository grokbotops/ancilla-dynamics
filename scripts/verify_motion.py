#!/usr/bin/env python3
"""scripts/verify_motion.py: redesign gate. Exits non-zero on any failure."""
import argparse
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
ROUTES = {"home": "/", "clinics": "/clinics/", "trades": "/trades/"}
SIZES = {"desktop": (1440, 900), "phone": (390, 844)}
INK = (11, 15, 20)
ALLOWED = {"0b0f14", "1b2229", "e8e2d6", "7eb8c9", "9b9892", "4d4e4e", "435e69", "4e5254", "bcb8af"}
NAMES = ["Ancilla Owner Dashboard", "HVAC Front Desk", "Remote Digital & AI Operations"]
REEL = "ancilla-emblem-living-reel-15s"
ASSETS = {
    "ancilla-emblem-ink.png": "163169fd2df2bb38aecc953c4a2354e74855bb27e92263f28ba3bb47936385a2",
    REEL + ".webm": "9dec2a84b8bfd5c9dc51adf89bf3ae0ac2d9824f5d7839195fa817980d62c056",
    REEL + ".mp4": "e6f6545ad51de5a881717a7ce0e957ad1169bd6dca9ebe1c1c28cad91aa05488",
}
PROTECTED = {
    ".nojekyll": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "CNAME": "3517b7188f3e43eff77e8eacbe18e9d16c50e9862ee5bb34df32aa3b9042ea6b",
    "privacy/index.html": "e5aba34dcdd14bbb401526d878fa43426e12a446716a36dc65c40b0f5886b739",
    "terms/index.html": "9eba8d9a88064a130ec5803f35da7c2c0280c6ce7218f003cf4171da15a312e8",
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
TEXT_JS = """() => { const c = document.body.cloneNode(true);
  c.querySelectorAll('script,style,noscript').forEach(n => n.remove());
  const meta = Array.from(document.querySelectorAll('meta[content]')).map(m => m.content).join(' ');
  return (document.title + ' ' + meta + ' ' + c.textContent).replace(/\\s+/g, ' '); }"""
BLOCKS_JS = """() => [document.title]
  .concat(Array.from(document.querySelectorAll('meta[content]')).map(m => m.content))
  .concat(Array.from(document.querySelectorAll('img[alt]')).map(i => i.alt))
  .concat(Array.from(document.querySelectorAll('p,li,h1,h2,h3,h4,figcaption,[data-offering="owner-dashboard"]')).map(e => e.textContent))"""
COLOR_JS = """() => { const out = {};
  const add = (v, el, prop) => { const m = (v || '').match(/^rgba?\\(([^)]+)\\)$/);
    if (!m) { if (v && v !== 'none' && !v.startsWith('url')) out[v] = el.tagName + ' ' + prop; return; }
    const n = m[1].split(/[ ,\\/]+/).map(Number); if (n.length > 3 && n[3] === 0) return;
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


def strip_mae(image, left, top, right, bottom):
    left, top = max(0, round(left)), max(0, round(top))
    right, bottom = min(image.width, round(right)), min(image.height, round(bottom))
    if right - left < 1 or bottom - top < 1:
        return None
    data = image.crop((left, top, right, bottom)).tobytes()
    return sum(abs(v - INK[i % 3]) for i, v in enumerate(data)) / len(data)


def static_checks(use_3d):
    for name, digest in ASSETS.items():
        path = EMBLEM / name
        check(2, path.exists() and sha(path.read_bytes()) == digest, f"locked asset intact: {name}")
    for name, digest in PROTECTED.items():
        data = (ROOT / name).read_bytes()
        main = subprocess.run(["git", "show", f"origin/main:{name}"], cwd=SCRIPT_ROOT, capture_output=True)
        check(9, sha(data) == digest, f"{name} matches the hash table")
        check(9, main.returncode == 0 and main.stdout == data, f"{name} is identical to origin/main")
    css = (ROOT / "assets/styles.css").read_text(encoding="utf-8")
    for path in ("index.html", "clinics/index.html", "trades/index.html"):
        html = (ROOT / path).read_text(encoding="utf-8")
        css += " ".join(re.findall(r"<style[^>]*>(.*?)</style>", html, re.S)) + " ".join(re.findall(r'style="([^"]*)"', html))
        check(6, f'href="{BOOKING}"' in html, f"{path} has the exact booking link")
    found = {"".join(c * 2 for c in h) if len(h) == 3 else h[:6] for h in
             (x.lower() for x in re.findall(r"#([0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?)\b", css))}
    found |= {"".join(f"{int(n):02x}" for n in t) for t in re.findall(r"rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)", css)}
    check(8, not found - ALLOWED, f"off-palette values in CSS: {sorted(found - ALLOWED)}")
    check(8, not re.search(r"\b(?:hsl|hwb|lab|lch|oklab|oklch)a?\(", css), "CSS uses only hex and rgb colours")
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
        # Browsers cancel media requests when a video pauses or the page closes. That is not a failure.
        if not ("ERR_ABORTED" in (request.failure or "") and re.search(r"\.(webm|mp4)$", request.url)):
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


def reel_checks(page, label, out):
    try:
        page.wait_for_selector('html[data-reel="live"]', timeout=20000, state="attached")
    except Exception:
        check(2, False, f"{label} reel started")
        return
    page.wait_for_timeout(700)
    state = "() => { const v = document.querySelector('.reel__video'); return { t: v.currentTime, ready: v.readyState, paused: v.paused, muted: v.muted }; }"
    before = page.evaluate(state)
    page.wait_for_timeout(500)
    after = page.evaluate(state)
    check(2, after["ready"] >= 3 and not after["paused"] and after["muted"], f"{label} reel state {after}")
    check(2, after["t"] != before["t"], f"{label} reel time advances")
    page.add_style_tag(content=".reel__feather,.hero__copy,.motion-toggle,header,.bar{visibility:hidden!important}")
    page.wait_for_timeout(150)
    image = Image.open(io.BytesIO(page.screenshot(scale="css"))).convert("RGB")
    image.save(out / f"seam-{label}.png")
    b = page.evaluate("() => { const r = document.querySelector('.reel__video').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }")
    left, top, right, bottom = b
    strips = {
        "left": ((left + 1, top, left + 5, bottom), (left - 5, top, left - 1, bottom)),
        "right": ((right - 5, top, right - 1, bottom), (right + 1, top, right + 5, bottom)),
        "top": ((left, top + 1, right, top + 5), (left, top - 5, right, top - 1)),
        "bottom": ((left, bottom - 5, right, bottom - 1), (left, bottom + 1, right, bottom + 5)),
    }
    for side, pair in strips.items():
        for where, box in zip(("inside", "outside"), pair):
            mae = strip_mae(image, *box)
            if mae is not None:
                check(2, mae <= 2, f"{label} {side} edge {where} MAE {mae:.2f}")


def route_checks(browser, origin, out):
    for size, (width, _) in SIZES.items():
        for route, path in ROUTES.items():
            label = f"{route}-{size}"
            context, page, log = open_page(browser, size)
            page.goto(origin + path, wait_until="load")
            page.wait_for_timeout(1200)
            page.screenshot(path=str(out / f"{label}-hero.png"))
            if size == "phone" and route == "home":
                clear = page.evaluate("""() => {
                  const copy = document.querySelector('.hero__copy');
                  const bar = document.querySelector('.bar');
                  if (!copy || !bar) return false;
                  return copy.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top + 1;
                }""")
                check(6, clear, f"{label} hero copy sits above the phone bar")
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
            for name, pattern in LINT.items():
                hit = re.search(pattern, text, re.I)
                check(8, not hit, f"{label} {name}: {hit.group(0) if hit else 'none'}")
            mixed = [t.strip()[:80] for t in page.evaluate(BLOCKS_JS) if "Owner Dashboard" in t and "HVAC" in t]
            check(8, not mixed, f"{label} HVAC beside Owner Dashboard: {mixed}")
            bad = {k: v for k, v in page.evaluate(COLOR_JS).items() if k not in ALLOWED}
            check(8, not bad, f"{label} off-palette colours: {bad}")
            if route == "home":
                for name in NAMES:
                    check(8, name in text, f"{label} names {name}")
                check(8, page.locator('[data-offering="owner-dashboard"]').count() == 1, f"{label} dashboard row is marked")
            if size == "phone":
                heavy = [u for u in log["urls"] if ".glb" in u or "emblem3d" in u or "draco" in u]
                check(7, not heavy and page.locator("canvas").count() == 0, f"{label} no 3D on phones {heavy}")
            if route == "home":
                reel_checks(page, label, out)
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
            if route == "home":
                still = page.evaluate("""() => { const i = document.querySelector('.reel__still'), r = i.getBoundingClientRect();
                  return i.naturalWidth > 0 && r.height > 100 && r.top < innerHeight && getComputedStyle(i).opacity === '1'; }""")
                video = page.evaluate("() => { const v = document.querySelector('.reel__video'); return v.paused && v.hidden; }")
                check(5, still, f"{label} still is visible")
                check(5, video, f"{label} video is paused and hidden")
            page.screenshot(path=str(out / f"{label}.png"))
            for step in range(11):
                scroll_to(page, step / 10)
            heavy = [u for u in log["urls"] if re.search(r"\.(webm|mp4|glb)|emblem3d", u)]
            check(5, not heavy, f"{label} loads no motion files {heavy}")
            check(3, not log["errors"], f"{label} clean run {log['errors'][:5]}")
            context.close()


def media_checks(browser, origin):
    page = browser.new_page()
    page.goto(origin + "/", wait_until="load")
    seam = page.evaluate(SEAM_JS, f"/assets/emblem/{REEL}.webm")
    check(2, seam["mae"] <= 2, f"loop seam MAE {seam['mae']:.2f}")
    check(2, abs(seam["duration"] - 14.5) < 0.1, f"reel duration {seam['duration']:.3f}s")
    page.close()


def parse_rgb(value):
    match = re.match(r"rgba?\(([^)]+)\)", value or "")
    if not match:
        return None
    nums = [float(part) for part in re.split(r"[ ,/]+", match.group(1)) if part]
    return tuple(nums[:3]) if len(nums) >= 3 else None


def rel_lum(rgb):
    def channel(value):
        value = value / 255
        return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4
    red, green, blue = (channel(part) for part in rgb)
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue


def contrast_ratio(fg, bg):
    lighter, darker = sorted((rel_lum(fg), rel_lum(bg)), reverse=True)
    return (lighter + 0.05) / (darker + 0.05)


def review_checks(browser, origin, out):
    for size in SIZES:
        context, page, log = open_page(browser, size)
        page.goto(origin + "/", wait_until="load")
        page.wait_for_timeout(800)
        for target in (0.4, 0.55, 0.75):
            page.evaluate("""(want) => {
              const stage = document.querySelector('.stage');
              const pin = document.querySelector('.pin');
              const travel = Math.max(1, stage.offsetHeight - pin.offsetHeight);
              const t = 0.15 + want * 0.6;
              window.scrollTo(0, stage.offsetTop + t * travel);
            }""", target)
            page.wait_for_timeout(250)
            hits = page.evaluate("""() => {
              const pin = document.querySelector('.pin').getBoundingClientRect();
              const p = Number(getComputedStyle(document.querySelector('.stage')).getPropertyValue('--p')) || 0;
              const cover = pin.top + (1 - p) * pin.height;
              const y = Math.min(pin.bottom - 12, cover + 28);
              return [0.2, 0.5, 0.8].map((fx) => {
                const x = pin.left + pin.width * fx;
                const el = document.elementFromPoint(x, y);
                return {
                  p, x, y,
                  ink: Boolean(el && el.closest('.scene--ink')),
                  stone: Boolean(el && el.closest('.scene--stone')),
                  name: el ? (el.className || el.tagName) : 'none'
                };
              });
            }""")
            bad = [hit for hit in hits if hit["ink"] or not hit["stone"]]
            check(4, not bad, f"home-{size} inversion p={target} hits stone {hits}")
            page.screenshot(path=str(out / f"home-{size}-wipe-{str(target).replace('.', '')}.png"))
        check(3, not log["errors"], f"home-{size} inversion clean run {log['errors'][:5]}")
        context.close()

    context, page, log = open_page(browser, "desktop")
    page.goto(origin + "/clinics/", wait_until="load")
    page.wait_for_timeout(800)
    price = page.evaluate("""() => {
      const amount = document.querySelector('.price__amount');
      const num = amount && amount.querySelector('.num');
      return amount && num ? { amount: getComputedStyle(amount).fontSize, num: getComputedStyle(num).fontSize } : null;
    }""")
    check(4, bool(price) and price["amount"] == price["num"], f"clinics price numeral size {price}")
    page.locator("#price").screenshot(path=str(out / "clinics-desktop-price.png"))

    copies = page.locator(".engine__copy")
    hidden = []
    for index in range(copies.count()):
        copies.nth(index).scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        hit = copies.nth(index).evaluate("""(copy) => {
          const r = copy.getBoundingClientRect();
          const el = document.elementFromPoint(r.left + Math.min(48, r.width / 2), r.top + Math.min(20, r.height / 2));
          return {
            text: copy.textContent.replace(/\\s+/g, ' ').trim().slice(0, 72),
            ok: Boolean(el) && (copy.contains(el) || el === copy),
            stage: Boolean(el && el.closest('.engine__stage')),
            name: el ? (el.className || el.tagName) : 'none'
          };
        }""")
        if not hit["ok"] or hit["stage"]:
            hidden.append(hit)
    check(4, not hidden, f"clinics desktop beat copy hittable {hidden}")
    marks = page.evaluate("""() => [...document.querySelectorAll('.engine__mark')].map((mark) => {
      const r = mark.getBoundingClientRect();
      return { text: mark.textContent.trim(), top: r.top, visible: r.height > 0 && r.bottom > 0 };
    })""")
    page.locator("[data-engine-track]").scroll_into_view_if_needed()
    page.wait_for_timeout(200)
    sticky = page.evaluate("""() => [...document.querySelectorAll('.engine__mark')].map((mark) => {
      const r = mark.getBoundingClientRect();
      const header = document.querySelector('.site-header').getBoundingClientRect();
      return { text: mark.textContent.trim(), top: r.top, headerBottom: header.bottom, covered: r.top < header.bottom - 1 };
    })""")
    check(4, sticky and not any(item["covered"] for item in sticky), f"clinics rail labels clear the header {sticky}")
    page.screenshot(path=str(out / "clinics-desktop-engine.png"))

    contrast_rows = page.evaluate("""() => {
      const rows = [];
      document.querySelectorAll('.checks__status').forEach((el) => {
        const bg = el.closest('.account__checks') || el.parentElement;
        rows.push({ kind: 'status', text: el.textContent.trim(), fg: getComputedStyle(el).color, bg: getComputedStyle(bg).backgroundColor, size: parseFloat(getComputedStyle(el).fontSize) });
      });
      document.querySelectorAll('svg text').forEach((text) => {
        const tr = text.getBoundingClientRect();
        document.querySelectorAll('svg rect.plate').forEach((plate) => {
          if (plate.ownerSVGElement !== text.ownerSVGElement) return;
          const pr = plate.getBoundingClientRect();
          const overlap = !(tr.right < pr.left || tr.left > pr.right || tr.bottom < pr.top || tr.top > pr.bottom);
          if (overlap) rows.push({ kind: 'plate', text: text.textContent.trim(), fg: getComputedStyle(text).fill, bg: getComputedStyle(plate).fill, size: parseFloat(getComputedStyle(text).fontSize) });
        });
      });
      return rows;
    }""")
    weak = []
    for row in contrast_rows:
        fg, bg = parse_rgb(row["fg"]), parse_rgb(row["bg"])
        need = 3.0 if row["size"] >= 24 else 4.5
        ratio = contrast_ratio(fg, bg) if fg and bg else 0
        row["ratio"] = round(ratio, 2)
        if ratio < need:
            weak.append(row)
    check(8, contrast_rows and not weak, f"clinics contrast {weak or contrast_rows}")
    page.locator(".account__checks").screenshot(path=str(out / "clinics-desktop-checks.png"))
    page.locator(".account__own").screenshot(path=str(out / "clinics-desktop-sketch.png"))
    check(3, not log["errors"], f"clinics-desktop review clean run {log['errors'][:5]}")
    context.close()


def desktop_3d_check(browser, origin, out):
    context, page, log = open_page(browser, "desktop")
    page.goto(origin + "/?emblem3d=test", wait_until="load")
    page.locator(".chamber").scroll_into_view_if_needed()
    try:
        page.wait_for_selector('.chamber[data-chamber="live"] canvas', timeout=60000)
        page.wait_for_timeout(2000)
        info = page.evaluate("""() => { const host = document.querySelector('.chamber__visual'), c = document.querySelector('.chamber canvas'), s = getComputedStyle(c);
          return { dpr: c.width / c.clientWidth, pointer: s.pointerEvents, touch: s.touchAction, hostH: host.clientHeight, canvasH: c.clientHeight }; }""")
        check(7, info["dpr"] <= 1.51 and info["pointer"] == "none" and info["touch"] == "pan-y", f"desktop canvas {info}")
        check(7, info["hostH"] >= 400 and info["canvasH"] >= 400, f"desktop 3D stage stays tall {info}")
        page.screenshot(path=str(out / "home-desktop-3d.png"))
        canvas_path = out / "home-desktop-3d-canvas.png"
        page.locator(".chamber canvas").screenshot(path=str(canvas_path))
        canvas = Image.open(canvas_path).convert("RGB")
        lit_rows = []
        for y in range(canvas.height):
            if any(sum(abs(canvas.getpixel((x, y))[i] - INK[i]) for i in range(3)) > 18 for x in range(canvas.width)):
                lit_rows.append(y)
        margin = canvas.height - 1 - lit_rows[-1] if lit_rows else 0
        check(7, bool(lit_rows) and margin >= 8, f"desktop 3D tail margin {margin}px on {canvas.height}px canvas")
    except Exception as error:
        check(7, False, f"desktop 3D went live: {error}")
    check(3, not log["errors"], f"desktop 3D clean run {log['errors'][:5]}")
    context.close()


def open_viewport(browser, width, height, motion="no-preference"):
    context = browser.new_context(viewport={"width": width, "height": height}, reduced_motion=motion)
    page = context.new_page()
    log = {"errors": []}
    page.on("pageerror", lambda e: log["errors"].append(f"pageerror: {e}"))
    page.on("console", lambda m: log["errors"].append(f"console: {m.text}") if m.type == "error" else None)
    return context, page, log


def r3_checks(browser, origin, out):
    for motion in ("no-preference", "reduce"):
        for width, height in ((320, 700), (390, 844), (768, 1024), (899, 900)):
            label = f"trades-{width}x{height}-{motion}"
            context, page, log = open_viewport(browser, width, height, motion)
            page.goto(origin + "/trades/", wait_until="load")
            page.wait_for_timeout(500)
            info = page.evaluate("""() => {
              const img = document.querySelector('.trades-beats__art');
              const section = document.querySelector('.trades-beats');
              const recent = document.querySelector('#recent-work');
              const ir = img.getBoundingClientRect(), sr = section.getBoundingClientRect();
              const spill = [...section.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().bottom > sr.bottom + 1)
                .map((el) => el.className || el.tagName);
              return {
                ratio: ir.height ? ir.width / ir.height : 0,
                natural: img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0,
                spill,
                sectionBottom: sr.bottom,
                recentTop: recent.getBoundingClientRect().top,
                imgBottom: ir.bottom
              };
            }""")
            ratio_ok = info["natural"] and abs(info["ratio"] - info["natural"]) / info["natural"] <= 0.02
            contained = not info["spill"] and info["imgBottom"] <= info["sectionBottom"] + 1 and info["sectionBottom"] <= info["recentTop"] + 1
            check(4, ratio_ok, f"{label} emblem aspect {info['ratio']:.3f} vs {info['natural']:.3f}")
            check(4, contained, f"{label} section holds its children {info}")
            page.locator(".trades-beats").scroll_into_view_if_needed()
            page.screenshot(path=str(out / f"{label}.png"))
            check(3, not log["errors"], f"{label} clean run {log['errors'][:5]}")
            context.close()

    context, page, log = open_viewport(browser, 1024, 1366)
    page.goto(origin + "/", wait_until="load")
    page.wait_for_timeout(700)
    for state in ("hero", "wipe"):
        if state == "wipe":
            page.evaluate("""() => {
              const stage = document.querySelector('.stage');
              const pin = document.querySelector('.pin');
              const travel = Math.max(1, stage.offsetHeight - pin.offsetHeight);
              window.scrollTo(0, stage.offsetTop + (0.15 + 0.55 * 0.6) * travel);
            }""")
            page.wait_for_timeout(300)
        hit = page.evaluate("""() => {
          const plate = document.querySelector('.scene--ink .plate').getBoundingClientRect();
          const stone = document.querySelector('.scene--stone .plate').getBoundingClientRect();
          const h1 = document.querySelector('.scene--ink h1').getBoundingClientRect();
          const lead = document.querySelector('.scene--stone .lead').getBoundingClientRect();
          const overlap = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
          return {
            p: document.querySelector('.stage').style.getPropertyValue('--p'),
            h1: overlap(plate, h1),
            lead: overlap(stone, lead),
            plate: { t: plate.top, b: plate.bottom, l: plate.left, r: plate.right },
            h1box: { t: h1.top, b: h1.bottom, l: h1.left, r: h1.right },
            leadbox: { t: lead.top, b: lead.bottom, l: lead.left, r: lead.right }
          };
        }""")
        check(4, not hit["h1"] and not hit["lead"], f"home-1024x1366 {state} text clears the emblem {hit}")
        page.screenshot(path=str(out / f"home-1024x1366-{state}.png"))
    check(3, not log["errors"], f"home-1024x1366 clean run {log['errors'][:5]}")
    context.close()

    context, page, log = open_page(browser, "desktop")
    page.goto(origin + "/", wait_until="load")
    page.wait_for_timeout(700)
    tail = page.evaluate("""() => {
      const plate = document.querySelector('.scene--ink .plate').getBoundingClientRect();
      return { bottom: plate.bottom, viewport: innerHeight, gap: innerHeight - plate.bottom };
    }""")
    check(4, tail["gap"] >= 16, f"home-desktop hero tail breathing room {tail}")
    for target in (0, 0.2, 0.3, 0.4, 1):
        page.evaluate("""(want) => {
          const stage = document.querySelector('.stage');
          const pin = document.querySelector('.pin');
          const travel = Math.max(1, stage.offsetHeight - pin.offsetHeight);
          const t = want <= 0 ? 0 : want >= 1 ? 1 : 0.15 + want * 0.6;
          window.scrollTo(0, stage.offsetTop + t * travel);
        }""", target)
        page.wait_for_timeout(250)
        state = page.evaluate("""() => {
          const stage = document.querySelector('.stage');
          const pin = document.querySelector('.pin').getBoundingClientRect();
          const p = Number(stage.style.getPropertyValue('--p')) || 0;
          const cover = pin.top + (1 - p) * pin.height;
          return ['.scene--ink .hero__copy', '.scene--ink .motion-toggle'].map((sel) => {
            const el = document.querySelector(sel);
            const r = el.getBoundingClientRect();
            const shown = getComputedStyle(el).display !== 'none' && r.height > 0;
            return {
              sel, p, shown, inert: el.hasAttribute('inert'),
              above: shown && r.bottom <= cover + 1,
              covered: shown && r.top >= cover - 1
            };
          });
        }""")
        bad = [row for row in state if row["shown"] and (
            (row["p"] == 0 and row["inert"]) or
            (row["above"] and row["inert"]) or
            ((row["covered"] or row["p"] >= 0.999) and not row["inert"])
        )]
        check(4, not bad, f"home-desktop inert at p={target} {bad or state}")
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(250)
    toggle = page.locator(".motion-toggle").first
    before = {"label": toggle.inner_text(), "pressed": toggle.get_attribute("aria-pressed")}
    toggle.click()
    paused = {"label": toggle.inner_text(), "pressed": toggle.get_attribute("aria-pressed")}
    toggle.click()
    resumed = {"label": toggle.inner_text(), "pressed": toggle.get_attribute("aria-pressed")}
    check(4, before == {"label": "Pause motion", "pressed": "false"} and paused == {"label": "Play motion", "pressed": "true"} and resumed == {"label": "Pause motion", "pressed": "false"},
          f"home-desktop pause toggle {before} {paused} {resumed}")
    check(3, not log["errors"], f"home-desktop r3 clean run {log['errors'][:5]}")
    context.close()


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
    parser.add_argument("--no-3d", action="store_true", help="only when the chamber ships without a GLB")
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
            browser = p.chromium.launch()
            route_checks(browser, origin, out)
            review_checks(browser, origin, out)
            r3_checks(browser, origin, out)
            reduced_checks(browser, origin, out)
            media_checks(browser, origin)
            if not args.no_3d:
                desktop_3d_check(browser, origin, out)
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
