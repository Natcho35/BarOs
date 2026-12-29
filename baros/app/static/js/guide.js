/* BarOS — js/guide.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var addToShoppingList = App.addToShoppingList;
  var apiFetch = App.apiFetch;
  var compareTr = App.compareTr;
  var esc = App.esc;
  var formatNumber = App.formatNumber;
  var isInShoppingList = App.isInShoppingList;
  var normalizeSearchText = App.normalizeSearchText;
  var showToast = App.showToast;
  var state = App.state;

  function renderGuideGtResults() {
    var wrap = document.getElementById("guideGtResults");
    if (!wrap || !state.bootstrap) return;
    var k = state.bootstrap.knowledge || {};
    var gtQ = normalizeSearchText((state.guideGtQuery || "").trim());
    var gtList = (k.gin_tonic_pairings || []).filter(function (p) {
      if (!gtQ) return true;
      return normalizeSearchText([p.gin, p.style, p.profile, p.tonic, p.garnish, p.note].join(" ")).indexOf(gtQ) !== -1;
    }).sort(function (a, b) { return compareTr(a.gin, b.gin); });
    var gtRows = gtList.map(function (p) {
      return (
        "<tr>" +
          "<td><strong>" + esc(p.gin) + "</strong>" + (p.style ? "<div class='inv-meta'>" + esc(p.style) + "</div>" : "") + "<div class='inv-meta'>" + esc(p.profile || "") + "</div></td>" +
          '<td data-label="Önerilen Tonik">' + esc(p.tonic || "") + (p.note ? "<div class='inv-meta'>" + esc(p.note) + "</div>" : "") + "</td>" +
          '<td data-label="Garnitür">' + esc(p.garnish || "") + "</td>" +
        "</tr>"
      );
    }).join("");
    var tonicRows = (k.tonic_styles || []).slice().sort(function (a, b) {
      return compareTr(a.style, b.style);
    }).map(function (t) {
      return (
        "<tr>" +
          "<td><strong>" + esc(t.style) + "</strong><div class='inv-meta'>" + esc(t.brands || "") + "</div></td>" +
          '<td data-label="Karakter">' + esc(t.profile || "") + "</td>" +
          '<td data-label="En İyi Eşleşme">' + esc(t.best_for || "") + "</td>" +
        "</tr>"
      );
    }).join("");

    wrap.innerHTML =
      '<h3 class="guide-section-title">Cin &amp; Tonik Eşleştirme Matrisi (' + gtList.length + ", A → Z)</h3>" +
      '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>Cin</th><th>Önerilen Tonik</th><th>Garnitür</th></tr></thead><tbody>' +
        (gtRows || '<tr><td colspan="3" class="inv-meta">Eşleşen cin bulunamadı.</td></tr>') +
      "</tbody></table></div>" +
      (tonicRows
        ? '<h3 class="guide-section-title" style="margin-top:18px;">Tonik Türleri Rehberi</h3>' +
          '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>Tonik Stili</th><th>Karakter</th><th>En İyi Eşleşme</th></tr></thead><tbody>' + tonicRows + "</tbody></table></div>"
        : "");
  }

  /* 8-Tab Full-Page Spirits Library, Wine Guide, Mixology Guide & Party Calculator */
  function renderGuidePage() {
    var body = document.getElementById("guidePageBody");
    if (!body) return;
    var k = (state.bootstrap && state.bootstrap.knowledge) || {};
    var tabDefs = [
      { id: "gintonic", label: "Cin & Tonik" },
      { id: "wine", label: "Şaraplar" },
      { id: "anatolian", label: "Anadolu & Türk" },
      { id: "library", label: "İçki Kütüphanesi" },
      { id: "balance", label: "Tat & Oranlar" },
      { id: "diy", label: "Ev Yapımı (DIY)" },
      { id: "shopping", label: "Alışveriş Önerileri" },
      { id: "party", label: "Parti Hesaplayıcı" }
    ];
    var tabsHtml =
      '<div class="guide-tabs" role="tablist" aria-label="Rehber bölümleri">' +
        tabDefs.map(function (t) {
          return '<button type="button" class="guide-tab ' + (state.guideTab === t.id ? "active" : "") + '" data-guide-tab="' + t.id + '">' + esc(t.label) + "</button>";
        }).join("") +
      "</div>";

    var bodyHtml = "";

    if (state.guideTab === "gintonic") {
      bodyHtml =
        '<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap;">' +
          '<input id="guideGtSearch" class="search-input" style="padding-left:12px;" type="search" placeholder="Cin, stil veya tonik ara..." value="' + esc(state.guideGtQuery || "") + '">' +
        "</div>" +
        '<div id="guideGtResults"></div>';
    } else if (state.guideTab === "wine") {
      var wg = k.wine_guide || {};
      var typeOrder = ["red", "white", "rose", "sparkling"];
      var sortedTypes = (wg.types || []).slice().sort(function (a, b) {
        var ia = typeOrder.indexOf(a.id);
        var ib = typeOrder.indexOf(b.id);
        if (ia === -1) ia = 99;
        if (ib === -1) ib = 99;
        return ia - ib;
      });

      var typeCardsHtml = sortedTypes.map(function (wt) {
        return (
          '<article class="wine-type-card" style="--wine-accent:' + esc(wt.accent || "#D99B26") + ';">' +
            '<div class="guide-card-head">' +
              '<h4 class="wine-type-title">' + esc(wt.name) + "</h4>" +
              '<span class="pill">' + esc(wt.serve_temp || "") + "</span>" +
            "</div>" +
            '<p style="margin:0;font-size:0.84rem;color:var(--text-soft);line-height:1.45;">' + esc(wt.taste_summary || "") + "</p>" +
            '<div class="inv-meta"><strong>Gövde:</strong> ' + esc(wt.body || "") + "</div>" +
            '<div class="inv-meta"><strong>Kadeh:</strong> ' + esc(wt.glass || "") + "</div>" +
            '<div class="inv-meta"><strong>Başlıca Üzümler:</strong> ' + esc(wt.key_grapes || "") + "</div>" +
            '<div class="inv-meta"><strong>Eşleşme:</strong> ' + esc(wt.food_pairing || "") + "</div>" +
            (wt.tip ? '<div class="inv-meta" style="color:var(--accent);"><strong>İpucu:</strong> ' + esc(wt.tip) + "</div>" : "") +
          "</article>"
        );
      }).join("");

      var rawCountries = (wg.countries || []).slice();
      var trFirst = rawCountries.filter(function (c) {
        return String(c.country || "").toLowerCase().indexOf("türkiye") !== -1;
      });
      var others = rawCountries.filter(function (c) {
        return String(c.country || "").toLowerCase().indexOf("türkiye") === -1;
      });
      var orderedCountries = trFirst.concat(others);

      var countriesHtml = orderedCountries.map(function (c, idx) {
        var cname = String(c.country || "");
        var isOpen = Object.prototype.hasOwnProperty.call(state.openWineCountries, cname)
          ? Boolean(state.openWineCountries[cname])
          : idx === 0;
        var regions = (c.regions || []).map(function (rg) {
          return (
            '<div class="wine-region-card">' +
              '<div style="font-weight:700;font-size:0.9rem;color:var(--text);">' + esc(rg.region) + "</div>" +
              (rg.climate ? '<div class="inv-meta"><strong>İklim / Teruar:</strong> ' + esc(rg.climate) + "</div>" : "") +
              '<div class="inv-meta"><strong>Üzümler:</strong> ' + esc(rg.grapes || "") + "</div>" +
              '<p style="margin:2px 0 0;font-size:0.82rem;color:var(--text-soft);line-height:1.42;">' + esc(rg.style_notes || "") + "</p>" +
            "</div>"
          );
        }).join("");

        return (
          '<details class="inv-accordion wine-country-acc" data-wine-country="' + esc(cname) + '"' + (isOpen ? " open" : "") + ">" +
            '<summary class="inv-accordion-head">' +
              '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(cname) + "</span>" +
              '<span class="inv-accordion-meta"><span class="pill">' + (c.regions || []).length + " bölge</span></span>" +
            "</summary>" +
            '<div class="inv-accordion-body">' +
              (c.intro ? '<p style="margin:0 0 10px;font-size:0.85rem;color:var(--text-soft);line-height:1.48;">' + esc(c.intro) + "</p>" : "") +
              '<div class="wine-region-grid">' + regions + "</div>" +
            "</div>" +
          "</details>"
        );
      }).join("");

      var sg = wg.sangria || null;
      var sangriaHtml = "";
      if (sg) {
        var sgStyles = (sg.styles || []).map(function (st) {
          return (
            '<div class="guide-card">' +
              '<span class="guide-card-title">' + esc(st.title || "") + "</span>" +
              '<div class="inv-meta"><strong>Şarap Seçimi:</strong> ' + esc(st.wine_choice || "") + "</div>" +
              '<div class="inv-meta"><strong>Meyve &amp; Aroma:</strong> ' + esc(st.fruits_and_notes || "") + "</div>" +
              (st.serve_tip ? '<div class="inv-meta" style="color:var(--accent);margin-top:4px;"><strong>Servis İpucu:</strong> ' + esc(st.serve_tip) + "</div>" : "") +
            "</div>"
          );
        }).join("");
        var sgTips = (sg.tips || []).map(function (tp) {
          return "<li>" + esc(tp) + "</li>";
        }).join("");
        sangriaHtml =
          '<h3 class="guide-section-title" style="margin-top:16px;">Sangria Rehberi (Kırmızı &amp; Beyaz Şarap Kokteylleri)</h3>' +
          (sg.intro ? '<div class="ratio-hero" style="margin-bottom:10px;">' + esc(sg.intro) + "</div>" : "") +
          (sgStyles ? '<div class="guide-grid">' + sgStyles + "</div>" : "") +
          (sgTips ? '<ul class="guide-step-list">' + sgTips + "</ul>" : "");
      }

      var pairingRows = (wg.turkish_pairings || []).map(function (p) {
        return (
          "<tr>" +
            "<td><strong>" + esc(p.wine) + "</strong></td>" +
            '<td data-label="Yemek / Meze">' + esc(p.dish) + "</td>" +
            '<td data-label="Neden Uyumlu?">' + esc(p.why) + "</td>" +
          "</tr>"
        );
      }).join("");

      var glossaryCards = (wg.glossary || []).map(function (g) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(g.term) + "</span>" +
            "<p>" + esc(g.meaning) + "</p>" +
          "</div>"
        );
      }).join("");

      bodyHtml =
        '<h3 class="guide-section-title">Şarap Türleri (Kırmızı → Beyaz → Pembe → Köpüklü)</h3>' +
        '<div class="wine-type-grid">' + typeCardsHtml + "</div>" +
        '<h3 class="guide-section-title">Ülkeler, Bölgeler &amp; Yerel Üzümler</h3>' +
        countriesHtml +
        sangriaHtml +
        (pairingRows
          ? '<h3 class="guide-section-title" style="margin-top:16px;">Türk Mutfağı &amp; Şarap Eşleşmeleri</h3>' +
            '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>Şarap / Üzüm</th><th>Yemek / Meze</th><th>Neden Uyumlu?</th></tr></thead><tbody>' + pairingRows + "</tbody></table></div>"
          : "") +
        (glossaryCards
          ? '<h3 class="guide-section-title" style="margin-top:16px;">Kısa Şarap Sözlüğü</h3>' +
            '<div class="wine-glossary-grid">' + glossaryCards + "</div>"
          : "");
    } else if (state.guideTab === "anatolian") {
      var an = k.anatolian_mixology || {};
      var pillarCards = (an.flavor_pillars || []).map(function (fp) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(fp.title) + "</span>" +
            '<span class="guide-card-effect">' + esc(fp.ingredients || "") + "</span>" +
            "<p>" + esc(fp.profile || "") + "</p>" +
            (fp.examples ? '<div class="inv-meta"><strong>Örnekler:</strong> ' + esc(fp.examples) + "</div>" : "") +
          "</div>"
        );
      }).join("");
      var mezeRows = (an.meze_pairings || []).map(function (mp) {
        return (
          "<tr>" +
            "<td><strong>" + esc(mp.cocktail) + "</strong></td>" +
            '<td data-label="Meze / Yemek">' + esc(mp.meze) + "</td>" +
            '<td data-label="Neden Uyumlu?">' + esc(mp.why) + "</td>" +
          "</tr>"
        );
      }).join("");
      var rbTips = (an.raki_beer_tips || []).map(function (tp) {
        return "<li>" + esc(tp) + "</li>";
      }).join("");

      bodyHtml =
        (an.philosophy ? '<div class="ratio-hero">' + esc(an.philosophy) + "</div>" : "") +
        '<h3 class="guide-section-title">6 Anadolu &amp; Ege Lezzet Ekseni</h3>' +
        '<div class="guide-grid">' + pillarCards + "</div>" +
        '<h3 class="guide-section-title">Meze &amp; Yemek Eşleştirme Rehberi</h3>' +
        '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>Kokteyl / Mocktail</th><th>Meze / Yemek</th><th>Neden Uyumlu?</th></tr></thead><tbody>' + mezeRows + "</tbody></table></div>" +
        (rbTips
          ? '<h3 class="guide-section-title" style="margin-top:16px;">Rakı &amp; Bira Servis İpuçları</h3>' +
            '<ul class="guide-step-list">' + rbTips + "</ul>"
          : "");
    } else if (state.guideTab === "library") {
      var families = k.spirits_library || [];
      bodyHtml = families.map(function (fam, idx) {
        var stylesRows = (fam.styles || []).map(function (s) {
          return (
            "<tr>" +
              "<td><strong>" + esc(s.name) + "</strong></td>" +
              '<td data-label="Profil & Markalar">' + esc(s.profile || "") + "<div class='inv-meta'><strong>Markalar:</strong> " + esc(s.brands || "") + "</div></td>" +
              '<td data-label="Kullanım Alanı">' + esc(s.best_for || "") + "</td>" +
            "</tr>"
          );
        }).join("");
        var tipsHtml = (fam.tips || []).length
          ? '<ul class="guide-step-list" style="margin-top:10px;">' + fam.tips.map(function (tp) { return "<li>" + esc(tp) + "</li>"; }).join("") + "</ul>"
          : "";
        return (
          '<details class="inv-accordion"' + (idx === 0 ? " open" : "") + ">" +
            '<summary class="inv-accordion-head">' +
              '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(fam.title) + "</span>" +
              '<span class="inv-accordion-meta"><span class="pill">' + (fam.styles || []).length + " tür</span></span>" +
            "</summary>" +
            '<div class="inv-accordion-body">' +
              '<p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-soft);">' + esc(fam.summary || "") + "</p>" +
              '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>Tür / Stil</th><th>Profil &amp; Popüler Markalar</th><th>Kullanım Alanı</th></tr></thead><tbody>' + stylesRows + "</tbody></table></div>" +
              tipsHtml +
            "</div>" +
          "</details>"
        );
      }).join("");
    } else if (state.guideTab === "balance") {
      var tb = k.taste_balance || {};
      var effectsHtml = (tb.effects || []).map(function (ef) {
        return (
          '<div class="guide-card">' +
            '<div class="guide-card-head">' +
              '<span class="guide-card-title">' + esc(ef.factor) + "</span>" +
              '<span class="guide-card-effect">' + esc(ef.effect) + "</span>" +
            "</div>" +
            "<p>" + esc(ef.detail) + "</p>" +
          "</div>"
        );
      }).join("");
      var templatesHtml = (tb.templates || []).map(function (tm) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(tm.name) + "</span>" +
            '<span class="guide-card-effect">' + esc(tm.ratio) + "</span>" +
            "<p>" + esc(tm.note) + "</p>" +
          "</div>"
        );
      }).join("");
      var troubleRows = (tb.troubleshooting || []).map(function (tr) {
        return "<tr><td><strong>" + esc(tr.problem) + '</strong></td><td data-label="Hızlı Çözüm">' + esc(tr.fix) + "</td></tr>";
      }).join("");
      var techCards = (tb.techniques || []).map(function (tc) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(tc.name) + "</span>" +
            '<span class="guide-card-effect">' + esc(tc.when || "") + "</span>" +
            "<p>" + esc(tc.detail || "") + "</p>" +
          "</div>"
        );
      }).join("");

      var iceCards = (tb.ice_guide || []).map(function (ic) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(ic.name) + "</span>" +
            '<span class="guide-card-effect">' + esc(ic.dilution || "") + "</span>" +
            '<div class="inv-meta"><strong>İdeal:</strong> ' + esc(ic.best_for || "") + "</div>" +
            "<p>" + esc(ic.tip || "") + "</p>" +
          "</div>"
        );
      }).join("");
      var rimCards = (tb.rim_guide || []).map(function (rm) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(rm.name) + "</span>" +
            '<span class="guide-card-effect">' + esc(rm.ingredients || "") + "</span>" +
            '<div class="inv-meta"><strong>İdeal:</strong> ' + esc(rm.best_for || "") + "</div>" +
            "<p>" + esc(rm.tip || "") + "</p>" +
          "</div>"
        );
      }).join("");

      bodyHtml =
        (tb.golden_ratio ? '<div class="ratio-hero">' + esc(tb.golden_ratio) + "</div>" : "") +
        '<h3 class="guide-section-title">Şeker, Limon &amp; Şurup Oranı Tadı Nasıl Etkiler?</h3>' +
        '<div class="guide-grid">' + effectsHtml + "</div>" +
        '<h3 class="guide-section-title">Klasik Kokteyl Oran Şablonları</h3>' +
        '<div class="guide-grid">' + templatesHtml + "</div>" +
        '<h3 class="guide-section-title">Tadı Bozuldu, Nasıl Düzeltirim?</h3>' +
        '<div class="table-scroll" style="margin-bottom:14px;"><table class="knowledge-table responsive-cards"><thead><tr><th>Durum</th><th>Hızlı Çözüm</th></tr></thead><tbody>' + troubleRows + "</tbody></table></div>" +
        (iceCards
          ? '<details class="inv-accordion" open>' +
              '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>Buz Tipleri Rehberi</span><span class="pill">' + (tb.ice_guide || []).length + " tip</span></summary>" +
              '<div class="inv-accordion-body"><div class="guide-grid" style="margin-bottom:0;">' + iceCards + "</div></div>" +
            "</details>"
          : "") +
        (rimCards
          ? '<details class="inv-accordion" open>' +
              '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>Kadeh Kenarı (Rim) &amp; Garnitür Rehberi</span><span class="pill">' + (tb.rim_guide || []).length + " teknik</span></summary>" +
              '<div class="inv-accordion-body"><div class="guide-grid" style="margin-bottom:0;">' + rimCards + "</div></div>" +
            "</details>"
          : "") +
        (techCards
          ? '<details class="inv-accordion">' +
              '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>Barmen Teknikleri &amp; Buz Bilimi</span><span class="pill">' + (tb.techniques || []).length + " teknik</span></summary>" +
              '<div class="inv-accordion-body"><div class="guide-grid" style="margin-bottom:0;">' + techCards + "</div></div>" +
            "</details>"
          : "");
    } else if (state.guideTab === "diy") {
      var diy = k.diy_guides || {};
      var syrupCards = (diy.syrups || []).map(function (sy) {
        return (
          '<div class="guide-card">' +
            '<div class="guide-card-head">' +
              '<span class="guide-card-title">' + esc(sy.title) + "</span>" +
              '<span class="pill pill-ok">' + esc(sy.shelf_life || "") + "</span>" +
            "</div>" +
            '<div class="guide-card-effect">' + esc(sy.ratio || "") + "</div>" +
            '<div class="inv-meta"><strong>Malzemeler:</strong> ' + (sy.ingredients || []).map(esc).join(", ") + "</div>" +
            '<ol class="guide-step-list">' + (sy.steps || []).map(function (st) { return "<li>" + esc(st) + "</li>"; }).join("") + "</ol>" +
            (sy.tip ? '<div class="inv-meta" style="margin-top:4px;"><strong>İpucu:</strong> ' + esc(sy.tip) + "</div>" : "") +
          "</div>"
        );
      }).join("");

      var inf = diy.infusions || {};
      var infTimingRows = (inf.timing_table || []).map(function (row) {
        return "<tr><td><strong>" + esc(row.category) + "</strong><div class='inv-meta'>" + esc(row.examples || "") + '</div></td><td data-label="İdeal Süre">' + esc(row.duration) + '</td><td data-label="Not">' + esc(row.note) + "</td></tr>";
      }).join("");
      var infCards = (inf.recipes || []).map(function (r) {
        return (
          '<div class="guide-card">' +
            '<div class="guide-card-head"><span class="guide-card-title">' + esc(r.name) + '</span><span class="pill">' + esc(r.duration || "") + "</span></div>" +
            '<div class="guide-card-effect">' + esc(r.ratio || "") + "</div>" +
            "<p>" + esc(r.note || "") + "</p>" +
          "</div>"
        );
      }).join("");

      var liq = diy.liqueurs || {};
      var liqCards = (liq.recipes || []).map(function (r) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(r.name) + "</span>" +
            '<div class="guide-card-effect">' + esc(r.ratio || "") + "</div>" +
            '<ol class="guide-step-list">' + (r.steps || []).map(function (st) { return "<li>" + esc(st) + "</li>"; }).join("") + "</ol>" +
          "</div>"
        );
      }).join("");

      bodyHtml =
        '<details class="inv-accordion" open>' +
          '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>Şeker, Şerbet &amp; Aromalı Şurup Yapımı</span><span class="pill">' + (diy.syrups || []).length + " tarif</span></summary>" +
          '<div class="inv-accordion-body"><div class="guide-grid" style="margin-bottom:0;">' + syrupCards + "</div></div>" +
        "</details>" +
        '<details class="inv-accordion">' +
          '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>İnfüzyon Yapımı (Aromalı İçki)</span><span class="pill">' + (inf.recipes || []).length + " tarif</span></summary>" +
          '<div class="inv-accordion-body">' +
            '<ul class="guide-step-list" style="margin-bottom:12px;">' + (inf.rules || []).map(function (rl) { return "<li>" + esc(rl) + "</li>"; }).join("") + "</ul>" +
            '<div class="table-scroll" style="margin-bottom:12px;"><table class="knowledge-table responsive-cards"><thead><tr><th>Kategori</th><th>İdeal Süre</th><th>Not</th></tr></thead><tbody>' + infTimingRows + "</tbody></table></div>" +
            '<div class="guide-grid" style="margin-bottom:0;">' + infCards + "</div>" +
          "</div>" +
        "</details>" +
        '<details class="inv-accordion">' +
          '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>Ev Yapımı Likör Rehberi</span><span class="pill">' + (liq.recipes || []).length + " tarif</span></summary>" +
          '<div class="inv-accordion-body">' +
            '<div class="ratio-hero" style="margin-bottom:12px;">' +
              '<ul class="guide-step-list" style="margin:0;">' + (liq.steps_overview || []).map(function (st) { return "<li>" + esc(st) + "</li>"; }).join("") + "</ul>" +
            "</div>" +
            '<div class="guide-grid" style="margin-bottom:0;">' + liqCards + "</div>" +
          "</div>" +
        "</details>";
    } else if (state.guideTab === "shopping") {
      var topImpact = ((state.bootstrap && state.bootstrap.one_missing) || []).slice(0, 5);
      var impactHtml = "";
      if (topImpact.length) {
        impactHtml =
          '<div class="ratio-hero" style="margin-bottom:14px;">' +
            '<h3 class="guide-section-title" style="margin:0 0 8px;">Senin Barına Göre En Çok Tarif Açanlar</h3>' +
            topImpact.map(function (g) {
              var inList = isInShoppingList(g.ingredient_key, g.ingredient_name);
              return (
                '<div class="guide-shop-row" style="margin-bottom:6px;background:var(--surface);">' +
                  '<div style="min-width:0;flex:1;">' +
                    '<div style="font-weight:700;font-size:0.9rem;">' + esc(g.ingredient_name) + "</div>" +
                    '<div class="inv-meta">+' + esc(g.unlock_count) + " yeni tarif açar</div>" +
                  "</div>" +
                  '<button type="button" class="btn btn-sm ' + (inList ? "" : "btn-primary") + '" data-guide-shop-name="' + esc(g.ingredient_name) + '" data-guide-shop-key="' + esc(g.ingredient_key || "") + '" data-guide-shop-cat="" ' + (inList ? "disabled" : "") + ">" +
                    (inList ? "✓ Listede" : "+ Listeye Ekle") +
                  "</button>" +
                "</div>"
              );
            }).join("") +
          "</div>";
      }

      var list = k.shopping_suggestions || [];
      var byTier = {};
      var tierOrder = [];
      list.forEach(function (entry) {
        var isObj = entry && typeof entry === "object";
        var tier = isObj && entry.tier ? entry.tier : "Genel Öneriler";
        if (!byTier[tier]) {
          byTier[tier] = [];
          tierOrder.push(tier);
        }
        byTier[tier].push(isObj ? entry : { tier: tier, name: String(entry), ingredient_key: "", category: "", reason: "" });
      });

      bodyHtml = impactHtml + tierOrder.map(function (tier) {
        var rowsHtml = byTier[tier].slice().sort(function (a, b) {
          return compareTr(a.name, b.name);
        }).map(function (item) {
          var inList = isInShoppingList(item.ingredient_key, item.name);
          return (
            '<div class="guide-shop-row">' +
              '<div style="min-width:0;flex:1;">' +
                '<div style="font-weight:700;font-size:0.9rem;">' + esc(item.name) + "</div>" +
                '<div class="inv-meta">' + (item.category ? esc(item.category) + " · " : "") + esc(item.reason || "") + "</div>" +
              "</div>" +
              '<button type="button" class="btn btn-sm ' + (inList ? "" : "btn-primary") + '" data-guide-shop-name="' + esc(item.name) + '" data-guide-shop-key="' + esc(item.ingredient_key || "") + '" data-guide-shop-cat="' + esc(item.category || "") + '" ' + (inList ? "disabled" : "") + ">" +
                (inList ? "✓ Listede" : "+ Listeye Ekle") +
              "</button>" +
            "</div>"
          );
        }).join("");
        return '<h3 class="guide-section-title">' + esc(tier) + "</h3>" + rowsHtml;
      }).join("");
    } else if (state.guideTab === "party") {
      var allRecs = ((state.bootstrap && state.bootstrap.recipes) || []).slice().sort(function (a, b) {
        return compareTr(a.name, b.name);
      });
      var menuIds = (state.bootstrap && state.bootstrap.menu && state.bootstrap.menu.recipe_ids) || [];
      if (!Array.isArray(state.partyRecipeIds)) {
        state.partyRecipeIds = menuIds.length
          ? menuIds.slice()
          : allRecs.slice(0, 4).map(function (x) { return x.id; });
      }
      var selectedRecs = allRecs.filter(function (x) { return state.partyRecipeIds.indexOf(x.id) !== -1; });
      var guests = Math.max(2, Math.min(50, Number(state.partyGuests || 8)));
      var hours = Math.max(1, Math.min(6, Number(state.partyHours || 3)));
      var drinksPerGuest = 1.5 + Math.max(0, hours - 1) * 1.0;
      var totalDrinks = Math.round(guests * drinksPerGuest);
      var iceKg = Math.max(1, Math.ceil((totalDrinks * 0.14) * 2) / 2);
      var perRecipe = selectedRecs.length ? Math.ceil(totalDrinks / selectedRecs.length) : 0;

      var aggMap = {};
      selectedRecs.forEach(function (rec) {
        (rec.ingredients || []).forEach(function (ing) {
          if (ing.optional) return;
          var isSub = Boolean(ing.used_substitution || ing.substitution_configured);
          var key = String(ing.effective_key || ing.ingredient_key || ing.name || "").toLowerCase();
          var effName = (isSub && (ing.effective_name || ing.substitution_target))
            ? (ing.effective_name || ing.substitution_target)
            : (ing.name || key);
          if (!key) return;
          if (!aggMap[key]) {
            aggMap[key] = {
              key: key,
              name: effName,
              totalMl: 0,
              countUses: 0,
              hasAbv: Number(ing.default_abv || 0) > 0,
              inStock: Boolean(ing.in_stock),
              isSubstituted: isSub
            };
          } else {
            aggMap[key].inStock = aggMap[key].inStock && Boolean(ing.in_stock);
            aggMap[key].isSubstituted = aggMap[key].isSubstituted || isSub;
          }
          var volCl = Number(ing.amount_cl || 0) + Number(ing.top_up_cl || 0);
          if (volCl > 0) aggMap[key].totalMl += volCl * 10 * perRecipe;
          else aggMap[key].countUses += perRecipe;
        });
      });

      var aggKeysSorted = Object.keys(aggMap).sort(function (a, b) {
        return compareTr(aggMap[a].name, aggMap[b].name);
      });

      var missingForShop = [];
      var ingRowsHtml = aggKeysSorted.map(function (kId) {
        var entry = aggMap[kId];
        var inList = isInShoppingList(entry.key, entry.name);
        if (!entry.inStock && !inList) missingForShop.push(entry);
        var amtText = "";
        if (entry.totalMl > 0) {
          var roundedMl = Math.round(entry.totalMl);
          amtText = state.unit === "cl" ? (formatNumber(roundedMl / 10) + " cl") : (roundedMl + " ml");
          if (entry.hasAbv && roundedMl >= 200) {
            amtText += " (~" + Math.ceil(roundedMl / 700) + " şişe 700ml)";
          } else if ((kId === "limon_suyu" || kId === "lime_suyu") && roundedMl > 0) {
            amtText += " (~" + Math.ceil(roundedMl / 30) + " limon)";
          }
        } else {
          amtText = entry.countUses + " porsiyon";
        }
        var statusPill = entry.inStock
          ? '<span class="pill pill-ok">Stokta</span>'
          : (inList ? '<span class="pill">Listede ✓</span>' : '<span class="pill pill-warn">Eksik</span>');
        return (
          '<div class="party-ing-row ' + (entry.inStock ? "" : "missing") + '">' +
            '<div style="min-width:0;flex:1;"><strong>' + esc(entry.name) + '</strong><div class="inv-meta">' + esc(amtText) + "</div></div>" +
            statusPill +
          "</div>"
        );
      }).join("");

      var pq = normalizeSearchText((state.partySearch || "").trim());
      var pickerHtml = allRecs.map(function (rec) {
        var checked = state.partyRecipeIds.indexOf(rec.id) !== -1;
        var hiddenAttr = (pq && normalizeSearchText(rec.name).indexOf(pq) === -1) ? ' style="display:none;"' : "";
        return (
          '<label class="menu-picker-item" data-party-item-name="' + esc(normalizeSearchText(rec.name)) + '"' + hiddenAttr + ">" +
            '<input type="checkbox" data-party-rid="' + esc(rec.id) + '" ' + (checked ? "checked" : "") + ">" +
            '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(rec.name) + "</span>" +
          "</label>"
        );
      }).join("");

      bodyHtml =
        '<div class="party-controls-grid">' +
          '<label class="field"><span>Misafir Sayısı (2–50): <strong id="partyGuestsVal">' + guests + '</strong></span><input id="partyGuestsInput" type="range" min="2" max="50" step="1" value="' + guests + '" style="accent-color:var(--accent);"></label>' +
          '<label class="field"><span>Etkinlik Süresi (1–6 saat): <strong id="partyHoursVal">' + hours + '</strong></span><input id="partyHoursInput" type="range" min="1" max="6" step="1" value="' + hours + '" style="accent-color:var(--accent);"></label>' +
        "</div>" +
        '<div class="party-kpi-strip">' +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + totalDrinks + '</span><span class="bar-stat-label">Tahmini Toplam Kokteyl</span></div>' +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + iceKg + ' kg</span><span class="bar-stat-label">Önerilen Buz</span></div>' +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + selectedRecs.length + '</span><span class="bar-stat-label">Seçili Tarif (' + perRecipe + '/adet)</span></div>' +
        "</div>" +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">' +
          '<h3 class="guide-section-title" style="margin:0;">Kokteyl Seçkisi (A → Z)</h3>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            (menuIds.length ? '<button id="btnPartyUseMenu" class="btn btn-sm" type="button">Menüdeki Tarifleri Yükle (' + menuIds.length + ")</button>" : "") +
            '<button id="btnPartyPushToMenu" class="btn btn-sm btn-primary" type="button"' + (selectedRecs.length === 0 ? " disabled" : "") + ">Seçilenleri Misafir Menüsü Yap →</button>" +
          "</div>" +
        "</div>" +
        '<div class="picker-search-wrap"><input id="partyRecipeSearch" class="search-input" type="search" placeholder="Kokteyl seçkisinde ara..." value="' + esc(state.partySearch || "") + '"></div>' +
        '<div class="party-recipe-picker">' + pickerHtml + "</div>" +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' +
          '<h3 class="guide-section-title" style="margin:0;">Toplam Malzeme İhtiyacı</h3>' +
          '<button id="btnPartyAddMissing" class="btn btn-primary btn-sm" type="button"' + (missingForShop.length === 0 ? " disabled" : "") + ">Eksikleri Alışveriş Listesine Ekle (" + missingForShop.length + ")</button>" +
        "</div>" +
        '<div class="party-ing-list">' +
          (ingRowsHtml || '<div class="empty-state">Hesaplamak için en az bir kokteyl seçin.</div>') +
        "</div>";
    }

    body.innerHTML = tabsHtml + bodyHtml;
    if (state.guideTab === "gintonic") {
      renderGuideGtResults();
    }

    body.querySelectorAll("[data-guide-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.guideTab = btn.getAttribute("data-guide-tab");
        renderGuidePage();
      });
    });

    body.querySelectorAll("details[data-wine-country]").forEach(function (det) {
      det.addEventListener("toggle", function () {
        state.openWineCountries[det.getAttribute("data-wine-country")] = det.open;
      });
    });

    var gtSearch = document.getElementById("guideGtSearch");
    if (gtSearch) {
      gtSearch.addEventListener("input", function (ev) {
        state.guideGtQuery = ev.target.value;
        renderGuideGtResults();
      });
    }

    body.querySelectorAll("[data-guide-shop-name]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        addToShoppingList(
          btn.getAttribute("data-guide-shop-key") || "",
          btn.getAttribute("data-guide-shop-name") || "",
          btn.getAttribute("data-guide-shop-cat") || ""
        );
      });
    });

    var pSearch = document.getElementById("partyRecipeSearch");
    if (pSearch) {
      pSearch.addEventListener("input", function () {
        var q = normalizeSearchText(pSearch.value.trim());
        state.partySearch = pSearch.value;
        body.querySelectorAll("[data-party-item-name]").forEach(function (lbl) {
          var nm = lbl.getAttribute("data-party-item-name") || "";
          lbl.style.display = (!q || nm.indexOf(q) !== -1) ? "" : "none";
        });
      });
    }

    var pGuests = document.getElementById("partyGuestsInput");
    if (pGuests) {
      pGuests.addEventListener("change", function () {
        state.partyGuests = Number(pGuests.value || 8);
        renderGuidePage();
      });
      pGuests.addEventListener("input", function () {
        var lbl = document.getElementById("partyGuestsVal");
        if (lbl) lbl.textContent = pGuests.value;
      });
    }
    var pHours = document.getElementById("partyHoursInput");
    if (pHours) {
      pHours.addEventListener("change", function () {
        state.partyHours = Number(pHours.value || 3);
        renderGuidePage();
      });
      pHours.addEventListener("input", function () {
        var lbl = document.getElementById("partyHoursVal");
        if (lbl) lbl.textContent = pHours.value;
      });
    }
    var pMenuBtn = document.getElementById("btnPartyUseMenu");
    if (pMenuBtn) {
      pMenuBtn.addEventListener("click", function () {
        var mIds = (state.bootstrap && state.bootstrap.menu && state.bootstrap.menu.recipe_ids) || [];
        if (mIds.length) {
          state.partyRecipeIds = mIds.slice();
          showToast("Menüdeki " + mIds.length + " tarif seçildi");
          renderGuidePage();
        }
      });
    }
    var pPushBtn = document.getElementById("btnPartyPushToMenu");
    if (pPushBtn) {
      pPushBtn.addEventListener("click", function () {
        var ids = (state.partyRecipeIds || []).slice();
        if (!ids.length) {
          showToast("Önce en az bir kokteyl seçin.");
          return;
        }
        var curMenu = (state.bootstrap && state.bootstrap.menu) || {};
        pPushBtn.disabled = true;
        apiFetch("./api/menu", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: curMenu.title || "Bu Akşamın Menüsü",
            subtitle: curMenu.subtitle || "",
            theme_style: curMenu.theme_style || "speakeasy",
            custom_guest_url: curMenu.custom_guest_url || "",
            ordering_enabled: curMenu.ordering_enabled !== false,
            recipe_ids: ids
          })
        }).then(function (res) {
          state.bootstrap.menu = res.menu;
          state.bootstrap.guest_menu_url = res.guest_menu_url;
          state.bootstrap.qr_svg = res.qr_svg;
          pPushBtn.disabled = false;
          showToast(ids.length + " kokteyl Misafir Menüsüne aktarıldı!");
          App.openMenuModal();
        }).catch(function (e) {
          pPushBtn.disabled = false;
          showToast(e.message);
        });
      });
    }
    body.querySelectorAll("[data-party-rid]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var rid = cb.getAttribute("data-party-rid");
        var list = Array.isArray(state.partyRecipeIds) ? state.partyRecipeIds.slice() : [];
        var idx = list.indexOf(rid);
        if (cb.checked && idx === -1) list.push(rid);
        if (!cb.checked && idx !== -1) list.splice(idx, 1);
        state.partyRecipeIds = list;
        renderGuidePage();
      });
    });
    var pAddMissing = document.getElementById("btnPartyAddMissing");
    if (pAddMissing) {
      pAddMissing.addEventListener("click", function () {
        var allRecs2 = (state.bootstrap && state.bootstrap.recipes) || [];
        var sel2 = allRecs2.filter(function (x) { return (state.partyRecipeIds || []).indexOf(x.id) !== -1; });
        var seen = {};
        var toAdd = [];
        sel2.forEach(function (rec) {
          (rec.ingredients || []).forEach(function (ing) {
            if (ing.optional || ing.in_stock) return;
            var k2 = String(ing.ingredient_key || ing.name || "").toLowerCase();
            if (!k2 || seen[k2] || isInShoppingList(ing.ingredient_key, ing.name)) return;
            seen[k2] = true;
            toAdd.push({ ingredient_key: ing.ingredient_key || "", name: ing.name || "" });
          });
        });
        if (!toAdd.length) return;
        pAddMissing.disabled = true;
        var chain = Promise.resolve();
        toAdd.forEach(function (item) {
          chain = chain.then(function () {
            return apiFetch("./api/shopping", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(item)
            });
          });
        });
        chain.then(function () {
          showToast(toAdd.length + " eksik malzeme alışveriş listesine eklendi");
          return App.loadBootstrap();
        }).catch(function (e) {
          pAddMissing.disabled = false;
          showToast(e.message);
        });
      });
    }
  }


  App.renderGuideGtResults = renderGuideGtResults;
  App.renderGuidePage = renderGuidePage;
})(window.BarOS = window.BarOS || {});
