from __future__ import annotations

import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from helpers import BAROS_ROOT, SEED_DIR, STATIC_DIR  # isort: skip

from app.engine import analyze_one_missing, evaluate_all_recipes
from app.main import APP_VERSION
from app.qr_svg import generate_qr_svg
from app.storage import DataStore


class TestSeedsAndStructure(unittest.TestCase):
    def test_no_root_absolute_api_or_static_paths(self) -> None:
        # Match leading /api/ or /static/ NOT preceded by '.' (i.e. forbid root-absolute paths)
        pattern = re.compile(r'(?<!\.)/(?:api|static)/')
        files = sorted(
            p for p in STATIC_DIR.rglob("*")
            if p.is_file() and p.suffix in {".html", ".js", ".css"}
        )
        self.assertGreaterEqual(len(files), 14)
        for path in files:
            content = path.read_text(encoding="utf-8")
            matches = pattern.findall(content)
            rel = path.relative_to(STATIC_DIR)
            self.assertEqual(
                matches,
                [],
                f"Root-absolute path found in {rel}: {matches}",
            )


    def test_seed_recipes_count_makeable_substitutions_and_missing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            inventory = store.get_inventory()
            recipes = store.get_recipes()
            profile = store.get_profile()

            self.assertEqual(len(recipes), 115)
            styles_present = {r.style for r in recipes}
            self.assertEqual(styles_present, {"Klasik", "İmza", "Deneysel"})
            all_tags = {t for r in recipes for t in r.tags}
            self.assertIn("Tropikal", all_tags)
            self.assertIn("Baharatlı", all_tags)
            self.assertIn("Anadolu", all_tags)
            for r in recipes:
                for field in ("ice_note", "garnish", "story", "pairing"):
                    self.assertTrue(getattr(r, field).strip(), f"Missing {field} in {r.id}")
            rec_cats = {r.category for r in recipes}
            for req_rcat in ("Rakı", "Bira", "Alkolsüz", "Diğer"):
                self.assertIn(req_rcat, rec_cats)
            anadolu_recs = [r for r in recipes if "Anadolu" in r.tags]
            self.assertGreaterEqual(len(anadolu_recs), 18)
            glasses_present = {r.visual.glass for r in recipes}
            for new_glass in ("raki", "beer", "mug", "tiki"):
                self.assertIn(new_glass, glasses_present)

            # v1.9.5: fresh seed catalog starts ALL 296 items out of stock (0 / Bitti)
            self.assertEqual(len(inventory), 296)
            for item in inventory:
                self.assertEqual(item.status, "Bitti")
                if item.track_mode == "count":
                    self.assertEqual(item.quantity, 0)
                else:
                    self.assertIsNone(item.quantity)

            # Check split wine/sparkling categories plus Rakı, Bira, Diğer dedicated spirit categories
            cats = {i.category for i in inventory}
            for req_cat in (
                "Votka", "Cin", "Tekila", "Rom", "Viski", "Likör & Aperatif",
                "Şarap (Kırmızı)", "Şarap (Beyaz)", "Şarap (Pembe / Roze)", "Köpüklü & Vermut",
                "Bitterler", "Rakı", "Bira", "Diğer",
            ):
                self.assertIn(req_cat, cats)
            brands = {i.brand for i in inventory if i.brand}
            for req_brand in (
                "Absolut", "Absolut Elyx", "Absolut Peppar",
                "Bombay Sapphire", "Hendrick's", "Tanqueray No. TEN",
                "Malfy Con Arancia", "Malfy Rosa",
                "Bacardi Carta Blanca", "Havana Club 7 Años", "Olmeca Altos Blanco",
                "St-Germain", "Disaronno", "Yeni Rakı", "Yeni Rakı Yeni Seri",
                "Kulüp Rakı", "Beylerbeyi Göbek",
                "Öküzgözü", "Narince", "Çalkarası Roze",
                "Efes Pilsen", "Guinness Draught", "Hennessy / Rémy Martin VS",
                "Skinos Mastiha", "Roots Mastic",
            ):
                self.assertIn(req_brand, brands)

            empty_eval = evaluate_all_recipes(recipes, inventory, profile)
            self.assertEqual([r for r in empty_eval if r["can_make"]], [])
            mocktails = [r for r in empty_eval if r["estimated_abv"] == 0.0]
            self.assertEqual(len(mocktails), 12)

            # Check requested catalog additions and label cleanups
            inv_keys = {i.ingredient_key for i in inventory}
            for req_key in (
                "elma_suyu", "kizilcik_suyu", "nar_suyu", "domates_suyu",
                "worcestershire_sos", "kereviz_sapi", "karabiber", "tuz",
                "cubuk_tarcin", "carkifelek_surubu", "nar_surubu", "visne_surubu",
                "vegan_kopuk", "aquafaba", "sade_gazoz", "frambuazli_gazoz",
                "damla_sakizi_likoru", "salgam_suyu", "sumak", "taze_reyhan",
                "taze_adacayi", "dereotu", "roka", "turk_kahvesi", "bergamot_cayi",
                "hibiskus", "yesil_erik", "kavun", "taze_zencefil", "pul_biber", "kakule_karanfil",
            ):
                self.assertIn(req_key, inv_keys)
            sugar_names = [i.name for i in inventory if i.ingredient_key == "seker_surubu"]
            self.assertIn("Şeker Şurubu (1:1)", sugar_names)
            self.assertIn("Şeker Şurubu (2:1)", sugar_names)
            gazoz = next(i for i in inventory if i.id == "mix-lemon-soda")
            self.assertEqual(gazoz.name, "Limonlu Gazoz")
            self.assertNotIn("sprite", gazoz.name.lower())
            self.assertNotIn("7up", gazoz.name.lower())
            for item in inventory:
                if item.track_mode == "count":
                    self.assertFalse(item.name.startswith("%100"))
                    self.assertNotIn("taze sıkım", item.name.lower())
                    self.assertNotIn("taze sıkım", item.brand.lower())

            # Stock the core home bar to test makeability, ABV, substitutions, and missing analysis
            core_keys = {
                "votka", "cin", "tekila", "koyu_rom", "malibu", "viski",
                "cointreau", "blue_curacao", "aperol", "campari", "becherovka",
                "jager_cold_brew", "carkifelek_likoru", "limoncello", "prosecco",
                "limon_suyu", "visne_suyu", "tonik", "soda", "seker_surubu",
                "bal_surubu", "portakal_suyu", "ananas_suyu", "greyfurt_suyu",
                "gazoz", "kola", "taze_nane", "buz",
            }
            for item in inventory:
                if item.ingredient_key in core_keys:
                    if item.track_mode == "count":
                        item.quantity = 4
                        item.status = "Dolu"
                    else:
                        item.status = "Dolu"

            # v1.9.1: fresh seed profile starts neutral with no forced substitutions or avoid rules
            self.assertEqual(profile.substitutions, [])
            self.assertEqual(profile.avoid_rules, [])
            self.assertEqual(profile.preferences_note, "")
            from app.models import SubstitutionRule
            profile.substitutions = [
                SubstitutionRule(
                    id="sub-lime-lemon",
                    from_key="lime_suyu",
                    from_name="Lime Suyu",
                    to_key="limon_suyu",
                    to_name="Taze Limon Suyu",
                    label="İkame: Limon",
                    enabled=True,
                ),
                SubstitutionRule(
                    id="sub-cranberry-cherry",
                    from_key="kizilcik_suyu",
                    from_name="Kızılcık (Cranberry) Suyu",
                    to_key="visne_suyu",
                    to_name="Vişne Suyu",
                    label="İkame: Vişne Suyu",
                    enabled=True,
                ),
            ]

            evaluated = evaluate_all_recipes(recipes, inventory, profile)
            by_id = {r["id"]: r for r in evaluated}

            makeable = [r for r in evaluated if r["can_make"]]
            self.assertGreaterEqual(len(makeable), 25)

            # Drop-Shot ABV calculation checks (dilution factor 1.00)
            self.assertAlmostEqual(by_id["jager-bomb"]["estimated_abv"], 8.5, delta=0.5)
            self.assertAlmostEqual(by_id["irish-car-bomb"]["estimated_abv"], 8.1, delta=0.5)

            # Cosmopolitan should use both substitutions and show Vodka brands
            cosmo = by_id["cosmopolitan"]
            self.assertTrue(cosmo["can_make"])
            self.assertEqual(cosmo["style"], "Klasik")
            sub_labels = {s["badge_label"] for s in cosmo["substitutions_used"]}
            self.assertIn("İkame: Limon", sub_labels)
            self.assertIn("İkame: Vişne Suyu", sub_labels)
            vodka_ing = next(i for i in cosmo["ingredients"] if i["ingredient_key"] == "votka")
            self.assertGreaterEqual(len(vodka_ing["available_brands"]), 2)

            # Margarita should use lime -> lemon substitution
            marg = by_id["margarita"]
            self.assertTrue(marg["can_make"])
            self.assertIn("İkame: Limon", {s["badge_label"] for s in marg["substitutions_used"]})

            # ABV light filter sanity
            self.assertLess(by_id["aperol-spritz"]["estimated_abv"], 12.0)
            self.assertLess(by_id["gin-passion-tonic"]["estimated_abv"], 12.0)
            self.assertGreater(by_id["long-island-iced-tea"]["estimated_abv"], 12.0)

            # One-bottle-missing groups sorted descending by unlock_count
            groups = analyze_one_missing(evaluated)
            self.assertGreaterEqual(len(groups), 3)
            counts = [g["unlock_count"] for g in groups]
            self.assertEqual(counts, sorted(counts, reverse=True))

            # Smart built-in equivalents: mixer & spirit families
            equiv_inv = store.get_inventory()
            for item in equiv_inv:
                if item.ingredient_key in ("cin", "seftali_likoru", "greyfurt_suyu", "limon_suyu", "vegan_kopuk"):
                    item.status = "Dolu"
                    if item.track_mode == "count":
                        item.quantity = 2
                if item.ingredient_key in ("tekila", "maden_suyu", "agave_surubu", "sade_gazoz", "portakal", "nar_surubu"):
                    item.status = "Dolu"
                    if item.track_mode == "count":
                        item.quantity = 2
            eq_eval = {r["id"]: r for r in evaluate_all_recipes(recipes, equiv_inv, profile)}
            self.assertTrue(eq_eval["kiss"]["can_make"])
            self.assertTrue(eq_eval["paloma"]["can_make"])
            self.assertTrue(eq_eval["tommys-margarita"]["can_make"])
            self.assertTrue(eq_eval["tequila-sunrise"]["can_make"])
            # Ensure sade_gazoz matches gazoz (blue-lagoon) & spirit family equivalents work
            for item in equiv_inv:
                if item.ingredient_key in ("votka", "blue_curacao", "baharatli_rom", "iskoc_viski", "bal_surubu", "jagermeister", "enerji_icecegi"):
                    item.status = "Dolu"
                    if item.track_mode == "count":
                        item.quantity = 2
            eq_eval2 = {r["id"]: r for r in evaluate_all_recipes(recipes, equiv_inv, profile)}
            self.assertTrue(eq_eval2["blue-lagoon"]["can_make"])
            self.assertTrue(eq_eval2["daiquiri-dark"]["can_make"])  # baharatli_rom -> koyu_rom
            self.assertTrue(eq_eval2["gold-rush"]["can_make"])      # iskoc_viski -> viski
            self.assertTrue(eq_eval2["jager-bomb"]["can_make"])     # jagermeister -> jager_cold_brew

            # v1.5.0: wine & sparkling equivalences (sampanya -> prosecco, kirmizi_sarap -> sarap)
            wine_eq_inv = store.get_inventory()
            for item in wine_eq_inv:
                if item.ingredient_key in ("aperol", "sampanya", "soda", "kirmizi_sarap"):
                    item.status = "Dolu"
                    if item.track_mode == "count":
                        item.quantity = 2
            from app.models import Recipe, RecipeIngredient
            wine_test_recipe = Recipe(
                id="test-wine-spritz",
                name="Test Wine Spritz",
                category="Diğer",
                method="Build",
                glass="Wine",
                description="Test",
                instructions="Dök",
                ingredients=[
                    RecipeIngredient(ingredient_key="sarap", name="Şarap", amount_cl=10.0, default_abv=12.5),
                ],
            )
            wine_eval = {r["id"]: r for r in evaluate_all_recipes(recipes + [wine_test_recipe], wine_eq_inv, profile)}
            self.assertTrue(wine_eval["aperol-spritz"]["can_make"])
            self.assertTrue(wine_eval["test-wine-spritz"]["can_make"])


    def test_knowledge_guide_v120_structure(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = DataStore(Path(tmp), SEED_DIR)
            store.ensure_initialized()
            k = store.get_knowledge()
            self.assertGreaterEqual(len(k.get("gin_tonic_pairings", [])), 22)
            self.assertGreaterEqual(len(k.get("tonic_styles", [])), 5)
            self.assertEqual(len(k.get("spirits_library", [])), 8)
            tb = k.get("taste_balance", {})
            self.assertIn("golden_ratio", tb)
            self.assertGreaterEqual(len(tb.get("effects", [])), 5)
            self.assertGreaterEqual(len(tb.get("templates", [])), 5)
            self.assertGreaterEqual(len(tb.get("troubleshooting", [])), 4)
            self.assertGreaterEqual(len(tb.get("techniques", [])), 8)
            an = k.get("anatolian_mixology", {})
            self.assertTrue(an.get("philosophy"))
            self.assertEqual(len(an.get("flavor_pillars", [])), 6)
            self.assertEqual(len(an.get("meze_pairings", [])), 6)
            self.assertEqual(len(an.get("raki_beer_tips", [])), 4)
            diy = k.get("diy_guides", {})
            self.assertGreaterEqual(len(diy.get("syrups", [])), 7)
            self.assertGreaterEqual(len(diy.get("infusions", {}).get("recipes", [])), 6)
            self.assertGreaterEqual(len(diy.get("liqueurs", {}).get("recipes", [])), 3)
            shop = k.get("shopping_suggestions", [])
            self.assertGreaterEqual(len(shop), 21)
            for entry in shop:
                self.assertIsInstance(entry, dict)
                for field in ("tier", "name", "ingredient_key", "category", "reason"):
                    self.assertTrue(entry.get(field), f"Missing {field} in {entry}")

            # v1.5.0: wine_guide (Kırmızı -> Beyaz -> Pembe -> Köpüklü, Türkiye first)
            wg = k.get("wine_guide", {})
            self.assertEqual([t["id"] for t in wg.get("types", [])], ["red", "white", "rose", "sparkling"])
            countries = wg.get("countries", [])
            self.assertGreaterEqual(len(countries), 6)
            self.assertEqual(countries[0]["country"], "Türkiye")
            self.assertGreaterEqual(len(countries[0].get("regions", [])), 4)
            self.assertGreaterEqual(len(wg.get("turkish_pairings", [])), 5)
            self.assertGreaterEqual(len(wg.get("glossary", [])), 6)

            # v1.5.0: tasting_profiles
            tp = k.get("tasting_profiles", {})
            by_brand = tp.get("by_brand", {})
            by_key = tp.get("by_key", {})
            self.assertGreaterEqual(len(by_brand), 60)
            self.assertGreaterEqual(len(by_key), 40)
            self.assertIn("_default", by_key)
            for prof in list(by_brand.values())[:10] + [by_key["_default"]]:
                for field in ("taste_desc", "aroma_notes", "bars", "serve_tip"):
                    self.assertTrue(prof.get(field), f"Missing {field} in tasting profile {prof}")


    def test_qr_svg_generation(self) -> None:
        for url in (
            "http://localhost:8080/menu",
            "http://homeassistant.local:8080/menu",
            "https://my-very-long-home-assistant-instance.example.com:8123/api/baros/guest/menu?evening=saturday",
        ):
            svg = generate_qr_svg(url)
            self.assertTrue(svg.startswith("<svg "))
            self.assertIn('fill="#FFFFFF"', svg)
            self.assertIn('fill="#111111"', svg)
            self.assertIn("<path ", svg)
            self.assertTrue(svg.endswith("</svg>"))


    def test_version_sync_across_app_and_docs(self) -> None:
        cfg_text = (BAROS_ROOT / "config.yaml").read_text(encoding="utf-8")
        m_cfg = re.search(r'^version:\s*"([^"]+)"', cfg_text, re.M)
        self.assertIsNotNone(m_cfg)
        assert m_cfg is not None
        expected = m_cfg.group(1)
        self.assertEqual(APP_VERSION, expected)

        for fn in ("index.html", "menu.html"):
            html = (STATIC_DIR / fn).read_text(encoding="utf-8")
            versions = set(re.findall(r"\?v=([0-9]+\.[0-9]+\.[0-9]+)", html))
            self.assertEqual(versions, {expected}, f"{fn} asset versions mismatch: {versions}")

        cl_text = (BAROS_ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
        m_cl = re.search(r"^##\s+\[?([0-9]+\.[0-9]+\.[0-9]+)\]?", cl_text, re.M)
        self.assertIsNotNone(m_cl)
        assert m_cl is not None
        self.assertEqual(m_cl.group(1), expected)

        proc = subprocess.run(
            [sys.executable, str(BAROS_ROOT / "scripts" / "check_frontend.py")],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0, msg=f"check_frontend failed:\n{proc.stdout}\n{proc.stderr}")
