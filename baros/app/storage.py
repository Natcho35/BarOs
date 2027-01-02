from __future__ import annotations

import asyncio
import copy
import json
import logging
import os
import re
import shutil
import tempfile
import uuid
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from .models import GuestOrder, InventoryItem, MenuConfig, MenuPreset, ProfileSettings, Recipe, ShoppingItem

logger = logging.getLogger("baros.storage")

INVENTORY_MIGRATION_VERSION = "1.9.5"
MAX_QUARANTINE_FILES = 20
MAX_SAFETY_BACKUPS = 10

KEY_TO_CATEGORY: dict[str, str] = {
    "votka": "Votka",
    "armutlu_votka": "Votka",
    "ahududulu_votka": "Votka",
    "narenciye_votka": "Votka",
    "vanilyali_votka": "Votka",
    "meyveli_votka": "Votka",
    "biberli_votka": "Votka",
    "cin": "Cin",
    "pembe_cin": "Cin",
    "narenciye_cin": "Cin",
    "tekila": "Tekila",
    "mezcal": "Tekila",
    "koyu_rom": "Rom",
    "beyaz_rom": "Rom",
    "altin_rom": "Rom",
    "baharatli_rom": "Rom",
    "malibu": "Rom",
    "viski": "Viski",
    "bourbon": "Viski",
    "rye_viski": "Viski",
    "iskoc_viski": "Viski",
    "cointreau": "Likör & Aperatif",
    "blue_curacao": "Likör & Aperatif",
    "aperol": "Likör & Aperatif",
    "campari": "Likör & Aperatif",
    "becherovka": "Likör & Aperatif",
    "jagermeister": "Likör & Aperatif",
    "jager_cold_brew": "Likör & Aperatif",
    "carkifelek_likoru": "Likör & Aperatif",
    "limoncello": "Likör & Aperatif",
    "seftali_likoru": "Likör & Aperatif",
    "safari": "Likör & Aperatif",
    "kahlua": "Likör & Aperatif",
    "baileys": "Likör & Aperatif",
    "amaretto": "Likör & Aperatif",
    "findik_likoru": "Likör & Aperatif",
    "murver_cicegi_likoru": "Likör & Aperatif",
    "ahududu_likoru": "Likör & Aperatif",
    "kavun_likoru": "Likör & Aperatif",
    "maraschino": "Likör & Aperatif",
    "amaro_nonino": "Likör & Aperatif",
    "fernet_branca": "Likör & Aperatif",
    "chartreuse": "Likör & Aperatif",
    "vanilya_likoru": "Likör & Aperatif",
    "nane_likoru": "Likör & Aperatif",
    "damla_sakizi_likoru": "Likör & Aperatif",
    "prosecco": "Köpüklü & Vermut",
    "kopuklu_sarap": "Köpüklü & Vermut",
    "sampanya": "Köpüklü & Vermut",
    "cava": "Köpüklü & Vermut",
    "vermut": "Köpüklü & Vermut",
    "tatli_vermut": "Köpüklü & Vermut",
    "sarap": "Şarap (Kırmızı)",
    "kirmizi_sarap": "Şarap (Kırmızı)",
    "beyaz_sarap": "Şarap (Beyaz)",
    "roze_sarap": "Şarap (Pembe / Roze)",
    "angostura_bitters": "Bitterler",
    "orange_bitters": "Bitterler",
    "peychauds_bitters": "Bitterler",
    "raki": "Rakı",
    "guinness": "Bira",
    "bira": "Bira",
    "bugday_bira": "Bira",
    "ipa": "Bira",
    "alkolsuz_bira": "Bira",
    "konyak": "Diğer",
    "cachaca": "Diğer",
    "absinthe": "Diğer",
    "sake": "Diğer",
    "alkolsuz_cin": "Diğer",
    "visne_suyu": "Meyve Suyu",
    "ananas_suyu": "Meyve Suyu",
    "portakal_suyu": "Meyve Suyu",
    "greyfurt_suyu": "Meyve Suyu",
    "elma_suyu": "Meyve Suyu",
    "kizilcik_suyu": "Meyve Suyu",
    "nar_suyu": "Meyve Suyu",
    "domates_suyu": "Meyve Suyu",
    "mandalina_suyu": "Meyve Suyu",
    "salgam_suyu": "Meyve Suyu",
    "limonata": "Meyve Suyu",
    "gazoz": "Gazoz",
    "sade_gazoz": "Gazoz",
    "frambuazli_gazoz": "Gazoz",
    "portakalli_gazoz": "Gazoz",
    "mandalinali_gazoz": "Gazoz",
    "ginger_ale": "Gazoz",
    "greyfurt_sodasi": "Gazoz",
    "cilekli_soda": "Gazoz",
    "tonik": "Tonik",
    "pembe_tonik": "Tonik",
    "maden_suyu": "Maden Suyu",
    "soda": "Soda",
    "kola": "Kola & Enerji",
    "enerji_icecegi": "Kola & Enerji",
    "seker_surubu": "Şurup",
    "bal_surubu": "Şurup",
    "agave_surubu": "Şurup",
    "carkifelek_surubu": "Şurup",
    "nar_surubu": "Şurup",
    "visne_surubu": "Şurup",
    "vanilya_surubu": "Şurup",
    "sweet_and_sour": "Şurup",
    "espresso": "Kahve & Çay",
    "turk_kahvesi": "Kahve & Çay",
    "bergamot_cayi": "Kahve & Çay",
    "hibiskus": "Kahve & Çay",
    "soguk_yesil_cay": "Kahve & Çay",
    "kelebek_cayi": "Kahve & Çay",
    "buz": "Su / Buz",
    "su": "Su / Buz",
    "limon_suyu": "Meyve",
    "limon": "Meyve",
    "portakal": "Meyve",
    "mandalina": "Meyve",
    "ananas": "Meyve",
    "greyfurt": "Meyve",
    "lime_suyu": "Meyve",
    "yesil_erik": "Meyve",
    "kavun": "Meyve",
    "cilek": "Meyve",
    "kirmizi_meyveler": "Meyve",
    "kereviz_sapi": "Sebze",
    "salatalik": "Sebze",
    "jalapeno": "Sebze",
    "taze_zencefil": "Sebze",
    "yesil_zeytin": "Sebze",
    "sogan_tursusu": "Sebze",
    "taze_nane": "Ot",
    "taze_feslegen": "Ot",
    "taze_reyhan": "Ot",
    "taze_adacayi": "Ot",
    "dereotu": "Ot",
    "roka": "Ot",
    "tuz": "Baharat",
    "deniz_tuzu": "Baharat",
    "karabiber": "Baharat",
    "cubuk_tarcin": "Baharat",
    "sumak": "Baharat",
    "pul_biber": "Baharat",
    "kakule_karanfil": "Baharat",
    "pudra_sekeri": "Baharat",
    "esmer_seker": "Baharat",
    "worcestershire_sos": "Sos & Süt Ürünleri",
    "tabasco": "Sos & Süt Ürünleri",
    "vegan_kopuk": "Sos & Süt Ürünleri",
    "aquafaba": "Sos & Süt Ürünleri",
    "yumurta_aki": "Sos & Süt Ürünleri",
    "sut": "Sos & Süt Ürünleri",
    "krema": "Sos & Süt Ürünleri",
    "hindistan_cevizi_kremasi": "Sos & Süt Ürünleri",
}

_ITEM_ID_REKEY: dict[str, str] = {
    "inv-gin-beefeater-pink": "pembe_cin",
    "inv-gin-malfy-rosa": "pembe_cin",
    "inv-gin-bramble": "pembe_cin",
    "inv-gin-whitley-rhubarb": "pembe_cin",
    "inv-gin-malfy-limone": "narenciye_cin",
    "inv-gin-malfy-arancia": "narenciye_cin",
    "inv-gin-bombay-citron": "narenciye_cin",
    "inv-gin-beefeater-orange": "narenciye_cin",
    "inv-gin-tanqueray-sevilla": "narenciye_cin",
    "inv-gin-tanqueray-rangpur": "narenciye_cin",
    "inv-gin-ukiyo-yuzu": "narenciye_cin",
    "inv-vodka-absolut-pears": "armutlu_votka",
    "inv-vodka-grey-goose-poire": "armutlu_votka",
    "inv-vodka-absolut-raspberri": "ahududulu_votka",
    "inv-vodka-ciroc-redberry": "ahududulu_votka",
    "inv-vodka-absolut-citron": "narenciye_votka",
    "inv-vodka-absolut-lime": "narenciye_votka",
    "inv-vodka-absolut-mandrin": "narenciye_votka",
    "inv-vodka-absolut-grapefruit": "narenciye_votka",
    "inv-vodka-grey-goose-orange": "narenciye_votka",
    "inv-vodka-absolut-vanilia": "vanilyali_votka",
    "inv-vodka-absolut-apeach": "meyveli_votka",
    "inv-vodka-absolut-watermelon": "meyveli_votka",
    "inv-vodka-ciroc-pineapple": "meyveli_votka",
    "inv-vodka-absolut-peppar": "biberli_votka",
}

_LEGACY_CATEGORIES = {"Taze & Mikser", "Tekila & Rom", "Diğer", "Bira & Diğer", "Köpüklü & Şarap"}
_GENERIC_BRAND_EXACT = {
    "sprite / 7up",
    "7up / sprite",
    "7/up - sprite",
    "klasik kola",
    "taze demet",
    "taze sıkım",
    "taze sıkım portakal",
    "taze sıkım greyfurt",
    "doğal maden suyu",
    "küp buz",
    "generic craft vodka",
    "classic grain vodka",
    "london dry gin",
    "botanical gin",
    "highlands blanco",
    "amber dark rum",
    "coconut rum liqueur",
    "triple distilled irish",
    "passion fruit liqueur",
    "amalfi limoncello",
    "extra dry prosecco",
    "agave şurubu",
    "ev yapımı bal şurubu (1:1)",
}
_PCT100_RE = re.compile(r"^%100\s+", re.IGNORECASE)
_FRESH_PREFIX_RE = re.compile(r"^taze\s+sıkım\s+", re.IGNORECASE)


def _clean_inventory_item_dict(raw_item: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    item = dict(raw_item)
    changed = False
    key = str(item.get("ingredient_key") or "").strip().lower()
    if item.get("ingredient_key") != key:
        item["ingredient_key"] = key
        changed = True

    item_id = str(item.get("id") or "")
    if item_id in _ITEM_ID_REKEY:
        new_key = _ITEM_ID_REKEY[item_id]
        if key != new_key:
            key = new_key
            item["ingredient_key"] = new_key
            changed = True
    name = str(item.get("name") or "").strip()
    brand = str(item.get("brand") or "").strip()
    cat = str(item.get("category") or "Diğer").strip()
    track_mode = str(item.get("track_mode") or "level")
    abv = float(item.get("abv") or 0.0)
    is_non_alc = track_mode == "count" or abv == 0.0

    orig_name, orig_brand, orig_cat = name, brand, cat

    # Specific requested renames
    if key == "gazoz" and (
        "sprite" in brand.lower()
        or "7up" in brand.lower()
        or "sprite" in name.lower()
        or "7up" in name.lower()
    ):
        name = "Limonlu Gazoz"
        if brand.lower() in _GENERIC_BRAND_EXACT or "sprite" in brand.lower() or "7up" in brand.lower():
            brand = ""
    elif key == "kola":
        if name.lower() == "klasik kola":
            name = "Kola"
        if brand.lower() == "klasik kola":
            brand = ""
    elif key == "taze_nane":
        if name.lower() == "taze demet":
            name = "Taze Nane"
        if brand.lower() == "taze demet":
            brand = ""
    elif key == "limon_suyu":
        if name.lower() in ("taze limon", "taze sıkım limon"):
            name = "Limon"
        if brand.lower() in ("taze sıkım", "taze limon"):
            brand = ""
    elif key == "portakal_suyu" and brand.lower() in ("taze sıkım", "taze sıkım portakal"):
        brand = ""
    elif key == "greyfurt_suyu" and brand.lower() in ("taze sıkım", "taze sıkım greyfurt"):
        brand = ""
    elif key == "soda" and item_id == "mix-soda" and brand.lower() == "doğal maden suyu":
        brand = ""
    elif key == "buz" and brand.lower() == "küp buz":
        brand = ""
    elif key == "seker_surubu" and re.sub(r"\s*/\s*", "/", name.lower()) in ("şeker/agave şurubu", "agave/şeker şurubu"):
        name = "Şeker Şurubu (1:1)"
        if brand.lower() in ("agave şurubu", "şeker / agave şurubu", "agave / şeker şurubu") or re.sub(r"\s*/\s*", "/", brand.lower()) in ("şeker/agave şurubu", "agave/şeker şurubu"):
            brand = ""
        notes = str(item.get("notes") or "")
        if not notes or "agave" in notes.lower():
            item["notes"] = "Eşit oranda şeker ve su (klasik)"
            changed = True
    elif key == "bal_surubu" and name.lower() == "doğal bal şurubu":
        name = "Bal Şurubu (1:1)"
        if brand.lower() == "ev yapımı bal şurubu (1:1)":
            brand = ""
    elif item_id == "inv-beer-carlsberg" and re.sub(r"\s*/\s*", "/", brand.lower()) == "carlsberg/heineken":
        brand = "Carlsberg"
        name = "Danimarka Pilsner / Lager Bira"
        item["abv"] = 5.0
        item["notes"] = "Türk Tuborg · gevrek, dengeli şerbetçiotu profili"
        changed = True
    elif item_id == "inv-beer-wheat" and re.sub(r"\s*/\s*", "/", brand.lower()) == "weihenstephaner/erdinger":
        brand = "Weihenstephaner Hefeweissbier"
        name = "Alman Buğday Birası (Weissbier)"
        item["abv"] = 5.4
        item["notes"] = "Türk Tuborg ithal · olgun muz, karanfil ve kremsi köpük"
        changed = True
    elif key == "seker_surubu" and "1:2" in name:
        name = name.replace("1:2", "2:1")
        changed = True
    elif item_id == "inv-raki-yeni-giz" and float(item.get("abv") or 0) == 45.0:
        item["abv"] = 68.0
        notes = str(item.get("notes") or "")
        if not notes or notes == "Sınırlı üretim, meşe ve baharat katmanlı":
            item["notes"] = "Sınırlı üretim %68 ABV kraft rakı · meşe fıçı dinlendirmeli (1:2 suyla önerilir)"
        changed = True
    elif item_id == "inv-vodka-absolut-peppar" and float(item.get("abv") or 0) == 40.0:
        item["abv"] = 38.0
        changed = True
    elif item_id == "inv-beer-melleruds" and float(item.get("abv") or 0) == 4.5:
        item["abv"] = 4.2
        changed = True
    elif item_id == "inv-beer-tuborg-smooth" and float(item.get("abv") or 0) == 4.6:
        item["abv"] = 4.5
        changed = True
    elif key == "kahlua" and float(item.get("abv") or 0) == 20.0:
        item["abv"] = 16.0
        notes = str(item.get("notes") or "")
        if notes == "Espresso Martini ve White Russian":
            item["notes"] = "Espresso Martini ve White Russian · Avrupa/TR şişeleri %16 ABV"
        changed = True
    elif brand.lower() == "kraken black spiced" and key == "koyu_rom":
        key = "baharatli_rom"
        item["ingredient_key"] = "baharatli_rom"
        name = "Baharatlı Koyu Rom (Black Spiced)"
        changed = True
    elif item_id == "inv-beer-belfast" and name == "Yumuşak İçimli Lager":
        name = "İrlanda Stili Lager"
        changed = True

    # Strip %100 and "Taze Sıkım" ONLY on non-alcoholic/count items (preserve %100 Agave tequila)
    if is_non_alc:
        name = _PCT100_RE.sub("", name).strip()
        brand = _PCT100_RE.sub("", brand).strip()
        name = _FRESH_PREFIX_RE.sub("", name).strip()
        brand = _FRESH_PREFIX_RE.sub("", brand).strip()
        if brand.lower() == "taze sıkım":
            brand = ""

    # Clear generic placeholder brands from old seed data
    if brand.lower() in _GENERIC_BRAND_EXACT:
        brand = ""

    # Clear redundant brand when it equals name
    if brand and brand.lower() == name.lower():
        brand = ""

    # Map legacy category names to new taxonomy
    mapped_cat = KEY_TO_CATEGORY.get(key)
    if mapped_cat and (cat in _LEGACY_CATEGORIES or not cat):
        cat = mapped_cat
    elif key == "limon_suyu" and cat in ("Taze & Mikser", "Meyve Suyu"):
        cat = "Meyve"

    if name != orig_name:
        item["name"] = name
        changed = True
    if brand != orig_brand:
        item["brand"] = brand
        changed = True
    if cat != orig_cat:
        item["category"] = cat
        changed = True

    return item, changed


def migrate_inventory_list(
    existing_raw: list[dict[str, Any]],
    seed_raw: list[dict[str, Any]],
    append_missing: bool = True,
    deleted_seed_ids: set[str] | None = None,
) -> tuple[list[dict[str, Any]], bool]:
    changed = False
    migrated: list[dict[str, Any]] = []
    existing_ids: set[str] = set()
    existing_keys: set[str] = set()
    existing_key_brands: set[tuple[str, str]] = set()
    has_rich_sugar = False
    sugar_11_idx: int | None = None
    _status_rank = {"Bitti": 0, "Dipte": 1, "Yarım": 2, "Dolu": 3}

    for raw in existing_raw:
        if not isinstance(raw, dict):
            continue
        cleaned, item_changed = _clean_inventory_item_dict(raw)
        iid = str(cleaned.get("id") or "")
        ikey = str(cleaned.get("ingredient_key") or "").lower()
        cname = str(cleaned.get("name") or "").strip()
        cbrand = str(cleaned.get("brand") or "").strip()

        # Drop legacy generic combined wine placeholders (preserve custom user-named wine bottles)
        cname_norm = re.sub(r"\s*/\s*", "/", cname.lower())
        cbrand_norm = re.sub(r"\s*/\s*", "/", cbrand.lower())
        if ikey == "sarap" and (
            iid in {"inv-wine", "nh-wine"}
            or cname_norm in {"kırmızı/beyaz şarap", "şarap", "çeşitli şaraplar"}
            or cbrand_norm in {"kırmızı/beyaz şarap", "çeşitli şaraplar"}
        ):
            changed = True
            continue

        # Deduplicate 1:1 sugar syrup (e.g. legacy nh-mix-agave cleaned alongside mix-sugar-syrup)
        is_sugar_11 = (
            ikey == "seker_surubu"
            and "1:2" not in f"{cname} {cbrand}"
            and "2:1" not in f"{cname} {cbrand}"
            and (iid in {"mix-sugar-syrup", "nh-mix-agave"} or cname.lower() == "şeker şurubu (1:1)")
        )
        if is_sugar_11:
            if sugar_11_idx is not None:
                target = migrated[sugar_11_idx]
                if iid == "mix-sugar-syrup" and target.get("id") != "mix-sugar-syrup":
                    existing_ids.discard(str(target.get("id") or ""))
                    target["id"] = "mix-sugar-syrup"
                    existing_ids.add("mix-sugar-syrup")
                t_qty = int(target.get("quantity") or 0)
                c_qty = int(cleaned.get("quantity") or 0)
                if c_qty > t_qty:
                    target["quantity"] = c_qty
                t_st = str(target.get("status") or "Bitti")
                c_st = str(cleaned.get("status") or "Bitti")
                if _status_rank.get(c_st, 0) > _status_rank.get(t_st, 0):
                    target["status"] = c_st
                if not str(target.get("personal_note") or "").strip() and str(cleaned.get("personal_note") or "").strip():
                    target["personal_note"] = cleaned["personal_note"]
                if target.get("rebuy_flag", "none") == "none" and cleaned.get("rebuy_flag", "none") != "none":
                    target["rebuy_flag"] = cleaned["rebuy_flag"]
                changed = True
                continue
            sugar_11_idx = len(migrated)

        if item_changed:
            changed = True
        migrated.append(cleaned)
        brand_or_name = (cbrand or cname).lower()
        if iid:
            existing_ids.add(iid)
        if ikey:
            existing_keys.add(ikey)
            if brand_or_name:
                existing_key_brands.add((ikey, brand_or_name))
        if ikey == "seker_surubu" and ("1:2" in f"{cname} {cbrand}" or "2:1" in f"{cname} {cbrand}"):
            has_rich_sugar = True

    if append_missing:
        for seed_item in seed_raw:
            if not isinstance(seed_item, dict):
                continue
            sid = str(seed_item.get("id") or "")
            skey = str(seed_item.get("ingredient_key") or "").lower()
            sbrand_or_name = (
                str(seed_item.get("brand") or "").strip()
                or str(seed_item.get("name") or "").strip()
            ).lower()
            if sid and sid in existing_ids:
                continue
            if sid and deleted_seed_ids and sid in deleted_seed_ids:
                continue
            # Special case: allow adding 2:1 rich sugar syrup even when 1:1 already exists
            if sid == "mix-sugar-syrup-rich":
                if has_rich_sugar:
                    continue
                new_item = dict(seed_item)
                new_item["status"] = "Bitti"
                new_item["quantity"] = 0
                migrated.append(new_item)
                existing_ids.add(sid)
                has_rich_sugar = True
                changed = True
                continue
            # For spirits (track_mode == "level"), allow multiple distinct brands per ingredient_key
            if seed_item.get("track_mode") == "level":
                if skey and sbrand_or_name and (skey, sbrand_or_name) in existing_key_brands:
                    continue
            else:
                # For count-tracked mixers/other, skip duplicates by ingredient_key
                if skey and skey in existing_keys:
                    continue
            new_item = dict(seed_item)
            if new_item.get("track_mode") == "count":
                new_item["status"] = "Bitti"
                new_item["quantity"] = 0
            else:
                new_item["status"] = "Bitti"
                new_item["quantity"] = None
            migrated.append(new_item)
            if sid:
                existing_ids.add(sid)
            if skey:
                existing_keys.add(skey)
                if sbrand_or_name:
                    existing_key_brands.add((skey, sbrand_or_name))
            changed = True

    return migrated, changed


class DataStore:
    """Async-safe JSON file store with atomic writes, seed initialization, and mtime+size caching."""

    def __init__(self, data_dir: Path, seed_dir: Path) -> None:
        self.data_dir = data_dir
        self.seed_dir = seed_dir
        self.uploads_dir = data_dir / "uploads"
        self.backups_dir = data_dir / "backups"
        self.quarantine_dir = data_dir / "quarantine"
        self.en_seed_dir = seed_dir / "i18n_en"
        self._lock = asyncio.Lock()
        self._knowledge_cache: tuple[tuple[int, int], dict[str, Any]] | None = None
        self._en_content_cache: tuple[tuple[tuple[int, int] | None, ...], dict[str, Any]] | None = None
        self._en_knowledge_cache: tuple[tuple[tuple[int, int] | None, ...], dict[str, Any]] | None = None
        self._file_caches: dict[str, tuple[tuple[int, int], Any]] = {}
        self._versions: dict[str, int] = {}

    def _is_under_data_dir(self, path: Path) -> bool:
        try:
            return path.resolve().is_relative_to(self.data_dir.resolve())
        except OSError:
            return False

    @staticmethod
    def _prune_old_files(directory: Path, pattern: str, keep: int) -> None:
        if keep < 0 or not directory.is_dir():
            return
        candidates: list[tuple[int, str, Path]] = []
        for entry in directory.glob(pattern):
            if not entry.is_file():
                continue
            try:
                st = entry.stat()
                candidates.append((st.st_mtime_ns, entry.name, entry))
            except OSError:
                continue
        candidates.sort(key=lambda item: (item[0], item[1]), reverse=True)
        for _, _, old_path in candidates[keep:]:
            try:
                old_path.unlink(missing_ok=True)
            except OSError:
                pass

    @staticmethod
    def _stat_sig(path: Path) -> tuple[int, int] | None:
        try:
            st = path.stat()
            return (st.st_mtime_ns, st.st_size)
        except OSError:
            return None

    def get_file_signature(self, filename: str) -> tuple[int, int, int]:
        sig = self._stat_sig(self.data_dir / filename)
        ver = self._versions.get(filename, 0)
        return (sig[0], sig[1], ver) if sig is not None else (0, 0, ver)

    def _en_files_sig(self, filenames: tuple[str, ...]) -> tuple[tuple[int, int] | None, ...]:
        return tuple(self._stat_sig(self.en_seed_dir / name) for name in filenames)

    def get_en_content_etag(self) -> str:
        sig = self._en_files_sig(("recipes.json", "inventory.json", "ingredients.json"))
        parts = [f"{s[0]}-{s[1]}" if s is not None else "0" for s in sig]
        return f'"en-{"_".join(parts)}"'

    def get_knowledge_etag(self, lang: str = "tr") -> str:
        sig = self._stat_sig(self.seed_dir / "knowledge.json")
        if lang == "en":
            en_sig = self._en_files_sig(("knowledge_guides.json", "tasting_profiles.json"))
            parts = [f"{sig[0]}-{sig[1]}" if sig is not None else "0"]
            parts.extend(f"{s[0]}-{s[1]}" if s is not None else "0" for s in en_sig)
            return f'"en-{"_".join(parts)}"'
        if sig is None:
            return '"empty"'
        return f'"{sig[0]}-{sig[1]}"'

    def _get_cached_model(self, filename: str, loader: Any, copy_fn: Any) -> Any:
        path = self.data_dir / filename
        sig = self._stat_sig(path)
        cached = self._file_caches.get(filename)
        if sig is not None and cached is not None and cached[0] == sig:
            return copy_fn(cached[1])
        data = loader(path)
        new_sig = self._stat_sig(path)
        if new_sig is not None:
            self._file_caches[filename] = (new_sig, copy_fn(data))
            self._versions[filename] = self._versions.get(filename, 0) + 1
        else:
            self._file_caches.pop(filename, None)
        return data

    def _store_cached_model(self, filename: str, value: Any, copy_fn: Any) -> None:
        path = self.data_dir / filename
        sig = self._stat_sig(path)
        self._versions[filename] = self._versions.get(filename, 0) + 1
        if sig is not None:
            self._file_caches[filename] = (sig, copy_fn(value))
        else:
            self._file_caches.pop(filename, None)

    def _meta_path(self) -> Path:
        return self.data_dir / ".baros_meta.json"

    def _read_meta(self) -> dict[str, Any]:
        raw = self._read_json(self._meta_path(), {})
        return raw if isinstance(raw, dict) else {}

    def _save_meta(self, meta: dict[str, Any]) -> None:
        self._write_json_atomic(self._meta_path(), meta)

    def ensure_initialized(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.uploads_dir.mkdir(parents=True, exist_ok=True)

        inv_target = self.data_dir / "inventory.json"
        inv_is_fresh = not inv_target.exists()

        for filename in ("inventory.json", "recipes.json", "profile.json", "menu.json"):
            target = self.data_dir / filename
            seed = self.seed_dir / filename
            if not target.exists() and seed.is_file():
                shutil.copy2(seed, target)

        self._sync_seed_recipes()
        self._ensure_inventory_migration(inv_is_fresh)

        orders_file = self.data_dir / "orders.json"
        if not orders_file.exists():
            self._write_json_atomic(orders_file, [])

        shopping_file = self.data_dir / "shopping.json"
        if not shopping_file.exists():
            self._write_json_atomic(shopping_file, [])

        self._file_caches.clear()
        self.prune_expired_orders()

    def _deleted_seed_ids(self, field: str) -> set[str]:
        raw = self._read_json(self.data_dir / "profile.json", {})
        if not isinstance(raw, dict):
            return set()
        values = raw.get(field)
        if not isinstance(values, list):
            return set()
        return {str(v).strip() for v in values if isinstance(v, str) and v.strip()}

    def get_seed_recipe_ids(self) -> set[str]:
        seed_raw = self._read_json(self.seed_dir / "recipes.json", [])
        if not isinstance(seed_raw, list):
            return set()
        return {
            r["id"]
            for r in seed_raw
            if isinstance(r, dict) and isinstance(r.get("id"), str) and r["id"]
        }

    def get_seed_inventory_ids(self) -> set[str]:
        seed_raw = self._read_json(self.seed_dir / "inventory.json", [])
        if not isinstance(seed_raw, list):
            return set()
        return {
            it["id"]
            for it in seed_raw
            if isinstance(it, dict) and isinstance(it.get("id"), str) and it["id"]
        }

    def _ensure_inventory_migration(self, is_fresh: bool) -> None:
        meta = self._read_meta()
        if meta.get("inventory_migration") == INVENTORY_MIGRATION_VERSION:
            return
        if is_fresh:
            meta["inventory_migration"] = INVENTORY_MIGRATION_VERSION
            self._save_meta(meta)
            return

        target = self.data_dir / "inventory.json"
        seed = self.seed_dir / "inventory.json"
        existing_raw = self._read_json(target, None)
        seed_raw = self._read_json(seed, None)
        if isinstance(existing_raw, list) and isinstance(seed_raw, list):
            deleted_inv_ids = self._deleted_seed_ids("deleted_seed_inventory_ids")
            migrated, changed = migrate_inventory_list(
                existing_raw,
                seed_raw,
                append_missing=True,
                deleted_seed_ids=deleted_inv_ids,
            )
            if changed:
                self._write_json_atomic(target, migrated)
        meta["inventory_migration"] = INVENTORY_MIGRATION_VERSION
        self._save_meta(meta)

    def migrate_inventory_items(self, items: list[InventoryItem]) -> list[InventoryItem]:
        seed_raw = self._read_json(self.seed_dir / "inventory.json", [])
        raw_list = [i.model_dump() for i in items]
        migrated, _ = migrate_inventory_list(
            raw_list,
            seed_raw if isinstance(seed_raw, list) else [],
            append_missing=False,
        )
        return [InventoryItem.model_validate(x) for x in migrated]

    def _sync_seed_recipes(self) -> None:
        target = self.data_dir / "recipes.json"
        seed = self.seed_dir / "recipes.json"
        if not target.is_file() or not seed.is_file():
            return
        existing_raw = self._read_json(target, None)
        seed_raw = self._read_json(seed, None)
        if not isinstance(existing_raw, list) or not isinstance(seed_raw, list):
            return

        valid_styles = {"Klasik", "İmza", "Deneysel"}
        deleted_rec_ids = self._deleted_seed_ids("deleted_seed_recipe_ids")
        seed_by_id = {
            r["id"]: r
            for r in seed_raw
            if isinstance(r, dict) and isinstance(r.get("id"), str)
        }
        existing_ids: set[str] = set()
        changed = False

        for rec in existing_raw:
            if not isinstance(rec, dict):
                continue
            rid = rec.get("id")
            if isinstance(rid, str):
                existing_ids.add(rid)
            seed_match = seed_by_id.get(rid) if isinstance(rid, str) else None
            if rec.get("style") not in valid_styles:
                if seed_match and seed_match.get("style") in valid_styles:
                    rec["style"] = seed_match["style"]
                elif rec.get("source") == "ai":
                    rec["style"] = "Deneysel"
                else:
                    rec["style"] = "İmza"
                changed = True
            if seed_match:
                for field in ("ice_note", "garnish", "story", "pairing"):
                    if not rec.get(field) and seed_match.get(field):
                        rec[field] = seed_match[field]
                        changed = True
                if rec.get("source", "seed") == "seed":
                    seed_vis = seed_match.get("visual") or {}
                    new_glass = seed_vis.get("glass")
                    if new_glass in {"raki", "beer", "mug", "shot", "tiki"}:
                        if not isinstance(rec.get("visual"), dict):
                            rec["visual"] = dict(seed_vis)
                            rec["glass"] = seed_match.get("glass", rec.get("glass", ""))
                            changed = True
                        elif rec["visual"].get("glass") != new_glass:
                            rec["visual"]["glass"] = new_glass
                            rec["glass"] = seed_match.get("glass", rec.get("glass", ""))
                            changed = True
                    if rid == "pink-suzy":
                        ing_keys = {
                            str(i.get("ingredient_key") or "").lower()
                            for i in (rec.get("ingredients") or [])
                            if isinstance(i, dict)
                        }
                        if "cin" in ing_keys and "pembe_cin" not in ing_keys:
                            rec["ingredients"] = list(seed_match.get("ingredients") or [])
                            rec["visual"] = dict(seed_vis)
                            rec["garnish"] = seed_match.get("garnish", rec.get("garnish", ""))
                            rec["adaptation_note"] = seed_match.get("adaptation_note", rec.get("adaptation_note", ""))
                            changed = True
                    seed_taste = seed_match.get("taste")
                    if isinstance(seed_taste, dict) and rec.get("taste") != seed_taste:
                        rec["taste"] = dict(seed_taste)
                        changed = True
                    seed_tags = seed_match.get("tags")
                    if isinstance(seed_tags, list) and rec.get("tags") != seed_tags:
                        rec["tags"] = list(seed_tags)
                        changed = True
                    if rid in {
                        "pine-colada-coffee",
                        "coastal-highball",
                        "spicy-peach-fizz",
                        "becherovka-tonic",
                        "tommys-margarita",
                        "palazzo-jungle",
                        "pink-daiquiri",
                        "dr-funk",
                        "gin-fizz",
                        "pink-suzy",
                        "limoncello-french-75",
                        "around-the-world",
                        "artillery",
                        "abbey",
                        "peach-bellini",
                        "jager-bomb",
                        "irish-car-bomb",
                    }:
                        for field in (
                            "name",
                            "category",
                            "style",
                            "glass",
                            "description",
                            "instructions",
                            "adaptation_note",
                            "story",
                        ):
                            sval = seed_match.get(field)
                            if sval is not None and rec.get(field) != sval:
                                rec[field] = sval
                                changed = True
                        if isinstance(seed_vis, dict) and seed_vis and rec.get("visual") != seed_vis:
                            rec["visual"] = dict(seed_vis)
                            changed = True
                        seed_ings = seed_match.get("ingredients")
                        if isinstance(seed_ings, list) and rec.get("ingredients") != seed_ings:
                            rec["ingredients"] = [dict(i) if isinstance(i, dict) else i for i in seed_ings]
                            changed = True
                    if isinstance(rec.get("ingredients"), list):
                        for ing in rec["ingredients"]:
                            if not isinstance(ing, dict):
                                continue
                            if str(ing.get("ingredient_key") or "").lower() == "seker_surubu":
                                inm = re.sub(r"\s*/\s*", "/", str(ing.get("name") or "").strip().lower())
                                if inm in ("şeker/agave şurubu", "agave/şeker şurubu"):
                                    ing["name"] = "Şeker Şurubu (1:1)"
                                    changed = True

        for seed_rec in seed_raw:
            if not isinstance(seed_rec, dict):
                continue
            rid = seed_rec.get("id")
            if isinstance(rid, str) and rid not in existing_ids and rid not in deleted_rec_ids:
                existing_raw.append(dict(seed_rec))
                existing_ids.add(rid)
                changed = True

        if changed:
            self._write_json_atomic(target, existing_raw)

    def get_seed_recipe(self, recipe_id: str) -> Recipe | None:
        seed = self.seed_dir / "recipes.json"
        if not seed.is_file():
            return None
        seed_raw = self._read_json(seed, [])
        if not isinstance(seed_raw, list):
            return None
        for rec in seed_raw:
            if isinstance(rec, dict) and rec.get("id") == recipe_id:
                return Recipe.model_validate(rec)
        return None

    def get_seed_recipes(self) -> list[Recipe]:
        seed = self.seed_dir / "recipes.json"
        if not seed.is_file():
            return []
        seed_raw = self._read_json(seed, [])
        if not isinstance(seed_raw, list):
            return []
        return [Recipe.model_validate(rec) for rec in seed_raw if isinstance(rec, dict)]

    def get_seed_menu(self) -> MenuConfig:
        seed = self.seed_dir / "menu.json"
        if not seed.is_file():
            return MenuConfig()
        seed_raw = self._read_json(seed, {})
        if not isinstance(seed_raw, dict):
            return MenuConfig()
        return MenuConfig.model_validate(seed_raw)

    def _quarantine_file(self, path: Path, reason: str) -> Path | None:
        if not self._is_under_data_dir(path) or not path.is_file():
            return None
        try:
            self.quarantine_dir.mkdir(parents=True, exist_ok=True)
            stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
            dest = self.quarantine_dir / f"{path.name}.corrupt-{stamp}-{uuid.uuid4().hex[:4]}"
            os.replace(path, dest)
            self._prune_old_files(self.quarantine_dir, "*.corrupt-*", MAX_QUARANTINE_FILES)
            logger.warning("Quarantined corrupt file %s -> %s (%s)", path.name, dest.name, reason)
            return dest
        except OSError as err:
            logger.error("Failed to quarantine corrupt file %s: %s", path.name, err)
            return None

    def _restore_from_bak(self, path: Path, validator: Callable[[Any], Any]) -> tuple[bool, Any]:
        bak_path = path.with_name(f"{path.name}.bak")
        if not bak_path.is_file():
            return False, None
        try:
            bak_bytes = bak_path.read_bytes()
            raw = json.loads(bak_bytes.decode("utf-8"))
            validated = validator(raw)
            self._write_bytes_atomic(path, bak_bytes)
            logger.warning("Recovered %s from %s", path.name, bak_path.name)
            return True, validated
        except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValidationError, TypeError, ValueError) as err:
            logger.error("Failed to recover %s from %s: %s", path.name, bak_path.name, err)
            return False, None

    def _read_json(self, path: Path, default: Any) -> Any:
        if not path.is_file():
            return default
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as err:
            if self._is_under_data_dir(path):
                self._quarantine_file(path, str(err))
                ok, recovered = self._restore_from_bak(path, lambda raw: raw)
                if ok:
                    return recovered
                logger.error("No valid backup available for %s; returning default", path.name)
            return default
        except OSError:
            return default

    def _load_validated_json(
        self,
        path: Path,
        validator: Callable[[Any], Any],
        default_factory: Callable[[], Any],
    ) -> Any:
        if not path.is_file():
            return default_factory()
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            return validator(raw)
        except (UnicodeDecodeError, json.JSONDecodeError, ValidationError, TypeError, ValueError) as err:
            if self._is_under_data_dir(path):
                self._quarantine_file(path, str(err))
                ok, recovered = self._restore_from_bak(path, validator)
                if ok:
                    return recovered
                logger.error("No valid backup available for %s; returning default", path.name)
            return default_factory()
        except OSError:
            return default_factory()

    @staticmethod
    def _write_bytes_atomic(path: Path, data: bytes) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(
            dir=str(path.parent),
            prefix=f".{path.name}.",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(data)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, path)
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise

    @staticmethod
    def _write_json_atomic(path: Path, payload: Any, *, write_bak: bool = True) -> None:
        encoded = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
        if write_bak and path.is_file() and not path.name.endswith(".bak"):
            try:
                existing_bytes = path.read_bytes()
                json.loads(existing_bytes.decode("utf-8"))
            except (OSError, UnicodeDecodeError, json.JSONDecodeError):
                pass
            else:
                try:
                    DataStore._write_bytes_atomic(path.with_name(f"{path.name}.bak"), existing_bytes)
                except OSError as err:
                    logger.warning("Failed to update backup %s.bak: %s", path.name, err)
        DataStore._write_bytes_atomic(path, encoded)

    @property
    def lock(self) -> asyncio.Lock:
        return self._lock

    @staticmethod
    def _copy_list(items: list[Any], deep: bool = False) -> list[Any]:
        return [item.model_copy(deep=deep) for item in items]

    def get_inventory(self) -> list[InventoryItem]:
        def _validate(raw: Any) -> list[InventoryItem]:
            if not isinstance(raw, list):
                raise ValueError("inventory.json must be a JSON array")
            return [InventoryItem.model_validate(item) for item in raw]

        return self._get_cached_model(
            "inventory.json",
            lambda p: self._load_validated_json(p, _validate, list),
            lambda items: self._copy_list(items, deep=False),
        )

    def save_inventory(self, items: list[InventoryItem]) -> None:
        self._write_json_atomic(
            self.data_dir / "inventory.json",
            [item.model_dump() for item in items],
        )
        self._store_cached_model("inventory.json", items, lambda xs: self._copy_list(xs, deep=False))

    def get_recipes(self) -> list[Recipe]:
        def _validate(raw: Any) -> list[Recipe]:
            if not isinstance(raw, list):
                raise ValueError("recipes.json must be a JSON array")
            return [Recipe.model_validate(item) for item in raw]

        return self._get_cached_model(
            "recipes.json",
            lambda p: self._load_validated_json(p, _validate, list),
            lambda items: self._copy_list(items, deep=True),
        )

    def save_recipes(self, recipes: list[Recipe]) -> None:
        self._write_json_atomic(
            self.data_dir / "recipes.json",
            [recipe.model_dump() for recipe in recipes],
        )
        self._store_cached_model("recipes.json", recipes, lambda xs: self._copy_list(xs, deep=True))

    def get_profile(self) -> ProfileSettings:
        def _validate(raw: Any) -> ProfileSettings:
            if not isinstance(raw, dict):
                raise ValueError("profile.json must be a JSON object")
            return ProfileSettings.model_validate(raw)

        return self._get_cached_model(
            "profile.json",
            lambda p: self._load_validated_json(p, _validate, ProfileSettings),
            lambda prof: prof.model_copy(deep=True),
        )

    def save_profile(self, profile: ProfileSettings) -> None:
        self._write_json_atomic(self.data_dir / "profile.json", profile.model_dump())
        self._store_cached_model("profile.json", profile, lambda p: p.model_copy(deep=True))

    def get_menu(self) -> MenuConfig:
        def _validate(raw: Any) -> MenuConfig:
            if not isinstance(raw, dict):
                raise ValueError("menu.json must be a JSON object")
            return MenuConfig.model_validate(raw)

        return self._get_cached_model(
            "menu.json",
            lambda p: self._load_validated_json(p, _validate, MenuConfig),
            lambda m: m.model_copy(deep=True),
        )

    def save_menu(self, menu: MenuConfig) -> None:
        self._write_json_atomic(self.data_dir / "menu.json", menu.model_dump())
        self._store_cached_model("menu.json", menu, lambda m: m.model_copy(deep=True))

    def get_menu_presets(self) -> list[MenuPreset]:
        def _validate(raw: Any) -> list[MenuPreset]:
            if not isinstance(raw, list):
                raise ValueError("menu_presets.json must be a JSON array")
            return [MenuPreset.model_validate(item) for item in raw]

        return self._get_cached_model(
            "menu_presets.json",
            lambda p: self._load_validated_json(p, _validate, list),
            lambda items: self._copy_list(items, deep=True),
        )

    def save_menu_presets(self, presets: list[MenuPreset]) -> None:
        self._write_json_atomic(
            self.data_dir / "menu_presets.json",
            [preset.model_dump() for preset in presets],
        )
        self._store_cached_model("menu_presets.json", presets, lambda xs: self._copy_list(xs, deep=True))

    def get_orders(self) -> list[GuestOrder]:
        def _validate(raw: Any) -> list[GuestOrder]:
            if not isinstance(raw, list):
                raise ValueError("orders.json must be a JSON array")
            return [GuestOrder.model_validate(item) for item in raw]

        return self._get_cached_model(
            "orders.json",
            lambda p: self._load_validated_json(p, _validate, list),
            lambda items: self._copy_list(items, deep=False),
        )

    def save_orders(self, orders: list[GuestOrder]) -> None:
        self._write_json_atomic(
            self.data_dir / "orders.json",
            [order.model_dump() for order in orders],
        )
        self._store_cached_model("orders.json", orders, lambda xs: self._copy_list(xs, deep=False))

    @staticmethod
    def _parse_iso_utc(raw: str) -> datetime | None:
        text = (raw or "").strip()
        if not text:
            return None
        if text.endswith("Z"):
            text = f"{text[:-1]}+00:00"
        try:
            dt = datetime.fromisoformat(text)
        except ValueError:
            return None
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)

    def _effective_retention_days(self, retention_days: int | None) -> int:
        if retention_days is None:
            return int(self.get_profile().order_retention_days)
        return int(retention_days)

    def has_expired_orders(
        self,
        retention_days: int | None = None,
        *,
        now: datetime | None = None,
    ) -> bool:
        days = self._effective_retention_days(retention_days)
        if days <= 0:
            return False
        ref_now = now or datetime.now(timezone.utc)
        cutoff = ref_now - timedelta(days=days)
        for order in self.get_orders():
            created = self._parse_iso_utc(order.created_at)
            if created is not None and created < cutoff:
                return True
        return False

    def prune_expired_orders(
        self,
        retention_days: int | None = None,
        *,
        now: datetime | None = None,
    ) -> int:
        days = self._effective_retention_days(retention_days)
        if days <= 0:
            return 0
        ref_now = now or datetime.now(timezone.utc)
        cutoff = ref_now - timedelta(days=days)
        orders = self.get_orders()
        kept: list[GuestOrder] = []
        for order in orders:
            created = self._parse_iso_utc(order.created_at)
            if created is not None and created < cutoff:
                continue
            kept.append(order)
        removed = len(orders) - len(kept)
        if removed > 0:
            self.save_orders(kept)
        return removed

    def get_shopping(self) -> list[ShoppingItem]:
        def _validate(raw: Any) -> list[ShoppingItem]:
            if not isinstance(raw, list):
                raise ValueError("shopping.json must be a JSON array")
            return [ShoppingItem.model_validate(item) for item in raw]

        return self._get_cached_model(
            "shopping.json",
            lambda p: self._load_validated_json(p, _validate, list),
            lambda items: self._copy_list(items, deep=False),
        )

    def save_shopping(self, items: list[ShoppingItem]) -> None:
        self._write_json_atomic(
            self.data_dir / "shopping.json",
            [item.model_dump() for item in items],
        )
        self._store_cached_model("shopping.json", items, lambda xs: self._copy_list(xs, deep=False))

    def get_knowledge(self) -> dict[str, Any]:
        path = self.seed_dir / "knowledge.json"
        sig = self._stat_sig(path)
        if sig is None:
            return {}
        if self._knowledge_cache is not None and self._knowledge_cache[0] == sig:
            return self._knowledge_cache[1]
        data = self._read_json(path, {})
        if isinstance(data, dict):
            self._knowledge_cache = (sig, data)
            return data
        return {}

    def _read_seed_dict(self, path: Path) -> dict[str, Any]:
        if not path.is_file():
            return {}
        raw = self._read_json(path, {})
        return raw if isinstance(raw, dict) else {}

    def get_en_content(self) -> dict[str, Any]:
        filenames = ("recipes.json", "inventory.json", "ingredients.json")
        sig = self._en_files_sig(filenames)
        if self._en_content_cache is not None and self._en_content_cache[0] == sig:
            return self._en_content_cache[1]
        data = {
            "recipes": self._read_seed_dict(self.en_seed_dir / "recipes.json"),
            "inventory": self._read_seed_dict(self.en_seed_dir / "inventory.json"),
            "ingredients": self._read_seed_dict(self.en_seed_dir / "ingredients.json"),
        }
        self._en_content_cache = (sig, data)
        return data

    def get_en_knowledge(self) -> dict[str, Any]:
        base_sig = self._stat_sig(self.seed_dir / "knowledge.json")
        en_sig = self._en_files_sig(("knowledge_guides.json", "tasting_profiles.json"))
        combined_sig = (base_sig, *en_sig)
        if self._en_knowledge_cache is not None and self._en_knowledge_cache[0] == combined_sig:
            return self._en_knowledge_cache[1]

        merged = copy.deepcopy(self.get_knowledge())
        guides_en = self._read_seed_dict(self.en_seed_dir / "knowledge_guides.json")
        for key in (
            "gin_tonic_pairings",
            "tonic_styles",
            "spirits_library",
            "taste_balance",
            "diy_guides",
            "shopping_suggestions",
            "anatolian_mixology",
            "wine_guide",
        ):
            if key in guides_en and guides_en[key]:
                merged[key] = guides_en[key]

        tasting_en = self._read_seed_dict(self.en_seed_dir / "tasting_profiles.json")
        base_tp = merged.get("tasting_profiles")
        if isinstance(base_tp, dict) and tasting_en:
            for bucket in ("by_brand", "by_key"):
                en_bucket = tasting_en.get(bucket)
                base_bucket = base_tp.get(bucket)
                if not isinstance(en_bucket, dict) or not isinstance(base_bucket, dict):
                    continue
                for k, en_entry in en_bucket.items():
                    if k in base_bucket and isinstance(base_bucket[k], dict) and isinstance(en_entry, dict):
                        for field in ("taste_desc", "aroma_notes", "serve_tip"):
                            if en_entry.get(field):
                                base_bucket[k][field] = en_entry[field]

        self._en_knowledge_cache = (combined_sig, merged)
        return merged
