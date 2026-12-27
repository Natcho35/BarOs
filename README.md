# BarOS

Home Assistant için **ev barı envanteri, marka bazlı eşleştirme, 5 eksenli tat radarı, dinamik Gemini AI Barmen ve misafir menüsü** eklentisi.

## Özellikler

- **Çift Modlu Çalışma:** Home Assistant Add-on (`/data/options.json` ve `/data/`) ile lokal geliştirme (`./data/` ve `.env`) arasında otomatik geçiş.
- **Tam Ingress Uyumu & 5 Tam Sayfa Görünüm:** Tüm asset ve API istekleri göreli (`./static/...`, `./api/...`, `./menu`); masaüstünde `#primaryNav` ve `390px` mobilde sabit alt gezinme çubuğu ile *Kokteyller · Barım · Rehber · Alışveriş · Siparişler* tam sayfa açılır (AI Barmen sağ çekmece olarak kalır).
- **Hızlı Bar Kurulumu & Ev Barı Özeti:** Boş barla ilk açılışta **"Barını 1 Dakikada Kur"** çip seçicisi ve `Profil` içinde stok/hazırlama/favori KPI özeti.
- **Genişletilmiş Ev Barı (233 Ürün) & İçki Tadım Kartı:** **İçkiler** (Votka **24** — Absolut Elyx & infüzyonlar dâhil, Cin **23** — Malfy serisi dâhil, Tekila, Rom, Viski, Likör & Aperatif, **Şarap (Kırmızı)**, **Şarap (Beyaz)**, **Şarap (Pembe / Roze)**, **Köpüklü & Vermut**, Bitterler, **Rakı 24**, **Bira**, **Diğer**), **İçecekler** ve **Diğer Malzemeler** altında açılır-kapanır kategoriler (`0` / `Bitti` başlangıç, dilediğini ekle); alkollü şişelerde 4 durum (`Dolu`, `Yarım`, `Dipte`, `Bitti`), alkolsüzlerde adet sayacı (`-` / `+`) ve şarap/köpüklü aileleri dâhil akıllı eşleştirme. **Barım**'da herhangi bir içki adına tıklayarak **"Tadı Neye Benzer?"**, aroma notları, 4 eksenli karakter çubukları, servis ipucu ve o içkiyle yapılan kokteylleri gösteren tadım kartı açılır; **`Stoktakiler Üstte`** filtresi mevcuttur.
- **Kapsamlı 8 Sekmeli Tam Sayfa Rehber:** Cin–Tonik eşleştirme matrisi (`22` eşleşme) & tonik türleri, yeni **Şaraplar** sekmesi (**1. Kırmızı → 2. Beyaz → 3. Pembe → 4. Köpüklü** sırasıyla; önce **Türkiye** bölgeleri & yerel üzümleri, ardından dünya bölgeleri, Türk mutfağı eşleşmeleri ve şarap sözlüğü), **Anadolu & Türk Miksolojisi**, 8 ailelik İçki Kütüphanesi, **Şeker / Limon Tat Dengesi, Altın Oranlar & Barmen Teknikleri**, **Ev Yapımı (DIY)** tarifleri, canlı etki sıralamalı **Alışveriş Önerileri** ve geliştirilmiş **Parti Hesaplayıcı** (arama kutusu, `Menüdeki Tarifleri Yükle` ve `Seçilenleri Misafir Menüsü Yap →` butonları).
- **Tam Sayfa Alışveriş Listesi & A→Z Sıralama:** Tüm listelerde varsayılan Türkçe alfabetik (`A → Z`) sıralama; eksik malzemelerden, tadım kartlarından ve `BarOS Önerileri` akordeonundan tek tıkla ekleme, işaretleme ve **"Alındı → Barıma Ekle"** ile anında stoğa aktarma.
- **İkame & Kaçınma Kuralları:** `Lime → Limon`, `Cranberry / Nar → Vişne Suyu` gibi düzenlenebilir ikameler ve tarifleri gizlemeden uyaran kaçınma rozetleri (`Profil` penceresinde).
- **102 Kokteyl & Mocktail Tarifi + Barmen Modu + Manuel Editör:** **14 Türk & Anadolu imza** + **12 alkolsüz (`%0 ABV`) mocktail** + **8 bira & dünya klasiği** dâhil; buz/servis, garnitür, 1 cümlelik hikâye ve yemek/meze eşleştirmesi alanları; büyük puntolu işaretlenebilir **Barmen Modu**, ekranı açık tutma (`Wake Lock`) ve **`Hazırladım (+1)`** sayacı; **`+ Yeni Tarif`** / **`Düzenle`** formuyla canlı ABV önizlemeli özel tarif oluşturma ve düzenleme; **Tümü / Yapılabilecekler / Eksik Malzemeli** görünümleri, tek **`Filtreler`** penceresinde çoklu **Tat (`Anadolu / Türk` dâhil)**, **Alkol Düzeyi**, **Klasik / İmza / Deneysel** ve **Baz Alkol** seçimi, varsayılan **`ml`** (isteğe bağlı `cl`), seyreltme duyarlı ABV, 5 eksenli inline SVG tat radarı, `1x–6x` porsiyon çarpanı, puan ve tadım notları.
- **Görseller (12 Bardak Tipi):** Coupe, Highball, Rocks, Margarita, Flute, Wine, Hurricane, **Rakı, Bira, Bakır Kupa (Mule), Shot, Tiki** inline SVG bardak illüstrasyonları ve isteğe bağlı gerçek fotoğraf yükleme (WebP).
- **3 Modlu Tema:** `Otomatik` (varsayılan), `Koyu` (speakeasy) ve `Açık` (butik kokteyl bar menüsü kâğıdı) — `Profil` penceresinden seçilir.
- **Restoran Deneyimli Misafir Menüsü & Canlı Sipariş Takibi (`/menu`):** Bölümlü A→Z menü düzeni (*Ferah Başlangıçlar & Spritz · Anadolu & İmza Seçkisi · Klasikler & Sert · Alkolsüz Seçkisi*), hızlı misafir filtreleri, **6 menü teması** (`Speakeasy`, dokulu pamuk kâğıt hissi veren `Kağıt / Vintage`, `Ege / Deniz`, `Yaz / Narenciye`, `Kış / Şömine`, `Minimal`), **`Yazdır / PDF`** çıktısı, harici API gerektirmeyen inline SVG QR kod, en fazla **20** aktif siparişlik kuyruk ve gizlilik dostu canlı **`Siparişlerim`** takibi (`Sırada → Hazırlanıyor → Hazır!`). Salt-okunur uyarı bandı kaldırılmıştır.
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
