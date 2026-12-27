# BarOS

Home Assistant için **ev barı envanteri, marka bazlı eşleştirme, 5 eksenli tat radarı, dinamik Gemini AI Barmen ve misafir menüsü** eklentisi.

## Özellikler

- **Çift Modlu Çalışma:** Home Assistant Add-on (`/data/options.json` ve `/data/`) ile lokal geliştirme (`./data/` ve `.env`) arasında otomatik geçiş.
- **Tam Ingress Uyumu & Mobil Alt Gezinme:** Tüm asset ve API istekleri göreli (`./static/...`, `./api/...`, `./menu`); `390px` mobil HA Companion App uyumlu sabit alt gezinme çubuğu (*Kokteyller · Barım · Rehber · Alışveriş · Siparişler*) ve mobil kart görünümlü Rehber tabloları.
- **Hızlı Bar Kurulumu & Ev Barı Özeti:** Boş barla ilk açılışta **"Barını 1 Dakikada Kur"** çip seçicisi ve `Profil` içinde stok/hazırlama/favori KPI özeti.
- **Kategorize Ev Barı & Marka Takibi:** **İçkiler** (Votka, Cin, Tekila, Rom, Viski, Likör & Aperatif, Köpüklü & Şarap, Bitterler, **Rakı**, **Bira**, **Diğer**), **İçecekler** ve **Diğer Malzemeler** altında açılır-kapanır kategoriler, 160 başlangıç kataloğu öğesi (`0` / `Bitti` başlangıç, dilediğini ekle; damla sakızı likörü, şalgam, sumak, reyhan, adaçayı, yeşil erik, kavun, Türk kahvesi, bergamot çayı, hibiskus dâhil), alkollü şişelerde 4 durum (`Dolu`, `Yarım`, `Dipte`, `Bitti`), alkolsüzlerde adet sayacı (`-` / `+`) ve akıllı eşleştirme (`Limon`, `Maden Suyu / Soda`, `Şeker Şurubu 1:1 / 1:2`, `Vegan Köpük / Yumurta Akı`, `Türk Kahvesi / Espresso`, `Reyhan / Fesleğen`, viski/rom/bira/bitkisel likör aileleri).
- **Kapsamlı 7 Sekmeli Rehber:** Cin–Tonik eşleştirme matrisi & tonik türleri, **Anadolu & Türk Miksolojisi** (6 lezzet ekseni, meze eşleştirmeleri, rakı/bira ipuçları), 8 ailelik İçki Kütüphanesi, **Şeker / Limon Tat Dengesi, Altın Oranlar & Barmen Teknikleri / Buz Bilimi**, **Ev Yapımı (DIY)** şurup/şerbet/infüzyon/likör tarifleri, canlı etki sıralamalı **Alışveriş Önerileri** ve **Parti Hesaplayıcı** (misafir/süreye göre şişe, limon, buz hesabı + eksikleri tek tıkla alışveriş listesine ekleme).
- **Alışveriş Listesi:** Eksik malzemelerden ve Rehber önerilerinden tek tıkla listeye ekleme, işaretleme ve **"Alındı → Barıma Ekle"** ile anında stoğa aktarma.
- **İkame & Kaçınma Kuralları:** `Lime → Limon`, `Cranberry / Nar → Vişne Suyu` gibi düzenlenebilir ikameler ve tarifleri gizlemeden uyaran kaçınma rozetleri (`Profil` penceresinde).
- **102 Kokteyl & Mocktail Tarifi + Barmen Modu + Manuel Editör:** **14 Türk & Anadolu imza** + **12 alkolsüz (`%0 ABV`) mocktail** + **8 bira & dünya klasiği** dâhil; buz/servis, garnitür, 1 cümlelik hikâye ve yemek/meze eşleştirmesi alanları; büyük puntolu işaretlenebilir **Barmen Modu**, ekranı açık tutma (`Wake Lock`) ve **`Hazırladım (+1)`** sayacı; **`+ Yeni Tarif`** / **`Düzenle`** formuyla canlı ABV önizlemeli özel tarif oluşturma ve düzenleme; **Tümü / Yapılabilecekler / Eksik Malzemeli / Barım** sekmeleri, tek **`Filtreler`** penceresinde çoklu **Tat (`Anadolu / Türk` dâhil)**, **Alkol Düzeyi**, **Klasik / İmza / Deneysel** ve **Baz Alkol (`Rakı`, `Bira`, `Konyak / Diğer`, `Alkolsüz` dâhil)** seçimi, varsayılan **`ml`** (isteğe bağlı `cl`), seyreltme duyarlı ABV, 5 eksenli inline SVG tat radarı, `1x–6x` porsiyon çarpanı, puan ve tadım notları.
- **Görseller (12 Bardak Tipi):** Coupe, Highball, Rocks, Margarita, Flute, Wine, Hurricane + yeni **Rakı, Bira, Bakır Kupa (Mule), Shot, Tiki** inline SVG bardak illüstrasyonları ve isteğe bağlı gerçek fotoğraf yükleme (WebP).
- **3 Modlu Tema:** `Otomatik` (varsayılan), `Koyu` (speakeasy) ve `Açık` (butik kokteyl bar menüsü kâğıdı) — `Profil` penceresinden seçilir.
- **Restoran Deneyimli Misafir Menüsü & Canlı Sipariş Takibi (`/menu`):** Bölümlü menü düzeni (*Ferah Başlangıçlar & Spritz · Anadolu & İmza Seçkisi · Klasikler & Sert · Alkolsüz Seçkisi*), hızlı misafir filtreleri, **3 menü teması** (`Speakeasy`, `Akdeniz`, `Minimal`), **`Yazdır / PDF`** çıktısı, harici API gerektirmeyen inline SVG QR kod, en fazla **20** aktif siparişlik kuyruk ve gizlilik dostu canlı **`Siparişlerim`** takibi (`Sırada → Hazırlanıyor → Hazır!`).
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
