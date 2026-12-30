from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from helpers import SEED_DIR  # isort: skip

from app.engine import evaluate_all_recipes
from app.storage import DataStore


class TestMigrationsAndRules(unittest.TestCase):
    def test_inventory_migration_v110_cleans_labels_preserves_stock_and_is_idempotent(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            legacy_inv = [
                {
                    "id": "inv-vodka-craft",
                    "ingredient_key": "votka",
                    "name": "Nötr Buğday Votkası",
                    "brand": "Absolut",
                    "category": "Votka",
                    "track_mode": "level",
                    "status": "Yarım",
                    "quantity": None,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 40.0,
                    "notes": "Özel not",
                },
                {
                    "id": "inv-tequila-blanco",
                    "ingredient_key": "tekila",
                    "name": "Blanco %100 Agave Tekila",
                    "brand": "Highlands Blanco",
                    "category": "Tekila & Rom",
                    "track_mode": "level",
                    "status": "Dolu",
                    "quantity": None,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 38.0,
                    "notes": "",
                },
                {
                    "id": "mix-lemon-soda",
                    "ingredient_key": "gazoz",
                    "name": "Limonlu Gazoz",
                    "brand": "Sprite / 7up",
                    "category": "Taze & Mikser",
                    "track_mode": "count",
                    "status": "Dolu",
                    "quantity": 5,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 0.0,
                    "notes": "",
                },
                {
                    "id": "mix-cola",
                    "ingredient_key": "kola",
                    "name": "Kola",
                    "brand": "Klasik Kola",
                    "category": "Taze & Mikser",
                    "track_mode": "count",
                    "status": "Dolu",
                    "quantity": 3,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 0.0,
                    "notes": "",
                },
                {
                    "id": "mix-mint",
                    "ingredient_key": "taze_nane",
                    "name": "Taze Nane",
                    "brand": "Taze Demet",
                    "category": "Taze & Mikser",
                    "track_mode": "count",
                    "status": "Dolu",
                    "quantity": 2,
                    "unit": "demet",
                    "low_threshold": 1,
                    "abv": 0.0,
                    "notes": "",
                },
                {
                    "id": "mix-sour-cherry",
                    "ingredient_key": "visne_suyu",
                    "name": "Vişne Suyu",
                    "brand": "%100 Vişne Suyu",
                    "category": "Taze & Mikser",
                    "track_mode": "count",
                    "status": "Dolu",
                    "quantity": 2,
                    "unit": "kutu",
                    "low_threshold": 1,
                    "abv": 0.0,
                    "notes": "",
                },
                {
                    "id": "mix-lemon",
                    "ingredient_key": "limon_suyu",
                    "name": "Taze Limon",
                    "brand": "Taze Sıkım",
                    "category": "Taze & Mikser",
                    "track_mode": "count",
                    "status": "Dolu",
                    "quantity": 6,
                    "unit": "adet",
                    "low_threshold": 1,
                    "abv": 0.0,
                    "notes": "",
                },
                {
                    "id": "mix-sugar-syrup",
                    "ingredient_key": "seker_surubu",
                    "name": "Şeker / Agave Şurubu",
                    "brand": "Agave Şurubu",
                    "category": "Taze & Mikser",
                    "track_mode": "count",
                    "status": "Dolu",
                    "quantity": 2,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 0.0,
                    "notes": "",
                },
                {
                    "id": "inv-guinness",
                    "ingredient_key": "guinness",
                    "name": "Guinness Draught",
                    "brand": "Guinness",
                    "category": "Bira & Diğer",
                    "track_mode": "level",
                    "status": "Dolu",
                    "quantity": None,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 4.2,
                    "notes": "",
                },
                {
                    "id": "inv-legacy-raki",
                    "ingredient_key": "raki",
                    "name": "Göbek Rakısı",
                    "brand": "Klasik",
                    "category": "Bira & Diğer",
                    "track_mode": "level",
                    "status": "Yarım",
                    "quantity": None,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 45.0,
                    "notes": "",
                },
                {
                    "id": "inv-legacy-prosecco",
                    "ingredient_key": "prosecco",
                    "name": "Prosecco DOC",
                    "brand": "Prosecco",
                    "category": "Köpüklü & Şarap",
                    "track_mode": "level",
                    "status": "Yarım",
                    "quantity": None,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 11.0,
                    "notes": "",
                },
                {
                    "id": "inv-legacy-wine",
                    "ingredient_key": "sarap",
                    "name": "Kırmızı Sofra Şarabı",
                    "brand": "Ev Şarabı",
                    "category": "Köpüklü & Şarap",
                    "track_mode": "level",
                    "status": "Dolu",
                    "quantity": None,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 12.5,
                    "notes": "",
                },
            ]
            (tmp_path / "inventory.json").write_text(json.dumps(legacy_inv), encoding="utf-8")

            store = DataStore(tmp_path, SEED_DIR)
            store.ensure_initialized()
            migrated = store.get_inventory()
            by_id = {i.id: i for i in migrated}

            # Custom brand & status preserved, no duplicate Absolut appended
            self.assertEqual(by_id["inv-vodka-craft"].brand, "Absolut")
            self.assertEqual(by_id["inv-vodka-craft"].status, "Yarım")
            self.assertEqual(by_id["inv-vodka-craft"].notes, "Özel not")
            self.assertNotIn("inv-vodka-absolut", by_id)
            # Legacy Bira & Diğer migrated to Bira and Rakı
            self.assertEqual(by_id["inv-guinness"].category, "Bira")
            self.assertEqual(by_id["inv-guinness"].status, "Dolu")
            self.assertEqual(by_id["inv-legacy-raki"].category, "Rakı")
            self.assertEqual(by_id["inv-legacy-raki"].status, "Yarım")
            # Legacy Köpüklü & Şarap migrated to Köpüklü & Vermut and Şarap (Kırmızı)
            self.assertEqual(by_id["inv-legacy-prosecco"].category, "Köpüklü & Vermut")
            self.assertEqual(by_id["inv-legacy-prosecco"].status, "Yarım")
            self.assertEqual(by_id["inv-legacy-wine"].category, "Şarap (Kırmızı)")
            self.assertEqual(by_id["inv-legacy-wine"].status, "Dolu")
            # %100 Agave tequila preserved, category updated
            self.assertEqual(by_id["inv-tequila-blanco"].name, "Blanco %100 Agave Tekila")
            self.assertEqual(by_id["inv-tequila-blanco"].category, "Tekila")
            # Requested label cleanups & preserved quantities
            self.assertEqual(by_id["mix-lemon-soda"].name, "Limonlu Gazoz")
            self.assertEqual(by_id["mix-lemon-soda"].brand, "")
            self.assertEqual(by_id["mix-lemon-soda"].category, "Gazoz")
            self.assertEqual(by_id["mix-lemon-soda"].quantity, 5)
            self.assertEqual(by_id["mix-cola"].brand, "")
            self.assertEqual(by_id["mix-cola"].category, "Kola & Enerji")
            self.assertEqual(by_id["mix-cola"].quantity, 3)
            self.assertEqual(by_id["mix-mint"].brand, "")
            self.assertEqual(by_id["mix-mint"].category, "Ot")
            self.assertEqual(by_id["mix-sour-cherry"].brand, "")
            self.assertEqual(by_id["mix-sour-cherry"].category, "Meyve Suyu")
            self.assertEqual(by_id["mix-lemon"].name, "Limon")
            self.assertEqual(by_id["mix-lemon"].brand, "")
            self.assertEqual(by_id["mix-lemon"].category, "Meyve")
            self.assertEqual(by_id["mix-sugar-syrup"].name, "Şeker Şurubu (1:1)")
            self.assertEqual(by_id["mix-sugar-syrup"].category, "Şurup")
            # Missing catalog items appended at 0 / Bitti (including 1:2 sugar syrup & vegan foamer)
            self.assertIn("mix-sugar-syrup-rich", by_id)
            self.assertEqual(by_id["mix-sugar-syrup-rich"].quantity, 0)
            self.assertIn("mix-vegan-foamer", by_id)
            self.assertEqual(by_id["mix-vegan-foamer"].quantity, 0)
            self.assertIn("inv-gin-hendricks", by_id)
            self.assertEqual(by_id["inv-gin-hendricks"].status, "Bitti")

            # Deleting an item and re-running ensure_initialized must NOT resurrect it
            remaining = [i for i in migrated if i.id != "mix-vegan-foamer"]
            store.save_inventory(remaining)
            store2 = DataStore(tmp_path, SEED_DIR)
            store2.ensure_initialized()
            ids_after = {i.id for i in store2.get_inventory()}
            self.assertNotIn("mix-vegan-foamer", ids_after)


    def test_seed_recipe_migration_preserves_notes_and_adds_new_and_styles(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            seed_all = json.loads((SEED_DIR / "recipes.json").read_text(encoding="utf-8"))
            # Simulate an older HA /data/recipes.json missing "style" and missing the new recipes
            legacy = []
            for r in seed_all[:5]:
                copy_r = dict(r)
                copy_r.pop("style", None)
                if copy_r["id"] == "cosmopolitan":
                    copy_r["rating"] = 5
                    copy_r["tasting_note"] = "Kişisel not korunmalı"
                legacy.append(copy_r)
            aslan_seed = next(r for r in seed_all if r["id"] == "aslan-bahcesi")
            aslan_legacy = json.loads(json.dumps(aslan_seed))
            aslan_legacy["glass"] = "Rocks"
            aslan_legacy["visual"]["glass"] = "rocks"
            aslan_legacy["source"] = "seed"
            legacy.append(aslan_legacy)
            legacy.append(
                {
                    "id": "my-ai-drink",
                    "name": "AI Özel İçki",
                    "category": "Cin",
                    "method": "Shake",
                    "glass": "Coupe",
                    "description": "Özel tarif",
                    "instructions": "Çalkala",
                    "adaptation_note": "",
                    "tags": ["Tropikal"],
                    "taste": {"tatli": 3, "eksi": 3, "aci": 2, "sertlik": 3, "ferahlik": 4},
                    "ingredients": [
                        {
                            "ingredient_key": "cin",
                            "name": "Cin",
                            "amount_cl": 5.0,
                            "top_up_cl": 0.0,
                            "display_amount": "5 cl",
                            "recommended_brands": [],
                            "default_abv": 40.0,
                            "optional": False,
                        }
                    ],
                    "visual": {
                        "glass": "coupe",
                        "colors": ["#D99B26"],
                        "layered": False,
                        "ice": "none",
                        "foam": False,
                        "rim": "none",
                        "garnish": "none",
                    },
                    "rating": 4,
                    "tasting_note": "Harika",
                    "image_url": "./api/uploads/custom.webp",
                    "source": "ai",
                }
            )
            (tmp_path / "recipes.json").write_text(json.dumps(legacy), encoding="utf-8")

            store = DataStore(tmp_path, SEED_DIR)
            store.ensure_initialized()
            migrated = store.get_recipes()
            by_id = {r.id: r for r in migrated}

            self.assertEqual(len(migrated), 116)  # 115 seed + 1 custom AI recipe
            self.assertEqual(by_id["cosmopolitan"].style, "Klasik")
            self.assertEqual(by_id["cosmopolitan"].rating, 5)
            self.assertEqual(by_id["cosmopolitan"].tasting_note, "Kişisel not korunmalı")
            self.assertEqual(by_id["aslan-bahcesi"].visual.glass, "raki")
            self.assertEqual(by_id["aslan-bahcesi"].glass, "Rakı")
            for field in ("ice_note", "garnish", "story", "pairing"):
                self.assertTrue(getattr(by_id["cosmopolitan"], field).strip(), f"Backfill missing {field}")
            self.assertEqual(by_id["east-8-hold-up"].style, "İmza")
            self.assertEqual(by_id["my-ai-drink"].style, "Deneysel")
            self.assertEqual(by_id["my-ai-drink"].image_url, "./api/uploads/custom.webp")
            self.assertIn("paper-plane", by_id)
            self.assertIn("bodrum-satsuma", by_id)
            self.assertIn("reyhan-limon-spritz", by_id)
            self.assertEqual(by_id["irish-car-bomb"].style, "Deneysel")


    def test_low_stock_and_avoid_warning_without_hiding(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            inventory = store.get_inventory()
            profile = store.get_profile()

            # Stock prosecco, soda, limon and set Campari to Dipte with avoid rule
            for item in inventory:
                if item.ingredient_key == "campari":
                    item.status = "Dipte"
                if item.ingredient_key == "prosecco":
                    item.status = "Dolu"
                if item.ingredient_key == "soda":
                    item.quantity = 3
                    item.status = "Dolu"
                if item.ingredient_key == "limon_suyu":
                    item.quantity = 1
                    item.status = "Dipte"
            store.save_inventory(inventory)

            from app.models import AvoidRule, SubstitutionRule

            profile.substitutions.append(
                SubstitutionRule(
                    id="sub-lime-lemon",
                    from_key="lime_suyu",
                    from_name="Lime Suyu",
                    to_key="limon_suyu",
                    to_name="Taze Limon Suyu",
                    label="İkame: Limon",
                    enabled=True,
                )
            )
            profile.avoid_rules.append(
                AvoidRule(
                    id="avoid-campari",
                    ingredient_key="campari",
                    label="Ev sahibi sevmiyor",
                    reason="Acı tat",
                )
            )
            store.save_profile(profile)

            evaluated = evaluate_all_recipes(
                store.get_recipes(), store.get_inventory(), store.get_profile()
            )
            cs = next(r for r in evaluated if r["id"] == "campari-spritz")
            self.assertTrue(cs["can_make"])
            self.assertTrue(cs["has_low_stock"])
            self.assertTrue(any(w["label"] == "Ev sahibi sevmiyor" for w in cs["avoid_warnings"]))

            marg = next(r for r in evaluated if r["id"] == "margarita")
            self.assertTrue(marg["has_low_stock"])  # limon quantity=1 <= low_threshold=1
