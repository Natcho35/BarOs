from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
MAX_ACTIVE_ORDERS = 20
MAX_IMAGE_PIXELS = 25_000_000
DEFAULT_TRUSTED_INGRESS_IPS = ("172.30.32.2", "127.0.0.1", "::1")
DEFAULT_SUPERVISOR_API_URL = "http://supervisor/core/api"


def load_dotenv_file(dotenv_path: Path) -> None:
    """Load simple KEY=VALUE pairs from a .env file without overriding os.environ."""
    if not dotenv_path.is_file():
        return
    try:
        content = dotenv_path.read_text(encoding="utf-8")
    except OSError:
        return
    for raw_line in content.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if not key:
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        os.environ.setdefault(key, value)


def _parse_bool(raw: str | None, default: bool = False) -> bool:
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


@dataclass(frozen=True)
class Settings:
    is_ha_mode: bool
    data_dir: Path
    seed_dir: Path
    static_dir: Path
    uploads_dir: Path
    options_path: Path
    gemini_api_key: str
    gemini_model: str
    guest_menu_base_url: str
    allow_direct_admin: bool
    trusted_ingress_ips: frozenset[str]
    max_active_orders: int = MAX_ACTIVE_ORDERS
    order_webhook_url: str = ""
    order_notify_service: str = ""
    supervisor_token: str = ""
    supervisor_api_url: str = DEFAULT_SUPERVISOR_API_URL


def load_settings() -> Settings:
    app_dir = Path(__file__).resolve().parent
    baros_root = app_dir.parent
    seed_dir = app_dir / "seed"
    static_dir = app_dir / "static"

    options_path = Path(os.environ.get("BAROS_OPTIONS_PATH", "/data/options.json"))
    extra_ips_raw = os.environ.get("TRUSTED_INGRESS_IPS", "")
    if "TRUSTED_INGRESS_IPS" in os.environ:
        trusted_ips = frozenset(
            ip.strip() for ip in extra_ips_raw.split(",") if ip.strip()
        )
    else:
        trusted_ips = frozenset(DEFAULT_TRUSTED_INGRESS_IPS)

    if options_path.is_file():
        options: dict = {}
        try:
            loaded = json.loads(options_path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                options = loaded
        except (OSError, json.JSONDecodeError):
            options = {}

        data_dir = Path(os.environ.get("BAROS_DATA_DIR", str(options_path.parent)))
        gemini_api_key = str(options.get("gemini_api_key") or "").strip()
        gemini_model = str(options.get("gemini_model") or DEFAULT_GEMINI_MODEL).strip()
        guest_menu_base_url = str(options.get("guest_menu_base_url") or "").strip()
        order_webhook_url = str(options.get("order_webhook_url") or "").strip()
        order_notify_service = str(options.get("order_notify_service") or "").strip()
        allow_direct_admin = _parse_bool(os.environ.get("ALLOW_DIRECT_ADMIN"), False)
        is_ha_mode = True
    else:
        load_dotenv_file(baros_root / ".env")
        data_dir = Path(os.environ.get("BAROS_DATA_DIR", str(baros_root / "data")))
        gemini_api_key = os.environ.get("GEMINI_API_KEY", "").strip()
        gemini_model = os.environ.get("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip()
        guest_menu_base_url = os.environ.get("GUEST_MENU_BASE_URL", "").strip()
        order_webhook_url = os.environ.get("ORDER_WEBHOOK_URL", "").strip()
        order_notify_service = os.environ.get("ORDER_NOTIFY_SERVICE", "").strip()
        allow_direct_admin = _parse_bool(os.environ.get("ALLOW_DIRECT_ADMIN"), False)
        is_ha_mode = False

    supervisor_token = os.environ.get("SUPERVISOR_TOKEN", "").strip()
    supervisor_api_url = (
        os.environ.get("SUPERVISOR_API_URL", DEFAULT_SUPERVISOR_API_URL).strip().rstrip("/")
        or DEFAULT_SUPERVISOR_API_URL
    )

    if not gemini_model:
        gemini_model = DEFAULT_GEMINI_MODEL

    return Settings(
        is_ha_mode=is_ha_mode,
        data_dir=data_dir,
        seed_dir=seed_dir,
        static_dir=static_dir,
        uploads_dir=data_dir / "uploads",
        options_path=options_path,
        gemini_api_key=gemini_api_key,
        gemini_model=gemini_model,
        guest_menu_base_url=guest_menu_base_url,
        allow_direct_admin=allow_direct_admin,
        trusted_ingress_ips=trusted_ips,
        order_webhook_url=order_webhook_url,
        order_notify_service=order_notify_service,
        supervisor_token=supervisor_token,
        supervisor_api_url=supervisor_api_url,
    )
