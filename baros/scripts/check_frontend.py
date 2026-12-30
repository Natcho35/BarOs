#!/usr/bin/env python3
"""Frontend verification gate for BarOS.

Checks:
1. JavaScript syntax via ``node --check`` on every static JS file.
2. ``App.*`` export/usage cross-check across modular static JS files.
3. No root-absolute ``/api/`` or ``/static/`` paths (Ingress compatibility).
4. Version parity across ``config.yaml``, ``app/main.py`` (``APP_VERSION``),
   ``index.html``, ``menu.html``, and the latest ``CHANGELOG.md`` heading.
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

BAROS_ROOT = Path(__file__).resolve().parent.parent
STATIC_DIR = BAROS_ROOT / "app" / "static"
CONFIG_PATH = BAROS_ROOT / "config.yaml"
MAIN_PATH = BAROS_ROOT / "app" / "main.py"
CHANGELOG_PATH = BAROS_ROOT / "CHANGELOG.md"

JS_GLOB_PATTERNS = ("*.js", "js/*.js")
ROOT_ABS_RE = re.compile(r"""(?:['"`(=]\s*)/(?:api|static)/""")
EXPORT_ASSIGN_RE = re.compile(r"""\bApp\.([A-Za-z_][A-Za-z0-9_]*)\s*=""")
OBJ_ASSIGN_RE = re.compile(r"""Object\.assign\(\s*App\s*,\s*\{(.*?)\}\s*\)""", re.S)
OBJ_KEY_RE = re.compile(r"""^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:""", re.M)
APP_USE_RE = re.compile(r"""\bApp\.([A-Za-z_][A-Za-z0-9_]*)\b""")
ASSET_VER_RE = re.compile(r"""\?v=([0-9]+\.[0-9]+\.[0-9]+)""")


def _iter_js_files() -> list[Path]:
    files: list[Path] = []
    for pat in JS_GLOB_PATTERNS:
        files.extend(sorted(STATIC_DIR.glob(pat)))
    return files


def check_js_syntax(js_files: list[Path]) -> list[str]:
    errors: list[str] = []
    for path in js_files:
        res = subprocess.run(
            ["node", "--check", str(path)],
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode != 0:
            errors.append(f"node --check failed for {path.relative_to(BAROS_ROOT)}: {res.stderr.strip()}")
    return errors


def check_app_exports(js_files: list[Path]) -> tuple[list[str], int, int]:
    exports: set[str] = set()
    uses: set[str] = set()
    for path in js_files:
        text = path.read_text(encoding="utf-8")
        exports.update(EXPORT_ASSIGN_RE.findall(text))
        for block in OBJ_ASSIGN_RE.findall(text):
            exports.update(OBJ_KEY_RE.findall(block))
        uses.update(APP_USE_RE.findall(text))

    # Properties initialized inside window.App = { ... } literal (core.js)
    for path in js_files:
        text = path.read_text(encoding="utf-8")
        for m in re.finditer(r"""(?:window\.)?App\s*=\s*(?:window\.App\s*\|\|\s*)?\{(.*?)\}\s*;""", text, re.S):
            exports.update(OBJ_KEY_RE.findall(m.group(1)))

    # Ignore property accesses that are not module exports if defined dynamically
    missing = sorted(u for u in uses if u not in exports)
    errors = [f"Missing App.* export referenced in JS: App.{name}" for name in missing]
    return errors, len(exports), len(uses)


def check_relative_paths(js_files: list[Path]) -> list[str]:
    errors: list[str] = []
    targets = list(js_files) + [
        STATIC_DIR / "index.html",
        STATIC_DIR / "menu.html",
        STATIC_DIR / "style.css",
    ]
    for path in targets:
        if not path.is_file():
            errors.append(f"Missing static file: {path.relative_to(BAROS_ROOT)}")
            continue
        text = path.read_text(encoding="utf-8")
        for lineno, line in enumerate(text.splitlines(), start=1):
            stripped = line.strip()
            if stripped.startswith("//") or stripped.startswith("/*") or stripped.startswith("*"):
                continue
            if ROOT_ABS_RE.search(line):
                errors.append(
                    f"Root-absolute path found in {path.relative_to(BAROS_ROOT)}:{lineno}: {stripped[:100]}"
                )
    return errors


def check_version_sync() -> tuple[list[str], str]:
    errors: list[str] = []
    cfg_text = CONFIG_PATH.read_text(encoding="utf-8")
    m_cfg = re.search(r'^version:\s*"([^"]+)"', cfg_text, re.M)
    if not m_cfg:
        return ["Could not read version from baros/config.yaml"], ""
    expected = m_cfg.group(1)

    main_text = MAIN_PATH.read_text(encoding="utf-8")
    m_main = re.search(r'^APP_VERSION\s*=\s*"([^"]+)"', main_text, re.M)
    if not m_main:
        errors.append("Missing APP_VERSION constant in baros/app/main.py")
    elif m_main.group(1) != expected:
        errors.append(f"APP_VERSION mismatch: main.py={m_main.group(1)} != config.yaml={expected}")

    for html_name in ("index.html", "menu.html"):
        html_path = STATIC_DIR / html_name
        html_text = html_path.read_text(encoding="utf-8")
        found = sorted(set(ASSET_VER_RE.findall(html_text)))
        if not found:
            errors.append(f"No ?v=... asset query strings found in {html_name}")
        elif found != [expected]:
            errors.append(f"Asset version mismatch in {html_name}: found={found}, expected=[{expected!r}]")

    cl_text = CHANGELOG_PATH.read_text(encoding="utf-8")
    m_cl = re.search(r"^##\s+\[?([0-9]+\.[0-9]+\.[0-9]+)\]?", cl_text, re.M)
    if not m_cl:
        errors.append("No version heading found in baros/CHANGELOG.md")
    elif m_cl.group(1) != expected:
        errors.append(f"CHANGELOG.md latest version={m_cl.group(1)} != config.yaml={expected}")

    return errors, expected


def main() -> int:
    js_files = _iter_js_files()
    errors: list[str] = []
    errors.extend(check_js_syntax(js_files))
    exp_errors, n_exports, n_uses = check_app_exports(js_files)
    errors.extend(exp_errors)
    errors.extend(check_relative_paths(js_files))
    ver_errors, version = check_version_sync()
    errors.extend(ver_errors)

    if errors:
        for err in errors:
            print(f"ERROR: {err}", file=sys.stderr)
        return 1

    print(
        f"FRONTEND_CHECK_OK (files={len(js_files)} exports={n_exports} uses={n_uses} version={version})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
