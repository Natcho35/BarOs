from __future__ import annotations

import asyncio
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from .config import Settings
from .models import GuestOrder

_SERVICE_SLUG_RE = re.compile(r"^[a-z0-9_]+$")


def is_valid_webhook_url(url: str) -> bool:
    raw = (url or "").strip()
    if not raw or any(ch.isspace() or ord(ch) < 32 for ch in raw):
        return False
    parsed = urllib.parse.urlparse(raw)
    return parsed.scheme in ("http", "https") and bool(parsed.hostname)


def normalize_notify_service(raw: str) -> tuple[str, str] | None:
    cleaned = (raw or "").strip().lower()
    if not cleaned:
        return None
    if cleaned in ("persistent_notification", "persistent_notification.create"):
        return ("persistent_notification", "create")
    if cleaned == "notify":
        return ("notify", "notify")
    if cleaned.startswith("notify."):
        slug = cleaned.split(".", 1)[1].strip()
    elif "." not in cleaned:
        slug = cleaned
    else:
        return None
    if not _SERVICE_SLUG_RE.match(slug):
        return None
    return ("notify", slug)


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _post_json(
    url: str,
    payload: dict[str, Any],
    headers: dict[str, str] | None = None,
    timeout: float = 3.5,
) -> tuple[bool, str]:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req_headers = {"Content-Type": "application/json; charset=utf-8"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, data=body, headers=req_headers, method="POST")
    opener = urllib.request.build_opener(_NoRedirectHandler)
    try:
        with opener.open(req, timeout=timeout) as resp:
            code = getattr(resp, "status", 200)
            return (200 <= code < 300, f"HTTP {code}")
    except urllib.error.HTTPError as exc:
        return (False, f"HTTP {exc.code}")
    except (urllib.error.URLError, OSError, TimeoutError) as exc:
        return (False, str(exc)[:180] or "Bağlantı hatası")


async def _dispatch_notification(
    settings: Settings,
    *,
    title: str,
    message: str,
    webhook_payload: dict[str, Any],
) -> dict[str, Any]:
    channels: list[dict[str, Any]] = []

    webhook_url = (settings.order_webhook_url or "").strip()
    if webhook_url:
        if is_valid_webhook_url(webhook_url):
            ok, detail = await asyncio.to_thread(_post_json, webhook_url, webhook_payload)
            channels.append({"channel": "webhook", "ok": ok, "detail": detail})
        else:
            channels.append({"channel": "webhook", "ok": False, "detail": "Geçersiz webhook URL"})

    raw_service = (settings.order_notify_service or "").strip()
    if raw_service:
        parsed_service = normalize_notify_service(raw_service)
        if not parsed_service:
            channels.append({"channel": "ha_notify", "ok": False, "detail": "Geçersiz notify servis adı"})
        elif not settings.supervisor_token:
            channels.append({"channel": "ha_notify", "ok": False, "detail": "SUPERVISOR_TOKEN mevcut değil"})
        else:
            domain, service = parsed_service
            base = (settings.supervisor_api_url or "http://supervisor/core/api").rstrip("/")
            url = f"{base}/services/{domain}/{service}"
            ha_payload = {"title": title, "message": message}
            if domain == "notify":
                ha_payload["data"] = {
                    "tag": webhook_payload.get("order_id") or "baros-order",
                }
            headers = {"Authorization": f"Bearer {settings.supervisor_token}"}
            ok, detail = await asyncio.to_thread(_post_json, url, ha_payload, headers)
            channels.append({"channel": "ha_notify", "ok": ok, "detail": detail})

    return {
        "ok": bool(channels) and all(bool(c["ok"]) for c in channels),
        "channels": channels,
    }


async def notify_new_order(
    settings: Settings,
    order: GuestOrder,
    active_orders: int,
) -> dict[str, Any]:
    title = f"BarOS · Yeni Sipariş: {order.recipe_name}"
    parts = [f"{order.guest_name}: 1× {order.recipe_name}"]
    if order.note:
        parts.append(f"Not: {order.note}")
    parts.append(f"Aktif kuyruk: {active_orders}")
    message = " · ".join(parts)

    webhook_payload = {
        "event": "new_order",
        "order_id": order.id,
        "recipe_id": order.recipe_id,
        "recipe_name": order.recipe_name,
        "guest_name": order.guest_name,
        "note": order.note,
        "status": order.status,
        "created_at": order.created_at,
        "active_orders": active_orders,
        "title": title,
        "message": message,
    }
    try:
        return await _dispatch_notification(
            settings,
            title=title,
            message=message,
            webhook_payload=webhook_payload,
        )
    except Exception as exc:  # pragma: no cover - defensive guard for background task
        return {"ok": False, "channels": [{"channel": "internal", "ok": False, "detail": str(exc)[:120]}]}


async def send_test_notification(settings: Settings) -> dict[str, Any]:
    title = "BarOS · Test Bildirimi"
    message = "Home Assistant bildirim bağlantısı çalışıyor!"
    payload = {
        "event": "test",
        "order_id": "baros-test",
        "title": title,
        "message": message,
    }
    return await _dispatch_notification(
        settings,
        title=title,
        message=message,
        webhook_payload=payload,
    )
