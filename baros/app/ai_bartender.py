from __future__ import annotations

import hashlib
import time
from typing import Any

from .config import DEFAULT_GEMINI_MODEL, Settings
from .engine import is_item_available, is_item_low, item_display_label
from .models import (
    BartenderChatRequest,
    BartenderStructuredReply,
    InventoryItem,
    ProfileSettings,
    Recipe,
)
from .storage import DataStore

CURATED_MODELS: list[dict[str, str]] = [
    {"id": "gemini-helium", "label": "Gemini Helium (Varsayılan · Hızlı)"},
    {"id": "gemini-4-neon", "label": "Gemini 4 Neon (Dengeli · Gelişmiş)"},
    {"id": "gemini-4-carbon", "label": "Gemini 4 Carbon (Derin Muhakeme)"},
    {"id": "gemini-3.5-flash-lite", "label": "Gemini 3.5 Flash-Lite (Ultra Hızlı)"},
    {"id": "gemini-flash-latest", "label": "Gemini Flash (Otomatik Güncel Takma Ad)"},
]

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


def _cache_key(api_key: str, default_model: str) -> str:
    digest = hashlib.sha256(api_key.encode("utf-8")).hexdigest()[:16]
    return f"{digest}:{default_model}"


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


def list_models(api_key: str, configured_model: str) -> dict[str, Any]:
    effective_default = configured_model or DEFAULT_GEMINI_MODEL
    if not api_key:
        models = list(CURATED_MODELS)
        if not any(m["id"] == effective_default for m in models):
            models.insert(0, {"id": effective_default, "label": effective_default})
        return {
            "configured": False,
            "sdk_available": _try_import_genai() is not None,
            "default_model": effective_default,
            "models": models,
        }

    ck = _cache_key(api_key, effective_default)
    now = time.monotonic()
    cached = _MODELS_CACHE.get(ck)
    if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
        return {
            "configured": True,
            "sdk_available": _try_import_genai() is not None,
            "default_model": effective_default,
            "models": cached[1],
        }

    genai = _try_import_genai()
    fetched: list[dict[str, str]] = []
    if genai is not None:
        try:
            with genai.Client(api_key=api_key, http_options={"timeout": 15_000}) as client:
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
        # Deduplicate and put configured model first
        seen: set[str] = set()
        ordered: list[dict[str, str]] = []
        if not any(m["id"] == effective_default for m in fetched):
            ordered.append({"id": effective_default, "label": effective_default})
            seen.add(effective_default)
        else:
            for m in fetched:
                if m["id"] == effective_default:
                    ordered.append(m)
                    seen.add(m["id"])
                    break
        for m in sorted(fetched, key=lambda x: x["id"], reverse=True):
            if m["id"] not in seen:
                seen.add(m["id"])
                ordered.append(m)
        final_models = ordered[:25]
    else:
        final_models = list(CURATED_MODELS)
        if not any(m["id"] == effective_default for m in final_models):
            final_models.insert(0, {"id": effective_default, "label": effective_default})

    _MODELS_CACHE[ck] = (now, final_models)
    return {
        "configured": True,
        "sdk_available": genai is not None,
        "default_model": effective_default,
        "models": final_models,
    }


def build_system_prompt(
    inventory: list[InventoryItem],
    recipes: list[Recipe],
    profile: ProfileSettings,
    knowledge: dict[str, Any],
    active_recipe: Recipe | None = None,
) -> str:
    spirit_lines: list[str] = []
    mixer_lines: list[str] = []
    low_lines: list[str] = []

    for item in inventory:
        if not is_item_available(item):
            continue
        low = is_item_low(item)
        label = item_display_label(item)
        if item.track_mode == "count":
            tag = f"{item.quantity} {item.unit}"
            if low:
                tag += " [⚠ DİPTE]"
                low_lines.append(f"{label} ({item.quantity} {item.unit})")
            mixer_lines.append(f"- {label} (`{item.ingredient_key}`): {tag}")
        else:
            tag = f"{item.status}, %{item.abv:g} ABV"
            if low:
                tag += " [⚠ DİPTE — eritmek için öncelik ver]"
                low_lines.append(f"{label} (Dipte)")
            spirit_lines.append(f"- {label} (`{item.ingredient_key}`): {tag}")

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
            stars = f"{rec.rating}/5★" if rec.rating else "Puansız"
            note = f" — Not: {rec.tasting_note.strip()}" if rec.tasting_note.strip() else ""
            fav_lines.append(f"- {rec.name} ({stars}){note}")

    gt_lines = [
        f"- {p.get('gin')}: {p.get('tonic')} + {p.get('garnish')}"
        for p in (knowledge.get("gin_tonic_pairings") or [])[:8]
    ]

    sections = [
        "Sen BarOS'un uzman, samimi ve pratik ev barmenisin. Her zaman akıcı Türkçe yanıt ver.",
        f"Ev sahibi profili: {profile.owner_name}. Tercihler: {profile.preferences_note or 'Dengeli ve doğal içerikler.'}",
        "Ölçü birimi olarak `cl` kullan. Doğal, kaliteli ve düşük şekerli tarifleri öne çıkar.",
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

    sections.append(
        "\n### YANIT KURALLARI\n"
        "- `reply` alanında net, lezzet odaklı ve uygulanabilir barmen tavsiyesi ver.\n"
        "- Eğer kullanıcıya yeni veya uyarlanmış bir kokteyl tarifi öneriyorsan `suggested_recipe` alanını "
        "eksiksiz doldur (malzemelerde mevcut `ingredient_key` değerlerini kullan, 1-5 arası `taste` skorları ve "
        "uygun `visual` bilgisi ver). Salt sohbet veya bilgi sorusunda `suggested_recipe` alanını `null` bırak."
    )
    return "\n".join(sections)


def chat_with_bartender(
    req: BartenderChatRequest,
    settings: Settings,
    store: DataStore,
) -> dict[str, Any]:
    inventory = store.get_inventory()
    recipes = store.get_recipes()
    profile = store.get_profile()
    knowledge = store.get_knowledge()
    active_recipe = next(
        (r for r in recipes if req.active_recipe_id and r.id == req.active_recipe_id),
        None,
    )

    system_prompt = build_system_prompt(inventory, recipes, profile, knowledge, active_recipe)
    selected_model = (req.model or settings.gemini_model or DEFAULT_GEMINI_MODEL).strip()

    if not settings.gemini_api_key:
        where = (
            "Home Assistant → Ayarlar → Eklentiler → BarOS → Yapılandırma bölümüne `gemini_api_key`"
            if settings.is_ha_mode
            else "proje klasöründeki `.env` dosyasına `GEMINI_API_KEY=...`"
        )
        return {
            "configured": False,
            "model": selected_model,
            "reply": (
                "AI Barmen güvenli modda çalışıyor çünkü henüz bir Gemini API anahtarı tanımlanmadı.\n\n"
                f"Etkinleştirmek için {where} değerini ekleyip BarOS'u yeniden başlatın. "
                "Anahtar eklendiğinde üstteki model seçici güncel modelleri canlı olarak listeleyecektir."
            ),
            "suggested_recipe": None,
            "system_prompt_preview": system_prompt[:300],
        }

    genai = _try_import_genai()
    if genai is None:
        return {
            "configured": True,
            "model": selected_model,
            "reply": (
                "Bu ortamda `google-genai` Python paketi yüklü değil. "
                "`pip install -r requirements.txt` çalıştırarak veya Home Assistant Docker imajıyla "
                "başlatarak AI Barmen'i kullanabilirsiniz."
            ),
            "suggested_recipe": None,
        }

    convo_lines: list[str] = []
    for item in req.history[-8:]:
        clean_text = (item.text or "").strip()
        if not clean_text:
            continue
        speaker = "Kullanıcı" if item.role == "user" else "Barmen"
        convo_lines.append(f"{speaker}: {clean_text}")
    convo_lines.append(f"Kullanıcı: {req.message.strip()}")
    user_input = "\n".join(convo_lines)

    schema = BartenderStructuredReply.model_json_schema()
    candidates = [selected_model]
    if selected_model != DEFAULT_GEMINI_MODEL:
        candidates.append(DEFAULT_GEMINI_MODEL)

    last_err: Exception | None = None
    with genai.Client(api_key=settings.gemini_api_key, http_options={"timeout": 45_000}) as client:
        for model_name in candidates:
            base_kwargs: dict[str, Any] = {
                "model": model_name,
                "system_instruction": system_prompt,
                "input": user_input,
                "store": False,
                "response_format": {
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema,
                },
            }
            attempt_configs: list[dict[str, Any] | None] = (
                [{"thinking_level": "low"}, None]
                if model_name.lower().startswith("gemini-")
                else [None]
            )
            for gen_cfg in attempt_configs:
                try:
                    kwargs = dict(base_kwargs)
                    if gen_cfg is not None:
                        kwargs["generation_config"] = gen_cfg
                    interaction = client.interactions.create(**kwargs)
                    raw_text = interaction.output_text or ""
                    parsed = BartenderStructuredReply.model_validate_json(raw_text)
                    return {
                        "configured": True,
                        "model": model_name,
                        "reply": parsed.reply,
                        "suggested_recipe": (
                            parsed.suggested_recipe.model_dump()
                            if parsed.suggested_recipe is not None
                            else None
                        ),
                    }
                except Exception as exc:
                    last_err = exc
                    msg_low = str(exc).lower()
                    if gen_cfg is not None and (
                        "thinking_level" in msg_low or "generation_config" in msg_low
                    ):
                        # Retry same model once without generation_config
                        continue
                    break

    return {
        "configured": True,
        "model": selected_model,
        "reply": f"Gemini yanıt verirken bir sorun oluştu: {type(last_err).__name__}. Lütfen model seçimini veya API anahtarınızı kontrol edin.",
        "suggested_recipe": None,
    }
