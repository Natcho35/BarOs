# BarOS — Home Assistant Eklenti Dokümantasyonu

## Kurulum ve İlk Açılış

1. Home Assistant **2026.11+** sürümlerinde **Ayarlar → Marketplace** (eski HACS) yalnızca entegrasyon, kart, tema ve şablonları listeler; **Apps (Eklentiler)** orada görünmez. BarOS'u **Ayarlar → Uygulamalar (Apps) → Uygulama Yükle (App Store) → Sağ üst `⋮` → Depolar** menüsünden `https://github.com/Natcho35/BarOs` adresini ekleyerek kurup başlatın.
2. **Yan menüde göster** anahtarını açarak BarOS yönetim arayüzüne Home Assistant **Ingress** üzerinden güvenli biçimde erişin (`ingress_stream: true` ile büyük `.zip` yedek yüklemeleri akış olarak iletilir).
3. İlk açılışta katalog genel olarak **boş (`0` / `Bitti`)** gelir. **1 Dakikada Bar Kur** sihirbazından elinizdeki temel şişe/mikserleri seçebilir ya da üst bardaki **Profil → Veri Aktarımı** bölümünden kendi `.zip` veya `.json` yedeğinizi içe aktarabilirsiniz.

## Home Assistant Ayarları (`Yapılandırma` Sekmesi)

| Ayar | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `gemini_api_key` | *(boş)* | Google AI Studio'dan alınan Gemini API anahtarı. Boş bırakılırsa AI Barmen güvenli modda kurulum bilgisi gösterir; uygulama çökmez. |
| `gemini_model` | `gemini-3.5-flash-lite` | Varsayılan Gemini modeli. AI Barmen çekmecesindeki model seçici ile yeniden derleme gerekmeden anlık değiştirilebilir. |
| `guest_menu_base_url` | *(boş)* | QR kodda kullanılacak yerel ağ veya dış erişim adresi (ör. `http://192.168.1.50:8080/menu`). Boş bırakılırsa `http://homeassistant.local:8080/menu` kullanılır. |
| `order_notify_service` | *(boş)* | Yeni misafir siparişinde bildirilecek Home Assistant servisi (ör. `mobile_app_iphone` veya `persistent_notification`). `homeassistant_api: true` yetkisi yalnızca bu yerel bildirim çağrısı için kullanılır; **Profil** ekranından test edilebilir. |
| `order_webhook_url` | *(boş)* | Yeni misafir siparişinde JSON POST gönderilecek isteğe bağlı webhook adresi (`http://` veya `https://`). Misafir adı ve sipariş notu bu adrese iletilir; yönlendirmeler (`3xx`) izlenmez. |

> **Ağ Portu (`8080/tcp`):** Varsayılan olarak **kapalıdır** (`null`). Ev Wi-Fi'sine bağlı misafirlerin HA girişi olmadan `http://<HA_IP>:8080/menu` adresinden akşam menüsüne ulaşması için eklentinin **Ağ** sekmesinde `8080` portunu etkinleştirin. **Bu portu asla internete yönlendirmeyin (port-forward etmeyin).**

## Güvenlik ve Erişim İzolasyonu

- Ana yönetim arayüzü (`/`), envanter/tarif düzenleme, profil aktarımı ve Gemini AI uçları Home Assistant modunda **yalnızca güvenilir Ingress proxy'sinden gelen `X-Ingress-Path` isteklerine** açıktır.
- `8080/tcp` portu etkinleştirildiğinde doğrudan yapılan yönetim istekleri `403 Forbidden` ile reddedilir; yalnızca `/menu`, `/static/*`, `/api/uploads/*`, `/api/health`, `/api/menu`, `POST /api/orders` ve hız sınırlamalı `GET /api/orders/status` erişilebilir.
- Aktif misafir siparişi kuyruğu **20** siparişle sınırlıdır ve `POST /api/orders` IP başına dakikalık hız sınırına tabidir. Süresi dolan tüm siparişler (tüm durumlar) varsayılan olarak **24 saat** sonra otomatik temizlenir (`Profil` ayarlarından `0/1/7/14/30` gün olarak değiştirilebilir).
- **`.zip` Arşiv Doğrulaması:** İçe aktarılan yedekler diske yazılmadan önce zip-slip, sembolik bağ, şifreleme, dosya sayısı (`≤ 250`), boyut (`profile.json ≤ 5 MB`, görsel `≤ 8 MB` / `25 MP`, açılmış toplam `≤ 64 MB`) ve WebP kontrollerinden geçirilir.
- **Lokal / Docker Modu:** `ALLOW_DIRECT_ADMIN` varsayılan olarak `false`'tur. Yerel geliştirme için `--host 127.0.0.1` kullanın; güvenilmeyen ağlarda `0.0.0.0` ile yönetim erişimini açmayın.
- **AI Gizlilik Notu:** `gemini_api_key` tanımlandığında AI Barmen istekleriyle birlikte mevcut envanteriniz, kişisel şişe notlarınız, favori tarifleriniz ve yüklediğiniz fotoğraflar yanıt üretimi için Google Gemini API'ye gönderilir (`store: false`).

## Yedekleme, Geri Yükleme & Veri Dayanıklılığı

Üst bardaki **Profil** penceresi altındaki **Veri Aktarımı** bölümünden:

- Tüm envanter durumlarınızı, markalarınızı, kişisel şişe notlarınızı ve *Tekrar Al* etiketlerinizi, ikame/kaçınma kurallarınızı, gizlenen kokteyl/bar/öneri ve silinen temel kayıt listelerinizi (`deleted_seed_*`), özel alışveriş önerilerinizi, özel veya düzenlenmiş temel tariflerinizi (`recipe_overrides`), puanlarınızı, tadım notlarınızı, hazırlama sayaçlarınızı, alışveriş listenizi, misafir menü ayarlarınızı/şablonlarınızı ve yüklü tarif fotoğraflarınızı (**`.zip` Tam Yedek**) tek paket hâlinde dışa aktarabilirsiniz (`JSON İndir` seçeneğiyle yalnızca veri paketi de alınabilir).
- İçe aktarmada hem yeni **`.zip`** hem eski **`v1.9.x` `.json`** yedekleri desteklenir. **Birleştir (`merge`)** kipi mevcut özel kayıtları korurken, **Tam Geri Yükle (`replace`)** kipi tüm listeleri, tarifleri ve fotoğrafları yedekteki hâline bire bir döndürür; `replace` öncesinde mevcut verinin zaman damgalı güvenlik yedeği `backups/` klasörüne otomatik olarak alınır (son 10 kopya saklanır).
- **Sunucu Güvenlik Yedekleri (`backups/`):** `Profil → Veri Aktarımı` altından mevcut `pre-restore-*.zip` güvenlik yedeklerini listeleyebilir, indirebilir, satır içi onayla tek tıkla geri yükleyebilir (önce mevcut verinin yeni güvenlik yedeği alınır) veya silebilirsiniz.
- **Veri Bozulmasına Karşı Koruma:** Her atomik yazmadan önce sağlam `.bak` kopyası tutulur. Bozuk JSON veya şema hatası algılanırsa dosya `quarantine/` klasörüne taşınır, mümkünse `.bak` kopyasından otomatik kurtarılır ve **Profil** düğmesi ile penceresinde temizleme seçenekli uyarı bandı gösterilir.
- **Sipariş Geçmişi Saklama Süresi:** Misafir siparişlerinin tümü varsayılan olarak **24 saat** sonra otomatik temizlenir (`Profil` ayarlarından `24 saat / 7 / 14 / 30 gün / Sınırsız` olarak değiştirilebilir).
- **Tam TR / EN Çoklu Dil Desteği:** Üst bardaki `TR | EN` düğmesi veya **Profil → Görünüm & Dil** seçicisi üzerinden yönetim arayüzü, 115 tarif, 296 ürünlük katalog, 8 sekmeli rehber (81 il Türkiye şarap haritası dahil), 323 tadım profili ve AI Barmen anlık olarak İngilizceye geçer (`baros_lang` + `baros_menu_lang` senkronizasyonu; `?lang=en|tr` ile doğrudan dil seçimi ve `/menu?lang=en` paylaşımı).
- **Gemini Vision (Defter, Menü & Raf Taraması):** AI Barmen çekmecesindeki kamera ikonuyla el yazısı defter sayfalarından tarif çıkarabilir, bar menüsü fotoğrafı analiz ettirebilir veya `Raftan Stok Tara` ile görünen şişelerin stok seviyelerini tek tıkla güncelleyebilirsiniz.

## Sorun Giderme

- **AI Barmen yanıt vermiyor veya yavaş:** Çekmecenin üst kısmından `Gemini 3.5 Flash-Lite` modelini seçin ve API anahtarınızın geçerli olduğundan emin olun.
- **Misafirler QR kodu açamıyor (`8080/tcp`):** `8080/tcp` portu varsayılan olarak kapalıdır (`null`). Eklentinin **Ağ** sekmesinde `8080` portunu etkinleştirdiğinizden, telefonun aynı yerel ağda (Wi-Fi) olduğundan ve `guest_menu_base_url` alanında `http://<HA_IP>:8080/menu` yazdığından emin olun.
- **Yönetim paneli `403` veriyor:** Eklentiyi doğrudan `:8080` portundan değil, Home Assistant yan menüsündeki **BarOS** (Ingress) bağlantısından açın.
- **`Tam Geri Yükle (replace)` sonrası eski veriye dönmek istiyorum:** **Profil → Veri Aktarımı → Sunucu Güvenlik Yedekleri (`backups/`)** listesinden istediğiniz `pre-restore-*.zip` dosyasını indirebilir veya **Geri Yükle** ile tek tıkla dönebilirsiniz (işlem öncesi güncel hâliniz de yeni bir güvenlik yedeği olarak saklanır).
- **Bozuk JSON veya kurtarma uyarısı görüyorum:** Profil düğmesindeki kırmızı nokta veya `Quarantined` / `Recovered` günlükleri, bozuk dosyanın `quarantine/` klasörüne taşındığını ve mümkünse `.bak` kopyasından kurtarıldığını gösterir; güncel bir `.zip` yedeği aldıktan sonra **Profil → Karantina Kayıtlarını Temizle** ile uyarıyı kapatabilirsiniz.

## Destek ve Hata Bildirimi

Hata bildirimi ve özellik önerileri için GitHub Issues sayfasını kullanabilirsiniz:  
https://github.com/Natcho35/BarOs/issues
