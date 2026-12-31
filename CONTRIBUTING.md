# Katkı Rehberi / Contributing to BarOS

BarOS'a katkı sağlamak için teşekkürler! Hem Türkçe hem İngilizce PR/Issue açabilirsiniz.

---

## Türkçe

### 1. Geliştirme Ortamı
```bash
cd baros
python3 -m pip install -r requirements.txt
ALLOW_DIRECT_ADMIN=true uvicorn app.main:app --host 127.0.0.1 --port 8080 --reload
```

### 2. Değişiklik Kuralları
- **Ingress uyumluluğu (kritik):** `baros/app/static/` altındaki tüm HTML, CSS ve JS dosyalarında kökten başlayan `/api/` veya `/static/` yolları **kullanmayın**; her zaman göreli yol (`./api/...`, `./static/...`, `./menu`) kullanın.
- **Kişisel veri gizliliği:** Kişisel envanter yedekleri, API anahtarları (`.env`, `baros/data/`) veya gerçek kişi/mekan adları depoya kesinlikle gönderilmemelidir.
- **Yeni tarif veya malzeme eklerken:**
  - `baros/app/seed/recipes.json` kayıtlarında `ice_note`, `garnish`, `story` ve `pairing` alanlarını doldurun.
  - `baros/app/seed/inventory.json` içindeki tüm katalog öğeleri başlangıçta `status: "Bitti"` (sayılabilirlerde `quantity: 0`) olmalıdır.
  - Yeni her `ingredient_key` için `baros/app/seed/knowledge.json` → `tasting_profiles.by_key` karşılığını ekleyin.
- **Testler:** PR açmadan önce depo kökünden aşağıdaki komutları çalıştırın:
  ```bash
  ruff check baros/app baros/tests
  python3 baros/scripts/check_frontend.py
  python3 -m unittest discover -s baros/tests -v
  ```

---

## English

### 1. Local Setup
```bash
cd baros
python3 -m pip install -r requirements.txt
ALLOW_DIRECT_ADMIN=true uvicorn app.main:app --host 127.0.0.1 --port 8080 --reload
```

### 2. Contribution Rules
- **HA Ingress compatibility (critical):** Never use root-absolute `/api/` or `/static/` paths in HTML, CSS, or JS under `baros/app/static/`. Always use relative paths (`./api/...`, `./static/...`, `./menu`).
- **Privacy:** Never commit personal inventory exports, `.env`, `baros/data/`, API keys, or private venue/personal names.
- **Adding recipes or catalog items:**
  - Populate `ice_note`, `garnish`, `story`, and `pairing` on seed recipes.
  - Keep all catalog entries in `baros/app/seed/inventory.json` starting out of stock (`status: "Bitti"`, `quantity: 0` for count-tracked items).
  - Add matching `tasting_profiles.by_key` entries in `baros/app/seed/knowledge.json`.
- **Checks:** Run before opening a PR:
  ```bash
  ruff check baros/app baros/tests
  python3 baros/scripts/check_frontend.py
  python3 -m unittest discover -s baros/tests -v
  ```
