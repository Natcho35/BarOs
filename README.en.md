<div align="center">

<img src="./docs/banner-en.png" alt="BarOS — Home Assistant Home Bar, Taste Radar, AI Bartender & Guest Menu" width="100%" />

<p align="center">
  <a href="./README.md">🇹🇷 Türkçe</a> · 🇬🇧 <strong>English</strong>
</p>

# BarOS

**A Home Assistant add-on for home bar inventory tracking, 5-axis taste radar, spirit tasting cards, a dynamic Gemini AI bartender, and a live guest menu.**

![Version](https://img.shields.io/badge/version-1.12.0-D99B26?style=for-the-badge)
[![CI](https://github.com/Natcho35/BarOs/actions/workflows/ci.yml/badge.svg?branch=baros-v1)](https://github.com/Natcho35/BarOs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-3B82F6?style=for-the-badge)](./LICENSE)
![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Add--on-18BCF2?style=for-the-badge&logo=homeassistant&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Ingress](https://img.shields.io/badge/HA%20Ingress-Ready-2EA043?style=for-the-badge)

<br />

<p align="center">
  <a href="https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FNatcho35%2FBarOs" target="_blank" rel="noreferrer"><img src="https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg" alt="Add Repository to Home Assistant" /></a>
  <a href="https://my.home-assistant.io/redirect/supervisor_app/?app=bd95e6ec_baros" target="_blank" rel="noreferrer"><img src="https://my.home-assistant.io/badges/supervisor_app.svg" alt="Show BarOS on Home Assistant" /></a>
</p>

<p align="center">
  <sub><strong>One-click repository note:</strong> Some Home Assistant versions open the dialog without pre-filling the URL. If that happens, paste this address manually:<br /><code>https://github.com/Natcho35/BarOs</code></sub>
</p>

<p align="center">
  <sub><strong>Marketplace ≠ App Store (HA 2026.11+):</strong> <em>Settings → Marketplace</em> (formerly HACS) only installs integrations, cards, themes, and templates — it does not list <strong>Apps (Add-ons)</strong>. Add BarOS via <strong>Settings → Apps → Install app → ⋮ → Repositories</strong>.</sub>
</p>

</div>

---

## Screenshots

| Cocktails (Dark Speakeasy) | Spirit Tasting Card (Absolut Elyx) |
| :---: | :---: |
| <img src="./docs/screenshots/desktop-cocktails.png" alt="BarOS Cocktails Screen" width="100%" /> | <img src="./docs/screenshots/desktop-tasting-card.png" alt="BarOS Spirit Tasting Card" width="100%" /> |

| Wine Guide & Turkey Vineyard Map | Guest Menu (Paper / Vintage Theme) |
| :---: | :---: |
| <img src="./docs/screenshots/desktop-wine-guide.png" alt="BarOS Wine Guide and 81-Province Turkey Vineyard Map" width="100%" /> | <img src="./docs/screenshots/guest-menu-paper.png" alt="BarOS Guest Menu Paper Theme" width="100%" /> |

<p align="center">
  <strong>Mobile View (390px — Home Assistant Companion App Ready)</strong><br /><br />
  <img src="./docs/screenshots/mobile-app.png" alt="BarOS Mobile View" width="260" />
</p>

---

## Features

### Inventory, Recipes & Taste Analysis
| Feature | Details |
| :--- | :--- |
| **5 Full-Page Views** | Cocktails, My Bar, Guide, Shopping, and Orders open full-page from the desktop top bar and mobile bottom nav; the AI Bartender opens as a right-hand drawer. |
| **Full TR / EN Support** | Instant **Turkish / English** switching from the top bar or Profile (`?lang=en|tr`, synced with `/menu`): full admin UI, all 115 recipes, 296 catalog items, 8-tab guide, 81-province Turkey wine map, 323 tasting profiles, and the AI Bartender. |
| **296-Item Catalog** | Vodka (flavored keys separated), Gin (dry / pink / citrus separated), Tequila, Rum, Whiskey, Liqueurs & Aperitifs, separate Red (incl. Papazkarası, Urla Karası, Acıkara) / White (incl. Bornova Misketi, Vasilaki) / Rosé Wine, Sparkling & Vermouth, Bitters, Rakı, expanded Beer (Tuborg, Efes, Swedish & `0.0%` non-alcoholic), Other, Beverages, and Fresh Ingredients. Starts empty (0 / Out) for everyone. |
| **115 Cocktails & Mocktails** | Turkish & Anatolian signatures, 12 zero-proof (0% ABV) mocktails, Martini/Gibson/Abbey/Piña Colada/Sangria classics, and modern originals; dilution-aware ABV, 5-axis SVG taste radar, 1x–6x scaling, ice/technique pills, related recipes, duplicate variations, and Bartender Mode. |
| **296/296 Tasting & Bottle Notes** | Click any spirit or ingredient in My Bar for tasting cards, plus personal bottle notes and **Rebuy / Skip** flags (injected into AI Bartender context). |
| **Substitutions & Warnings** | Clean neutral defaults for new installs; configure via the optional, fully skippable **3-step setup wizard** or one-click presets in Profile (Lime → Lemon, Cranberry / Pomegranate → Sour Cherry, avoid warnings), with `recipe_overrides` and `deleted_seed_*` included in `.zip` / `.json` backups. |
| **Filtering, Views & Units** | Multi-select Taste, ABV Level, Style, and Base Spirit filters; diacritic-insensitive bilingual search; **ml / cl / Ratio (`br`)** units with household hints; **Grid / Compact List** toggle; custom recipe editor with live ABV preview. |
| **Profile Stats & Favorites** | Summary KPIs, clickable Top 5 most-made recipes bar chart, most-used base spirits (or stocked spirit distribution), and clickable 4–5★ favorites strip. |

### Guide, Guest Menu, AI Bartender & Backups
| Feature | Details |
| :--- | :--- |
| **8-Tab Guide** | Gin & Tonic pairing matrix, Wines (5 Turkish wine regions with **81-province, 5-region Natural Earth geographic SVG Turkey map**, native grapes, international varietals, blends, 5-category Turkish cuisine pairings, serving temps & Sangria guide), Anatolian Mixology, Spirits Library (8 families), Taste & Ratios (with Ice & Rim guides), DIY Syrups/Infusions (Sweet & Sour, Agave, Strawberry Gin, Butterfly Pea Tea), Shopping Suggestions, and Party Calculator. |
| **Smart Shopping List** | One-click add from missing ingredients, tasting cards, updatable suggestions, or **all low-stock items at once** (from My Bar or Shopping); brand-aware **Bought → Add to Bar** restocking. |
| **Guest Menu (`/menu`)** | Restaurant-style sectioned layout, **instant TR / EN language switcher**, 6 themes, **5 built-in + custom saved menu presets**, Print / PDF support, and offline inline SVG QR code. |
| **Live Order Queue** | Capped at 20 active orders, IP rate-limiting, optional **HA Notify / Webhook** alerts, Pending → Preparing → Ready workflow, privacy-friendly live order tracking for guests, and automatic **24-hour** (`0/1/7/14/30` days) order pruning. |
| **Gemini AI Bartender & Vision** | Powered by `google-genai` SDK with live model selector, **TR / EN responses**, **Aperitif → Food Pairing ▾ / Wine Pairing ▾ → Digestif** quick-prompt flow, **Notebook Recipe Scanner / Bar Menu Analyzer / Shelf Stock Scanner** vision modes, and one-click **Save Recipe**. Safe mode when no API key is configured. |
| **Backup & Data Resilience** | Photo-inclusive **`.zip` Full Backup** (with legacy `v1.9.x` `.json` compatibility), **Merge (`merge`) / Full Restore (`replace`)** modes, **in-Profile `backups/` list, download, one-click rollback & delete** (keeps 10 newest), `quarantine/` alert & clear banner, and atomic `.bak` recovery. |
| **Visuals & Themes** | 12 custom inline SVG glass illustrations (including olive and strawberry garnishes), optional WebP photo uploads, and Auto / Dark / Light UI themes. |

---

## Architecture

```mermaid
flowchart LR
  HAUser["Home Assistant User"] -->|"Ingress (X-Ingress-Path)"| BarOS["BarOS FastAPI (:8080)"]
  Guest["LAN Wi-Fi Guest"] -->|"Read-only /menu & /api/orders"| BarOS
  BarOS -->|"HA Mode: /data/options.json"| Storage["JSON Store (.bak + Cache)"]
  BarOS -->|"Local Mode: ./data/ & .env"| Storage
  BarOS -->|"google-genai SDK"| Gemini["Gemini API (Dynamic Model)"]
```

- **Dual-Mode Runtime:** Automatically uses `/data/options.json` & `/data/` in Home Assistant Add-on mode, or `./data/` & `.env` locally.
- **Security & Isolation:** Admin, AI, inventory, and preset endpoints only accept trusted Ingress requests carrying `X-Ingress-Path` in HA mode. Port `8080/tcp` is **disabled (`null`) by default**; when enabled, direct access exposes only `/menu`, `/static/*`, `/api/uploads/*`, `/api/health`, `/api/menu`, `POST /api/orders`, and rate-limited `GET /api/orders/status`.
- **Full Ingress Compatibility:** All frontend assets and API calls use relative URLs (`./static/...`, `./api/...`, `./menu`); `ingress_stream: true` is enabled for large `.zip` uploads.

---

<details>
<summary><strong>Manual Installation (Custom Repository or Local Add-on)</strong></summary>

> **Important (HA 2026.11+):** **Settings → Marketplace** (formerly HACS) only installs integrations, cards, themes, and templates — **Apps (Add-ons)** do not appear there.

### Option A: Custom App Repository (App Store)
1. In Home Assistant, open **Settings → Apps → Install app → `⋮` (top right) → Repositories**.
2. Add `https://github.com/Natcho35/BarOs`.
3. Install **BarOS**, start it, and enable **Show in sidebar**.

### Option B: Local Add-on (`/addons/baros`)
1. Copy the `baros/` directory from this repository to `/addons/baros` on your Home Assistant host.
2. Click **Check for updates** from the Store menu.
3. Install and start **BarOS** under **Local Add-ons**.

</details>

<details>
<summary><strong>Configuration Options</strong></summary>

| Option | Default | Description |
| :--- | :--- | :--- |
| `gemini_api_key` | *(empty)* | Google AI Studio API key. If empty, AI Bartender runs safely in setup-guide mode. |
| `gemini_model` | `gemini-3.5-flash-lite` | Default Gemini model; switchable live inside the AI drawer without rebuilding. |
| `guest_menu_base_url` | *(empty)* | LAN URL encoded in the QR code (e.g. `http://192.168.1.50:8080/menu`). Defaults to `http://homeassistant.local:8080/menu`. |
| `order_notify_service` | *(empty)* | Optional Home Assistant notify service triggered on new guest orders (e.g. `mobile_app_iphone` or `persistent_notification`). |
| `order_webhook_url` | *(empty)* | Optional `http://` / `https://` webhook URL receiving a JSON POST on new guest orders. |

> **Port `8080/tcp`:** Disabled (`null`) by default. Enable port `8080` in the add-on **Network** tab to expose the read-only guest menu on your local Wi-Fi without requiring a Home Assistant login. **Never port-forward it to the public internet.**

</details>

<details>
<summary><strong>Personal Profile ZIP / JSON Backup &amp; Restore</strong></summary>

The public repository ships with a clean, empty (0 / Out) starter catalog — no personal bottles, brands, or notes are stored in git.

- Use **1-Minute Bar Setup** on first launch to tick off your core bottles and mixers.
- Export or restore your full inventory, rules, custom/edited recipes, ratings, notes, made counts, shopping list, custom menu presets, menu settings, and uploaded photos as a **`.zip` Full Backup** (or **JSON Download**) via **Profile → Data Transfer**.
- Imports accept both `.zip` and legacy `v1.9.x` `.json` backups: **Merge (`merge`)** preserves existing custom entries, while **Full Restore (`replace`)** automatically creates a safety backup under `backups/` first and restores data 1:1.
- **Server Safety Backups (`backups/`):** List, download, roll back (taking a fresh safety snapshot first), or delete `pre-restore-*.zip` backups directly from Profile with inline confirmation.
- Corrupt data files are quarantined under `quarantine/` and recovered from their last valid `.bak` snapshot, surfaced with an in-Profile alert banner & clear button; guest orders are automatically pruned after **24 hours** by default (configurable to `0/1/7/14/30` days in Profile).
- Imported archive images undergo strict zip-slip, size (`≤ 8 MB` / `25 MP`), and WebP validation before touching disk.

</details>

<details>
<summary><strong>Local Development & Tests</strong></summary>

```bash
cd baros
cp .env.example .env
# Optional: add GEMINI_API_KEY in .env
pip install -r requirements.txt
ALLOW_DIRECT_ADMIN=true uvicorn app.main:app --host 127.0.0.1 --port 8080 --reload
```

> **Security note:** `ALLOW_DIRECT_ADMIN` defaults to `false` in local mode. Do not combine `ALLOW_DIRECT_ADMIN=true` with `--host 0.0.0.0` on untrusted networks.

- Admin panel: `http://localhost:8080/`
- Guest menu: `http://localhost:8080/menu`

**Run test suite:**
```bash
python3 -m unittest discover -s baros/tests -v
```

</details>

---

<p align="center">
  <sub><strong>Development Note:</strong> Built with the assistance of the AI coding agent <strong>Antigravity (Google DeepMind / Gemini)</strong>.</sub><br />
  <sub>Changelog: <a href="./baros/CHANGELOG.md">CHANGELOG.md</a> · Docs: <a href="./baros/DOCS.md">DOCS.md</a> · License: <a href="./LICENSE">MIT</a> · Issues: <a href="https://github.com/Natcho35/BarOs/issues">GitHub Issues</a></sub>
</p>
