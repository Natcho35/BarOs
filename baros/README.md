# BarOS

Home Assistant için **kişisel ev barı envanteri, 5 eksenli tat radarı, içki tadım kartları, dinamik Gemini AI Barmen ve misafir akşam menüsü** eklentisi.

## Öne Çıkan Özellikler

- **5 Tam Sayfa Görünüm:** Kokteyller, Barım, Rehber, Alışveriş ve Siparişler (masaüstü ve 390px mobil HA Companion App uyumlu).
- **Tam TR / EN Çoklu Dil Desteği:** Üst bar veya Profil'den anlık dil geçişi (`?lang=en|tr`, `/menu` ile senkron) — tüm yönetim arayüzü, 115 tarif, 296 ürünlük katalog, 8 sekmeli rehber, 81 il Türkiye şarap haritası, 323 tadım profili ve AI Barmen İngilizce olarak da kullanılabilir.
- **296 Ürünlük Katalog:** Votka, Cin, Tekila, Rom, Viski, Likör & Aperatif, Kırmızı (Papazkarası, Urla Karası, Acıkara dahil) / Beyaz (Bornova Misketi, Vasilaki dahil) / Pembe Şarap, Köpüklü & Vermut, Bitterler, Rakı, genişletilmiş Bira (Tuborg, Efes, İsveç & `%0.0` alkolsüz), İçecekler ve Diğer Malzemeler (0 / Bitti başlangıç, dilediğinizi ekleyin).
- **115 Kokteyl & Mocktail Tarifi:** Türk & Anadolu imza tarifleri, alkolsüz mocktailler, Sangria çeşitleri, otomatik seyreltme duyarlı ABV hesabı, 1x–6x porsiyon çarpanı, Barmen Modu ve canlı ABV önizlemeli özel tarif editörü.
- **Tıklanabilir Tadım Kartları:** Her içki ve malzeme için *"Tadı Neye Benzer?"*, aroma etiketleri, 4 eksenli karakter çubukları, kişisel şişe notları, *Tekrar Al / Alma* etiketi ve o içkiyle yapılan kokteyller.
- **8 Sekmeli Rehber:** Cin & Tonik, Şaraplar (*"Anadolu'dan Kadehe"*: **81 il sınırlı, 5 bölgeli gerçek coğrafi Natural Earth SVG Türkiye haritası**, Türk mutfağı eşleştirmeleri, servis sıcaklığı kılavuzu ve Sangria rehberi), Anadolu & Türk Miksolojisi, İçki Kütüphanesi, Tat & Oranlar, Ev Yapımı (DIY), Alışveriş Önerileri ve Parti Hesaplayıcı.
- **Misafir Menüsü (`/menu`) & Canlı Siparişler:** 6 tema, 5 hazır + özel kaydedilebilir menü şablonu, TR/EN dil geçişi, harici API'siz SVG QR kod, en fazla 20 aktif siparişlik kuyruk, canlı Siparişlerim takibi, opsiyonel **HA Notify / Webhook** sipariş bildirimleri, varsayılan kapalı `8080/tcp` ağı ve varsayılan **24 saatlik** otomatik sipariş temizliği (`0/1/7/14/30` gün).
- **Dinamik Gemini AI Barmen & Vision:** Sağ çekmecede canlı model seçici, **TR / EN yanıt desteği**, envanter / azalan (*Dipte*) şişe farkındalığı, **Yiyecekle ▾ / Yemeğe uygun şarap ▾** hızlı eşleştirme çipleri, **Gemini Vision** (*Defterden Tarif Çıkar*, *Bar Menüsü Analiz Et*, *Raftan Stok Tara*) ve tek tıkla tarif kaydetme.
- **Yedekleme & Veri Dayanıklılığı:** Fotoğraflı **`.zip` Tam Yedek** (ve eski `v1.9.x` `.json` uyumu), **Birleştir (`merge`) / Tam Geri Yükle (`replace`)** kipleri, `backups/` güvenlik yedeklerini Profil'den listeleme / indirme / tek tıkla geri yükleme / silme (son 10 kopya), `quarantine/` uyarı & temizleme akışı ve atomik `.bak` kurtarması.

## Hızlı Başlangıç

1. **Ayarlar → Uygulamalar (Apps) → Uygulama Yükle → `⋮` → Depolar** üzerinden `https://github.com/Natcho35/BarOs` adresini ekleyin (*Ayarlar → Marketplace / eski HACS eklenti/App listelemez*). BarOS'u kurup başlatın ve **Yan menüde göster** seçeneğini açın.
2. Misafirlerin yerel Wi-Fi'dan `/menu` açması için isteğe bağlı olarak **Ağ** sekmesinden `8080/tcp` portunu etkinleştirin; büyük `.zip` yüklemeleri için `ingress_stream: true` etkindir.
3. İsteğe bağlı olarak **Yapılandırma** sekmesinden `gemini_api_key`, `gemini_model`, `guest_menu_base_url`, `order_notify_service` ve `order_webhook_url` değerlerini girin.
4. İlk açılışta **1 Dakikada Bar Kur** veya üst bardaki **Profil → Veri Aktarımı** üzerinden `.zip` / `.json` yedeğinizi içe aktararak kendi şişelerinizi ekleyin.

Detaylı ayarlar, yedekleme ve güvenlik notları için **Dokümantasyon** (`DOCS.md`) sekmesine göz atın.

> *Bu eklenti, yapay zeka destekli kodlama asistanı **Antigravity (Google DeepMind / Gemini)** yardımıyla hazırlanmıştır.*
