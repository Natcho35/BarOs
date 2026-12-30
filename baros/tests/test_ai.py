from __future__ import annotations

import json
import tempfile
import time
import unittest
from pathlib import Path

from helpers import SEED_DIR, STATIC_DIR, LiveServerTestBase, _free_port, _http_req, _wait_ready  # isort: skip

from app.ai_bartender import build_system_prompt, chat_with_bartender, list_models
from app.config import Settings
from app.main import APP_VERSION
from app.models import BartenderChatRequest
from app.storage import DataStore


class TestAiBartenderUnit(unittest.TestCase):
    def test_ai_keyless_safe_mode_and_context_injection(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()

            # Mark one spirit Dipte and add a tasting note
            inv = store.get_inventory()
            inv[0].status = "Dipte"
            store.save_inventory(inv)
            recs = store.get_recipes()
            recs[0].rating = 5
            recs[0].tasting_note = "Şurubu 0.5 cl azalt"
            store.save_recipes(recs)

            from app.config import DEFAULT_GEMINI_MODEL

            self.assertEqual(DEFAULT_GEMINI_MODEL, "gemini-3.5-flash-lite")

            models_res = list_models("", "gemini-3.5-flash-lite")
            self.assertFalse(models_res["configured"])
            self.assertEqual(models_res["default_model"], "gemini-3.5-flash-lite")
            self.assertEqual(models_res["models"][0]["id"], "gemini-3.5-flash-lite")
            self.assertGreaterEqual(len(models_res["models"]), 3)

            settings = Settings(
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
            reply = chat_with_bartender(
                BartenderChatRequest(
                    message="Ne önerirsin?",
                    active_recipe_id=recs[0].id,
                ),
                settings,
                store,
            )
            self.assertFalse(reply["configured"])
            self.assertIn("GEMINI_API_KEY", reply["reply"])

            prompt = build_system_prompt(
                store.get_inventory(),
                store.get_recipes(),
                store.get_profile(),
                store.get_knowledge(),
                active_recipe=recs[0],
            )
            self.assertIn("DİPTE", prompt)
            self.assertIn("Şurubu 0.5 cl azalt", prompt)
            self.assertIn("Absolut", prompt)
            self.assertIn("Fever-Tree", prompt)


    def test_ai_thinking_level_low_and_fallback(self) -> None:
        from types import SimpleNamespace
        from unittest.mock import patch

        calls: list[dict] = []
        client_opts: list[dict] = []

        class _FakeClient:
            def __init__(self, api_key: str, http_options: dict | None = None):
                client_opts.append({"api_key": api_key, "http_options": http_options})
                self.interactions = self

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def create(self, **kwargs):
                calls.append(kwargs)
                if "generation_config" in kwargs and len(calls) == 1:
                    raise RuntimeError("Invalid argument: thinking_level unsupported")
                return SimpleNamespace(
                    output_text="Hafif ve ferah bir Aperol Spritz harika gider."
                )

        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            settings = Settings(
                is_ha_mode=False,
                data_dir=Path(tmp),
                seed_dir=SEED_DIR,
                static_dir=STATIC_DIR,
                uploads_dir=Path(tmp) / "uploads",
                options_path=Path(tmp) / "nonexistent.json",
                gemini_api_key="test-key",
                gemini_model="gemini-helium",
                guest_menu_base_url="",
                allow_direct_admin=True,
                trusted_ingress_ips=frozenset({"127.0.0.1"}),
            )
            fake_genai = SimpleNamespace(Client=_FakeClient)
            with patch("app.ai_bartender._try_import_genai", return_value=fake_genai):
                res = chat_with_bartender(
                    BartenderChatRequest(message="Hafif bir öneri ver"),
                    settings,
                    store,
                )

            self.assertTrue(res["configured"])
            self.assertEqual(res["model"], "gemini-helium")
            self.assertIsNone(res["fallback_from"])
            self.assertEqual(res["reply"], "Hafif ve ferah bir Aperol Spritz harika gider.")
            self.assertIsNone(res["suggested_recipe"])
            self.assertIsInstance(res["latency_ms"], int)
            self.assertEqual(
                client_opts[0]["http_options"],
                {"timeout": 20_000, "retry_options": {"attempts": 1}},
            )
            self.assertEqual(len(calls), 2)
            self.assertNotIn("response_format", calls[0])
            self.assertEqual(calls[0]["timeout"], 20.0)
            self.assertFalse(calls[0]["automatic_continuation"])
            self.assertFalse(calls[0]["store"])
            self.assertEqual(calls[0]["generation_config"], {"thinking_level": "low"})
            self.assertNotIn("generation_config", calls[1])
            self.assertNotIn("response_format", calls[1])


    def test_ai_timeout_fallback_minimal_thinking_and_auth_short_circuit(self) -> None:
        from types import SimpleNamespace
        from unittest.mock import patch

        # 1) gemini-helium timeout -> auto-fallback to gemini-3.5-flash-lite with thinking_level="minimal"
        fallback_calls: list[dict] = []

        class _TimeoutThenOkClient:
            def __init__(self, api_key: str, http_options: dict | None = None):
                self.interactions = self

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def create(self, **kwargs):
                fallback_calls.append(kwargs)
                if kwargs["model"] == "gemini-helium":
                    raise TimeoutError("read timed out")
                return SimpleNamespace(output_text="Hızlı yanıt hazır.")

        # 2) 401 auth error -> stops immediately without trying fallback models
        auth_calls: list[dict] = []

        class _AuthFailClient:
            def __init__(self, api_key: str, http_options: dict | None = None):
                self.interactions = self

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def create(self, **kwargs):
                auth_calls.append(kwargs)
                raise RuntimeError("401 Unauthorized: invalid api key")

        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            settings = Settings(
                is_ha_mode=False,
                data_dir=Path(tmp),
                seed_dir=SEED_DIR,
                static_dir=STATIC_DIR,
                uploads_dir=Path(tmp) / "uploads",
                options_path=Path(tmp) / "nonexistent.json",
                gemini_api_key="test-key",
                gemini_model="gemini-helium",
                guest_menu_base_url="",
                allow_direct_admin=True,
                trusted_ingress_ips=frozenset({"127.0.0.1"}),
            )
            with patch(
                "app.ai_bartender._try_import_genai",
                return_value=SimpleNamespace(Client=_TimeoutThenOkClient),
            ):
                res = chat_with_bartender(
                    BartenderChatRequest(message="Hafif bir öneri ver"),
                    settings,
                    store,
                )

            self.assertEqual(res["model"], "gemini-3.5-flash-lite")
            self.assertEqual(res["fallback_from"], "gemini-helium")
            self.assertEqual(res["reply"], "Hızlı yanıt hazır.")
            self.assertEqual(len(fallback_calls), 2)
            self.assertEqual(fallback_calls[0]["generation_config"], {"thinking_level": "low"})
            self.assertEqual(fallback_calls[1]["generation_config"], {"thinking_level": "minimal"})

            with patch(
                "app.ai_bartender._try_import_genai",
                return_value=SimpleNamespace(Client=_AuthFailClient),
            ):
                res_auth = chat_with_bartender(
                    BartenderChatRequest(message="Hafif bir öneri ver"),
                    settings,
                    store,
                )

            self.assertEqual(len(auth_calls), 1)
            self.assertIsNone(res_auth["fallback_from"])
            self.assertIn("API anahtarı", res_auth["reply"])


    def test_list_models_live_omits_unavailable_configured_default(self) -> None:
        from types import SimpleNamespace
        from unittest.mock import patch

        from app.ai_bartender import _MODELS_CACHE

        _MODELS_CACHE.clear()
        list_opts: list[dict] = []

        class _FakeModelsClient:
            def __init__(self, api_key: str, http_options: dict | None = None):
                list_opts.append({"api_key": api_key, "http_options": http_options})
                self.models = self

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def list(self):
                return [
                    SimpleNamespace(
                        name="models/gemini-3.6-flash",
                        display_name="Gemini 3.6 Flash",
                        supported_actions=["generateContent"],
                    ),
                    SimpleNamespace(
                        name="models/gemini-3.5-flash-lite",
                        display_name="Gemini 3.5 Flash-Lite",
                        supported_actions=["generateContent"],
                    ),
                ]

        with patch(
            "app.ai_bartender._try_import_genai",
            return_value=SimpleNamespace(Client=_FakeModelsClient),
        ):
            res = list_models("unique-test-key-v103", "gemini-helium")

        self.assertEqual(
            list_opts[0]["http_options"],
            {"timeout": 12_000, "retry_options": {"attempts": 1}},
        )
        self.assertEqual(res["default_model"], "gemini-3.5-flash-lite")
        ids = [m["id"] for m in res["models"]]
        self.assertEqual(ids, ["gemini-3.5-flash-lite", "gemini-3.6-flash"])
        self.assertNotIn("gemini-helium", ids)
        _MODELS_CACHE.clear()


    def test_extract_reply_and_recipe_parser(self) -> None:
        from app.ai_bartender import _extract_reply_and_recipe

        # Plain Q&A returns no recipe
        reply, rec = _extract_reply_and_recipe("Vişne suyu ile dengelemek için 0.5 cl limon ekle.")
        self.assertEqual(reply, "Vişne suyu ile dengelemek için 0.5 cl limon ekle.")
        self.assertIsNone(rec)

        # Fenced JSON block extracts, slugifies Turkish keys, clamps taste, sanitizes garnish
        sample = (
            "Sana ferah bir tarif hazırladım!\n\n"
            "```json\n"
            '{"name":"Çilekli Cin Spritz","category":"Cin","method":"Build","glass":"Wine",'
            '"description":"Düşük şekerli","taste":{"tatli":9,"eksi":0,"aci":2,"sertlik":2,"ferahlik":5},'
            '"ingredients":[{"name":"Çarkıfelek Likörü","amount_cl":"2.5","default_abv":17}],'
            '"visual":{"glass":"unknown","colors":["#F28A9E"],"ice":"cubes","garnish":"bad_garnish"}}\n'
            "```"
        )
        reply2, rec2 = _extract_reply_and_recipe(sample)
        self.assertEqual(reply2, "Sana ferah bir tarif hazırladım!")
        self.assertIsNotNone(rec2)
        assert rec2 is not None
        self.assertEqual(rec2["ingredients"][0]["ingredient_key"], "carkifelek_likoru")
        self.assertEqual(rec2["ingredients"][0]["amount_cl"], 2.5)
        self.assertEqual(rec2["taste"]["tatli"], 5)
        self.assertEqual(rec2["taste"]["eksi"], 1)
        self.assertEqual(rec2["style"], "Deneysel")
        self.assertEqual(rec2["visual"]["glass"], "rocks")
        self.assertEqual(rec2["visual"]["garnish"], "none")

        sample_style = (
            "Klasik uyarlama:\n```json\n"
            '{"name":"Klasik Deneme","category":"Cin","style":"imza","method":"Stir","glass":"Coupe",'
            '"description":"Dengeli","taste":{"tatli":2,"eksi":2,"aci":3,"sertlik":4,"ferahlik":3},'
            '"ingredients":[{"name":"Cin","amount_cl":5,"default_abv":40}]}\n```'
        )
        _, rec_style = _extract_reply_and_recipe(sample_style)
        self.assertIsNotNone(rec_style)
        assert rec_style is not None
        self.assertEqual(rec_style["style"], "İmza")

        # Malformed JSON degrades gracefully without raising
        reply3, rec3 = _extract_reply_and_recipe("İşte öneri:\n```json\n{bozuk json\n```")
        self.assertEqual(reply3, "İşte öneri:")
        self.assertIsNone(rec3)


    def test_ai_wine_pairing_context(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            inv = store.get_inventory()
            for item in inv:
                if item.ingredient_key in ("kirmizi_sarap", "beyaz_sarap") or "öküzgözü" in item.name.lower() or "narince" in item.name.lower():
                    item.status = "Dolu"
                    break
            prompt = build_system_prompt(inv, store.get_recipes(), store.get_profile(), store.get_knowledge())
            self.assertIn("STOKTAKİ ŞARAPLARIM", prompt)
            self.assertIn("ŞARAP EŞLEŞTİRME İLKELERİ", prompt)
            self.assertIn("Asiditeyi eşitleyin", prompt)
            self.assertIn("Servis sıcaklıkları", prompt)


class TestAiBartenderLive(LiveServerTestBase):
    def test_ai_chat_does_not_block_event_loop(self) -> None:
        import threading
        from unittest.mock import patch

        import uvicorn
        from app.main import create_app

        with tempfile.TemporaryDirectory() as tmp:
            settings = Settings(
                is_ha_mode=False,
                data_dir=Path(tmp),
                seed_dir=SEED_DIR,
                static_dir=STATIC_DIR,
                uploads_dir=Path(tmp) / "uploads",
                options_path=Path(tmp) / "nonexistent.json",
                gemini_api_key="dummy-key",
                gemini_model="gemini-helium",
                guest_menu_base_url="",
                allow_direct_admin=True,
                trusted_ingress_ips=frozenset({"127.0.0.1"}),
            )
            port = _free_port()
            base = f"http://127.0.0.1:{port}"
            app = create_app(settings)
            server = uvicorn.Server(
                uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error")
            )
            srv_thread = threading.Thread(target=server.run, daemon=True)
            srv_thread.start()
            try:
                _wait_ready(base)

                def _slow_chat(*args, **kwargs):
                    time.sleep(0.7)
                    return {
                        "configured": True,
                        "model": "gemini-helium",
                        "reply": "Hazır",
                        "suggested_recipe": None,
                    }

                ai_result: list[int] = []

                with patch("app.main.chat_with_bartender", side_effect=_slow_chat):
                    chat_thread = threading.Thread(
                        target=lambda: ai_result.append(
                            _http_req(
                                f"{base}/api/ai/chat",
                                method="POST",
                                data=b'{"message":"test"}',
                                headers={"Content-Type": "application/json"},
                            )[0]
                        )
                    )
                    chat_thread.start()
                    time.sleep(0.15)
                    t0 = time.monotonic()
                    h_code, _, h_raw = _http_req(f"{base}/api/health")
                    elapsed = time.monotonic() - t0
                    chat_thread.join(timeout=5)

                self.assertEqual(h_code, 200)
                self.assertEqual(json.loads(h_raw.decode("utf-8"))["version"], APP_VERSION)
                self.assertLess(elapsed, 0.35, f"/api/health blocked event loop: {elapsed:.2f}s")
                self.assertEqual(ai_result, [200])
            finally:
                server.should_exit = True
                srv_thread.join(timeout=5)
