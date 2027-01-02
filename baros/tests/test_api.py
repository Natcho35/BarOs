from __future__ import annotations

import io
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import zipfile
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from helpers import (  # isort: skip
    BAROS_ROOT,
    SEED_DIR,
    STATIC_DIR,
    LiveServerTestBase,
    _free_port,
    _http_req,
    _multipart_png,
    _wait_ready,
)
from app.ai_bartender import build_system_prompt, chat_with_bartender
from app.config import Settings
from app.engine import analyze_one_missing, evaluate_all_recipes
from app.main import APP_VERSION
from app.models import BartenderChatRequest
from app.storage import DataStore
from PIL import Image


class TestLiveServerIntegration(LiveServerTestBase):
    def test_ha_mode_ingress_isolation(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            opts = Path(tmp) / "options.json"
            opts.write_text(
                json.dumps(
                    {
                        "gemini_api_key": "SUPER_SECRET_SHOULD_NOT_LEAK",
                        "gemini_model": "gemini-helium",
                        "guest_menu_base_url": "",
                    }
                ),
                encoding="utf-8",
            )
            # First verify with TRUSTED_INGRESS_IPS=127.0.0.1
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(opts),
                    "BAROS_DATA_DIR": tmp,
                    "TRUSTED_INGRESS_IPS": "127.0.0.1",
                }
            )
            try:
                # Direct without X-Ingress-Path -> blocked
                self.assertEqual(_http_req(f"{base}/")[0], 403)
                self.assertEqual(_http_req(f"{base}/api/bootstrap")[0], 403)
                self.assertEqual(_http_req(f"{base}/api/shopping")[0], 403)
                self.assertEqual(
                    _http_req(
                        f"{base}/api/inventory/quick-stock",
                        method="POST",
                        data=b'{"ingredient_keys":["cin"]}',
                        headers={"Content-Type": "application/json"},
                    )[0],
                    403,
                )
                self.assertEqual(
                    _http_req(
                        f"{base}/api/recipes/cosmopolitan/made",
                        method="POST",
                    )[0],
                    403,
                )
                self.assertEqual(
                    _http_req(
                        f"{base}/api/ai/chat",
                        method="POST",
                        data=b'{"message":"hi"}',
                        headers={"Content-Type": "application/json"},
                    )[0],
                    403,
                )

                # Guest order status works without X-Ingress-Path and leaks NO PII
                (Path(tmp) / "orders.json").write_text(
                    json.dumps(
                        [
                            {
                                "id": "ord-pub1",
                                "recipe_id": "aperol-spritz",
                                "recipe_name": "Aperol Spritz",
                                "guest_name": "SECRET_GUEST_NAME",
                                "note": "SECRET_GUEST_NOTE",
                                "status": "preparing",
                                "created_at": datetime.now(timezone.utc).isoformat(),
                            }
                        ]
                    ),
                    encoding="utf-8",
                )
                st_code, _, st_raw = _http_req(f"{base}/api/orders/status?ids=ord-pub1")
                self.assertEqual(st_code, 200)
                self.assertNotIn(b"SECRET_GUEST_NAME", st_raw)
                self.assertNotIn(b"SECRET_GUEST_NOTE", st_raw)
                st_json = json.loads(st_raw.decode("utf-8"))
                self.assertEqual(len(st_json["orders"]), 1)
                self.assertEqual(
                    set(st_json["orders"][0].keys()),
                    {"id", "recipe_name", "status", "created_at"},
                )
                self.assertEqual(st_json["orders"][0]["status"], "preparing")

                # Guest routes allowed without X-Ingress-Path
                code, hdrs, menu_html = _http_req(f"{base}/menu")
                self.assertEqual(code, 200)
                self.assertNotIn("x-frame-options", hdrs)
                self.assertIn(b"BarOS", menu_html)

                code, hdrs, _ = _http_req(f"{base}/menu/")
                self.assertEqual(code, 307)
                self.assertEqual(hdrs.get("location"), "../menu")

                self.assertEqual(_http_req(f"{base}/static/style.css")[0], 200)

                code, _, menu_json_raw = _http_req(f"{base}/api/menu")
                self.assertEqual(code, 200)
                self.assertNotIn(b"SUPER_SECRET_SHOULD_NOT_LEAK", menu_json_raw)
                menu_json = json.loads(menu_json_raw.decode("utf-8"))
                self.assertNotIn("inventory", menu_json)
                if menu_json["items"]:
                    first = menu_json["items"][0]
                    self.assertIn("style", first)
                    self.assertIn(first["style"], ("Klasik", "İmza", "Deneysel"))
                    self.assertNotIn("tasting_note", first)
                    self.assertNotIn("has_low_stock", first)

                # Valid Ingress header from trusted IP -> allowed
                code, _, boot_raw = _http_req(
                    f"{base}/api/bootstrap",
                    headers={"X-Ingress-Path": "/api/hassio_ingress/tok123"},
                )
                self.assertEqual(code, 200)
                self.assertNotIn(b"SUPER_SECRET_SHOULD_NOT_LEAK", boot_raw)
            finally:
                proc.terminate()
                proc.wait(timeout=5)

            # Now verify spoofed X-Ingress-Path from untrusted IP -> 403!
            proc2, base2 = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(opts),
                    "BAROS_DATA_DIR": tmp,
                    "TRUSTED_INGRESS_IPS": "172.30.32.2",
                }
            )
            try:
                code, _, _ = _http_req(
                    f"{base2}/api/bootstrap",
                    headers={"X-Ingress-Path": "/api/hassio_ingress/spoof"},
                )
                self.assertEqual(code, 403)
            finally:
                proc2.terminate()
                proc2.wait(timeout=5)


    def test_orders_cap_20_notes_upload_and_profile_import(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
                    "BAROS_DATA_DIR": tmp,
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                # Order for non-menu cocktail rejected
                bad_code, _, _ = _http_req(
                    f"{base}/api/orders",
                    method="POST",
                    data=json.dumps(
                        {"recipe_id": "bloody-mary", "guest_name": "Ali", "note": ""}
                    ).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(bad_code, 400)

                # Fill up 20 active orders directly via different client? Rate limit is 10/min/IP
                # So pre-seed 19 active orders in orders.json to test exact cap=20 behavior cleanly!
                orders_path = Path(tmp) / "orders.json"
                seeded_orders = [
                    {
                        "id": f"ord-seed-{i}",
                        "recipe_id": "aperol-spritz",
                        "recipe_name": "Aperol Spritz",
                        "guest_name": f"Guest {i}",
                        "note": "",
                        "status": "pending",
                        "created_at": datetime.now(timezone.utc).isoformat(),
                    }
                    for i in range(19)
                ]
                orders_path.write_text(json.dumps(seeded_orders), encoding="utf-8")

                # 20th succeeds
                code, _, raw = _http_req(
                    f"{base}/api/orders",
                    method="POST",
                    data=json.dumps(
                        {"recipe_id": "aperol-spritz", "guest_name": "Deniz", "note": "Az buz"}
                    ).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code, 201)
                ord20_id = json.loads(raw.decode("utf-8"))["id"]

                # 21st rejected (429 queue full)
                code21, _, raw21 = _http_req(
                    f"{base}/api/orders",
                    method="POST",
                    data=json.dumps(
                        {"recipe_id": "aperol-spritz", "guest_name": "Ece", "note": ""}
                    ).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code21, 429)
                self.assertIn("20", raw21.decode("utf-8"))

                # Complete 20th -> now 19 active, new order succeeds again!
                code_done, _, _ = _http_req(
                    f"{base}/api/orders/{ord20_id}",
                    method="PATCH",
                    data=b'{"status":"done"}',
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code_done, 200)
                code_retry, _, _ = _http_req(
                    f"{base}/api/orders",
                    method="POST",
                    data=json.dumps(
                        {"recipe_id": "aperol-spritz", "guest_name": "Ece", "note": ""}
                    ).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code_retry, 201)

                # Image upload -> WebP served via relative path; traversal blocked
                mp_body, mp_ct = _multipart_png()
                code_up, _, raw_up = _http_req(
                    f"{base}/api/recipes/aperol-spritz/image",
                    method="POST",
                    data=mp_body,
                    headers={"Content-Type": mp_ct},
                )
                self.assertEqual(code_up, 200)
                rel_url = json.loads(raw_up.decode("utf-8"))["image_url"]
                self.assertTrue(rel_url.startswith("./api/uploads/"))
                self.assertTrue(rel_url.endswith(".webp"))
                img_code, img_hdrs, _ = _http_req(f"{base}/{rel_url.removeprefix('./')}")
                self.assertEqual(img_code, 200)
                self.assertIn("webp", img_hdrs.get("content-type", ""))

                trav_code, _, _ = _http_req(f"{base}/api/uploads/..%2Forders.json")
                self.assertIn(trav_code, (400, 404))

                # Rating & tasting note persistence
                note_code, _, _ = _http_req(
                    f"{base}/api/recipes/cosmopolitan/notes",
                    method="PATCH",
                    data=json.dumps({"rating": 5, "tasting_note": "Limon +0.5 cl"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(note_code, 200)
                reloaded = DataStore(Path(tmp), SEED_DIR).get_recipes()
                cosmo = next(r for r in reloaded if r.id == "cosmopolitan")
                self.assertEqual(cosmo.rating, 5)
                self.assertEqual(cosmo.tasting_note, "Limon +0.5 cl")

                # Import profile JSON bundle
                sample_bundle = {
                    "format": "baros-profile-v1",
                    "exported_at": "2026-12-27T09:00:00+00:00",
                    "profile": {
                        "owner_name": "Test Ev Barı",
                        "preferences_note": "Az şekerli",
                        "substitutions": [],
                        "avoid_rules": [
                            {
                                "id": "avoid-campari",
                                "ingredient_key": "campari",
                                "label": "Ev sahibi sevmiyor",
                                "reason": "Bitter",
                            }
                        ],
                    },
                    "inventory": [
                        {
                            "id": "imp-campari",
                            "ingredient_key": "campari",
                            "name": "Campari",
                            "brand": "Campari",
                            "category": "Likör & Aperatif",
                            "track_mode": "level",
                            "status": "Dolu",
                            "quantity": None,
                            "unit": "şişe",
                            "low_threshold": 1,
                            "abv": 25.0,
                            "notes": "",
                        },
                        {
                            "id": "imp-prosecco",
                            "ingredient_key": "prosecco",
                            "name": "Prosecco",
                            "brand": "Prosecco",
                            "category": "Diğer",
                            "track_mode": "level",
                            "status": "Dolu",
                            "quantity": None,
                            "unit": "şişe",
                            "low_threshold": 1,
                            "abv": 11.0,
                            "notes": "",
                        },
                        {
                            "id": "imp-soda",
                            "ingredient_key": "soda",
                            "name": "Sade Soda",
                            "brand": "Maden Suyu",
                            "category": "Taze & Mikser",
                            "track_mode": "count",
                            "status": "Dolu",
                            "quantity": 4,
                            "unit": "şişe",
                            "low_threshold": 1,
                            "abv": 0.0,
                            "notes": "",
                        },
                    ],
                    "custom_recipes": [],
                    "recipe_notes": {},
                    "menu": None,
                }
                imp_code, _, imp_raw = _http_req(
                    f"{base}/api/profile/import",
                    method="POST",
                    data=json.dumps(sample_bundle).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(imp_code, 200)
                imp_res = json.loads(imp_raw.decode("utf-8"))
                self.assertTrue(imp_res["imported"])
                self.assertEqual(imp_res["avoid_rules_count"], 1)

                _, _, boot_after_raw = _http_req(f"{base}/api/bootstrap")
                boot_after = json.loads(boot_after_raw.decode("utf-8"))
                self.assertEqual(boot_after["profile"]["owner_name"], "Test Ev Barı")
                aperol = next(
                    r for r in boot_after["recipes"] if r["id"] == "aperol-spritz"
                )
                self.assertGreaterEqual(aperol["order_count"], 20)
                campari = next(
                    r for r in boot_after["recipes"] if r["id"] == "campari-spritz"
                )
                self.assertTrue(campari["can_make"])
                self.assertTrue(
                    any(w["label"] == "Ev sahibi sevmiyor" for w in campari["avoid_warnings"])
                )
            finally:
                proc.terminate()
                proc.wait(timeout=5)


    def test_shopping_list_crud_dedup_and_restock(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
                    "BAROS_DATA_DIR": tmp,
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                # Create shopping item for existing catalog spirit (cin -> Bitti)
                code1, _, raw1 = _http_req(
                    f"{base}/api/shopping",
                    method="POST",
                    data=json.dumps({"ingredient_key": "cin", "name": "Cin"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code1, 201)
                item1 = json.loads(raw1.decode("utf-8"))

                # Duplicate ingredient_key deduplicates cleanly
                code_dup, _, raw_dup = _http_req(
                    f"{base}/api/shopping",
                    method="POST",
                    data=json.dumps({"ingredient_key": "cin", "name": "London Dry Cin"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code_dup, 201)
                self.assertEqual(json.loads(raw_dup.decode("utf-8"))["id"], item1["id"])

                # Add count-tracked mixer (limon_suyu -> quantity 0)
                code2, _, raw2 = _http_req(
                    f"{base}/api/shopping",
                    method="POST",
                    data=json.dumps({"ingredient_key": "limon_suyu", "name": "Limon"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code2, 201)
                item2 = json.loads(raw2.decode("utf-8"))

                # Restock spirit -> status becomes Dolu and shopping item checked
                r_code, _, r_raw = _http_req(
                    f"{base}/api/shopping/{item1['id']}/restock",
                    method="POST",
                )
                self.assertEqual(r_code, 200)
                r_data = json.loads(r_raw.decode("utf-8"))
                self.assertTrue(r_data["shopping_item"]["checked"])
                self.assertEqual(r_data["inventory_item"]["status"], "Dolu")

                # Restock count mixer -> quantity becomes >= 1 and shopping item checked
                r2_code, _, r2_raw = _http_req(
                    f"{base}/api/shopping/{item2['id']}/restock",
                    method="POST",
                )
                self.assertEqual(r2_code, 200)
                r2_data = json.loads(r2_raw.decode("utf-8"))
                self.assertTrue(r2_data["shopping_item"]["checked"])
                self.assertGreaterEqual(r2_data["inventory_item"]["quantity"], 1)

                # Clear checked removes both items
                c_code, _, c_raw = _http_req(
                    f"{base}/api/shopping/clear-checked",
                    method="POST",
                )
                self.assertEqual(c_code, 200)
                self.assertEqual(json.loads(c_raw.decode("utf-8"))["removed"], 2)

                _, _, list_raw = _http_req(f"{base}/api/shopping")
                self.assertEqual(json.loads(list_raw.decode("utf-8"))["items"], [])
            finally:
                proc.terminate()
                proc.wait(timeout=5)


    def test_manual_recipe_create_update_and_delete(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
                    "BAROS_DATA_DIR": tmp,
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                # Create custom recipe
                new_payload = {
                    "name": "Özel Ege Karışımı",
                    "category": "Cin",
                    "style": "İmza",
                    "method": "Shake",
                    "glass": "Coupe",
                    "description": "Deneme tarif",
                    "instructions": "Buzla çalkala",
                    "ice_note": "Soğutulmuş kadeh",
                    "garnish": "Adaçayı yaprağı",
                    "story": "Evde test amaçlı oluşturuldu.",
                    "pairing": "Beyaz peynir",
                    "tags": ["Anadolu", "Ferah"],
                    "taste": {"tatli": 2, "eksi": 4, "aci": 2, "sertlik": 3, "ferahlik": 5},
                    "ingredients": [
                        {"ingredient_key": "cin", "name": "Cin", "amount_cl": 5.0, "default_abv": 40.0},
                        {"ingredient_key": "limon_suyu", "name": "Limon Suyu", "amount_cl": 2.5, "default_abv": 0.0},
                    ],
                    "source": "custom",
                }
                c_code, _, c_raw = _http_req(
                    f"{base}/api/recipes",
                    method="POST",
                    data=json.dumps(new_payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_code, 201)
                created = json.loads(c_raw.decode("utf-8"))
                self.assertEqual(created["source"], "custom")
                self.assertEqual(created["garnish"], "Adaçayı yaprağı")
                rid = created["id"]

                # Edit custom recipe
                new_payload["name"] = "Özel Ege Karışımı v2"
                new_payload["garnish"] = "Limon kabuğu"
                u_code, _, u_raw = _http_req(
                    f"{base}/api/recipes/{rid}",
                    method="PUT",
                    data=json.dumps(new_payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(u_code, 200)
                updated = json.loads(u_raw.decode("utf-8"))
                self.assertEqual(updated["name"], "Özel Ege Karışımı v2")
                self.assertEqual(updated["garnish"], "Limon kabuğu")
                self.assertEqual(updated["source"], "custom")

                # Add rating & note to a seed recipe, then edit it via PUT -> preserves note & sets source="edited"
                _http_req(
                    f"{base}/api/recipes/cosmopolitan/notes",
                    method="PATCH",
                    data=json.dumps({"rating": 4, "tasting_note": "Harika denge"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                _, _, boot_raw = _http_req(f"{base}/api/bootstrap")
                cosmo = next(r for r in json.loads(boot_raw.decode("utf-8"))["recipes"] if r["id"] == "cosmopolitan")
                edit_seed = {
                    "name": cosmo["name"],
                    "category": cosmo["category"],
                    "style": cosmo["style"],
                    "method": cosmo["method"],
                    "glass": cosmo["glass"],
                    "description": cosmo["description"],
                    "instructions": cosmo["instructions"],
                    "adaptation_note": cosmo["adaptation_note"],
                    "ice_note": "Ekstra soğuk coupe",
                    "garnish": cosmo["garnish"],
                    "story": cosmo["story"],
                    "pairing": cosmo["pairing"],
                    "tags": cosmo["tags"],
                    "taste": cosmo["taste"],
                    "ingredients": [
                        {
                            "ingredient_key": i["ingredient_key"],
                            "name": i["name"],
                            "amount_cl": i["amount_cl"],
                            "top_up_cl": i["top_up_cl"],
                            "display_amount": i["display_amount"],
                            "recommended_brands": i["recommended_brands"],
                            "default_abv": i["default_abv"],
                            "optional": i["optional"],
                        }
                        for i in cosmo["ingredients"]
                    ],
                    "visual": cosmo["visual"],
                }
                s_code, _, s_raw = _http_req(
                    f"{base}/api/recipes/cosmopolitan",
                    method="PUT",
                    data=json.dumps(edit_seed).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(s_code, 200)
                s_updated = json.loads(s_raw.decode("utf-8"))
                self.assertEqual(s_updated["source"], "edited")
                self.assertEqual(s_updated["rating"], 4)
                self.assertEqual(s_updated["tasting_note"], "Harika denge")
                self.assertEqual(s_updated["ice_note"], "Ekstra soğuk coupe")

                # Verify profile export includes custom recipe in custom_recipes and edited seed only in recipe_overrides
                _, _, exp_raw = _http_req(f"{base}/api/profile/export")
                exp_bundle = json.loads(exp_raw.decode("utf-8"))
                exp_ids = {r["id"] for r in exp_bundle["custom_recipes"]}
                ov_ids = {r["id"] for r in exp_bundle["recipe_overrides"]}
                self.assertIn(rid, exp_ids)
                self.assertNotIn("cosmopolitan", exp_ids)
                self.assertIn("cosmopolitan", ov_ids)

                # Delete custom recipe
                d_code, _, _ = _http_req(f"{base}/api/recipes/{rid}", method="DELETE")
                self.assertEqual(d_code, 200)
                # 404 on unknown recipe PUT
                nf_code, _, _ = _http_req(
                    f"{base}/api/recipes/nonexistent-id",
                    method="PUT",
                    data=json.dumps(new_payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(nf_code, 404)
            finally:
                proc.terminate()
                proc.wait(timeout=5)


    def test_v140_quick_stock_made_counter_order_status_and_menu_theme(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
                    "BAROS_DATA_DIR": tmp,
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                # 1. Quick-stock spirits (Dolu) and count mixers (quantity >= 3) idempotently
                qs_code, _, qs_raw = _http_req(
                    f"{base}/api/inventory/quick-stock",
                    method="POST",
                    data=json.dumps({"ingredient_keys": ["cin", "tonik", "limon_suyu", "buz"]}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(qs_code, 200)
                qs_data = json.loads(qs_raw.decode("utf-8"))
                self.assertEqual(qs_data["updated_count"], 4)

                # Calling again does not overwrite already-stocked items
                qs2_code, _, qs2_raw = _http_req(
                    f"{base}/api/inventory/quick-stock",
                    method="POST",
                    data=json.dumps({"ingredient_keys": ["cin", "tonik"]}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(qs2_code, 200)
                self.assertEqual(json.loads(qs2_raw.decode("utf-8"))["updated_count"], 0)

                inv_after = DataStore(Path(tmp), SEED_DIR).get_inventory()
                cin_stocked = [i for i in inv_after if i.ingredient_key == "cin" and i.status == "Dolu"]
                tonik_stocked = [i for i in inv_after if i.ingredient_key == "tonik" and (i.quantity or 0) >= 3]
                self.assertEqual(len(cin_stocked), 1)
                self.assertEqual(len(tonik_stocked), 1)

                # 2. Mark recipe made twice, survives PUT, and round-trips via export/import
                m1_code, _, m1_raw = _http_req(
                    f"{base}/api/recipes/cosmopolitan/made",
                    method="POST",
                )
                self.assertEqual(m1_code, 200)
                self.assertEqual(json.loads(m1_raw.decode("utf-8"))["made_count"], 1)

                m2_code, _, m2_raw = _http_req(
                    f"{base}/api/recipes/cosmopolitan/made",
                    method="POST",
                )
                self.assertEqual(m2_code, 200)
                self.assertEqual(json.loads(m2_raw.decode("utf-8"))["made_count"], 2)

                _, _, boot_raw = _http_req(f"{base}/api/bootstrap")
                cosmo = next(r for r in json.loads(boot_raw.decode("utf-8"))["recipes"] if r["id"] == "cosmopolitan")
                self.assertEqual(cosmo["made_count"], 2)
                put_payload = {
                    "name": cosmo["name"],
                    "category": cosmo["category"],
                    "style": cosmo["style"],
                    "method": cosmo["method"],
                    "glass": cosmo["glass"],
                    "description": cosmo["description"],
                    "instructions": cosmo["instructions"],
                    "adaptation_note": cosmo["adaptation_note"],
                    "ice_note": cosmo["ice_note"],
                    "garnish": cosmo["garnish"],
                    "story": cosmo["story"],
                    "pairing": cosmo["pairing"],
                    "tags": cosmo["tags"],
                    "taste": cosmo["taste"],
                    "ingredients": [
                        {
                            "ingredient_key": i["ingredient_key"],
                            "name": i["name"],
                            "amount_cl": i["amount_cl"],
                            "top_up_cl": i["top_up_cl"],
                            "display_amount": i["display_amount"],
                            "recommended_brands": i["recommended_brands"],
                            "default_abv": i["default_abv"],
                            "optional": i["optional"],
                        }
                        for i in cosmo["ingredients"]
                    ],
                    "visual": cosmo["visual"],
                }
                p_code, _, p_raw = _http_req(
                    f"{base}/api/recipes/cosmopolitan",
                    method="PUT",
                    data=json.dumps(put_payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(p_code, 200)
                self.assertEqual(json.loads(p_raw.decode("utf-8"))["made_count"], 2)

                _, _, exp_raw = _http_req(f"{base}/api/profile/export")
                bundle = json.loads(exp_raw.decode("utf-8"))
                self.assertEqual(bundle["made_counts"].get("cosmopolitan"), 2)
                # Mutate made_counts in bundle and re-import to verify round-trip
                bundle["made_counts"]["cosmopolitan"] = 5
                i_code, _, _ = _http_req(
                    f"{base}/api/profile/import",
                    method="POST",
                    data=json.dumps(bundle).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(i_code, 200)
                reloaded_cosmo = next(r for r in DataStore(Path(tmp), SEED_DIR).get_recipes() if r.id == "cosmopolitan")
                self.assertEqual(reloaded_cosmo.made_count, 5)

                # 3. Menu theme_style persists all 6 v1.5.0 themes + legacy mediterranean on /api/menu
                _, _, cur_menu_raw = _http_req(f"{base}/api/bootstrap")
                cur_menu = json.loads(cur_menu_raw.decode("utf-8"))["menu"]
                if not cur_menu["recipe_ids"]:
                    cur_menu["recipe_ids"] = ["aperol-spritz"]
                for theme_id in ("speakeasy", "paper", "coastal", "summer", "winter", "minimal", "mediterranean"):
                    cur_menu["theme_style"] = theme_id
                    mu_code, _, mu_raw = _http_req(
                        f"{base}/api/menu",
                        method="PUT",
                        data=json.dumps(cur_menu).encode("utf-8"),
                        headers={"Content-Type": "application/json"},
                    )
                    self.assertEqual(mu_code, 200, f"Theme {theme_id} rejected")
                    self.assertEqual(json.loads(mu_raw.decode("utf-8"))["menu"]["theme_style"], theme_id)

                    mg_code, _, mg_raw = _http_req(f"{base}/api/menu")
                    self.assertEqual(mg_code, 200)
                    mg_data = json.loads(mg_raw.decode("utf-8"))
                    self.assertEqual(mg_data["theme_style"], theme_id)

                # 4. Guest order status live lifecycle without PII leak
                o_code, _, o_raw = _http_req(
                    f"{base}/api/orders",
                    method="POST",
                    data=json.dumps(
                        {"recipe_id": cur_menu["recipe_ids"][0], "guest_name": "Deniz Özel", "note": "Gizli not"}
                    ).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(o_code, 201)
                oid = json.loads(o_raw.decode("utf-8"))["id"]

                s1_code, _, s1_raw = _http_req(f"{base}/api/orders/status?ids={oid},invalid-id")
                self.assertEqual(s1_code, 200)
                self.assertNotIn(b"Deniz", s1_raw)
                self.assertNotIn(b"Gizli not", s1_raw)
                self.assertEqual(json.loads(s1_raw.decode("utf-8"))["orders"][0]["status"], "pending")

                _http_req(
                    f"{base}/api/orders/{oid}",
                    method="PATCH",
                    data=b'{"status":"preparing"}',
                    headers={"Content-Type": "application/json"},
                )
                s2_code, _, s2_raw = _http_req(f"{base}/api/orders/status?ids={oid}")
                self.assertEqual(s2_code, 200)
                self.assertEqual(json.loads(s2_raw.decode("utf-8"))["orders"][0]["status"], "preparing")
            finally:
                proc.terminate()
                proc.wait(timeout=5)


    def test_v151_audit_fixes_and_store_files(self) -> None:
        import gzip
        from collections import deque

        from app.security import SlidingWindowRateLimiter

        # 1. All 233 seed inventory items resolve to a specific tasting profile (no _default fallback)
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            inventory = store.get_inventory()
            k = store.get_knowledge()
            tp = k.get("tasting_profiles", {})
            by_brand = tp.get("by_brand", {})
            by_key = tp.get("by_key", {})
            brand_keys_sorted = sorted(by_brand.keys(), key=len, reverse=True)
            fallback_items: list[str] = []
            for item in inventory:
                title = (
                    f"{item.brand} {item.name}".strip()
                    if item.brand and item.name and item.brand.lower() != item.name.lower()
                    else (item.brand or item.name)
                )
                candidates = [
                    c.strip().lower() for c in (item.brand, title, item.name) if c and c.strip()
                ]
                matched = any(c in by_brand for c in candidates)
                if not matched:
                    matched = any(
                        len(bk) >= 3 and any(bk in c for c in candidates)
                        for bk in brand_keys_sorted
                    )
                if not matched:
                    matched = item.ingredient_key.strip().lower() in by_key
                if not matched:
                    fallback_items.append(f"{item.id}:{item.ingredient_key}:{item.brand or item.name}")
            self.assertEqual(fallback_items, [], f"Items falling back to _default: {fallback_items}")

            # 2. build_system_prompt includes all 12 glass identifiers and ml guidance
            prompt = build_system_prompt(
                inventory,
                store.get_recipes(),
                store.get_profile(),
                k,
            )
            for glass in ("coupe", "highball", "rocks", "margarita", "flute", "wine", "hurricane", "raki", "beer", "mug", "shot", "tiki"):
                self.assertIn(glass, prompt)
            self.assertIn("ml", prompt.lower())

        # 3. SlidingWindowRateLimiter prunes stale IP buckets when > 256 keys
        limiter = SlidingWindowRateLimiter(max_requests=5, window_seconds=60)
        old_ts = time.monotonic() - 120.0
        for i in range(260):
            limiter._hits[f"10.0.0.{i}"] = deque([old_ts])
        self.assertTrue(limiter.allow("192.168.1.99"))
        self.assertEqual(len(limiter._hits), 1)
        self.assertIn("192.168.1.99", limiter._hits)

        # 4. HTTP checks: include_knowledge=0, GZip compression, brand-aware restock, image_url sanitization
        with tempfile.TemporaryDirectory() as tmp:
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
                    "BAROS_DATA_DIR": tmp,
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                gz_code, gz_headers, gz_raw = _http_req(
                    f"{base}/api/bootstrap",
                    headers={"Accept-Encoding": "gzip"},
                )
                self.assertEqual(gz_code, 200)
                self.assertEqual(gz_headers.get("content-encoding"), "gzip")
                full_boot = json.loads(gzip.decompress(gz_raw).decode("utf-8"))
                self.assertIn("knowledge", full_boot)

                ik_code, _, ik_raw = _http_req(f"{base}/api/bootstrap?include_knowledge=0")
                self.assertEqual(ik_code, 200)
                lite_boot = json.loads(ik_raw.decode("utf-8"))
                self.assertNotIn("knowledge", lite_boot)

                # Brand-aware restock: Absolut Elyx updates Absolut Elyx, not plain Absolut
                sc, _, sraw = _http_req(
                    f"{base}/api/shopping",
                    method="POST",
                    data=json.dumps({"ingredient_key": "votka", "name": "Absolut Elyx"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(sc, 201)
                sid = json.loads(sraw.decode("utf-8"))["id"]
                rc, _, rraw = _http_req(f"{base}/api/shopping/{sid}/restock", method="POST")
                self.assertEqual(rc, 200)
                restocked = json.loads(rraw.decode("utf-8"))["inventory_item"]
                self.assertEqual(restocked["brand"], "Absolut Elyx")
                inv_now = DataStore(Path(tmp), SEED_DIR).get_inventory()
                plain_absolut = next(i for i in inv_now if i.ingredient_key == "votka" and i.brand == "Absolut")
                self.assertEqual(plain_absolut.status, "Bitti")

                # Profile import strips unsafe custom.image_url
                imp_payload = {
                    "profile": {"owner_name": "Test Bar"},
                    "inventory": [],
                    "custom_recipes": [
                        {
                            "id": "unsafe-img-test",
                            "name": "Safe URL Test",
                            "category": "Cin",
                            "method": "Shake",
                            "glass": "Coupe",
                            "description": "Test",
                            "instructions": "Test",
                            "image_url": "javascript:alert(1)",
                            "ingredients": [
                                {"ingredient_key": "cin", "name": "Cin", "amount_cl": 5.0, "default_abv": 40.0}
                            ],
                        }
                    ],
                }
                ic, _, _ = _http_req(
                    f"{base}/api/profile/import",
                    method="POST",
                    data=json.dumps(imp_payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(ic, 200)
                imported_rec = next(
                    r for r in DataStore(Path(tmp), SEED_DIR).get_recipes() if r.id == "unsafe-img-test"
                )
                self.assertIsNone(imported_rec.image_url)
            finally:
                proc.terminate()
                proc.wait(timeout=5)

        # 5. HA Add-on Store presentation files exist and are valid UTF-8 (and valid YAML when PyYAML available)
        for rel in ("README.md", "CHANGELOG.md", "DOCS.md", "translations/tr.yaml", "translations/en.yaml"):
            p = BAROS_ROOT / rel
            self.assertTrue(p.is_file(), f"Missing HA store file: {p}")
            text = p.read_text(encoding="utf-8")
            self.assertTrue(text.strip(), f"Empty HA store file: {p}")
            if p.suffix == ".yaml":
                try:
                    import yaml
                except ImportError:
                    pass
                else:
                    parsed = yaml.safe_load(text)
                    self.assertIsInstance(parsed, dict)
                    self.assertIn("configuration", parsed)

        # 6. v1.5.2 brand PNG assets and relative icon references
        expected_assets = {
            BAROS_ROOT / "icon.png": (256, 256),
            BAROS_ROOT / "logo.png": (500, 200),
            STATIC_DIR / "icon.png": (192, 192),
            BAROS_ROOT.parent / "docs" / "banner.png": (1280, 640),
            BAROS_ROOT.parent / "docs" / "banner-en.png": (1280, 640),
        }
        for asset_path, expected_size in expected_assets.items():
            self.assertTrue(asset_path.is_file(), f"Missing brand asset: {asset_path}")
            with Image.open(asset_path) as im:
                self.assertEqual(im.size, expected_size, f"Unexpected size for {asset_path}: {im.size}")

        for html_name in ("index.html", "menu.html"):
            html_text = (STATIC_DIR / html_name).read_text(encoding="utf-8")
            self.assertIn("./static/icon.png", html_text, f"{html_name} missing ./static/icon.png")

        readme_en = (BAROS_ROOT.parent / "README.en.md").read_text(encoding="utf-8")
        self.assertIn("./docs/banner-en.png", readme_en, "README.en.md missing ./docs/banner-en.png")


    def test_v160_license_menu_presets_and_modular_js(self) -> None:
        # 1. MIT LICENSE exists and uses handle (no personal info)
        lic_path = BAROS_ROOT.parent / "LICENSE"
        self.assertTrue(lic_path.is_file())
        lic_text = lic_path.read_text(encoding="utf-8")
        self.assertIn("MIT License", lic_text)
        self.assertIn("Natcho35", lic_text)

        # 2. All 7 modular JS files + slim app.js exist and are referenced relatively in index.html
        modules = (
            "js/core.js",
            "js/recipes.js",
            "js/bar.js",
            "js/recipe-modal.js",
            "js/guide.js",
            "js/profile-shopping.js",
            "js/menu-orders-ai.js",
            "app.js",
        )
        index_html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
        for mod in modules:
            self.assertTrue((STATIC_DIR / mod).is_file(), f"Missing JS module: {mod}")
            self.assertIn(f"./static/{mod}", index_html, f"index.html missing ./static/{mod}")

        # 3. Local mode: built-in presets, custom create/apply/delete, profile export/import round-trip
        with tempfile.TemporaryDirectory() as tmp:
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
                    "BAROS_DATA_DIR": tmp,
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                _, _, boot_raw = _http_req(f"{base}/api/bootstrap")
                boot = json.loads(boot_raw.decode("utf-8"))
                valid_rids = {r["id"] for r in boot["recipes"]}
                boot_presets = boot.get("menu_presets", [])
                self.assertEqual(len(boot_presets), 5)

                p_code, _, p_raw = _http_req(f"{base}/api/menu/presets")
                self.assertEqual(p_code, 200)
                presets = json.loads(p_raw.decode("utf-8"))["presets"]
                self.assertEqual(len(presets), 5)
                for p in presets:
                    self.assertTrue(p["built_in"])
                    self.assertGreaterEqual(len(p["recipe_ids"]), 4)
                    for rid in p["recipe_ids"]:
                        self.assertIn(rid, valid_rids)

                # Built-in preset cannot be deleted
                db_code, _, _ = _http_req(
                    f"{base}/api/menu/presets/preset-yaz-balkonu",
                    method="DELETE",
                )
                self.assertEqual(db_code, 400)

                # Set custom_guest_url & ordering_enabled=False to verify apply preserves them
                _, _, m_raw = _http_req(
                    f"{base}/api/menu",
                    method="PUT",
                    data=json.dumps({
                        "title": "İlk Menü",
                        "subtitle": "",
                        "theme_style": "minimal",
                        "custom_guest_url": "http://192.168.1.99:8080/menu",
                        "ordering_enabled": False,
                        "recipe_ids": ["aperol-spritz"],
                    }).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(json.loads(m_raw.decode("utf-8"))["menu"]["custom_guest_url"], "http://192.168.1.99:8080/menu")

                # Apply built-in preset
                ap_code, _, ap_raw = _http_req(
                    f"{base}/api/menu/presets/preset-yaz-balkonu/apply",
                    method="POST",
                )
                self.assertEqual(ap_code, 200)
                ap_data = json.loads(ap_raw.decode("utf-8"))
                self.assertEqual(ap_data["menu"]["title"], "Yaz Balkonu Seçkisi")
                self.assertEqual(ap_data["menu"]["theme_style"], "summer")
                self.assertEqual(ap_data["menu"]["custom_guest_url"], "http://192.168.1.99:8080/menu")
                self.assertFalse(ap_data["menu"]["ordering_enabled"])

                # Create custom preset
                cp_code, _, cp_raw = _http_req(
                    f"{base}/api/menu/presets",
                    method="POST",
                    data=json.dumps({
                        "name": "Hafta Sonu Teras",
                        "title": "Teras Akşamı",
                        "subtitle": "Deneme alt başlık",
                        "theme_style": "coastal",
                        "recipe_ids": ["margarita", "paloma", "margarita", "nonexistent-id"],
                    }).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(cp_code, 201)
                created = json.loads(cp_raw.decode("utf-8"))
                self.assertFalse(created["built_in"])
                self.assertEqual(created["recipe_ids"], ["margarita", "paloma"])
                cid = created["id"]

                # Profile export includes custom preset
                _, _, exp_raw = _http_req(f"{base}/api/profile/export")
                bundle = json.loads(exp_raw.decode("utf-8"))
                self.assertEqual(len(bundle["menu_presets"]), 1)
                self.assertEqual(bundle["menu_presets"][0]["id"], cid)

                # Delete custom preset -> gone
                del_code, _, _ = _http_req(f"{base}/api/menu/presets/{cid}", method="DELETE")
                self.assertEqual(del_code, 200)
                _, _, p_after_raw = _http_req(f"{base}/api/menu/presets")
                self.assertEqual(len(json.loads(p_after_raw.decode("utf-8"))["presets"]), 5)

                # Re-import bundle restores custom preset
                imp_code, _, _ = _http_req(
                    f"{base}/api/profile/import",
                    method="POST",
                    data=json.dumps(bundle).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(imp_code, 200)
                _, _, p_restored_raw = _http_req(f"{base}/api/menu/presets")
                restored_ids = {p["id"] for p in json.loads(p_restored_raw.decode("utf-8"))["presets"]}
                self.assertIn(cid, restored_ids)
            finally:
                proc.terminate()
                proc.wait(timeout=5)

        # 4. HA ingress isolation: presets endpoints require admin (403 without X-Ingress-Path)
        with tempfile.TemporaryDirectory() as tmp:
            opts_path = Path(tmp) / "options.json"
            opts_path.write_text(json.dumps({"gemini_model": "gemini-3.5-flash-lite"}), encoding="utf-8")
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(opts_path),
                    "BAROS_DATA_DIR": tmp,
                    "ALLOW_DIRECT_ADMIN": "false",
                }
            )
            try:
                g_code, _, _ = _http_req(f"{base}/api/menu/presets")
                self.assertEqual(g_code, 403)
                po_code, _, _ = _http_req(
                    f"{base}/api/menu/presets",
                    method="POST",
                    data=json.dumps({"name": "Yetkisiz", "recipe_ids": ["margarita"]}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(po_code, 403)
            finally:
                proc.terminate()
                proc.wait(timeout=5)


    def test_v170_low_stock_to_shopping_and_github_files(self) -> None:
        # 1. Verify GitHub workflows, issue templates, and English README exist (and valid YAML when PyYAML available)
        repo_root = BAROS_ROOT.parent
        gh_files = (
            ".github/workflows/ci.yml",
            ".github/workflows/build.yml",
            ".github/ISSUE_TEMPLATE/bug_report.yml",
            ".github/ISSUE_TEMPLATE/feature_request.yml",
            ".github/ISSUE_TEMPLATE/config.yml",
            "README.en.md",
        )
        for rel in gh_files:
            p = repo_root / rel
            self.assertTrue(p.is_file(), f"Missing repo file: {p}")
            text = p.read_text(encoding="utf-8")
            self.assertTrue(text.strip(), f"Empty repo file: {p}")
            if p.suffix in {".yml", ".yaml"}:
                try:
                    import yaml
                except ImportError:
                    pass
                else:
                    parsed = yaml.safe_load(text)
                    self.assertIsInstance(parsed, dict, f"Invalid YAML object in {rel}")

        cfg_path = BAROS_ROOT / "config.yaml"
        cfg_text = cfg_path.read_text(encoding="utf-8")
        self.assertIn('image: "ghcr.io/natcho35/baros-{arch}"', cfg_text)
        try:
            import yaml
        except ImportError:
            pass
        else:
            cfg = yaml.safe_load(cfg_text)
            self.assertEqual(cfg.get("image"), "ghcr.io/natcho35/baros-{arch}")
            self.assertTrue({"amd64", "aarch64"}.issubset(set(cfg.get("arch", []))))

        # 2. Local mode: POST /api/shopping/add-low-stock adds only Dipte + 0<qty<=threshold, skips Bitti/Dolu, deduplicates, unchecks checked, restocks exact brand
        with tempfile.TemporaryDirectory() as tmp:
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
                    "BAROS_DATA_DIR": tmp,
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                inv = DataStore(Path(tmp), SEED_DIR).get_inventory()
                elyx = next(i for i in inv if i.brand == "Absolut Elyx")
                plain_abs = next(i for i in inv if i.ingredient_key == "votka" and i.brand == "Absolut")
                lemon = next(i for i in inv if i.ingredient_key == "limon_suyu" and i.track_mode == "count")
                soda = next(i for i in inv if i.ingredient_key == "soda" and i.track_mode == "count")

                # Set Absolut Elyx -> Dipte, Absolut -> Dolu, Limon -> qty=1 (low), Soda -> qty=5 (ok); rest remain Bitti/0
                _http_req(f"{base}/api/inventory/{elyx.id}", method="PATCH", data=b'{"status":"Dipte"}', headers={"Content-Type": "application/json"})
                _http_req(f"{base}/api/inventory/{plain_abs.id}", method="PATCH", data=b'{"status":"Dolu"}', headers={"Content-Type": "application/json"})
                _http_req(f"{base}/api/inventory/{lemon.id}", method="PATCH", data=b'{"quantity":1}', headers={"Content-Type": "application/json"})
                _http_req(f"{base}/api/inventory/{soda.id}", method="PATCH", data=b'{"quantity":5}', headers={"Content-Type": "application/json"})

                c1, _, r1_raw = _http_req(f"{base}/api/shopping/add-low-stock", method="POST")
                self.assertEqual(c1, 200)
                r1 = json.loads(r1_raw.decode("utf-8"))
                self.assertEqual(r1["low_stock_total"], 2)
                self.assertEqual(r1["added_count"], 2)
                self.assertEqual(r1["skipped_count"], 0)
                added_names = {it["name"] for it in r1["added_items"]}
                self.assertEqual(added_names, {"Absolut Elyx", lemon.name})

                # Repeat -> 0 added, 2 skipped (no duplicates)
                c2, _, r2_raw = _http_req(f"{base}/api/shopping/add-low-stock", method="POST")
                self.assertEqual(c2, 200)
                r2 = json.loads(r2_raw.decode("utf-8"))
                self.assertEqual(r2["added_count"], 0)
                self.assertEqual(r2["skipped_count"], 2)

                # Mark Absolut Elyx checked, then add-low-stock unchecks it back
                _, _, list_raw = _http_req(f"{base}/api/shopping")
                shop_items = json.loads(list_raw.decode("utf-8"))["items"]
                elyx_shop = next(s for s in shop_items if s["name"] == "Absolut Elyx")
                _http_req(f"{base}/api/shopping/{elyx_shop['id']}", method="PATCH", data=b'{"checked":true}', headers={"Content-Type": "application/json"})

                c3, _, r3_raw = _http_req(f"{base}/api/shopping/add-low-stock", method="POST")
                self.assertEqual(c3, 200)
                r3 = json.loads(r3_raw.decode("utf-8"))
                self.assertEqual(r3["added_count"], 1)
                self.assertEqual(r3["skipped_count"], 1)
                self.assertFalse(r3["added_items"][0]["checked"])

                # Restock updates Absolut Elyx (not plain Absolut)
                rc, _, rr_raw = _http_req(f"{base}/api/shopping/{elyx_shop['id']}/restock", method="POST")
                self.assertEqual(rc, 200)
                self.assertEqual(json.loads(rr_raw.decode("utf-8"))["inventory_item"]["brand"], "Absolut Elyx")
            finally:
                proc.terminate()
                proc.wait(timeout=5)

        # 3. HA ingress isolation: add-low-stock returns 403 without X-Ingress-Path
        with tempfile.TemporaryDirectory() as tmp:
            opts_path = Path(tmp) / "options.json"
            opts_path.write_text(json.dumps({"gemini_model": "gemini-3.5-flash-lite"}), encoding="utf-8")
            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(opts_path),
                    "BAROS_DATA_DIR": tmp,
                    "ALLOW_DIRECT_ADMIN": "false",
                }
            )
            try:
                f_code, _, _ = _http_req(f"{base}/api/shopping/add-low-stock", method="POST")
                self.assertEqual(f_code, 403)
            finally:
                proc.terminate()
                proc.wait(timeout=5)


    def test_v180_vision_flavored_ratios_bottle_notes_and_github_files(self) -> None:
        import base64
        from unittest.mock import patch

        from app.ai_bartender import _extract_reply_and_recipes
        from app.storage import migrate_inventory_list

        # 1. Verify GitHub community/automation files exist and YAML is valid
        repo_root = BAROS_ROOT.parent
        for rel in (
            ".github/dependabot.yml",
            ".github/release.yml",
            "CONTRIBUTING.md",
            "SECURITY.md",
        ):
            p = repo_root / rel
            self.assertTrue(p.is_file(), f"Missing repo file: {p}")
            text = p.read_text(encoding="utf-8")
            self.assertTrue(text.strip(), f"Empty repo file: {p}")
            if p.suffix in {".yml", ".yaml"}:
                try:
                    import yaml
                except ImportError:
                    pass
                else:
                    self.assertIsInstance(yaml.safe_load(text), dict, f"Invalid YAML in {rel}")

        # 2. Flavored spirit separation & legacy rekey migration
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            inv = store.get_inventory()
            recs = store.get_recipes()
            prof = store.get_profile()

            # Stock plain cin + mixers (NOT pembe_cin)
            for it in inv:
                if it.ingredient_key in ("cin", "carkifelek_likoru", "lime_suyu", "limon_suyu", "seker_surubu", "cilek", "taze_nane", "cilekli_soda", "pembe_tonik", "damla_sakizi_likoru", "visne_suyu", "sweet_and_sour"):
                    it.status = "Dolu"
                    if it.track_mode == "count":
                        it.quantity = 4
            ev_plain = {r["id"]: r for r in evaluate_all_recipes(recs, inv, prof)}
            for pid in ("pink-suzy", "pink-daiquiri", "gin-pink", "ege-pembe-mastika"):
                self.assertFalse(ev_plain[pid]["can_make"], f"{pid} should require pembe_cin, not plain cin")
            self.assertIn("Çift Süzgeç", ev_plain["pink-daiquiri"]["techniques"])
            self.assertIn("Çileği Önce Ez", ev_plain["pink-daiquiri"]["techniques"])

            # Now stock pembe_cin -> all 4 become makeable
            for it in inv:
                if it.ingredient_key == "pembe_cin":
                    it.status = "Dolu"
                    break
            ev_pink = {r["id"]: r for r in evaluate_all_recipes(recs, inv, prof)}
            for pid in ("pink-suzy", "pink-daiquiri", "gin-pink", "ege-pembe-mastika"):
                self.assertTrue(ev_pink[pid]["can_make"], f"{pid} should be makeable with pembe_cin")

            # Verify legacy migration rekeys flavored bottles while preserving status
            legacy = [
                {"id": "inv-gin-beefeater-pink", "ingredient_key": "cin", "name": "Çilek Aromalı Cin", "brand": "Beefeater Pink", "category": "Cin", "track_mode": "level", "status": "Yarım", "abv": 37.5},
                {"id": "inv-vodka-absolut-pears", "ingredient_key": "votka", "name": "Armut Aromalı Votka", "brand": "Absolut Pears", "category": "Votka", "track_mode": "level", "status": "Dolu", "abv": 40.0},
            ]
            seed_inv = json.loads((SEED_DIR / "inventory.json").read_text(encoding="utf-8"))
            migrated_raw, changed = migrate_inventory_list(legacy, seed_inv, append_missing=False)
            self.assertTrue(changed)
            m_by_id = {x["id"]: x for x in migrated_raw}
            self.assertEqual(m_by_id["inv-gin-beefeater-pink"]["ingredient_key"], "pembe_cin")
            self.assertEqual(m_by_id["inv-gin-beefeater-pink"]["status"], "Yarım")
            self.assertEqual(m_by_id["inv-vodka-absolut-pears"]["ingredient_key"], "armutlu_votka")
            self.assertEqual(m_by_id["inv-vodka-absolut-pears"]["status"], "Dolu")

        # 3. Multimodal vision chat (mocked SDK) + multi-recipe JSON array parser + keyless safe mode + corrupt image
        raw_multi = (
            "İki tarif çıkardım:\n```json\n"
            '{"recipes": ['
            '{"name": "Tarif Bir", "category": "Cin", "method": "Shake", "glass": "Coupe", "ingredients": [{"ingredient_key": "cin", "name": "Cin", "amount_cl": 5, "default_abv": 40}]},'
            '{"name": "Tarif İki", "category": "Votka", "method": "Build", "glass": "Highball", "ingredients": [{"ingredient_key": "votka", "name": "Votka", "amount_cl": 4, "default_abv": 40}]}'
            "]}\n```"
        )
        rep, first, all_r = _extract_reply_and_recipes(raw_multi)
        self.assertIn("İki tarif", rep)
        self.assertEqual(first["name"], "Tarif Bir")
        self.assertEqual([r["name"] for r in all_r], ["Tarif Bir", "Tarif İki"])

        buf = io.BytesIO()
        Image.new("RGB", (120, 80), (200, 140, 50)).save(buf, format="PNG")
        valid_b64 = base64.b64encode(buf.getvalue()).decode("ascii")

        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            # Keyless safe mode with image should not crash
            keyless_settings = Settings(
                is_ha_mode=False,
                data_dir=Path(tmp),
                seed_dir=SEED_DIR,
                static_dir=STATIC_DIR,
                uploads_dir=Path(tmp) / "uploads",
                options_path=Path(tmp) / "nonexistent.json",
                gemini_api_key="",
                gemini_model="gemini-3.5-flash-lite",
                guest_menu_base_url="",
                allow_direct_admin=True,
                trusted_ingress_ips=frozenset({"127.0.0.1"}),
            )
            kr = chat_with_bartender(
                BartenderChatRequest(message="", image_base64=valid_b64, image_mime_type="image/png"),
                keyless_settings,
                store,
            )
            self.assertFalse(kr["configured"])
            self.assertEqual(kr["suggested_recipes"], [])

            # Mocked genai.Client verifies image payload & bottle note prompt injection
            inv_items = store.get_inventory()
            for it in inv_items:
                if it.id == "inv-gin-bombay":
                    it.status = "Dolu"
                    it.rebuy_flag = "rebuy"
                    it.personal_note = "Tonikle efsane"
                    break
            store.save_inventory(inv_items)
            prompt = build_system_prompt(store.get_inventory(), store.get_recipes(), store.get_profile(), store.get_knowledge())
            self.assertIn("[★ Tekrar Al]", prompt)
            self.assertIn("Tonikle efsane", prompt)

            captured = {}

            class FakeInteraction:
                output_text = raw_multi

            class FakeClient:
                def __init__(self, **kw):
                    pass

                def __enter__(self):
                    return self

                def __exit__(self, *a):
                    return False

                class _Interactions:
                    @staticmethod
                    def create(**kw):
                        captured.update(kw)
                        return FakeInteraction()

                interactions = _Interactions()

            class FakeGenai:
                Client = FakeClient

            live_settings = Settings(
                is_ha_mode=False,
                data_dir=Path(tmp),
                seed_dir=SEED_DIR,
                static_dir=STATIC_DIR,
                uploads_dir=Path(tmp) / "uploads",
                options_path=Path(tmp) / "nonexistent.json",
                gemini_api_key="fake-key",
                gemini_model="gemini-3.5-flash-lite",
                guest_menu_base_url="",
                allow_direct_admin=True,
                trusted_ingress_ips=frozenset({"127.0.0.1"}),
            )
            with patch("app.ai_bartender._try_import_genai", return_value=FakeGenai):
                # Corrupt image fails gracefully
                bad = chat_with_bartender(
                    BartenderChatRequest(message="", image_base64="not-valid-base64!!!"),
                    live_settings,
                    store,
                )
                self.assertIn("Görsel okunamadı", bad["reply"])

                # Valid vision call sends multimodal array and returns 2 recipes
                ok = chat_with_bartender(
                    BartenderChatRequest(message="Defteri oku", image_base64=valid_b64, image_mime_type="image/png"),
                    live_settings,
                    store,
                )
                self.assertIsInstance(captured["input"], list)
                self.assertEqual(captured["input"][0]["type"], "text")
                self.assertEqual(captured["input"][1]["type"], "image")
                self.assertEqual(captured["input"][1]["mime_type"], "image/jpeg")
                self.assertEqual(len(ok["suggested_recipes"]), 2)
                self.assertEqual(ok["suggested_recipe"]["name"], "Tarif Bir")

        # 4. Live API: bottle notes PATCH, edited seed recipe export/import (recipe_overrides), and /reset
        with tempfile.TemporaryDirectory() as tmp1, tempfile.TemporaryDirectory() as tmp2:
            proc1, base1 = self._spawn({"BAROS_OPTIONS_PATH": str(Path(tmp1) / "missing.json"), "BAROS_DATA_DIR": tmp1, "ALLOW_DIRECT_ADMIN": "true"})
            try:
                # Update bottle note + rebuy_flag
                c_inv, _, inv_raw = _http_req(
                    f"{base1}/api/inventory/inv-gin-bombay",
                    method="PATCH",
                    data=json.dumps({"status": "Dolu", "personal_note": "Harika denge", "rebuy_flag": "rebuy"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_inv, 200)
                upd_inv = json.loads(inv_raw.decode("utf-8"))
                self.assertEqual(upd_inv["rebuy_flag"], "rebuy")
                self.assertEqual(upd_inv["personal_note"], "Harika denge")

                # Edit seed recipe (abbey) + add note/rating/made
                _, _, abbey_raw = _http_req(f"{base1}/api/recipes")
                abbey = next(r for r in json.loads(abbey_raw.decode("utf-8"))["recipes"] if r["id"] == "abbey")
                abbey_mod = {
                    "name": "Abbey",
                    "category": abbey["category"],
                    "style": abbey["style"],
                    "method": abbey["method"],
                    "glass": abbey["glass"],
                    "description": "Kişiselleştirilmiş Abbey",
                    "instructions": abbey["instructions"],
                    "adaptation_note": "Az portakal suyu",
                    "ice_note": abbey["ice_note"],
                    "garnish": abbey["garnish"],
                    "story": abbey["story"],
                    "pairing": abbey["pairing"],
                    "tags": abbey["tags"],
                    "techniques": ["Büyük Küp"],
                    "taste": abbey["taste"],
                    "ingredients": [{"ingredient_key": "cin", "name": "Cin", "amount_cl": 5.5, "top_up_cl": 0, "display_amount": "5.5 cl", "default_abv": 40, "optional": False}],
                    "visual": abbey["visual"],
                }
                c_put, _, put_raw = _http_req(f"{base1}/api/recipes/abbey", method="PUT", data=json.dumps(abbey_mod).encode("utf-8"), headers={"Content-Type": "application/json"})
                self.assertEqual(c_put, 200)
                self.assertEqual(json.loads(put_raw.decode("utf-8"))["source"], "edited")
                _http_req(f"{base1}/api/recipes/abbey/notes", method="PATCH", data=json.dumps({"rating": 5, "tasting_note": "Müthiş"}).encode("utf-8"), headers={"Content-Type": "application/json"})
                _http_req(f"{base1}/api/recipes/abbey/made", method="POST")

                # Export includes recipe_overrides with abbey
                c_exp, _, exp_raw = _http_req(f"{base1}/api/profile/export")
                self.assertEqual(c_exp, 200)
                bundle = json.loads(exp_raw.decode("utf-8"))
                self.assertEqual([r["id"] for r in bundle["recipe_overrides"]], ["abbey"])

                # Reset restores seed 4.5 cl while preserving rating/note/made_count
                c_rst, _, rst_raw = _http_req(f"{base1}/api/recipes/abbey/reset", method="POST")
                self.assertEqual(c_rst, 200)
                restored = json.loads(rst_raw.decode("utf-8"))
                self.assertEqual(restored["source"], "seed")
                self.assertEqual(restored["ingredients"][0]["amount_cl"], 4.5)
                self.assertEqual(restored["rating"], 5)
                self.assertEqual(restored["tasting_note"], "Müthiş")
                self.assertEqual(restored["made_count"], 1)

                # Empty AI chat rejected with 400
                c_ai, _, _ = _http_req(f"{base1}/api/ai/chat", method="POST", data=b'{"message":""}', headers={"Content-Type": "application/json"})
                self.assertEqual(c_ai, 400)
            finally:
                proc1.terminate()
                proc1.wait(timeout=5)

            # Import bundle into fresh server -> recipe_overrides and bottle notes survive!
            proc2, base2 = self._spawn({"BAROS_OPTIONS_PATH": str(Path(tmp2) / "missing.json"), "BAROS_DATA_DIR": tmp2, "ALLOW_DIRECT_ADMIN": "true"})
            try:
                c_imp, _, imp_raw = _http_req(f"{base2}/api/profile/import", method="POST", data=exp_raw, headers={"Content-Type": "application/json"})
                self.assertEqual(c_imp, 200)
                self.assertEqual(json.loads(imp_raw.decode("utf-8"))["recipe_overrides_count"], 1)
                _, _, recs2_raw = _http_req(f"{base2}/api/recipes")
                abbey2 = next(r for r in json.loads(recs2_raw.decode("utf-8"))["recipes"] if r["id"] == "abbey")
                self.assertEqual(abbey2["source"], "edited")
                self.assertEqual(abbey2["ingredients"][0]["amount_cl"], 5.5)
                _, _, inv2_raw = _http_req(f"{base2}/api/inventory")
                bombay2 = next(i for i in json.loads(inv2_raw.decode("utf-8")) if i["id"] == "inv-gin-bombay")
                self.assertEqual(bombay2["rebuy_flag"], "rebuy")
                self.assertEqual(bombay2["personal_note"], "Harika denge")
            finally:
                proc2.terminate()
                proc2.wait(timeout=5)


    def test_v181_taste_profiles_audit_and_wine_badge(self) -> None:
        # 1. "Öncelikli" pill removed from guide.js
        guide_js = (STATIC_DIR / "js" / "guide.js").read_text(encoding="utf-8")
        self.assertNotIn("Öncelikli", guide_js)

        # 2. All 246 inventory items resolve accurately without false cross-matches
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            inv = store.get_inventory()
            recs = store.get_recipes()
            kn = store.get_knowledge()
            tp = kn["tasting_profiles"]
            by_brand = tp["by_brand"]
            by_key = tp["by_key"]

            def resolve_py(item):
                b = (item.brand or "").strip().lower()
                n = (item.name or "").strip().lower()
                title = b if (b and b != n) else n
                for c in (b, title, n):
                    if c and c in by_brand:
                        return by_brand[c]
                ik = (item.ingredient_key or "").strip().lower()
                no_substr = {
                    "alkolsuz_cin", "alkolsuz_bira", "pembe_cin", "narenciye_cin",
                    "roze_sarap", "prosecco", "cava", "kopuklu_sarap",
                    "armutlu_votka", "ahududulu_votka", "narenciye_votka",
                    "vanilyali_votka", "meyveli_votka", "biberli_votka",
                }
                is_wine = item.category.startswith("Şarap") or item.category.startswith("Köpüklü")
                if item.track_mode != "count" and float(item.abv or 0) > 0 and ik not in no_substr:
                    for bk in sorted(by_brand.keys(), key=len, reverse=True):
                        if len(bk) < 4:
                            continue
                        cand = by_brand[bk]
                        if is_wine != ("Gövde" in (cand.get("bars") or {})):
                            continue
                        if any(bk in c for c in (b, title, n) if c):
                            return cand
                return by_key[ik]

            self.assertEqual(len(inv), 296)
            by_id = {it.id: resolve_py(it) for it in inv}
            self.assertNotIn("43.1", by_id["inv-zero-gin"]["taste_desc"])
            self.assertEqual(by_id["inv-zero-gin"]["mode"], "mixer")
            self.assertNotIn("kırmızı üzüm", by_id["inv-wine-rose-kalecik"]["taste_desc"].lower())
            self.assertEqual(by_id["inv-wine-rose-kalecik"]["mode"], "wine")
            self.assertIn("köpük", by_id["inv-sparkling-tr"]["taste_desc"].lower())
            self.assertNotIn("london dry", by_id["inv-gin-beefeater-pink"]["taste_desc"].lower())
            self.assertLessEqual(by_id["inv-wine-red-pinot-noir"]["bars"]["Tanen"], 2)
            self.assertIn("yarı tatlı", by_id["inv-wine-white-moscato"]["taste_desc"].lower())
            self.assertNotIn("blanco", by_id["inv-tequila-don-julio-anejo"]["taste_desc"].lower())
            self.assertNotIn("blanco", by_key["tekila"]["taste_desc"].lower().replace("blanco taze", ""))

            # 3. Exactly 3 uniform bar schemas across all tasting_profiles (excluding _default)
            schemas = {
                tuple(v["bars"].keys())
                for d in (by_brand, by_key)
                for k, v in d.items()
                if k != "_default"
            }
            self.assertEqual(
                schemas,
                {
                    ("Sertlik", "Tatlılık", "Aromatiklik", "Yumuşaklık"),
                    ("Gövde", "Asidite", "Tanen", "Meyvemsilik"),
                    ("Tatlılık", "Ekşilik", "Ferahlık", "Aromatiklik"),
                },
            )

            # 4. All 115 cocktails pass strict taste-vs-tag-vs-ABV invariants
            from app.models import ProfileSettings
            ev = evaluate_all_recipes(recs, inv, ProfileSettings())
            self.assertEqual(len(ev), 115)
            for r in ev:
                t = r["taste"]
                tags = set(r["tags"])
                abv = r["estimated_abv"]
                if abv == 0:
                    self.assertEqual(t["sertlik"], 1, f"{r['id']}: 0% ABV should have sertlik=1")
                if "Acı/Bitter" in tags:
                    self.assertGreaterEqual(t["aci"], 3, f"{r['id']}: Acı/Bitter requires aci>=3")
                if "Tatlı" in tags:
                    self.assertGreaterEqual(t["tatli"], 3, f"{r['id']}: Tatlı requires tatli>=3")
                if "Ekşi" in tags:
                    self.assertGreaterEqual(t["eksi"], 3, f"{r['id']}: Ekşi requires eksi>=3")
                if t["aci"] >= 4:
                    self.assertIn("Acı/Bitter", tags, f"{r['id']}: aci>=4 requires Acı/Bitter tag")
                if abv >= 22:
                    self.assertGreaterEqual(t["sertlik"], 4, f"{r['id']}: abv>=22 requires sertlik>=4")
                    self.assertIn("Sert", tags, f"{r['id']}: abv>=22 requires Sert tag")

            # 5. _sync_seed_recipes upgrades stale taste/tags on untouched seed recipes without touching edited overrides
            stale_recs = []
            for r in recs:
                d = r.model_dump()
                if d["id"] == "bloody-mary":
                    d["source"] = "seed"
                    d["taste"] = {"tatli": 1, "eksi": 3, "aci": 2, "sertlik": 3, "ferahlik": 3}
                    d["tags"] = ["Baharatlı", "Ferah", "Acı/Bitter"]
                    d["rating"] = 4
                    d["tasting_note"] = "Kişisel not"
                elif d["id"] == "gin-martini":
                    d["source"] = "edited"
                    d["taste"] = {"tatli": 1, "eksi": 1, "aci": 4, "sertlik": 5, "ferahlik": 2}
                    d["tags"] = ["Sert", "Acı/Bitter"]
                stale_recs.append(d)
            (Path(tmp) / "recipes.json").write_text(json.dumps(stale_recs, ensure_ascii=False), encoding="utf-8")
            store2 = DataStore(Path(tmp), SEED_DIR)
            store2.ensure_initialized()
            r_map = {r.id: r for r in store2.get_recipes()}
            self.assertEqual(r_map["bloody-mary"].taste.aci, 1)
            self.assertEqual(r_map["bloody-mary"].tags, ["Baharatlı", "Ekşi", "Ferah"])
            self.assertEqual(r_map["bloody-mary"].rating, 4)
            self.assertEqual(r_map["bloody-mary"].tasting_note, "Kişisel not")
            self.assertEqual(r_map["gin-martini"].source, "edited")
            self.assertEqual(r_map["gin-martini"].taste.aci, 4)
            self.assertEqual(r_map["gin-martini"].tags, ["Sert", "Acı/Bitter"])


    def test_v190_smart_suggestions_hide_restore_low_sugar_ai_shopping_and_shelf_scan(self) -> None:
        import base64
        from unittest.mock import patch

        from app.ai_bartender import _extract_reply_and_payloads, build_system_prompt, chat_with_bartender
        from app.models import BartenderChatRequest

        # 1. ProfileSettings hidden lists & custom_shopping_suggestions persist + export/import round-trip
        with tempfile.TemporaryDirectory() as tmp1, tempfile.TemporaryDirectory() as tmp2:
            proc1, base1 = self._spawn({
                "BAROS_OPTIONS_PATH": str(Path(tmp1) / "missing.json"),
                "BAROS_DATA_DIR": tmp1,
                "ALLOW_DIRECT_ADMIN": "true",
            })
            try:
                _, _, prof_raw = _http_req(f"{base1}/api/profile")
                prof = json.loads(prof_raw.decode("utf-8"))
                prof["hidden_recipe_ids"] = ["negroni", "negroni", "  gin-martini  "]
                prof["hidden_inventory_ids"] = ["inv-gin-bombay", "inv-gin-bombay"]
                prof["hidden_suggestion_keys"] = ["Campari", "campari", "name:Özel Test"]
                prof["custom_shopping_suggestions"] = [
                    {
                        "id": "csug-1",
                        "name": "Maraschino Likörü",
                        "ingredient_key": "MARASCHINO",
                        "category": "Likör & Aperatif",
                        "reason": "Last Word için",
                    }
                ]
                c_put, _, put_raw = _http_req(
                    f"{base1}/api/profile",
                    method="PUT",
                    data=json.dumps(prof).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_put, 200)
                saved = json.loads(put_raw.decode("utf-8"))
                self.assertEqual(saved["hidden_recipe_ids"], ["negroni", "gin-martini"])
                self.assertEqual(saved["hidden_inventory_ids"], ["inv-gin-bombay"])
                self.assertEqual(saved["hidden_suggestion_keys"], ["campari", "name:özel test"])
                self.assertEqual(saved["custom_shopping_suggestions"][0]["ingredient_key"], "maraschino")

                c_exp, _, exp_raw = _http_req(f"{base1}/api/profile/export")
                self.assertEqual(c_exp, 200)
                exp_bundle = json.loads(exp_raw.decode("utf-8"))
                self.assertEqual(exp_bundle["profile"]["hidden_recipe_ids"], ["negroni", "gin-martini"])
            finally:
                proc1.terminate()
                proc1.wait(timeout=5)

            proc2, base2 = self._spawn({
                "BAROS_OPTIONS_PATH": str(Path(tmp2) / "missing.json"),
                "BAROS_DATA_DIR": tmp2,
                "ALLOW_DIRECT_ADMIN": "true",
            })
            try:
                c_imp, _, _ = _http_req(
                    f"{base2}/api/profile/import",
                    method="POST",
                    data=exp_raw,
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_imp, 200)
                _, _, p2_raw = _http_req(f"{base2}/api/profile")
                p2 = json.loads(p2_raw.decode("utf-8"))
                self.assertEqual(p2["hidden_recipe_ids"], ["negroni", "gin-martini"])
                self.assertEqual(p2["hidden_inventory_ids"], ["inv-gin-bombay"])
                self.assertEqual(p2["hidden_suggestion_keys"], ["campari", "name:özel test"])
                self.assertEqual(len(p2["custom_shopping_suggestions"]), 1)
            finally:
                proc2.terminate()
                proc2.wait(timeout=5)

        # 2. AI shopping_suggestions & Vision stock_updates extraction + catalog hint + mocked SDK call
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            inv = store.get_inventory()
            recs = store.get_recipes()
            prof = store.get_profile()
            kn = store.get_knowledge()

            prompt_plain = build_system_prompt(inv, recs, prof, kn, include_catalog_hint=False)
            prompt_vision = build_system_prompt(inv, recs, prof, kn, include_catalog_hint=True)
            self.assertNotIn("BAROS ŞİŞE KATALOG REFERANSI", prompt_plain)
            self.assertIn("BAROS ŞİŞE KATALOG REFERANSI", prompt_vision)
            self.assertIn("inv-gin-bombay", prompt_vision)

            shop_raw = (
                "İşte alışveriş önerilerin:\n```json\n"
                '{"shopping_suggestions": ['
                '{"name": "Angostura Bitters", "ingredient_key": "angostura_bitters", "category": "Bitterler", "reason": "Derinlik katar"},'
                '{"name": "Ginger Ale", "ingredient_key": "ginger_ale", "category": "Gazoz", "reason": "Highball için"}'
                "]}\n```"
            )
            rep_s, rec_s, recs_s, shops_s, stocks_s = _extract_reply_and_payloads(shop_raw, inventory=inv)
            self.assertIn("alışveriş", rep_s.lower())
            self.assertIsNone(rec_s)
            self.assertEqual(recs_s, [])
            self.assertEqual(len(shops_s), 2)
            self.assertEqual(stocks_s, [])
            self.assertEqual(shops_s[0]["ingredient_key"], "angostura_bitters")

            stock_raw = (
                "Rafta iki şişe gördüm:\n```json\n"
                '{"stock_updates": ['
                '{"inventory_id": "inv-gin-bombay", "name": "London Dry Cin", "brand": "Bombay Sapphire", "ingredient_key": "cin", "category": "Cin", "abv": 40, "status": "Yarım", "note": "Yarı dolu"},'
                '{"inventory_id": null, "name": "Bilinmeyen Butik Cin", "brand": "Atelier X", "ingredient_key": "cin", "category": "Cin", "abv": 42, "status": "Dipte", "note": "Katalog dışı"}'
                "]}\n```"
            )
            _, rec_st, recs_st, shops_st, stocks_st = _extract_reply_and_payloads(stock_raw, inventory=inv)
            self.assertIsNone(rec_st)
            self.assertEqual(recs_st, [])
            self.assertEqual(shops_st, [])
            self.assertEqual(len(stocks_st), 2)
            self.assertFalse(stocks_st[0]["is_new"])
            self.assertEqual(stocks_st[0]["inventory_id"], "inv-gin-bombay")
            self.assertEqual(stocks_st[0]["status"], "Yarım")
            self.assertTrue(stocks_st[1]["is_new"])
            self.assertIsNone(stocks_st[1]["inventory_id"])
            self.assertEqual(stocks_st[1]["status"], "Dipte")

            buf = io.BytesIO()
            Image.new("RGB", (64, 64), (100, 150, 200)).save(buf, format="PNG")
            valid_b64 = base64.b64encode(buf.getvalue()).decode("ascii")

            captured_sys = {}

            class FakeResp:
                output_text = stock_raw

            class FakeClient:
                def __init__(self, **kw):
                    pass
                def __enter__(self):
                    return self
                def __exit__(self, *a):
                    return False
                class _Interactions:
                    @staticmethod
                    def create(**kw):
                        captured_sys["sys"] = kw.get("system_instruction", "")
                        return FakeResp()
                interactions = _Interactions()

            class FakeGenai:
                Client = FakeClient

            settings = Settings(
                is_ha_mode=False,
                data_dir=Path(tmp),
                seed_dir=SEED_DIR,
                static_dir=STATIC_DIR,
                uploads_dir=Path(tmp) / "uploads",
                options_path=Path(tmp) / "nonexistent.json",
                gemini_api_key="fake-key",
                gemini_model="gemini-3.5-flash-lite",
                guest_menu_base_url="",
                allow_direct_admin=True,
                trusted_ingress_ips=frozenset({"127.0.0.1"}),
            )
            with patch("app.ai_bartender._try_import_genai", return_value=FakeGenai):
                out = chat_with_bartender(
                    BartenderChatRequest(message="Rafı tara", image_base64=valid_b64, image_mime_type="image/png"),
                    settings,
                    store,
                )
            self.assertIn("BAROS ŞİŞE KATALOG REFERANSI", captured_sys["sys"])
            self.assertEqual(len(out["suggested_stock_updates"]), 2)
            self.assertEqual(out["suggested_shopping"], [])

        # 3. Frontend hooks & strict relative path check
        idx_html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
        for marker in (
            "btnShowHiddenRecipes",
            "btnCopyShoppingList",
            "btnToggleLowSugar",
            "hiddenItemsOverlay",
            'data-ai-vision-mode="shelf"',
            "Alışveriş önerisi iste",
        ):
            self.assertIn(marker, idx_html, f"Missing marker in index.html: {marker}")


    def test_v191_recipe_audit_pina_colada_neutral_onboarding_and_ai_food_picker(self) -> None:
        from app.storage import KEY_TO_CATEGORY, migrate_inventory_list

        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            inv = store.get_inventory()
            recs = store.get_recipes()
            kn = store.get_knowledge()
            prof = store.get_profile()

            inv_keys = {i.ingredient_key for i in inv}
            by_id = {r.id: r for r in recs}

            # 1. Zero missing keys and accurate categories across all 115 recipes
            self.assertEqual(len(recs), 115)
            self.assertEqual(len(inv), 296)
            for r in recs:
                for ing in r.ingredients:
                    self.assertIn(
                        ing.ingredient_key,
                        inv_keys,
                        f"{r.id} references missing ingredient_key {ing.ingredient_key}",
                    )

            self.assertEqual(by_id["spicy-peach-fizz"].category, "Likör & Aperatif")
            self.assertNotIn("viski", by_id["spicy-peach-fizz"].story.lower())
            self.assertEqual(by_id["becherovka-tonic"].category, "Likör & Aperatif")

            # 2. Classic vs. Whiskey Piña Colada split
            pc_classic = by_id["pina-colada-classic"]
            self.assertEqual(pc_classic.name, "Piña Colada (Klasik)")
            self.assertEqual(pc_classic.category, "Rom")
            self.assertEqual(pc_classic.style, "Klasik")
            self.assertEqual(
                {i.ingredient_key for i in pc_classic.ingredients if not i.optional},
                {"beyaz_rom", "hindistan_cevizi_kremasi", "ananas_suyu"},
            )
            pc_coffee = by_id["pine-colada-coffee"]
            self.assertEqual(pc_coffee.name, "Viskili Piña Colada (Kahveli)")
            self.assertEqual(pc_coffee.category, "Viski")
            self.assertEqual(pc_coffee.style, "Deneysel")
            self.assertNotIn("ananas", pc_coffee.story.lower())

            # 3. Other audited recipe fixes
            coastal_keys = {i.ingredient_key for i in by_id["coastal-highball"].ingredients}
            self.assertIn("tuz", coastal_keys)
            self.assertNotIn("deniz_tuzu", coastal_keys)
            tommy_agave = next(i for i in by_id["tommys-margarita"].ingredients if i.name == "Agave Şurubu")
            self.assertEqual(tommy_agave.ingredient_key, "agave_surubu")
            self.assertEqual(by_id["pink-daiquiri"].name, "Pink Gin Daiquiri")
            self.assertEqual(by_id["dr-funk"].style, "İmza")
            self.assertIn("çilekli soda", by_id["pink-suzy"].instructions.lower())
            self.assertIn("şurupsuz", by_id["limoncello-french-75"].description.lower())
            self.assertTrue(any(i.ingredient_key == "seker_surubu" for i in by_id["gin-fizz"].ingredients))
            self.assertIn("gin rickey", by_id["gin-fizz"].adaptation_note.lower())
            palazzo_peach = next(i for i in by_id["palazzo-jungle"].ingredients if i.ingredient_key == "seftali_likoru")
            self.assertEqual(palazzo_peach.name, "Şeftali Likörü (veya Safari)")
            atw_mint = next(i for i in by_id["around-the-world"].ingredients if i.ingredient_key == "nane_likoru")
            self.assertEqual(atw_mint.amount_cl, 2.0)

            # 4. Coconut cream exists in inventory, KEY_TO_CATEGORY, and knowledge.json
            self.assertIn("hindistan_cevizi_kremasi", inv_keys)
            self.assertEqual(KEY_TO_CATEGORY.get("hindistan_cevizi_kremasi"), "Sos & Süt Ürünleri")
            cc_prof = kn["tasting_profiles"]["by_key"]["hindistan_cevizi_kremasi"]
            self.assertEqual(cc_prof["mode"], "mixer")
            self.assertEqual(
                tuple(cc_prof["bars"].keys()),
                ("Tatlılık", "Ekşilik", "Ferahlık", "Aromatiklik"),
            )

            # 5. Neutral fresh seed/profile.json
            self.assertEqual(prof.owner_name, "Ev Barım")
            self.assertEqual(prof.preferences_note, "")
            self.assertEqual(prof.substitutions, [])
            self.assertEqual(prof.avoid_rules, [])
            raw_prof = (SEED_DIR / "profile.json").read_text(encoding="utf-8").lower()
            self.assertNotIn("nahit", raw_prof)

            # 6. _sync_seed_recipes upgrades stale v1.9.0 seed recipes while preserving ratings/notes/edited overrides
            stale_list = []
            for r in recs:
                if r.id == "pina-colada-classic":
                    continue
                d = r.model_dump()
                if d["id"] == "pine-colada-coffee":
                    d["name"] = "Pine Colada (Kahveli Viski)"
                    d["story"] = "Ananas ve kahvenin eski hikayesi."
                    d["rating"] = 5
                    d["tasting_note"] = "Kişisel favori"
                elif d["id"] == "spicy-peach-fizz":
                    d["category"] = "Viski"
                elif d["id"] == "coastal-highball":
                    for ing in d["ingredients"]:
                        if ing["ingredient_key"] == "tuz":
                            ing["ingredient_key"] = "deniz_tuzu"
                elif d["id"] == "becherovka-tonic":
                    d["source"] = "edited"
                    d["category"] = "Viski"
                stale_list.append(d)
            (Path(tmp) / "recipes.json").write_text(json.dumps(stale_list, ensure_ascii=False), encoding="utf-8")
            store2 = DataStore(Path(tmp), SEED_DIR)
            store2.ensure_initialized()
            r2 = {r.id: r for r in store2.get_recipes()}
            self.assertIn("pina-colada-classic", r2)
            self.assertEqual(r2["pine-colada-coffee"].name, "Viskili Piña Colada (Kahveli)")
            self.assertEqual(r2["pine-colada-coffee"].rating, 5)
            self.assertEqual(r2["pine-colada-coffee"].tasting_note, "Kişisel favori")
            self.assertEqual(r2["spicy-peach-fizz"].category, "Likör & Aperatif")
            self.assertIn("tuz", {i.ingredient_key for i in r2["coastal-highball"].ingredients})
            self.assertEqual(r2["becherovka-tonic"].source, "edited")
            self.assertEqual(r2["becherovka-tonic"].category, "Viski")

            # 7. migrate_inventory_list appends mix-coconut-cream when missing
            seed_inv_raw = json.loads((SEED_DIR / "inventory.json").read_text(encoding="utf-8"))
            old_inv = [x for x in seed_inv_raw if x["id"] != "mix-coconut-cream"]
            mig_inv, changed = migrate_inventory_list(old_inv, seed_inv_raw, append_missing=True)
            self.assertTrue(changed)
            self.assertIn("mix-coconut-cream", {x["id"] for x in mig_inv})

        # 8. Frontend markers: onboarding presets, search normalization, shoppingSuggestOpen, colada family, AI food picker order
        core_js = (STATIC_DIR / "js" / "core.js").read_text(encoding="utf-8")
        self.assertIn("QUICK_SETUP_SUBSTITUTIONS", core_js)
        self.assertIn("QUICK_SETUP_AVOIDS", core_js)
        self.assertIn("normalizeSearchText", core_js)
        self.assertIn("shoppingSuggestOpen", core_js)

        modal_js = (STATIC_DIR / "js" / "recipe-modal.js").read_text(encoding="utf-8")
        self.assertIn('["colada"]', modal_js)

        prof_js = (STATIC_DIR / "js" / "profile-shopping.js").read_text(encoding="utf-8")
        self.assertIn("state.shoppingSuggestOpen", prof_js)
        self.assertIn("data-quick-add-sub", prof_js)
        self.assertIn("data-quick-add-avoid", prof_js)

        idx_html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
        for m in ("btnAiFoodPairing", "aiFoodPicker", "data-ai-food=", "aiFoodCustomInput"):
            self.assertIn(m, idx_html)
        p_pre = idx_html.index("Yemek öncesi (Aperatif)")
        p_food = idx_html.index("Yiyecekle ▾")
        p_post = idx_html.index("Yemek sonrası (Digestif)")
        p_low = idx_html.index("Dipte kalan şişeleri erit")
        p_shop = idx_html.index("Alışveriş önerisi iste")
        p_vis = idx_html.index("Defterden Tarif Çıkar")
        self.assertTrue(p_pre < p_food < p_post < p_low < p_shop < p_vis)


    def test_v192_substitutions_unstocked_turkish_keys_en_menu_and_clear_preset(self) -> None:
        from app.main import BUILT_IN_MENU_PRESETS
        from app.models import ProfileSettings, SubstitutionRule

        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            recs = store.get_recipes()
            inv = store.get_inventory()

            # 1. Cosmopolitan with kizilcik_suyu -> visne_suyu enabled and visne_suyu OUT OF STOCK
            for it in inv:
                if it.ingredient_key in ("votka", "cointreau", "lime_suyu"):
                    it.status = "Dolu"
                    if it.track_mode == "count":
                        it.quantity = 3
            prof = ProfileSettings(
                substitutions=[
                    SubstitutionRule(
                        id="sub-cran-cherry",
                        from_key="kizilcik_suyu",
                        from_name="Kızılcık Suyu",
                        to_key="visne_suyu",
                        to_name="Vişne Suyu",
                        label="İkame: Vişne Suyu",
                        note="Vişne daha tatlı olduğundan gerekirse limonu 0.5 cl artırın.",
                        enabled=True,
                    )
                ]
            )
            ev = evaluate_all_recipes(recs, inv, prof)
            cosmo = next(r for r in ev if r["id"] == "cosmopolitan")
            self.assertFalse(cosmo["can_make"])
            self.assertTrue(
                any(s["badge_label"] == "İkame: Vişne Suyu" and s["in_stock"] is False for s in cosmo["substitutions_used"]),
                f"Expected unstocked substitution badge on cosmopolitan: {cosmo['substitutions_used']}",
            )
            self.assertEqual(cosmo["missing_ingredients"][0]["key"], "visne_suyu")
            self.assertEqual(cosmo["missing_ingredients"][0]["name"], "Vişne Suyu")
            self.assertEqual(cosmo["missing_ingredients"][0]["original_key"], "kizilcik_suyu")
            cran_ing = next(i for i in cosmo["ingredients"] if i["ingredient_key"] == "kizilcik_suyu")
            self.assertTrue(cran_ing["substitution_configured"])
            self.assertEqual(cran_ing["effective_key"], "visne_suyu")
            self.assertEqual(cran_ing["effective_name"], "Vişne Suyu")
            self.assertTrue(bool(cran_ing["substitution_note"]))
            one_groups = {g["ingredient_key"]: g for g in analyze_one_missing(ev)}
            self.assertIn("visne_suyu", one_groups)
            self.assertIn("cosmopolitan", {r["id"] for r in one_groups["visne_suyu"]["recipes"]})

            # 2. Turkish / non-ASCII substitution rule matches Cosmopolitan when visne_suyu is stocked
            inv_stocked = store.get_inventory()
            for it in inv_stocked:
                if it.ingredient_key in ("votka", "cointreau", "lime_suyu", "visne_suyu"):
                    it.status = "Dolu"
                    if it.track_mode == "count":
                        it.quantity = 2
            prof_tr = ProfileSettings(
                substitutions=[
                    SubstitutionRule(
                        id="sub-tr-keys",
                        from_key="Kızılcık Suyu",
                        from_name="Kızılcık Suyu",
                        to_key="Vişne Suyu",
                        to_name="Vişne Suyu",
                        label="İkame: Vişne Suyu",
                        enabled=True,
                    )
                ]
            )
            cosmo_tr = next(r for r in evaluate_all_recipes(recs, inv_stocked, prof_tr) if r["id"] == "cosmopolitan")
            self.assertTrue(cosmo_tr["can_make"])
            cran_tr = next(i for i in cosmo_tr["ingredients"] if i["ingredient_key"] == "kizilcik_suyu")
            self.assertTrue(cran_tr["used_substitution"])
            self.assertEqual(cran_tr["substitution_label"], "İkame: Vişne Suyu")

            # 3. Explicit user substitution takes priority over BUILT_IN_EQUIVALENTS
            inv_prio = store.get_inventory()
            for it in inv_prio:
                if it.ingredient_key in ("beyaz_rom", "lime_suyu", "bal_surubu", "agave_surubu"):
                    it.status = "Dolu"
                    if it.track_mode == "count":
                        it.quantity = 2
            prof_prio = ProfileSettings(
                substitutions=[
                    SubstitutionRule(
                        id="sub-sugar-honey",
                        from_key="seker_surubu",
                        from_name="Şeker Şurubu",
                        to_key="bal_surubu",
                        to_name="Bal Şurubu",
                        label="İkame: Bal Şurubu",
                        enabled=True,
                    )
                ]
            )
            daiq = next(r for r in evaluate_all_recipes(recs, inv_prio, prof_prio) if r["id"] == "classic-white-daiquiri")
            self.assertTrue(daiq["can_make"])
            sugar_ing = next(i for i in daiq["ingredients"] if i["ingredient_key"] == "seker_surubu")
            self.assertTrue(sugar_ing["used_substitution"])
            self.assertEqual(sugar_ing["effective_key"], "bal_surubu")
            self.assertEqual(sugar_ing["substitution_label"], "İkame: Bal Şurubu")

        # 4. Built-in preset rename (no Speakeasy) + EN titles/subtitles
        for p in BUILT_IN_MENU_PRESETS:
            self.assertNotIn("speakeasy", p.name.lower())
            self.assertNotIn("speakeasy", p.title.lower())
            self.assertTrue(p.title_en.strip(), f"Missing title_en on {p.id}")
            self.assertTrue(p.subtitle_en.strip(), f"Missing subtitle_en on {p.id}")
        klasik = next(p for p in BUILT_IN_MENU_PRESETS if p.id == "preset-speakeasy-klasik")
        self.assertEqual(klasik.name, "Klasikler")
        self.assertEqual(klasik.title, "Klasikler")
        self.assertEqual(klasik.title_en, "Classics")

        # 5. Live server: apply Zero-Proof preset -> GET /api/menu returns EN fields -> clear preset works
        with tempfile.TemporaryDirectory() as tmp:
            proc, base = self._spawn({
                "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
                "BAROS_DATA_DIR": tmp,
                "ALLOW_DIRECT_ADMIN": "true",
            })
            try:
                code, _, raw = _http_req(f"{base}/api/menu/presets/preset-alkolsuz-secki/apply", method="POST")
                self.assertEqual(code, 200)
                m_code, _, m_raw = _http_req(f"{base}/api/menu")
                self.assertEqual(m_code, 200)
                m_data = json.loads(m_raw.decode("utf-8"))
                self.assertEqual(m_data["title"], "Alkolsüz Kokteyl Menüsü")
                self.assertEqual(m_data["title_en"], "Zero-Proof Cocktail Menu")
                self.assertEqual(m_data["subtitle_en"], "0% ABV · Fresh citrus, garden herbs & botanical notes")

                c_code, _, c_raw = _http_req(
                    f"{base}/api/menu",
                    method="PUT",
                    data=json.dumps({
                        "title": "Bu Akşamın Menüsü",
                        "subtitle": "Ev Barı Özel Kokteyl Seçkisi",
                        "title_en": "",
                        "subtitle_en": "",
                        "theme_style": "speakeasy",
                        "ordering_enabled": True,
                        "custom_guest_url": "",
                        "recipe_ids": [],
                    }).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_code, 200)
                self.assertEqual(json.loads(c_raw.decode("utf-8"))["menu"]["recipe_ids"], [])
            finally:
                proc.terminate()
                proc.wait(timeout=5)

        # 6. Frontend verification markers
        i18n_js = (STATIC_DIR / "js" / "i18n.js").read_text(encoding="utf-8")
        recipes_js = (STATIC_DIR / "js" / "recipes.js").read_text(encoding="utf-8")
        self.assertIn("i.substitution_target", recipes_js)
        self.assertIn("(ikame)", i18n_js)
        list_row_fn = recipes_js[recipes_js.index("function renderRecipeListRowHtml"):recipes_js.index("function renderRecipeCollectionHtml")]
        self.assertIn("substitutions_used", list_row_fn)

        modal_js = (STATIC_DIR / "js" / "recipe-modal.js").read_text(encoding="utf-8")
        self.assertIn("substitution_note", modal_js)
        self.assertIn("effective_key", modal_js)

        guide_js = (STATIC_DIR / "js" / "guide.js").read_text(encoding="utf-8")
        self.assertIn("ing.effective_key", guide_js)

        menu_js = (STATIC_DIR / "menu.js").read_text(encoding="utf-8")
        for tok in ("BUILT_IN_TITLE_EN", "BUILT_IN_SUBTITLE_EN", "Alkolsüz Kokteyl Menüsü", "trBrand", "Host avoids"):
            self.assertIn(tok, menu_js)

        mo_js = (STATIC_DIR / "js" / "menu-orders-ai.js").read_text(encoding="utf-8")
        self.assertIn("btnClearMenuPreset", mo_js)
        self.assertIn("Şablonu Temizle", i18n_js)
        self.assertIn("Klasik (Altın Çerçeve)", i18n_js)
        self.assertNotIn("Speakeasy Klasik", mo_js)
        self.assertNotIn('"Speakeasy"', mo_js)


    def test_v193_bornova_misketi_sangria_cleanup_and_beer_expansion(self) -> None:
        from app.models import ProfileSettings
        from app.storage import KEY_TO_CATEGORY, migrate_inventory_list

        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            inv = store.get_inventory()
            recs = store.get_recipes()
            kn = store.get_knowledge()
            tp = kn["tasting_profiles"]
            by_brand = tp["by_brand"]
            by_key = tp["by_key"]

            def resolve_py(item):
                b = (item.brand or "").strip().lower()
                n = (item.name or "").strip().lower()
                title = b if (b and b != n) else n
                for c in (b, title, n):
                    if c and c in by_brand:
                        return by_brand[c]
                ik = (item.ingredient_key or "").strip().lower()
                no_substr = {
                    "alkolsuz_cin", "alkolsuz_bira", "pembe_cin", "narenciye_cin",
                    "roze_sarap", "prosecco", "cava", "kopuklu_sarap",
                    "armutlu_votka", "ahududulu_votka", "narenciye_votka",
                    "vanilyali_votka", "meyveli_votka", "biberli_votka",
                }
                is_wine = item.category.startswith("Şarap") or item.category.startswith("Köpüklü")
                if item.track_mode != "count" and float(item.abv or 0) > 0 and ik not in no_substr:
                    for bk in sorted(by_brand.keys(), key=len, reverse=True):
                        if len(bk) < 4:
                            continue
                        cand = by_brand[bk]
                        if is_wine != ("Gövde" in (cand.get("bars") or {})):
                            continue
                        if any(bk in c for c in (b, title, n) if c):
                            return cand
                return by_key[ik]

            inv_by_id = {i.id: i for i in inv}
            rec_by_id = {r.id: r for r in recs}

            # 1. Bornova Misketi white wine + wine tasting card + wine guide entries
            bm = inv_by_id["inv-wine-white-bornova-misketi"]
            self.assertEqual(bm.category, "Şarap (Beyaz)")
            self.assertEqual(bm.ingredient_key, "beyaz_sarap")
            self.assertEqual(bm.status, "Bitti")
            bm_prof = resolve_py(bm)
            self.assertEqual(bm_prof["mode"], "wine")
            self.assertIn("bornova misketi", by_brand)
            self.assertIn("portakal çiçeği", bm_prof["taste_desc"].lower())

            wg = kn["wine_guide"]
            white_type = next(t for t in wg["types"] if t["id"] == "white")
            self.assertIn("Bornova Misketi", white_type["key_grapes"])
            ege_reg = next(
                r for c in wg["countries"] if "türkiye" in c["country"].lower()
                for r in c["regions"] if "ege" in r["region"].lower()
            )
            self.assertIn("Bornova Misketi", ege_reg["grapes"])
            self.assertTrue(any("Bornova Misketi" in p["wine"] for p in wg["turkish_pairings"]))

            # 2. Red & White Sangria recipes + Wine Guide Sangria section + UI markers
            s_red = rec_by_id["sangria-red"]
            s_white = rec_by_id["sangria-white"]
            self.assertEqual(s_red.category, "Şarap")
            self.assertEqual(s_white.category, "Şarap")
            self.assertIn("kirmizi_sarap", {i.ingredient_key for i in s_red.ingredients})
            self.assertIn("beyaz_sarap", {i.ingredient_key for i in s_white.ingredients})

            inv_sangria = store.get_inventory()
            for it in inv_sangria:
                if it.ingredient_key in (
                    "kirmizi_sarap", "beyaz_sarap", "portakal_suyu", "cointreau",
                    "limon_suyu", "soda", "portakal", "seftali_likoru", "elma_suyu",
                ):
                    it.status = "Dolu"
                    if it.track_mode == "count":
                        it.quantity = 4
            ev = {r["id"]: r for r in evaluate_all_recipes(recs, inv_sangria, ProfileSettings())}
            self.assertTrue(ev["sangria-red"]["can_make"])
            self.assertTrue(ev["sangria-white"]["can_make"])
            self.assertLess(ev["sangria-red"]["estimated_abv"], 12.0)
            self.assertLess(ev["sangria-white"]["estimated_abv"], 12.0)

            self.assertIn("sangria", wg)
            self.assertEqual(len(wg["sangria"]["styles"]), 2)
            self.assertGreaterEqual(len(wg["sangria"]["tips"]), 3)
            guide_js = (STATIC_DIR / "js" / "guide.js").read_text(encoding="utf-8")
            i18n_js = (STATIC_DIR / "js" / "i18n.js").read_text(encoding="utf-8")
            self.assertIn("wg.sangria", guide_js)
            self.assertIn("Sangria Rehberi", i18n_js)

            # 3. Legacy combined labels absent from seeds
            inv_raw_txt = (SEED_DIR / "inventory.json").read_text(encoding="utf-8").lower()
            rec_raw_txt = (SEED_DIR / "recipes.json").read_text(encoding="utf-8").lower()
            for bad in ("kırmızı / beyaz şarap", "agave / şeker şurubu", "şeker / agave şurubu", "carlsberg / heineken"):
                self.assertNotIn(bad, inv_raw_txt)
                self.assertNotIn(bad, rec_raw_txt)

            # 4. Migration: drop generic wine, dedupe Agave/Şeker Şurubu into 1:1, split Carlsberg/Heineken
            seed_inv_raw = json.loads((SEED_DIR / "inventory.json").read_text(encoding="utf-8"))
            legacy_inv = [
                {
                    "id": "inv-wine",
                    "ingredient_key": "sarap",
                    "name": "Kırmızı / Beyaz Şarap",
                    "brand": "",
                    "category": "Diğer",
                    "track_mode": "level",
                    "status": "Bitti",
                    "quantity": None,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 12.5,
                    "notes": "",
                },
                {
                    "id": "nh-wine",
                    "ingredient_key": "sarap",
                    "name": "Şarap",
                    "brand": "Çeşitli Şaraplar",
                    "category": "Diğer",
                    "track_mode": "level",
                    "status": "Dolu",
                    "quantity": None,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 12.5,
                    "notes": "",
                },
                {
                    "id": "nh-mix-agave",
                    "ingredient_key": "seker_surubu",
                    "name": "Agave / Şeker Şurubu",
                    "brand": "Agave Şurubu",
                    "category": "Taze & Mikser",
                    "track_mode": "count",
                    "status": "Dolu",
                    "quantity": 3,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 0.0,
                    "notes": "Agave veya şeker",
                },
                {
                    "id": "mix-sugar-syrup",
                    "ingredient_key": "seker_surubu",
                    "name": "Şeker Şurubu (1:1)",
                    "brand": "",
                    "category": "Şurup",
                    "track_mode": "count",
                    "status": "Bitti",
                    "quantity": 0,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 0.0,
                    "notes": "Eşit oranda şeker ve su (klasik)",
                },
                {
                    "id": "mix-agave-syrup",
                    "ingredient_key": "agave_surubu",
                    "name": "Agave Şurubu",
                    "brand": "",
                    "category": "Şurup",
                    "track_mode": "count",
                    "status": "Dolu",
                    "quantity": 1,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 0.0,
                    "notes": "",
                },
                {
                    "id": "inv-beer-carlsberg",
                    "ingredient_key": "bira",
                    "name": "Avrupa Lager Bira",
                    "brand": "Carlsberg / Heineken",
                    "category": "Bira",
                    "track_mode": "level",
                    "status": "Yarım",
                    "quantity": None,
                    "unit": "şişe",
                    "low_threshold": 1,
                    "abv": 5.0,
                    "notes": "",
                },
            ]
            mig, changed = migrate_inventory_list(legacy_inv, seed_inv_raw, append_missing=True)
            self.assertTrue(changed)
            mig_ids = {i["id"] for i in mig}
            self.assertNotIn("inv-wine", mig_ids)
            self.assertNotIn("nh-wine", mig_ids)
            self.assertNotIn("nh-mix-agave", mig_ids)
            self.assertIn("mix-agave-syrup", mig_ids)
            sugar_11 = [i for i in mig if i["ingredient_key"] == "seker_surubu" and "1:2" not in i["name"] and "2:1" not in i["name"]]
            self.assertEqual(len(sugar_11), 1)
            self.assertEqual(sugar_11[0]["id"], "mix-sugar-syrup")
            self.assertEqual(sugar_11[0]["name"], "Şeker Şurubu (1:1)")
            self.assertEqual(sugar_11[0]["quantity"], 3)
            self.assertEqual(sugar_11[0]["status"], "Dolu")
            carlsberg_mig = next(i for i in mig if i["id"] == "inv-beer-carlsberg")
            self.assertEqual(carlsberg_mig["brand"], "Carlsberg")
            self.assertEqual(carlsberg_mig["status"], "Yarım")
            self.assertIn("inv-beer-heineken", mig_ids)

            # 5. _sync_seed_recipes cleans stale Şeker / Agave Şurubu on untouched seed recipes only
            stale_recs = []
            for r in recs:
                d = r.model_dump()
                if d["id"] == "burning-hot":
                    for ing in d["ingredients"]:
                        if ing["ingredient_key"] == "seker_surubu":
                            ing["name"] = "Şeker / Agave Şurubu"
                    d["rating"] = 4
                    d["tasting_note"] = "Acı güzel"
                elif d["id"] == "tangerine":
                    d["source"] = "edited"
                    for ing in d["ingredients"]:
                        if ing["ingredient_key"] == "seker_surubu":
                            ing["name"] = "Şeker / Agave Şurubu"
                stale_recs.append(d)
            (Path(tmp) / "recipes.json").write_text(json.dumps(stale_recs, ensure_ascii=False), encoding="utf-8")
            store2 = DataStore(Path(tmp), SEED_DIR)
            store2.ensure_initialized()
            r2 = {r.id: r for r in store2.get_recipes()}
            bh_sugar = next(i for i in r2["burning-hot"].ingredients if i.ingredient_key == "seker_surubu")
            self.assertEqual(bh_sugar.name, "Şeker Şurubu (1:1)")
            self.assertEqual(r2["burning-hot"].rating, 4)
            self.assertEqual(r2["burning-hot"].tasting_note, "Acı güzel")
            tan_sugar = next(i for i in r2["tangerine"].ingredients if i.ingredient_key == "seker_surubu")
            self.assertEqual(tan_sugar.name, "Şeker / Agave Şurubu")

            # 6. Beer expansion, non-alcoholic isolation & short-key guard
            self.assertEqual(KEY_TO_CATEGORY.get("alkolsuz_bira"), "Bira")
            self.assertEqual(inv_by_id["inv-beer-carlsberg"].brand, "Carlsberg")
            self.assertEqual(inv_by_id["inv-beer-heineken"].brand, "Heineken")
            for na_id in ("inv-beer-carlsberg-00", "inv-beer-heineken-00", "inv-beer-norrlands-00", "inv-beer-mariestads-00"):
                na_item = inv_by_id[na_id]
                self.assertEqual(na_item.abv, 0.0)
                self.assertEqual(na_item.ingredient_key, "alkolsuz_bira")
                na_prof = resolve_py(na_item)
                self.assertEqual(na_prof["mode"], "mixer")
                self.assertIn("%0.0 Alkol", na_prof["aroma_notes"])
                self.assertIn("alkolsüz", na_prof["taste_desc"].lower())

            abs_prof = resolve_py(inv_by_id["inv-vodka-absolut"])
            self.assertNotIn("meksika", abs_prof["taste_desc"].lower())

            for expected_id in (
                "inv-beer-tuborg-gold",
                "inv-beer-frederik-yakima",
                "inv-beer-1664-blanc",
                "inv-beer-efes-malt",
                "inv-beer-belfast",
                "inv-beer-norrlands-guld",
                "inv-beer-mariestads",
                "inv-beer-oppigards",
                "inv-beer-carnegie-porter",
            ):
                b_item = inv_by_id[expected_id]
                b_prof = resolve_py(b_item)
                self.assertEqual(b_prof["mode"], "spirit")
                self.assertNotEqual(b_prof, by_key["bira"])

            # 7. Strict privacy check on seed files
            for fn in ("inventory.json", "recipes.json", "knowledge.json", "profile.json"):
                raw = (SEED_DIR / fn).read_text(encoding="utf-8").lower()
                self.assertNotIn("systembolaget", raw)
                self.assertNotIn("nahit", raw)

            # 8. Filter UI markers for Şarap
            idx_html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
            self.assertIn('data-spirit-filter="sarap"', idx_html)
            self.assertIn(f"?v={APP_VERSION}", idx_html)
            recipes_js = (STATIC_DIR / "js" / "recipes.js").read_text(encoding="utf-8")
            self.assertIn('sf === "sarap"', recipes_js)


    def test_v194_turkish_wine_guide_expansion(self) -> None:
        kn = json.loads((SEED_DIR / "knowledge.json").read_text(encoding="utf-8"))
        wg = kn["wine_guide"]
        countries = wg["countries"]
        self.assertEqual(countries[0]["country"], "Türkiye")
        tr_regions = countries[0]["regions"]
        self.assertEqual(len(tr_regions), 5)

        reg_by_id = {r["id"]: r for r in tr_regions}
        self.assertEqual(set(reg_by_id.keys()), {"dogu", "ic-anadolu", "ege", "marmara", "akdeniz"})
        self.assertIn("Elmalı", reg_by_id["akdeniz"]["region"])
        self.assertIn("Acıkara", reg_by_id["akdeniz"]["grapes"])
        self.assertIn("Barburi", reg_by_id["akdeniz"]["grapes"])
        for g in ("Mazrona", "Kerküş", "Horozkarası", "Karaoğlan"):
            self.assertIn(g, reg_by_id["dogu"]["grapes"])
        for g in ("Bornova Misketi", "Urla Karası", "Gaydura"):
            self.assertIn(g, reg_by_id["ege"]["grapes"])
        for g in ("Yapıncak", "Papazkarası"):
            self.assertIn(g, reg_by_id["marmara"]["grapes"])
        for g in ("Kalecik Karası", "Emir", "Narince"):
            self.assertIn(g, reg_by_id["ic-anadolu"]["grapes"])

        tg = wg["turkey_guide"]
        self.assertEqual(len(tg["local_grapes_table"]), 8)
        for row in tg["local_grapes_table"]:
            for field in ("grape", "style", "body", "aromas", "pairing"):
                self.assertTrue(row.get(field), f"Missing {field} in local grape {row}")

        self.assertEqual(len(tg["international_grapes"]), 7)
        intl_names = [it["grape"] for it in tg["international_grapes"]]
        for expected in ("Syrah (Şiraz)", "Cabernet Franc", "Pinot Noir", "Viognier"):
            self.assertIn(expected, intl_names)

        self.assertEqual(len(tg["blends_table"]), 7)
        blend_names = [b["blend"] for b in tg["blends_table"]]
        for expected in (
            "Öküzgözü + Boğazkere",
            "Narince + Chardonnay",
            "Urla Karası + Nero d'Avola / Sangiovese",
        ):
            self.assertIn(expected, blend_names)

        self.assertEqual(len(tg["pairing_principles"]), 3)
        self.assertEqual(len(tg["pairing_categories"]), 5)
        self.assertEqual(sum(len(c["items"]) for c in tg["pairing_categories"]), 16)

        self.assertEqual(len(tg["serve_temps"]), 5)
        temps = [s["temp"] for s in tg["serve_temps"]]
        self.assertIn("~7–10 °C", temps)
        self.assertIn("~16–18 °C", temps)
        self.assertTrue(tg["closing_note"].strip())

        guide_js = (STATIC_DIR / "js" / "guide.js").read_text(encoding="utf-8")
        i18n_js = (STATIC_DIR / "js" / "i18n.js").read_text(encoding="utf-8")
        self.assertIn("buildTurkeyWineMapSvg", guide_js)
        self.assertIn("wine-tr-map-svg", guide_js)
        self.assertIn("Servis Sıcaklığı Kılavuzu", i18n_js)
        self.assertNotIn("Öncelikli", guide_js)

        for fn in ("index.html", "menu.html"):
            self.assertIn(f"?v={APP_VERSION}", (STATIC_DIR / fn).read_text(encoding="utf-8"))

        for fn in ("inventory.json", "recipes.json", "knowledge.json", "profile.json"):
            raw = (SEED_DIR / fn).read_text(encoding="utf-8").lower()
            self.assertNotIn("systembolaget", raw)
            self.assertNotIn("nahit", raw)


    def test_v195_accuracy_caching_knowledge_endpoint_and_frontend_optimizations(self) -> None:
        from app.storage import migrate_inventory_list

        # 1. Seed inventory factual fixes + 4 new Turkish wines (296 total)
        inv_raw = json.loads((SEED_DIR / "inventory.json").read_text(encoding="utf-8"))
        self.assertEqual(len(inv_raw), 296)
        inv_by_id = {i["id"]: i for i in inv_raw}
        self.assertEqual(inv_by_id["inv-raki-yeni-giz"]["abv"], 68.0)
        self.assertEqual(inv_by_id["inv-vodka-absolut-peppar"]["abv"], 38.0)
        self.assertEqual(inv_by_id["inv-beer-melleruds"]["abv"], 4.2)
        self.assertEqual(inv_by_id["inv-beer-tuborg-smooth"]["abv"], 4.5)
        self.assertEqual(inv_by_id["inv-kahlua"]["abv"], 16.0)
        self.assertEqual(inv_by_id["inv-rum-dark"]["ingredient_key"], "baharatli_rom")
        self.assertEqual(inv_by_id["inv-beer-belfast"]["name"], "İrlanda Stili Lager")
        self.assertEqual(inv_by_id["mix-sugar-syrup-rich"]["name"], "Şeker Şurubu (2:1)")

        for wid, brand, key in (
            ("inv-wine-red-papazkarasi", "Papazkarası", "kirmizi_sarap"),
            ("inv-wine-red-urla-karasi", "Urla Karası", "kirmizi_sarap"),
            ("inv-wine-red-acikara", "Acıkara", "kirmizi_sarap"),
            ("inv-wine-white-vasilaki", "Vasilaki", "beyaz_sarap"),
        ):
            self.assertIn(wid, inv_by_id)
            self.assertEqual(inv_by_id[wid]["brand"], brand)
            self.assertEqual(inv_by_id[wid]["ingredient_key"], key)
            self.assertEqual(inv_by_id[wid]["status"], "Bitti")

        # 2. Knowledge 2:1 syrup notation, Yeni Rakı Giz 5/5 Sertlik, and 4 wine tasting cards
        kn = json.loads((SEED_DIR / "knowledge.json").read_text(encoding="utf-8"))
        by_brand = kn["tasting_profiles"]["by_brand"]
        by_key = kn["tasting_profiles"]["by_key"]
        self.assertIn("şeker şurubu (2:1)", by_brand)
        self.assertNotIn("şeker şurubu (1:2)", by_brand)
        self.assertIn("2:1", by_key["seker_surubu"]["taste_desc"])
        self.assertIn("%68", by_brand["yeni rakı giz"]["taste_desc"])
        self.assertEqual(by_brand["yeni rakı giz"]["bars"]["Sertlik"], 5)
        self.assertIn("%4.2", by_brand["melleruds utmärkta pilsner"]["taste_desc"])
        for wkey in ("papazkarası", "urla karası", "acıkara", "vasilaki"):
            self.assertEqual(by_brand[wkey]["mode"], "wine")

        # Verify zero _default fallbacks and zero mode mismatches across all 296 items
        no_substr = {
            "alkolsuz_cin", "alkolsuz_bira", "pembe_cin", "narenciye_cin",
            "roze_sarap", "prosecco", "cava", "kopuklu_sarap",
            "armutlu_votka", "ahududulu_votka", "narenciye_votka",
            "vanilyali_votka", "meyveli_votka", "biberli_votka",
        }
        for item in inv_raw:
            b = (item.get("brand") or "").strip().lower()
            n = (item.get("name") or "").strip().lower()
            k = (item.get("ingredient_key") or "").strip().lower()
            prof = by_brand.get(b) or by_brand.get(n)
            if not prof and k not in no_substr and item.get("track_mode") != "count" and float(item.get("abv") or 0) > 0:
                is_wine_cat = item.get("category", "").startswith(("Şarap", "Köpüklü"))
                for bk in sorted(by_brand.keys(), key=len, reverse=True):
                    if len(bk) >= 4 and bk in f"{b} {n}":
                        cand = by_brand[bk]
                        if is_wine_cat == ("Gövde" in cand.get("bars", {})):
                            prof = cand
                            break
            if not prof:
                prof = by_key.get(k)
            self.assertIsNotNone(prof, f"Item fell back to _default: {item}")
            if item.get("category", "").startswith("Şarap") or k in ("prosecco", "sampanya", "cava", "kopuklu_sarap"):
                self.assertEqual(prof.get("mode"), "wine", f"Wrong mode for wine {item['id']}")

        # 3. Classic recipe fixes
        rec_raw = json.loads((SEED_DIR / "recipes.json").read_text(encoding="utf-8"))
        rec_by_id = {r["id"]: r for r in rec_raw}
        self.assertTrue(any(i["ingredient_key"] == "seker_surubu" for i in rec_by_id["gin-fizz"]["ingredients"]))
        self.assertTrue(any(i["ingredient_key"] == "angostura_bitters" for i in rec_by_id["artillery"]["ingredients"]))
        self.assertEqual(rec_by_id["irish-car-bomb"]["glass"], "Bira")
        self.assertEqual(rec_by_id["irish-car-bomb"]["visual"]["glass"], "beer")
        self.assertEqual(rec_by_id["jager-bomb"]["glass"], "Highball")
        self.assertEqual(rec_by_id["jager-bomb"]["visual"]["glass"], "highball")
        self.assertIn("lillet blanc", rec_by_id["abbey"]["adaptation_note"].lower())
        self.assertIn("şeftali püresi", rec_by_id["peach-bellini"]["adaptation_note"].lower())

        # 4. Migration preserves user status/note while updating ABV, Kraken key, and 2:1 syrup
        legacy_inv = [
            {
                "id": "inv-raki-yeni-giz",
                "ingredient_key": "raki",
                "name": "Meşe Fıçı Özel Rakı",
                "brand": "Yeni Rakı Giz",
                "category": "Rakı",
                "track_mode": "level",
                "status": "Yarım",
                "quantity": None,
                "unit": "şişe",
                "low_threshold": 1,
                "abv": 45.0,
                "personal_note": "Özel misafire sakla",
            },
            {
                "id": "inv-rum-dark",
                "ingredient_key": "koyu_rom",
                "name": "Koyu Rom",
                "brand": "Kraken Black Spiced",
                "category": "Rom",
                "track_mode": "level",
                "status": "Dolu",
                "quantity": None,
                "unit": "şişe",
                "low_threshold": 1,
                "abv": 40.0,
            },
            {
                "id": "mix-sugar-syrup-rich",
                "ingredient_key": "seker_surubu",
                "name": "Şeker Şurubu (1:2)",
                "brand": "",
                "category": "Şurup",
                "track_mode": "count",
                "status": "Dolu",
                "quantity": 2,
                "unit": "şişe",
                "low_threshold": 1,
                "abv": 0.0,
            },
        ]
        migrated, changed = migrate_inventory_list(legacy_inv, inv_raw, append_missing=True)
        self.assertTrue(changed)
        mig_by_id = {i["id"]: i for i in migrated}
        self.assertEqual(mig_by_id["inv-raki-yeni-giz"]["abv"], 68.0)
        self.assertEqual(mig_by_id["inv-raki-yeni-giz"]["status"], "Yarım")
        self.assertEqual(mig_by_id["inv-raki-yeni-giz"]["personal_note"], "Özel misafire sakla")
        self.assertEqual(mig_by_id["inv-rum-dark"]["ingredient_key"], "baharatli_rom")
        self.assertEqual(mig_by_id["mix-sugar-syrup-rich"]["name"], "Şeker Şurubu (2:1)")
        self.assertEqual(mig_by_id["mix-sugar-syrup-rich"]["quantity"], 2)
        self.assertEqual(len([i for i in migrated if i["id"] == "mix-sugar-syrup-rich"]), 1)

        # 5. DataStore caching isolation + live /api/knowledge ETag/304 & bootstrap checks
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            store = DataStore(tmp_path, SEED_DIR)
            store.ensure_initialized()
            inv1 = store.get_inventory()
            inv1[0].notes = "MUTATED_IN_CALLER"
            inv2 = store.get_inventory()
            self.assertNotEqual(inv2[0].notes, "MUTATED_IN_CALLER")
            inv2[0].personal_note = "Saved note"
            store.save_inventory(inv2)
            self.assertEqual(store.get_inventory()[0].personal_note, "Saved note")

            proc, base = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(tmp_path / "missing.json"),
                    "BAROS_DATA_DIR": str(tmp_path),
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                # /api/knowledge returns 200 + ETag + Cache-Control, then 304 on If-None-Match
                k_code, k_hdrs, k_raw = _http_req(f"{base}/api/knowledge")
                self.assertEqual(k_code, 200)
                etag = k_hdrs.get("etag") or k_hdrs.get("ETag")
                self.assertTrue(etag)
                cc = k_hdrs.get("cache-control") or k_hdrs.get("Cache-Control") or ""
                self.assertIn("max-age=3600", cc)
                self.assertIn("tasting_profiles", json.loads(k_raw.decode("utf-8")))

                k304_code, _, _ = _http_req(f"{base}/api/knowledge", headers={"If-None-Match": etag})
                self.assertEqual(k304_code, 304)

                # /api/bootstrap?include_knowledge=0 omits knowledge while remaining fast
                b_code, _, b_raw = _http_req(f"{base}/api/bootstrap?include_knowledge=0")
                self.assertEqual(b_code, 200)
                b_data = json.loads(b_raw.decode("utf-8"))
                self.assertNotIn("knowledge", b_data)
                self.assertEqual(len(b_data["inventory"]), 296)
            finally:
                proc.terminate()
                proc.wait(timeout=5)

        # 6. Frontend & Dockerfile optimization markers + privacy
        style_css = (STATIC_DIR / "style.css").read_text(encoding="utf-8")
        self.assertIn("content-visibility: auto", style_css)
        app_js = (STATIC_DIR / "app.js").read_text(encoding="utf-8")
        self.assertIn("ensureKnowledgeLoaded", app_js)
        for fn in ("index.html", "menu.html"):
            html = (STATIC_DIR / fn).read_text(encoding="utf-8")
            self.assertIn("<script defer ", html)
            self.assertIn(f"?v={APP_VERSION}", html)
        dockerfile = (BAROS_ROOT / "Dockerfile").read_text(encoding="utf-8")
        self.assertIn("HEALTHCHECK", dockerfile)

        for fn in ("inventory.json", "recipes.json", "knowledge.json", "profile.json"):
            raw = (SEED_DIR / fn).read_text(encoding="utf-8").lower()
            self.assertNotIn("systembolaget", raw)
            self.assertNotIn("nahit", raw)


    def test_v196_sigterm_notifications_backup_dash_and_turkey_map(self) -> None:
        # 1. Clean SIGTERM -> exit code 0 via app.run
        port_sig = _free_port()
        with tempfile.TemporaryDirectory() as tmp_sig:
            env = os.environ.copy()
            env.update({
                "HOST": "127.0.0.1",
                "PORT": str(port_sig),
                "BAROS_DATA_DIR": tmp_sig,
                "BAROS_OPTIONS_PATH": os.path.join(tmp_sig, "no_options.json"),
                "ALLOW_DIRECT_ADMIN": "true",
            })
            proc = subprocess.Popen(
                [sys.executable, "-m", "app.run"],
                cwd=str(BAROS_ROOT),
                env=env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            try:
                _wait_ready(f"http://127.0.0.1:{port_sig}")
                code, _, h_raw = _http_req(f"http://127.0.0.1:{port_sig}/api/health")
                self.assertEqual(code, 200)
                self.assertEqual(json.loads(h_raw.decode("utf-8"))["version"], APP_VERSION)
                proc.terminate()
                rc = proc.wait(timeout=8)
                self.assertEqual(rc, 0, f"Expected exit code 0 on SIGTERM, got {rc}")
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.wait(timeout=5)

        # 2. Webhook + HA Supervisor notify service + profile export last_backup_at
        received: list[tuple[str, dict]] = []

        class _StubHandler(BaseHTTPRequestHandler):
            def do_POST(self) -> None:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(length) if length else b"{}"
                received.append((self.path, json.loads(raw.decode("utf-8"))))
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"ok":true}')

            def log_message(self, format: str, *args) -> None:
                return

        stub = ThreadingHTTPServer(("127.0.0.1", 0), _StubHandler)
        stub_port = stub.server_address[1]
        stub_thread = threading.Thread(target=stub.serve_forever, daemon=True)
        stub_thread.start()
        try:
            with tempfile.TemporaryDirectory() as tmp:
                proc, base = self._spawn(
                    {
                        "BAROS_DATA_DIR": tmp,
                        "BAROS_OPTIONS_PATH": os.path.join(tmp, "no_options.json"),
                        "ALLOW_DIRECT_ADMIN": "true",
                        "ORDER_WEBHOOK_URL": f"http://127.0.0.1:{stub_port}/hook",
                        "ORDER_NOTIFY_SERVICE": "mobile_app_test",
                        "SUPERVISOR_TOKEN": "stub-token-123",
                        "SUPERVISOR_API_URL": f"http://127.0.0.1:{stub_port}/core/api",
                    },
                )
                try:
                    # /api/bootstrap reports notification readiness
                    code, _, b_raw = _http_req(f"{base}/api/bootstrap?include_knowledge=0")
                    self.assertEqual(code, 200)
                    notif = json.loads(b_raw.decode("utf-8"))["notifications"]
                    self.assertTrue(notif["webhook_configured"])
                    self.assertTrue(notif["notify_service_configured"])
                    self.assertTrue(notif["supervisor_api_ready"])

                    # Test notification endpoint
                    code, _, t_raw = _http_req(f"{base}/api/notifications/test", method="POST")
                    self.assertEqual(code, 200)
                    t_data = json.loads(t_raw.decode("utf-8"))
                    self.assertTrue(t_data["ok"])
                    self.assertEqual({c["channel"] for c in t_data["channels"]}, {"webhook", "ha_notify"})

                    # Place a guest order -> triggers background webhook + HA notify
                    received.clear()
                    code, _, m_raw = _http_req(f"{base}/api/menu")
                    self.assertEqual(code, 200)
                    menu_recipes = json.loads(m_raw.decode("utf-8"))["items"]
                    rid = menu_recipes[0]["id"]
                    order_body = json.dumps({"recipe_id": rid, "guest_name": "Misafir"}).encode("utf-8")
                    code, _, _ = _http_req(
                        f"{base}/api/orders",
                        method="POST",
                        data=order_body,
                        headers={"Content-Type": "application/json"},
                    )
                    self.assertEqual(code, 201)
                    deadline = time.monotonic() + 3.0
                    while len(received) < 2 and time.monotonic() < deadline:
                        time.sleep(0.05)
                    paths = {p for p, _ in received}
                    self.assertIn("/hook", paths)
                    self.assertIn("/core/api/services/notify/mobile_app_test", paths)

                    # Export profile records last_backup_at & sets X-BarOS-Exported-At
                    code, hdrs, exp_raw = _http_req(f"{base}/api/profile/export")
                    self.assertEqual(code, 200)
                    self.assertIn("x-baros-exported-at", hdrs)
                    exp_data = json.loads(exp_raw.decode("utf-8"))
                    self.assertEqual(exp_data["profile"]["last_backup_at"], hdrs["x-baros-exported-at"])
                finally:
                    proc.terminate()
                    proc.wait(timeout=5)
        finally:
            stub.shutdown()
            stub.server_close()

        # 3. dash formatting via core.js
        core_js = (STATIC_DIR / "js" / "core.js").read_text(encoding="utf-8")
        node_check = (
            "global.window={BarOS:{}};global.document={documentElement:{setAttribute(){}},getElementById(){return null;}};"
            + core_js
            + """
            const fmt = window.BarOS.formatIngredientAmount;
            const out = {
              single1: fmt({display_amount:"2 dash",amount_cl:0.2},1,"ml",[]),
              single2: fmt({display_amount:"2 dash",amount_cl:0.2},2,"ml",[]),
              range2: fmt({display_amount:"2-3 dash",amount_cl:0.2},2,"cl",[]),
              br2: fmt({display_amount:"2 dash",amount_cl:0.2},2,"br",[])
            };
            console.log(JSON.stringify(out));
            """
        )
        n_res = subprocess.run(["node", "-e", node_check], capture_output=True, text=True, check=True)
        out = json.loads(n_res.stdout.strip())
        self.assertEqual(out["single1"], "2 dash")
        self.assertEqual(out["single2"], "4 dash")
        self.assertEqual(out["range2"], "4-6 dash")
        self.assertEqual(out["br2"], "4 dash")

        # 4. Natural Earth real Turkey SVG map present in guide.js
        guide_js = (STATIC_DIR / "js" / "guide.js").read_text(encoding="utf-8")
        self.assertIn('viewBox="0 0 680 310"', guide_js)
        for reg in ("marmara", "ege", "ic-anadolu", "akdeniz", "dogu"):
            self.assertIn(f'data-map-region="{reg}"', guide_js)
        self.assertIn("wine-map-neutral", guide_js)
        self.assertIn("wine-map-water", guide_js)
        self.assertNotIn("Şematik bölge haritası", guide_js)

    def test_v197_integrity_security_and_hardening(self) -> None:
        from http.server import HTTPServer
        from unittest.mock import patch

        from app.notifications import _post_json
        from app.storage import migrate_inventory_list

        # 1. config.yaml defaults: port 8080/tcp is null (Option A)
        cfg_text = (BAROS_ROOT / "config.yaml").read_text(encoding="utf-8")
        self.assertIn("8080/tcp: null", cfg_text)
        try:
            import yaml
        except ImportError:
            pass
        else:
            cfg = yaml.safe_load(cfg_text)
            self.assertIsNone(cfg["ports"]["8080/tcp"])

        # 2. Local mode WITHOUT ALLOW_DIRECT_ADMIN defaults to closed (403 on admin, 200 on guest menu)
        with tempfile.TemporaryDirectory() as tmp:
            env = {
                "BAROS_DATA_DIR": tmp,
                "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
            }
            proc, base = self._spawn(env)
            try:
                self.assertEqual(_http_req(f"{base}/")[0], 403)
                self.assertEqual(_http_req(f"{base}/api/bootstrap")[0], 403)
                self.assertEqual(_http_req(f"{base}/menu")[0], 200)
                self.assertEqual(_http_req(f"{base}/api/menu")[0], 200)
            finally:
                proc.terminate()
                proc.wait(timeout=5)

        # 3. Webhook _post_json does not follow HTTP 302 redirects
        redirect_hits: list[str] = []

        class _RedirectHandler(BaseHTTPRequestHandler):
            def do_POST(self) -> None:  # noqa: N802
                if self.path == "/redir":
                    self.send_response(302)
                    self.send_header("Location", "/target")
                    self.end_headers()
                else:
                    redirect_hits.append(self.path)
                    self.send_response(200)
                    self.end_headers()

            def log_message(self, format: str, *args) -> None:  # noqa: A002
                return

        srv = HTTPServer(("127.0.0.1", 0), _RedirectHandler)
        t_srv = threading.Thread(target=srv.serve_forever, daemon=True)
        t_srv.start()
        try:
            ok, detail = _post_json(f"http://127.0.0.1:{srv.server_address[1]}/redir", {"a": 1})
            self.assertFalse(ok)
            self.assertEqual(detail, "HTTP 302")
            self.assertEqual(redirect_hits, [])
        finally:
            srv.shutdown()
            srv.server_close()

        # 4. Seed inventory tombstone skips deleted item while still adding brand-new seed items
        inv_seed = json.loads((SEED_DIR / "inventory.json").read_text(encoding="utf-8"))
        deleted_id = inv_seed[0]["id"]
        brand_new_seed = {
            **inv_seed[0],
            "id": "inv-brand-new-v197-test",
            "ingredient_key": "test_yeni_v197",
            "name": "Yeni Test İçkisi",
            "brand": "Test Brand",
        }
        migrated, changed = migrate_inventory_list(
            existing_raw=[dict(x) for x in inv_seed[1:]],
            seed_raw=[dict(inv_seed[0]), brand_new_seed],
            append_missing=True,
            deleted_seed_ids={deleted_id},
        )
        self.assertTrue(changed)
        mig_ids = {x["id"] for x in migrated}
        self.assertNotIn(deleted_id, mig_ids)
        self.assertIn("inv-brand-new-v197-test", mig_ids)

        # 5. Live API checks: tombstones, source hardening, export/import hygiene, URL validation,
        #    body size limit, pixel bomb, 16-hex order ID, status rate limit
        with tempfile.TemporaryDirectory() as tmp1, tempfile.TemporaryDirectory() as tmp2:
            proc, base = self._spawn(
                {
                    "BAROS_DATA_DIR": tmp1,
                    "BAROS_OPTIONS_PATH": str(Path(tmp1) / "missing.json"),
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                # 5a. POST /api/recipes rejects source="seed" and source="edited" with 422; accepts "ai" and "custom"
                base_rec = {
                    "name": "Kaynak Testi",
                    "ingredients": [{"ingredient_key": "cin", "name": "Cin", "amount_cl": 5.0, "default_abv": 40.0}],
                }
                for bad_src in ("seed", "edited"):
                    code, _, _ = _http_req(
                        f"{base}/api/recipes",
                        method="POST",
                        data=json.dumps({**base_rec, "source": bad_src}).encode("utf-8"),
                        headers={"Content-Type": "application/json"},
                    )
                    self.assertEqual(code, 422, f"Expected 422 for source={bad_src}")

                code, _, ai_raw = _http_req(
                    f"{base}/api/recipes",
                    method="POST",
                    data=json.dumps({**base_rec, "name": "AI Test Tarif", "source": "ai"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code, 201)
                self.assertEqual(json.loads(ai_raw.decode("utf-8"))["source"], "ai")

                # 5b. Deleting seed recipe & inventory item records tombstones and survives ensure_initialized()
                d_rec, _, _ = _http_req(f"{base}/api/recipes/cosmopolitan", method="DELETE")
                self.assertEqual(d_rec, 200)
                first_inv_id = inv_seed[0]["id"]
                d_inv, _, _ = _http_req(f"{base}/api/inventory/{first_inv_id}", method="DELETE")
                self.assertEqual(d_inv, 200)

                store1 = DataStore(Path(tmp1), SEED_DIR)
                store1.ensure_initialized()
                self.assertNotIn("cosmopolitan", {r.id for r in store1.get_recipes()})
                prof1 = store1.get_profile()
                self.assertIn("cosmopolitan", prof1.deleted_seed_recipe_ids)
                self.assertIn(first_inv_id, prof1.deleted_seed_inventory_ids)

                # 5c. Export & import: invalid format rejected, legacy non-seed source="seed" normalized,
                #     duplicate inventory IDs deduped, tombstones round-trip
                code, _, exp_raw = _http_req(f"{base}/api/profile/export")
                self.assertEqual(code, 200)
                bundle = json.loads(exp_raw.decode("utf-8"))
                self.assertIn("cosmopolitan", bundle["profile"]["deleted_seed_recipe_ids"])
                self.assertIn(first_inv_id, bundle["profile"]["deleted_seed_inventory_ids"])

                bad_fmt = dict(bundle, format="wrong-format")
                code, _, _ = _http_req(
                    f"{base}/api/profile/import",
                    method="POST",
                    data=json.dumps(bad_fmt).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code, 422)

                # 5d. custom_guest_url and /api/menu/qr URL validation
                code, _, m_raw = _http_req(f"{base}/api/menu")
                self.assertEqual(code, 200)
                menu_payload = json.loads(m_raw.decode("utf-8"))
                menu_payload["recipe_ids"] = [it["id"] for it in menu_payload["items"]]
                menu_payload["custom_guest_url"] = "javascript:alert(1)"
                code, _, _ = _http_req(
                    f"{base}/api/menu",
                    method="PUT",
                    data=json.dumps(menu_payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code, 422)
                code, _, _ = _http_req(f"{base}/api/menu/qr?url=javascript:alert(1)")
                self.assertEqual(code, 400)

                # 5e. Oversized POST /api/orders -> 413
                big_order = b'{"recipe_id":"margarita","guest_name":"A","note":"' + (b"x" * 20_000) + b'"}'
                code, _, _ = _http_req(
                    f"{base}/api/orders",
                    method="POST",
                    data=big_order,
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code, 413)

                # 5f. Image pixel bomb -> 400 (not 500)
                import struct
                import zlib

                def _chunk(ctype_b: bytes, data_b: bytes) -> bytes:
                    crc = zlib.crc32(ctype_b + data_b) & 0xFFFFFFFF
                    return struct.pack(">I", len(data_b)) + ctype_b + data_b + struct.pack(">I", crc)

                # 6000x5000 = 30 MP grayscale PNG header (triggers MAX_IMAGE_PIXELS immediately before decode)
                ihdr = struct.pack(">IIBBBBB", 6000, 5000, 8, 0, 0, 0, 0)
                bomb_png = b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", ihdr) + _chunk(b"IEND", b"")
                boundary = "----BarOSBombTest"
                bomb_body = (
                    f"--{boundary}\r\n"
                    'Content-Disposition: form-data; name="file"; filename="bomb.png"\r\n'
                    "Content-Type: image/png\r\n\r\n"
                ).encode() + bomb_png + f"\r\n--{boundary}--\r\n".encode()
                code, _, _ = _http_req(
                    f"{base}/api/recipes/margarita/image",
                    method="POST",
                    data=bomb_body,
                    headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
                )
                self.assertEqual(code, 400)

                # 5g. Order ID is 16 hex chars & /api/orders/status rate-limits after 60 requests
                valid_rid = menu_payload["recipe_ids"][0]
                code, _, o_raw = _http_req(
                    f"{base}/api/orders",
                    method="POST",
                    data=json.dumps({"recipe_id": valid_rid, "guest_name": "Test"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(code, 201)
                oid = json.loads(o_raw.decode("utf-8"))["id"]
                self.assertRegex(oid, r"^ord-[0-9a-f]{16}$")

                codes = [_http_req(f"{base}/api/orders/status?ids={oid}")[0] for _ in range(62)]
                self.assertIn(429, codes)
            finally:
                proc.terminate()
                proc.wait(timeout=5)

            # Import legacy bundle with non-seed source="seed" + dup inventory + tombstone into tmp2
            legacy_custom = {
                "id": "legacy-seed-flagged",
                "name": "Legacy Seed Flagged",
                "source": "seed",
                "ingredients": [{"ingredient_key": "cin", "name": "Cin", "amount_cl": 5.0, "default_abv": 40.0}],
            }
            bundle["custom_recipes"].append(legacy_custom)
            bundle["inventory"].append(dict(bundle["inventory"][0]))
            proc2, base2 = self._spawn(
                {
                    "BAROS_DATA_DIR": tmp2,
                    "BAROS_OPTIONS_PATH": str(Path(tmp2) / "missing.json"),
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                c_imp, _, imp_raw = _http_req(
                    f"{base2}/api/profile/import",
                    method="POST",
                    data=json.dumps(bundle).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_imp, 200)
                imp_data = json.loads(imp_raw.decode("utf-8"))
                self.assertEqual(imp_data["inventory_count"], len(inv_seed) - 1)

                # Legacy non-seed recipe normalized to "custom" and preserved in next export
                _, _, exp2_raw = _http_req(f"{base2}/api/profile/export")
                exp2 = json.loads(exp2_raw.decode("utf-8"))
                legacy_match = next(
                    (r for r in exp2["custom_recipes"] if r["id"] == "legacy-seed-flagged"),
                    None,
                )
                self.assertIsNotNone(legacy_match)
                self.assertEqual(legacy_match["source"], "custom")
                self.assertNotIn("cosmopolitan", {r.id for r in DataStore(Path(tmp2), SEED_DIR).get_recipes()})
            finally:
                proc2.terminate()
                proc2.wait(timeout=5)

        # 6. BartenderChatRequest history max_length=30
        from pydantic import ValidationError

        with self.assertRaises(ValidationError):
            BartenderChatRequest(
                message="hi",
                history=[{"role": "user", "text": "x"}] * 31,
            )

        # 7. AI fallback budget: timeout on first model stops immediately without calling fallback
        with tempfile.TemporaryDirectory() as tmp_ai:
            s = Settings(
                is_ha_mode=False,
                data_dir=Path(tmp_ai),
                seed_dir=SEED_DIR,
                static_dir=STATIC_DIR,
                uploads_dir=Path(tmp_ai) / "uploads",
                options_path=Path(tmp_ai) / "missing.json",
                gemini_api_key="fake-test-key",
                gemini_model="gemini-3.5-flash-lite",
                guest_menu_base_url="",
                allow_direct_admin=True,
                trusted_ingress_ips=frozenset({"127.0.0.1"}),
            )
            ai_store = DataStore(Path(tmp_ai), SEED_DIR)
            ai_store.ensure_initialized()
            call_models: list[str] = []

            clock = {"now": 100.0}

            class _FakeClient:
                def __init__(self, **kwargs) -> None:
                    self.interactions = self

                def __enter__(self):
                    return self

                def __exit__(self, *args) -> None:
                    return None

                def create(self, **kwargs):
                    call_models.append(kwargs.get("model", ""))
                    clock["now"] = 121.0
                    raise TimeoutError("request timed out")

            class _FakeGenai:
                Client = _FakeClient

            with (
                patch("app.ai_bartender._try_import_genai", return_value=_FakeGenai),
                patch("app.ai_bartender.time.monotonic", side_effect=lambda: clock["now"]),
            ):
                res = chat_with_bartender(
                    BartenderChatRequest(message="Öneri ver", model="gemini-3.8-flash"),
                    s,
                    ai_store,
                )
            self.assertEqual(call_models, ["gemini-3.8-flash"])
            self.assertIn("yanıt vermedi", res["reply"])

        # 8. Docs & polling checks
        cl_text = (BAROS_ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
        self.assertNotIn("file:///", cl_text)
        sec_text = (BAROS_ROOT.parent / "SECURITY.md").read_text(encoding="utf-8")
        self.assertIn("1.9.x", sec_text)
        app_js = (STATIC_DIR / "app.js").read_text(encoding="utf-8")
        self.assertIn("hasActiveOrders", app_js)
        self.assertIn("var intervalMs = (state.page === \"orders\" || hasActiveOrders) ? 5000 : 30000;", app_js)

    def test_v110_zip_backup_replace_mode_and_retention_api(self) -> None:
        def _multipart_file(filename: str, payload: bytes, content_type: str) -> tuple[bytes, str]:
            boundary = "----BarOSBackupTestBoundary"
            body = (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
                f"Content-Type: {content_type}\r\n\r\n"
            ).encode() + payload + f"\r\n--{boundary}--\r\n".encode()
            return body, f"multipart/form-data; boundary={boundary}"

        def _make_zip(entries: list[tuple[str | zipfile.ZipInfo, bytes]]) -> bytes:
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
                for name_or_info, data in entries:
                    zf.writestr(name_or_info, data)
            return buf.getvalue()

        with tempfile.TemporaryDirectory() as tmp1, tempfile.TemporaryDirectory() as tmp2, tempfile.TemporaryDirectory() as tmp_ha:
            # 1. Server 1: upload photo to unedited seed recipe (aperol-spritz) & custom recipe, add shopping & preset
            proc1, base1 = self._spawn(
                {
                    "BAROS_DATA_DIR": tmp1,
                    "BAROS_OPTIONS_PATH": str(Path(tmp1) / "missing.json"),
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                mp_img, mp_img_ct = _multipart_png()
                c_up1, _, raw_up1 = _http_req(
                    f"{base1}/api/recipes/aperol-spritz/image",
                    method="POST",
                    data=mp_img,
                    headers={"Content-Type": mp_img_ct},
                )
                self.assertEqual(c_up1, 200)
                aperol_img_url = json.loads(raw_up1.decode("utf-8"))["image_url"]
                aperol_fname = aperol_img_url.rsplit("/", 1)[-1]

                c_rec, _, raw_rec = _http_req(
                    f"{base1}/api/recipes",
                    method="POST",
                    data=json.dumps(
                        {
                            "name": "Yedek Özel Tarif",
                            "ingredients": [{"ingredient_key": "cin", "name": "Cin", "amount_cl": 5.0, "default_abv": 40.0}],
                            "source": "custom",
                        }
                    ).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_rec, 201)
                custom_rid = json.loads(raw_rec.decode("utf-8"))["id"]

                c_up2, _, raw_up2 = _http_req(
                    f"{base1}/api/recipes/{custom_rid}/image",
                    method="POST",
                    data=mp_img,
                    headers={"Content-Type": mp_img_ct},
                )
                self.assertEqual(c_up2, 200)
                custom_img_url = json.loads(raw_up2.decode("utf-8"))["image_url"]
                custom_fname = custom_img_url.rsplit("/", 1)[-1]

                self.assertEqual(
                    _http_req(
                        f"{base1}/api/shopping",
                        method="POST",
                        data=json.dumps({"ingredient_key": "tonik", "name": "Tonik"}).encode("utf-8"),
                        headers={"Content-Type": "application/json"},
                    )[0],
                    201,
                )
                c_pre, _, raw_pre = _http_req(
                    f"{base1}/api/menu/presets",
                    method="POST",
                    data=json.dumps({"name": "Yedek Şablon", "recipe_ids": ["aperol-spritz", custom_rid]}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_pre, 201)
                preset1_id = json.loads(raw_pre.decode("utf-8"))["id"]

                # Default export remains JSON (v1.9.x compatibility)
                c_json, h_json, json_raw = _http_req(f"{base1}/api/profile/export")
                self.assertEqual(c_json, 200)
                self.assertIn("application/json", h_json.get("content-type", ""))
                json_bundle = json.loads(json_raw.decode("utf-8"))
                self.assertEqual(json_bundle["recipe_images"]["aperol-spritz"], aperol_img_url)
                self.assertEqual(json_bundle["recipe_images"][custom_rid], custom_img_url)

                # ZIP export contains profile.json + both WebP photos
                c_zip, h_zip, zip_bytes = _http_req(f"{base1}/api/profile/export?format=zip")
                self.assertEqual(c_zip, 200)
                self.assertIn("application/zip", h_zip.get("content-type", ""))
                self.assertIn("x-baros-exported-at", h_zip)
                with zipfile.ZipFile(io.BytesIO(zip_bytes), mode="r") as zf:
                    names = set(zf.namelist())
                    self.assertIn("profile.json", names)
                    self.assertIn(f"uploads/{aperol_fname}", names)
                    self.assertIn(f"uploads/{custom_fname}", names)
                    zprof = json.loads(zf.read("profile.json").decode("utf-8"))
                    self.assertEqual(zprof["recipe_images"]["aperol-spritz"], aperol_img_url)
            finally:
                proc1.terminate()
                proc1.wait(timeout=5)

            # 2. Server 2: populate distinct pre-existing data, test merge, replace + safety backup, empty replace, security rejections, and live retention
            proc2, base2 = self._spawn(
                {
                    "BAROS_DATA_DIR": tmp2,
                    "BAROS_OPTIONS_PATH": str(Path(tmp2) / "missing.json"),
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                mp_img, mp_img_ct = _multipart_png()
                c_old_rec, _, raw_old_rec = _http_req(
                    f"{base2}/api/recipes",
                    method="POST",
                    data=json.dumps(
                        {
                            "name": "Eski Tarif",
                            "ingredients": [{"ingredient_key": "votka", "name": "Votka", "amount_cl": 5.0, "default_abv": 40.0}],
                            "source": "custom",
                        }
                    ).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_old_rec, 201)
                old_rid = json.loads(raw_old_rec.decode("utf-8"))["id"]

                c_old_up, _, raw_old_up = _http_req(
                    f"{base2}/api/recipes/{old_rid}/image",
                    method="POST",
                    data=mp_img,
                    headers={"Content-Type": mp_img_ct},
                )
                self.assertEqual(c_old_up, 200)
                old_fname = json.loads(raw_old_up.decode("utf-8"))["image_url"].rsplit("/", 1)[-1]

                self.assertEqual(
                    _http_req(
                        f"{base2}/api/shopping",
                        method="POST",
                        data=json.dumps({"ingredient_key": "soda", "name": "Eski Soda"}).encode("utf-8"),
                        headers={"Content-Type": "application/json"},
                    )[0],
                    201,
                )
                c_old_pre, _, raw_old_pre = _http_req(
                    f"{base2}/api/menu/presets",
                    method="POST",
                    data=json.dumps({"name": "Eski Şablon", "recipe_ids": ["margarita", old_rid]}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_old_pre, 201)
                old_preset_id = json.loads(raw_old_pre.decode("utf-8"))["id"]

                # 2a. Merge with legacy JSON (omits recipe_images & order_retention_days, empty shopping/presets) preserves existing entries
                legacy_merge = {
                    "format": "baros-profile-v1",
                    "profile": {"owner_name": "Birleşik Bar"},
                    "inventory": [],
                    "custom_recipes": [],
                    "recipe_overrides": [],
                    "menu_presets": [],
                    "shopping": [],
                }
                c_m, _, raw_m = _http_req(
                    f"{base2}/api/profile/import?mode=merge",
                    method="POST",
                    data=json.dumps(legacy_merge).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_m, 200)
                self.assertEqual(json.loads(raw_m.decode("utf-8"))["mode"], "merge")
                store2 = DataStore(Path(tmp2), SEED_DIR)
                self.assertEqual(store2.get_profile().order_retention_days, 1)
                self.assertIn(old_rid, {r.id for r in store2.get_recipes()})
                self.assertIn(old_preset_id, {p.id for p in store2.get_menu_presets()})
                self.assertEqual(len(store2.get_shopping()), 1)

                # 2b. Replace with ZIP via multipart/form-data
                mp_zip, mp_zip_ct = _multipart_file("baros-backup.zip", zip_bytes, "application/zip")
                c_rep, _, raw_rep = _http_req(
                    f"{base2}/api/profile/import?mode=replace",
                    method="POST",
                    data=mp_zip,
                    headers={"Content-Type": mp_zip_ct},
                )
                self.assertEqual(c_rep, 200)
                rep_data = json.loads(raw_rep.decode("utf-8"))
                self.assertEqual(rep_data["mode"], "replace")
                self.assertEqual(rep_data["format"], "zip")
                self.assertEqual(rep_data["images_restored_count"], 2)
                backup_name = rep_data["backup_file"]
                self.assertTrue(backup_name and backup_name.startswith("pre-restore-") and backup_name.endswith(".zip"))
                backup_path = Path(tmp2) / "backups" / backup_name
                self.assertTrue(backup_path.is_file())
                with zipfile.ZipFile(backup_path, mode="r") as bzf:
                    self.assertIn(f"uploads/{old_fname}", bzf.namelist())
                    bprof = json.loads(bzf.read("profile.json").decode("utf-8"))
                    self.assertIn(old_rid, {r["id"] for r in bprof["custom_recipes"]})

                # Old records/photo gone; restored records & both WebP photos served
                recs2 = {r.id: r for r in store2.get_recipes()}
                self.assertNotIn(old_rid, recs2)
                self.assertIn(custom_rid, recs2)
                self.assertEqual(recs2["aperol-spritz"].image_url, aperol_img_url)
                self.assertEqual(recs2[custom_rid].image_url, custom_img_url)
                self.assertFalse((Path(tmp2) / "uploads" / old_fname).exists())
                for fn in (aperol_fname, custom_fname):
                    ic, ih, _ = _http_req(f"{base2}/api/uploads/{fn}")
                    self.assertEqual(ic, 200)
                    self.assertIn("image/webp", ih.get("content-type", ""))
                self.assertEqual([p.id for p in store2.get_menu_presets()], [preset1_id])
                self.assertEqual([s.ingredient_key for s in store2.get_shopping()], ["tonik"])

                # 2c. Security negative checks (all rejected, existing state unchanged)
                minimal_prof = json.dumps({"format": "baros-profile-v1", "profile": {"owner_name": "Evil"}, "inventory": []}).encode("utf-8")
                symlink_info = zipfile.ZipInfo("uploads/link.webp")
                symlink_info.external_attr = (0o120777 << 16)
                bad_zips: list[bytes] = [
                    _make_zip([("profile.json", minimal_prof), ("../escape.json", b"{}")]),
                    _make_zip([("profile.json", minimal_prof), ("uploads/../x.webp", b"RIFF")]),
                    _make_zip([("profile.json", minimal_prof), ("/abs.webp", b"RIFF")]),
                    _make_zip([("profile.json", minimal_prof), ("extra.txt", b"hello")]),
                    _make_zip([("profile.json", minimal_prof), (symlink_info, b"/etc/passwd")]),
                    _make_zip([("profile.json", minimal_prof), ("uploads/fake.webp", b"<html>not webp</html>")]),
                    _make_zip([("uploads/only.webp", b"<html>no profile</html>")]),
                    _make_zip([("profile.json", minimal_prof)] + [(f"uploads/img_{i}.webp", b"RIFF") for i in range(251)]),
                ]
                for idx, bz in enumerate(bad_zips):
                    mb, mct = _multipart_file("bad.zip", bz, "application/zip")
                    bc, _, _ = _http_req(f"{base2}/api/profile/import?mode=replace", method="POST", data=mb, headers={"Content-Type": mct})
                    self.assertEqual(bc, 400, f"bad_zip[{idx}] should return 400, got {bc}")
                # Invalid mode query parameter rejected with 422
                bad_mode_code, _, _ = _http_req(
                    f"{base2}/api/profile/import?mode=drop",
                    method="POST",
                    data=json.dumps(legacy_merge).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(bad_mode_code, 422)
                # Ensure rejected imports did NOT mutate store2
                self.assertNotEqual(store2.get_profile().owner_name, "Evil")
                self.assertIn(custom_rid, {r.id for r in store2.get_recipes()})

                # 2d. Replace with empty lists clears presets, shopping, custom_recipes, recipe_overrides 1:1
                empty_bundle = {
                    "format": "baros-profile-v1",
                    "profile": {"owner_name": "Temiz Bar", "order_retention_days": 1},
                    "inventory": [],
                    "custom_recipes": [],
                    "recipe_overrides": [],
                    "menu_presets": [],
                    "shopping": [],
                }
                c_emp, _, _ = _http_req(
                    f"{base2}/api/profile/import?mode=replace",
                    method="POST",
                    data=json.dumps(empty_bundle).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_emp, 200)
                self.assertEqual(store2.get_profile().owner_name, "Temiz Bar")
                self.assertEqual(store2.get_menu_presets(), [])
                self.assertEqual(store2.get_shopping(), [])
                self.assertNotIn(custom_rid, {r.id for r in store2.get_recipes()})

                # 2e. Live order retention via GET /api/orders and PUT /api/profile
                now = datetime.now(timezone.utc)
                (Path(tmp2) / "orders.json").write_text(
                    json.dumps(
                        [
                            {
                                "id": "ord-1h",
                                "recipe_id": "aperol-spritz",
                                "recipe_name": "Aperol Spritz",
                                "guest_name": "Yeni",
                                "status": "pending",
                                "created_at": (now - timedelta(hours=1)).isoformat(),
                            },
                            {
                                "id": "ord-30h",
                                "recipe_id": "aperol-spritz",
                                "recipe_name": "Aperol Spritz",
                                "guest_name": "Eski",
                                "status": "pending",
                                "created_at": (now - timedelta(hours=30)).isoformat(),
                            },
                        ]
                    ),
                    encoding="utf-8",
                )
                c_ord, _, raw_ord = _http_req(f"{base2}/api/orders")
                self.assertEqual(c_ord, 200)
                self.assertEqual([o["id"] for o in json.loads(raw_ord.decode("utf-8"))["orders"]], ["ord-1h"])

                # Switch retention to 7 days -> 3-day-old order kept; back to 1 day -> pruned immediately
                prof_cur = store2.get_profile().model_dump()
                prof_cur["order_retention_days"] = 7
                self.assertEqual(
                    _http_req(f"{base2}/api/profile", method="PUT", data=json.dumps(prof_cur).encode("utf-8"), headers={"Content-Type": "application/json"})[0],
                    200,
                )
                (Path(tmp2) / "orders.json").write_text(
                    json.dumps(
                        [
                            {
                                "id": "ord-3d",
                                "recipe_id": "aperol-spritz",
                                "recipe_name": "Aperol Spritz",
                                "guest_name": "Orta",
                                "status": "done",
                                "created_at": (now - timedelta(days=3)).isoformat(),
                            },
                        ]
                    ),
                    encoding="utf-8",
                )
                _, _, raw_ord7 = _http_req(f"{base2}/api/orders")
                self.assertEqual([o["id"] for o in json.loads(raw_ord7.decode("utf-8"))["orders"]], ["ord-3d"])

                prof_cur["order_retention_days"] = 1
                self.assertEqual(
                    _http_req(f"{base2}/api/profile", method="PUT", data=json.dumps(prof_cur).encode("utf-8"), headers={"Content-Type": "application/json"})[0],
                    200,
                )
                _, _, raw_ord1 = _http_req(f"{base2}/api/orders")
                self.assertEqual(json.loads(raw_ord1.decode("utf-8"))["orders"], [])
            finally:
                proc2.terminate()
                proc2.wait(timeout=5)

            # 3. HA mode Ingress isolation for ZIP export & replace import
            opts_ha = Path(tmp_ha) / "options.json"
            opts_ha.write_text(json.dumps({"gemini_model": "gemini-3.5-flash-lite"}), encoding="utf-8")
            proc_ha, base_ha = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(opts_ha),
                    "BAROS_DATA_DIR": tmp_ha,
                    "TRUSTED_INGRESS_IPS": "172.30.32.2",
                }
            )
            try:
                self.assertEqual(_http_req(f"{base_ha}/api/profile/export?format=zip")[0], 403)
                mb, mct = _multipart_file("baros-backup.zip", zip_bytes, "application/zip")
                self.assertEqual(
                    _http_req(f"{base_ha}/api/profile/import?mode=replace", method="POST", data=mb, headers={"Content-Type": mct})[0],
                    403,
                )
            finally:
                proc_ha.terminate()
                proc_ha.wait(timeout=5)

    def test_v111_server_backups_and_quarantine_management(self) -> None:
        cfg_text = (Path(__file__).resolve().parent.parent / "config.yaml").read_text(encoding="utf-8")
        self.assertIn("ingress_stream: true", cfg_text)

        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as tmp_ha:
            proc, base = self._spawn(
                {
                    "BAROS_DATA_DIR": tmp,
                    "BAROS_OPTIONS_PATH": str(Path(tmp) / "missing.json"),
                    "ALLOW_DIRECT_ADMIN": "true",
                }
            )
            try:
                # 1. Initially empty backups and 0 quarantine files
                c_list0, _, raw_list0 = _http_req(f"{base}/api/profile/backups")
                self.assertEqual(c_list0, 200)
                list0 = json.loads(raw_list0.decode("utf-8"))
                self.assertEqual(list0["backups"], [])
                self.assertEqual(list0["quarantine"], [])
                self.assertEqual(list0["quarantine_count"], 0)

                c_boot0, _, raw_boot0 = _http_req(f"{base}/api/bootstrap?include_knowledge=0")
                self.assertEqual(c_boot0, 200)
                self.assertEqual(json.loads(raw_boot0.decode("utf-8"))["quarantine_count"], 0)

                # 2. Populate distinct state and run replace import to produce a pre-restore safety backup
                c_prof, _, _ = _http_req(
                    f"{base}/api/profile",
                    method="PUT",
                    data=json.dumps({"owner_name": "Önceki Bar", "order_retention_days": 1}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_prof, 200)
                c_rec, _, raw_rec = _http_req(
                    f"{base}/api/recipes",
                    method="POST",
                    data=json.dumps(
                        {
                            "name": "Geri Dönüş Tarifi",
                            "ingredients": [{"ingredient_key": "cin", "name": "Cin", "amount_cl": 5.0, "default_abv": 40.0}],
                            "source": "custom",
                        }
                    ).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_rec, 201)
                orig_rid = json.loads(raw_rec.decode("utf-8"))["id"]

                replace_bundle = {
                    "format": "baros-profile-v1",
                    "profile": {"owner_name": "Sonraki Bar", "order_retention_days": 1},
                    "inventory": [],
                    "custom_recipes": [],
                    "recipe_overrides": [],
                    "menu_presets": [],
                    "shopping": [],
                }
                c_rep, _, raw_rep = _http_req(
                    f"{base}/api/profile/import?mode=replace",
                    method="POST",
                    data=json.dumps(replace_bundle).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(c_rep, 200)
                first_backup = json.loads(raw_rep.decode("utf-8"))["backup_file"]
                self.assertTrue(first_backup)

                # 3. List and download safety backup
                c_list1, _, raw_list1 = _http_req(f"{base}/api/profile/backups")
                self.assertEqual(c_list1, 200)
                backups1 = json.loads(raw_list1.decode("utf-8"))["backups"]
                self.assertEqual(len(backups1), 1)
                self.assertEqual(backups1[0]["filename"], first_backup)
                self.assertGreater(backups1[0]["size_bytes"], 0)
                self.assertTrue(backups1[0]["created_at"])

                c_dl, h_dl, dl_bytes = _http_req(f"{base}/api/profile/backups/{first_backup}")
                self.assertEqual(c_dl, 200)
                self.assertIn("application/zip", h_dl.get("content-type", ""))
                with zipfile.ZipFile(io.BytesIO(dl_bytes), mode="r") as zf:
                    zprof = json.loads(zf.read("profile.json").decode("utf-8"))
                    self.assertEqual(zprof["profile"]["owner_name"], "Önceki Bar")

                # 4. Restore safety backup (rolls back state AND creates a new safety snapshot of "Sonraki Bar")
                c_rst, _, raw_rst = _http_req(f"{base}/api/profile/backups/{first_backup}/restore", method="POST")
                self.assertEqual(c_rst, 200)
                rst_data = json.loads(raw_rst.decode("utf-8"))
                self.assertEqual(rst_data["restored_from"], first_backup)
                second_backup = rst_data["backup_file"]
                self.assertTrue(second_backup and second_backup != first_backup)

                store = DataStore(Path(tmp), SEED_DIR)
                self.assertEqual(store.get_profile().owner_name, "Önceki Bar")
                self.assertIn(orig_rid, {r.id for r in store.get_recipes()})

                c_list2, _, raw_list2 = _http_req(f"{base}/api/profile/backups")
                self.assertEqual(c_list2, 200)
                backups2 = json.loads(raw_list2.decode("utf-8"))["backups"]
                self.assertEqual(len(backups2), 2)

                # 5. Delete safety backup
                c_del, _, raw_del = _http_req(f"{base}/api/profile/backups/{first_backup}", method="DELETE")
                self.assertEqual(c_del, 200)
                self.assertTrue(json.loads(raw_del.decode("utf-8"))["deleted"])
                c_list3, _, raw_list3 = _http_req(f"{base}/api/profile/backups")
                self.assertEqual(c_list3, 200)
                self.assertEqual([b["filename"] for b in json.loads(raw_list3.decode("utf-8"))["backups"]], [second_backup])

                # 6. Security: traversal, invalid names, missing valid name, and symlink protection
                self.assertIn(_http_req(f"{base}/api/profile/backups/bad.zip")[0], (400, 404))
                self.assertIn(_http_req(f"{base}/api/profile/backups/..%2Fprofile.json")[0], (400, 404))
                self.assertEqual(_http_req(f"{base}/api/profile/backups/pre-restore-20260101-000000-dead.zip")[0], 404)
                self.assertEqual(_http_req(f"{base}/api/profile/backups/pre-restore-20260101-000000-dead.zip/restore", method="POST")[0], 404)
                self.assertEqual(_http_req(f"{base}/api/profile/backups/pre-restore-20260101-000000-dead.zip", method="DELETE")[0], 404)

                sym_name = "pre-restore-20260102-000000-beef.zip"
                sym_path = Path(tmp) / "backups" / sym_name
                sym_path.symlink_to(Path(tmp) / "profile.json")
                c_sym_list, _, raw_sym_list = _http_req(f"{base}/api/profile/backups")
                self.assertEqual(c_sym_list, 200)
                self.assertNotIn(sym_name, [b["filename"] for b in json.loads(raw_sym_list.decode("utf-8"))["backups"]])
                self.assertEqual(_http_req(f"{base}/api/profile/backups/{sym_name}")[0], 404)
                self.assertEqual(_http_req(f"{base}/api/profile/backups/{sym_name}/restore", method="POST")[0], 404)
                self.assertEqual(_http_req(f"{base}/api/profile/backups/{sym_name}", method="DELETE")[0], 404)

                # 7. Quarantine detection & clear
                _http_req(
                    f"{base}/api/shopping",
                    method="POST",
                    data=json.dumps({"ingredient_key": "tonik", "name": "Tonik"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                (Path(tmp) / "shopping.json").write_text("{broken", encoding="utf-8")
                c_boot_q, _, raw_boot_q = _http_req(f"{base}/api/bootstrap?include_knowledge=0")
                self.assertEqual(c_boot_q, 200)
                self.assertGreaterEqual(json.loads(raw_boot_q.decode("utf-8"))["quarantine_count"], 1)

                c_lq, _, raw_lq = _http_req(f"{base}/api/profile/backups")
                self.assertEqual(c_lq, 200)
                lq = json.loads(raw_lq.decode("utf-8"))
                self.assertGreaterEqual(lq["quarantine_count"], 1)
                self.assertTrue(any(".corrupt-" in q["filename"] for q in lq["quarantine"]))

                c_clr, _, raw_clr = _http_req(f"{base}/api/profile/quarantine/clear", method="POST")
                self.assertEqual(c_clr, 200)
                self.assertGreaterEqual(json.loads(raw_clr.decode("utf-8"))["cleared"], 1)

                c_lq2, _, raw_lq2 = _http_req(f"{base}/api/profile/backups")
                self.assertEqual(c_lq2, 200)
                self.assertEqual(json.loads(raw_lq2.decode("utf-8"))["quarantine_count"], 0)
            finally:
                proc.terminate()
                proc.wait(timeout=5)

            # 8. HA mode non-Ingress isolation for all 5 new endpoints
            opts_ha = Path(tmp_ha) / "options.json"
            opts_ha.write_text(json.dumps({"gemini_model": "gemini-3.5-flash-lite"}), encoding="utf-8")
            proc_ha, base_ha = self._spawn(
                {
                    "BAROS_OPTIONS_PATH": str(opts_ha),
                    "BAROS_DATA_DIR": tmp_ha,
                    "TRUSTED_INGRESS_IPS": "172.30.32.2",
                }
            )
            try:
                fake = "pre-restore-20260101-000000-dead.zip"
                self.assertEqual(_http_req(f"{base_ha}/api/profile/backups")[0], 403)
                self.assertEqual(_http_req(f"{base_ha}/api/profile/backups/{fake}")[0], 403)
                self.assertEqual(_http_req(f"{base_ha}/api/profile/backups/{fake}/restore", method="POST")[0], 403)
                self.assertEqual(_http_req(f"{base_ha}/api/profile/backups/{fake}", method="DELETE")[0], 403)
                self.assertEqual(_http_req(f"{base_ha}/api/profile/quarantine/clear", method="POST")[0], 403)
            finally:
                proc_ha.terminate()
                proc_ha.wait(timeout=5)



