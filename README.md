# BarOS

Home Assistant için **ev barı envanteri, marka bazlı eşleştirme, 5 eksenli tat radarı, dinamik Gemini AI Barmen ve misafir menüsü** eklentisi.

## Özellikler

- **Çift Modlu Çalışma:** Home Assistant Add-on (`/data/options.json` ve `/data/`) ile lokal geliştirme (`./data/` ve `.env`) arasında otomatik geçiş.
- **Tam Ingress Uyumu:** Tüm asset ve API istekleri göreli (`./static/...`, `./api/...`, `./menu`); `390px` mobil HA Companion App uyumlu.
- **Kategorize Ev Barı & Marka Takibi:** **İçkiler** (Votka, Cin, Tekila, Rom, Viski, Likör & Aperatif, Köpüklü & Şarap, Bitterler, **Rakı**, **Bira**, **Diğer**), **İçecekler** ve **Diğer Malzemeler** altında açılır-kapanır kategoriler, 144 başlangıç kataloğu öğesi (`0` / `Bitti` başlangıç, dilediğini ekle), alkollü şişelerde 4 durum (`Dolu`, `Yarım`, `Dipte`, `Bitti`), alkolsüzlerde adet sayacı (`-` / `+`) ve akıllı eşleştirme (`Limon`, `Maden Suyu / Soda`, `Şeker Şurubu 1:1 / 1:2`, `Vegan Köpük / Yumurta Akı`, viski/rom/bitkisel likör aileleri).
- **Kapsamlı 5 Sekmeli Rehber:** Cin–Tonik eşleştirme matrisi & tonik türleri, 8 ailelik İçki Kütüphanesi, **Şeker / Limon Tat Dengesi & Altın Oranlar**, **Ev Yapımı (DIY)** şurup/infüzyon/likör tarifleri ve tek tıkla listeye eklenen kademeli **Alışveriş Önerileri**.
- **Alışveriş Listesi:** Eksik malzemelerden ve Rehber önerilerinden tek tıkla listeye ekleme, işaretleme ve **"Alındı → Barıma Ekle"** ile anında stoğa aktarma.
- **İkame & Kaçınma Kuralları:** `Lime → Limon`, `Cranberry / Nar → Vişne Suyu` gibi düzenlenebilir ikameler ve tarifleri gizlemeden uyaran kaçınma rozetleri (`Profil` penceresinde).
- **68 Kokteyl Tarifi:** **Tümü / Yapılabilecekler / Eksik Malzemeli / Barım** sekmeleri, tek **`Filtreler`** penceresinde çoklu **Tat**, **Alkol Düzeyi**, **Klasik / İmza / Deneysel** ve **Baz Alkol** seçimi, varsayılan **`ml`** (isteğe bağlı `cl`), seyreltme duyarlı ABV, 5 eksenli inline SVG tat radarı, `1x–6x` porsiyon çarpanı, puan ve tadım notları.
- **Görseller:** Her tarif için bardak, renk katmanı, buz ve garnitür bazlı özel inline SVG illüstrasyon + isteğe bağlı gerçek fotoğraf yükleme (WebP).
- **3 Modlu Tema:** `Otomatik` (varsayılan), `Koyu` (speakeasy) ve `Açık` (butik kokteyl bar menüsü kâğıdı) — `Profil` penceresinden seçilir.
- **Butik Misafir Menüsü & Sipariş Kuyruğu (`/menu`):** Harici API gerektirmeyen inline SVG QR kod, salt-okunur akşam menüsü, zarif marka özeti ve en fazla **20** aktif siparişlik hafif sipariş listesi.
- **Dinamik Gemini AI Barmen:** `google-genai` SDK, canlı model seçici (`./api/models`), envanter/`Dipte`/tadım notu/rehber bağlamı, hızlı barmen çipleri ve tek tıkla **"Tariflerime Ekle"**.

---

## Kurulum

### Yöntem 1: Home Assistant Custom Add-on Repository *(Önerilen)*

1. Home Assistant'ta **Ayarlar → Eklentiler → Eklenti Mağazası → Sağ üst `⋮` → Depolar** menüsünü açın.
2. Aşağıdaki depo adresini ekleyin:
   ```text
   https://github.com/Natcho35/BarOs
   ```
3. **BarOS** eklentisini bulup **Kur**'a tıklayın.
4. **Yapılandırma** sekmesinden isteğe bağlı olarak `gemini_api_key`, `gemini_model` (`gemini-3.5-flash-lite`) ve `guest_menu_base_url` (ör. `http://192.168.1.50:8080/menu`) değerlerini girin.
5. Eklentiyi başlatın ve **Yan menüde göster** seçeneğini açın.

### Yöntem 2: Local Add-on (`/addons/baros`)

1. Bu depodaki `baros/` klasörünü Home Assistant cihazınızda `/addons/baros` dizinine kopyalayın.
2. **Ayarlar → Eklentiler → Eklenti Mağazası → Sağ üst `⋮` → Güncellemeleri kontrol et** diyerek listeyi yenileyin.
3. **Yerel Eklentiler** altında görünen **BarOS**'u kurup başlatın.

### Yöntem 3: Lokal Geliştirme ve Test

```bash
cd baros
cp .env.example .env
# İsteğe bağlı: .env içine GEMINI_API_KEY ekleyin
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8080 --reload
```

- Yönetim paneli: `http://localhost:8080/`
- Misafir menüsü: `http://localhost:8080/menu`

### Testler

```bash
python3 -m unittest discover -s baros/tests -v
```

---

## Kişisel Profil Aktarımı (JSON)

Public depo genel ve boş (`0` / `Bitti`) bir başlangıç kataloğuyla gelir; kişisel şişe listeleri, markalar veya tercih kuralları repoda tutulmaz. Üst bardaki **Profil → Veri Aktarımı** üzerinden kendi JSON dosyanızı dışa/içe aktararak ev barınızı saniyeler içinde taşıyabilirsiniz.

## Lisans / Güvenlik Notu

- `8080` portu yalnızca yerel ağdaki misafir menüsü içindir. Home Assistant modunda admin ve AI uçlarına yalnızca güvenilir Ingress proxy'sinden gelen `X-Ingress-Path` istekleri kabul edilir.
- Misafir sipariş kuyruğu aktif **20** siparişle ve IP bazlı hız sınırıyla korunur.
