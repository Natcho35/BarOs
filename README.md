<div align="center">

<img src="./docs/banner.png" alt="BarOS — Home Assistant Ev Barı, Tat Radarı, AI Barmen ve Misafir Menüsü" width="100%" />

<p align="center">
  🇹🇷 <strong>Türkçe</strong> · <a href="./README.en.md">🇬🇧 English</a>
</p>

# BarOS

**Home Assistant için kişisel ev barı envanteri, 5 eksenli tat radarı, içki tadım kartları, dinamik Gemini AI Barmen ve misafir akşam menüsü eklentisi.**

![Sürüm](https://img.shields.io/badge/sürüm-1.12.0-D99B26?style=for-the-badge)
[![CI](https://github.com/Natcho35/BarOs/actions/workflows/ci.yml/badge.svg?branch=baros-v1)](https://github.com/Natcho35/BarOs/actions/workflows/ci.yml)
[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-3B82F6?style=for-the-badge)](./LICENSE)
![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Add--on-18BCF2?style=for-the-badge&logo=homeassistant&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Ingress](https://img.shields.io/badge/HA%20Ingress-Uyumlu-2EA043?style=for-the-badge)

<br />

<p align="center">
  <a href="https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FNatcho35%2FBarOs" target="_blank" rel="noreferrer"><img src="https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg" alt="Depoyu Home Assistant'a Ekle" /></a>
  <a href="https://my.home-assistant.io/redirect/supervisor_app/?app=bd95e6ec_baros" target="_blank" rel="noreferrer"><img src="https://my.home-assistant.io/badges/supervisor_app.svg" alt="BarOS Eklentisini Home Assistant'ta Aç" /></a>
</p>

<p align="center">
  <sub><strong>Tek tıkla depo ekleme notu:</strong> Bazı Home Assistant sürümlerinde yönlendirme pencereyi açıp URL alanını boş bırakabilir. Öyle olursa aşağıdaki adresi elle yapıştırın:<br /><code>https://github.com/Natcho35/BarOs</code></sub>
</p>

<p align="center">
  <sub><strong>Marketplace ≠ App Store (HA 2026.11+):</strong> <em>Ayarlar → Marketplace</em> (eski HACS) yalnızca entegrasyon, kart, tema ve şablon kurar; <strong>Apps (Add-ons)</strong> orada listelenmez. BarOS'u <strong>Ayarlar → Uygulamalar → Uygulama Yükle → ⋮ → Depolar</strong> üzerinden ekleyin.</sub>
</p>

</div>

---

## Ekran Görüntüleri

| Kokteyller (Koyu Speakeasy) | İçki Tadım Kartı (Absolut Elyx) |
| :---: | :---: |
| <img src="./docs/screenshots/desktop-cocktails.png" alt="BarOS Kokteyller Ekranı" width="100%" /> | <img src="./docs/screenshots/desktop-tasting-card.png" alt="BarOS İçki Tadım Kartı" width="100%" /> |

| Şaraplar Rehberi & Türkiye Bağ Haritası | Misafir Menüsü (Kağıt / Vintage Tema) |
| :---: | :---: |
| <img src="./docs/screenshots/desktop-wine-guide.png" alt="BarOS Şaraplar Rehberi ve 81 İl Türkiye Bağ Haritası" width="100%" /> | <img src="./docs/screenshots/guest-menu-paper.png" alt="BarOS Misafir Menüsü Kağıt Teması" width="100%" /> |

<p align="center">
  <strong>Mobil Görünüm (390px — Home Assistant Companion App Uyumlu)</strong><br /><br />
  <img src="./docs/screenshots/mobile-app.png" alt="BarOS Mobil Görünüm" width="260" />
</p>

---

## Özellikler

### Envanter, Tarifler & Tat Analizi
| Özellik | Detay |
| :--- | :--- |
| **5 Tam Sayfa Görünüm** | Kokteyller, Barım, Rehber, Alışveriş ve Siparişler masaüstü üst çubuğu ile mobil alt gezinmeden tam sayfa açılır; AI Barmen sağ çekmece olarak çalışır. |
| **Tam TR / EN Desteği** | Üst bar veya Profil'den anlık **Türkçe / İngilizce** geçiş (`?lang=en|tr`, `/menu` ile senkron): tüm yönetim arayüzü, 115 tarif, 296 ürünlük katalog, 8 sekmeli rehber, 81 il Türkiye şarap haritası, 323 tadım profili ve AI Barmen. |
| **296 Ürünlük Katalog** | Votka (aromalılar ayrı anahtarlarla), Cin (düz / pembe / narenciye ayrımıyla), Tekila, Rom, Viski, Likör & Aperatif, ayrı Kırmızı (Papazkarası, Urla Karası, Acıkara dahil) / Beyaz (Bornova Misketi, Vasilaki dahil) / Pembe Şarap, Köpüklü & Vermut, Bitterler, Rakı, genişletilmiş Bira (Tuborg, Efes, İsveç & `%0.0` alkolsüz), Diğer, İçecekler ve Diğer Malzemeler. Herkese boş (0 / Bitti) başlar. |
| **115 Kokteyl & Mocktail** | Türk & Anadolu imzaları, 12 alkolsüz (%0 ABV) mocktail, klasik Martini/Gibson/Abbey/Piña Colada/Sangria ailesi ve modern tarifler; seyreltme duyarlı ABV, 5 eksenli SVG tat radarı, 1x–6x porsiyon çarpanı, buz/teknik etiketleri, kardeş tarifler, Varyasyon Oluştur ve Barmen Modu. |
| **296/296 Tadım & Şişe Notları** | Barım'da herhangi bir içki adına tıklayarak *"Tadı Neye Benzer?"* kartını görün, kişisel şişe notu ve **Tekrar Al / Tekrar Alma** etiketi ekleyin (AI Barmen bağlamına da dahil edilir). |
| **İkame & Kaçınma Kuralları** | Yeni kurulumlarda nötr başlar; isteğe bağlı **3 adımlı kurulum sihirbazı** veya Profil'deki tek tıkla öneri çipleriyle (Lime → Limon, Cranberry / Nar → Vişne Suyu, kaçınılan malzemeler) düzenlenir, `.zip` / `.json` yedeğine `recipe_overrides` ve `deleted_seed_*` dahildir. |
| **Filtreleme, Görünüm & Ölçü** | Çoklu Tat, Alkol Düzeyi, Tür ve Baz Alkol filtreleri; aksan duyarsız çift dilli arama; **ml / cl / Oran (`br`)** ölçü ve ev ölçüsü ipuçları; **Kart / Liste** görünüm geçişi ve canlı ABV önizlemeli özel tarif editörü. |
| **İstatistik & Favoriler** | Profil ekranında KPI özeti, tıklanabilir En Çok Hazırlananlar (Top 5) çubuk grafiği, En Çok Kullanılan Baz İçkiler (veya stoktaki içki dağılımı) ve 4–5★ favori tarifler şeridi. |

### Rehber, Misafir Menüsü, AI Barmen & Yedekleme
| Özellik | Detay |
| :--- | :--- |
| **8 Sekmeli Rehber** | Cin & Tonik, Şaraplar (*"Anadolu'dan Kadehe"*: 5 bağ kuşağı, **81 il sınırlı, 5 bölgeli gerçek coğrafi Natural Earth inline SVG Türkiye haritası**, yerel üzümler, uluslararası çeşitler, kupajlar, 5 kategorili Türk mutfağı eşleşmeleri, servis sıcaklığı & Sangria rehberi), Anadolu & Türk Miksolojisi, İçki Kütüphanesi (8 aile), Tat & Oranlar (Buz & Kenar/Rim rehberi dahil), Ev Yapımı DIY (Sweet & Sour, Agave, Çilek Cini, Mavi Kelebek Çayı), Alışveriş Önerileri ve Parti Hesaplayıcı. |
| **Tam Sayfa Alışveriş Listesi** | Eksik malzemelerden, tadım kartlarından, güncellenebilir BarOS Önerileri akordeonundan veya **Diptekileri Ekle** ile tek tıkla ekleme; marka duyarlı **Alındı → Barıma Ekle** ile tam eşleşen şişeyi doğrudan stoğa aktarma. |
| **Misafir Menüsü (`/menu`)** | Restoran tarzı bölümlü düzen, **anlık TR / EN dil geçişi**, 6 tema, 5 hazır + özel kaydedilebilir menü şablonu, Yazdır / PDF çıktısı ve harici API gerektirmeyen SVG QR kod. |
| **Canlı Sipariş Kuyruğu** | En fazla 20 aktif sipariş limiti, IP bazlı hız koruması, opsiyonel **HA Notify / Webhook** bildirimleri, Bekliyor → Hazırlanıyor → Hazırlandı akışı, misafirler için gizlilik dostu canlı Siparişlerim takibi ve varsayılan **24 saat** (`0/1/7/14/30` gün) otomatik sipariş temizliği. |
| **Gemini AI Barmen & Vision** | `google-genai` SDK ile canlı model seçici, **TR / EN yanıt desteği**, **Yemek öncesi → Yiyecekle ▾ / Yemeğe uygun şarap ▾ → Yemek sonrası** hızlı öneri akışı, **Defterden Tarif Çıkar / Bar Menüsü Analiz Et / Raftan Stok Tara** fotoğraf tarama ve tek tıkla **Tariflerime Ekle**. API anahtarı boşsa güvenli modda çalışır. |
| **Yedekleme & Veri Dayanıklılığı** | Fotoğraflı **`.zip` Tam Yedek** (`v1.9.x` `.json` uyumlu), **Birleştir (`merge`) / Tam Geri Yükle (`replace`)** kipleri, **Profil'den `backups/` listeleme, indirme, tek tıkla geri yükleme & silme** (son 10 kopya), `quarantine/` uyarı bandı & temizleme ve atomik `.bak` kurtarması. |
| **Görseller & Temalar** | 12 özel SVG bardak çizimi (zeytin ve çilek garnitürleri dahil), isteğe bağlı WebP fotoğraf yükleme ve Otomatik / Koyu / Açık tema desteği. |

---

## Mimari

```mermaid
flowchart LR
  HAUser["Home Assistant Kullanıcısı"] -->|"Ingress (X-Ingress-Path)"| BarOS["BarOS FastAPI (:8080)"]
  Guest["Ev Wi-Fi Misafiri"] -->|"Salt-okunur /menu & /api/orders"| BarOS
  BarOS -->|"HA Modu: /data/options.json"| Storage["Veri Deposu (JSON + .bak + Cache)"]
  BarOS -->|"Lokal Mod: ./data/ & .env"| Storage
  BarOS -->|"google-genai SDK"| Gemini["Gemini API (Dinamik Model)"]
```

- **Çift Modlu Çalışma:** `/data/options.json` varsa otomatik olarak Home Assistant moduna (`/data/`), yoksa lokal geliştirme moduna (`./data/` ve `.env`) geçer.
- **Güvenlik & Erişim İzolasyonu:** Home Assistant modunda tüm admin/AI/düzenleme uçları yalnızca güvenilir Ingress proxy'sinden gelen `X-Ingress-Path` isteklerini kabul eder. `8080/tcp` portu varsayılan olarak **kapalıdır (`null`)**; açıldığında doğrudan yalnızca `/menu`, `/static/*`, `/api/uploads/*`, `/api/health`, `/api/menu`, `POST /api/orders` ve hız sınırlamalı `GET /api/orders/status` erişilebilir.
- **Ingress Tam Uyumu:** Tüm frontend bağlantıları ve API istekleri göreli (`./static/...`, `./api/...`, `./menu`) tanımlanmıştır; büyük `.zip` yüklemeleri için `ingress_stream: true` etkindir.

---

<details>
<summary><strong>Manuel Kurulum (Eklenti Deposu veya Local Add-on)</strong></summary>

> **Önemli (HA 2026.11+):** **Ayarlar → Marketplace** (eski HACS) yalnızca entegrasyon, kart, tema ve şablon kurar; **Apps (Add-ons)** Marketplace'te görünmez.

### Yöntem A: Custom App Repository (App Store)
1. Home Assistant'ta **Ayarlar → Uygulamalar (Apps) → Uygulama Yükle → Sağ üst `⋮` → Depolar** menüsünü açın.
2. `https://github.com/Natcho35/BarOs` adresini ekleyin.
3. **BarOS** eklentisini kurup başlatın ve **Yan menüde göster** anahtarını açın.

### Yöntem B: Local Add-on (`/addons/baros`)
1. Bu depodaki `baros/` klasörünü Home Assistant cihazınızda `/addons/baros` dizinine kopyalayın.
2. Mağaza menüsünden **Güncellemeleri kontrol et** diyerek listeyi yenileyin.
3. **Yerel Eklentiler** altında görünen **BarOS**'u kurup başlatın.

</details>

<details>
<summary><strong>Eklenti Yapılandırma Seçenekleri (<code>options</code>)</strong></summary>

| Ayar | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `gemini_api_key` | *(boş)* | Google AI Studio üzerinden alınan API anahtarı. Boşsa AI Barmen güvenli kurulum modunda çalışır. |
| `gemini_model` | `gemini-3.5-flash-lite` | Varsayılan Gemini modeli. Çekmecedeki dropdown üzerinden yeniden derlemeden anlık değiştirilebilir. |
| `guest_menu_base_url` | *(boş)* | QR kodun yönleneceği yerel ağ URL'si (ör. `http://192.168.1.50:8080/menu`). Boşsa `http://homeassistant.local:8080/menu` kullanılır. |
| `order_notify_service` | *(boş)* | Yeni misafir siparişinde tetiklenecek isteğe bağlı HA bildirim servisi (ör. `mobile_app_iphone` veya `persistent_notification`). |
| `order_webhook_url` | *(boş)* | Yeni misafir siparişinde JSON POST gönderilecek isteğe bağlı webhook adresi (`http://` / `https://`). |

> **Port `8080/tcp`:** Varsayılan olarak **kapalıdır** (`null`). Misafirlerin Home Assistant girişi gerekmeden aynı Wi-Fi üzerinden `/menu` sayfasına erişmesi için eklentinin **Ağ** sekmesinden `8080` portunu etkinleştirin. **Asla internete yönlendirmeyin (port-forward etmeyin).**

</details>

<details>
<summary><strong>Kişisel Profil ZIP / JSON Yedekleme &amp; Geri Yükleme</strong></summary>

Public depo herkes için genel ve **boş (`0` / `Bitti`)** bir katalogla gelir; kişisel şişe listeleri, markalar veya tadım notları repoda tutulmaz.

- İlk açılışta **1 Dakikada Bar Kur** sihirbazıyla temel şişe ve mikserlerinizi seçebilirsiniz.
- Üst bardaki **Profil → Veri Aktarımı** üzerinden tüm envanter, kural, özel/düzenlenmiş tarif, puan, not, hazırlama sayacı, alışveriş listesi, özel menü şablonları ve yüklü fotoğrafları **`.zip` Tam Yedek** (veya **JSON İndir**) olarak dışa aktarabilirsiniz.
- İçe aktarmada hem yeni `.zip` hem eski `v1.9.x` `.json` yedekleri desteklenir: **Birleştir (`merge`)** mevcut özel kayıtları korur; **Tam Geri Yükle (`replace`)** öncesinde otomatik `backups/` güvenlik yedeği alıp tüm veriyi yedekteki hâline bire bir döndürür.
- **Sunucu Güvenlik Yedekleri (`backups/`):** Profil penceresinden otomatik oluşturulan `pre-restore-*.zip` yedeklerini listeleyebilir, indirebilir, satır içi onayla geri yükleyebilir (öncesinde yeni güvenlik yedeği alınır) veya silebilirsiniz.
- Bozuk JSON/şema hatalarında dosyalar `quarantine/` klasörüne taşınıp `.bak` kopyasından kurtarılır ve Profil ekranında uyarı bandı + temizleme seçeneği gösterilir; misafir siparişleri varsayılan olarak **24 saat** sonra (`Profil` üzerinden `0/1/7/14/30` gün) otomatik temizlenir.
- İçe aktarılan arşivlerdeki görseller sıkı zip-slip, boyut (`≤ 8 MB` / `25 MP`) ve WebP doğrulamasından geçer.

</details>

<details>
<summary><strong>Lokal Geliştirme ve Otomatik Testler</strong></summary>

```bash
cd baros
cp .env.example .env
# İsteğe bağlı: .env içine GEMINI_API_KEY ekleyin
pip install -r requirements.txt
ALLOW_DIRECT_ADMIN=true uvicorn app.main:app --host 127.0.0.1 --port 8080 --reload
```

> **Güvenlik notu:** Lokal modda `ALLOW_DIRECT_ADMIN` varsayılan olarak `false`'tur. Güvenilmeyen ağlarda `ALLOW_DIRECT_ADMIN=true` ile `--host 0.0.0.0` kullanmayın.

- Yönetim paneli: `http://localhost:8080/`
- Misafir menüsü: `http://localhost:8080/menu`

**Test paketini çalıştırmak için:**
```bash
python3 -m unittest discover -s baros/tests -v
```

</details>

---

<p align="center">
  <sub><strong>Geliştirme Notu:</strong> Bu proje, yapay zeka destekli kodlama asistanı <strong>Antigravity (Google DeepMind / Gemini)</strong> yardımıyla hazırlanmıştır.</sub><br />
  <sub>Değişiklik geçmişi için <a href="./baros/CHANGELOG.md">CHANGELOG.md</a> · Detaylı eklenti dokümantasyonu için <a href="./baros/DOCS.md">DOCS.md</a> · Lisans: <a href="./LICENSE">MIT</a> · Hata bildirimi için <a href="https://github.com/Natcho35/BarOs/issues">GitHub Issues</a></sub>
</p>
