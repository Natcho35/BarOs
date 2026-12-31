# Güvenlik Politikası / Security Policy

## Desteklenen Sürümler / Supported Versions

| Sürüm | Destek |
| --- | --- |
| `1.10.x` | Destekleniyor / Supported |
| `1.9.x` | Güvenlik güncellemeleri için `1.10.x` sürümüne geçin / Upgrade to `1.10.x` |
| `< 1.9.0` | En güncel sürüme güncelleyin / Please upgrade |

## Güvenlik Açığı Bildirimi / Reporting a Vulnerability

Lütfen güvenlik açıklarını herkese açık Issue olarak **açmayın**. Bunun yerine GitHub üzerindeki **Security → Report a vulnerability** (özel güvenlik bildirimi) akışını kullanın veya depo sahibiyle özel olarak iletişime geçin.

Do **not** open a public issue for security vulnerabilities. Please use GitHub's private **Security → Report a vulnerability** advisory flow.

## Güvenlik Mimarisi Özeti / Security Model

- **Home Assistant Ingress İzolasyonu:** `options.json` algılandığında yönetim, envanter düzenleme ve AI uçları `X-Ingress-Path` başlığı ve güvenilir Ingress IP'si olmadan `403` döner.
- **Misafir Menüsü Portu (`8080/tcp`):** Varsayılan olarak **kapalıdır** (`null`). Kullanıcı bilinçli olarak etkinleştirirse doğrudan yerel ağ erişiminde yalnızca `/menu`, `/static/*`, `/api/uploads/*`, `/api/health`, salt-okunur `/api/menu` ve hız sınırlamalı misafir sipariş uçları açıktır. **Bu portu asla internete yönlendirmeyin (port-forward etmeyin).**
- **Lokal / Docker Modu:** `ALLOW_DIRECT_ADMIN` varsayılan olarak `false`'tur. Geliştirme için `--host 127.0.0.1` ile kullanın; güvenilmeyen ağlarda `0.0.0.0` ile birlikte `ALLOW_DIRECT_ADMIN=true` açmayın.
- **`homeassistant_api` Yetkisi:** Yalnızca isteğe bağlı `order_notify_service` ile yeni misafir sipariş bildirimini yerel Supervisor API üzerinden göndermek için kullanılır.
- **API Anahtarları, AI Gizliliği & Webhook:** `gemini_api_key` yalnızca sunucu tarafında tutulur. `gemini_api_key` tanımlıysa AI Barmen isteklerinde envanter, kişisel şişe notları, favoriler ve yüklenen fotoğraflar Google Gemini API'ye gönderilir. `order_webhook_url` yalnızca `http://` / `https://` kabul eder, HTTP yönlendirmelerini (`3xx`) izlemez ve misafir adı/notunu yapılandırılan hedefe iletir.
- **Yedek İçe Aktarma & Sipariş Saklama:** `.zip` yedekleri disk yazımından önce zip-slip, sembolik bağ, şifreleme, dosya sayısı (`≤ 250`), boyut (`profile.json ≤ 5 MB`, görsel `≤ 8 MB` / `25 MP`, açılmış toplam `≤ 64 MB`) ve WebP doğrulamasından geçer; `mode=replace` öncesi otomatik yerel güvenlik yedeği (`backups/`) alınır. Bozuk veri dosyaları `quarantine/` altına taşınıp `.bak` kopyasından kurtarılır. Misafir siparişleri varsayılan olarak **24 saat** sonra (`Profil` üzerinden `0/1/7/14/30` gün) otomatik temizlenir.
