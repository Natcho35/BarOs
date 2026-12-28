# Güvenlik Politikası / Security Policy

## Desteklenen Sürümler / Supported Versions

| Sürüm | Destek |
| --- | --- |
| `1.8.x` | Destekleniyor / Supported |
| `< 1.8.0` | En güncel sürüme güncelleyin / Please upgrade |

## Güvenlik Açığı Bildirimi / Reporting a Vulnerability

Lütfen güvenlik açıklarını herkese açık Issue olarak **açmayın**. Bunun yerine GitHub üzerindeki **Security → Report a vulnerability** (özel güvenlik bildirimi) akışını kullanın veya depo sahibiyle özel olarak iletişime geçin.

Do **not** open a public issue for security vulnerabilities. Please use GitHub's private **Security → Report a vulnerability** advisory flow.

## Güvenlik Mimarisi Özeti / Security Model

- **Home Assistant Ingress İzolasyonu:** `options.json` algılandığında yönetim, envanter düzenleme ve AI uçları `X-Ingress-Path` başlığı olmadan `403` döner.
- **Misafir Menüsü Portu (`8080/tcp`):** Doğrudan yerel ağ erişiminde yalnızca `/menu`, `/static/*`, salt-okunur `/api/menu` ve oran sınırlamalı misafir sipariş uçları açıktır.
- **API Anahtarları & Gizlilik:** `gemini_api_key` yalnızca sunucu tarafında tutulur ve frontend'e veya günlüklere yazılmaz. Profil içe aktarma sırasında özel görsel bağlantıları yalnızca güvenli `./api/uploads/*.webp` biçiminde kabul edilir.
