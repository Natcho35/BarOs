# BarOS — Home Assistant Add-on Kullanım Kılavuzu

## Home Assistant Ayarları

| Ayar | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `gemini_api_key` | *(boş)* | Google AI Studio'dan alınan Gemini API anahtarı. Boş bırakılırsa AI Barmen güvenli modda kurulum bilgisi gösterir. |
| `gemini_model` | `gemini-3.5-flash-lite` | Varsayılan Gemini modeli. Paneldeki model seçici ile çalışma zamanında değiştirilebilir. |
| `guest_menu_base_url` | *(boş)* | QR kod için yerel ağ veya dış erişim adresi (ör. `http://192.168.1.50:8080/menu`). Boş bırakılırsa `http://homeassistant.local:8080/menu` kullanılır. |

## Güvenlik ve Misafir Menüsü (8080 Portu)

- Ana yönetim arayüzü Home Assistant **Ingress** üzerinden açılır ve HA kimlik doğrulamasıyla korunur.
- `8080/tcp` portu yalnızca misafirlerin yerel ağda `http://<HA_IP>:8080/menu` adresinden akşam menüsüne bakıp sipariş verebilmesi içindir.
- Home Assistant modunda envanter düzenleme, tarif ekleme/silme, profil aktarımı ve Gemini AI uçlarına yalnızca güvenilir HA Ingress proxy'sinden gelen istekler erişebilir. Doğrudan `8080` portundan yapılan yönetim istekleri `403` ile reddedilir.
- Aktif misafir siparişi sayısı **20** ile sınırlıdır ve `POST /api/orders` IP başına dakikalık hız sınırına tabidir.

## Kişisel Bar Profili İçe / Dışa Aktarma

BarOS genel bir başlangıç envanteriyle gelir. **Barım & İkameler** sekmesindeki **Profil & Veri Aktarımı** bölümünden:

- Mevcut barınızı, markalarınızı, ikame/kaçınma kurallarınızı, özel tariflerinizi ve tadım notlarınızı JSON olarak dışa aktarabilirsiniz.
- Kendi kişisel BarOS JSON dosyanızı tek tıkla içe aktararak tüm şişelerinizi ve tercihlerinizi geri yükleyebilirsiniz.
