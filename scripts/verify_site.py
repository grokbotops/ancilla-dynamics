#!/usr/bin/env python3
"""Verify the Ancilla Dynamics static site.

Default mode matches the live site on main. Booking-link, font, and palette
locks turn on only with --require-booking-link or --strict-redesign.
"""

from __future__ import annotations

import argparse
import html
import os
import re
import socket
import sys
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Callable, Iterable
from urllib.parse import unquote, urlparse

BOOKING_URL = "https://calendar.app.google/orfJh9ZgSDmi8wMP6"
SITE_PAGES = (
    "index.html",
    "clinics/index.html",
    "trades/index.html",
    "real-estate/index.html",
    "custom/index.html",
    "privacy/index.html",
    "terms/index.html",
)
REDESIGN_PAGES = ("index.html", "clinics/index.html", "trades/index.html", "real-estate/index.html", "custom/index.html")
REQUIRED_REDESIGN_FILES = (
    "clinics/index.html",
    "trades/index.html",
    "real-estate/index.html",
    "custom/index.html",
    "assets/styles.css",
    "assets/motion.js",
    "assets/fonts/archivo-latin-var.woff2",
    "assets/fonts/plex-mono-400-latin.woff2",
)
PROTECTED_NONEMPTY = ("CNAME", "privacy/index.html", "terms/index.html")
PROTECTED_PRESENT = (".nojekyll",)
SKIP_DIR_NAMES = {".git", ".cursor", ".github", "tests", "scripts", "__pycache__"}
VIEWPORTS = ((320, 800), (1280, 800))
LABEL_VIEWPORTS = ((320, 800), (375, 800), (1280, 800))
OVERFLOW_SLACK_PX = 8
BEAT_LABELS = ("Request", "Page", "Follow-up", "Calendar")
MIN_PARAGRAPH_GAP_PX = 8
BRAND_FONTS = ("Archivo", "IBM Plex Mono")
BRAND_COLORS = ("#0B0F14", "#1B2229", "#E8E2D6", "#7EB8C9")

LEGAL_PHRASES = (
    "hipaa-compliant ai",
    "hipaa compliant ai",
    "guaranteed patients",
    "guaranteed revenue",
    "guaranteed roi",
    "guaranteed leads",
    "100% hipaa",
    "100% hipaa-compliant",
    "100% hipaa compliant",
)

AI_CLICHES = (
    "delve",
    "tapestry",
    "game-changer",
    "game changer",
    "seamless synergy",
    "elevate your",
    "unlock the power",
    "in today's fast-paced",
    "it's important to note",
    "cutting-edge",
    "revolutionize",
)

PLACEHOLDER_PATTERNS = (
    re.compile(r"lorem ipsum", re.I),
    re.compile(r"\bTODO\b"),
    re.compile(r"\bTBD\b"),
)

DASH_CHARS = ("\u2014", "\u2013")
FOOTER_MEANING = 'Ancilla (an-SIL-uh) — Latin for "helper." Steady systems that run quietly in the background so your business keeps moving.'
DASH_ENTITIES = ("&mdash;", "&ndash;", "&#8212;", "&#8211;", "&#x2014;", "&#x2013;")

EXTERNAL_SCHEMES = {"http", "https"}
SKIP_SCHEMES = {"mailto", "tel", "sms"}


@dataclass(frozen=True)
class Finding:
    check: str
    path: str
    detail: str

    def format(self) -> str:
        return f"{self.check}: {self.path}: {self.detail}"


@dataclass
class Options:
    root: Path
    require_booking_link: bool = False
    strict_redesign: bool = False
    check_external: bool = False
    skip_browser: bool = False
    checks: tuple[str, ...] = ()


@dataclass
class PageDoc:
    rel: str
    path: Path
    raw: str
    parser: "SiteHTMLParser"
    parse_error: str | None = None


class SiteHTMLParser(HTMLParser):
    def __init__(self, raw: str) -> None:
        super().__init__(convert_charrefs=True)
        self.raw = raw
        self.has_html = False
        self.html_lang: str | None = None
        self.has_title = False
        self.title_text = ""
        self.has_viewport = False
        self.links: list[tuple[str, str, str]] = []
        self.images: list[tuple[str, str | None]] = []
        self.empty_controls: list[str] = []
        self._capture_title = False
        self._open_anchors: list[dict[str, str]] = []
        self._open_buttons: list[dict[str, str]] = []
        self._in_script_or_style = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        ad = {k.lower(): (v if v is not None else "") for k, v in attrs}
        if tag in {"script", "style"}:
            self._in_script_or_style += 1
        if tag == "html":
            self.has_html = True
            lang = ad.get("lang", "").strip()
            self.html_lang = lang or None
        if tag == "title":
            self.has_title = True
            self._capture_title = True
        if tag == "meta" and ad.get("name", "").lower() == "viewport":
            if ad.get("content", "").strip():
                self.has_viewport = True
        if tag == "a":
            href = ad.get("href")
            self._open_anchors.append(
                {
                    "href": href if href is not None else "",
                    "has_href": "href" in ad,
                    "text": "",
                    "aria": ad.get("aria-label", "").strip(),
                }
            )
            if href:
                self.links.append(("href", href, tag))
        if tag == "button":
            self._open_buttons.append(
                {
                    "text": "",
                    "aria": ad.get("aria-label", "").strip(),
                }
            )
        if tag == "img":
            src = ad.get("src", "")
            alt = ad.get("alt") if "alt" in ad else None
            self.images.append((src, alt))
            if src:
                self.links.append(("src", src, tag))
        if tag in {"link", "script", "source", "iframe"}:
            for key in ("href", "src"):
                value = ad.get(key, "").strip()
                if value:
                    self.links.append((key, value, tag))

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style"} and self._in_script_or_style:
            self._in_script_or_style -= 1
        if tag == "title":
            self._capture_title = False
        if tag == "a" and self._open_anchors:
            item = self._open_anchors.pop()
            name = (item["text"] or item["aria"]).strip()
            href = item["href"].strip()
            if (not item["has_href"]) or href == "" or name == "":
                self.empty_controls.append("empty link")
        if tag == "button" and self._open_buttons:
            item = self._open_buttons.pop()
            name = (item["text"] or item["aria"]).strip()
            if name == "":
                self.empty_controls.append("empty button")

    def handle_data(self, data: str) -> None:
        if self._capture_title:
            self.title_text += data
        if self._in_script_or_style:
            return
        if self._open_anchors:
            self._open_anchors[-1]["text"] += data
        if self._open_buttons:
            self._open_buttons[-1]["text"] += data

    def visible_text(self) -> str:
        text = re.sub(r"(?is)<script\b[^>]*>.*?</script>", " ", self.raw)
        text = re.sub(r"(?is)<style\b[^>]*>.*?</style>", " ", text)
        text = re.sub(r"(?is)<!--.*?-->", " ", text)
        text = re.sub(r"(?is)<[^>]+>", " ", text)
        return html.unescape(text)


def repo_root_from(start: Path | None = None) -> Path:
    if start is not None:
        return start.resolve()
    return Path(__file__).resolve().parent.parent


def iter_html_pages(root: Path) -> list[Path]:
    pages: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [name for name in dirnames if name not in SKIP_DIR_NAMES]
        for name in filenames:
            if name.endswith(".html"):
                pages.append(Path(dirpath) / name)
    return sorted(pages)


def load_pages(root: Path) -> list[PageDoc]:
    docs: list[PageDoc] = []
    for path in iter_html_pages(root):
        rel = path.relative_to(root).as_posix()
        raw = path.read_text(encoding="utf-8")
        parser = SiteHTMLParser(raw)
        error = None
        try:
            parser.feed(raw)
            parser.close()
        except Exception as exc:  # HTMLParser is lenient; this catches decoder bugs
            error = str(exc)
        docs.append(PageDoc(rel=rel, path=path, raw=raw, parser=parser, parse_error=error))
    return docs


def check_protected(root: Path, _pages: list[PageDoc], _opts: Options) -> list[Finding]:
    findings: list[Finding] = []
    for rel in PROTECTED_PRESENT:
        path = root / rel
        if not path.is_file():
            findings.append(Finding("protected", rel, "missing protected file"))
    for rel in PROTECTED_NONEMPTY:
        path = root / rel
        if not path.is_file():
            findings.append(Finding("protected", rel, "missing protected file"))
        elif path.stat().st_size == 0:
            findings.append(Finding("protected", rel, "protected file is empty"))
    index = root / "index.html"
    if not index.is_file() or index.stat().st_size == 0:
        findings.append(Finding("protected", "index.html", "missing or empty homepage"))
    return findings


def check_html_structure(root: Path, pages: list[PageDoc], _opts: Options) -> list[Finding]:
    findings: list[Finding] = []
    if not pages:
        findings.append(Finding("html", ".", "no HTML pages found"))
        return findings
    for page in pages:
        stripped = page.raw.lstrip()
        if not stripped.lower().startswith("<!doctype html>"):
            findings.append(Finding("html", page.rel, "missing <!DOCTYPE html>"))
        if page.parse_error:
            findings.append(Finding("html", page.rel, f"HTML parse error: {page.parse_error}"))
        if not page.parser.has_html:
            findings.append(Finding("html", page.rel, "missing <html> element"))
        if not page.parser.html_lang:
            findings.append(Finding("html", page.rel, "missing <html lang>"))
        if not page.parser.has_title or not page.parser.title_text.strip():
            findings.append(Finding("html", page.rel, "missing or empty <title>"))
        if not page.parser.has_viewport:
            findings.append(Finding("html", page.rel, 'missing <meta name="viewport">'))
        for kind in page.parser.empty_controls:
            findings.append(Finding("html", page.rel, kind))
        for src, alt in page.parser.images:
            if alt is None or not str(alt).strip():
                findings.append(Finding("html", page.rel, f"img missing non-empty alt: {src}"))
    return findings


def _is_external(url: str) -> bool:
    parsed = urlparse(url)
    return parsed.scheme in EXTERNAL_SCHEMES or url.startswith("//")


def _local_target(root: Path, page: PageDoc, url: str) -> Path | None:
    parsed = urlparse(url)
    if parsed.scheme in SKIP_SCHEMES:
        return None
    if parsed.scheme and parsed.scheme not in EXTERNAL_SCHEMES:
        return None
    if _is_external(url):
        return None
    path = unquote(parsed.path)
    if path == "":
        return page.path
    if path.startswith("/"):
        target = (root / path.lstrip("/")).resolve()
    else:
        target = (page.path.parent / path).resolve()
    try:
        target.relative_to(root.resolve())
    except ValueError:
        return target
    if url.endswith("/") or target.is_dir() or path.endswith("/"):
        if target.is_dir() or not target.suffix:
            candidate = target / "index.html"
            if candidate.exists() or url.endswith("/") or path.endswith("/"):
                return candidate
    return target


def _well_formed_external(url: str) -> bool:
    if url.startswith("//"):
        url = "https:" + url
    parsed = urlparse(url)
    if parsed.scheme not in EXTERNAL_SCHEMES:
        return False
    if not parsed.netloc or " " in url:
        return False
    if "." not in parsed.netloc and parsed.netloc not in {"localhost"}:
        return False
    return True


def _head_ok(url: str, timeout: float = 8.0) -> tuple[bool, str]:
    request = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "ancilla-verify-site"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            code = getattr(response, "status", 200)
            if 200 <= int(code) < 400:
                return True, str(code)
            return False, f"HTTP {code}"
    except urllib.error.HTTPError as exc:
        if exc.code in {405, 403, 400}:
            get_req = urllib.request.Request(url, method="GET", headers={"User-Agent": "ancilla-verify-site"})
            try:
                with urllib.request.urlopen(get_req, timeout=timeout) as response:
                    code = getattr(response, "status", 200)
                    if 200 <= int(code) < 400:
                        return True, str(code)
                    return False, f"HTTP {code}"
            except Exception as get_exc:
                return False, str(get_exc)
        if 200 <= exc.code < 400:
            return True, str(exc.code)
        return False, f"HTTP {exc.code}"
    except Exception as exc:
        return False, str(exc)


def check_links(root: Path, pages: list[PageDoc], opts: Options) -> list[Finding]:
    findings: list[Finding] = []
    found_booking = False
    external_urls: set[str] = set()
    for page in pages:
        for _attr, url, _tag in page.parser.links:
            url = url.strip()
            if not url or url.startswith("#"):
                continue
            parsed = urlparse(url)
            if parsed.scheme in SKIP_SCHEMES:
                continue
            if "calendar.app.google" in url:
                if url.rstrip("/") != BOOKING_URL:
                    findings.append(
                        Finding("links", page.rel, f"booking URL must be {BOOKING_URL}, found {url}")
                    )
                else:
                    found_booking = True
            if _is_external(url):
                if not _well_formed_external(url):
                    findings.append(Finding("links", page.rel, f"malformed external URL: {url}"))
                else:
                    external_urls.add(url)
                continue
            target = _local_target(root, page, url)
            if target is None:
                continue
            if not target.exists():
                findings.append(Finding("links", page.rel, f"broken local asset: {url}"))
    require_booking = opts.require_booking_link or opts.strict_redesign
    if require_booking and not found_booking:
        findings.append(Finding("links", "index.html", f"missing booking link {BOOKING_URL}"))
    if found_booking:
        ok, detail = True, "present"
        if opts.check_external:
            ok, detail = _head_ok(BOOKING_URL)
            if not ok and _offline_error(detail):
                print(f"warn: booking URL live check skipped ({detail})", file=sys.stderr)
            elif not ok:
                findings.append(Finding("links", BOOKING_URL, f"booking URL live check failed: {detail}"))
        elif not _well_formed_external(BOOKING_URL):
            findings.append(Finding("links", BOOKING_URL, "booking URL is malformed"))
    if opts.check_external:
        for url in sorted(external_urls):
            ok, detail = _head_ok(url)
            if ok:
                continue
            if _offline_error(detail):
                print(f"warn: external live check skipped for {url} ({detail})", file=sys.stderr)
                continue
            findings.append(Finding("links", url, f"external live check failed: {detail}"))
    return findings


def _offline_error(detail: str) -> bool:
    lowered = detail.lower()
    needles = (
        "timed out",
        "timeout",
        "temporary failure",
        "name or service not known",
        "nodename nor servname",
        "network is unreachable",
        "connection refused",
        "failed to establish",
        "urlopen error",
    )
    return any(item in lowered for item in needles)


def check_copy(root: Path, pages: list[PageDoc], _opts: Options) -> list[Finding]:
    findings: list[Finding] = []
    for page in pages:
        raw_lower = page.raw.lower()
        visible = page.parser.visible_text()
        visible_lower = visible.lower()
        # The locked footer line uses one em dash: Ancilla (an-SIL-uh) — Latin for "helper."
        dash_raw = page.raw.replace(FOOTER_MEANING, "")
        for dash in DASH_CHARS:
            if dash in dash_raw:
                findings.append(Finding("copy", page.rel, f"banned dash character {dash!r}"))
        for entity in DASH_ENTITIES:
            if entity.lower() in raw_lower:
                findings.append(Finding("copy", page.rel, f"banned dash entity {entity}"))
        for phrase in AI_CLICHES:
            if phrase in visible_lower:
                findings.append(Finding("copy", page.rel, f"banned AI copy: {phrase}"))
        for pattern in PLACEHOLDER_PATTERNS:
            if pattern.search(page.raw) or pattern.search(visible):
                findings.append(Finding("copy", page.rel, f"placeholder text matched {pattern.pattern}"))
    return findings


def check_legal(root: Path, pages: list[PageDoc], _opts: Options) -> list[Finding]:
    findings: list[Finding] = []
    for page in pages:
        haystack = html.unescape(page.raw).lower()
        for phrase in LEGAL_PHRASES:
            if phrase in haystack:
                findings.append(Finding("legal", page.rel, f"prohibited phrase: {phrase}"))
    return findings


def check_redesign(root: Path, pages: list[PageDoc], opts: Options) -> list[Finding]:
    if not opts.strict_redesign:
        return []
    findings: list[Finding] = []
    by_rel = {page.rel: page for page in pages}
    for rel in REQUIRED_REDESIGN_FILES:
        path = root / rel
        if not path.is_file() or path.stat().st_size == 0:
            findings.append(Finding("redesign", rel, "missing redesign file"))
    styles = root / "assets" / "styles.css"
    style_text = styles.read_text(encoding="utf-8") if styles.is_file() else ""
    for rel in REDESIGN_PAGES:
        page = by_rel.get(rel)
        if page is None:
            findings.append(Finding("redesign", rel, "missing redesign page"))
            continue
        haystack = f"{page.raw}\n{style_text}"
        for font in BRAND_FONTS:
            if font not in haystack:
                findings.append(Finding("redesign", rel, f"missing brand font {font}"))
        for color in BRAND_COLORS:
            if color.lower() not in haystack.lower():
                findings.append(Finding("redesign", rel, f"missing brand color {color}"))
    index = by_rel.get("index.html")
    clinics = by_rel.get("clinics/index.html")
    trades = by_rel.get("trades/index.html")
    if index is not None:
        required_home = (
            'href="/trades/#text-program-heading"',
            "Front Desk Alerts SMS disclosures live on",
            'href="/real-estate/">Real Estate</a>',
            'href="/custom/">Custom</a>',
        )
        for needle in required_home:
            if needle not in index.raw:
                findings.append(Finding("redesign", "index.html", f"missing locked homepage string: {needle}"))
        if BOOKING_URL not in index.raw:
            findings.append(Finding("redesign", "index.html", f"missing booking link {BOOKING_URL}"))
    if clinics is not None:
        required_clinics = (
            BOOKING_URL,
            "2 to 3 business days",
            "Email and SMS reminders built with test data (zero patient records touched) and tested on a real phone before launch.",
            "We work inside your own GoHighLevel account, so your account stays yours with nothing to migrate.",
            "Our build work stays out of patient records",
            "Two separate areas. Our build work stays in pages and automations and does not go into patient records.",
            "Request",
            "Follow-up",
            "Calendar",
        )
        visible_clinics = " ".join(clinics.parser.visible_text().split())
        for needle in required_clinics:
            if needle not in clinics.raw and needle not in visible_clinics:
                findings.append(Finding("redesign", "clinics/index.html", f"missing locked clinics string: {needle}"))
        banned_clinics = (
            "48 to 72",
            "waiting weeks",
            "slow VA",
            "Front desk call coverage",
            "Owner Dashboard",
            "You own your data",
            "An email or SMS follow-up, set up without accessing or handling Protected Health Information (PHI).",
        )
        visible = clinics.parser.visible_text()
        for needle in banned_clinics:
            if needle.lower() in clinics.raw.lower() or needle.lower() in visible.lower():
                findings.append(Finding("redesign", "clinics/index.html", f"banned clinics string: {needle}"))
        if clinics.raw.count(BOOKING_URL) < 2:
            findings.append(Finding("redesign", "clinics/index.html", "both Book a call buttons must use the locked booking URL"))
    if trades is not None:
        if 'id="text-program-heading"' not in trades.raw:
            findings.append(Finding("redesign", "trades/index.html", "missing #text-program-heading anchor"))
        if "855-912-9499" not in trades.raw:
            findings.append(Finding("redesign", "trades/index.html", "missing Front Desk Alerts phone disclosure"))
        if BOOKING_URL not in trades.raw:
            findings.append(Finding("redesign", "trades/index.html", f"missing booking link {BOOKING_URL}"))
    for rel in REDESIGN_PAGES:
        page = by_rel.get(rel)
        if page is None:
            continue
        for needle in ('href="/real-estate/"', 'href="/custom/"', "Book a 15-Min Walkthrough"):
            if needle not in page.raw:
                findings.append(Finding("redesign", rel, f"missing five-page nav link: {needle}"))
        if "from a laptop" in page.parser.visible_text().lower():
            findings.append(Finding("redesign", rel, "banned string: from a laptop"))
    real_estate = by_rel.get("real-estate/index.html")
    if real_estate is not None:
        visible = " ".join(real_estate.parser.visible_text().split())
        for needle in ("Clear boundaries", "Never brokerage advice", "Fair Housing compliance", "No promised closings or commissions", BOOKING_URL):
            if needle not in visible and needle not in real_estate.raw:
                findings.append(Finding("redesign", "real-estate/index.html", f"missing real estate string: {needle}"))
    trades_page = by_rel.get("trades/index.html")
    if trades_page is not None and "Front Desk Alerts text program" not in trades_page.raw:
        findings.append(Finding("redesign", "trades/index.html", "missing Front Desk Alerts text program disclosure"))
    served = " ".join(page.raw for page in pages)
    for banned in ("Serenadi", "Serena", "48 to 72 business hours"):
        if banned.lower() in served.lower():
            findings.append(Finding("redesign", ".", f"banned served string: {banned}"))
    return findings


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        return


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _serve(root: Path, port: int) -> ThreadingHTTPServer:
    handler = lambda *args, **kwargs: _QuietHandler(*args, directory=str(root), **kwargs)
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    deadline = time.time() + 5
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=0.5) as response:
                if response.status == 200:
                    return server
        except Exception:
            time.sleep(0.05)
    server.shutdown()
    raise RuntimeError(f"local http.server did not become ready on port {port}")


def _page_url(port: int, rel: str) -> str:
    if rel == "index.html":
        return f"http://127.0.0.1:{port}/"
    if rel.endswith("/index.html"):
        return f"http://127.0.0.1:{port}/{rel[: -len('index.html')]}"
    return f"http://127.0.0.1:{port}/{rel}"


def _ignore_console(text: str, location_url: str) -> bool:
    blob = f"{text} {location_url}".lower()
    return "favicon.ico" in blob


def check_overflow(root: Path, pages: list[PageDoc], opts: Options) -> list[Finding]:
    if opts.skip_browser:
        return []
    findings: list[Finding] = []
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return [Finding("overflow", ".", "playwright is not installed")]

    port = _free_port()
    server = _serve(root, port)
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True)
            try:
                targets = [page.rel for page in pages] or list(SITE_PAGES)
                for rel in targets:
                    url = _page_url(port, rel)
                    for width, height in VIEWPORTS:
                        context = browser.new_context(viewport={"width": width, "height": height})
                        page = context.new_page()
                        console_errors: list[str] = []
                        page_errors: list[str] = []

                        def on_console(msg: object, bucket: list[str] = console_errors) -> None:
                            msg_type = getattr(msg, "type", "")
                            text = getattr(msg, "text", "")
                            location = getattr(msg, "location", {}) or {}
                            loc_url = location.get("url", "") if isinstance(location, dict) else ""
                            if msg_type == "error" and not _ignore_console(str(text), str(loc_url)):
                                bucket.append(str(text))

                        def on_page_error(exc: object, bucket: list[str] = page_errors) -> None:
                            bucket.append(str(exc))

                        page.on("console", on_console)
                        page.on("pageerror", on_page_error)
                        try:
                            page.goto(url, wait_until="load", timeout=15000)
                            metrics = page.evaluate(
                                """() => ({
                                  scrollWidth: document.documentElement.scrollWidth,
                                  clientWidth: document.documentElement.clientWidth,
                                  bodyScrollWidth: document.body ? document.body.scrollWidth : 0,
                                  bodyClientWidth: document.body ? document.body.clientWidth : 0
                                })"""
                            )
                        except Exception as exc:
                            findings.append(
                                Finding("overflow", rel, f"{width}x{height} navigation failed: {exc}")
                            )
                            context.close()
                            continue
                        doc_limit = metrics["clientWidth"] + OVERFLOW_SLACK_PX
                        body_limit = metrics["bodyClientWidth"] + OVERFLOW_SLACK_PX
                        if metrics["scrollWidth"] > doc_limit:
                            findings.append(
                                Finding(
                                    "overflow",
                                    rel,
                                    f"{width}x{height} document overflow "
                                    f"{metrics['scrollWidth']} > {metrics['clientWidth']}",
                                )
                            )
                        if metrics["bodyClientWidth"] > 0 and metrics["bodyScrollWidth"] > body_limit:
                            findings.append(
                                Finding(
                                    "overflow",
                                    rel,
                                    f"{width}x{height} body overflow "
                                    f"{metrics['bodyScrollWidth']} > {metrics['bodyClientWidth']}",
                                )
                            )
                        for err in console_errors:
                            findings.append(Finding("overflow", rel, f"{width}x{height} console error: {err}"))
                        for err in page_errors:
                            findings.append(Finding("overflow", rel, f"{width}x{height} page error: {err}"))
                        context.close()
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
    return findings


_LABEL_LAYOUT_JS = """() => {
  const labels = [...document.querySelectorAll('.engine__hour, .engine__mark')];
  return labels.flatMap((el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || el.getClientRects().length === 0) {
      return [];
    }
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
    return [{
      text: (el.textContent || '').trim(),
      className: el.className,
      lineCount: rects.length,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth
    }];
  });
}"""

_PARAGRAPH_GAP_JS = """() => {
  const pairs = [];
  for (const paragraph of document.querySelectorAll('main p')) {
    const next = paragraph.nextElementSibling;
    if (!next || next.tagName !== 'P') continue;
    const first = paragraph.getBoundingClientRect();
    const second = next.getBoundingClientRect();
    pairs.push({
      first: (paragraph.textContent || '').trim().slice(0, 48),
      second: (next.textContent || '').trim().slice(0, 48),
      gap: second.top - first.bottom
    });
  }
  return pairs;
}"""


def check_layout(root: Path, pages: list[PageDoc], opts: Options) -> list[Finding]:
    if opts.skip_browser:
        return []
    findings: list[Finding] = []
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return [Finding("layout", ".", "playwright is not installed")]

    by_rel = {page.rel for page in pages}
    port = _free_port()
    server = _serve(root, port)
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True)
            try:
                if "clinics/index.html" in by_rel:
                    url = _page_url(port, "clinics/index.html")
                    for width, height in LABEL_VIEWPORTS:
                        context = browser.new_context(viewport={"width": width, "height": height})
                        page = context.new_page()
                        try:
                            page.goto(url, wait_until="load", timeout=15000)
                            page.evaluate("async () => { await document.fonts.ready; }")
                            labels = page.evaluate(_LABEL_LAYOUT_JS)
                        except Exception as exc:
                            findings.append(
                                Finding("layout", "clinics/index.html", f"{width}x{height} label check failed: {exc}")
                            )
                            context.close()
                            continue
                        found = {item["text"] for item in labels}
                        for expected in BEAT_LABELS:
                            if expected not in found:
                                findings.append(
                                    Finding(
                                        "layout",
                                        "clinics/index.html",
                                        f"{width}x{height} missing visible beat label {expected}",
                                    )
                                )
                        for item in labels:
                            text = item["text"]
                            if item["lineCount"] != 1:
                                findings.append(
                                    Finding(
                                        "layout",
                                        "clinics/index.html",
                                        f"{width}x{height} beat label {text!r} wraps onto {item['lineCount']} lines",
                                    )
                                )
                            if item["scrollWidth"] > item["clientWidth"] + 1:
                                findings.append(
                                    Finding(
                                        "layout",
                                        "clinics/index.html",
                                        f"{width}x{height} beat label {text!r} overflows its box",
                                    )
                                )
                        context.close()
                if "trades/index.html" in by_rel:
                    url = _page_url(port, "trades/index.html")
                    for width, height in VIEWPORTS:
                        context = browser.new_context(viewport={"width": width, "height": height})
                        page = context.new_page()
                        try:
                            page.goto(url, wait_until="load", timeout=15000)
                            page.evaluate("async () => { await document.fonts.ready; }")
                            pairs = page.evaluate(_PARAGRAPH_GAP_JS)
                        except Exception as exc:
                            findings.append(
                                Finding("layout", "trades/index.html", f"{width}x{height} paragraph check failed: {exc}")
                            )
                            context.close()
                            continue
                        if not pairs:
                            findings.append(
                                Finding(
                                    "layout",
                                    "trades/index.html",
                                    f"{width}x{height} found no consecutive paragraphs to measure",
                                )
                            )
                        for pair in pairs:
                            if pair["gap"] < MIN_PARAGRAPH_GAP_PX:
                                findings.append(
                                    Finding(
                                        "layout",
                                        "trades/index.html",
                                        f"{width}x{height} consecutive paragraphs have {pair['gap']:.1f}px gap",
                                    )
                                )
                        context.close()
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
    return findings


CHECKS: dict[str, Callable[[Path, list[PageDoc], Options], list[Finding]]] = {
    "protected": check_protected,
    "html": check_html_structure,
    "links": check_links,
    "copy": check_copy,
    "legal": check_legal,
    "redesign": check_redesign,
    "overflow": check_overflow,
    "layout": check_layout,
}


def run_checks(opts: Options) -> list[Finding]:
    pages = load_pages(opts.root)
    selected = opts.checks or tuple(CHECKS)
    findings: list[Finding] = []
    for name in selected:
        findings.extend(CHECKS[name](opts.root, pages, opts))
    return findings


def parse_args(argv: Iterable[str] | None = None) -> Options:
    parser = argparse.ArgumentParser(description="Verify the Ancilla Dynamics static site.")
    parser.add_argument("--root", type=Path, default=None, help="Site root. Defaults to the repository root.")
    parser.add_argument(
        "--require-booking-link",
        action="store_true",
        help=f"Fail unless a page links to {BOOKING_URL}.",
    )
    parser.add_argument(
        "--strict-redesign",
        action="store_true",
        help="Require the booking link plus locked fonts and palette on index.html.",
    )
    parser.add_argument(
        "--check-external",
        action="store_true",
        help="HEAD-check external URLs. Network failures warn instead of failing.",
    )
    parser.add_argument(
        "--skip-browser",
        action="store_true",
        help="Skip the Playwright overflow check. CI must not pass this flag.",
    )
    parser.add_argument(
        "--check",
        action="append",
        dest="checks",
        choices=sorted(CHECKS),
        help="Run only the named check. Repeatable.",
    )
    args = parser.parse_args(list(argv) if argv is not None else None)
    root = repo_root_from(args.root)
    return Options(
        root=root,
        require_booking_link=args.require_booking_link,
        strict_redesign=args.strict_redesign,
        check_external=args.check_external,
        skip_browser=args.skip_browser,
        checks=tuple(args.checks or ()),
    )


def main(argv: Iterable[str] | None = None) -> int:
    opts = parse_args(argv)
    findings = run_checks(opts)
    if findings:
        print(f"FAIL {len(findings)} finding(s) in {opts.root}")
        for finding in findings:
            print(finding.format())
        return 1
    mode = []
    if opts.strict_redesign:
        mode.append("strict-redesign")
    if opts.require_booking_link:
        mode.append("require-booking-link")
    if opts.check_external:
        mode.append("check-external")
    if opts.skip_browser:
        mode.append("skip-browser")
    suffix = f" ({', '.join(mode)})" if mode else ""
    print(f"PASS {opts.root}{suffix}")
    print("checks: " + ", ".join(opts.checks or tuple(CHECKS)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
