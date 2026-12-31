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

    def test_v110_storage_bak_quarantine_and_order_retention(self) -> None:
        from datetime import datetime, timedelta, timezone

        from app.models import GuestOrder, ProfileSettings
        from pydantic import ValidationError

        # 1. Invalid order_retention_days rejected by ProfileSettings; default is 1 (24h)
        self.assertEqual(ProfileSettings().order_retention_days, 1)
        for valid_days in (0, 1, 7, 14, 30):
            self.assertEqual(ProfileSettings(order_retention_days=valid_days).order_retention_days, valid_days)
        with self.assertRaises(ValidationError):
            ProfileSettings(order_retention_days=5)  # type: ignore[arg-type]

        with tempfile.TemporaryDirectory() as tmp:
            data_dir = Path(tmp)
            store = DataStore(data_dir, SEED_DIR)
            store.ensure_initialized()

            # 2. .bak snapshot created on write and survives a corrupt primary file
            p1 = store.get_profile()
            p1.owner_name = "Sürüm 1"
            store.save_profile(p1)
            p2 = store.get_profile()
            p2.owner_name = "Sürüm 2"
            store.save_profile(p2)

            profile_path = data_dir / "profile.json"
            bak_path = data_dir / "profile.json.bak"
            self.assertTrue(bak_path.is_file())
            self.assertEqual(json.loads(bak_path.read_text(encoding="utf-8"))["owner_name"], "Sürüm 1")

            # Corrupt primary JSON -> quarantined & recovered from valid .bak with WARNING logs
            profile_path.write_text("{corrupt-json", encoding="utf-8")
            # Next write must NOT overwrite good .bak with the corrupt primary file
            store._write_json_atomic(data_dir / "shopping.json", [])
            self.assertEqual(json.loads(bak_path.read_text(encoding="utf-8"))["owner_name"], "Sürüm 1")
            with self.assertLogs("baros.storage", level="WARNING") as cm:
                recovered = store.get_profile()
            self.assertEqual(recovered.owner_name, "Sürüm 1")
            self.assertTrue(any("Quarantined" in msg for msg in cm.output))
            self.assertTrue(any("Recovered" in msg for msg in cm.output))
            self.assertEqual(len(list(store.quarantine_dir.glob("profile.json.corrupt-*"))), 1)
            # Writing over a corrupt primary file preserves prior valid .bak
            profile_path.write_text("not-json-at-all", encoding="utf-8")
            p3 = ProfileSettings(owner_name="Sürüm 3")
            store.save_profile(p3)
            self.assertEqual(json.loads(bak_path.read_text(encoding="utf-8"))["owner_name"], "Sürüm 1")

            # 3. Valid JSON with invalid schema / wrong container type -> quarantined & recovered from .bak
            profile_path.write_text(json.dumps(["wrong-type"]), encoding="utf-8")
            with self.assertLogs("baros.storage", level="WARNING"):
                recovered_schema = store.get_profile()
            self.assertEqual(recovered_schema.owner_name, "Sürüm 1")

            # 4. Corrupt file WITHOUT .bak -> quarantined, logs ERROR, returns safe default
            shopping_path = data_dir / "shopping.json"
            shopping_bak = data_dir / "shopping.json.bak"
            shopping_bak.unlink(missing_ok=True)
            shopping_path.write_text("{broken", encoding="utf-8")
            with self.assertLogs("baros.storage", level="ERROR") as err_logs:
                items = store.get_shopping()
            self.assertEqual(items, [])
            self.assertTrue(any("No valid backup" in msg for msg in err_logs.output))
            self.assertEqual(len(list(store.quarantine_dir.glob("shopping.json.corrupt-*"))), 1)

            # seed_dir files remain untouched
            self.assertTrue((SEED_DIR / "recipes.json").is_file())

            # 5. Order retention prunes ALL statuses older than retention_days
            now = datetime(2026, 12, 31, 12, 0, 0, tzinfo=timezone.utc)
            orders = [
                GuestOrder(
                    id="ord-recent-1h",
                    recipe_id="margarita",
                    recipe_name="Margarita",
                    guest_name="A",
                    status="pending",
                    created_at=(now - timedelta(hours=1)).isoformat(),
                ),
                GuestOrder(
                    id="ord-old-30h-pending",
                    recipe_id="margarita",
                    recipe_name="Margarita",
                    guest_name="B",
                    status="pending",
                    created_at=(now - timedelta(hours=30)).isoformat(),
                ),
                GuestOrder(
                    id="ord-old-3d-done",
                    recipe_id="margarita",
                    recipe_name="Margarita",
                    guest_name="C",
                    status="done",
                    created_at=(now - timedelta(days=3)).isoformat(),
                ),
                GuestOrder(
                    id="ord-old-10d-cancelled",
                    recipe_id="margarita",
                    recipe_name="Margarita",
                    guest_name="D",
                    status="cancelled",
                    created_at=(now - timedelta(days=10)).isoformat(),
                ),
            ]
            store.save_orders(orders)

            # retention=0 disables pruning
            self.assertEqual(store.prune_expired_orders(0, now=now), 0)
            self.assertEqual(len(store.get_orders()), 4)

            # retention=7 removes only 10d order
            self.assertEqual(store.prune_expired_orders(7, now=now), 1)
            self.assertEqual(
                {o.id for o in store.get_orders()},
                {"ord-recent-1h", "ord-old-30h-pending", "ord-old-3d-done"},
            )

            # retention=1 (default 24h) removes both 30h pending and 3d done orders
            self.assertTrue(store.has_expired_orders(1, now=now))
            self.assertEqual(store.prune_expired_orders(1, now=now), 2)
            self.assertEqual({o.id for o in store.get_orders()}, {"ord-recent-1h"})

