/* BarOS — Guest Menu Frontend (Editorial Sections, Filters, Live Order Tracking & Themes) */
(function () {
  "use strict";

  var ORDER_STORAGE_KEY = "baros_guest_orders";
  var LANG_STORAGE_KEY = "baros_menu_lang";
  var APP_LANG_KEY = "baros_lang";
  var ORDER_TTL_MS = 12 * 60 * 60 * 1000;

  var I18N = {
    tr: {
      docTitle: "BarOS — Akşam Menüsü",
      brand: "BarOS Menü",
      print: "Yazdır / PDF",
      printTitle: "Menüyü yazdır veya PDF kaydet",
      themeAuto: "Otomatik",
      themeDark: "Koyu",
      themeLight: "Açık",
      themeAria: "Tema seçimi",
      filterAria: "Menü filtresi",
      closeAria: "Kapat",
      kicker: "Kokteyl Seçkisi",
      defaultTitle: "Bu Akşamın Menüsü",
      defaultSubtitle: "Ev Barı Özel Kokteyl Seçkisi",
      loading: "Yükleniyor...",
      loadError: "Menü şu anda yüklenemiyor.",
      footer: "Taze sıkılmış narenciye ve seçili şişelerle hazırlanır · Keyifli akşamlar",
      filters: { all: "Tümü", light: "Hafif", eksi: "Ekşi", tatli: "Tatlı", anadolu: "Anadolu", mocktail: "Alkolsüz" },
      sections: {
        fresh: "Ferah Başlangıçlar & Spritz",
        signature: "Anadolu & İmza Seçkisi",
        classic: "Klasikler & Sert",
        mocktail: "Alkolsüz Seçkisi"
      },
      statuses: { pending: "Sırada", preparing: "Hazırlanıyor", done: "Hazır! ✓", cancelled: "İptal" },
      myOrders: "Siparişlerim",
      clear: "Temizle",
      emptyMenu: "Bu akşam için henüz kokteyl seçilmedi.",
      emptyFilter: "Bu filtreye uyan kokteyl bulunamadı.",
      orderBtn: "Sipariş Ver",
      orderModalTitle: "Sipariş Ver",
      guestNameLabel: "Adınız",
      guestNamePh: "Örn: Deniz",
      noteLabel: "Kısa not (opsiyonel)",
      notePh: "Örn: Az buz, ekstra limon...",
      cancel: "Vazgeç",
      submitOrder: "Barmene İlet",
      nameRequired: "Lütfen adınızı yazın.",
      orderSent: "Siparişiniz barmene iletildi!",
      orderFailed: "Sipariş iletilemedi.",
      connError: "Bağlantı hatası, tekrar deneyin.",
      zeroProof: "Alkolsüz (%0)",
      garnishPrefix: "Garnitür: ",
      queueFull: function (c, m) {
        return "Barmen şu an biraz yoğun (" + c + " / " + m + " aktif sipariş). Kısa süre sonra yeniden deneyebilirsiniz.";
      },
      catMap: {},
      styleMap: {},
      tagMap: {}
    },
    en: {
      docTitle: "BarOS — Evening Menu",
      brand: "BarOS Menu",
      print: "Print / PDF",
      printTitle: "Print menu or save as PDF",
      themeAuto: "Auto",
      themeDark: "Dark",
      themeLight: "Light",
      themeAria: "Theme selection",
      filterAria: "Menu filter",
      closeAria: "Close",
      kicker: "Cocktail Selection",
      defaultTitle: "Tonight's Menu",
      defaultSubtitle: "Curated Home Bar Cocktail Selection",
      loading: "Loading...",
      loadError: "Menu is currently unavailable.",
      footer: "Crafted with fresh citrus and selected bottles · Enjoy your evening",
      filters: { all: "All", light: "Light", eksi: "Sour", tatli: "Sweet", anadolu: "Anatolian", mocktail: "Zero-Proof" },
      sections: {
        fresh: "Fresh Starters & Spritz",
        signature: "Anatolian & Signature Selection",
        classic: "Classics & Spirit-Forward",
        mocktail: "Zero-Proof Selection"
      },
      statuses: { pending: "Queued", preparing: "Preparing", done: "Ready! ✓", cancelled: "Cancelled" },
      myOrders: "My Orders",
      clear: "Clear",
      emptyMenu: "No cocktails have been selected for tonight yet.",
      emptyFilter: "No cocktails match this filter.",
      orderBtn: "Order",
      orderModalTitle: "Place Order",
      guestNameLabel: "Your Name",
      guestNamePh: "e.g. Alex",
      noteLabel: "Short note (optional)",
      notePh: "e.g. Light ice, extra lemon...",
      cancel: "Cancel",
      submitOrder: "Send to Bartender",
      nameRequired: "Please enter your name.",
      orderSent: "Your order has been sent to the bartender!",
      orderFailed: "Could not send your order.",
      connError: "Connection error, please try again.",
      zeroProof: "Non-Alcoholic (0%)",
      garnishPrefix: "Garnish: ",
      queueFull: function (c, m) {
        return "The bartender is currently busy (" + c + " / " + m + " active orders). Please try again shortly.";
      },
      catMap: {
        "Cin": "Gin",
        "Votka": "Vodka",
        "Tekila": "Tequila",
        "Viski": "Whiskey",
        "Rom": "Rum",
        "Rakı": "Rakı",
        "Bira": "Beer",
        "Köpüklü": "Sparkling",
        "Prosecco": "Sparkling",
        "Şarap": "Wine",
        "Şarap (Kırmızı)": "Red Wine",
        "Şarap (Beyaz)": "White Wine",
        "Şarap (Pembe / Roze)": "Rosé Wine",
        "Karışık": "Multi-Spirit",
        "Likör & Aperatif": "Liqueur & Aperitif",
        "Alkolsüz": "Zero-Proof",
        "Yüksek Alkollü": "High-Proof",
        "Diğer": "Other",
        "Özel": "Custom"
      },
      brandMap: {
        "Türk Kahvesi": "Turkish Coffee",
        "Vişne Suyu": "Sour Cherry Juice",
        "Limon": "Fresh Lemon",
        "Taze Limon": "Fresh Lemon",
        "Portakal Suyu": "Orange Juice",
        "Ananas Suyu": "Pineapple Juice",
        "Greyfurt Suyu": "Grapefruit Juice",
        "Sade Soda": "Soda Water",
        "Tonik": "Tonic Water",
        "Taze Nane": "Fresh Mint",
        "Buz": "Ice",
        "Kola": "Cola",
        "Şeker Şurubu (1:1)": "Simple Syrup",
        "Bal Şurubu (1:1)": "Honey Syrup",
        "Agave Şurubu": "Agave Syrup"
      },
      styleMap: {
        "Klasik": "Classic",
        "İmza": "Signature",
        "Deneysel": "Experimental"
      },
      tagMap: {
        "Ferah": "Fresh",
        "Ekşi": "Sour",
        "Tatlı": "Sweet",
        "Tropikal": "Tropical",
        "Baharatlı": "Spiced",
        "Acı/Bitter": "Bitter",
        "Sert": "Strong",
        "Anadolu": "Anatolian"
      }
    }
  };

  var BUILT_IN_TITLE_EN = {
    "Bu Akşamın Menüsü": "Tonight's Menu",
    "Yaz Balkonu Seçkisi": "Summer Terrace Selection",
    "Anadolu & Ege Seçkisi": "Anatolian & Aegean Selection",
    "Klasikler": "Classics",
    "Speakeasy Klasikleri": "Classics",
    "Kış Akşamı Menüsü": "Winter Evening Menu",
    "Alkolsüz Kokteyl Menüsü": "Zero-Proof Cocktail Menu"
  };

  var BUILT_IN_SUBTITLE_EN = {
    "Ev Barı Özel Kokteyl Seçkisi": "Curated Home Bar Cocktail Selection",
    "Ferah, narenciyeli ve hafif yaz akşamı kokteylleri": "Crisp, citrus-forward & light summer evening cocktails",
    "Rakı, mastika, satsuma ve Ege dokunuşlu imza kokteyller": "Signature cocktails with rakı, mastiha, satsuma & Aegean botanicals",
    "Zamansız klasikler ve dengeli akşam kokteylleri": "Timeless classics and spirit-forward evening cocktails",
    "Baharatlı, kahveli ve sıcak karakterli seçki": "Spiced, coffee-forward & warming cocktail selection",
    "%0 ABV · Doğal narenciye, taze otlar ve botanik dokunuşlar": "0% ABV · Fresh citrus, garden herbs & botanical notes"
  };

  function detectInitialLang() {
    try {
      var params = new URLSearchParams(window.location.search || "");
      var ql = (params.get("lang") || "").toLowerCase();
      if (ql === "en" || ql === "tr") return ql;
    } catch (e) {}
    try {
      var saved = localStorage.getItem(APP_LANG_KEY) || localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === "en" || saved === "tr") return saved;
    } catch (e) {}
    return "tr";
  }

  var state = {
    lang: detectInitialLang(),
    menu: null,
    filter: "all",
    trackedOrders: [],
    pollTimer: null
  };

  function t() {
    return I18N[state.lang] || I18N.tr;
  }

  function trCat(val) {
    var d = t().catMap;
    return (d && d[val]) || val;
  }

  function trBrand(val) {
    var d = t().brandMap;
    return (d && d[val]) || val;
  }

  function trStyle(val) {
    var d = t().styleMap;
    return (d && d[val]) || val;
  }

  function trTag(val) {
    var d = t().tagMap;
    return (d && d[val]) || val;
  }

  var FILTER_IDS = ["all", "light", "eksi", "tatli", "anadolu", "mocktail"];
  var SECTION_IDS = ["fresh", "signature", "classic", "mocktail"];

  var STATUS_CLS = {
    pending: "pill-warn",
    preparing: "pill-sub",
    done: "pill-ok",
    cancelled: "pill-danger"
  };

  function applyStaticLang() {
    var dict = t();
    document.documentElement.setAttribute("lang", state.lang);
    document.title = dict.docTitle;
    var el;
    el = document.getElementById("menuBrandLabel"); if (el) el.textContent = dict.brand;
    el = document.getElementById("btnPrintMenu");
    if (el) { el.textContent = dict.print; el.setAttribute("title", dict.printTitle); }
    var sel = document.getElementById("menuThemeSelect");
    if (sel) {
      sel.setAttribute("aria-label", dict.themeAria);
      if (sel.options.length >= 3) {
        sel.options[0].textContent = dict.themeAuto;
        sel.options[1].textContent = dict.themeDark;
        sel.options[2].textContent = dict.themeLight;
      }
    }
    el = document.getElementById("guestFilterBar"); if (el) el.setAttribute("aria-label", dict.filterAria);
    el = document.getElementById("btnCloseOrderModal"); if (el) el.setAttribute("aria-label", dict.closeAria);
    el = document.getElementById("menuKicker"); if (el) el.textContent = dict.kicker;
    el = document.getElementById("menuFooterText"); if (el) el.textContent = dict.footer;
    el = document.getElementById("orderModalTitle"); if (el) el.textContent = dict.orderModalTitle;
    el = document.getElementById("orderGuestNameLabel"); if (el) el.textContent = dict.guestNameLabel;
    el = document.getElementById("orderGuestName"); if (el) el.setAttribute("placeholder", dict.guestNamePh);
    el = document.getElementById("orderNoteLabel"); if (el) el.textContent = dict.noteLabel;
    el = document.getElementById("orderNote"); if (el) el.setAttribute("placeholder", dict.notePh);
    el = document.getElementById("btnCancelOrder"); if (el) el.textContent = dict.cancel;
    el = document.getElementById("btnSubmitOrder"); if (el) el.textContent = dict.submitOrder;
    document.querySelectorAll("[data-menu-lang]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-menu-lang") === state.lang);
    });
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    var el = document.getElementById("menuToast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () {
      el.classList.add("hidden");
    }, 3000);
  }

  function initTheme() {
    var sel = document.getElementById("menuThemeSelect");
    var saved = "auto";
    try {
      saved = localStorage.getItem("baros_theme") || "auto";
    } catch (e) {}
    if (saved !== "auto" && saved !== "dark" && saved !== "light") saved = "auto";
    sel.value = saved;
    document.documentElement.setAttribute("data-theme", saved);
    sel.addEventListener("change", function () {
      var val = sel.value;
      document.documentElement.setAttribute("data-theme", val);
      try {
        localStorage.setItem("baros_theme", val);
      } catch (e) {}
    });
  }

  function loadTrackedOrders() {
    var now = Date.now();
    try {
      var raw = localStorage.getItem(ORDER_STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      state.trackedOrders = parsed.filter(function (o) {
        if (!o || !o.id) return false;
        var ts = o.created_at ? Date.parse(o.created_at) : now;
        if (isNaN(ts)) ts = now;
        return (now - ts) < ORDER_TTL_MS;
      }).slice(0, 10);
    } catch (e) {
      state.trackedOrders = [];
    }
  }

  function saveTrackedOrders() {
    try {
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(state.trackedOrders.slice(0, 10)));
    } catch (e) {}
  }

  function renderOrderTracker() {
    var box = document.getElementById("guestOrderTracker");
    if (!box) return;
    if (!state.trackedOrders.length) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    var dict = t();
    box.hidden = false;
    var rowsHtml = state.trackedOrders.map(function (o) {
      var label = dict.statuses[o.status] || o.status || dict.statuses.pending;
      var cls = STATUS_CLS[o.status] || "pill-warn";
      var timeStr = "";
      if (o.created_at) {
        try {
          timeStr = new Date(o.created_at).toLocaleTimeString(state.lang === "en" ? "en-GB" : "tr-TR", { hour: "2-digit", minute: "2-digit" });
        } catch (e) {}
      }
      return (
        '<div class="guest-tracker-row">' +
          '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
            '<strong>' + esc(o.recipe_name || "Cocktail") + "</strong>" +
            (timeStr ? ' <span class="inv-meta">' + esc(timeStr) + "</span>" : "") +
          "</span>" +
          '<span class="pill ' + cls + '">' + esc(label) + "</span>" +
        "</div>"
      );
    }).join("");

    box.innerHTML =
      '<div class="guest-tracker-head">' +
        '<span>' + esc(dict.myOrders) + " (" + state.trackedOrders.length + ")</span>" +
        '<button id="btnClearTrackedOrders" class="btn btn-sm" type="button">' + esc(dict.clear) + "</button>" +
      "</div>" +
      rowsHtml;

    var clearBtn = document.getElementById("btnClearTrackedOrders");
    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        state.trackedOrders = [];
        saveTrackedOrders();
        renderOrderTracker();
      });
    }
  }

  function hasActiveTrackedOrders() {
    return state.trackedOrders.some(function (o) {
      return o.status === "pending" || o.status === "preparing";
    });
  }

  function pollOrderStatuses() {
    if (!state.trackedOrders.length) return;
    var ids = state.trackedOrders.map(function (o) { return o.id; }).slice(0, 10).join(",");
    fetch("./api/orders/status?ids=" + encodeURIComponent(ids))
      .then(function (r) {
        if (!r.ok) return null;
        return r.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.orders)) return;
        var byId = {};
        data.orders.forEach(function (srv) {
          if (srv && srv.id) byId[srv.id] = srv;
        });
        var changed = false;
        var now = Date.now();
        var nextList = [];
        state.trackedOrders.forEach(function (local) {
          var srv = byId[local.id];
          if (srv) {
            if (local.status !== srv.status || local.recipe_name !== srv.recipe_name) {
              changed = true;
            }
            nextList.push({
              id: local.id,
              recipe_name: srv.recipe_name || local.recipe_name,
              status: srv.status || local.status,
              created_at: srv.created_at || local.created_at
            });
          } else {
            var ts = local.created_at ? Date.parse(local.created_at) : now;
            if (!isNaN(ts) && (now - ts) < ORDER_TTL_MS && (local.status === "done" || local.status === "cancelled")) {
              nextList.push(local);
            } else if (!isNaN(ts) && (now - ts) < 60 * 1000) {
              nextList.push(local);
            } else {
              changed = true;
            }
          }
        });
        if (changed) {
          state.trackedOrders = nextList;
          saveTrackedOrders();
          renderOrderTracker();
        }
      })
      .catch(function () {});
  }

  function ensurePolling() {
    if (state.pollTimer) return;
    state.pollTimer = setInterval(function () {
      if (document.visibilityState === "visible" && hasActiveTrackedOrders()) {
        pollOrderStatuses();
      }
    }, 10000);
  }

  function matchesGuestFilter(item, filterId) {
    var abv = Number(item.estimated_abv || 0);
    var tags = item.tags || [];
    if (filterId === "all") return true;
    if (filterId === "light") return abv > 0 && abv < 12;
    if (filterId === "eksi") return tags.indexOf("Ekşi") !== -1;
    if (filterId === "tatli") return tags.indexOf("Tatlı") !== -1;
    if (filterId === "anadolu") return tags.indexOf("Anadolu") !== -1;
    if (filterId === "mocktail") return abv === 0 || item.category === "Alkolsüz";
    return true;
  }

  function classifyMenuSection(item) {
    var abv = Number(item.estimated_abv || 0);
    var tags = item.tags || [];
    if (abv === 0 || item.category === "Alkolsüz") return "mocktail";
    if (tags.indexOf("Anadolu") !== -1 || item.style === "İmza" || item.style === "Deneysel") return "signature";
    if (abv < 12 || tags.indexOf("Ferah") !== -1 || item.category === "Köpüklü") return "fresh";
    return "classic";
  }

  function renderFilterBar(items) {
    var bar = document.getElementById("guestFilterBar");
    if (!bar) return;
    if (!items || !items.length) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }
    var dict = t();
    var visibleIds = FILTER_IDS.filter(function (fid) {
      if (fid === "all") return true;
      return items.some(function (it) { return matchesGuestFilter(it, fid); });
    });
    if (visibleIds.length < 2) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }
    if (visibleIds.indexOf(state.filter) === -1) {
      state.filter = "all";
    }
    bar.hidden = false;
    bar.innerHTML = visibleIds.map(function (fid) {
      var active = state.filter === fid;
      return (
        '<button type="button" class="chip btn-sm ' + (active ? "active" : "") + '" data-guest-filter="' + esc(fid) + '" aria-pressed="' + (active ? "true" : "false") + '">' +
          esc(dict.filters[fid] || fid) +
        "</button>"
      );
    }).join("");

    bar.querySelectorAll("[data-guest-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.filter = btn.getAttribute("data-guest-filter") || "all";
        if (state.menu) renderMenuItems(state.menu);
      });
    });
  }

  function renderEntryHtml(item, idx, data) {
    var dict = t();
    var num = (idx + 1 < 10 ? "0" : "") + (idx + 1);
    var brands = Array.isArray(item.brand_summary) && item.brand_summary.length
      ? item.brand_summary.map(function (b) { return esc(trBrand(b)); }).join(" · ")
      : "";
    var tags = (item.tags || []).slice(0, 3).map(function (tg) {
      return '<span class="pill">' + esc(trTag(tg)) + "</span>";
    }).join("");
    var warnings = (item.avoid_warnings || []).map(function (w) {
      var lbl = (state.lang === "en" && w.label === "Ev sahibi sevmiyor") ? "Host avoids" : w.label;
      return '<span class="pill pill-danger">⚠ ' + esc(lbl) + " (" + esc(w.ingredient_name) + ")</span>";
    }).join("");
    var abvVal = Number(item.estimated_abv || 0);
    var abvLabel = abvVal === 0 ? dict.zeroProof : "~" + abvVal.toFixed(abvVal % 1 === 0 ? 0 : 1) + "% ABV";
    if (state.lang === "tr" && abvVal > 0) abvLabel = "~%" + abvVal.toFixed(abvVal % 1 === 0 ? 0 : 1) + " ABV";
    var orderBtn = data.ordering_enabled
      ? '<button class="btn btn-primary btn-sm" type="button" data-order-id="' + esc(item.id) + '" ' + (data.orders_full ? "disabled" : "") + ">" + esc(dict.orderBtn) + "</button>"
      : "";
    var extraMeta = [];
    if (item.garnish) extraMeta.push(esc(dict.garnishPrefix) + esc(item.garnish));
    if (item.pairing) extraMeta.push(esc(item.pairing));

    return (
      '<article class="menu-entry">' +
        '<div class="menu-entry-art">' + window.BarOSVisuals.renderCocktailVisual(item) + "</div>" +
        '<div style="min-width:0;">' +
          '<div class="menu-entry-num">NO. ' + num + " · " + esc(trCat(item.category)) + (item.style ? " · " + esc(trStyle(item.style)) : "") + "</div>" +
          '<h2 class="menu-entry-title">' + esc(item.name) + "</h2>" +
          (brands ? '<div class="menu-entry-brands">' + brands + "</div>" : "") +
          '<p class="menu-entry-desc">' + esc(item.description) + "</p>" +
          (item.story ? '<p class="menu-entry-story">' + esc(item.story) + "</p>" : "") +
          (extraMeta.length ? '<div class="menu-entry-brands" style="margin-bottom:6px;">' + extraMeta.join(" · ") + "</div>" : "") +
          (warnings ? '<div class="card-badges" style="margin-bottom:6px;">' + warnings + "</div>" : "") +
          '<div class="menu-entry-foot">' +
            '<div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">' +
              '<span class="pill ' + (abvVal < 12 ? "pill-ok" : "") + '">' + esc(abvLabel) + "</span>" +
              tags +
            "</div>" +
            orderBtn +
          "</div>" +
        "</div>" +
      "</article>"
    );
  }

  function compareTrAlpha(a, b) {
    var loc = state.lang === "en" ? "en" : "tr";
    return String((a && a.name) || "").localeCompare(String((b && b.name) || ""), loc, { sensitivity: "base" });
  }

  function renderMenuItems(data) {
    var dict = t();
    renderFilterBar(data.items || []);
    var list = document.getElementById("guestMenuList");
    var allItems = (data.items || []).slice().sort(compareTrAlpha);
    if (!allItems.length) {
      list.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">' + esc(dict.emptyMenu) + "</div>";
      return;
    }

    var filtered = allItems.filter(function (it) {
      return matchesGuestFilter(it, state.filter);
    });
    if (!filtered.length) {
      list.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">' + esc(dict.emptyFilter) + "</div>";
      return;
    }

    var html = "";
    if (state.filter === "all") {
      var grouped = { fresh: [], signature: [], classic: [], mocktail: [] };
      filtered.forEach(function (it) {
        grouped[classifyMenuSection(it)].push(it);
      });
      var nonEmptyIds = SECTION_IDS.filter(function (sid) {
        return grouped[sid].length > 0;
      });
      if (nonEmptyIds.length >= 2) {
        var counter = 0;
        nonEmptyIds.forEach(function (sid) {
          grouped[sid].sort(compareTrAlpha);
          html += '<div class="menu-section-heading">' + esc(dict.sections[sid] || sid) + "</div>";
          grouped[sid].forEach(function (it) {
            html += renderEntryHtml(it, counter++, data);
          });
        });
      } else {
        html = filtered.map(function (it, idx) { return renderEntryHtml(it, idx, data); }).join("");
      }
    } else {
      html = filtered.map(function (it, idx) { return renderEntryHtml(it, idx, data); }).join("");
    }

    list.innerHTML = html;

    list.querySelectorAll("[data-order-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openOrderModal(btn.getAttribute("data-order-id"));
      });
    });
  }

  var VALID_MENU_THEMES = {
    speakeasy: "speakeasy",
    paper: "paper",
    coastal: "coastal",
    mediterranean: "coastal",
    summer: "summer",
    winter: "winter",
    minimal: "minimal"
  };

  function renderMenu(data) {
    state.menu = data;
    var dict = t();
    var frame = document.getElementById("menuFrame");
    if (frame) {
      var rawTheme = String(data.theme_style || "speakeasy").toLowerCase();
      var themeStyle = VALID_MENU_THEMES[rawTheme] || "speakeasy";
      frame.setAttribute("data-menu-theme", themeStyle);
    }

    var rawTitle = (data.title || "").trim() || I18N.tr.defaultTitle;
    var rawSub = (data.subtitle || "").trim();
    var titleText = rawTitle;
    var subText = rawSub;
    if (state.lang === "en") {
      titleText = (data.title_en || "").trim() || BUILT_IN_TITLE_EN[rawTitle] || rawTitle || I18N.en.defaultTitle;
      subText = (data.subtitle_en || "").trim() || BUILT_IN_SUBTITLE_EN[rawSub] || rawSub;
    }
    document.getElementById("guestMenuTitle").textContent = titleText;
    document.getElementById("guestMenuSubtitle").textContent = subText;

    var notice = document.getElementById("menuQueueNotice");
    if (data.ordering_enabled && data.orders_full) {
      notice.hidden = false;
      notice.textContent = dict.queueFull(data.active_order_count, data.max_active_orders);
    } else {
      notice.hidden = true;
      notice.textContent = "";
    }

    renderMenuItems(data);
  }

  function syncViewportVars() {
    var root = document.documentElement;
    var vv = window.visualViewport;
    var vpTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
    var vpHeight = vv ? Math.round(vv.height) : (window.innerHeight || 0);
    var bottomPad = 0;

    try {
      if (window !== window.parent && window.frameElement && window.parent) {
        var rect = window.frameElement.getBoundingClientRect();
        var pvv = window.parent.visualViewport;
        var parentTop = pvv ? pvv.offsetTop : 0;
        var parentBottom = pvv ? (pvv.offsetTop + pvv.height) : window.parent.innerHeight;
        var visTopInParent = Math.max(rect.top, parentTop);
        var visBottomInParent = Math.min(rect.bottom, parentBottom);
        var visH = visBottomInParent - visTopInParent;
        var docH = window.innerHeight || root.clientHeight || visH;
        if (visH >= 200) {
          vpTop = Math.max(0, Math.round(visTopInParent - rect.top));
          vpHeight = Math.max(200, Math.round(Math.min(docH, visH)));
          if (vpTop + vpHeight > docH && docH >= 200) {
            vpHeight = Math.max(200, Math.round(docH - vpTop));
          }
        }
        bottomPad = Math.max(0, Math.min(260, Math.round(rect.bottom - parentBottom)));
      }
    } catch (e) {}

    if (vpHeight >= 200) {
      root.style.setProperty("--baros-vp-top", vpTop + "px");
      root.style.setProperty("--baros-vp-height", vpHeight + "px");
    }
    root.style.setProperty("--baros-bottom-pad", bottomPad + "px");
  }

  function initViewportSync() {
    syncViewportVars();
    window.addEventListener("resize", syncViewportVars, { passive: true });
    window.addEventListener("orientationchange", syncViewportVars, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", syncViewportVars, { passive: true });
      window.visualViewport.addEventListener("scroll", syncViewportVars, { passive: true });
    }
    document.addEventListener("focusin", function () {
      syncViewportVars();
      setTimeout(syncViewportVars, 200);
    });
    try {
      if (window !== window.parent && window.parent) {
        window.parent.addEventListener("resize", syncViewportVars, { passive: true });
        window.parent.addEventListener("scroll", syncViewportVars, { passive: true, capture: true });
        if (window.parent.visualViewport) {
          window.parent.visualViewport.addEventListener("resize", syncViewportVars, { passive: true });
          window.parent.visualViewport.addEventListener("scroll", syncViewportVars, { passive: true });
        }
      }
    } catch (e) {}
  }

  function updateOverlayScrollLock() {
    var el = document.getElementById("orderModalOverlay");
    document.body.classList.toggle("overlay-open", Boolean(el && !el.classList.contains("hidden")));
    syncViewportVars();
  }

  function openOrderModal(recipeId) {
    if (!state.menu) return;
    var item = state.menu.items.find(function (x) { return x.id === recipeId; });
    if (!item) return;
    document.getElementById("orderRecipeId").value = item.id;
    document.getElementById("orderModalDrink").textContent = item.name;
    try {
      var savedName = localStorage.getItem("baros_guest_name") || "";
      if (savedName) document.getElementById("orderGuestName").value = savedName;
    } catch (e) {}
    document.getElementById("orderNote").value = "";
    document.getElementById("orderModalOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  function closeOrderModal() {
    document.getElementById("orderModalOverlay").classList.add("hidden");
    updateOverlayScrollLock();
  }

  function loadMenu() {
    fetch("./api/menu?lang=" + encodeURIComponent(state.lang), { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error(t().loadError);
        return r.json();
      })
      .then(renderMenu)
      .catch(function () {
        document.getElementById("guestMenuSubtitle").textContent = t().loadError;
      });
  }

  function bindEvents() {
    document.querySelectorAll("[data-menu-lang]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextLang = btn.getAttribute("data-menu-lang") === "en" ? "en" : "tr";
        if (nextLang === state.lang) return;
        state.lang = nextLang;
        try {
          localStorage.setItem(LANG_STORAGE_KEY, nextLang);
          localStorage.setItem(APP_LANG_KEY, nextLang);
        } catch (e) {}
        applyStaticLang();
        renderOrderTracker();
        if (state.menu) renderMenu(state.menu);
        loadMenu();
      });
    });

    var printBtn = document.getElementById("btnPrintMenu");
    if (printBtn) {
      printBtn.addEventListener("click", function () {
        window.print();
      });
    }

    document.getElementById("btnCloseOrderModal").addEventListener("click", closeOrderModal);
    document.getElementById("btnCancelOrder").addEventListener("click", closeOrderModal);
    document.getElementById("orderModalOverlay").addEventListener("click", function (ev) {
      if (ev.target === this) closeOrderModal();
    });

    document.getElementById("orderForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var dict = t();
      var recipeId = document.getElementById("orderRecipeId").value;
      var guestName = document.getElementById("orderGuestName").value.trim();
      var note = document.getElementById("orderNote").value.trim();
      if (!guestName) {
        showToast(dict.nameRequired);
        return;
      }
      var submitBtn = document.getElementById("btnSubmitOrder");
      submitBtn.disabled = true;

      fetch("./api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipe_id: recipeId,
          guest_name: guestName,
          note: note
        })
      })
        .then(function (r) {
          return r.json().then(function (body) {
            return { ok: r.ok, body: body };
          });
        })
        .then(function (res) {
          submitBtn.disabled = false;
          if (!res.ok) {
            showToast(res.body.detail || dict.orderFailed);
            return;
          }
          try {
            localStorage.setItem("baros_guest_name", guestName);
          } catch (e) {}
          if (res.body && res.body.id) {
            state.trackedOrders.unshift({
              id: res.body.id,
              recipe_name: res.body.recipe_name || "",
              status: res.body.status || "pending",
              created_at: res.body.created_at || new Date().toISOString()
            });
            state.trackedOrders = state.trackedOrders.slice(0, 10);
            saveTrackedOrders();
            renderOrderTracker();
            ensurePolling();
          }
          closeOrderModal();
          showToast(dict.orderSent);
          loadMenu();
        })
        .catch(function () {
          submitBtn.disabled = false;
          showToast(dict.connError);
        });
    });
  }

  initTheme();
  applyStaticLang();
  initViewportSync();
  loadTrackedOrders();
  renderOrderTracker();
  ensurePolling();
  bindEvents();
  loadMenu();
  if (state.trackedOrders.length) {
    pollOrderStatuses();
  }
})();
