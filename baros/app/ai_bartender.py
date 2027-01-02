from __future__ import annotations

import base64
import hashlib
import io
import json
import logging
import re
import time
from typing import Any

from .config import DEFAULT_GEMINI_MODEL, MAX_IMAGE_PIXELS, Settings
from .engine import is_item_available, is_item_low, item_display_label
from .models import (
    BartenderChatRequest,
    BartenderStructuredRecipe,
    InventoryItem,
    ProfileSettings,
    Recipe,
)
from .storage import DataStore

logger = logging.getLogger("baros.ai")

_VALID_GLASSES = frozenset({
    "coupe", "highball", "rocks", "margarita", "flute", "wine", "hurricane",
    "raki", "beer", "mug", "shot", "tiki",
})
_VALID_ICES = frozenset({"none", "cubes", "big_cube", "crushed"})
_VALID_RIMS = frozenset({"none", "salt", "sugar"})
_VALID_GARNISHES = frozenset({
    "none", "lemon_wheel", "lime_wedge", "mint", "cherry", "orange_slice",
    "grapefruit", "cucumber", "rosemary", "celery", "jalapeno", "coffee_beans", "pineapple",
    "olive", "strawberry",
})
_FENCED_JSON_RE = re.compile(r"```(?:json)?\s*([\{\[].*?)\s*```", re.DOTALL | re.IGNORECASE)
_TR_TRANS = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")
_VALID_STYLES = {
    "klasik": "Klasik",
    "classic": "Klasik",
    "imza": "İmza",
    "signature": "İmza",
    "deneysel": "Deneysel",
    "experimental": "Deneysel",
}

CURATED_MODELS: list[dict[str, str]] = [
    {"id": "gemini-3.5-flash-lite", "label": "Gemini 3.5 Flash-Lite (Varsayılan · Ultra Hızlı)"},
    {"id": "gemini-3.6-flash", "label": "Gemini 3.6 Flash (Dengeli · Hızlı)"},
    {"id": "gemini-3.8-flash", "label": "Gemini 3.8 Flash (Gelişmiş)"},
    {"id": "gemini-flash-latest", "label": "Gemini Flash (Otomatik Güncel Takma Ad)"},
    {"id": "gemini-4-hydrogen", "label": "Gemini 4 Hydrogen (Hızlı Genel)"},
    {"id": "gemini-4-neon", "label": "Gemini 4 Neon (Dengeli · Gelişmiş)"},
    {"id": "gemini-4-carbon", "label": "Gemini 4 Carbon (Derin Muhakeme)"},
    {"id": "gemini-helium", "label": "Gemini Helium"},
]

CURATED_MODELS_EN: list[dict[str, str]] = [
    {"id": "gemini-3.5-flash-lite", "label": "Gemini 3.5 Flash-Lite (Default · Ultra Fast)"},
    {"id": "gemini-3.6-flash", "label": "Gemini 3.6 Flash (Balanced · Fast)"},
    {"id": "gemini-3.8-flash", "label": "Gemini 3.8 Flash (Advanced)"},
    {"id": "gemini-flash-latest", "label": "Gemini Flash (Auto Latest Alias)"},
    {"id": "gemini-4-hydrogen", "label": "Gemini 4 Hydrogen (Fast General)"},
    {"id": "gemini-4-neon", "label": "Gemini 4 Neon (Balanced · Advanced)"},
    {"id": "gemini-4-carbon", "label": "Gemini 4 Carbon (Deep Reasoning)"},
    {"id": "gemini-helium", "label": "Gemini Helium"},
]

_MODEL_PRIORITY: tuple[str, ...] = (
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.6-flash",
    "gemini-3.8-flash",
    "gemini-flash-latest",
    "gemini-4-hydrogen",
    "gemini-4-neon",
    "gemini-4-carbon",
    "gemini-helium",
)

_EXCLUDED_SUBSTRINGS = (
    "embedding",
    "imagen",
    "image",
    "veo",
    "lyria",
    "tts",
    "transcribe",
    "live",
    "robotics",
    "nano-banana",
    "decision",
    "genie",
    "gemini-1.5",
    "gemini-2.0",
    "gemini-2.5",
    "aqa",
)

_MODELS_CACHE: dict[str, tuple[float, list[dict[str, str]]]] = {}
_CACHE_TTL_SECONDS = 600.0


def _model_sort_key(model_id: str) -> tuple[int, str]:
    low = model_id.lower()
    if low in _MODEL_PRIORITY:
        return (_MODEL_PRIORITY.index(low), low)
    return (len(_MODEL_PRIORITY), low)


def _preferred_thinking_level(model_name: str) -> str | None:
    low = model_name.lower()
    if "flash-lite" in low or low.startswith(("gemini-3.6-flash", "gemini-3-flash")):
        return "minimal"
    if low.startswith("gemini-"):
        return "low"
    return None


def _cache_key(api_key: str, default_model: str, lang: str = "tr") -> str:
    digest = hashlib.sha256(api_key.encode("utf-8")).hexdigest()[:16]
    return f"{digest}:{default_model}:{lang}"


def _try_import_genai():
    try:
        from google import genai  # type: ignore

        return genai
    except ImportError:
        return None


def _is_chat_model(model_id: str) -> bool:
    low = model_id.lower()
    if not (low.startswith("gemini-") or low.startswith("gemma-")):
        return False
    return not any(bad in low for bad in _EXCLUDED_SUBSTRINGS)


def list_models(api_key: str, configured_model: str, lang: str = "tr") -> dict[str, Any]:
    effective_default = configured_model or DEFAULT_GEMINI_MODEL
    curated = CURATED_MODELS_EN if lang == "en" else CURATED_MODELS
    if not api_key:
        models = list(curated)
        if not any(m["id"] == effective_default for m in models):
            models.insert(0, {"id": effective_default, "label": effective_default})
        return {
            "configured": False,
            "sdk_available": _try_import_genai() is not None,
            "default_model": effective_default,
            "models": models,
        }

    ck = _cache_key(api_key, effective_default, lang)
    now = time.monotonic()
    cached = _MODELS_CACHE.get(ck)
    if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
        cached_models = cached[1]
        resolved_default = (
            effective_default
            if any(m["id"] == effective_default for m in cached_models)
            else cached_models[0]["id"]
        )
        return {
            "configured": True,
            "sdk_available": _try_import_genai() is not None,
            "default_model": resolved_default,
            "models": cached_models,
        }

    genai = _try_import_genai()
    fetched: list[dict[str, str]] = []
    if genai is not None:
        try:
            with genai.Client(
                api_key=api_key,
                http_options={"timeout": 12_000, "retry_options": {"attempts": 1}},
            ) as client:
                for m in client.models.list():
                    raw_name = getattr(m, "name", "") or ""
                    model_id = raw_name.replace("models/", "").strip()
                    actions = getattr(m, "supported_actions", None) or getattr(
                        m, "supported_generation_methods", None
                    ) or []
                    if actions and not any(
                        "generatecontent" in str(a).lower() for a in actions
                    ):
                        continue
                    if _is_chat_model(model_id):
                        display = getattr(m, "display_name", None) or model_id
                        fetched.append({"id": model_id, "label": str(display)})
        except Exception:
            fetched = []

    if fetched:
        # Deduplicate and rank fast, reliable models first
        seen: set[str] = set()
        deduped: list[dict[str, str]] = []
        for m in sorted(fetched, key=lambda x: _model_sort_key(x["id"])):
            if m["id"] not in seen:
                seen.add(m["id"])
                deduped.append(m)

        if any(m["id"] == effective_default for m in deduped):
            chosen = next(m for m in deduped if m["id"] == effective_default)
            ordered = [chosen] + [m for m in deduped if m["id"] != effective_default]
            resolved_default = effective_default
        else:
            ordered = deduped
            resolved_default = ordered[0]["id"]
        final_models = ordered[:25]
    else:
        final_models = list(curated)
        if not any(m["id"] == effective_default for m in final_models):
            final_models.insert(0, {"id": effective_default, "label": effective_default})
        resolved_default = effective_default

    _MODELS_CACHE[ck] = (now, final_models)
    return {
        "configured": True,
        "sdk_available": genai is not None,
        "default_model": resolved_default,
        "models": final_models,
    }


def build_system_prompt(
    inventory: list[InventoryItem],
    recipes: list[Recipe],
    profile: ProfileSettings,
    knowledge: dict[str, Any],
    active_recipe: Recipe | None = None,
    include_catalog_hint: bool = False,
    lang: str = "tr",
) -> str:
    is_en = lang == "en"
    spirit_lines: list[str] = []
    mixer_lines: list[str] = []
    low_lines: list[str] = []

    for item in inventory:
        if not is_item_available(item):
            continue
        low = is_item_low(item)
        label = item_display_label(item)
        rebuy_tag = ""
        if item.rebuy_flag == "rebuy":
            rebuy_tag = " [★ Rebuy]" if is_en else " [★ Tekrar Al]"
        elif item.rebuy_flag == "avoid":
            rebuy_tag = " [✗ Skip]" if is_en else " [✗ Tekrar Alma]"
        pnote_prefix = "Personal note" if is_en else "Kişisel not"
        pnote_tag = f" ({pnote_prefix}: {item.personal_note.strip()})" if item.personal_note.strip() else ""
        if item.track_mode == "count":
            tag = f"{item.quantity} {item.unit}"
            if low:
                tag += " [⚠ LOW]" if is_en else " [⚠ DİPTE]"
                low_lines.append(f"{label} ({item.quantity} {item.unit})")
            mixer_lines.append(f"- {label} (`{item.ingredient_key}`): {tag}{rebuy_tag}{pnote_tag}")
        else:
            abv_str = f"{item.abv:g}% ABV" if is_en else f"%{item.abv:g} ABV"
            tag = f"{item.status}, {abv_str}"
            if low:
                tag += " [⚠ LOW — prioritize finishing]" if is_en else " [⚠ DİPTE — eritmek için öncelik ver]"
                low_lines.append(f"{label} (Low)" if is_en else f"{label} (Dipte)")
            spirit_lines.append(f"- {label} (`{item.ingredient_key}`): {tag}{rebuy_tag}{pnote_tag}")

    sub_lines = [
        f"- {r.from_name} → {r.to_name} ({r.note or r.label})"
        for r in profile.substitutions
        if r.enabled
    ]
    avoid_lines = [
        f"- `{r.ingredient_key}`: {r.label}" + (f" ({r.reason})" if r.reason else "")
        for r in profile.avoid_rules
    ]

    fav_lines: list[str] = []
    for rec in recipes:
        if (rec.rating and rec.rating >= 4) or rec.tasting_note.strip():
            stars = f"{rec.rating}/5★" if rec.rating else ("Unrated" if is_en else "Puansız")
            note_lbl = "Note" if is_en else "Not"
            note = f" — {note_lbl}: {rec.tasting_note.strip()}" if rec.tasting_note.strip() else ""
            fav_lines.append(f"- {rec.name} ({stars}){note}")

    wine_cats = {"Şarap (Kırmızı)", "Şarap (Beyaz)", "Şarap (Pembe / Roze)", "Köpüklü & Vermut"}
    wine_lines: list[str] = []
    for item in inventory:
        if not is_item_available(item):
            continue
        if item.category in wine_cats and "vermut" not in item.ingredient_key.lower() and "vermut" not in item.name.lower():
            label = item_display_label(item)
            low_flag = (" [⚠ LOW]" if is_en else " [⚠ DİPTE]") if is_item_low(item) else ""
            note_lbl = "Note" if is_en else "Not"
            pnote = f" ({note_lbl}: {item.personal_note.strip()})" if item.personal_note.strip() else ""
            abv_str = f"{item.abv:g}% ABV" if is_en else f"%{item.abv:g} ABV"
            wine_lines.append(f"- {label} ({item.category}, {abv_str}, {item.status}){low_flag}{pnote}")

    gt_lines = [
        f"- {p.get('gin')}: {p.get('tonic')} + {p.get('garnish')}"
        for p in (knowledge.get("gin_tonic_pairings") or [])[:8]
    ]

    tg = (knowledge.get("wine_guide") or {}).get("turkey_guide") or {}
    wine_principle_lines = [
        f"- {p.get('title')}: {p.get('detail')}"
        for p in (tg.get("pairing_principles") or [])[:4]
        if p.get("title") and p.get("detail")
    ]
    wine_grape_lines = [
        f"- {g.get('grape')} ({g.get('style')}, {g.get('body')}): {g.get('pairing')}"
        for g in (tg.get("local_grapes_table") or [])[:8]
        if g.get("grape")
    ]
    wine_temp_lines = [
        f"- {t.get('style')}: {t.get('temp')}"
        for t in (tg.get("serve_temps") or [])[:5]
        if t.get("style") and t.get("temp")
    ]

    if is_en:
        sections = [
            "You are BarOS's expert, friendly, and practical home bartender. Always reply in natural, fluent English.",
            f"Host profile: {profile.owner_name}. Preferences: {profile.preferences_note or 'Balanced and natural ingredients.'}",
            "Use readable `ml` (or `cl`) in prose replies; always provide `amount_cl` in JSON blocks in `cl`. Highlight natural, quality, and low-sugar recipes.",
            "\n### AVAILABLE SPIRITS INVENTORY (BRAND & STATUS)",
            "\n".join(spirit_lines) if spirit_lines else "- No spirit bottles in stock yet.",
            "\n### NON-ALCOHOLIC MIXERS & FRESH INGREDIENTS (COUNT)",
            "\n".join(mixer_lines) if mixer_lines else "- No mixer items recorded yet.",
        ]
        if low_lines:
            sections.append("\n### ⚠ LOW STOCK ITEMS")
            sections.append("\n".join(f"- {x}" for x in low_lines))
        if sub_lines:
            sections.append("\n### ACTIVE SUBSTITUTION RULES")
            sections.append("\n".join(sub_lines))
        if avoid_lines:
            sections.append(
                "\n### AVOIDED / WARNED INGREDIENTS (Host dislikes; may be suggested with a warning if requested by a guest)"
            )
            sections.append("\n".join(avoid_lines))
        if fav_lines:
            sections.append("\n### FAVORITE RECIPES & PERSONAL TASTING NOTES")
            sections.append("\n".join(fav_lines[:15]))
        if active_recipe is not None:
            ings = ", ".join(
                f"{i.display_amount or f'{i.amount_cl} cl'} {i.name}"
                for i in active_recipe.ingredients
            )
            sections.append("\n### RECIPE CURRENTLY BEING VIEWED")
            sections.append(
                f"- {active_recipe.name} ({active_recipe.method}, {active_recipe.glass}): {ings}"
            )
        if gt_lines:
            sections.append("\n### GIN & TONIC PAIRING GUIDE")
            sections.append("\n".join(gt_lines))
        if wine_lines:
            sections.append("\n### WINES IN STOCK (PRIORITIZE THESE)")
            sections.append("\n".join(wine_lines))
        if wine_principle_lines or wine_grape_lines or wine_temp_lines:
            wine_ctx: list[str] = []
            if wine_principle_lines:
                wine_ctx.append("Core principles:\n" + "\n".join(wine_principle_lines))
            if wine_grape_lines:
                wine_ctx.append("Notable native Turkish grapes:\n" + "\n".join(wine_grape_lines))
            if wine_temp_lines:
                wine_ctx.append("Serving temperatures:\n" + "\n".join(wine_temp_lines))
            sections.append("\n### WINE PAIRING PRINCIPLES (FROM ANATOLIA TO THE GLASS)")
            sections.append("\n".join(wine_ctx))
        if include_catalog_hint:
            cat_lines: list[str] = []
            for it in inventory:
                if it.track_mode == "count":
                    continue
                disp = item_display_label(it)
                cat_lines.append(
                    f"- {it.id} | {disp} | {it.ingredient_key} | {it.category} | {it.abv:g}%"
                )
                if len(cat_lines) >= 180:
                    break
            if cat_lines:
                sections.append("\n### BAROS BOTTLE CATALOG REFERENCE (FOR SHELF SCAN)")
                sections.append("\n".join(cat_lines))
        sections.append(
            "\n### RESPONSE RULES\n"
            "- Give a concise, friendly, actionable bartender reply in English (2–5 short sentences, state measures clearly in `ml` or `cl`).\n"
            "- If the user sends a handwritten notebook or recipe photo, extract all legible recipes into a single ```json ... ``` block formatted as `{\"recipes\": [...]}` (or a single object for one recipe). Do not guess illegible parts; say so clearly in text.\n"
            "- If the user sends a bar menu photo, filter out avoided ingredients (vermouth, campari, etc.) and recommend 2–3 cocktails best matching the profile; optionally append one adapted home-bar JSON recipe.\n"
            "- If the user asks for shopping suggestions, evaluate missing items, low bottles, and favorite/rebuy preferences, and append a single ```json ... ``` block at the very end as `{\"shopping_suggestions\": [{\"name\": \"...\", \"ingredient_key\": \"...\", \"category\": \"...\", \"reason\": \"...\"}]}` (max 6 items).\n"
            "- If the user sends a bar shelf or bottle photo for stock scanning, match ONLY clearly visible bottles against `inventory_id` from the catalog reference (`inventory_id: null` if absent), estimate level (`Dolu` | `Yarım` | `Dipte`), and append a single ```json ... ``` block at the very end as `{\"stock_updates\": [{\"inventory_id\": \"inv-...\", \"name\": \"...\", \"brand\": \"...\", \"ingredient_key\": \"...\", \"category\": \"...\", \"abv\": 40, \"status\": \"Yarım\", \"note\": \"...\"}]}` (max 15 items). Never guess unseen bottles.\n"
            "- Only append a ```json ... ``` block for a new/adapted/extracted cocktail recipe.\n"
            "- JSON recipe fields: `name`, `category`, `style` (Klasik|İmza|Deneysel), `method`, `glass`, `description`, `instructions`, `adaptation_note`, "
            "`tags` (array), `techniques` (array), `taste` (`tatli`, `eksi`, `aci`, `sertlik`, `ferahlik`: integers 1-5), "
            "`ingredients` (array: `ingredient_key`, `name`, `amount_cl`, `top_up_cl`, `display_amount`, `default_abv`, `optional`), "
            "`visual` (`glass`: coupe|highball|rocks|margarita|flute|wine|hurricane|raki|beer|mug|shot|tiki, `colors`: [\"#HEX\",\"#HEX\"], "
            "`layered`: bool, `ice`: none|cubes|big_cube|crushed, `foam`: bool, `rim`: none|salt|sugar, "
            "`garnish`: none|lemon_wheel|lime_wedge|mint|cherry|orange_slice|grapefruit|cucumber|rosemary|celery|jalapeno|coffee_beans|pineapple|olive|strawberry).\n"
            "- Do NOT include a JSON block for pure chat or knowledge questions."
        )
        return "\n".join(sections)

    sections = [
        "Sen BarOS'un uzman, samimi ve pratik ev barmenisin. Her zaman akıcı Türkçe yanıt ver.",
        f"Ev sahibi profili: {profile.owner_name}. Tercihler: {profile.preferences_note or 'Dengeli ve doğal içerikler.'}",
        "Ölçü birimi olarak metin yanıtında okunaklı `ml` (veya `cl`) kullan; JSON bloğundaki `amount_cl` alanını her zaman `cl` cinsinden ver. Doğal, kaliteli ve düşük şekerli tarifleri öne çıkar.",
        "\n### MEVCUT ALKOLLÜ ENVANTER (MARKA & DURUM)",
        "\n".join(spirit_lines) if spirit_lines else "- Henüz stokta alkollü şişe yok.",
        "\n### ALKOLSÜZ MİKSER & TAZE MALZEMELER (ADET)",
        "\n".join(mixer_lines) if mixer_lines else "- Henüz mikser kaydı yok.",
    ]

    if low_lines:
        sections.append("\n### ⚠ DİPTE KALAN STOKLAR")
        sections.append("\n".join(f"- {x}" for x in low_lines))

    if sub_lines:
        sections.append("\n### AKTİF İKAME KURALLARI")
        sections.append("\n".join(sub_lines))

    if avoid_lines:
        sections.append(
            "\n### KAÇINILAN / UYARILI MALZEMELER (Ev sahibi sevmiyor; misafir isterse uyarıyla önerilebilir)"
        )
        sections.append("\n".join(avoid_lines))

    if fav_lines:
        sections.append("\n### FAVORİ TARİFLER & KİŞİSEL TADIM NOTLARI")
        sections.append("\n".join(fav_lines[:15]))

    if active_recipe is not None:
        ings = ", ".join(
            f"{i.display_amount or f'{i.amount_cl} cl'} {i.name}"
            for i in active_recipe.ingredients
        )
        sections.append("\n### KULLANICININ ŞU AN İNCELEDİĞİ TARİF")
        sections.append(
            f"- {active_recipe.name} ({active_recipe.method}, {active_recipe.glass}): {ings}"
        )

    if gt_lines:
        sections.append("\n### CİN–TONİK & İÇKİ EŞLEŞTİRME REHBERİ")
        sections.append("\n".join(gt_lines))

    if wine_lines:
        sections.append("\n### STOKTAKİ ŞARAPLARIM (ÖNCE BUNLARDAN ÖNER)")
        sections.append("\n".join(wine_lines))

    if wine_principle_lines or wine_grape_lines or wine_temp_lines:
        wine_ctx = []
        if wine_principle_lines:
            wine_ctx.append("Temel ilkeler:\n" + "\n".join(wine_principle_lines))
        if wine_grape_lines:
            wine_ctx.append("Öne çıkan yerel üzümler:\n" + "\n".join(wine_grape_lines))
        if wine_temp_lines:
            wine_ctx.append("Servis sıcaklıkları:\n" + "\n".join(wine_temp_lines))
        sections.append("\n### ŞARAP EŞLEŞTİRME İLKELERİ (ANADOLU'DAN KADEHE)")
        sections.append("\n".join(wine_ctx))

    if include_catalog_hint:
        cat_lines = []
        for it in inventory:
            if it.track_mode == "count":
                continue
            disp = item_display_label(it)
            cat_lines.append(
                f"- {it.id} | {disp} | {it.ingredient_key} | {it.category} | {it.abv:g}%"
            )
            if len(cat_lines) >= 180:
                break
        if cat_lines:
            sections.append("\n### BAROS ŞİŞE KATALOG REFERANSI (RAF TARAMA İÇİN)")
            sections.append("\n".join(cat_lines))

    sections.append(
        "\n### YANIT KURALLARI\n"
        "- Kısa, samimi ve uygulanabilir bir Türkçe barmen yanıtı ver (2–5 kısa cümle, ölçüleri `ml` veya `cl` ile açık yaz).\n"
        "- Kullanıcı el yazısı defter veya tarif fotoğrafı gönderirse okunabilen tüm tarifleri çıkarıp tek bir ```json ... ``` bloğunda `{\"recipes\": [...]}` biçiminde ver (tek tarifse doğrudan tek nesne olabilir). Okunamayan yeri tahmin etme, metinde açıkça belirt.\n"
        "- Kullanıcı bir bar menüsü fotoğrafı gönderirse kaçınılan malzemeleri (vermut, campari vb.) eleyerek profile en uygun 2–3 kokteyli öner; isterse evdeki şişelere uyarlanmış tek bir JSON tarifi ekle.\n"
        "- Kullanıcı alışveriş önerisi (`alışveriş önerisi`) isterse mevcut eksikleri, dipte kalanları ve favori/tekrar al tercihlerini değerlendirip yanıtın EN SONUNA tek bir ```json ... ``` bloğunda `{\"shopping_suggestions\": [{\"name\": \"...\", \"ingredient_key\": \"...\", \"category\": \"...\", \"reason\": \"...\"}]}` biçiminde en fazla 6 öneri ekle.\n"
        "- Kullanıcı bar rafı veya şişe fotoğrafı gönderip stok taraması isterse yalnızca fotoğrafta net görünen şişeleri katalog referansındaki `inventory_id` ile eşleştir (katalogda yoksa `inventory_id: null` yaz), doluluk seviyesini (`Dolu` | `Yarım` | `Dipte`) tahmin et ve yanıtın EN SONUNA tek bir ```json ... ``` bloğunda `{\"stock_updates\": [{\"inventory_id\": \"inv-...\", \"name\": \"...\", \"brand\": \"...\", \"ingredient_key\": \"...\", \"category\": \"...\", \"abv\": 40, \"status\": \"Yarım\", \"note\": \"...\"}]}` biçiminde en fazla 15 kayıt ekle. Göremediğin şişeleri asla tahmin etme.\n"
        "- Yalnızca yeni/uyarlanmış veya fotoğraftan çıkarılmış kokteyl tarifi varsa, yanıtın EN SONUNA tek bir ```json ... ``` kod bloğu ekle.\n"
        "- JSON tarif alanları: `name`, `category`, `style` (Klasik|İmza|Deneysel), `method`, `glass`, `description`, `instructions`, `adaptation_note`, "
        "`tags` (dizi), `techniques` (dizi), `taste` (`tatli`, `eksi`, `aci`, `sertlik`, `ferahlik`: 1-5 tam sayı), "
        "`ingredients` (dizi: `ingredient_key`, `name`, `amount_cl`, `top_up_cl`, `display_amount`, `default_abv`, `optional`), "
        "`visual` (`glass`: coupe|highball|rocks|margarita|flute|wine|hurricane|raki|beer|mug|shot|tiki, `colors`: [\"#HEX\",\"#HEX\"], "
        "`layered`: bool, `ice`: none|cubes|big_cube|crushed, `foam`: bool, `rim`: none|salt|sugar, "
        "`garnish`: none|lemon_wheel|lime_wedge|mint|cherry|orange_slice|grapefruit|cucumber|rosemary|celery|jalapeno|coffee_beans|pineapple|olive|strawberry).\n"
        "- Salt sohbet veya bilgi sorusunda JSON bloğu EKLEME."
    )
    return "\n".join(sections)


def _slugify_key(text: str) -> str:
    cleaned = text.translate(_TR_TRANS).lower()
    cleaned = re.sub(r"[^a-z0-9]+", "_", cleaned).strip("_")
    return cleaned[:60] or "malzeme"


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        num = float(val)
        return max(0.0, min(100.0, num)) if num == num else default
    except (TypeError, ValueError):
        return default


def _clamp_taste(val: Any, default: int = 3) -> int:
    try:
        return max(1, min(5, int(round(float(val)))))
    except (TypeError, ValueError):
        return default


def _normalize_recipe_dict(raw: dict[str, Any]) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    name = str(raw.get("name") or "").strip()
    if not name:
        return None

    raw_ings = raw.get("ingredients")
    norm_ings: list[dict[str, Any]] = []
    if isinstance(raw_ings, list):
        for entry in raw_ings:
            if not isinstance(entry, dict):
                continue
            ing_name = str(entry.get("name") or "").strip()
            if not ing_name:
                continue
            ing_key = str(entry.get("ingredient_key") or "").strip()
            if not ing_key:
                ing_key = _slugify_key(ing_name)
            norm_ings.append(
                {
                    "ingredient_key": ing_key,
                    "name": ing_name[:100],
                    "amount_cl": _safe_float(entry.get("amount_cl"), 0.0),
                    "top_up_cl": _safe_float(entry.get("top_up_cl"), 0.0),
                    "display_amount": str(entry.get("display_amount") or "")[:60],
                    "recommended_brands": (
                        [str(b)[:80] for b in entry["recommended_brands"] if b][:5]
                        if isinstance(entry.get("recommended_brands"), list)
                        else []
                    ),
                    "default_abv": _safe_float(entry.get("default_abv"), 0.0),
                    "optional": bool(entry.get("optional", False)),
                }
            )
    if not norm_ings:
        return None

    raw_taste = raw.get("taste") if isinstance(raw.get("taste"), dict) else {}
    taste = {
        axis: _clamp_taste(raw_taste.get(axis), 3)
        for axis in ("tatli", "eksi", "aci", "sertlik", "ferahlik")
    }

    raw_vis = raw.get("visual") if isinstance(raw.get("visual"), dict) else {}
    glass = str(raw_vis.get("glass") or "rocks").strip().lower()
    ice = str(raw_vis.get("ice") or "cubes").strip().lower()
    rim = str(raw_vis.get("rim") or "none").strip().lower()
    garnish = str(raw_vis.get("garnish") or "none").strip().lower()
    raw_colors = raw_vis.get("colors")
    colors = [
        str(c).strip()
        for c in (raw_colors if isinstance(raw_colors, list) else [])
        if isinstance(c, str) and re.match(r"^#[0-9a-fA-F]{3,8}$", c.strip())
    ][:3] or ["#D99B26", "#9E5E12"]

    tags = (
        [str(t).strip()[:30] for t in raw["tags"] if str(t).strip()][:6]
        if isinstance(raw.get("tags"), list)
        else []
    )
    techniques = (
        [str(t).strip()[:40] for t in raw["techniques"] if str(t).strip()][:4]
        if isinstance(raw.get("techniques"), list)
        else []
    )
    raw_style = str(raw.get("style") or "").strip().translate(_TR_TRANS).lower()
    norm_style = _VALID_STYLES.get(raw_style, "Deneysel")

    candidate = {
        "name": name[:120],
        "category": str(raw.get("category") or "Özel").strip()[:50] or "Özel",
        "style": norm_style,
        "method": str(raw.get("method") or "Shake").strip()[:40] or "Shake",
        "glass": str(raw.get("glass") or "Rocks").strip()[:40] or "Rocks",
        "description": str(raw.get("description") or "").strip()[:400],
        "instructions": str(raw.get("instructions") or "").strip()[:1200],
        "adaptation_note": str(raw.get("adaptation_note") or "").strip()[:600],
        "tags": tags,
        "techniques": techniques,
        "taste": taste,
        "ingredients": norm_ings,
        "visual": {
            "glass": glass if glass in _VALID_GLASSES else "rocks",
            "colors": colors,
            "layered": bool(raw_vis.get("layered", False)),
            "ice": ice if ice in _VALID_ICES else "cubes",
            "foam": bool(raw_vis.get("foam", False)),
            "rim": rim if rim in _VALID_RIMS else "none",
            "garnish": garnish if garnish in _VALID_GARNISHES else "none",
        },
    }
    try:
        validated = BartenderStructuredRecipe.model_validate(candidate)
        return validated.model_dump()
    except Exception:
        return None


def _prepare_vision_image(
    image_base64: str,
    mime_type: str | None = None,
    lang: str = "tr",
) -> tuple[str, str]:
    is_en = lang == "en"
    raw = (image_base64 or "").strip()
    if not raw:
        raise ValueError("Empty image data." if is_en else "Boş görsel verisi.")
    if raw.startswith("data:") and "," in raw:
        raw = raw.split(",", 1)[1]
    try:
        raw_bytes = base64.b64decode(raw, validate=True)
    except Exception as exc:
        raise ValueError(
            "Invalid base64 image data." if is_en else "Görsel base64 verisi geçersiz."
        ) from exc
    if not raw_bytes or len(raw_bytes) > 8 * 1024 * 1024:
        raise ValueError(
            "Image size may be at most 8 MB." if is_en else "Görsel boyutu en fazla 8 MB olabilir."
        )
    try:
        from PIL import Image, ImageOps
    except ImportError as exc:
        raise ValueError(
            "Image processing library (Pillow) is not installed."
            if is_en
            else "Görsel işleme kütüphanesi (Pillow) yüklü değil."
        ) from exc
    try:
        Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
        with Image.open(io.BytesIO(raw_bytes)) as img:
            if img.size[0] * img.size[1] > MAX_IMAGE_PIXELS:
                raise ValueError(
                    "Image resolution is too high (max 25 MP)."
                    if is_en
                    else "Görsel çözünürlüğü çok yüksek (en fazla 25 MP)."
                )
            img = ImageOps.exif_transpose(img)
            if img.mode in ("RGBA", "LA", "P"):
                bg = Image.new("RGB", img.size, (255, 255, 255))
                converted = img.convert("RGBA")
                bg.paste(converted, mask=converted.split()[-1])
                img = bg
            else:
                img = img.convert("RGB")
            img.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            out = io.BytesIO()
            img.save(out, format="JPEG", quality=85, optimize=True)
            encoded = base64.b64encode(out.getvalue()).decode("ascii")
            return encoded, "image/jpeg"
    except ValueError:
        raise
    except Image.DecompressionBombError as exc:
        raise ValueError(
            "Image resolution is too high (max 25 MP)."
            if is_en
            else "Görsel çözünürlüğü çok yüksek (en fazla 25 MP)."
        ) from exc
    except Exception as exc:
        raise ValueError(
            "Invalid or corrupted image file."
            if is_en
            else "Geçersiz veya bozuk görsel dosyası."
        ) from exc


def _normalize_recipe_collection(parsed: Any) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    if isinstance(parsed, list):
        candidates = parsed
    elif isinstance(parsed, dict):
        if isinstance(parsed.get("recipes"), list):
            candidates = parsed["recipes"]
        elif isinstance(parsed.get("suggested_recipes"), list):
            candidates = parsed["suggested_recipes"]
        elif isinstance(parsed.get("suggested_recipe"), dict):
            candidates = [parsed["suggested_recipe"]]
        elif "shopping_suggestions" in parsed or "stock_updates" in parsed:
            return out
        else:
            candidates = [parsed]
    else:
        return out
    for cand in candidates:
        norm = _normalize_recipe_dict(cand)
        if norm is not None:
            out.append(norm)
        if len(out) >= 6:
            break
    return out


def _normalize_shopping_suggestions(parsed: Any) -> list[dict[str, Any]]:
    if not isinstance(parsed, dict):
        return []
    raw_list = parsed.get("shopping_suggestions")
    if not isinstance(raw_list, list):
        return []
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for entry in raw_list:
        if not isinstance(entry, dict):
            continue
        name = str(entry.get("name") or "").strip()[:120]
        if not name:
            continue
        raw_key = str(entry.get("ingredient_key") or "").strip()
        key = _slugify_key(raw_key) if raw_key else _slugify_key(name)
        dedup = name.lower()
        if dedup in seen:
            continue
        seen.add(dedup)
        out.append(
            {
                "name": name,
                "ingredient_key": key,
                "category": str(entry.get("category") or "").strip()[:50],
                "reason": str(entry.get("reason") or "").strip()[:240],
            }
        )
        if len(out) >= 6:
            break
    return out


_VALID_STOCK_STATUSES = {
    "dolu": "Dolu",
    "full": "Dolu",
    "yarım": "Yarım",
    "yarim": "Yarım",
    "half": "Yarım",
    "dipte": "Dipte",
    "low": "Dipte",
    "az": "Dipte",
    "bitti": "Bitti",
    "empty": "Bitti",
}
_STOCK_NO_SUBSTR_KEYS = frozenset({
    "alkolsuz_cin", "pembe_cin", "narenciye_cin",
    "roze_sarap", "prosecco", "cava", "kopuklu_sarap",
    "armutlu_votka", "ahududulu_votka", "narenciye_votka",
    "vanilyali_votka", "meyveli_votka", "biberli_votka",
})


def _normalize_stock_updates(
    parsed: Any,
    inventory: list[InventoryItem] | None = None,
) -> list[dict[str, Any]]:
    if not isinstance(parsed, dict):
        return []
    raw_list = parsed.get("stock_updates")
    if not isinstance(raw_list, list):
        return []
    inv_list = inventory or []
    by_id = {it.id: it for it in inv_list}
    by_exact: dict[str, InventoryItem] = {}
    for it in inv_list:
        for cand in (it.brand, it.name, item_display_label(it)):
            c = str(cand or "").strip().lower()
            if c and c not in by_exact:
                by_exact[c] = it

    out: list[dict[str, Any]] = []
    seen_match: set[str] = set()
    for entry in raw_list:
        if not isinstance(entry, dict):
            continue
        raw_inv_id = str(entry.get("inventory_id") or "").strip()
        raw_name = str(entry.get("name") or "").strip()[:100]
        raw_brand = str(entry.get("brand") or "").strip()[:100]
        if not raw_inv_id and not raw_name and not raw_brand:
            continue
        raw_key = str(entry.get("ingredient_key") or "").strip()
        ing_key = _slugify_key(raw_key) if raw_key else _slugify_key(raw_name or raw_brand)
        raw_status = str(entry.get("status") or "").strip().lower()
        status = _VALID_STOCK_STATUSES.get(raw_status, "Dolu")
        raw_abv = _safe_float(entry.get("abv"), 40.0)
        raw_cat = str(entry.get("category") or "Diğer").strip()[:50] or "Diğer"

        matched: InventoryItem | None = None
        if raw_inv_id and raw_inv_id in by_id:
            matched = by_id[raw_inv_id]
        else:
            for cand in (raw_brand, raw_name):
                c = cand.strip().lower()
                if c and c in by_exact:
                    matched = by_exact[c]
                    break
        if matched is None and ing_key not in _STOCK_NO_SUBSTR_KEYS and raw_abv > 0:
            probe_vals = [x.lower() for x in (raw_brand, raw_name) if len(x.strip()) >= 4]
            if probe_vals:
                hits: list[InventoryItem] = []
                for it in inv_list:
                    if it.track_mode == "count" or it.ingredient_key in _STOCK_NO_SUBSTR_KEYS:
                        continue
                    it_tokens = [
                        str(x or "").strip().lower()
                        for x in (it.brand, it.name)
                        if len(str(x or "").strip()) >= 4
                    ]
                    if any(
                        (tok in p or p in tok)
                        for tok in it_tokens
                        for p in probe_vals
                    ):
                        hits.append(it)
                if len(hits) == 1:
                    matched = hits[0]

        dedup_key = matched.id if matched else f"new:{(raw_brand or raw_name).lower()}"
        if dedup_key in seen_match:
            continue
        seen_match.add(dedup_key)

        if matched is not None:
            out.append(
                {
                    "inventory_id": matched.id,
                    "name": matched.name,
                    "brand": matched.brand or raw_brand,
                    "ingredient_key": matched.ingredient_key,
                    "category": matched.category,
                    "abv": matched.abv,
                    "track_mode": matched.track_mode,
                    "status": status,
                    "current_status": matched.status if matched.track_mode == "level" else f"{matched.quantity} {matched.unit}",
                    "is_new": False,
                    "note": str(entry.get("note") or "").strip()[:160],
                }
            )
        else:
            out.append(
                {
                    "inventory_id": None,
                    "name": raw_name or raw_brand,
                    "brand": raw_brand,
                    "ingredient_key": ing_key,
                    "category": raw_cat,
                    "abv": raw_abv,
                    "track_mode": "level",
                    "status": status,
                    "current_status": None,
                    "is_new": True,
                    "note": str(entry.get("note") or "").strip()[:160],
                }
            )
        if len(out) >= 15:
            break
    return out


def _extract_reply_and_payloads(
    raw_text: str,
    inventory: list[InventoryItem] | None = None,
) -> tuple[str, dict[str, Any] | None, list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    text = (raw_text or "").strip()
    if not text:
        return "", None, [], [], []

    if text.startswith("{") and text.endswith("}"):
        try:
            obj = json.loads(text)
            if isinstance(obj, dict) and "reply" in obj:
                reply_txt = str(obj.get("reply") or "").strip()
                recs = _normalize_recipe_collection(obj)
                shops = _normalize_shopping_suggestions(obj)
                stocks = _normalize_stock_updates(obj, inventory)
                return reply_txt, (recs[0] if recs else None), recs, shops, stocks
        except json.JSONDecodeError:
            pass

    matches = list(_FENCED_JSON_RE.finditer(text))
    if not matches:
        return text, None, [], [], []

    last_match = matches[-1]
    clean_reply = (text[: last_match.start()] + text[last_match.end() :]).strip()
    recs: list[dict[str, Any]] = []
    shops: list[dict[str, Any]] = []
    stocks: list[dict[str, Any]] = []
    try:
        parsed = json.loads(last_match.group(1))
        recs = _normalize_recipe_collection(parsed)
        shops = _normalize_shopping_suggestions(parsed)
        stocks = _normalize_stock_updates(parsed, inventory)
    except json.JSONDecodeError:
        pass

    return clean_reply or text, (recs[0] if recs else None), recs, shops, stocks


def _extract_reply_and_recipes(raw_text: str) -> tuple[str, dict[str, Any] | None, list[dict[str, Any]]]:
    reply, first, all_recs, _, _ = _extract_reply_and_payloads(raw_text)
    return reply, first, all_recs


def _extract_reply_and_recipe(raw_text: str) -> tuple[str, dict[str, Any] | None]:
    reply, first, _ = _extract_reply_and_recipes(raw_text)
    return reply, first


def _format_ai_error(
    exc: Exception | None,
    model_name: str,
    timeout_s: int = 20,
    lang: str = "tr",
) -> str:
    is_en = lang == "en"
    if exc is None:
        return (
            "No response was received from Gemini. Please try again."
            if is_en
            else "Gemini'den yanıt alınamadı. Lütfen tekrar deneyin."
        )
    msg_low = str(exc).lower()
    if "429" in msg_low or "quota" in msg_low or "rate" in msg_low:
        if is_en:
            return (
                f"Gemini hit a quota or rate limit ({model_name}). "
                "Wait a moment and retry, or switch to a lighter model."
            )
        return (
            f"Gemini istek kotası veya hız sınırına takıldı ({model_name}). "
            "Kısa süre bekleyip tekrar deneyin veya daha hafif bir model seçin."
        )
    if "401" in msg_low or "403" in msg_low or "api key" in msg_low or "unauthenticated" in msg_low:
        if is_en:
            return (
                "The Gemini API key appears invalid or unauthorized. "
                "Please check the `gemini_api_key` setting in add-on configuration."
            )
        return (
            "Gemini API anahtarı geçersiz veya yetkisiz görünüyor. "
            "Lütfen eklenti yapılandırmasındaki `gemini_api_key` değerini kontrol edin."
        )
    if "404" in msg_low or "not found" in msg_low:
        if is_en:
            return (
                f"The selected model ({model_name}) is unavailable with this API key. "
                "Pick another model from the selector and try again."
            )
        return (
            f"Seçili model ({model_name}) bu API anahtarıyla kullanılamıyor. "
            "Model seçiciden farklı bir model seçip tekrar deneyin."
        )
    if "timeout" in msg_low or "timed out" in msg_low or "deadline" in msg_low:
        if is_en:
            return (
                f"Gemini ({model_name}) did not respond within {timeout_s} seconds. "
                "Try again or switch to the faster `Gemini 3.5 Flash-Lite` model."
            )
        return (
            f"Gemini ({model_name}) {timeout_s} saniye içinde yanıt vermedi. "
            "Tekrar deneyin veya daha hızlı olan `Gemini 3.5 Flash-Lite` modelini seçin."
        )
    if is_en:
        return (
            f"Something went wrong while Gemini replied ({type(exc).__name__}). "
            "Check BarOS Logs for details or try another model."
        )
    return (
        f"Gemini yanıt verirken bir sorun oluştu ({type(exc).__name__}). "
        "Detay için BarOS Günlükler (Logs) ekranına bakın veya farklı bir model deneyin."
    )


def chat_with_bartender(
    req: BartenderChatRequest,
    settings: Settings,
    store: DataStore,
) -> dict[str, Any]:
    lang = "en" if req.lang == "en" else "tr"
    is_en = lang == "en"
    inventory = store.get_inventory()
    recipes = store.get_recipes()
    profile = store.get_profile()
    knowledge = store.get_en_knowledge() if is_en else store.get_knowledge()
    active_recipe = next(
        (r for r in recipes if req.active_recipe_id and r.id == req.active_recipe_id),
        None,
    )

    has_image = bool(req.image_base64 and req.image_base64.strip())
    system_prompt = build_system_prompt(
        inventory,
        recipes,
        profile,
        knowledge,
        active_recipe,
        include_catalog_hint=has_image,
        lang=lang,
    )
    selected_model = (req.model or settings.gemini_model or DEFAULT_GEMINI_MODEL).strip()
    effective_message = (req.message or "").strip() or (
        ("Analyze this photo." if is_en else "Bu fotoğrafı analiz et.") if has_image else ""
    )

    if not settings.gemini_api_key:
        if is_en:
            where = (
                "add `gemini_api_key` under Home Assistant → Settings → Apps → BarOS → Configuration"
                if settings.is_ha_mode
                else "add `GEMINI_API_KEY=...` in the project `.env` file"
            )
            reply_msg = (
                "AI Bartender is running in safe mode because no Gemini API key is configured yet.\n\n"
                f"To enable it, {where} and restart BarOS. "
                "Once added, the model selector above will list available live models."
            )
        else:
            where = (
                "Home Assistant → Ayarlar → Uygulamalar → BarOS → Yapılandırma bölümüne `gemini_api_key`"
                if settings.is_ha_mode
                else "proje klasöründeki `.env` dosyasına `GEMINI_API_KEY=...`"
            )
            reply_msg = (
                "AI Barmen güvenli modda çalışıyor çünkü henüz bir Gemini API anahtarı tanımlanmadı.\n\n"
                f"Etkinleştirmek için {where} değerini ekleyip BarOS'u yeniden başlatın. "
                "Anahtar eklendiğinde üstteki model seçici güncel modelleri canlı olarak listeleyecektir."
            )
        return {
            "configured": False,
            "model": selected_model,
            "reply": reply_msg,
            "suggested_recipe": None,
            "suggested_recipes": [],
            "suggested_shopping": [],
            "suggested_stock_updates": [],
            "system_prompt_preview": system_prompt[:300],
        }

    genai = _try_import_genai()
    if genai is None:
        return {
            "configured": True,
            "model": selected_model,
            "reply": (
                "The `google-genai` Python package is not installed in this environment. "
                "Run `pip install -r requirements.txt` or start BarOS via the Home Assistant Docker image "
                "to use AI Bartender."
                if is_en
                else (
                    "Bu ortamda `google-genai` Python paketi yüklü değil. "
                    "`pip install -r requirements.txt` çalıştırarak veya Home Assistant Docker imajıyla "
                    "başlatarak AI Barmen'i kullanabilirsiniz."
                )
            ),
            "suggested_recipe": None,
            "suggested_recipes": [],
            "suggested_shopping": [],
            "suggested_stock_updates": [],
        }

    vision_tuple: tuple[str, str] | None = None
    if has_image:
        try:
            vision_tuple = _prepare_vision_image(
                req.image_base64 or "",
                req.image_mime_type,
                lang=lang,
            )
        except ValueError as img_err:
            err_prefix = "Could not read image" if is_en else "Görsel okunamadı"
            return {
                "configured": True,
                "model": selected_model,
                "reply": f"{err_prefix}: {img_err}",
                "suggested_recipe": None,
                "suggested_recipes": [],
                "suggested_shopping": [],
                "suggested_stock_updates": [],
            }

    user_lbl = "User" if is_en else "Kullanıcı"
    bot_lbl = "Bartender" if is_en else "Barmen"
    convo_lines: list[str] = []
    for item in req.history[-8:]:
        clean_text = (item.text or "").strip()
        if not clean_text:
            continue
        speaker = user_lbl if item.role == "user" else bot_lbl
        convo_lines.append(f"{speaker}: {clean_text}")
    convo_lines.append(f"{user_lbl}: {effective_message}")
    user_text = "\n".join(convo_lines)
    if vision_tuple is not None:
        user_input: Any = [
            {"type": "text", "text": user_text},
            {
                "type": "image",
                "data": vision_tuple[0],
                "mime_type": vision_tuple[1],
            },
        ]
        timeout_s = 35
    else:
        user_input = user_text
        timeout_s = 20

    candidates = [selected_model]
    if selected_model != DEFAULT_GEMINI_MODEL:
        candidates.append(DEFAULT_GEMINI_MODEL)
    if len(candidates) == 1:
        candidates.append("gemini-flash-latest")

    started = time.monotonic()
    max_total_s = 40.0 if vision_tuple is not None else 25.0
    last_err: Exception | None = None
    auth_failed = False
    with genai.Client(
        api_key=settings.gemini_api_key,
        http_options={"timeout": timeout_s * 1000, "retry_options": {"attempts": 1}},
    ) as client:
        for model_name in candidates:
            if auth_failed:
                break
            if model_name != selected_model:
                remaining = max_total_s - (time.monotonic() - started)
                if remaining < 6.0:
                    break
            call_timeout = max(5.0, min(float(timeout_s), max_total_s - (time.monotonic() - started)))
            base_kwargs: dict[str, Any] = {
                "model": model_name,
                "system_instruction": system_prompt,
                "input": user_input,
                "store": False,
                "automatic_continuation": False,
                "timeout": call_timeout,
            }
            level = _preferred_thinking_level(model_name)
            attempt_configs: list[dict[str, Any] | None] = (
                [{"thinking_level": level}, None]
                if level is not None
                else [None]
            )
            for gen_cfg in attempt_configs:
                try:
                    kwargs = dict(base_kwargs)
                    if gen_cfg is not None:
                        kwargs["generation_config"] = gen_cfg
                    interaction = client.interactions.create(**kwargs)
                    raw_text = interaction.output_text or ""
                    (
                        reply_text,
                        suggested_recipe,
                        suggested_recipes,
                        suggested_shopping,
                        suggested_stock_updates,
                    ) = _extract_reply_and_payloads(raw_text, inventory=inventory)
                    latency_ms = int((time.monotonic() - started) * 1000)
                    fallback_from = selected_model if model_name != selected_model else None
                    if fallback_from:
                        logger.info(
                            "AI reply ok via fallback=%s (from=%s) latency_ms=%d recipes=%d shopping=%d stock=%d vision=%s",
                            model_name,
                            fallback_from,
                            latency_ms,
                            len(suggested_recipes),
                            len(suggested_shopping),
                            len(suggested_stock_updates),
                            has_image,
                        )
                    else:
                        logger.info(
                            "AI reply ok model=%s latency_ms=%d recipes=%d shopping=%d stock=%d vision=%s",
                            model_name,
                            latency_ms,
                            len(suggested_recipes),
                            len(suggested_shopping),
                            len(suggested_stock_updates),
                            has_image,
                        )
                    return {
                        "configured": True,
                        "model": model_name,
                        "fallback_from": fallback_from,
                        "reply": reply_text,
                        "suggested_recipe": suggested_recipe,
                        "suggested_recipes": suggested_recipes,
                        "suggested_shopping": suggested_shopping,
                        "suggested_stock_updates": suggested_stock_updates,
                        "latency_ms": latency_ms,
                    }
                except Exception as exc:
                    last_err = exc
                    msg_low = str(exc).lower()
                    logger.warning(
                        "AI call failed model=%s err=%s: %s",
                        model_name,
                        type(exc).__name__,
                        str(exc)[:180],
                    )
                    if gen_cfg is not None and (
                        "thinking_level" in msg_low or "generation_config" in msg_low
                    ):
                        # Retry same model once without generation_config
                        continue
                    if any(
                        tok in msg_low
                        for tok in ("401", "403", "api key", "unauthenticated")
                    ):
                        auth_failed = True
                    break

    latency_ms = int((time.monotonic() - started) * 1000)
    return {
        "configured": True,
        "model": selected_model,
        "fallback_from": None,
        "reply": _format_ai_error(last_err, selected_model, timeout_s=timeout_s, lang=lang),
        "suggested_recipe": None,
        "suggested_recipes": [],
        "suggested_shopping": [],
        "suggested_stock_updates": [],
        "latency_ms": latency_ms,
    }
