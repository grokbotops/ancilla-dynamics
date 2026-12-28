from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "verify_site.py"
MOTION = ROOT / "scripts" / "verify_motion.py"

CLEAN_INDEX = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Clean fixture</title>
  <style>
    body { margin: 0; font-family: sans-serif; }
    main { max-width: 40rem; margin: 0 auto; padding: 1rem; }
  </style>
</head>
<body>
  <main>
    <h1>Ancilla Dynamics</h1>
    <p>Software for local shops. Email <a href="mailto:contact@ancilladynamics.com">contact</a>.</p>
    <p><a href="privacy/">Privacy</a> and <a href="terms/">SMS terms</a>.</p>
    <p><a href="https://ancilladynamics.com/">https://ancilladynamics.com/</a></p>
    <p><img src="logo.png" alt="Ancilla Dynamics mark"></p>
  </main>
</body>
</html>
"""

CLEAN_PRIVACY = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Privacy</title>
</head>
<body>
  <p><a href="../">Home</a></p>
  <p>Privacy policy for Ancilla Dynamics.</p>
</body>
</html>
"""

CLEAN_TERMS = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>SMS terms</title>
</head>
<body>
  <p><a href="../">Home</a></p>
  <p>SMS terms for Ancilla Dynamics.</p>
</body>
</html>
"""

# 1x1 PNG
PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
    b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)


def write_clean_site(root: Path) -> Path:
    (root / "privacy").mkdir(parents=True)
    (root / "terms").mkdir(parents=True)
    (root / ".nojekyll").write_text("", encoding="utf-8")
    (root / "CNAME").write_text("ancilladynamics.com\n", encoding="utf-8")
    (root / "index.html").write_text(CLEAN_INDEX, encoding="utf-8")
    (root / "privacy" / "index.html").write_text(CLEAN_PRIVACY, encoding="utf-8")
    (root / "terms" / "index.html").write_text(CLEAN_TERMS, encoding="utf-8")
    (root / "logo.png").write_bytes(PNG_BYTES)
    return root


def run_verify(root: Path, *extra: str) -> subprocess.CompletedProcess[str]:
    cmd = [sys.executable, str(SCRIPT), "--root", str(root), *extra]
    return subprocess.run(cmd, check=False, capture_output=True, text=True)


def test_clean_fixture_passes(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    result = run_verify(tmp_path)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "PASS" in result.stdout


def test_live_main_site_passes() -> None:
    result = run_verify(ROOT)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "PASS" in result.stdout


def test_require_booking_link_passes_on_redesign() -> None:
    result = run_verify(ROOT, "--require-booking-link", "--skip-browser")
    assert result.returncode == 0, result.stdout + result.stderr
    assert "PASS" in result.stdout


def test_strict_redesign_passes_on_live_site() -> None:
    result = run_verify(ROOT, "--strict-redesign", "--skip-browser")
    assert result.returncode == 0, result.stdout + result.stderr
    assert "PASS" in result.stdout


def test_clinics_and_trades_pages_exist() -> None:
    assert (ROOT / "clinics" / "index.html").is_file()
    assert (ROOT / "trades" / "index.html").is_file()
    clinics = (ROOT / "clinics" / "index.html").read_text(encoding="utf-8")
    trades = (ROOT / "trades" / "index.html").read_text(encoding="utf-8")
    home = (ROOT / "index.html").read_text(encoding="utf-8")
    assert "https://calendar.app.google/orfJh9ZgSDmi8wMP6" in clinics
    assert "https://calendar.app.google/orfJh9ZgSDmi8wMP6" in home
    assert "https://calendar.app.google/orfJh9ZgSDmi8wMP6" in trades
    assert 'id="text-program-heading"' in trades
    assert 'href="/trades/#text-program-heading"' in home
    assert "2 to 3 business days" in clinics
    assert "48 to 72" not in clinics
    assert 'href="/real-estate/">Real Estate</a>' in home
    assert (ROOT / "real-estate" / "index.html").is_file()
    assert (ROOT / "custom" / "index.html").is_file()
    assert "Front desk call coverage" not in clinics
    assert "Owner Dashboard" not in clinics


def test_broken_html_fails(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    (tmp_path / "index.html").write_text(
        "<html><head></head><body><p>No doctype, lang, title, or viewport.</p></body></html>\n",
        encoding="utf-8",
    )
    result = run_verify(tmp_path, "--skip-browser", "--check", "html")
    assert result.returncode == 1
    out = result.stdout
    assert "missing <!DOCTYPE html>" in out
    assert "missing <html lang>" in out
    assert "missing or empty <title>" in out
    assert 'missing <meta name="viewport">' in out


def test_empty_link_and_missing_alt_fail(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    html = CLEAN_INDEX.replace(
        '<p><img src="logo.png" alt="Ancilla Dynamics mark"></p>',
        '<p><a href=""></a><button></button><img src="logo.png" alt=""></p>',
    )
    (tmp_path / "index.html").write_text(html, encoding="utf-8")
    result = run_verify(tmp_path, "--skip-browser", "--check", "html")
    assert result.returncode == 1
    assert "empty link" in result.stdout
    assert "empty button" in result.stdout
    assert "img missing non-empty alt" in result.stdout


def test_broken_local_asset_fails(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    html = CLEAN_INDEX.replace('href="privacy/"', 'href="missing-page/"')
    (tmp_path / "index.html").write_text(html, encoding="utf-8")
    result = run_verify(tmp_path, "--skip-browser", "--check", "links")
    assert result.returncode == 1
    assert "broken local asset: missing-page/" in result.stdout


def test_beat_label_wrap_fails(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    (tmp_path / "clinics").mkdir()
    (tmp_path / "clinics" / "index.html").write_text(
        """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Clinics wrap fixture</title>
  <style>
    body { margin: 0; font: 16px/1.6 monospace; }
    .engine__copy { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr); }
    .engine__hour { margin: 0; overflow-wrap: break-word; }
  </style>
</head>
<body>
  <main>
    <div class="engine__copy"><p class="engine__hour">Request</p><p>One</p></div>
    <div class="engine__copy"><p class="engine__hour">Page</p><p>Two</p></div>
    <div class="engine__copy"><p class="engine__hour">Follow-up</p><p>Three</p></div>
    <div class="engine__copy"><p class="engine__hour">Calendar</p><p>Four</p></div>
  </main>
</body>
</html>
""",
        encoding="utf-8",
    )
    result = run_verify(tmp_path, "--check", "layout")
    assert result.returncode == 1, result.stdout + result.stderr
    assert "beat label" in result.stdout
    assert "Calendar" in result.stdout
    assert "wraps" in result.stdout


def test_trades_paragraph_gap_fails(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    (tmp_path / "trades").mkdir()
    (tmp_path / "trades" / "index.html").write_text(
        """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Trades gap fixture</title>
  <style>
    body { margin: 0; font-family: sans-serif; }
    p { margin: 0; }
  </style>
</head>
<body>
  <main>
    <p>First trades paragraph.</p>
    <p>Second trades paragraph.</p>
  </main>
</body>
</html>
""",
        encoding="utf-8",
    )
    result = run_verify(tmp_path, "--check", "layout")
    assert result.returncode == 1, result.stdout + result.stderr
    assert "consecutive paragraphs" in result.stdout
    assert "0.0px gap" in result.stdout or "0px gap" in result.stdout


def test_overflow_320_fails(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    html = CLEAN_INDEX.replace(
        "<main>",
        '<main><div style="width:800px;height:20px;background:#000"></div>',
    )
    (tmp_path / "index.html").write_text(html, encoding="utf-8")
    result = run_verify(tmp_path, "--check", "overflow")
    assert result.returncode == 1, result.stdout + result.stderr
    assert "320x800" in result.stdout
    assert "overflow" in result.stdout


def test_banned_ai_copy_fails(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    html = CLEAN_INDEX.replace(
        "Software for local shops.",
        "We delve into a tapestry of seamless synergy to elevate your shop.",
    )
    (tmp_path / "index.html").write_text(html, encoding="utf-8")
    result = run_verify(tmp_path, "--skip-browser", "--check", "copy")
    assert result.returncode == 1
    assert "banned AI copy: delve" in result.stdout
    assert "banned AI copy: tapestry" in result.stdout


def test_em_dash_and_placeholder_fail(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    html = CLEAN_INDEX.replace(
        "Software for local shops.",
        "Software for local shops \u2014 Lorem ipsum TODO TBD.",
    )
    (tmp_path / "index.html").write_text(html, encoding="utf-8")
    result = run_verify(tmp_path, "--skip-browser", "--check", "copy")
    assert result.returncode == 1
    assert "banned dash character" in result.stdout
    assert "placeholder text" in result.stdout


@pytest.mark.parametrize(
    "phrase",
    [
        "HIPAA-compliant AI",
        "HIPAA compliant AI",
        "guaranteed patients",
        "guaranteed revenue",
        "guaranteed ROI",
        "guaranteed leads",
        "100% HIPAA",
    ],
)
def test_legal_phrases_fail(tmp_path: Path, phrase: str) -> None:
    write_clean_site(tmp_path)
    html = CLEAN_INDEX.replace("Software for local shops.", f"Our product is {phrase}.")
    (tmp_path / "index.html").write_text(html, encoding="utf-8")
    result = run_verify(tmp_path, "--skip-browser", "--check", "legal")
    assert result.returncode == 1
    assert "prohibited phrase" in result.stdout
    assert phrase.lower() in result.stdout.lower()


def test_missing_protected_file_fails(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    (tmp_path / "CNAME").unlink()
    result = run_verify(tmp_path, "--skip-browser", "--check", "protected")
    assert result.returncode == 1
    assert "missing protected file" in result.stdout
    assert "CNAME" in result.stdout


def test_empty_privacy_fails(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    (tmp_path / "privacy" / "index.html").write_text("", encoding="utf-8")
    result = run_verify(tmp_path, "--skip-browser", "--check", "protected")
    assert result.returncode == 1
    assert "protected file is empty" in result.stdout


def test_booking_link_accepted_when_present(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    html = CLEAN_INDEX.replace(
        "</main>",
        '<p><a href="https://calendar.app.google/orfJh9ZgSDmi8wMP6">Book a call</a></p></main>',
    )
    (tmp_path / "index.html").write_text(html, encoding="utf-8")
    result = run_verify(tmp_path, "--skip-browser", "--require-booking-link")
    assert result.returncode == 0, result.stdout + result.stderr


def _copy_live_site(dest: Path) -> Path:
    import shutil
    for rel in (
        "index.html",
        "404.html",
        "CNAME",
        ".nojekyll",
        "clinics/index.html",
        "trades/index.html",
        "real-estate/index.html",
        "custom/index.html",
        "privacy/index.html",
        "terms/index.html",
        "assets/styles.css",
        "assets/motion.js",
    ):
        target = dest / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, target)
    fonts = dest / "assets" / "fonts"
    fonts.mkdir(parents=True, exist_ok=True)
    for font in (ROOT / "assets" / "fonts").iterdir():
        if font.is_file():
            shutil.copy2(font, fonts / font.name)
    emblem = dest / "assets" / "emblem"
    if (ROOT / "assets" / "emblem").is_dir():
        shutil.copytree(ROOT / "assets" / "emblem", emblem, dirs_exist_ok=True)
    vendor = ROOT / "assets" / "vendor"
    if vendor.is_dir():
        shutil.copytree(vendor, dest / "assets" / "vendor", dirs_exist_ok=True)
    return dest


def test_strict_redesign_requires_homepage_booking(tmp_path: Path) -> None:
    _copy_live_site(tmp_path)
    home = (tmp_path / "index.html").read_text(encoding="utf-8")
    (tmp_path / "index.html").write_text(
        home.replace("https://calendar.app.google/orfJh9ZgSDmi8wMP6", "https://example.com/book"),
        encoding="utf-8",
    )
    result = run_verify(tmp_path, "--strict-redesign", "--skip-browser")
    assert result.returncode == 1
    assert "missing booking link" in result.stdout


def test_strict_redesign_requires_trades_booking(tmp_path: Path) -> None:
    _copy_live_site(tmp_path)
    trades = (tmp_path / "trades" / "index.html").read_text(encoding="utf-8")
    (tmp_path / "trades" / "index.html").write_text(
        trades.replace("https://calendar.app.google/orfJh9ZgSDmi8wMP6", "https://example.com/book"),
        encoding="utf-8",
    )
    result = run_verify(tmp_path, "--strict-redesign", "--skip-browser")
    assert result.returncode == 1
    assert "missing booking link" in result.stdout


def run_motion(root: Path, *extra: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(MOTION), "--root", str(root), "--static-only", "--out", str(root / "motion-out"), *extra],
        cwd=root,
        check=False,
        capture_output=True,
        text=True,
    )


def test_verify_motion_static_passes_on_live_site(tmp_path: Path) -> None:
    result = subprocess.run(
        [sys.executable, str(MOTION), "--root", str(ROOT), "--static-only", "--out", str(tmp_path)],
        cwd=ROOT,
        check=False,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert "0 failures" in result.stdout


def test_verify_motion_fails_when_glb_is_missing(tmp_path: Path) -> None:
    _copy_live_site(tmp_path)
    (tmp_path / "assets" / "emblem" / "ancilla-emblem-h35.glb").unlink()
    result = run_motion(tmp_path)
    assert result.returncode == 1
    assert "GLB is missing" in result.stdout


def test_verify_motion_fails_on_off_palette_css(tmp_path: Path) -> None:
    _copy_live_site(tmp_path)
    css = (tmp_path / "assets" / "styles.css").read_text(encoding="utf-8")
    (tmp_path / "assets" / "styles.css").write_text(css + "\nbody { color: #ff8800; }\n", encoding="utf-8")
    result = run_motion(tmp_path)
    assert result.returncode == 1
    assert "off-palette values in CSS" in result.stdout


def test_verify_motion_fails_when_protected_file_changes(tmp_path: Path) -> None:
    _copy_live_site(tmp_path)
    (tmp_path / "CNAME").write_text("changed.example\n", encoding="utf-8")
    result = run_motion(tmp_path)
    assert result.returncode == 1
    assert "CNAME matches the hash table" in result.stdout


def test_wrong_booking_link_fails(tmp_path: Path) -> None:
    write_clean_site(tmp_path)
    html = CLEAN_INDEX.replace(
        "</main>",
        '<p><a href="https://calendar.app.google/not-the-locked-link">Book a call</a></p></main>',
    )
    (tmp_path / "index.html").write_text(html, encoding="utf-8")
    result = run_verify(tmp_path, "--skip-browser", "--check", "links")
    assert result.returncode == 1
    assert "booking URL must be" in result.stdout
