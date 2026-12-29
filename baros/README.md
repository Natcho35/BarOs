# BarOS

Home Assistant için **kişisel ev barı envanteri, 5 eksenli tat radarı, içki tadım kartları, dinamik Gemini AI Barmen ve misafir akşam menüsü** eklentisi.

## Öne Çıkan Özellikler

- **5 Tam Sayfa Görünüm:** Kokteyller, Barım, Rehber, Alışveriş ve Siparişler (masaüstü ve 390px mobil HA Companion App uyumlu).
- **292 Ürünlük Katalog:** Votka, Cin, Tekila, Rom, Viski, Likör & Aperatif, Kırmızı / Beyaz (Bornova Misketi dahil) / Pembe Şarap, Köpüklü & Vermut, Bitterler, Rakı, genişletilmiş Bira (Tuborg, Efes, İsveç & `%0.0` alkolsüz), İçecekler ve Diğer Malzemeler (0 / Bitti başlangıç, dilediğinizi ekleyin).
- **115 Kokteyl & Mocktail Tarifi:** Türk & Anadolu imza tarifleri, alkolsüz mocktailler, Sangria çeşitleri, otomatik seyreltme duyarlı ABV hesabı, 1x–6x porsiyon çarpanı, Barmen Modu ve canlı ABV önizlemeli özel tarif editörü.
- **Tıklanabilir Tadım Kartları:** Her içki ve malzeme için *"Tadı Neye Benzer?"*, aroma etiketleri, 4 eksenli karakter çubukları, servis ipucu ve o içkiyle yapılan kokteyller.
- **8 Sekmeli Rehber:** Cin & Tonik, Şaraplar (Kırmızı → Beyaz → Pembe → Köpüklü, Sangria rehberi, Türkiye ilk sırada), Anadolu & Türk Miksolojisi, İçki Kütüphanesi, Tat & Oranlar, Ev Yapımı (DIY), Alışveriş Önerileri ve Parti Hesaplayıcı.
- **Misafir Menüsü (`/menu`):** 6 tema (Klasik, dokulu Kağıt / Vintage, Ege / Deniz, Yaz / Narenciye, Kış / Şömine, Minimal), 5 hazır + özel kaydedilebilir menü şablonu, **Şablonu Temizle**, TR/EN dil geçişi, harici API'siz SVG QR kod, en fazla 20 aktif siparişlik kuyruk ve canlı Siparişlerim takibi.
- **Dinamik Gemini AI Barmen:** Sağ çekmecede canlı model seçici, envanter / azalan (Dipte) şişe farkındalığı, tadım notu bağlamı ve tek tıkla tarif kaydetme.

## Hızlı Başlangıç

1. Eklentiyi başlatın ve **Yan menüde göster** seçeneğini açın.
2. İsteğe bağlı olarak **Yapılandırma** sekmesinden `gemini_api_key`, `gemini_model` ve `guest_menu_base_url` değerlerini girin.
3. İlk açılışta **1 Dakikada Bar Kur** veya üst bardaki **Profil → Veri Aktarımı** ile kendi şişelerinizi ekleyin.

Detaylı ayarlar ve güvenlik notları için **Dokümantasyon** (`DOCS.md`) sekmesine göz atın.

> *Bu eklenti, yapay zeka destekli kodlama asistanı **Antigravity (Google DeepMind / Gemini)** yardımıyla hazırlanmıştır.*
