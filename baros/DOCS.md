# BarOS — Home Assistant Eklenti Dokümantasyonu

## Kurulum ve İlk Açılış

1. Eklentiyi **Ayarlar → Uygulamalar (Eklentiler)** altından kurup başlatın.
2. **Yan menüde göster** anahtarını açarak BarOS yönetim arayüzüne Home Assistant **Ingress** üzerinden güvenli biçimde erişin.
3. İlk açılışta katalog genel olarak **boş (`0` / `Bitti`)** gelir. **1 Dakikada Bar Kur** sihirbazından elinizdeki temel şişe/mikserleri seçebilir ya da üst bardaki **Profil → Veri Aktarımı** bölümünden kendi JSON yedeğinizi içe aktarabilirsiniz.

## Home Assistant Ayarları (`Yapılandırma` Sekmesi)

| Ayar | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `gemini_api_key` | *(boş)* | Google AI Studio'dan alınan Gemini API anahtarı. Boş bırakılırsa AI Barmen güvenli modda kurulum bilgisi gösterir; uygulama çökmez. |
| `gemini_model` | `gemini-3.5-flash-lite` | Varsayılan Gemini modeli. AI Barmen çekmecesindeki model seçici ile yeniden derleme gerekmeden anlık değiştirilebilir. |
| `guest_menu_base_url` | *(boş)* | QR kodda kullanılacak yerel ağ veya dış erişim adresi (ör. `http://192.168.1.50:8080/menu`). Boş bırakılırsa `http://homeassistant.local:8080/menu` kullanılır. |
| `order_notify_service` | *(boş)* | Yeni misafir siparişinde bildirilecek Home Assistant servisi (ör. `mobile_app_iphone` veya `persistent_notification`). `homeassistant_api` üzerinden yerel çalışır; **Profil** ekranından test edilebilir. |
| `order_webhook_url` | *(boş)* | Yeni misafir siparişinde JSON POST gönderilecek isteğe bağlı webhook adresi (`http://` veya `https://`). |

> **Ağ Portu:** `8080/tcp` portu isteğe bağlıdır. Ev Wi-Fi'sine bağlı misafirlerin HA girişi olmadan `http://<HA_IP>:8080/menu` adresinden akşam menüsüne ulaşması için kullanılır.

## Güvenlik ve Erişim İzolasyonu

- Ana yönetim arayüzü (`/`), envanter/tarif düzenleme, profil aktarımı ve Gemini AI uçları Home Assistant modunda **yalnızca güvenilir Ingress proxy'sinden gelen `X-Ingress-Path` isteklerine** açıktır.
- Doğrudan `8080` portundan yapılan yönetim istekleri `403 Forbidden` ile reddedilir; yalnızca `/menu`, `/static/*`, `/api/menu`, `POST /api/orders` ve gizlilik dostu `GET /api/orders/status` erişilebilir.
- Aktif misafir siparişi kuyruğu **20** siparişle sınırlıdır ve `POST /api/orders` IP başına dakikalık hız sınırına tabidir.

## Kişisel Bar Profili İçe / Dışa Aktarma

Üst bardaki **Profil** penceresi altındaki **Veri Aktarımı** bölümünden:

- Tüm envanter durumlarınızı, markalarınızı, kişisel şişe notlarınızı ve *Tekrar Al* etiketlerinizi, ikame/kaçınma kurallarınızı, gizlenen kokteyl/bar/öneri listelerinizi ve özel alışveriş önerilerinizi, özel veya düzenlenmiş temel tariflerinizi (`recipe_overrides`), puanlarınızı, tadım notlarınızı, hazırlama sayaçlarınızı, alışveriş listenizi ve misafir menü ayarlarınızı/şablonlarınızı tek bir JSON dosyası olarak dışa aktarabilirsiniz.
- Kişisel JSON dosyanızı tek tıkla içe aktararak yeni bir Home Assistant kurulumuna saniyeler içinde taşıyabilirsiniz.
- **Misafir Menüsü Çoklu Dil:** `/menu` ekranının üst barından anlık `TR / EN` dil geçişi yapılabilir (`?lang=en` ile doğrudan İngilizce bağlantı da paylaşılabilir).
- **Gemini Vision (Defter, Menü & Raf Taraması):** AI Barmen çekmecesindeki kamera ikonuyla el yazısı defter sayfalarından tarif çıkarabilir, bar menüsü fotoğrafı analiz ettirebilir veya `Raftan Stok Tara` ile görünen şişelerin stok seviyelerini tek tıkla güncelleyebilirsiniz.

## Sorun Giderme

- **AI Barmen yanıt vermiyor veya yavaş:** Çekmecenin üst kısmından `Gemini 3.5 Flash-Lite` modelini seçin ve API anahtarınızın geçerli olduğundan emin olun.
- **Misafirler QR kodu açamıyor:** Telefonun aynı yerel ağda (Wi-Fi) olduğunu ve `guest_menu_base_url` alanında `http://<HA_IP>:8080/menu` yazdığını doğrulayın.
- **Yönetim paneli `403` veriyor:** Eklentiyi doğrudan `:8080` portundan değil, Home Assistant yan menüsündeki **BarOS** (Ingress) bağlantısından açın.

## Destek ve Hata Bildirimi

Hata bildirimi ve özellik önerileri için GitHub Issues sayfasını kullanabilirsiniz:  
https://github.com/Natcho35/BarOs/issues
