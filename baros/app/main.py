from __future__ import annotations

import asyncio
import io
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import BackgroundTasks, Depends, FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError

from .ai_bartender import chat_with_bartender, list_models
from .backup import (
    MAX_IMPORT_BODY_BYTES,
    BackupValidationError,
    apply_profile_import,
    build_backup_zip_bytes,
    build_export_bundle,
    clear_quarantine_files,
    delete_safety_backup,
    list_quarantine_files,
    list_safety_backups,
    parse_import_json,
    parse_import_zip,
    resolve_safety_backup_path,
)
from .config import MAX_IMAGE_PIXELS, Settings, load_settings
from .engine import analyze_one_missing, evaluate_all_recipes, is_item_available
from .models import (
    BartenderChatRequest,
    GuestOrder,
    ImportMode,
    InventoryCreate,
    InventoryItem,
    InventoryUpdate,
    MenuConfig,
    MenuPreset,
    MenuPresetCreate,
    OrderCreateRequest,
    OrderStatusUpdate,
    ProfileSettings,
    QuickStockRequest,
    Recipe,
    RecipeCreate,
    RecipeNoteUpdate,
    RecipeUpdate,
    ShoppingCreate,
    ShoppingItem,
    ShoppingUpdate,
)
from .notifications import is_valid_webhook_url, notify_new_order, send_test_notification
from .qr_svg import generate_qr_svg
from .security import SlidingWindowRateLimiter, is_admin_allowed, is_safe_upload_filename, require_admin
from .storage import KEY_TO_CATEGORY, DataStore

APP_VERSION = "1.12.0"
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_IMAGE_DIM = 960
MAX_CUSTOM_PRESETS = 30
ACTIVE_ORDER_STATUSES = ("pending", "preparing")
_IMAGE_UPLOAD_PATH_RE = re.compile(r"/api/recipes/[^/]+/image$")

Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS


class MaxBodySizeMiddleware:
    """Pure ASGI middleware enforcing per-path request body size limits."""

    def __init__(self, app: Any) -> None:
        self.app = app

    @staticmethod
    def _limit_for_path(path: str) -> int:
        if path.endswith("/api/ai/chat"):
            return 12 * 1024 * 1024
        if _IMAGE_UPLOAD_PATH_RE.search(path):
            return 9 * 1024 * 1024
        if path.endswith("/api/profile/import"):
            return MAX_IMPORT_BODY_BYTES
        if path.endswith("/api/orders"):
            return 16 * 1024
        return 2 * 1024 * 1024

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope.get("type") != "http" or scope.get("method") not in ("POST", "PUT", "PATCH"):
            await self.app(scope, receive, send)
            return

        limit = self._limit_for_path(scope.get("path") or "")
        headers = {k.lower(): v for k, v in (scope.get("headers") or [])}
        cl_raw = headers.get(b"content-length")
        if cl_raw is not None:
            try:
                content_length = int(cl_raw.decode("ascii").strip())
                if content_length < 0:
                    raise ValueError("negative")
            except (UnicodeDecodeError, ValueError):
                resp = JSONResponse({"detail": "Geçersiz Content-Length başlığı."}, status_code=400)
                await resp(scope, receive, send)
                return
            if content_length > limit:
                resp = JSONResponse({"detail": "İstek gövdesi izin verilen sınırı aşıyor."}, status_code=413)
                await resp(scope, receive, send)
                return

        chunks: list[bytes] = []
        total = 0
        more_body = True
        while more_body:
            message = await receive()
            if message.get("type") != "http.request":
                # Disconnect or unexpected event
                await self.app(scope, receive, send)
                return
            body = message.get("body") or b""
            total += len(body)
            if total > limit:
                resp = JSONResponse({"detail": "İstek gövdesi izin verilen sınırı aşıyor."}, status_code=413)
                await resp(scope, receive, send)
                return
            chunks.append(body)
            more_body = bool(message.get("more_body", False))

        full_body = b"".join(chunks)
        sent = False

        async def _replay_receive() -> dict[str, Any]:
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": full_body, "more_body": False}
            return await receive()

        await self.app(scope, _replay_receive, send)

BUILT_IN_MENU_PRESETS: tuple[MenuPreset, ...] = (
    MenuPreset(
        id="preset-yaz-balkonu",
        name="Yaz Balkonu",
        title="Yaz Balkonu Seçkisi",
        subtitle="Ferah, narenciyeli ve hafif yaz akşamı kokteylleri",
        title_en="Summer Terrace Selection",
        subtitle_en="Crisp, citrus-forward & light summer evening cocktails",
        theme_style="summer",
        recipe_ids=[
            "aperol-spritz",
            "limoncello-spritz",
            "bodrum-satsuma",
            "paloma",
            "cucumber-collins",
            "reyhan-limon-spritz",
        ],
        built_in=True,
    ),
    MenuPreset(
        id="preset-raki-anadolu",
        name="Rakı & Anadolu Sofrası",
        title="Anadolu & Ege Seçkisi",
        subtitle="Rakı, mastika, satsuma ve Ege dokunuşlu imza kokteyller",
        title_en="Anatolian & Aegean Selection",
        subtitle_en="Signature cocktails with rakı, mastiha, satsuma & Aegean botanicals",
        theme_style="coastal",
        recipe_ids=[
            "aslan-bahcesi",
            "yesil-erik-raki-sour",
            "kavun-feslegen-raki-spritz",
            "ege-esintisi",
            "adana-mary",
            "anadolu-salgam-mule",
        ],
        built_in=True,
    ),
    MenuPreset(
        id="preset-speakeasy-klasik",
        name="Klasikler",
        title="Klasikler",
        subtitle="Zamansız klasikler ve dengeli akşam kokteylleri",
        title_en="Classics",
        subtitle_en="Timeless classics and spirit-forward evening cocktails",
        theme_style="speakeasy",
        recipe_ids=[
            "cosmopolitan",
            "margarita",
            "gold-rush",
            "bees-knees",
            "irish-whiskey-sour",
            "amaretto-sour",
        ],
        built_in=True,
    ),
    MenuPreset(
        id="preset-kis-somine",
        name="Kış & Şömine",
        title="Kış Akşamı Menüsü",
        subtitle="Baharatlı, kahveli ve sıcak karakterli seçki",
        title_en="Winter Evening Menu",
        subtitle_en="Spiced, coffee-forward & warming cocktail selection",
        theme_style="winter",
        recipe_ids=[
            "paradise-hell",
            "turk-kahveli-martini",
            "rakipresso",
            "gold-rush",
            "paper-plane",
            "hibiskus-karanfil-cooler",
        ],
        built_in=True,
    ),
    MenuPreset(
        id="preset-alkolsuz-secki",
        name="Alkolsüz Seçki",
        title="Alkolsüz Kokteyl Menüsü",
        subtitle="%0 ABV · Doğal narenciye, taze otlar ve botanik dokunuşlar",
        title_en="Zero-Proof Cocktail Menu",
        subtitle_en="0% ABV · Fresh citrus, garden herbs & botanical notes",
        theme_style="paper",
        recipe_ids=[
            "reyhan-limon-spritz",
            "salatalik-dereotu-nojito",
            "hibiskus-karanfil-cooler",
            "virgin-paloma",
            "virgin-mojito",
            "espresso-tonic-zero",
        ],
        built_in=True,
    ),
)
BUILT_IN_PRESET_IDS = frozenset(p.id for p in BUILT_IN_MENU_PRESETS)


def _dedup_valid_recipe_ids(recipe_ids: list[str], valid_ids: set[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for rid in recipe_ids:
        if rid in valid_ids and rid not in seen:
            seen.add(rid)
            out.append(rid)
    return out


def _all_menu_presets(store: DataStore, valid_ids: set[str]) -> list[MenuPreset]:
    presets: list[MenuPreset] = []
    for bp in BUILT_IN_MENU_PRESETS:
        presets.append(bp.model_copy(update={"recipe_ids": _dedup_valid_recipe_ids(bp.recipe_ids, valid_ids)}))
    for cp in store.get_menu_presets():
        if cp.id in BUILT_IN_PRESET_IDS:
            continue
        presets.append(
            cp.model_copy(
                update={
                    "built_in": False,
                    "recipe_ids": _dedup_valid_recipe_ids(cp.recipe_ids, valid_ids),
                }
            )
        )
    return presets


def _encode_image_to_webp(data: bytes) -> bytes:
    with Image.open(io.BytesIO(data)) as img:
        if img.size[0] * img.size[1] > MAX_IMAGE_PIXELS:
            raise Image.DecompressionBombError("Görsel piksel sınırı aşıldı")
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
        img.thumbnail((MAX_IMAGE_DIM, MAX_IMAGE_DIM), Image.Resampling.LANCZOS)
        out_buf = io.BytesIO()
        img.save(out_buf, format="WEBP", quality=82, method=4)
        return out_buf.getvalue()


def _slugify(text: str) -> str:
    tr_map = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")
    cleaned = text.translate(tr_map).lower()
    cleaned = re.sub(r"[^a-z0-9]+", "-", cleaned).strip("-")
    return cleaned[:50] or "item"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _resolve_guest_url(request: Request, settings: Settings, menu: MenuConfig) -> str:
    custom = (menu.custom_guest_url or "").strip()
    if custom and is_valid_webhook_url(custom):
        return custom
    base_cfg = (settings.guest_menu_base_url or "").strip()
    if base_cfg and is_valid_webhook_url(base_cfg):
        base = base_cfg.rstrip("/")
        return base if base.endswith("/menu") else f"{base}/menu"
    if settings.is_ha_mode or request.headers.get("x-ingress-path"):
        return "http://homeassistant.local:8080/menu"
    host = request.headers.get("host") or "localhost:8080"
    scheme = request.url.scheme or "http"
    return f"{scheme}://{host}/menu"


def _active_order_count(orders: list[GuestOrder]) -> int:
    return sum(1 for o in orders if o.status in ACTIVE_ORDER_STATUSES)


async def _get_fresh_orders(store: DataStore) -> list[GuestOrder]:
    if store.has_expired_orders():
        async with store.lock:
            store.prune_expired_orders()
    return store.get_orders()


def _attach_order_counts(
    evaluated_recipes: list[dict[str, Any]],
    orders: list[GuestOrder],
) -> None:
    counts: dict[str, int] = {}
    for o in orders:
        if o.status != "cancelled":
            counts[o.recipe_id] = counts.get(o.recipe_id, 0) + 1
    for rec in evaluated_recipes:
        rec["order_count"] = counts.get(rec["id"], 0)


def _clean_text(text: str, max_len: int) -> str:
    # Strip control characters and collapse excessive whitespace
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    return " ".join(cleaned.split())[:max_len]


def _safe_qr_svg(url: str) -> str:
    try:
        return generate_qr_svg(url, margin=4, size_px=200)
    except ValueError:
        return generate_qr_svg("http://homeassistant.local:8080/menu", margin=4, size_px=200)


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    settings = custom_settings or load_settings()
    store = DataStore(settings.data_dir, settings.seed_dir)
    store.ensure_initialized()

    app = FastAPI(title="BarOS", version=APP_VERSION, docs_url=None, redoc_url=None)
    app.state.settings = settings
    app.state.store = store
    app.state.order_limiter = SlidingWindowRateLimiter(max_requests=10, window_seconds=60)
    app.state.order_status_limiter = SlidingWindowRateLimiter(max_requests=60, window_seconds=60)
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.add_middleware(MaxBodySizeMiddleware)

    @app.middleware("http")
    async def security_headers_middleware(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        if response.status_code == 200 and "cache-control" not in response.headers:
            path = request.url.path
            if "/api/uploads/" in path:
                response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            elif "/static/" in path:
                response.headers["Cache-Control"] = "public, max-age=86400"
        # Intentionally omit X-Frame-Options so Home Assistant Ingress iframe works.
        return response

    app.mount(
        "/static",
        StaticFiles(directory=str(settings.static_dir)),
        name="static",
    )

    @app.get("/api/health")
    async def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "mode": "ha" if settings.is_ha_mode else "local",
            "version": APP_VERSION,
        }

    @app.get("/")
    async def admin_index(request: Request) -> Response:
        if not is_admin_allowed(request, settings):
            html = (
                "<!doctype html><html lang='tr'><head><meta charset='utf-8'>"
                "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                "<title>BarOS</title>"
                "<style>body{font-family:system-ui,sans-serif;background:#0F1115;color:#F2EFE9;"
                "display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px;}"
                ".box{max-width:420px;border:1px solid #2B313E;border-radius:16px;padding:28px;text-align:center;background:#171A21;}"
                "a{display:inline-block;margin-top:16px;padding:10px 18px;border-radius:10px;background:#D99B26;color:#0F1115;text-decoration:none;font-weight:600;}</style>"
                "</head><body><div class='box'><h1>BarOS</h1>"
                "<p>Yönetim paneli yalnızca Home Assistant Ingress üzerinden erişilebilir.</p>"
                "<a href='./menu'>Misafir Menüsünü Aç</a></div></body></html>"
            )
            return HTMLResponse(content=html, status_code=403)
        return FileResponse(settings.static_dir / "index.html")

    @app.get("/menu")
    async def guest_menu_page() -> FileResponse:
        return FileResponse(settings.static_dir / "menu.html")

    @app.get("/menu/")
    async def guest_menu_slash() -> RedirectResponse:
        return RedirectResponse(url="../menu", status_code=307)

    @app.get("/api/uploads/{filename}")
    async def get_upload(filename: str) -> FileResponse:
        if not is_safe_upload_filename(filename):
            raise HTTPException(status_code=400, detail="Geçersiz dosya adı.")
        target = (store.uploads_dir / filename).resolve()
        if target.parent != store.uploads_dir.resolve() or not target.is_file():
            raise HTTPException(status_code=404, detail="Görsel bulunamadı.")
        return FileResponse(target, media_type="image/webp")

    # ------------------------------------------------------------------
    # Guest-accessible Menu & Order API
    # ------------------------------------------------------------------
    @app.get("/api/menu")
    async def get_guest_menu(
        lang: Literal["tr", "en"] = Query(default="tr"),
    ) -> dict[str, Any]:
        menu = store.get_menu()
        inventory = store.get_inventory()
        profile = store.get_profile()
        recipes = store.get_recipes()
        orders = await _get_fresh_orders(store)
        menu_id_set = set(menu.recipe_ids)
        menu_recipes = [r for r in recipes if r.id in menu_id_set]
        evaluated = evaluate_all_recipes(menu_recipes, inventory, profile)
        by_id = {r["id"]: r for r in evaluated}
        en_content = store.get_en_content() if lang == "en" else None
        en_recipes = en_content.get("recipes", {}) if en_content else {}
        en_ings = en_content.get("ingredients", {}) if en_content else {}

        curated_items: list[dict[str, Any]] = []
        for rid in menu.recipe_ids:
            rec = by_id.get(rid)
            if not rec:
                continue
            r_en = en_recipes.get(rid) if (lang == "en" and rec.get("source") == "seed") else None
            brand_summary = rec["brand_summary"]
            if lang == "en" and brand_summary:
                brand_summary = [en_ings.get(b, b) for b in brand_summary]
            curated_items.append(
                {
                    "id": rec["id"],
                    "name": (r_en.get("name") if r_en else None) or rec["name"],
                    "category": rec["category"],
                    "style": rec["style"],
                    "method": rec["method"],
                    "glass": rec["glass"],
                    "description": (r_en.get("description") if r_en else None) or rec["description"],
                    "ice_note": (r_en.get("ice_note") if r_en else None) or rec.get("ice_note", ""),
                    "garnish": (r_en.get("garnish") if r_en else None) or rec.get("garnish", ""),
                    "story": (r_en.get("story") if r_en else None) or rec.get("story", ""),
                    "pairing": (r_en.get("pairing") if r_en else None) or rec.get("pairing", ""),
                    "tags": rec["tags"],
                    "taste": rec["taste"],
                    "estimated_abv": rec["estimated_abv"],
                    "brand_summary": brand_summary,
                    "visual": rec["visual"],
                    "image_url": rec["image_url"],
                    "avoid_warnings": rec["avoid_warnings"],
                }
            )

        active_count = _active_order_count(orders)
        return {
            "title": menu.title,
            "subtitle": menu.subtitle,
            "title_en": menu.title_en,
            "subtitle_en": menu.subtitle_en,
            "theme_style": menu.theme_style,
            "ordering_enabled": menu.ordering_enabled,
            "active_order_count": active_count,
            "max_active_orders": settings.max_active_orders,
            "orders_full": active_count >= settings.max_active_orders,
            "items": curated_items,
        }

    @app.post("/api/orders", status_code=201)
    async def create_guest_order(
        payload: OrderCreateRequest,
        request: Request,
        background_tasks: BackgroundTasks,
    ) -> dict[str, Any]:
        client_host = request.client.host if request.client else "unknown"
        if not app.state.order_limiter.allow(client_host):
            raise HTTPException(
                status_code=429,
                detail="Çok hızlı sipariş gönderdiniz. Lütfen bir dakika sonra tekrar deneyin.",
            )

        guest_name = _clean_text(payload.guest_name, 40)
        note = _clean_text(payload.note, 120)
        if not guest_name:
            raise HTTPException(status_code=400, detail="Lütfen adınızı girin.")

        async with store.lock:
            menu = store.get_menu()
            if not menu.ordering_enabled:
                raise HTTPException(
                    status_code=403,
                    detail="Sipariş alımı şu anda kapalı.",
                )
            if payload.recipe_id not in menu.recipe_ids:
                raise HTTPException(
                    status_code=400,
                    detail="Seçilen kokteyl bu akşamın menüsünde yer almıyor.",
                )
            recipes = store.get_recipes()
            recipe = next((r for r in recipes if r.id == payload.recipe_id), None)
            if not recipe:
                raise HTTPException(status_code=404, detail="Tarif bulunamadı.")

            store.prune_expired_orders()
            orders = store.get_orders()
            if _active_order_count(orders) >= settings.max_active_orders:
                raise HTTPException(
                    status_code=429,
                    detail=(
                        f"Barmen şu an biraz yoğun ({settings.max_active_orders} aktif sipariş). "
                        "Biraz sonra tekrar deneyin."
                    ),
                )

            order = GuestOrder(
                id=f"ord-{uuid.uuid4().hex[:16]}",
                recipe_id=recipe.id,
                recipe_name=recipe.name,
                guest_name=guest_name,
                note=note,
                status="pending",
                created_at=_utc_now_iso(),
            )
            orders.insert(0, order)
            # Keep at most 100 historical records
            store.save_orders(orders[:100])
            active_count = _active_order_count(orders[:100])

        if settings.order_webhook_url or (settings.order_notify_service and settings.supervisor_token):
            background_tasks.add_task(notify_new_order, settings, order, active_count)

        return order.model_dump()

    @app.get("/api/orders/status")
    async def get_guest_order_statuses(
        request: Request,
        ids: str = Query(default="", max_length=400),
    ) -> dict[str, Any]:
        client_host = request.client.host if request.client else "unknown"
        if not app.state.order_status_limiter.allow(client_host):
            raise HTTPException(
                status_code=429,
                detail="Çok fazla sipariş durumu sorgusu gönderdiniz. Lütfen biraz sonra tekrar deneyin.",
            )
        raw_ids = [part.strip() for part in ids.split(",") if part.strip()]
        seen: set[str] = set()
        valid_ids: list[str] = []
        for raw_id in raw_ids:
            if not re.fullmatch(r"ord-[a-zA-Z0-9_-]{1,32}", raw_id):
                continue
            if raw_id in seen:
                continue
            seen.add(raw_id)
            valid_ids.append(raw_id)
            if len(valid_ids) >= 10:
                break
        if not valid_ids:
            return {"orders": []}
        orders_by_id = {o.id: o for o in await _get_fresh_orders(store)}
        matched = [orders_by_id[oid] for oid in valid_ids if oid in orders_by_id]
        return {
            "orders": [
                {
                    "id": o.id,
                    "recipe_name": o.recipe_name,
                    "status": o.status,
                    "created_at": o.created_at,
                }
                for o in matched
            ]
        }

    # ------------------------------------------------------------------
    # Admin-only Endpoints (Ingress-protected in HA mode)
    # ------------------------------------------------------------------
    eval_cache: dict[str, Any] = {"sig": None, "evaluated": None, "one_missing": None}

    def _get_evaluated_recipes() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        sig = (
            store.get_file_signature("inventory.json"),
            store.get_file_signature("recipes.json"),
            store.get_file_signature("profile.json"),
        )
        if eval_cache["sig"] != sig or eval_cache["evaluated"] is None:
            inventory = store.get_inventory()
            recipes = store.get_recipes()
            profile = store.get_profile()
            evaluated = evaluate_all_recipes(recipes, inventory, profile)
            one_missing = analyze_one_missing(evaluated)
            eval_cache["sig"] = sig
            eval_cache["evaluated"] = evaluated
            eval_cache["one_missing"] = one_missing
        # Shallow-copy each recipe dict so per-request _attach_order_counts never mutates cached dicts.
        return ([dict(r) for r in eval_cache["evaluated"]], eval_cache["one_missing"])

    @app.get("/api/knowledge", dependencies=[Depends(require_admin)])
    async def get_knowledge(
        request: Request,
        lang: Literal["tr", "en"] = Query(default="tr"),
    ) -> Response:
        etag = store.get_knowledge_etag(lang)
        headers = {
            "ETag": etag,
            "Cache-Control": "private, max-age=3600",
        }
        inm = request.headers.get("if-none-match")
        if inm and inm.strip() == etag:
            return Response(status_code=304, headers=headers)
        payload = store.get_en_knowledge() if lang == "en" else store.get_knowledge()
        return JSONResponse(content=payload, headers=headers)

    @app.get("/api/i18n/en-content", dependencies=[Depends(require_admin)])
    async def get_en_content(request: Request) -> Response:
        etag = store.get_en_content_etag()
        headers = {
            "ETag": etag,
            "Cache-Control": "private, max-age=3600",
        }
        inm = request.headers.get("if-none-match")
        if inm and inm.strip() == etag:
            return Response(status_code=304, headers=headers)
        return JSONResponse(content=store.get_en_content(), headers=headers)

    @app.get("/api/bootstrap", dependencies=[Depends(require_admin)])
    async def bootstrap(
        request: Request,
        include_knowledge: bool = Query(default=True),
    ) -> dict[str, Any]:
        inventory = store.get_inventory()
        profile = store.get_profile()
        menu = store.get_menu()
        orders = await _get_fresh_orders(store)
        shopping = store.get_shopping()
        evaluated, one_missing = _get_evaluated_recipes()
        _attach_order_counts(evaluated, orders)
        guest_url = _resolve_guest_url(request, settings, menu)

        resp: dict[str, Any] = {
            "is_ha_mode": settings.is_ha_mode,
            "has_api_key": bool(settings.gemini_api_key),
            "default_model": settings.gemini_model,
            "max_active_orders": settings.max_active_orders,
            "active_order_count": _active_order_count(orders),
            "shopping": [s.model_dump() for s in shopping],
            "shopping_pending_count": sum(1 for s in shopping if not s.checked),
            "inventory": [i.model_dump() for i in inventory],
            "recipes": evaluated,
            "one_missing": one_missing,
            "profile": profile.model_dump(),
            "menu": menu.model_dump(),
            "menu_presets": [p.model_dump() for p in _all_menu_presets(store, {r["id"] for r in evaluated})],
            "guest_menu_url": guest_url,
            "qr_svg": _safe_qr_svg(guest_url),
            "notifications": {
                "webhook_configured": bool(settings.order_webhook_url),
                "notify_service_configured": bool(settings.order_notify_service),
                "supervisor_api_ready": bool(settings.supervisor_token),
            },
            "quarantine_count": len(list_quarantine_files(store)),
        }
        if include_knowledge:
            resp["knowledge"] = store.get_knowledge()
        return resp

    # --- Inventory CRUD ---
    @app.get("/api/inventory", dependencies=[Depends(require_admin)])
    async def get_inventory() -> list[dict[str, Any]]:
        return [i.model_dump() for i in store.get_inventory()]

    @app.post("/api/inventory", status_code=201, dependencies=[Depends(require_admin)])
    async def create_inventory_item(payload: InventoryCreate) -> dict[str, Any]:
        async with store.lock:
            items = store.get_inventory()
            new_id = f"inv-{_slugify(payload.ingredient_key)}-{uuid.uuid4().hex[:5]}"
            qty = payload.quantity
            if payload.track_mode == "count" and qty is None:
                qty = 1
            item = InventoryItem(
                id=new_id,
                ingredient_key=payload.ingredient_key,
                name=payload.name.strip(),
                brand=payload.brand.strip(),
                category=payload.category.strip() or "Diğer",
                track_mode=payload.track_mode,
                status=payload.status,
                quantity=qty if payload.track_mode == "count" else None,
                unit=payload.unit.strip() or ("adet" if payload.track_mode == "count" else "şişe"),
                low_threshold=payload.low_threshold,
                abv=0.0 if payload.track_mode == "count" else payload.abv,
                notes=payload.notes.strip(),
                personal_note=payload.personal_note.strip(),
                rebuy_flag=payload.rebuy_flag,
            )
            items.append(item)
            store.save_inventory(items)
        return item.model_dump()

    @app.patch("/api/inventory/{item_id}", dependencies=[Depends(require_admin)])
    async def update_inventory_item(item_id: str, payload: InventoryUpdate) -> dict[str, Any]:
        async with store.lock:
            items = store.get_inventory()
            idx = next((i for i, it in enumerate(items) if it.id == item_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Envanter öğesi bulunamadı.")
            current = items[idx].model_dump()
            updates = payload.model_dump(exclude_unset=True)
            current.update(updates)
            updated = InventoryItem.model_validate(current)
            if updated.track_mode == "count":
                if updated.quantity is None:
                    updated.quantity = 0
                updated.status = (
                    "Bitti"
                    if updated.quantity == 0
                    else ("Dipte" if updated.quantity <= updated.low_threshold else "Dolu")
                )
            items[idx] = updated
            store.save_inventory(items)
        return updated.model_dump()

    @app.delete("/api/inventory/{item_id}", dependencies=[Depends(require_admin)])
    async def delete_inventory_item(item_id: str) -> dict[str, bool]:
        async with store.lock:
            items = store.get_inventory()
            new_items = [i for i in items if i.id != item_id]
            if len(new_items) == len(items):
                raise HTTPException(status_code=404, detail="Envanter öğesi bulunamadı.")
            store.save_inventory(new_items)
            if item_id in store.get_seed_inventory_ids():
                profile = store.get_profile()
                if item_id not in profile.deleted_seed_inventory_ids:
                    profile.deleted_seed_inventory_ids.append(item_id)
                profile.hidden_inventory_ids = [
                    hid for hid in profile.hidden_inventory_ids if hid != item_id
                ]
                store.save_profile(profile)
        return {"deleted": True}

    @app.post("/api/inventory/quick-stock", dependencies=[Depends(require_admin)])
    async def quick_stock_inventory(payload: QuickStockRequest) -> dict[str, Any]:
        req_keys = {k.strip().lower() for k in payload.ingredient_keys if k.strip()}
        if not req_keys:
            return {"updated_count": 0, "updated_ids": []}
        updated_ids: list[str] = []
        async with store.lock:
            items = store.get_inventory()
            for key in sorted(req_keys):
                matches = [it for it in items if it.ingredient_key.lower() == key]
                if not matches or any(is_item_available(it) for it in matches):
                    continue
                target = matches[0]
                if target.track_mode == "count":
                    target.quantity = max(target.quantity or 0, 3)
                    target.status = "Dolu"
                else:
                    target.status = "Dolu"
                updated_ids.append(target.id)
            if updated_ids:
                store.save_inventory(items)
        return {"updated_count": len(updated_ids), "updated_ids": updated_ids}

    # --- Recipes CRUD & Notes & Photo Upload ---
    @app.get("/api/recipes", dependencies=[Depends(require_admin)])
    async def get_recipes() -> dict[str, Any]:
        orders = await _get_fresh_orders(store)
        evaluated, one_missing = _get_evaluated_recipes()
        _attach_order_counts(evaluated, orders)
        return {
            "recipes": evaluated,
            "one_missing": one_missing,
        }

    @app.post("/api/recipes", status_code=201, dependencies=[Depends(require_admin)])
    async def create_recipe(payload: RecipeCreate) -> dict[str, Any]:
        async with store.lock:
            recipes = store.get_recipes()
            base_id = _slugify(payload.name)
            existing = {r.id for r in recipes}
            new_id = base_id if base_id not in existing else f"{base_id}-{uuid.uuid4().hex[:4]}"
            recipe = Recipe(
                id=new_id,
                name=payload.name.strip(),
                category=payload.category.strip() or "Özel",
                style=payload.style,
                method=payload.method.strip() or "Shake",
                glass=payload.glass.strip() or "Rocks",
                description=payload.description.strip(),
                instructions=payload.instructions.strip(),
                adaptation_note=payload.adaptation_note.strip(),
                ice_note=payload.ice_note.strip(),
                garnish=payload.garnish.strip(),
                story=payload.story.strip(),
                pairing=payload.pairing.strip(),
                tags=payload.tags[:6],
                techniques=payload.techniques[:4],
                taste=payload.taste,
                ingredients=payload.ingredients,
                visual=payload.visual,
                source=payload.source,
            )
            recipes.insert(0, recipe)
            store.save_recipes(recipes)
            inventory = store.get_inventory()
            profile = store.get_profile()
        return evaluate_all_recipes([recipe], inventory, profile)[0]

    @app.put("/api/recipes/{recipe_id}", dependencies=[Depends(require_admin)])
    async def update_recipe(recipe_id: str, payload: RecipeUpdate) -> dict[str, Any]:
        async with store.lock:
            recipes = store.get_recipes()
            idx = next((i for i, r in enumerate(recipes) if r.id == recipe_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Tarif bulunamadı.")
            existing = recipes[idx]
            new_source = "edited" if existing.source == "seed" else existing.source
            updated = Recipe(
                id=existing.id,
                name=payload.name.strip(),
                category=payload.category.strip() or "Özel",
                style=payload.style,
                method=payload.method.strip() or "Shake",
                glass=payload.glass.strip() or "Rocks",
                description=payload.description.strip(),
                instructions=payload.instructions.strip(),
                adaptation_note=payload.adaptation_note.strip(),
                ice_note=payload.ice_note.strip(),
                garnish=payload.garnish.strip(),
                story=payload.story.strip(),
                pairing=payload.pairing.strip(),
                tags=payload.tags[:6],
                techniques=payload.techniques[:4],
                taste=payload.taste,
                ingredients=payload.ingredients,
                visual=payload.visual,
                rating=existing.rating,
                tasting_note=existing.tasting_note,
                image_url=existing.image_url,
                source=new_source,
                made_count=existing.made_count,
            )
            recipes[idx] = updated
            store.save_recipes(recipes)
            inventory = store.get_inventory()
            profile = store.get_profile()
        return evaluate_all_recipes([updated], inventory, profile)[0]

    @app.post("/api/recipes/{recipe_id}/reset", dependencies=[Depends(require_admin)])
    async def reset_seed_recipe(recipe_id: str) -> dict[str, Any]:
        seed_rec = store.get_seed_recipe(recipe_id)
        if seed_rec is None:
            raise HTTPException(status_code=404, detail="Bu tarif için orijinal temel sürüm bulunamadı.")
        async with store.lock:
            recipes = store.get_recipes()
            idx = next((i for i, r in enumerate(recipes) if r.id == recipe_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Tarif bulunamadı.")
            existing = recipes[idx]
            restored = seed_rec.model_copy(
                update={
                    "rating": existing.rating,
                    "tasting_note": existing.tasting_note,
                    "made_count": existing.made_count,
                    "image_url": existing.image_url,
                    "source": "seed",
                }
            )
            recipes[idx] = restored
            store.save_recipes(recipes)
            inventory = store.get_inventory()
            profile = store.get_profile()
        return evaluate_all_recipes([restored], inventory, profile)[0]

    @app.post("/api/recipes/{recipe_id}/made", dependencies=[Depends(require_admin)])
    async def mark_recipe_made(recipe_id: str) -> dict[str, Any]:
        async with store.lock:
            recipes = store.get_recipes()
            idx = next((i for i, r in enumerate(recipes) if r.id == recipe_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Tarif bulunamadı.")
            recipes[idx].made_count = (recipes[idx].made_count or 0) + 1
            store.save_recipes(recipes)
            updated = recipes[idx]
        return {
            "id": updated.id,
            "made_count": updated.made_count,
        }

    @app.patch("/api/recipes/{recipe_id}/notes", dependencies=[Depends(require_admin)])
    async def update_recipe_notes(recipe_id: str, payload: RecipeNoteUpdate) -> dict[str, Any]:
        async with store.lock:
            recipes = store.get_recipes()
            idx = next((i for i, r in enumerate(recipes) if r.id == recipe_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Tarif bulunamadı.")
            recipes[idx].rating = payload.rating
            recipes[idx].tasting_note = payload.tasting_note.strip()
            store.save_recipes(recipes)
            updated = recipes[idx]
        return {
            "id": updated.id,
            "rating": updated.rating,
            "tasting_note": updated.tasting_note,
        }

    @app.delete("/api/recipes/{recipe_id}", dependencies=[Depends(require_admin)])
    async def delete_recipe(recipe_id: str) -> dict[str, bool]:
        async with store.lock:
            recipes = store.get_recipes()
            target = next((r for r in recipes if r.id == recipe_id), None)
            if not target:
                raise HTTPException(status_code=404, detail="Tarif bulunamadı.")
            new_recipes = [r for r in recipes if r.id != recipe_id]
            store.save_recipes(new_recipes)
            menu = store.get_menu()
            if recipe_id in menu.recipe_ids:
                menu.recipe_ids = [rid for rid in menu.recipe_ids if rid != recipe_id]
                store.save_menu(menu)
            if target.image_url:
                fname = target.image_url.rsplit("/", 1)[-1]
                if is_safe_upload_filename(fname):
                    p = store.uploads_dir / fname
                    if p.is_file():
                        p.unlink(missing_ok=True)
            if recipe_id in store.get_seed_recipe_ids():
                profile = store.get_profile()
                if recipe_id not in profile.deleted_seed_recipe_ids:
                    profile.deleted_seed_recipe_ids.append(recipe_id)
                profile.hidden_recipe_ids = [
                    hid for hid in profile.hidden_recipe_ids if hid != recipe_id
                ]
                store.save_profile(profile)
        return {"deleted": True}

    @app.post("/api/recipes/{recipe_id}/image", dependencies=[Depends(require_admin)])
    async def upload_recipe_image(recipe_id: str, file: UploadFile = File(...)) -> dict[str, str]:
        data = await file.read(MAX_IMAGE_BYTES + 1)
        if len(data) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="Görsel en fazla 8 MB olabilir.")
        try:
            webp_bytes = await asyncio.to_thread(_encode_image_to_webp, data)
        except Image.DecompressionBombError as err:
            raise HTTPException(
                status_code=400,
                detail="Görsel çözünürlüğü çok yüksek (en fazla 25 MP).",
            ) from err
        except (UnidentifiedImageError, OSError) as err:
            raise HTTPException(status_code=400, detail="Geçersiz görsel dosyası.") from err

        filename = f"{_slugify(recipe_id)}-{uuid.uuid4().hex[:8]}.webp"
        relative_url = f"./api/uploads/{filename}"

        async with store.lock:
            recipes = store.get_recipes()
            idx = next((i for i, r in enumerate(recipes) if r.id == recipe_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Tarif bulunamadı.")
            store.uploads_dir.mkdir(parents=True, exist_ok=True)
            (store.uploads_dir / filename).write_bytes(webp_bytes)
            old_url = recipes[idx].image_url
            recipes[idx].image_url = relative_url
            store.save_recipes(recipes)
            if old_url:
                old_name = old_url.rsplit("/", 1)[-1]
                if is_safe_upload_filename(old_name) and old_name != filename:
                    (store.uploads_dir / old_name).unlink(missing_ok=True)

        return {"image_url": relative_url}

    @app.delete("/api/recipes/{recipe_id}/image", dependencies=[Depends(require_admin)])
    async def delete_recipe_image(recipe_id: str) -> dict[str, bool]:
        async with store.lock:
            recipes = store.get_recipes()
            idx = next((i for i, r in enumerate(recipes) if r.id == recipe_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Tarif bulunamadı.")
            old_url = recipes[idx].image_url
            recipes[idx].image_url = None
            store.save_recipes(recipes)
            if old_url:
                old_name = old_url.rsplit("/", 1)[-1]
                if is_safe_upload_filename(old_name):
                    (store.uploads_dir / old_name).unlink(missing_ok=True)
        return {"deleted": True}

    # --- Profile, Substitutions, Avoid Rules & JSON Import/Export ---
    @app.get("/api/profile", dependencies=[Depends(require_admin)])
    async def get_profile() -> dict[str, Any]:
        return store.get_profile().model_dump()

    @app.put("/api/profile", dependencies=[Depends(require_admin)])
    async def update_profile(payload: ProfileSettings) -> dict[str, Any]:
        async with store.lock:
            store.save_profile(payload)
            store.prune_expired_orders(payload.order_retention_days)
        return payload.model_dump()

    @app.get("/api/profile/export", dependencies=[Depends(require_admin)])
    async def export_profile(
        format: Literal["json", "zip"] = Query(default="json"),
    ) -> Response:
        exported_at = _utc_now_iso()
        async with store.lock:
            bundle = build_export_bundle(
                store,
                exported_at=exported_at,
                update_last_backup=True,
            )
            if format == "zip":
                zip_bytes = await asyncio.to_thread(build_backup_zip_bytes, store, bundle)
        if format == "zip":
            return Response(
                content=zip_bytes,
                media_type="application/zip",
                headers={
                    "Content-Disposition": 'attachment; filename="baros-backup.zip"',
                    "X-BarOS-Exported-At": exported_at,
                },
            )
        return JSONResponse(
            content=bundle.model_dump(),
            headers={
                "Content-Disposition": 'attachment; filename="baros-profile.json"',
                "X-BarOS-Exported-At": exported_at,
            },
        )

    @app.post("/api/notifications/test", dependencies=[Depends(require_admin)])
    async def test_notifications() -> dict[str, Any]:
        if not settings.order_webhook_url and not settings.order_notify_service:
            raise HTTPException(
                status_code=400,
                detail="Bildirim kanalı yapılandırılmadı. HA eklenti ayarlarından order_notify_service veya order_webhook_url girin.",
            )
        return await send_test_notification(settings)

    @app.post("/api/profile/import", dependencies=[Depends(require_admin)])
    async def import_profile(
        request: Request,
        mode: ImportMode = Query(default="merge"),
    ) -> dict[str, Any]:
        content_type = (request.headers.get("content-type") or "").lower()
        filename = ""
        if "multipart/form-data" in content_type:
            form = await request.form()
            upload = form.get("file")
            if upload is None or isinstance(upload, str) or not hasattr(upload, "read"):
                raise HTTPException(status_code=400, detail="Yedek dosyası (file) bulunamadı.")
            filename = str(getattr(upload, "filename", "") or "")
            try:
                raw_bytes = await upload.read(MAX_IMPORT_BODY_BYTES + 1)
            finally:
                if hasattr(upload, "close"):
                    await upload.close()
        else:
            raw_bytes = await request.body()

        if len(raw_bytes) > MAX_IMPORT_BODY_BYTES:
            raise HTTPException(status_code=413, detail="Yedek dosyası en fazla 50 MB olabilir.")

        is_zip = (
            raw_bytes[:4] == b"PK\x03\x04"
            or filename.lower().endswith(".zip")
            or ("multipart/form-data" not in content_type and "zip" in content_type)
        )
        zip_images: dict[str, bytes] | None = None
        try:
            if is_zip:
                bundle, zip_images = await asyncio.to_thread(parse_import_zip, raw_bytes)
            else:
                bundle = parse_import_json(raw_bytes)
        except BackupValidationError as err:
            raise HTTPException(status_code=err.status_code, detail=str(err)) from err

        async with store.lock:
            return apply_profile_import(
                store,
                bundle,
                mode=mode,
                built_in_preset_ids=BUILT_IN_PRESET_IDS,
                max_custom_presets=MAX_CUSTOM_PRESETS,
                zip_images=zip_images,
            )

    @app.get("/api/profile/backups", dependencies=[Depends(require_admin)])
    async def get_profile_backups() -> dict[str, Any]:
        quarantine = list_quarantine_files(store)
        return {
            "backups": list_safety_backups(store),
            "quarantine": quarantine,
            "quarantine_count": len(quarantine),
        }

    @app.get("/api/profile/backups/{filename}", dependencies=[Depends(require_admin)])
    async def download_profile_backup(filename: str) -> FileResponse:
        try:
            path = resolve_safety_backup_path(store, filename)
        except BackupValidationError as err:
            raise HTTPException(status_code=err.status_code, detail=str(err)) from err
        return FileResponse(path, media_type="application/zip", filename=path.name)

    @app.post("/api/profile/backups/{filename}/restore", dependencies=[Depends(require_admin)])
    async def restore_profile_backup(filename: str) -> dict[str, Any]:
        async with store.lock:
            try:
                path = resolve_safety_backup_path(store, filename)
                if path.stat().st_size > MAX_IMPORT_BODY_BYTES:
                    raise BackupValidationError("Yedek dosyası en fazla 50 MB olabilir.", 413)
                raw_bytes = path.read_bytes()
                bundle, zip_images = await asyncio.to_thread(parse_import_zip, raw_bytes)
            except BackupValidationError as err:
                raise HTTPException(status_code=err.status_code, detail=str(err)) from err
            except OSError as err:
                raise HTTPException(status_code=404, detail="Güvenlik yedeği okunamadı.") from err
            result = apply_profile_import(
                store,
                bundle,
                mode="replace",
                built_in_preset_ids=BUILT_IN_PRESET_IDS,
                max_custom_presets=MAX_CUSTOM_PRESETS,
                zip_images=zip_images,
            )
            return {**result, "restored_from": path.name}

    @app.delete("/api/profile/backups/{filename}", dependencies=[Depends(require_admin)])
    async def delete_profile_backup(filename: str) -> dict[str, Any]:
        async with store.lock:
            try:
                delete_safety_backup(store, filename)
            except BackupValidationError as err:
                raise HTTPException(status_code=err.status_code, detail=str(err)) from err
            except OSError as err:
                raise HTTPException(status_code=404, detail="Güvenlik yedeği silinemedi.") from err
        return {"deleted": True, "filename": filename}

    @app.post("/api/profile/quarantine/clear", dependencies=[Depends(require_admin)])
    async def clear_profile_quarantine() -> dict[str, int]:
        async with store.lock:
            removed = clear_quarantine_files(store)
        return {"cleared": removed}

    # --- Shopping List Admin ---
    _SPIRIT_CATS = {
        "Votka",
        "Cin",
        "Tekila",
        "Rom",
        "Viski",
        "Likör & Aperatif",
        "Şarap (Kırmızı)",
        "Şarap (Beyaz)",
        "Şarap (Pembe / Roze)",
        "Köpüklü & Vermut",
        "Bitterler",
        "Rakı",
        "Bira",
        "Diğer",
    }

    @app.get("/api/shopping", dependencies=[Depends(require_admin)])
    async def list_shopping() -> dict[str, Any]:
        items = store.get_shopping()
        return {
            "pending_count": sum(1 for i in items if not i.checked),
            "items": [i.model_dump() for i in items],
        }

    @app.post("/api/shopping", status_code=201, dependencies=[Depends(require_admin)])
    async def create_shopping_item(payload: ShoppingCreate) -> dict[str, Any]:
        clean_name = _clean_text(payload.name, 120)
        if not clean_name:
            raise HTTPException(status_code=400, detail="Lütfen malzeme adı girin.")
        clean_key = payload.ingredient_key.strip().lower()
        clean_cat = _clean_text(payload.category, 50)
        clean_note = _clean_text(payload.note, 200)

        async with store.lock:
            items = store.get_shopping()
            existing = None
            for it in items:
                if clean_key and it.ingredient_key and it.ingredient_key.lower() == clean_key:
                    existing = it
                    break
                if not clean_key and not it.ingredient_key and it.name.lower() == clean_name.lower():
                    existing = it
                    break
            if existing is not None:
                if existing.checked:
                    existing.checked = False
                if clean_note and not existing.note:
                    existing.note = clean_note
                store.save_shopping(items)
                return existing.model_dump()

            new_item = ShoppingItem(
                id=f"shop-{uuid.uuid4().hex[:8]}",
                ingredient_key=clean_key,
                name=clean_name,
                category=clean_cat or KEY_TO_CATEGORY.get(clean_key, ""),
                note=clean_note,
                checked=False,
                created_at=_utc_now_iso(),
            )
            items.insert(0, new_item)
            store.save_shopping(items)
        return new_item.model_dump()

    @app.patch("/api/shopping/{item_id}", dependencies=[Depends(require_admin)])
    async def update_shopping_item(item_id: str, payload: ShoppingUpdate) -> dict[str, Any]:
        async with store.lock:
            items = store.get_shopping()
            idx = next((i for i, it in enumerate(items) if it.id == item_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Alışveriş öğesi bulunamadı.")
            if payload.checked is not None:
                items[idx].checked = payload.checked
            if payload.note is not None:
                items[idx].note = _clean_text(payload.note, 200)
            store.save_shopping(items)
            updated = items[idx]
        return updated.model_dump()

    @app.delete("/api/shopping/{item_id}", dependencies=[Depends(require_admin)])
    async def delete_shopping_item(item_id: str) -> dict[str, bool]:
        async with store.lock:
            items = store.get_shopping()
            new_items = [i for i in items if i.id != item_id]
            if len(new_items) == len(items):
                raise HTTPException(status_code=404, detail="Alışveriş öğesi bulunamadı.")
            store.save_shopping(new_items)
        return {"deleted": True}

    def _is_low_stock_item(item: InventoryItem) -> bool:
        if item.track_mode == "count":
            return item.quantity is not None and 0 < item.quantity <= item.low_threshold
        return item.status == "Dipte"

    def _item_display_label(item: InventoryItem) -> str:
        brand = (item.brand or "").strip()
        name = (item.name or "").strip()
        if brand and brand.lower() != name.lower():
            return brand
        return name or brand

    @app.post("/api/shopping/add-low-stock", dependencies=[Depends(require_admin)])
    async def add_low_stock_to_shopping() -> dict[str, Any]:
        async with store.lock:
            low_items = [it for it in store.get_inventory() if _is_low_stock_item(it)]
            items = store.get_shopping()
            added: list[ShoppingItem] = []
            skipped = 0
            for it in low_items:
                label = _item_display_label(it)
                if not label:
                    continue
                key = it.ingredient_key.strip().lower()
                label_l = label.lower()
                existing = next(
                    (
                        s for s in items
                        if s.ingredient_key.strip().lower() == key
                        and s.name.strip().lower() == label_l
                    ),
                    None,
                )
                if existing is None and not (it.brand or "").strip() and key:
                    existing = next(
                        (s for s in items if s.ingredient_key.strip().lower() == key),
                        None,
                    )
                if existing is not None:
                    if existing.checked:
                        existing.checked = False
                        added.append(existing)
                    else:
                        skipped += 1
                else:
                    new_item = ShoppingItem(
                        id=f"shop-{uuid.uuid4().hex[:8]}",
                        ingredient_key=key,
                        name=label,
                        category=it.category or KEY_TO_CATEGORY.get(key, ""),
                        note="Dipte / azaldı",
                        checked=False,
                        created_at=_utc_now_iso(),
                    )
                    items.insert(0, new_item)
                    added.append(new_item)
            if added:
                store.save_shopping(items)
        return {
            "added_count": len(added),
            "skipped_count": skipped,
            "low_stock_total": len(low_items),
            "added_items": [a.model_dump() for a in added],
        }

    @app.post("/api/shopping/clear-checked", dependencies=[Depends(require_admin)])
    async def clear_checked_shopping() -> dict[str, int]:
        async with store.lock:
            items = store.get_shopping()
            remaining = [i for i in items if not i.checked]
            removed = len(items) - len(remaining)
            store.save_shopping(remaining)
        return {"removed": removed}

    @app.post("/api/shopping/{item_id}/restock", dependencies=[Depends(require_admin)])
    async def restock_shopping_item(item_id: str) -> dict[str, Any]:
        async with store.lock:
            items = store.get_shopping()
            idx = next((i for i, it in enumerate(items) if it.id == item_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Alışveriş öğesi bulunamadı.")
            shop_item = items[idx]
            inv = store.get_inventory()
            target_inv = None
            key = shop_item.ingredient_key.strip().lower()
            shop_name_l = shop_item.name.strip().lower()
            if key and shop_name_l:
                target_inv = next(
                    (
                        i for i in inv
                        if i.ingredient_key.lower() == key
                        and (i.brand.strip().lower() == shop_name_l or i.name.strip().lower() == shop_name_l)
                    ),
                    None,
                )
            if target_inv is None and shop_name_l:
                target_inv = next(
                    (
                        i for i in inv
                        if i.brand.strip().lower() == shop_name_l or i.name.strip().lower() == shop_name_l
                    ),
                    None,
                )
            if target_inv is None and key:
                target_inv = next(
                    (i for i in inv if i.ingredient_key.lower() == key and not is_item_available(i)),
                    None,
                )
            if target_inv is None and key:
                target_inv = next((i for i in inv if i.ingredient_key.lower() == key), None)

            if target_inv is not None:
                if target_inv.track_mode == "count":
                    target_inv.quantity = max(1, (target_inv.quantity or 0) + 1)
                    target_inv.status = (
                        "Dipte"
                        if target_inv.quantity <= target_inv.low_threshold
                        else "Dolu"
                    )
                else:
                    target_inv.status = "Dolu"
                store.save_inventory(inv)
                inv_result = target_inv.model_dump()
            else:
                inferred_key = key or _slugify(shop_item.name).replace("-", "_")
                inferred_cat = shop_item.category or KEY_TO_CATEGORY.get(inferred_key, "Sos & Süt Ürünleri")
                is_spirit = inferred_cat in _SPIRIT_CATS
                new_inv = InventoryItem(
                    id=f"inv-{_slugify(inferred_key)}-{uuid.uuid4().hex[:5]}",
                    ingredient_key=inferred_key,
                    name=shop_item.name,
                    brand="",
                    category=inferred_cat,
                    track_mode="level" if is_spirit else "count",
                    status="Dolu",
                    quantity=None if is_spirit else 1,
                    unit="şişe" if is_spirit else "adet",
                    low_threshold=1,
                    abv=40.0 if is_spirit else 0.0,
                    notes=shop_item.note,
                )
                inv.append(new_inv)
                store.save_inventory(inv)
                inv_result = new_inv.model_dump()

            shop_item.checked = True
            store.save_shopping(items)

        return {
            "shopping_item": shop_item.model_dump(),
            "inventory_item": inv_result,
        }

    # --- Guest Menu Admin & QR ---
    @app.put("/api/menu", dependencies=[Depends(require_admin)])
    async def update_menu(payload: MenuConfig, request: Request) -> dict[str, Any]:
        async with store.lock:
            recipes = store.get_recipes()
            valid_ids = {r.id for r in recipes}
            filtered_ids = [rid for rid in payload.recipe_ids if rid in valid_ids]
            # Deduplicate preserving order
            seen: set[str] = set()
            dedup_ids: list[str] = []
            for rid in filtered_ids:
                if rid not in seen:
                    seen.add(rid)
                    dedup_ids.append(rid)
            menu = payload.model_copy(update={"recipe_ids": dedup_ids})
            store.save_menu(menu)
        guest_url = _resolve_guest_url(request, settings, menu)
        return {
            "menu": menu.model_dump(),
            "guest_menu_url": guest_url,
            "qr_svg": _safe_qr_svg(guest_url),
        }

    @app.get("/api/menu/qr", dependencies=[Depends(require_admin)])
    async def get_menu_qr(
        request: Request,
        url: str = Query(default="", max_length=250),
    ) -> dict[str, str]:
        raw_url = url.strip()
        if raw_url and not is_valid_webhook_url(raw_url):
            raise HTTPException(
                status_code=400,
                detail="QR adresi http:// veya https:// ile başlamalıdır.",
            )
        menu = store.get_menu()
        target_url = raw_url or _resolve_guest_url(request, settings, menu)
        return {
            "url": target_url,
            "qr_svg": _safe_qr_svg(target_url),
        }

    @app.get("/api/menu/presets", dependencies=[Depends(require_admin)])
    async def list_menu_presets() -> dict[str, Any]:
        valid_ids = {r.id for r in store.get_recipes()}
        return {
            "presets": [p.model_dump() for p in _all_menu_presets(store, valid_ids)],
        }

    @app.post("/api/menu/presets", status_code=201, dependencies=[Depends(require_admin)])
    async def create_menu_preset(payload: MenuPresetCreate) -> dict[str, Any]:
        clean_name = _clean_text(payload.name, 80)
        if not clean_name:
            raise HTTPException(status_code=400, detail="Şablon adı boş olamaz.")
        async with store.lock:
            valid_ids = {r.id for r in store.get_recipes()}
            dedup_ids = _dedup_valid_recipe_ids(payload.recipe_ids, valid_ids)
            if not dedup_ids:
                raise HTTPException(status_code=400, detail="Şablon için en az 1 geçerli kokteyl seçin.")
            custom_presets = store.get_menu_presets()
            if len(custom_presets) >= MAX_CUSTOM_PRESETS:
                raise HTTPException(
                    status_code=400,
                    detail=f"En fazla {MAX_CUSTOM_PRESETS} özel şablon kaydedebilirsiniz.",
                )
            preset = MenuPreset(
                id=f"preset-{_slugify(clean_name)}-{uuid.uuid4().hex[:5]}",
                name=clean_name,
                title=_clean_text(payload.title, 100) or clean_name,
                subtitle=_clean_text(payload.subtitle, 160),
                title_en=_clean_text(payload.title_en, 100),
                subtitle_en=_clean_text(payload.subtitle_en, 160),
                theme_style=payload.theme_style,
                recipe_ids=dedup_ids,
                built_in=False,
                created_at=_utc_now_iso(),
            )
            custom_presets.append(preset)
            store.save_menu_presets(custom_presets)
        return preset.model_dump()

    @app.post("/api/menu/presets/{preset_id}/apply", dependencies=[Depends(require_admin)])
    async def apply_menu_preset(preset_id: str, request: Request) -> dict[str, Any]:
        async with store.lock:
            valid_ids = {r.id for r in store.get_recipes()}
            target = next(
                (p for p in _all_menu_presets(store, valid_ids) if p.id == preset_id),
                None,
            )
            if target is None:
                raise HTTPException(status_code=404, detail="Menü şablonu bulunamadı.")
            cur = store.get_menu()
            menu = cur.model_copy(
                update={
                    "title": target.title or target.name,
                    "subtitle": target.subtitle,
                    "title_en": target.title_en,
                    "subtitle_en": target.subtitle_en,
                    "theme_style": target.theme_style,
                    "recipe_ids": target.recipe_ids,
                }
            )
            store.save_menu(menu)
        guest_url = _resolve_guest_url(request, settings, menu)
        return {
            "menu": menu.model_dump(),
            "preset": target.model_dump(),
            "guest_menu_url": guest_url,
            "qr_svg": _safe_qr_svg(guest_url),
        }

    @app.delete("/api/menu/presets/{preset_id}", dependencies=[Depends(require_admin)])
    async def delete_menu_preset(preset_id: str) -> dict[str, bool]:
        if preset_id in BUILT_IN_PRESET_IDS:
            raise HTTPException(status_code=400, detail="Hazır şablonlar silinemez.")
        async with store.lock:
            custom_presets = store.get_menu_presets()
            remaining = [p for p in custom_presets if p.id != preset_id]
            if len(remaining) == len(custom_presets):
                raise HTTPException(status_code=404, detail="Menü şablonu bulunamadı.")
            store.save_menu_presets(remaining)
        return {"deleted": True}

    # --- Orders Admin ---
    @app.get("/api/orders", dependencies=[Depends(require_admin)])
    async def list_orders() -> dict[str, Any]:
        orders = await _get_fresh_orders(store)
        return {
            "active_count": _active_order_count(orders),
            "max_active_orders": settings.max_active_orders,
            "orders": [o.model_dump() for o in orders],
        }

    @app.patch("/api/orders/{order_id}", dependencies=[Depends(require_admin)])
    async def update_order_status(order_id: str, payload: OrderStatusUpdate) -> dict[str, Any]:
        async with store.lock:
            orders = store.get_orders()
            idx = next((i for i, o in enumerate(orders) if o.id == order_id), None)
            if idx is None:
                raise HTTPException(status_code=404, detail="Sipariş bulunamadı.")
            orders[idx].status = payload.status
            store.save_orders(orders)
            updated = orders[idx]
        return updated.model_dump()

    @app.delete("/api/orders/{order_id}", dependencies=[Depends(require_admin)])
    async def delete_order(order_id: str) -> dict[str, bool]:
        async with store.lock:
            orders = store.get_orders()
            new_orders = [o for o in orders if o.id != order_id]
            if len(new_orders) == len(orders):
                raise HTTPException(status_code=404, detail="Sipariş bulunamadı.")
            store.save_orders(new_orders)
        return {"deleted": True}

    @app.post("/api/orders/clear-completed", dependencies=[Depends(require_admin)])
    async def clear_completed_orders() -> dict[str, int]:
        async with store.lock:
            orders = store.get_orders()
            remaining = [o for o in orders if o.status in ACTIVE_ORDER_STATUSES]
            removed = len(orders) - len(remaining)
            store.save_orders(remaining)
        return {"removed": removed}

    # --- Dynamic Gemini Models & AI Bartender ---
    @app.get("/api/models", dependencies=[Depends(require_admin)])
    async def get_models(
        lang: Literal["tr", "en"] = Query(default="tr"),
    ) -> dict[str, Any]:
        return await asyncio.to_thread(
            list_models, settings.gemini_api_key, settings.gemini_model, lang
        )

    @app.post("/api/ai/chat", dependencies=[Depends(require_admin)])
    async def ai_chat(payload: BartenderChatRequest) -> dict[str, Any]:
        if not (payload.message or "").strip() and not (payload.image_base64 or "").strip():
            raise HTTPException(
                status_code=400,
                detail="Lütfen bir mesaj yazın veya analiz için bir fotoğraf ekleyin.",
            )
        return await asyncio.to_thread(chat_with_bartender, payload, settings, store)

    return app


app = create_app()
