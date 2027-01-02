from __future__ import annotations

import json
import subprocess
import tempfile
import unittest
from pathlib import Path

from helpers import (  # isort: skip
    SEED_DIR,
    STATIC_DIR,
    LiveServerTestBase,
    _http_req,
)
from app.ai_bartender import (
    _VALID_STOCK_STATUSES,
    _VALID_STYLES,
    _normalize_recipe_dict,
    _normalize_stock_updates,
    build_system_prompt,
    chat_with_bartender,
)
from app.config import Settings
from app.models import BartenderChatRequest
from app.storage import DataStore

EN_SEED_DIR = SEED_DIR / "i18n_en"


class TestI18nSeedAndFrontendParity(unittest.TestCase):
    def test_en_recipes_seed_complete(self) -> None:
        tr_recipes = json.loads((SEED_DIR / "recipes.json").read_text(encoding="utf-8"))
        en_recipes = json.loads((EN_SEED_DIR / "recipes.json").read_text(encoding="utf-8"))
        self.assertEqual(len(tr_recipes), 115)
        self.assertEqual(len(en_recipes), 115)
        fields = ("name", "description", "instructions", "adaptation_note", "ice_note", "garnish", "story", "pairing")
        for r in tr_recipes:
            rid = r["id"]
            self.assertIn(rid, en_recipes, f"Missing EN recipe {rid}")
            enr = en_recipes[rid]
            for f in fields:
                self.assertIn(f, enr, f"Missing field {f} in EN recipe {rid}")
                if str(r.get(f) or "").strip():
                    self.assertTrue(str(enr.get(f) or "").strip(), f"Empty EN field {f} in recipe {rid}")

    def test_en_inventory_seed_complete(self) -> None:
        tr_inv = json.loads((SEED_DIR / "inventory.json").read_text(encoding="utf-8"))
        en_inv = json.loads((EN_SEED_DIR / "inventory.json").read_text(encoding="utf-8"))
        self.assertEqual(len(tr_inv), 296)
        self.assertEqual(len(en_inv), 296)
        for it in tr_inv:
            iid = it["id"]
            self.assertIn(iid, en_inv, f"Missing EN inventory {iid}")
            eni = en_inv[iid]
            self.assertTrue(str(eni.get("name") or "").strip(), f"Empty EN name for {iid}")
            if str(it.get("notes") or "").strip():
                self.assertTrue(str(eni.get("notes") or "").strip(), f"Empty EN notes for {iid}")

    def test_en_ingredients_seed_complete(self) -> None:
        tr_recipes = json.loads((SEED_DIR / "recipes.json").read_text(encoding="utf-8"))
        tr_inv = json.loads((SEED_DIR / "inventory.json").read_text(encoding="utf-8"))
        en_ing = json.loads((EN_SEED_DIR / "ingredients.json").read_text(encoding="utf-8"))

        recipe_names = {ing["name"] for r in tr_recipes for ing in r.get("ingredients", []) if ing.get("name")}
        all_keys = (
            {ing["ingredient_key"] for r in tr_recipes for ing in r.get("ingredients", []) if ing.get("ingredient_key")}
            | {it["ingredient_key"] for it in tr_inv if it.get("ingredient_key")}
        )
        for nm in recipe_names:
            self.assertTrue(str(en_ing.get(nm) or "").strip(), f"Missing EN ingredient name: {nm}")
        for k in all_keys:
            self.assertTrue(str(en_ing.get(k) or "").strip(), f"Missing EN ingredient key: {k}")

    def test_en_knowledge_guides_shape_and_ids(self) -> None:
        tr_k = json.loads((SEED_DIR / "knowledge.json").read_text(encoding="utf-8"))
        en_k = json.loads((EN_SEED_DIR / "knowledge_guides.json").read_text(encoding="utf-8"))

        guide_keys = [k for k in tr_k.keys() if k != "tasting_profiles"]
        self.assertEqual(set(guide_keys), set(en_k.keys()))
        self.assertEqual(len(guide_keys), 8)

        def assert_shape(tr_val, en_val, path: str) -> None:
            self.assertEqual(type(tr_val), type(en_val), f"Type mismatch at {path}")
            if isinstance(tr_val, dict):
                self.assertEqual(set(tr_val.keys()), set(en_val.keys()), f"Key mismatch at {path}")
                for k in tr_val:
                    if k in ("id", "accent") or (k == "category" and path.startswith("shopping_suggestions")):
                        self.assertEqual(tr_val[k], en_val[k], f"Canonical field {path}.{k} changed")
                    assert_shape(tr_val[k], en_val[k], f"{path}.{k}")
            elif isinstance(tr_val, list):
                self.assertEqual(len(tr_val), len(en_val), f"Length mismatch at {path}")
                for idx, (tv, ev) in enumerate(zip(tr_val, en_val, strict=True)):
                    assert_shape(tv, ev, f"{path}[{idx}]")

        for k in guide_keys:
            assert_shape(tr_k[k], en_k[k], k)

        self.assertEqual(en_k["wine_guide"]["countries"][0]["country"], "Turkey")
        self.assertEqual(
            en_k["wine_guide"]["turkey_guide"]["title"],
            "From Anatolia to the Glass: Turkish Wine Guide",
        )

    def test_en_tasting_profiles_preserve_bar_keys(self) -> None:
        tr_tp = json.loads((SEED_DIR / "knowledge.json").read_text(encoding="utf-8"))["tasting_profiles"]
        en_tp = json.loads((EN_SEED_DIR / "tasting_profiles.json").read_text(encoding="utf-8"))

        self.assertEqual(len(tr_tp["by_brand"]), 188)
        self.assertEqual(len(tr_tp["by_key"]), 135)
        self.assertEqual(set(tr_tp["by_brand"].keys()), set(en_tp["by_brand"].keys()))
        self.assertEqual(set(tr_tp["by_key"].keys()), set(en_tp["by_key"].keys()))

        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            merged_tp = store.get_en_knowledge()["tasting_profiles"]
            for section in ("by_brand", "by_key"):
                for key, tr_prof in tr_tp[section].items():
                    ov_prof = en_tp[section][key]
                    self.assertTrue(str(ov_prof.get("taste_desc") or "").strip(), f"Empty taste_desc {section}.{key}")
                    self.assertIsInstance(ov_prof.get("aroma_notes"), list, f"Invalid aroma_notes {section}.{key}")
                    self.assertTrue(str(ov_prof.get("serve_tip") or "").strip(), f"Empty serve_tip {section}.{key}")
                    en_prof = merged_tp[section][key]
                    self.assertEqual(tr_prof.get("mode"), en_prof.get("mode"), f"Mode mismatch {section}.{key}")
                    self.assertEqual(
                        set((tr_prof.get("bars") or {}).keys()),
                        set((en_prof.get("bars") or {}).keys()),
                        f"Canonical bars keys changed at {section}.{key}",
                    )

    def test_en_seed_privacy_clean(self) -> None:
        banned = ("nahit", "systembolaget", "bar cino", "aiza", "file:///")
        for p in sorted(EN_SEED_DIR.glob("*.json")):
            raw = p.read_text(encoding="utf-8").lower()
            for tok in banned:
                self.assertNotIn(tok, raw, f"Forbidden token {tok!r} in {p.name}")

    def test_js_i18n_dictionary_parity(self) -> None:
        i18n_src = (STATIC_DIR / "js" / "i18n.js").read_text(encoding="utf-8")
        script = (
            "const w={BarOS:{}};global.window=w;"
            "global.localStorage={getItem(){return null;},setItem(){}};"
            "global.document={documentElement:{lang:'tr'},title:'',querySelectorAll(){return[];},getElementById(){return null;}};"
            + i18n_src
            + """
            const tr = w.BarOS.I18N_TR, en = w.BarOS.I18N_EN;
            const trK = Object.keys(tr), enK = Object.keys(en);
            const missEn = trK.filter(k => !(k in en));
            const missTr = enK.filter(k => !(k in tr));
            const emptyTr = trK.filter(k => !String(tr[k] || '').trim());
            const emptyEn = enK.filter(k => !String(en[k] || '').trim());
            console.log(JSON.stringify({tr: trK.length, en: enK.length, missEn, missTr, emptyTr, emptyEn}));
            """
        )
        res = subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True)
        out = json.loads(res.stdout.strip())
        self.assertGreater(out["tr"], 500)
        self.assertEqual(out["tr"], out["en"])
        self.assertEqual(out["missEn"], [])
        self.assertEqual(out["missTr"], [])
        self.assertEqual(out["emptyTr"], [])
        self.assertEqual(out["emptyEn"], [])

    def test_ai_prompt_and_english_synonyms(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            prompt_en = build_system_prompt(
                store.get_inventory(),
                store.get_recipes(),
                store.get_profile(),
                store.get_en_knowledge(),
                lang="en",
            )
            self.assertIn("English", prompt_en)
            prompt_tr = build_system_prompt(
                store.get_inventory(),
                store.get_recipes(),
                store.get_profile(),
                store.get_knowledge(),
                lang="tr",
            )
            self.assertNotEqual(prompt_en, prompt_tr)

            # Safe-mode English chat reply
            cfg = Settings(
                data_dir=Path(tmp),
                seed_dir=SEED_DIR,
                static_dir=STATIC_DIR,
                uploads_dir=Path(tmp) / "uploads",
                options_path=Path(tmp) / "options.json",
                gemini_api_key="",
                gemini_model="gemini-3.5-flash-lite",
                guest_menu_base_url="",
                is_ha_mode=False,
                allow_direct_admin=True,
                trusted_ingress_ips=frozenset(),
                order_notify_service="",
                order_webhook_url="",
            )
            resp = chat_with_bartender(
                BartenderChatRequest(message="Suggest a sour gin cocktail", lang="en"),
                cfg,
                store,
            )
            self.assertIn("safe mode", resp["reply"].lower())

        self.assertEqual(_VALID_STYLES["classic"], "Klasik")
        self.assertEqual(_VALID_STYLES["signature"], "İmza")
        self.assertEqual(_VALID_STYLES["experimental"], "Deneysel")
        self.assertEqual(_VALID_STOCK_STATUSES["full"], "Dolu")
        self.assertEqual(_VALID_STOCK_STATUSES["half"], "Yarım")
        self.assertEqual(_VALID_STOCK_STATUSES["low"], "Dipte")
        self.assertEqual(_VALID_STOCK_STATUSES["empty"], "Bitti")

        norm_rec = _normalize_recipe_dict({
            "name": "Test Sour",
            "style": "Signature",
            "ingredients": [{"name": "Gin", "ingredient_key": "cin", "amount_cl": 5}],
        })
        self.assertIsNotNone(norm_rec)
        self.assertEqual(norm_rec["style"], "İmza")

        norm_stock = _normalize_stock_updates(
            {"stock_updates": [{"name": "Tanqueray", "status": "low", "abv": 43.1}]},
            [],
        )
        self.assertEqual(len(norm_stock), 1)
        self.assertEqual(norm_stock[0]["status"], "Dipte")


class TestI18nLiveApi(LiveServerTestBase):
    def test_live_i18n_endpoints_and_ingress_guard(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            proc, base = self._spawn({"BAROS_DATA_DIR": tmp, "ALLOW_DIRECT_ADMIN": "1"})
            try:
                # /api/knowledge?lang=tr vs en + ETag/304
                st_tr, hdr_tr, body_tr = _http_req(f"{base}/api/knowledge?lang=tr")
                st_en, hdr_en, body_en = _http_req(f"{base}/api/knowledge?lang=en")
                self.assertEqual(st_tr, 200)
                self.assertEqual(st_en, 200)
                self.assertNotEqual(hdr_tr.get("etag"), hdr_en.get("etag"))
                kn_tr = json.loads(body_tr)
                kn_en = json.loads(body_en)
                self.assertEqual(kn_tr["wine_guide"]["countries"][0]["country"], "Türkiye")
                self.assertEqual(kn_en["wine_guide"]["countries"][0]["country"], "Turkey")
                self.assertEqual(
                    kn_en["wine_guide"]["turkey_guide"]["title"],
                    "From Anatolia to the Glass: Turkish Wine Guide",
                )
                self.assertIn("Gövde", kn_en["tasting_profiles"]["by_key"]["kirmizi_sarap"]["bars"])
                st_304, _, _ = _http_req(
                    f"{base}/api/knowledge?lang=en",
                    headers={"If-None-Match": hdr_en.get("etag", "")},
                )
                self.assertEqual(st_304, 304)

                # /api/i18n/en-content + ETag/304
                st_c, hdr_c, body_c = _http_req(f"{base}/api/i18n/en-content")
                self.assertEqual(st_c, 200)
                payload_c = json.loads(body_c)
                self.assertEqual(len(payload_c["recipes"]), 115)
                self.assertEqual(len(payload_c["inventory"]), 296)
                self.assertGreaterEqual(len(payload_c["ingredients"]), 280)
                st_c304, _, _ = _http_req(
                    f"{base}/api/i18n/en-content",
                    headers={"If-None-Match": hdr_c.get("etag", "")},
                )
                self.assertEqual(st_c304, 304)

                # /api/menu?lang=en vs tr with a real seed recipe
                st_put, _, _ = _http_req(
                    f"{base}/api/menu",
                    method="PUT",
                    data=json.dumps({
                        "title": "Akşam Menüsü",
                        "subtitle": "Seçki",
                        "theme_style": "speakeasy",
                        "recipe_ids": ["sangria-red"],
                    }).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(st_put, 200)
                st_mtr, _, body_mtr = _http_req(f"{base}/api/menu?lang=tr")
                st_men, _, body_men = _http_req(f"{base}/api/menu?lang=en")
                self.assertEqual(st_mtr, 200)
                self.assertEqual(st_men, 200)
                menu_tr = json.loads(body_mtr)
                menu_en = json.loads(body_men)
                self.assertEqual(len(menu_tr["items"]), 1)
                self.assertEqual(len(menu_en["items"]), 1)
                self.assertNotEqual(menu_tr["items"][0]["description"], menu_en["items"][0]["description"])

                # /api/models?lang=en vs tr
                _, _, mod_tr_raw = _http_req(f"{base}/api/models?lang=tr")
                _, _, mod_en_raw = _http_req(f"{base}/api/models?lang=en")
                mod_tr = json.loads(mod_tr_raw)
                mod_en = json.loads(mod_en_raw)
                self.assertIn("Varsayılan", mod_tr["models"][0]["label"])
                self.assertIn("Default", mod_en["models"][0]["label"])

                # /api/ai/chat safe-mode EN
                st_ai, _, body_ai = _http_req(
                    f"{base}/api/ai/chat",
                    method="POST",
                    data=json.dumps({"message": "Recommend a drink", "lang": "en"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                )
                self.assertEqual(st_ai, 200)
                ai_resp = json.loads(body_ai)
                self.assertIn("safe mode", ai_resp["reply"].lower())
            finally:
                proc.terminate()
                proc.wait(timeout=5)

            # HA non-Ingress guard on /api/i18n/en-content
            proc_ha, base_ha = self._spawn({
                "BAROS_DATA_DIR": tmp,
                "HASSIO_TOKEN": "dummy-token",
                "TRUSTED_INGRESS_IPS": "127.0.0.1",
            })
            try:
                self.assertEqual(_http_req(f"{base_ha}/api/i18n/en-content")[0], 403)
                self.assertEqual(
                    _http_req(
                        f"{base_ha}/api/i18n/en-content",
                        headers={"X-Ingress-Path": "/api/hassio_ingress/test"},
                    )[0],
                    200,
                )
            finally:
                proc_ha.terminate()
                proc_ha.wait(timeout=5)
