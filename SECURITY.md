# Güvenlik Politikası / Security Policy

## Desteklenen Sürümler / Supported Versions

| Sürüm | Destek |
| --- | --- |
| `1.9.x` | Destekleniyor / Supported |
| `< 1.9.0` | En güncel sürüme güncelleyin / Please upgrade |

## Güvenlik Açığı Bildirimi / Reporting a Vulnerability

Lütfen güvenlik açıklarını herkese açık Issue olarak **açmayın**. Bunun yerine GitHub üzerindeki **Security → Report a vulnerability** (özel güvenlik bildirimi) akışını kullanın veya depo sahibiyle özel olarak iletişime geçin.

Do **not** open a public issue for security vulnerabilities. Please use GitHub's private **Security → Report a vulnerability** advisory flow.

## Güvenlik Mimarisi Özeti / Security Model

- **Home Assistant Ingress İzolasyonu:** `options.json` algılandığında yönetim, envanter düzenleme ve AI uçları `X-Ingress-Path` başlığı ve güvenilir Ingress IP'si olmadan `403` döner.
- **Misafir Menüsü Portu (`8080/tcp`):** Varsayılan olarak **kapalıdır** (`null`). Kullanıcı bilinçli olarak etkinleştirirse doğrudan yerel ağ erişiminde yalnızca `/menu`, `/static/*`, `/api/uploads/*`, `/api/health`, salt-okunur `/api/menu` ve hız sınırlamalı misafir sipariş uçları açıktır. **Bu portu asla internete yönlendirmeyin (port-forward etmeyin).**
- **Lokal / Docker Modu:** `ALLOW_DIRECT_ADMIN` varsayılan olarak `false`'tur. Geliştirme için `--host 127.0.0.1` ile kullanın; güvenilmeyen ağlarda `0.0.0.0` ile birlikte `ALLOW_DIRECT_ADMIN=true` açmayın.
- **`homeassistant_api` Yetkisi:** Yalnızca isteğe bağlı `order_notify_service` ile yeni misafir sipariş bildirimini yerel Supervisor API üzerinden göndermek için kullanılır.
- **API Anahtarları, AI Gizliliği & Webhook:** `gemini_api_key` yalnızca sunucu tarafında tutulur. `gemini_api_key` tanımlıysa AI Barmen isteklerinde envanter, kişisel şişe notları, favoriler ve yüklenen fotoğraflar Google Gemini API'ye gönderilir. `order_webhook_url` yalnızca `http://` / `https://` kabul eder, HTTP yönlendirmelerini (`3xx`) izlemez ve misafir adı/notunu yapılandırılan hedefe iletir. Profil içe aktarma sırasında özel görsel bağlantıları yalnızca güvenli `./api/uploads/*.webp` biçiminde kabul edilir.
