# Changelog

Tüm önemli değişiklikler bu dosyada sürüme göre (en yeni en üstte) listelenir.

## [1.12.0] - 2027-01-02

### Tam TR / EN Çoklu Dil Desteği (Yönetim Arayüzü, Katalog, Rehber & AI Barmen)
- **Tam Arayüz Çevirisi (`js/i18n.js`):** Kokteyller, Barım, Rehber, Alışveriş, Siparişler, Profil, Misafir Menüsü yönetimi, 3 adımlı kurulum sihirbazı, tat radarı, 81 il Türkiye şarap haritası etiketleri, teknikler, birimler ve API hata mesajları anlık **TR / EN** geçişiyle tamamen çevrilebilir hâle getirildi (`baros_lang` + `baros_menu_lang` senkronizasyonu ve `?lang=en|tr` desteği).
- **Tam İngilizce İçerik Paketi (`seed/i18n_en/`):** 115 temel kokteyl tarifi, 296 ürünlük envanter adı ve notları, 145+ malzeme adı, 8 sekmeli rehberin tamamı (Cin–Tonik, *"From Anatolia to the Glass"* Türkiye şarap rehberi, Anadolu Miksolojisi, İçki Kütüphanesi, Tat & Oranlar, DIY, Alışveriş Önerileri) ve 323 tadım profili (`by_brand` + `by_key`) kanonik veri yapısını bozmadan İngilizce overlay olarak eklendi.
- **İngilizce AI Barmen & Misafir Menüsü:** `POST /api/ai/chat`, `GET /api/models`, `GET /api/knowledge` ve `GET /api/menu` uçları `lang=en|tr` desteği kazandı; AI Barmen İngilizce modda akıcı İngilizce yanıtlar verir ve düzenlenmemiş temel tariflerde EN metinleri döndürür.

## [1.11.0] - 2026-12-31

### Güvenlik Yedekleri & Karantina Yönetimi
- **Sunucu Güvenlik Yedekleri UI & API (`backups/`):** `Profil → Veri Aktarımı` altından `backups/pre-restore-*.zip` güvenlik yedekleri artık doğrudan listelenebilir, indirilebilir, tek tıkla geri yüklenebilir (mevcut durum önce yeni bir güvenlik yedeği olarak saklanır) veya silinebilir (`GET/DELETE /api/profile/backups`, `POST /api/profile/backups/{filename}/restore`).
- **Karantina Uyarı Bandı (`quarantine/`):** Bozuk JSON/şema kurtarması sonrası `quarantine/` klasöründe dosya biriktiğinde Profil düğmesinde ve penceresinde uyarı gösterilir; inceleme sonrası satır içi onayla temizlenebilir (`POST /api/profile/quarantine/clear`).
- **Ingress Stream Desteği:** `baros/config.yaml` içine `ingress_stream: true` eklenerek Home Assistant Ingress üzerinden büyük `.zip` yedek yüklemelerinin akış (stream) ile iletilmesi sağlandı.
- **Bağımlılık Güncellemesi:** `fastapi>=0.169.1,<1.0` güncellemesi birleştirildi (PR #15).

### Dokümantasyon & Vitrin Görselleri
- **Güncel Vitrin Ekran Görüntüleri:** `docs/screenshots/` görselleri `115` kokteyl / `296` ürün, `Oran (br)` ve `Kart | Liste` arayüzü, güncel tadım kartı, **81 il sınırlı Natural Earth SVG Türkiye Şarap Haritası** ve `TR | EN` Kağıt temalı misafir menüsüyle yenilendi.
- **HA Marketplace / App Store Açıklaması:** `README.md`, `README.en.md` ve `baros/DOCS.md` içine Home Assistant 2026.11 **Ayarlar → Marketplace (HACS)** ile **Ayarlar → Uygulamalar (App Store) → Depolar** ayrımını açıklayan not eklendi.

## [1.10.0] - 2026-12-31

### Yedekleme, Geri Yükleme & Veri Dayanıklılığı
- **Tam Geri Yükleme (`mode=merge|replace`) & Otomatik Güvenlik Yedeği:** `POST /api/profile/import` ucuna `mode` parametresi eklendi (`merge` varsayılan). `replace` kipinde boş `menu_presets`, `shopping`, `custom_recipes`, `recipe_overrides` dahil paketteki hâle bire bir dönülür; işlem öncesinde mevcut verinin ve fotoğrafların zaman damgalı güvenlik yedeği `backups/pre-restore-*.zip` olarak saklanır (son 10 kopya tutulur). Ön yüzde **Birleştir / Tam Geri Yükle** kip seçimi ve iframe uyumlu satır içi onay adımı eklendi.
- **Fotoğraflı `.zip` Yedek & Eski JSON Uyumluluğu:** `GET /api/profile/export?format=zip` (`json` varsayılan korunur) profil verisiyle birlikte `uploads/*.webp` dosyalarını ve düzenlenmemiş temel tarif fotoğraflarını (`recipe_images`) tek arşivde paketler. `POST /api/profile/import` hem yeni `.zip` hem eski `v1.9.x` `.json` yedeklerini kabul eder; zip-slip, sembolik bağ, şifreleme, dosya sayısı (`≤ 250`), boyut (`profile.json ≤ 5 MB`, görsel `≤ 8 MB` / `25 MP`, toplam `≤ 64 MB`) ve WebP doğrulaması disk değişmeden uygulanır.
- **Bozuk Veri Dosyası Koruması (`.bak` & Karantina):** Atomik JSON yazımlarında geçerli önceki sürüm `<dosya>.bak` olarak korunur (bozuk dosya sağlam `.bak` yedeğini ezmez). Bozuk JSON veya şema hatası algılandığında dosya `quarantine/` klasörüne taşınır (son 20 kopya), `.bak` üzerinden kurtarma denenir ve açık uyarı günlüğü yazılır; `seed/` dosyalarına dokunulmaz.
- **Yapılandırılabilir Sipariş Saklama Süresi:** `ProfileSettings.order_retention_days` (`0 / 1 / 7 / 14 / 30` gün, varsayılan **`1` = 24 saat**) eklendi. Süresi dolan tüm siparişler (tüm durumlar) açılışta, okuma/oluşturma ve profil kaydı sırasında otomatik temizlenir.
- **Profil Arayüzü Güncellemeleri:** **Tam Yedek (.zip)** birincil, **JSON İndir** ikincil dışa aktarma olarak konumlandırıldı; birleşik `.zip`/`.json` yükleme ve sipariş geçmişi saklama seçicisi eklendi.

## [1.9.7] - 2026-12-30

### Veri Bütünlüğü & Güvenlik Sertleştirme
- **Silinen Temel (Seed) Kayıt Tombstone'ları:** Temel katalogdan silinen tarif ve envanter öğelerinin kimlikleri artık profilde `deleted_seed_recipe_ids` ve `deleted_seed_inventory_ids` alanlarında saklanır; yeniden başlatma ve geçiş sürümü artışlarında geri gelmez (gizleme akışı etkilenmez, JSON yedeğe dahildir).
- **Sunucu Tarafı `source` Doğrulaması & Yedek Temizliği:** `POST /api/recipes` yalnızca `custom` ve `ai` kaynaklarını kabul eder (`seed` / `edited` → `422`). Dışa aktarımda `edited` temel tarifler artık yalnızca `recipe_overrides` altında gider (çift kayıt kalktı); içe aktarımda `format: "baros-profile-v1"` doğrulanır, envanter kimlikleri tekilleştirilir ve katalog dışı eski `seed` kayıtları `custom`a normalize edilir.
- **Varsayılan Ağ Güvenliği (Breaking Default):**
  - `baros/config.yaml` içinde `8080/tcp` portu varsayılan kapalı (`null`) yapıldı. Misafirlerin Wi-Fi'dan `/menu` açabilmesi için HA eklenti **Ağ** sekmesinden `8080` portunu etkinleştirin (mevcut kurulumların ayarı korunur).
  - Lokal/Docker modunda `ALLOW_DIRECT_ADMIN` varsayılanı `false` yapıldı (`README.md` / `README.en.md` komutu `--host 127.0.0.1` ile güncellendi).
- **İstek Boyutu, Piksel & Liste Sınırları:** Uç bazlı gövde boyutu sınırı (`MaxBodySizeMiddleware`), `25 MP` görsel piksel sınırı (`DecompressionBombError` → `400`), model liste `max_length` sınırları eklendi.
- **URL Doğrulama, Webhook & Sipariş Güvenliği:** `custom_guest_url` ve `/api/menu/qr?url=...` için `http://` / `https://` şema doğrulaması eklendi; webhook/HA notify istekleri HTTP yönlendirmelerini (`3xx`) izlemez; sipariş kimliği `16 hex` karaktere uzatıldı ve `GET /api/orders/status` hız sınırına (`60/dk/IP`) alındı.
- **AI Barmen Fallback Bütçesi & Sipariş Yoklaması:** Toplam duvar saati bütçesi (metin `25 sn`, fotoğraf `40 sn`) eklenerek uzun zaman aşımlarında `70 sn+` fallback beklemesi engellendi; ön yüz sipariş yoklaması yorumla uyumlu hâle getirildi (Siparişler sayfası veya aktif sipariş varken `5 sn`, boşta `30 sn`).

### CI/CD, Bağımlılıklar & Belgeler
- **Test Kapılı GHCR Yayını & Değişmez Etiketler:** `build.yml` içinde `verify` (Ruff + `check_frontend.py` + `unittest` + gizlilik taraması) işi eklendi ve `build` buna bağlandı (`needs: verify`). Aynı sürüm etiketi GHCR'da zaten varsa üzerine yazma atlanır; her yeni imaj `sha-<7>` etiketiyle de basılır.
- **Bağımlılık & Aksiyon Güncellemeleri:** `requirements.txt` üst major sınırlarla güncellendi (`fastapi>=0.169.0,<1.0`, `pillow>=13.0.0,<14.0` vb.); `actions/checkout@v7` ve `actions/setup-node@v7` ile `ci.yml` `permissions: contents: read` eklendi; Docker taban imajı ARM64 kararlılığı için `python:3.12-slim` olarak korundu (`dependabot.yml`: `>= 3.13.0` yoksay).
- **Belge Temizliği:** `CHANGELOG.md` içindeki yerel `file://` bağlantıları temizlendi; `SECURITY.md` (`1.9.x`, gizlilik & `homeassistant_api` notları), `SPEC.md` (tarihsel v1.0.0 işareti), `README.md`, `README.en.md` ve `baros/DOCS.md` güncellendi.

## [1.9.6] - 2026-12-30

### Yeni Özellikler & İyileştirmeler
- **Home Assistant Sipariş Bildirimleri & Webhook (Opsiyonel):** `config.yaml` içine `homeassistant_api: true`, `order_notify_service` ve `order_webhook_url` ayarları eklendi. Misafir `/menu` üzerinden sipariş verdiğinde arka planda (yanıtı bekletmeden) yerel HA bildirim servisine ve/veya webhook adresine uyarı gider. `Profil` ekranında aktif kanal durumu ve **Test Bildirimi Gönder** düğmesi yer alır.
- **Gerçek Coğrafi Türkiye Bağcılık Haritası (Uygulama İçi):** `Rehber → Şaraplar → Türkiye` bölümündeki şematik harita, kamu malı Natural Earth verisinden sadeleştirilmiş **81 il sınırlı, 5 şarap bölgeli ve göl kesitli** (Van, Tuz, Beyşehir, Eğirdir) etkileşimli inline SVG Türkiye haritasıyla değiştirildi.
- **AI Barmen Şarap Eşleştirme Çipi:** Çekmeceye **Yemeğe uygun şarap ▾** hızlı seçicisi eklendi; sistem istemine stoktaki şaraplar ve *Anadolu'dan Kadehe* eşleştirme ilkeleri ile servis sıcaklıkları otomatik eklenir.
- **Barım'da Gecikmesiz (Debounced) Stok Güncelleme:** `Dolu / Yarım / Dipte / Bitti` ve `+/−` düğmeleri satırı, sekme sayaçlarını ve akordeon rozetlerini anında günceller; `450 ms` debounce ile arka planda sessiz senkron yapar ve kaydırma konumunu bozmaz.
- **`dash` Ölçü Gösterimi Cilası:** `ml`, `cl` ve `br` modlarında `2 dash` gibi satırlar `2 ml` yerine `2 dash` (çarpanla `2x → 4 dash`, `2-3 dash → 4-6 dash`) olarak gösterilir; yinelenen `(≈ 2 dash)` ev ölçüsü ipucu gizlenir.
- **JSON Yedek Hatırlatıcısı:** `Profil → Veri Aktarımı` altında son yedekleme zamanı (`Bugün`, `X gün önce` veya `Henüz yedek alınmadı`) gösterilir ve her dışa aktarımda `last_backup_at` kaydedilir.

### Altyapı, CI & Bakım
- **Temiz `SIGTERM` Kapanışı (`exit code 0`):** `baros/app/run.py` (`CleanExitServer`) ile Home Assistant Supervisor'un güncelleme/durdurma sırasında yazdığı `exit code 143` uyarısı giderildi.
- **GHCR Çift Derleme Önleme & Bağımlılık Güncellemeleri:** `build.yml` `push` tetikleyicisine ve `concurrency` grubuna sadeleştirildi, Docker aksiyonları (`v4`/`v7`) ve Python paket taban sürümleri (`fastapi`, `uvicorn`, `pydantic`, `python-multipart`, `google-genai`) güncellendi. `dependabot.yml` içinde haftalık PR gruplaması eklendi; ARM64 wheel kararlılığı için `python:3.12-slim` korundu.
- **Güçlendirilmiş CI & Modüler Testler:** `ruff.toml` ve `baros/scripts/check_frontend.py` (JS sözdizimi, `App.*` dışa aktarım kontrolü, göreli yol ve sürüm senkron kontrolü) `ci.yml` içine eklendi; tek parça `test_baros.py`, `helpers.py`, `test_seeds.py`, `test_migrations.py`, `test_ai.py` ve `test_api.py` modüllerine bölündü.

## [1.9.5] - 2026-12-30

### Bilgi Doğruluğu & Katalog (`292 → 296` ürün)
- **ABV & Etiket Düzeltmeleri:**
  - `Yeni Rakı Giz`: `%45.0 → %68.0 ABV` (sınırlı üretim kraft rakı; tadım kartı sertlik `5/5`, 1:2 su servis ipucu).
  - `Absolut Peppar`: `%40.0 → %38.0 ABV`.
  - `Melleruds Utmärkta Pilsner`: `%4.5 → %4.2 ABV` (envanter & tadım kartı).
  - `Tuborg Smooth`: `%4.6 → %4.5 ABV`.
  - `Kahlúa`: `%20.0 → %16.0 ABV` (Avrupa/TR raf standardı).
  - `Kraken Black Spiced`: `koyu_rom → baharatli_rom` anahtarına taşındı (*Baharatlı Koyu Rom*).
  - `Belfast`: `"İrlanda Stili Lager"` olarak netleştirildi.
  - Yoğun şeker şurubu notasyonu envanter, `Tat & Oranlar`, `Ev Yapımı DIY` ve tadım kartlarında **`1:2 → 2:1`** olarak düzeltildi (cin-tonik ve rakı-su oranlarına dokunulmadı).
- **4 Yeni Yerel Türk Şarabı (`mode: "wine"` tadım kartlarıyla):** **Papazkarası** (Trakya), **Urla Karası** (Kıyı Ege/Urla), **Acıkara** (Antalya Elmalı) ve **Vasilaki** (Bozcaada) eklendi.
- **Klasik Reçete Cilası:** `Gin Fizz`'e `1.5 cl Şeker Şurubu (1:1)` (şurupsuz hâli *Gin Rickey* notuyla), `Artillery`'ye `2 dash Angostura Bitters` eklendi; `Abbey` (*Lillet Blanc / Orange Blossom*) ve `Peach Bellini` (*beyaz şeftali püresi*) notları netleştirildi; `Irish Car Bomb` (`Bira`) ve `Jäger Bomb` (`Highball`) bardakları düzeltildi.

### Performans & Optimizasyon
- **Arka Uç Önbellekleme (`storage.py` & `main.py`):** Tüm JSON veri okuyucularına güvenli kopyalamalı `(mtime_ns, size)` bellek içi önbellek ve `evaluate_all_recipes` + `analyze_one_missing` için imza tabanlı değerlendirme önbelleği eklendi.
- **Ayrı `/api/knowledge` Ucu (`ETag` + `304`):** `knowledge.json` (`~199 KB`) ilk açılış bootstrap yükünden ayrıldı; `requestIdleCallback` ile arka planda veya `Rehber` / `Alışveriş` / içki tadım kartı açıldığında tek seferde yükleniyor.
- **Ön Yüz Akıcılık:** `.recipe-card` ve `.inv-row` için `content-visibility: auto`, tüm `<script>` etiketlerine `defer` ve sık yapılan hafif işlemlerde (alışveriş işaretleme/silme, tarif `Yaptım +1`, tarif puan/not ve şişe notu) tam `loadBootstrap()` yerine yerinden (in-place) state güncellemesi eklendi.
- **Docker Sağlık Kontrolü:** `Dockerfile` içine `/api/health` tabanlı stdlib `HEALTHCHECK` eklendi.

## [1.9.4] - 2026-12-29

### Eklenenler
- **Genişletilmiş Türkiye Şarapları Rehberi (*"Anadolu'dan Kadehe"*):** `Rehber → Şaraplar → Türkiye` bölümü 5 ana bağ kuşağına (yeni **Akdeniz**: Antalya Elmalı · Isparta · Hatay — *Acıkara, Barburi, Patkara* dahil), genişletilmiş yerel üzümler (*Mazrona/Mazruna, Kerküş, Şire, Horozkarası, Karaoğlan, Urla Karası, Foça Karası, Gaydura, Yapıncak* vb.) ve zengin teruar notlarına yükseltildi.
- **Özgün Inline SVG 5 Bölge Türkiye Şarap Haritası:** Açık/koyu tema uyumlu, harici varlık veya telifli görsel içermeyen etkileşimli şematik bölge haritası ve renkli hızlı geçiş etiketleri eklendi (haritaya veya etikete dokununca ilgili bölge kartı vurgulanır).
- **Yerel Üzümler, Uluslararası Çeşitler & Kupajlar:**
  - *Başlıca Yerel Üzümler: Hızlı Bakış* (8 üzümlü mobil kart uyumlu tablo + üretici/rakım notu)
  - *Uluslararası Üzümlerin Anadolu Yorumu* (7 çeşit: Syrah/Şiraz, Cabernet Sauvignon & Merlot, Cabernet Franc, Pinot Noir, Chardonnay, Sauvignon Blanc, Viognier)
  - *Köprü Kuranlar: Yerel ve Karma Kupajlar* (7 kupajlık mantık ve tadım profili tablosu)
- **Türk Mutfağıyla Şarap Eşleştirme Rehberi & Servis Sıcaklığı Kılavuzu:** 3 temel ilke kartı, 5 açılır-kapanır mutfak kategorisi (*Mezeler & Zeytinyağlılar, Kebaplar/Güveçler & Izgara Etler, Hamur İşleri & Sokak Lezzetleri, Deniz Ürünleri & Balık, Peynirler & Tatlılar* — toplam 16 eşleşme) ve 5 satırlık servis sıcaklığı kılavuzu eklendi.

## [1.9.3] - 2026-12-29

### Eklenenler
- **Bornova Misketi (Beyaz Şarap):** `Barım → Şarap (Beyaz)` kataloğuna İzmir/Ege aromatik beyaz üzümü **Bornova Misketi**, özel şarap tadım kartı (`mode: "wine"`), `Rehber → Şaraplar` beyaz üzüm listesi ve Türk mutfağı eşleşme satırı eklendi.
- **Sangria Tarifleri & Rehberi (`113 → 115` tarif):** Ayrı **`Kırmızı Sangria (Sangria Roja)`** ve **`Beyaz Sangria (Sangria Blanca)`** reçeteleri (`category: "Şarap"`), filtre ve özel tarif editörü **`Şarap`** seçeneği ve `Rehber → Şaraplar` içine kapsamlı **Sangria Rehberi** bölümü eklendi.
- **Genişletilmiş Bira Kataloğu (`247 → 292` ürün):**
  - `Carlsberg` ve `Heineken` ile `Weihenstephaner Hefeweissbier` ve `Erdinger Weissbier` ayrı ürünler olarak bölündü.
  - **Alkolsüz biralar (`%0.0 ABV`, `alkolsuz_bira`):** `Carlsberg 0.0`, `Heineken 0.0`, `Norrlands Guld Alkoholfri` ve `Mariestads Alkoholfri` eklendi (mikser tadım şemasıyla alkollü profillerden yalıtıldı).
  - **Türk Tuborg Grubu:** `Tuborg Gold`, `Tuborg Filtresiz`, `Tuborg Special`, `Tuborg Ice`, `Tuborg Smooth`, `Carlsberg Luna`, `Frederik` serisi (`IPA`, `Yakima IPA`, `Märzen Lager`, `Wheat IPA`), `1664 Blanc`, `Sol`, `Desperados`, `Grimbergen Blonde`, `Kilkenny`.
  - **Anadolu Efes Grubu:** `Efes Malt`, `Efes Özel Seri`, `Efes Xtra`, `Efes Glutensiz`, `Belfast`, `Bremen`, `Beck's`, `Miller Genuine Draft`, `Bud`, `Stella Artois`, `Erdinger Weissbier`, `Hoegaarden`, `Leffe Blonde`, `Duvel`, `Amsterdam Navigator`.
  - **Popüler İsveç Biraları:** `Norrlands Guld Export`, `Mariestads Export`, `Falcon Export`, `Pripps Blå`, `Eriksberg Original`, `Melleruds Utmärkta Pilsner`, `Oppigårds Amarillo`, `Stigbergets Amazing Haze`, `Carnegie Porter`.
  - Tüm yeni bira ve alkolsüz bira çeşitleri için özel tadım kartları eklendi; `İçki Kütüphanesi → Bira` bölümü alkolsüz bira satırıyla güncellendi.

### Düzeltmeler & Temizlik
- **`Kırmızı / Beyaz Şarap` Kaldırıldı:** Eski jenerik `sarap` yer tutucu kayıtları (`inv-wine`, `nh-wine`, `"Kırmızı / Beyaz Şarap"`, `"Çeşitli Şaraplar"`) mevcut kurulumlardan migrasyonla temizlenir (kişisel isimli şarap şişeleri korunur).
- **`Agave / Şeker Şurubu` → `Şeker Şurubu (1:1)`:** Eski birleşik şurup etiketi 11 temel tariften, `Rehber`'den ve `migrate_inventory_list` / `_sync_seed_recipes` migrasyonlarından temizlendi; `mix-sugar-syrup` ile tekilleştirilir ve ayrı `Agave Şurubu` korunur.
- **Kısa Marka Anahtarı Koruması:** `resolveTastingProfile` alt-metin eşleştirme alt sınırı `3 → 4` karaktere çıkarıldı ve `alkolsuz_bira` `noSubstrKeys` listesine eklendi (böylece `"sol"`/`"bud"` gibi kısa anahtarlar `Absolut` gibi alakasız şişelerle eşleşmez).

## [1.9.2] - 2026-12-29

### Düzeltmeler & İyileştirmeler
- **İkame Motoru & Gösterim Düzeltmeleri (Cosmopolitan ve diğer tüm tarifler):**
  - Aktif ikame kuralı (`kizilcik_suyu → visne_suyu`, `lime_suyu → limon_suyu`, `nar_suyu → visne_suyu` vb.) artık hedef malzeme henüz stokta olmasa bile kartlarda (`Kart` ve `Liste` görünümleri), tarif detayında ve `Eksik Malzemeli` sekmesinde görünür ve eksik listesinde doğrudan ikame hedefini (`Vişne Suyu`) ister/gruplar.
  - Türkçe ve aksanlı anahtar yazımlarına tolerans (`_norm_key`) ve `Profil & Ayarlar` ikame/kaçınma formlarına otomatik tamamlanan `<datalist>` eklendi.
  - Kullanıcının açıkça tanımladığı ikame kuralları yerleşik eşdeğerlere (`BUILT_IN_EQUIVALENTS`) göre önceliklendirildi; `nar_suyu` kuralı `nar_surubu` eşdeğerini de kapsar.
  - Tarif detayında ve **Barmen Modu**'nda ikameli malzeme adı (`Vişne Suyu`), orijinal notu (`orijinal: Kızılcık Suyu`), ikame açıklaması ve doğru alışveriş hedefi gösterilir. **Parti Hesaplayıcı** artık etkin ikame anahtarını/adını toplar.
  - Kokteyl araması ikame hedef ve rozet metinlerini de tarar (ör. `"vişne"` araması `Cosmopolitan`'ı bulur).
- **İngilizce Misafir Menüsü (`/menu` `EN`) Başlık & Etiket Çevirileri:** 5 hazır şablonun tamamı ve varsayılan menü için `title_en` / `subtitle_en` çevirileri eklendi (`Alkolsüz Kokteyl Menüsü → Zero-Proof Cocktail Menu` vb.); özel menüler için isteğe bağlı EN başlık/alt başlık alanları sunuldu. Kategori (`Prosecco`, `Şarap` türleri, `Karışık`), jenerik malzeme (`Türk Kahvesi → Turkish Coffee` vb.) ve `"Ev sahibi sevmiyor" → "Host avoids"` çevirileri tamamlandı.
- **Menü Şablonları — `Klasikler` & `Şablonu Temizle`:** *Speakeasy Klasikleri* şablonu ve *Speakeasy* tema etiketi geriye dönük uyumluluk korunarak **`Klasikler`** / **`Klasik (Altın Çerçeve)`** olarak sadeleştirildi. Misafir Menüsü Yönetim penceresine **`Şablonu Temizle`** butonu ve canlı `Seçili: N` sayacı eklendi.

## [1.9.1] - 2026-12-29

### Eklenenler
- **Piña Colada Ayrımı (`112 → 113` tarif, `246 → 247` ürün):** Klasik Porto Riko reçetesi **`Piña Colada (Klasik)`** (`beyaz_rom`, `hindistan_cevizi_kremasi`, `ananas_suyu`) yeni tarif olarak eklendi; mevcut tarif **`Viskili Piña Colada (Kahveli)`** olarak adlandırılıp açıklaması güncellendi. `Barım → Diğer Malzemeler` kataloğuna `Hindistan Cevizi Kreması` ve tek tip mikser tadım kartı eklendi.
- **Sade Başlangıç Profili & Atlanabilir 3 Adımlı Kurulum Sihirbazı:** Yeni kurulumlarda `seed/profile.json` artık boş/nötr başlar (kişisel ikame veya kaçınma kuralı zorlamaz). İlk açılıştaki *Barını 1 Dakikada Kur* akışı **1. Şişe & Mikserler → 2. İkame Önerileri → 3. Sevmediklerim** olarak 3 isteğe bağlı adıma bölündü; her adım veya kurulumun tamamı tek tıkla atlanabilir. `Profil & Ayarlar` ekranına tek tıkla eklenebilir **Önerilen İkameler** ve **Sık Kaçınılanlar** çipleri eklendi.
- **AI Barmen Hızlı Çip Sıralaması & `Yiyecekle ▾` Seçicisi:** AI Barmen hızlı önerileri *Yemek öncesi (Aperatif) → Yiyecekle ▾ → Yemek sonrası (Digestif) → Dipte kalan şişeleri erit → Alışveriş önerisi iste → Görsel Tarama* sırasına alındı. `Yiyecekle ▾` tıklandığında meze, kanepe, peynir, ızgara, ağır/baharatlı yemek, balık, pizza/makarna, tatlı seçenekleri ve serbest yemek yazma kutusu açılır.
- **Aksan Duyarsız Arama:** Kokteyl, Barım, Rehber ve Menü seçici aramaları Türkçe/aksanlı karakterleri normalize eder (ör. `"pina colada"` araması `"Piña Colada"` tariflerini bulur).

### Düzeltmeler & İyileştirmeler
- **113 Tariflik Doğruluk & Kategori Denetimi:** `coastal-highball` eksik `deniz_tuzu` anahtarı `tuz` olarak düzeltildi; `spicy-peach-fizz` ve `becherovka-tonic` kategorileri `"Viski"` yerine `"Likör & Aperatif"` yapıldı; `tommys-margarita` agave şurubu anahtarı `agave_surubu` olarak düzeltildi; `pink-daiquiri` → **`Pink Gin Daiquiri`**, `dr-funk` (`style: "İmza"`), `gin-fizz`, `pink-suzy`, `limoncello-french-75`, `palazzo-jungle` ve `around-the-world` (`2 cl` nane likörü) denge/açıklama düzeltmeleri tamamlandı. Düzenlenmemiş `source == "seed"` tarifler mevcut kurulumlarda otomatik senkronize edilir.
- **Alışveriş Önerileri Akordeonu:** `BarOS Önerileri` açık/kapalı durumu `state.shoppingSuggestOpen` ile korunur; `↻ Güncelle`, `Stoktakileri Göster` veya `Gizle` tıklandığında kutu kapanmaz.

## [1.9.0] - 2026-12-29

### Eklenenler
- **Akıllı & Güncellenebilir Alışveriş Önerileri:** `Alışveriş → BarOS Önerileri` artık stoktaki (`Dolu`/`Yarım` veya yeterli adetli) ürünleri otomatik gizler (`Stoktakileri Göster` anahtarıyla tekrar görülebilir), `↻ Güncelle` butonu sunar ve 3 dinamik grupta (*En Çok Tarif Açan Eksikler*, *Dipte & Tekrar Alınacaklar*, *BarOS Seçkisi & Özel Öneriler*) listelenir. Kullanıcı kendi özel önerilerini ekleyip silebilir.
- **Birleşik Gizleme & Seçimli Geri Getirme:** Kokteyller, Barım ürünleri ve Alışveriş önerileri tek tıkla gizlenebilir (`hidden_recipe_ids`, `hidden_inventory_ids`, `hidden_suggestion_keys`; JSON yedeğe dahildir). **Gizlenenler** penceresinde 3 sekme, arama, çoklu onay kutusu ve **Seçilenleri Geri Getir** / **Tümünü Geri Getir** desteği bulunur.
- **Alışveriş Listesini Paylaş / Kopyala:** Bekleyen ürünleri kategoriye göre gruplanmış sade metin olarak tek tıkla panoya kopyalayan `Listeyi Kopyala` butonu eklendi (HA Ingress iframe uyumlu).
- **Düşük Şeker / Şekersiz Filtresi:** Filtre paneline düşük şekerli (`tatli <= 2`) ve ilave şurup/tatlı gazoz içermeyen tarifleri süzen `Düşük Şeker / Şekersiz` anahtarı eklendi.
- **Tat Radarı Benzerliği (`Bunu Sevdiysen`):** Tarif detay modalında 5 eksenli Öklid mesafesine göre farklı baz alkollerden de en yakın 4 tarif `%XX benzer` etiketiyle önerilir.
- **AI Barmen Alışveriş Önerisi:** Tek tıkla `Alışveriş önerisi iste` çipi, eksikler ve `Dipte` stoklara göre JSON `shopping_suggestions` kartları ve `+ Alışverişe Ekle` butonları üretir.
- **Gemini Vision — Raftan Stok Tara:** `Barım` ve AI Barmen çekmecesindeki `Raftan Stok Tara` akışı, katalog referansıyla fotoğraftaki şişeleri eşleştirip düzenlenebilir `Dolu | Yarım | Dipte` seçicisiyle tek tek veya `Tümünü Uygula` ile kaydeder.

## [1.8.1] - 2026-12-29

### Düzeltmeler & İyileştirmeler
- **Şarap Rehberi Sadeleştirmesi:** `Rehber → Şaraplar` bölümünde Türkiye satırının yanındaki `Öncelikli` etiketi kaldırıldı (Türkiye yine ilk sırada ve varsayılan olarak açık listelenir).
- **Barım Tat Profili Denetimi (+47 marka/çeşit):** `resolveTastingProfile` alt-metin eşleştirmesi alkolsüz, aromalı ve şarap/köpüklü ürünler için korumalı hâle getirildi (`Tanqueray 0.0 / Seedlip`, `Kalecik Karası Roze`, `Beefeater Pink`, `Yerli Köpüklü`, `Hendrick's` serileri, `Grey Goose` ve `Cîroc` aromalıları gibi 11 çapraz eşleşme düzeltildi). 12 şarap/köpüklü, 6 tekila (Blanco/Reposado/Añejo), 18 içki/rakı/tonik/1:2 şurup için özel tadım kartları eklendi. Tüm alkolsüz/mikser çubuk etiketleri tek tip şemaya (`Tatlılık`, `Ekşilik`, `Ferahlık`, `Aromatiklik`) indirgendi ve `by_key["tekila"]` açıklaması güncellendi.
- **Kokteyl Tat Profili & Etiket Denetimi (24 tarif):** 112 tarifin 5 eksenli tat skorları, etiketleri ve tahmini ABV değerleri denetlendi; `Bloody Mary`, `Adana Mary`, `Dry Vodka Martini`, `Gin Martini`, `50:50 Martini`, `Gibson Martini`, `Artillery`, `Rakıpresso`, `Türk Kahveli & Kakuleli Martini`, `Blue Lake`, `Tangerine`, `Pink Suzy`, `Pine Colada`, `Irish Whiskey Sour`, `Whiskey Ginger`, `Limonlu Radler`, `Limoncello Spritz`, `Coastal Highball`, `Limoncello Basil Smash`, `The 212`, `Jäger Bomb`, `Irish Car Bomb`, `Sumaklı Greyfurt Paloma` ve `İsli Mezkal Paloma` uyumsuzlukları giderildi.
- **Seed Senkronizasyonu:** `_sync_seed_recipes()` artık düzenlenmemiş (`source == "seed"`) tariflerin güncellenmiş `taste` ve `tags` alanlarını mevcut kurulumlara otomatik aktarır (`edited` tariflere ve kişisel notlara dokunmaz).

## [1.8.0] - 2026-12-28

### Eklenenler
- **Gemini Vision (Fotoğraftan Tarif & Menü Tarama):** AI Barmen çekmecesine fotoğraf ekleme, istemci/sunucu sıkıştırma ve `Defterden Tarif Çıkar` / `Bar Menüsü Analiz Et` hızlı aksiyonları eklendi. Birden fazla tarifi tek seferde `recipes` dizisi olarak çıkarıp ayrı ayrı kaydetmeyi destekler.
- **Oran (`br`) & Ev Ölçüleri:** Ölçü seçiciye `ml | cl | Oran` geçişi ve pratik ev ölçüsü ipuçları (`≈ 1 tatlı kaşığı`, `≈ 1 yemek kaşığı`, `≈ 1 limon`, `≈ 2 dash`) eklendi.
- **Aromalı İçki Ayrımı & Yeni Katalog (246 ürün / 112 tarif):** Pembe/narenciye cin ve aromalı votkalar ayrı anahtarlara ayrıldı (`pembe_cin`, `narenciye_cin`, `armutlu_votka` vb.). 13 yeni ürün (`Gordon's Premium Pink`, `Safari`, `Pembe Tonik`, `Çilekli Soda`, `Limonata`, `Sweet & Sour Mix`, `Mavi Kelebek Çayı`, `Taze Çilek`, `Kırmızı Meyveler`, `Yeşil Zeytin`, `Arpacık Soğan Turşusu`, `Pudra Şekeri`, `Esmer Şeker`) ve 10 yeni tarif (`Abbey`, `Gin Martini`, `50:50 Martini`, `Gibson Martini`, `Artillery`, `Pink Daiquiri`, `Gin Pink`, `Ege Pembe (Mastika & Vişne)`, `Böğürtlen & Ananas Rom`, `Tarçınlı Safari Sour`) eklendi.
- **Buz & Teknik Etiketleri, Kardeş Tarifler & Kompakt Liste:** Tarif kartlarında buz/rim/mikro-teknik etiketleri, tarif detayında **Varyasyon Oluştur**, **AI ile Uyarla**, **Orijinale Dön** (`POST /api/recipes/{id}/reset`), tıklanabilir **Kardeş & Benzer Tarifler** ve üst barda **Kart / Liste** görünüm anahtarı eklendi.
- **Şişe Notları & Profil İyileştirmeleri:** Her şişeye kişisel tadım notu ve **Tekrar Al / Tekrar Alma** etiketi eklendi (AI Barmen bağlamına dahildir). `Profil → Veri Aktarımı` JSON yedeğine düzenlenmiş temel tarifler (`recipe_overrides`) eklendi. Filtrelere **Kaçınılanları Gizle** anahtarı eklendi.
- **Misafir Menüsü Çoklu Dil (TR / EN):** `/menu` üst barına anlık `TR / EN` dil geçişi eklendi.
- **Rehber Genişletmesi:** Düşük şekerli *Sweet & Sour Mix*, *Agave Şurubu*, *Mavi Kelebek Çayı İnfüzyonu*, *Buz Tipleri Rehberi*, *Kadeh Kenarı (Rim) & Garnitür Rehberi*, *Nane Patlatma (Slap)* ve *Kabuk Yağı Sıkma (Express)* kartları eklendi.
- **Açık Kaynak & GitHub:** `.github/dependabot.yml`, `.github/release.yml`, `CONTRIBUTING.md` ve `SECURITY.md` eklendi.

## [1.7.0] - 2026-12-28

### Eklenenler
- **Dipte ürünleri tek tıkla alışverişe aktarma:** `Barım` araç çubuğunda ve `Alışveriş` sayfasında `Dipte` / azalan stok eşiğini görmüş ürünleri tek tıkla alışveriş listesine ekleyen `POST /api/shopping/add-low-stock` ucu ve **Diptekileri Ekle** butonları eklendi (tekrarda mükerrer kayıt oluşturmaz).
- **Zenginleştirilmiş Profil İstatistikleri:** **Ev Barı Özeti** artık tıklanabilir **En Çok Hazırlananlar (Top 5)** çubuk grafiği, **En Çok Kullanılan Baz İçkiler** (veya stoktaki içki dağılımı) ve tıklanabilir **Favori Tarifler (4–5 ★)** şeridini gösteriyor.
- **GitHub & Dağıtım Altyapısı:** GitHub Actions CI (`ci.yml`), çoklu mimari GHCR derleme/yayınlama iş akışı (`build.yml`), `baros/config.yaml` içinde hızlı kurulum/güncelleme için aktif edilmiş hazır GHCR imajları (`ghcr.io/natcho35/baros-{arch}`), yapılandırılmış Issue şablonları, Dockerfile OCI etiketleri ve İngilizce dokümantasyon (`README.en.md`) eklendi.

## [1.6.0] - 2026-12-27

### Eklenenler
- **MIT Lisansı:** Proje köküne `LICENSE` (`Copyright (c) 2026 Natcho35`) eklendi.
- **Kaydedilebilir Misafir Menü Şablonları:** 5 hazır şablon (*Yaz Balkonu*, *Rakı & Anadolu Sofrası*, *Speakeasy Klasikleri*, *Kış & Şömine*, *Alkolsüz Seçki*) ve özel şablon kaydetme, tek tıkla uygulama, silme (`GET/POST /api/menu/presets`, `POST .../apply`, `DELETE .../{id}`). Özel şablonlar `Profil → Veri Aktarımı` JSON yedeğine dahildir.

### İyileştirmeler
- **Modüler Frontend Mimarisi:** `app.js` derleme aracı gerektirmeyen `window.BarOS` isim alanı altında 8 odaklı modüle ayrıldı (`js/core.js`, `js/recipes.js`, `js/bar.js`, `js/recipe-modal.js`, `js/guide.js`, `js/profile-shopping.js`, `js/menu-orders-ai.js` ve ince orkestratör `app.js`).

## [1.5.2] - 2026-12-27

### Eklenenler
- **BarOS marka görselleri:** Home Assistant eklenti mağazası için şeffaf köşeli `baros/icon.png` (`256×256`) ve `baros/logo.png` (`500×200`) eklendi.
- **Uygulama içi marka simgesi & favicon:** `index.html` ve `menu.html` üst bar simgeleri, tarayıcı `favicon` ve `apple-touch-icon` bağlantıları `./static/icon.png` (`192×192`) olarak güncellendi.
- **GitHub kapak görseli:** Türkçe alt başlıklı `docs/banner.png` (`1280×640`) README üst kapağına eklendi.

## [1.5.1] - 2026-12-27

### Düzeltmeler
- **Marka bazlı alışveriş stoğa ekleme:** `POST /api/shopping/{id}/restock` artık aynı türdeki ilk şişe yerine önce doğrudan eşleşen markayı (`Absolut Elyx` vb.) güncelliyor; yoksa tükenmiş ilk ürünü seçiyor.
- **Arama kutusu odak/klavye kaybı:** `Barım` (`#barSearchInput`) ve `Rehber → Cin & Tonik` (`#guideGtSearch`) aramalarında yalnızca sonuç listesi yenileniyor; mobilde klavye kapanmıyor ve imleç korunuyor.
- **AI Barmen prompt uyumu:** `visual.glass` yönergesine eksik 5 bardak tipi (`raki`, `beer`, `mug`, `shot`, `tiki`) eklendi; metin yanıtlarında varsayılan `ml` (veya `cl`) ölçüsüyle uyum sağlandı.
- **Profil içe aktarma güvenliği:** `POST /api/profile/import` içinde özel tarif `image_url` alanları yalnızca güvenli `./api/uploads/*.webp` biçiminde kabul ediliyor.
- **Eksik tadım kartları tamamlandı:** `knowledge.json` içindeki `tasting_profiles` 233/233 envanter öğesini kapsayacak şekilde genişletildi (`_default` geri düşüşü sıfırlandı).

### Performans & İyileştirmeler
- `evaluate_all_recipes()` içinde envanter/ikame/kaçınma indeksleri tarif başına değil istek başına tek kez kuruluyor.
- `GET /api/menu` yalnızca menüdeki tarifleri değerlendiriyor.
- `DataStore.get_knowledge()` `st_mtime_ns` anahtarlı bellek içi önbellek kullanıyor.
- `GET /api/bootstrap?include_knowledge=false` desteği ve frontend `knowledgeCache` ile yenilemelerde 128 KB statik veri tekrar indirilmiyor.
- `GZipMiddleware` (1 KB+) ve `/static/` (1 gün) + `/api/uploads/` (1 yıl immutable) `Cache-Control` başlıkları eklendi.
- Görsel WebP dönüştürme işlemi `asyncio.to_thread` ile iş parçacığına taşındı.
- `SlidingWindowRateLimiter` 256+ IP kaydında süresi dolmuş kovaları temizliyor.
- Frontend'de `dirty` bayraklı tembel görünüm çizimi, `#searchInput` için 120 ms debounce, çift render temizliği ve uyarlanabilir sipariş sorgulama eklendi.
- Home Assistant mağazası için `baros/README.md`, `baros/CHANGELOG.md`, güncellenmiş `DOCS.md` ve `translations/tr.yaml` + `translations/en.yaml` eklendi.

## [1.5.0] - 2026-12-27

### Eklenenler
- **5 tam sayfa görünüm:** *Kokteyller · Barım · Rehber · Alışveriş · Siparişler* masaüstü `#primaryNav` ve mobil alt gezinme ile tam sayfa açılıyor (`AI Barmen` sağ çekmece olarak kaldı).
- **233 ürünlük katalog:** Şaraplar `Şarap (Kırmızı)`, `Şarap (Beyaz)`, `Şarap (Pembe / Roze)` ve `Köpüklü & Vermut` olarak ayrıldı; `Votka` (24), `Cin` (23), `Rakı` (24) genişletildi.
- **Tıklanabilir içki tadım kartları (`#drinkDetailOverlay`):** *"Tadı Neye Benzer?"*, aroma etiketleri, 4 eksenli karakter çubukları, servis ipucu ve ilişkili kokteyller.
- **8 sekmeli Rehber — yeni `Şaraplar` sekmesi:** *1. Kırmızı → 2. Beyaz → 3. Pembe → 4. Köpüklü* sırası, önce **Türkiye** bölgeleri & üzümleri, ardından dünya bölgeleri, Türk mutfağı eşleşmeleri ve şarap sözlüğü.
- **6 misafir menüsü teması:** `Speakeasy`, dokulu `Kağıt / Vintage`, `Ege / Deniz`, `Yaz / Narenciye`, `Kış / Şömine`, `Minimal` (eski `mediterranean` değeri `coastal` ile uyumlu).
- Tüm listelerde varsayılan Türkçe alfabetik (`A → Z`) sıralama ve `Barım`'da **`Stoktakiler Üstte`** filtresi.
- `Siparişler` sayfasında **`Hazırlanıyor`** durum butonu.

### Düzeltmeler
- `Alışveriş → BarOS Önerileri` akordeonunda kaydırma kesilmesi giderildi.
- `Parti Hesaplayıcı` içinde **`Menüdeki Tarifleri Yükle`** ve **`Seçilenleri Misafir Menüsü Yap →`** butonları ayrıldı ve arama kutusu eklendi.
- `/menu` üzerindeki gereksiz salt-okunur uyarı yazısı kaldırıldı.

## [1.4.0] - 2026-12-27

### Eklenenler
- Mobil alt gezinme çubuğu (`#mobileBottomNav`) ve mobil kart görünümlü Rehber tabloları.
- 5 yeni inline SVG bardak illüstrasyonu (`raki`, `beer`, `mug`, `shot`, `tiki`).
- İlk açılışta **Barını 1 Dakikada Kur** hızlı stok seçicisi (`POST ./api/inventory/quick-stock`) ve `Profil` içinde Ev Barı Özeti KPI'ları.
- Büyük puntolu **Barmen Modu**, ekranı açık tutma (`Wake Lock`) ve **`Hazırladım (+1)`** sayacı (`POST ./api/recipes/{id}/made`).
- **Parti Hesaplayıcı** (misafir sayısı ve süreye göre şişe/limon/buz hesabı).
- Restoran tarzı bölümlü `/menu`, hızlı filtreler, `Yazdır / PDF` çıktısı, menü temaları ve canlı `Siparişlerim` takibi (`GET ./api/orders/status`).

## [1.3.0] - 2026-12-27

### Eklenenler
- 102 kokteyl ve mocktail tarifi (14 Türk & Anadolu imza + 12 alkolsüz mocktail + 8 bira & dünya klasiği).
- Tariflerde `ice_note`, `garnish`, `story`, `pairing` alanları.
- Canlı ABV önizlemeli **`+ Yeni Tarif` / `Düzenle`** manuel tarif editörü.
- Boş (`0` / `Bitti`) başlayan public başlangıç kataloğu ve `Anadolu & Türk` Rehber sekmesi.

## [1.2.0] - 2026-12-27

### Eklenenler
- `Rakı`, `Bira`, `Diğer` içki kategorileri ve genişletilmiş marka kataloğu.
- 5 sekmeli İçki Kütüphanesi & Rehber (*Cin & Tonik*, *İçki Kütüphanesi*, *Tat & Oranlar*, *Ev Yapımı DIY*, *Alışveriş Önerileri*).

## [1.1.0] - 2026-12-27

### Eklenenler
- Tek **`Filtreler`** penceresinde çoklu Tat (`Tropikal` dâhil), Alkol Düzeyi, Tür (`Klasik / İmza / Deneysel`) ve Baz Alkol seçimi.
- Varsayılan `ml` ölçü birimi, kategorize `Barım` akordeonları ve tam donanımlı Alışveriş Listesi (*Alındı → Barıma Ekle*).
- `Otomatik`, `Koyu` ve `Açık` tema desteği.

## [1.0.0] - 2026-12-27

### Eklenenler
- İlk Home Assistant Local Add-on sürümü: çift modlu çalışma (`HA /data` ve lokal `./data`), tam Ingress göreli yol uyumu, 3 aşamalı stok + ikame/kaçınma kuralları, 5 eksenli SVG tat radarı, dinamik Gemini AI Barmen ve QR kodlu `/menu`.
