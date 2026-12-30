from __future__ import annotations

import io
import os
import socket
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image

BAROS_ROOT = Path(__file__).resolve().parents[1]
if str(BAROS_ROOT) not in sys.path:
    sys.path.insert(0, str(BAROS_ROOT))

STATIC_DIR = BAROS_ROOT / "app" / "static"
SEED_DIR = BAROS_ROOT / "app" / "seed"


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _http_req(
    url: str,
    method: str = "GET",
    data: bytes | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict[str, str], bytes]:
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})

    class _NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None

    opener = urllib.request.build_opener(_NoRedirect)
    try:
        with opener.open(req, timeout=5) as resp:
            return resp.status, {k.lower(): v for k, v in resp.headers.items()}, resp.read()
    except urllib.error.HTTPError as err:
        return err.code, {k.lower(): v for k, v in err.headers.items()}, err.read()


def _wait_ready(base_url: str) -> None:
    deadline = time.monotonic() + 8.0
    while time.monotonic() < deadline:
        try:
            code, _, _ = _http_req(f"{base_url}/api/health")
            if code == 200:
                return
        except Exception:
            time.sleep(0.1)
    raise RuntimeError(f"Server did not become ready at {base_url}")


def _multipart_png() -> tuple[bytes, str]:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (217, 155, 38)).save(buf, format="PNG")
    png_bytes = buf.getvalue()
    boundary = "----BarOSTestBoundary7d9e"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="drink.png"\r\n'
        f"Content-Type: image/png\r\n\r\n"
    ).encode() + png_bytes + f"\r\n--{boundary}--\r\n".encode()
    return body, f"multipart/form-data; boundary={boundary}"


class LiveServerTestBase(unittest.TestCase):
    def _spawn(self, env_extra: dict[str, str]) -> tuple[subprocess.Popen, str]:
        port = _free_port()
        env = os.environ.copy()
        env.update(env_extra)
        proc = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
            ],
            cwd=str(BAROS_ROOT),
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        base = f"http://127.0.0.1:{port}"
        try:
            _wait_ready(base)
        except Exception:
            proc.terminate()
            proc.wait(timeout=5)
            raise
        return proc, base
