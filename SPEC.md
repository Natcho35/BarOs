# SPEC: BarOS — Home Assistant Add-on (Ingress + Dinamik Gemini AI Barmen + Misafir Menüsü)

> **Tarihsel Not:** Bu belge `v1.0.0` başlangıç spesifikasyonunu (40 tarif, varsayılan kurallar, `gemini-helium`) yansıtır. Güncel `v1.9.7` davranışı için (296 ürünlük boş başlayan katalog, 115 tarif, `gemini-3.5-flash-lite`, varsayılan kapalı `8080/tcp: null`, lokal `ALLOW_DIRECT_ADMIN=false`) [README.md](./README.md) ve [baros/DOCS.md](./baros/DOCS.md) belgelerine bakın.

## 1. Amaç
Evdeki içki envanterini marka bazlı ve 3 aşamalı stokla (`Dolu` / `Yarım` / `Dipte` / `Bitti`) — alkolsüz mikser ve taze malzemeleri ise adet/şişe sayacıyla — yöneten, kişisel ikame ve kaçınma kurallarını, otomatik alkol oranı (ABV) hesabını uygulayan, 5 eksenli tat radarı, kişisel tadım notları, özel SVG bardak illüstrasyonları (+ fotoğraf yükleme), güncel Gemini modelleriyle çalışan AI Barmen sohbeti ve sipariş destekli butik misafir menüsü (`/menu`) sunan **Home Assistant Add-on** web uygulaması.

## 2. Home Assistant Add-on & Yerel Geliştirme Mimarisi
- **Çift Modlu Çalışma (HA + Lokal Test):**
  - **HA Add-on Modu:** `/data/options.json` mevcutsa veriler `/data/` dizininde (`inventory.json`, `recipes.json`, `profile.json`, `menu.json`, `orders.json`, `uploads/`) saklanır; `gemini_api_key`, `gemini_model` ve `guest_menu_base_url` ayarları `/data/options.json` üzerinden okunur.
  - **Lokal Geliştirme Modu:** `/data/options.json` yoksa otomatik olarak `./data/` klasörüne ve `.env` dosyasına (`GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOW_DIRECT_ADMIN`, `GUEST_MENU_BASE_URL`) düşer. İlk açılışta veri dosyaları yoksa `seed/` altından otomatik kopyalanır.
- **Ingress Tam Uyumluluğu:**
  - Tüm CSS, JS, görsel ve `fetch()` istekleri kesinlikle **göreli yol** kullanır (`./static/...`, `./api/...`, `./menu`). Kökten başlayan `/api/...` veya `/static/...` yolları yasaktır.
  - Backend `X-Ingress-Path` başlığını destekler, `X-Frame-Options: DENY` koymaz ve `0.0.0.0:8080` üzerinde dinler.
- **Misafir Menüsü Portu & Erişim İzolasyonu:**
  - Ana yönetim arayüzü HA Ingress arkasında korunur. HA modunda yönetim/AI uçları hem `X-Ingress-Path` başlığını hem de güvenilir Ingress proxy IP'sini (`172.30.32.2`, `127.0.0.1`, `::1`) doğrular (`X-Forwarded-For` güvenilmez).
  - Doğrudan `8080` portundan yalnızca `/menu`, `/static/*`, `/api/uploads/*`, `/api/health`, salt-okunur `GET /api/menu` ve sipariş açıksa hız sınırlı `POST /api/orders` erişilebilir.
  - `gemini_api_key` hiçbir zaman istemciye dönmez veya loglanmaz.

## 3. Envanter, Marka Takibi, İkame & Kaçınma Kuralları
- **Alkollü şişeler (`track_mode: "level"`):** `Dolu`, `Yarım`, `Dipte`, `Bitti`. İlk üçü "Elimde Var" sayılır; `Dipte` olan bir ürünü kullanan tariflerde amber **`Stok Dipte`** rozeti çıkar.
- **Alkolsüz mikser & taze malzemeler (`track_mode: "count"`):** Adet/şişe/kutu/demet sayacı (`-` / `+`). `0` = Bitti, `<= low_threshold` (varsayılan `1`) = `Stok Dipte`.
- **Marka Takibi:** Her ürün `ingredient_key` (tür) ve `brand` (marka) bilgisine sahiptir. Tarif kartlarında ve detay ekranında eşleşen stoktaki markalar (önerilen marka `★` ile öne çıkarılarak) listelenir; `/menu` ekranında stok adedi gösterilmeden zarif marka özeti sunulur.
- **İkame Kuralları:** Arayüzden düzenlenebilir (varsayılan: `Lime suyu → Taze limon suyu`, `Cranberry / Nar suyu → Vişne suyu`). Eşleşmede kullanılan ikame rozetle gösterilir.
- **Kaçınma / Uyarı Kuralları:** Kaçınılan ürünler tariflerden gizlenmez; konuklar için yapılabilmesi adına kartta belirgin uyarı rozetiyle (`⚠ <etiket>`) gösterilir ve AI Barmen bilgilendirilir.
- **Kişisel Profil Dışa / İçe Aktarma:** Public repo genel bir başlangıç envanteri içerir. Her kullanıcı kendi barını, markalarını, kurallarını, özel tariflerini ve tadım notlarını JSON olarak dışa veya içe aktarabilir.

## 4. Tarifler, ABV, Tat Radarı, Görseller & Tema
- **40 gerçek ve dengeli tarif** (en az 15'i başlangıç envanteriyle hemen yapılabilir).
- **Otomatik ABV hesabı:** Yöntem bazlı seyreltme (`Shake`/`Dry Shake`/`Muddle & Shake`: %25, `Stir`: %20, `Roll`/`Shake & Build`/`Shake & Layer`/`Muddle & Build`: %15, `Build`: %10).
- **5 eksenli SVG tat radarı:** `Tatlı`, `Ekşi`, `Acı/Bitter`, `Sertlik`, `Ferahlık` (1–5).
- **Porsiyon çarpanı (`1x / 2x / 4x / 6x`) ve birim geçişi (`cl / ml`).**
- **Kişisel tadım notu ve 1–5 yıldız kalıcı kayıt.**
- **Görseller:** Her tarif için bardak şekli, renk katmanları, buz, köpük, kenar ve garnitüre göre özel inline SVG illüstrasyon + isteğe bağlı gerçek fotoğraf yükleme (`POST ./api/recipes/{id}/image`, WebP).
- **3 Modlu Tema:** `Otomatik` (varsayılan, `prefers-color-scheme`), `Koyu` (speakeasy `#0F1115` / `#D99B26`), `Açık` (butik bar menüsü kâğıdı `#F7F3EB` / `#1C1917` / `#B4690E`).

## 5. Misafir Menüsü (`/menu`) & Hafif Sipariş Sistemi
- Butik restoran/kokteyl bar menüsü estetiğinde salt-okunur akşam menüsü + harici API olmadan saf Python ile üretilen inline SVG QR kod.
- Opsiyonel sipariş modu: aktif sipariş kuyruğu **20** ile sınırlıdır, `POST ./api/orders` hız sınırlıdır (10 istek/dk/IP) ve yalnızca aktif menüdeki kokteylleri kabul eder.
- Ana panelde SSE yerine yalnızca sekme görünürken 5 sn'de bir hafif `./api/orders` kontrolü yapılır.

## 6. Dinamik Gemini "AI Barmen" Paneli
- `google-genai` SDK ile çalışır; varsayılan model `gemini-helium`.
- `./api/models` ucu güncel modelleri canlı çeker (10 dk bellek içi önbellek, anahtarsız/hata durumunda güvenli liste).
- Sistem bağlamı: güncel envanter (`Dipte` vurgulu + marka + mikser adetleri), ikameler, kaçınma uyarıları, yüksek puanlı/notlu tarifler, ekranda açık tarif ve içki eşleştirme rehberi.
- Hızlı barmen çipleri ve yapılandırılmış JSON çıktıyla tek tıkla **"Tariflerime Ekle"**.
- `gemini_api_key` boşsa uygulama çökmeden kurulum yönlendirmesi gösterir.

## 7. Doğrulama Senaryoları
1. Göreli yol (Ingress) kontrolü: HTML/JS/CSS içinde kökten başlayan `/api/` veya `/static/` olmamalı.
2. İkame ve stok uyarısı: Cosmopolitan/Margarita ikame rozetleri ve marka çipleri görünmeli; `Dipte` şişe veya düşük adetli mikser `Stok Dipte` rozetini tetiklemeli.
3. ABV ve hafiflik filtresi: "Hafif (%12 ABV altı)" aktifken yalnızca düşük ABV tarifler görünmeli.
4. Porsiyon çarpanı ve kalıcılık: `4x` ölçüleri 4 katına çıkarmalı; yıldız ve tadım notu `F5` sonrası korunmalı.
5. AI Barmen model seçici ve güvenli mod: Anahtarsızken çökmeden yönlendirme göstermeli; `./api/models` ve sistem promptu doğrulanmalı.
6. Misafir menüsü, sipariş ve mobil: `/menu` salt-okunur + inline SVG QR görünmeli, sipariş akışı çalışmalı ve `390px` genişlikte yatay taşma olmamalı.
