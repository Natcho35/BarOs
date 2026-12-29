from __future__ import annotations

from collections import defaultdict
import re
from typing import Any
import unicodedata

from .models import InventoryItem, ProfileSettings, Recipe, RecipeIngredient

METHOD_DILUTION = {
    "shake": 1.25,
    "dry shake": 1.25,
    "dry shake & shake": 1.25,
    "muddle & shake": 1.25,
    "stir": 1.20,
    "roll": 1.15,
    "shake & build": 1.15,
    "shake & layer": 1.15,
    "muddle & build": 1.15,
    "build / stir": 1.15,
    "build": 1.10,
    "drop-shot": 1.00,
}


BUILT_IN_EQUIVALENTS: dict[str, tuple[str, ...]] = {
    "limon_suyu": ("limon",),
    "limon": ("limon_suyu",),
    "portakal_suyu": ("portakal",),
    "ananas_suyu": ("ananas",),
    "greyfurt_suyu": ("greyfurt",),
    "mandalina": ("mandalina_suyu",),
    "soda": ("maden_suyu",),
    "maden_suyu": ("soda",),
    "gazoz": ("sade_gazoz",),
    "seker_surubu": ("agave_surubu",),
    "agave_surubu": ("seker_surubu",),
    "nar_suyu": ("nar_surubu",),
    "yumurta_aki": ("vegan_kopuk", "aquafaba"),
    "deniz_tuzu": ("tuz",),
    "tuz": ("deniz_tuzu",),
    "koyu_rom": ("altin_rom", "baharatli_rom"),
    "viski": ("bourbon", "rye_viski", "iskoc_viski"),
    "jager_cold_brew": ("jagermeister",),
    "jagermeister": ("jager_cold_brew",),
    "turk_kahvesi": ("espresso",),
    "espresso": ("turk_kahvesi",),
    "taze_reyhan": ("taze_feslegen",),
    "mandalina_suyu": ("mandalina",),
    "bira": ("bugday_bira", "ipa"),
    "sarap": ("kirmizi_sarap", "beyaz_sarap", "roze_sarap"),
    "kirmizi_sarap": ("sarap",),
    "beyaz_sarap": ("sarap",),
    "roze_sarap": ("sarap",),
    "prosecco": ("sampanya", "cava", "kopuklu_sarap"),
    "kopuklu_sarap": ("prosecco", "sampanya", "cava"),
}


def is_item_available(item: InventoryItem) -> bool:
    if item.track_mode == "count":
        return (item.quantity or 0) > 0
    return item.status in ("Dolu", "Yarım", "Dipte")


def is_item_low(item: InventoryItem) -> bool:
    if not is_item_available(item):
        return False
    if item.track_mode == "count":
        return (item.quantity or 0) <= item.low_threshold
    return item.status == "Dipte"


_TR_KEY_TRANS = str.maketrans({
    "ı": "i",
    "İ": "i",
    "I": "i",
    "ş": "s",
    "Ş": "s",
    "ğ": "g",
    "Ğ": "g",
    "ü": "u",
    "Ü": "u",
    "ö": "o",
    "Ö": "o",
    "ç": "c",
    "Ç": "c",
})


def _norm_key(raw: str) -> str:
    txt = str(raw or "").strip().translate(_TR_KEY_TRANS).lower()
    txt = unicodedata.normalize("NFD", txt)
    txt = "".join(ch for ch in txt if unicodedata.category(ch) != "Mn")
    txt = re.sub(r"[^a-z0-9]+", "_", txt).strip("_")
    return txt


def _find_exact_available(
    by_key: dict[str, list[InventoryItem]],
    key: str,
) -> list[InventoryItem]:
    norm = _norm_key(key)
    seen_ids: set[str] = set()
    found: list[InventoryItem] = []
    for item in by_key.get(norm, []):
        if item.id in seen_ids or not is_item_available(item):
            continue
        seen_ids.add(item.id)
        found.append(item)
    return found


def _find_sub_rule_for_key(
    sub_by_from: dict[str, Any],
    key: str,
) -> Any | None:
    norm = _norm_key(key)
    if norm in sub_by_from:
        return sub_by_from[norm]
    for alias in BUILT_IN_EQUIVALENTS.get(norm, ()):
        alias_norm = _norm_key(alias)
        if alias_norm in sub_by_from:
            return sub_by_from[alias_norm]
    return None


def _find_available_for_key(
    by_key: dict[str, list[InventoryItem]],
    key: str,
) -> list[InventoryItem]:
    norm = _norm_key(key)
    seen_ids: set[str] = set()
    found: list[InventoryItem] = []
    for candidate_key in (norm, *BUILT_IN_EQUIVALENTS.get(norm, ())):
        for item in by_key.get(_norm_key(candidate_key), []):
            if item.id in seen_ids or not is_item_available(item):
                continue
            seen_ids.add(item.id)
            found.append(item)
    return found


def item_display_label(item: InventoryItem) -> str:
    brand = item.brand.strip()
    name = item.name.strip()
    if brand and brand.lower() != name.lower() and brand.lower() not in name.lower():
        return f"{brand} ({name})" if item.track_mode == "level" else brand
    return name


def item_short_brand(item: InventoryItem) -> str:
    return item.brand.strip() if item.brand.strip() else item.name.strip()


def _sort_brand_matches(
    matches: list[InventoryItem],
    recommended_brands: list[str],
) -> list[InventoryItem]:
    rec_lower = [b.lower() for b in recommended_brands if b.strip()]

    def rank(item: InventoryItem) -> tuple[int, int, str]:
        label_l = f"{item.brand} {item.name}".lower()
        is_rec = 0 if any(r in label_l for r in rec_lower) else 1
        low_rank = 1 if is_item_low(item) else 0
        return (is_rec, low_rank, item_short_brand(item).lower())

    return sorted(matches, key=rank)


def _is_recommended(item: InventoryItem, recommended_brands: list[str]) -> bool:
    if not recommended_brands:
        return False
    label_l = f"{item.brand} {item.name}".lower()
    return any(r.strip().lower() in label_l for r in recommended_brands if r.strip())


def calculate_abv(
    recipe: Recipe,
    resolved_abvs: dict[int, float],
) -> float:
    total_alcohol = 0.0
    base_volume = 0.0
    top_up_volume = 0.0
    for idx, ing in enumerate(recipe.ingredients):
        if ing.optional:
            continue
        abv = resolved_abvs.get(idx, ing.default_abv)
        if ing.amount_cl > 0:
            total_alcohol += ing.amount_cl * (abv / 100.0)
            base_volume += ing.amount_cl
        if ing.top_up_cl > 0:
            total_alcohol += ing.top_up_cl * (abv / 100.0)
            top_up_volume += ing.top_up_cl

    total_volume = base_volume + top_up_volume
    if total_volume <= 0:
        return 0.0
    method_key = recipe.method.strip().lower()
    dilution = METHOD_DILUTION.get(method_key, 1.20)
    # Only the mixed base dilutes strongly; top-ups add minimal melt
    final_volume = base_volume * dilution + top_up_volume * 1.05
    if final_volume <= 0:
        return 0.0
    return round((total_alcohol / final_volume) * 100.0, 1)


def _serialize_brand_chip(
    item: InventoryItem,
    recommended_brands: list[str],
) -> dict[str, Any]:
    return {
        "id": item.id,
        "name": item.name,
        "brand": item_short_brand(item),
        "abv": item.abv,
        "track_mode": item.track_mode,
        "status": item.status,
        "quantity": item.quantity,
        "unit": item.unit,
        "is_low": is_item_low(item),
        "is_recommended": _is_recommended(item, recommended_brands),
    }


def _build_eval_context(
    inventory: list[InventoryItem],
    profile: ProfileSettings,
) -> tuple[dict[str, list[InventoryItem]], dict[str, Any], dict[str, Any]]:
    by_key: dict[str, list[InventoryItem]] = defaultdict(list)
    for item in inventory:
        by_key[_norm_key(item.ingredient_key)].append(item)
    sub_by_from = {
        _norm_key(rule.from_key): rule
        for rule in profile.substitutions
        if rule.enabled and _norm_key(rule.from_key) and _norm_key(rule.to_key)
    }
    avoid_by_key = {
        _norm_key(rule.ingredient_key): rule
        for rule in profile.avoid_rules
        if _norm_key(rule.ingredient_key)
    }
    return by_key, sub_by_from, avoid_by_key


def _derive_techniques(recipe: Recipe) -> list[str]:
    result: list[str] = []
    seen: set[str] = set()

    def add(label: str) -> None:
        clean = label.strip()
        low = clean.lower()
        if clean and low not in seen:
            seen.add(low)
            result.append(clean)

    for explicit in recipe.techniques or []:
        add(explicit)

    ice_map = {
        "big_cube": "Büyük Küp",
        "crushed": "Kırık Buz",
        "none": "Buzsuz (Up)",
        "cubes": "Küp Buz",
    }
    if recipe.visual and recipe.visual.ice in ice_map:
        add(ice_map[recipe.visual.ice])

    if recipe.visual and recipe.visual.rim == "salt":
        add("Tuz Kenar (Rim)")
    elif recipe.visual and recipe.visual.rim == "sugar":
        add("Şeker Kenar (Rim)")

    blob = f"{recipe.method} {recipe.instructions} {recipe.adaptation_note}".lower()
    if "double strain" in blob or "çift süz" in blob:
        add("Çift Süzgeç")
    if "dry shake" in blob or "buzsuz çalkala" in blob:
        add("Dry Shake")
    if "patlat" in blob or "slap" in blob:
        add("Nane Patlat")
    if "muddle" in blob or "ezin" in blob or "ezerek" in blob or "önce ez" in blob:
        add("Ezme (Muddle)")
    if "roll" in blob:
        add("Rolling")
    if "layer" in blob or "katman" in blob:
        add("Katmanlı")

    return result[:4]


def _evaluate_recipe_ctx(
    recipe: Recipe,
    by_key: dict[str, list[InventoryItem]],
    sub_by_from: dict[str, Any],
    avoid_by_key: dict[str, Any],
) -> dict[str, Any]:
    enriched_ingredients: list[dict[str, Any]] = []
    missing_ingredients: list[dict[str, str]] = []
    substitutions_used: list[dict[str, Any]] = []
    low_stock_items: list[str] = []
    low_seen: set[str] = set()
    avoid_warnings: list[dict[str, str]] = []
    avoid_seen: set[str] = set()
    resolved_abvs: dict[int, float] = {}
    brand_summary: list[str] = []
    summary_seen: set[str] = set()

    for idx, ing in enumerate(recipe.ingredients):
        key = _norm_key(ing.ingredient_key)
        exact_avail = _find_exact_available(by_key, key)
        configured_sub = _find_sub_rule_for_key(sub_by_from, key)
        sub_rule = None
        matched_items: list[InventoryItem] = []
        used_sub = False

        if exact_avail:
            matched_items = exact_avail
        elif configured_sub is not None:
            sub_avail = _find_available_for_key(by_key, _norm_key(configured_sub.to_key))
            if sub_avail:
                sub_rule = configured_sub
                matched_items = sub_avail
                used_sub = True
            else:
                equiv_avail = _find_available_for_key(by_key, key)
                if equiv_avail:
                    matched_items = equiv_avail
                else:
                    sub_rule = configured_sub
                    matched_items = []
        else:
            matched_items = _find_available_for_key(by_key, key)

        sub_configured = bool(sub_rule is not None and not exact_avail)
        effective_key = _norm_key(sub_rule.to_key) if sub_configured and sub_rule is not None else key
        effective_name = (sub_rule.to_name or ing.name) if sub_configured and sub_rule is not None else ing.name

        sorted_matches = _sort_brand_matches(matched_items, ing.recommended_brands)
        available_brands = [
            _serialize_brand_chip(item, ing.recommended_brands)
            for item in sorted_matches
        ]

        # Determine ABV from best matching bottle (or fallback default)
        if sorted_matches:
            resolved_abvs[idx] = sorted_matches[0].abv
        else:
            resolved_abvs[idx] = ing.default_abv

        in_stock = bool(sorted_matches)

        # Avoid rule warning (never hides recipe!)
        for check_key in (key, effective_key if sub_configured else ""):
            if check_key and check_key in avoid_by_key and check_key not in avoid_seen:
                rule = avoid_by_key[check_key]
                avoid_seen.add(check_key)
                avoid_warnings.append(
                    {
                        "ingredient_key": check_key,
                        "ingredient_name": ing.name,
                        "label": rule.label,
                        "reason": rule.reason,
                    }
                )

        if not ing.optional:
            if sub_configured and sub_rule is not None:
                substitutions_used.append(
                    {
                        "from_name": ing.name,
                        "to_name": effective_name,
                        "badge_label": sub_rule.label,
                        "in_stock": in_stock,
                    }
                )
            if not in_stock:
                if sub_configured and sub_rule is not None:
                    missing_ingredients.append(
                        {
                            "key": effective_key,
                            "name": effective_name,
                            "original_key": key,
                            "original_name": ing.name,
                            "substitution_label": sub_rule.label,
                        }
                    )
                else:
                    missing_ingredients.append({"key": key, "name": ing.name})
            else:
                # Flag low stock when every available option is low, or primary matched bottle is Dipte
                all_low = all(is_item_low(item) for item in sorted_matches)
                if all_low:
                    primary = sorted_matches[0]
                    lbl = item_short_brand(primary)
                    if lbl not in low_seen:
                        low_seen.add(lbl)
                        low_stock_items.append(lbl)
                # Menu brand summary: pick top available brand for each key ingredient
                top_brand = item_short_brand(sorted_matches[0])
                if top_brand not in summary_seen and key not in ("buz", "soda"):
                    summary_seen.add(top_brand)
                    brand_summary.append(top_brand)

        enriched_ingredients.append(
            {
                **ing.model_dump(),
                "in_stock": in_stock,
                "used_substitution": used_sub,
                "substitution_configured": sub_configured,
                "substitution_label": sub_rule.label if sub_rule else None,
                "substitution_note": sub_rule.note if sub_rule else None,
                "substitution_target": sub_rule.to_name if sub_rule else None,
                "substitution_to_key": _norm_key(sub_rule.to_key) if sub_rule else None,
                "effective_key": effective_key,
                "effective_name": effective_name,
                "available_brands": available_brands,
                "effective_abv": resolved_abvs[idx],
            }
        )

    # Deduplicate substitution badges preserving order
    dedup_subs: list[dict[str, Any]] = []
    sub_badges_seen: set[str] = set()
    for sub in substitutions_used:
        if sub["badge_label"] not in sub_badges_seen:
            sub_badges_seen.add(sub["badge_label"])
            dedup_subs.append(sub)

    estimated_abv = calculate_abv(recipe, resolved_abvs)

    return {
        **recipe.model_dump(),
        "ingredients": enriched_ingredients,
        "can_make": len(missing_ingredients) == 0,
        "missing_ingredients": missing_ingredients,
        "substitutions_used": dedup_subs,
        "has_low_stock": len(low_stock_items) > 0,
        "low_stock_items": low_stock_items,
        "avoid_warnings": avoid_warnings,
        "estimated_abv": estimated_abv,
        "brand_summary": brand_summary[:5],
        "techniques": _derive_techniques(recipe),
    }


def evaluate_recipe(
    recipe: Recipe,
    inventory: list[InventoryItem],
    profile: ProfileSettings,
) -> dict[str, Any]:
    by_key, sub_by_from, avoid_by_key = _build_eval_context(inventory, profile)
    return _evaluate_recipe_ctx(recipe, by_key, sub_by_from, avoid_by_key)


def evaluate_all_recipes(
    recipes: list[Recipe],
    inventory: list[InventoryItem],
    profile: ProfileSettings,
) -> list[dict[str, Any]]:
    by_key, sub_by_from, avoid_by_key = _build_eval_context(inventory, profile)
    return [_evaluate_recipe_ctx(r, by_key, sub_by_from, avoid_by_key) for r in recipes]


def analyze_one_missing(evaluated_recipes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    groups: dict[str, dict[str, Any]] = {}
    for recipe in evaluated_recipes:
        missing = recipe.get("missing_ingredients", [])
        if len(missing) != 1:
            continue
        item = missing[0]
        key = item["key"]
        if key not in groups:
            groups[key] = {
                "ingredient_key": key,
                "ingredient_name": item["name"],
                "unlock_count": 0,
                "recipes": [],
            }
        groups[key]["unlock_count"] += 1
        groups[key]["recipes"].append(recipe)

    return sorted(
        groups.values(),
        key=lambda g: (-g["unlock_count"], g["ingredient_name"].lower()),
    )
