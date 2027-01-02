/* BarOS — js/core.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var savedUnit = "ml";
  try {
    var su = localStorage.getItem("baros_unit");
    if (su === "ml" || su === "cl" || su === "br") savedUnit = su;
  } catch (e) {}

  var savedViewMode = "grid";
  try {
    var svm = localStorage.getItem("baros_view_mode");
    if (svm === "grid" || svm === "list") savedViewMode = svm;
  } catch (e) {}

  var savedHideAvoid = false;
  try {
    savedHideAvoid = localStorage.getItem("baros_hide_avoid") === "1";
  } catch (e) {}

  var savedLowSugar = false;
  try {
    savedLowSugar = localStorage.getItem("baros_low_sugar") === "1";
  } catch (e) {}

  var state = {
    page: "cocktails",
    tab: "makeable",
    hasInitializedTab: false,
    unit: savedUnit,
    viewMode: savedViewMode,
    hideAvoid: savedHideAvoid,
    lowSugar: savedLowSugar,
    showStockedSuggestions: false,
    shoppingSuggestOpen: null,
    hiddenModalTab: "recipes",
    search: "",
    tasteFilters: [],
    abvLevels: [],
    styleFilters: [],
    spiritFilters: [],
    sortBy: "alpha_asc",
    missingMode: "all",
    barSection: "spirits",
    barSearch: "",
    barStockedOnly: false,
    barStockedFirst: false,
    guideTab: "gintonic",
    guideGtQuery: "",
    openAccordions: {},
    openWineCountries: { "Türkiye": true },
    openWineSubsections: { "tr-local-grapes": true, "pair-mezeler": true, "pair-kebaplar": true },
    multiplier: 1,
    activeRecipeId: null,
    lastCocktailTab: "makeable",
    quickSetupStep: 1,
    quickSetupSelected: [],
    quickSetupSubs: [],
    quickSetupAvoids: [],
    quickSetupOwnerName: "",
    prepMode: false,
    prepChecked: {},
    wakeLock: null,
    partyGuests: 8,
    partyHours: 3,
    partyRecipeIds: null,
    partySearch: "",
    menuPickerSearch: "",
    bootstrap: null,
    knowledgePromise: null,
    modelsLoaded: false,
    aiHistory: [],
    aiBusy: false,
    aiImageData: null,
    aiImageMime: null,
    aiImagePreviewUrl: null,
    aiImageName: "",
    aiPendingVisionPrompt: "",
    pendingAiRecipes: [],
    pendingAiShopping: [],
    pendingAiStockUpdates: [],
    orders: [],
    shopping: [],
    knowledgeCache: null,
    dirty: { all: true, makeable: true, missing: true, bar: true },
    lastOrderPollAt: 0,
    searchTimer: null
  };

  var QUICK_SETUP_GROUPS = [
    {
      title: "Popüler Alkollü Şişeler",
      items: [
        { key: "votka", label: "Votka" },
        { key: "cin", label: "Cin" },
        { key: "tekila", label: "Tekila" },
        { key: "beyaz_rom", label: "Beyaz Rom" },
        { key: "koyu_rom", label: "Koyu Rom" },
        { key: "viski", label: "Viski" },
        { key: "raki", label: "Rakı" },
        { key: "aperol", label: "Aperol" },
        { key: "cointreau", label: "Cointreau" },
        { key: "limoncello", label: "Limoncello" },
        { key: "prosecco", label: "Prosecco" },
        { key: "bira", label: "Bira" }
      ]
    },
    {
      title: "Temel Mikser & Taze Malzemeler",
      items: [
        { key: "limon_suyu", label: "Limon" },
        { key: "tonik", label: "Tonik" },
        { key: "soda", label: "Soda" },
        { key: "seker_surubu", label: "Şeker Şurubu" },
        { key: "bal_surubu", label: "Bal Şurubu" },
        { key: "visne_suyu", label: "Vişne Suyu" },
        { key: "portakal_suyu", label: "Portakal Suyu" },
        { key: "ananas_suyu", label: "Ananas Suyu" },
        { key: "greyfurt_suyu", label: "Greyfurt Suyu" },
        { key: "kola", label: "Kola" },
        { key: "gazoz", label: "Limonlu Gazoz" },
        { key: "taze_nane", label: "Taze Nane" },
        { key: "buz", label: "Buz" }
      ]
    }
  ];

  var QUICK_SETUP_SUBSTITUTIONS = [
    {
      id: "sub-lime-lemon",
      from_key: "lime_suyu",
      from_name: "Lime Suyu",
      to_key: "limon_suyu",
      to_name: "Taze Limon Suyu",
      label: "İkame: Limon",
      note: "Misket limonu yerine taze sıkılmış limon suyu kullanılır."
    },
    {
      id: "sub-cranberry-cherry",
      from_key: "kizilcik_suyu",
      from_name: "Kızılcık (Cranberry) Suyu",
      to_key: "visne_suyu",
      to_name: "Vişne Suyu",
      label: "İkame: Vişne Suyu",
      note: "Vişne daha tatlı olduğundan gerekirse taze limon suyunu 0.5 cl artırın."
    },
    {
      id: "sub-pomegranate-cherry",
      from_key: "nar_suyu",
      from_name: "Nar Suyu / Grenadine",
      to_key: "visne_suyu",
      to_name: "Vişne Suyu",
      label: "İkame: Vişne Suyu",
      note: "Renk ve meyvemsi derinlik için nar suyu veya grenadine yerine vişne suyu."
    },
    {
      id: "sub-sugar-honey",
      from_key: "seker_surubu",
      from_name: "Şeker Şurubu",
      to_key: "bal_surubu",
      to_name: "Bal Şurubu",
      label: "İkame: Bal Şurubu",
      note: "Rafine şeker şurubu yerine 1:1 doğal bal şurubu kullanılır."
    },
    {
      id: "sub-sugar-agave",
      from_key: "seker_surubu",
      from_name: "Şeker Şurubu",
      to_key: "agave_surubu",
      to_name: "Agave Şurubu",
      label: "İkame: Agave",
      note: "Rafine şeker şurubu yerine doğal agave şurubu kullanılır."
    }
  ];

  var QUICK_SETUP_AVOIDS = [
    { ingredient_key: "campari", name: "Campari", reason: "Yoğun bitter tadı tercih edilmiyor" },
    { ingredient_key: "vermut", name: "Vermut", reason: "Okside şarap / bitkisel profil tercih edilmiyor" },
    { ingredient_key: "nar_suyu", name: "Nar Suyu", reason: "Tercih edilmiyor" },
    { ingredient_key: "raki", name: "Rakı / Anason", reason: "Anason aroması tercih edilmiyor" },
    { ingredient_key: "malibu", name: "Malibu / Hindistan Cevizi", reason: "Yoğun hindistan cevizi tadı tercih edilmiyor" },
    { ingredient_key: "yumurta_aki", name: "Yumurta Akı", reason: "Çiğ yumurta akı tercih edilmiyor" },
    { ingredient_key: "jalapeno", name: "Acı / Jalapeño", reason: "Acı tatlar tercih edilmiyor" },
    { ingredient_key: "kahlua", name: "Kahve Likörü", reason: "Kahve aroması tercih edilmiyor" }
  ];

  var BAR_SECTIONS = {
    spirits: {
      label: "İçkiler",
      trackMode: "level",
      categories: [
        "Votka", "Cin", "Tekila", "Rom", "Viski",
        "Likör & Aperatif", "Şarap (Kırmızı)", "Şarap (Beyaz)",
        "Şarap (Pembe / Roze)", "Köpüklü & Vermut", "Bitterler",
        "Rakı", "Bira", "Diğer"
      ]
    },
    beverages: {
      label: "İçecekler",
      trackMode: "count",
      categories: [
        "Meyve Suyu", "Gazoz", "Tonik", "Maden Suyu",
        "Soda", "Kola & Enerji", "Şurup", "Kahve & Çay", "Su / Buz"
      ]
    },
    other: {
      label: "Diğer Malzemeler",
      trackMode: "count",
      categories: [
        "Meyve", "Sebze", "Ot", "Baharat", "Sos & Süt Ürünleri"
      ]
    }
  };

  var STATUS_LIST = ["Dolu", "Yarım", "Dipte", "Bitti"];

  var ABV_LABELS = {
    none: "Alkolsüz (%0)",
    light: "Hafif (<%12)",
    medium: "Orta (%12–20)",
    strong: "Sert (>%20)"
  };

  var SPIRIT_LABELS = {
    votka: "Votka",
    cin: "Cin",
    tekila: "Tekila",
    viski: "Viski",
    rom: "Rom",
    raki: "Rakı",
    bira: "Bira",
    sarap: "Şarap",
    kopuklu: "Köpüklü / Prosecco",
    likor: "Likör & Aperatif",
    diger: "Konyak / Diğer",
    yuksek: "Yüksek Alkollü",
    alkolsuz: "Alkolsüz"
  };

  var SORT_LABELS = {
    alpha_asc: "Alfabetik (A → Z)",
    alpha_desc: "Alfabetik (Z → A)",
    popular: "Çok Tercih Edilen",
    abv_asc: "Alkol Oranı (Düşük → Yüksek)",
    abv_desc: "Alkol Oranı (Yüksek → Düşük)",
    default: "Varsayılan"
  };

  var LIQUEUR_KEYS = [
    "aperol", "campari", "becherovka", "limoncello",
    "cointreau", "jagermeister", "jager_cold_brew", "carkifelek_likoru",
    "blue_curacao", "kahlua", "amaro_nonino", "baileys",
    "seftali_likoru", "nane_likoru", "amaretto", "findik_likoru",
    "murver_cicegi_likoru", "ahududu_likoru", "kavun_likoru",
    "maraschino", "fernet_branca", "chartreuse", "vanilya_likoru",
    "damla_sakizi_likoru", "safari"
  ];

  var DRINK_EQUIVALENTS = {
    sarap: ["sarap", "kirmizi_sarap", "beyaz_sarap", "roze_sarap"],
    kirmizi_sarap: ["kirmizi_sarap", "sarap"],
    beyaz_sarap: ["beyaz_sarap", "sarap"],
    roze_sarap: ["roze_sarap", "sarap"],
    prosecco: ["prosecco", "sampanya", "cava", "kopuklu_sarap"],
    sampanya: ["sampanya", "prosecco", "cava", "kopuklu_sarap"],
    cava: ["cava", "prosecco", "sampanya", "kopuklu_sarap"],
    kopuklu_sarap: ["kopuklu_sarap", "prosecco", "sampanya", "cava"],
    lime_suyu: ["lime_suyu", "limon_suyu"],
    limon_suyu: ["limon_suyu", "lime_suyu"],
    kizilcik_suyu: ["kizilcik_suyu", "visne_suyu"],
    visne_suyu: ["visne_suyu", "kizilcik_suyu"],
    viski: ["viski", "bourbon", "rye_viski", "iskoc_viski"],
    bourbon: ["bourbon", "viski", "rye_viski"],
    rye_viski: ["rye_viski", "bourbon", "viski"],
    iskoc_viski: ["iskoc_viski", "viski"],
    rom: ["rom", "beyaz_rom", "koyu_rom", "altin_rom"],
    beyaz_rom: ["beyaz_rom", "rom"],
    koyu_rom: ["koyu_rom", "rom"]
  };

  var OVERLAY_IDS = [
    "filterModalOverlay",
    "profileModalOverlay",
    "recipeModalOverlay",
    "drinkDetailOverlay",
    "recipeEditorOverlay",
    "menuModalOverlay",
    "aiDrawerOverlay",
    "hiddenItemsOverlay"
  ];

  function _lang() {
    return typeof App.getLang === "function" ? App.getLang() : "tr";
  }

  function _tr(key, fallback, vars) {
    if (typeof App.t === "function") return App.t(key, vars);
    var out = fallback;
    if (vars && typeof out === "string") {
      Object.keys(vars).forEach(function (vk) {
        out = out.split("{" + vk + "}").join(String(vars[vk]));
      });
    }
    return out;
  }

  function compareTr(a, b) {
    var loc = _lang() === "en" ? "en" : "tr";
    return String(a == null ? "" : a).localeCompare(String(b == null ? "" : b), loc, { sensitivity: "base" });
  }

  function itemDisplayTitle(item) {
    var brand = ((item && item.brand) || "").trim();
    var rawName = ((item && item.name) || "").trim();
    var name = typeof App.invName === "function" ? App.invName(item) : rawName;
    if (brand && brand.toLowerCase() !== rawName.toLowerCase() && brand.toLowerCase() !== String(name || "").toLowerCase()) return brand;
    return name || brand;
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatAiText(str) {
    var safe = esc(str);
    safe = safe.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    safe = safe.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    return safe;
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
    var anyOpen = OVERLAY_IDS.some(function (id) {
      var el = document.getElementById(id);
      return el && !el.classList.contains("hidden");
    });
    document.body.classList.toggle("overlay-open", anyOpen);
    syncViewportVars();
  }

  function showToast(msg) {
    var el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () {
      el.classList.add("hidden");
    }, 3000);
  }

  function apiFetch(path, options) {
    return fetch(path, options).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var rawDetail = data && data.detail;
          var detail = rawDetail
            ? (typeof App.trApiError === "function" ? App.trApiError(rawDetail) : rawDetail)
            : _tr("reqError", "İstek hatası (" + res.status + ")", { status: res.status });
          var err = new Error(detail);
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function formatNumber(n) {
    var rounded = Math.round(n * 10) / 10;
    return rounded % 1 === 0 ? String(rounded) : rounded.toFixed(1);
  }

  function getHouseholdHint(amountCl, mult) {
    var totalMl = Number(amountCl || 0) * 10 * Number(mult || 1);
    if (totalMl <= 0) return "";
    if (totalMl >= 1 && totalMl <= 3.5) {
      var dashes = Math.max(1, Math.round(totalMl));
      return _tr("hhDash", "≈ " + dashes + " dash", { n: dashes });
    }
    if (Math.abs(totalMl - 5) <= 0.8) return _tr("hhTsp1", "≈ 1 tatlı kaşığı");
    if (Math.abs(totalMl - 10) <= 1.2) return _tr("hhTsp2", "≈ 2 tatlı kaşığı");
    if (Math.abs(totalMl - 15) <= 1.5) return _tr("hhTbsp1", "≈ 1 yemek kaşığı");
    if (Math.abs(totalMl - 20) <= 1.5) return _tr("hhTbsp13", "≈ 1.3 yemek kaşığı");
    if (Math.abs(totalMl - 30) <= 2.5) return _tr("hhLemon2Tbsp", "≈ 1 limon / 2 yk");
    if (Math.abs(totalMl - 45) <= 2.5) return _tr("hhTbsp3", "≈ 3 yemek kaşığı");
    return "";
  }

  function formatDashAmount(displayAmount, mult) {
    var raw = String(displayAmount || "").trim();
    if (!raw || !/dash/i.test(raw)) return "";
    var mRange = raw.match(/^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)\s*(dash(?:es)?)(.*)$/i);
    if (mRange) {
      var a = parseFloat(mRange[1].replace(",", ".")) * mult;
      var b = parseFloat(mRange[2].replace(",", ".")) * mult;
      return formatNumber(a) + "-" + formatNumber(b) + " dash" + (mRange[4] || "");
    }
    var mSingle = raw.match(/^(\d+(?:[.,]\d+)?)\s*(dash(?:es)?)(.*)$/i);
    if (mSingle) {
      var v = parseFloat(mSingle[1].replace(",", ".")) * mult;
      return formatNumber(v) + " dash" + (mSingle[3] || "");
    }
    return mult > 1 ? mult + "× " + raw : raw;
  }

  function formatIngredientAmount(ing, mult, unit, allIngredients) {
    var dashText = formatDashAmount(ing.display_amount, mult);
    if (dashText) return dashText;

    if (unit === "br") {
      if (ing.amount_cl > 0) {
        var liquids = (allIngredients || []).filter(function (x) {
          return !x.optional && Number(x.amount_cl || 0) >= 0.5;
        });
        var minCl = liquids.length
          ? Math.min.apply(null, liquids.map(function (x) { return Number(x.amount_cl); }))
          : 0;
        var scaledMl = ing.amount_cl * mult * 10;
        if (minCl > 0 && ing.amount_cl >= 0.5) {
          var ratio = Math.round((ing.amount_cl / minCl) * 2) / 2;
          return formatNumber(ratio) + " " + _tr("ratioUnit", "br") + " (" + formatNumber(scaledMl) + " ml)";
        }
        return formatNumber(scaledMl) + " ml";
      }
      if (ing.top_up_cl > 0) {
        return _tr("topUpCap", "Top up") + " (~" + formatNumber(ing.top_up_cl * mult * 10) + " ml)";
      }
      if (ing.display_amount) {
        return mult > 1 ? mult + "× " + ing.display_amount : ing.display_amount;
      }
      return "-";
    }
    if (ing.amount_cl > 0) {
      var val = ing.amount_cl * mult;
      if (unit === "ml") return formatNumber(val * 10) + " ml";
      return formatNumber(val) + " cl";
    }
    if (ing.top_up_cl > 0) {
      var top = ing.top_up_cl * mult;
      var tu = _tr("topUp", "top up");
      if (unit === "ml") return formatNumber(top * 10) + " ml (" + tu + ")";
      return formatNumber(top) + " cl (" + tu + ")";
    }
    if (ing.display_amount) {
      return mult > 1 ? mult + "× " + ing.display_amount : ing.display_amount;
    }
    return "-";
  }

  function formatAbv(val) {
    var v = Number(val || 0);
    if (v === 0) return _tr("abvNone", "Alkolsüz (%0)");
    var num = v % 1 === 0 ? String(v) : v.toFixed(1);
    return _lang() === "en" ? ("~" + num + "% ABV") : ("~%" + num + " ABV");
  }

  function isItemStocked(item) {
    if (!item) return false;
    if (item.track_mode === "count") return Number(item.quantity || 0) > 0;
    return item.status === "Dolu" || item.status === "Yarım" || item.status === "Dipte";
  }

  function getItemSection(item) {
    var cat = item.category || "";
    if (BAR_SECTIONS.spirits.categories.indexOf(cat) !== -1) return "spirits";
    if (BAR_SECTIONS.beverages.categories.indexOf(cat) !== -1) return "beverages";
    if (BAR_SECTIONS.other.categories.indexOf(cat) !== -1) return "other";
    return item.track_mode === "level" ? "spirits" : "other";
  }

  function isInShoppingList(ingredientKey, name) {
    var k = String(ingredientKey || "").trim().toLowerCase();
    var n = String(name || "").trim().toLowerCase();
    return (state.shopping || []).some(function (s) {
      if (s.checked) return false;
      if (k && s.ingredient_key && s.ingredient_key.toLowerCase() === k) return true;
      if (!k && n && s.name && s.name.toLowerCase() === n) return true;
      return false;
    });
  }

  function addToShoppingList(ingredientKey, name, category) {
    return apiFetch("./api/shopping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ingredient_key: ingredientKey || "",
        name: name || "",
        category: category || ""
      })
    }).then(function () {
      showToast(_tr("addedToShopping", name + " alışveriş listesine eklendi", { name: name }));
      return App.loadBootstrap();
    }).then(function () {
      if (state.activeRecipeId && !document.getElementById("recipeModalOverlay").classList.contains("hidden")) {
        var updated = (state.bootstrap.recipes || []).find(function (x) { return x.id === state.activeRecipeId; });
        if (updated) App.renderRecipeModal(updated);
      }
    }).catch(function (e) { showToast(e.message); });
  }

  function updateShoppingBadge() {
    var pending = (state.shopping || []).filter(function (s) { return !s.checked; }).length;
    ["shoppingBadge", "mobShoppingBadge"].forEach(function (bid) {
      var el = document.getElementById(bid);
      if (el) {
        el.textContent = String(pending);
        el.classList.toggle("zero", pending === 0);
      }
    });
    var meta = document.getElementById("shoppingPageMeta");
    if (meta) {
      meta.textContent = _tr(
        "shoppingMeta",
        pending + " alınacak · " + (state.shopping || []).length + " toplam",
        { pending: pending, total: (state.shopping || []).length }
      );
    }
  }


  function syncUnitUi() {
    document.querySelectorAll("[data-unit]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-unit") === state.unit);
    });
  }

  /* Theme */
  function initTheme() {
    var sel = document.getElementById("themeSelect");
    var saved = "auto";
    try { saved = localStorage.getItem("baros_theme") || "auto"; } catch (e) {}
    if (saved !== "auto" && saved !== "dark" && saved !== "light") saved = "auto";
    document.documentElement.setAttribute("data-theme", saved);
    if (sel) {
      sel.value = saved;
      sel.addEventListener("change", function () {
        document.documentElement.setAttribute("data-theme", sel.value);
        try { localStorage.setItem("baros_theme", sel.value); } catch (e) {}
      });
    }
  }


  function isItemLowStock(item) {
    if (!item) return false;
    if (item.track_mode === "count") {
      var q = Number(item.quantity || 0);
      var thr = Number(item.low_threshold != null ? item.low_threshold : 1);
      return q > 0 && q <= thr;
    }
    return item.status === "Dipte";
  }

  function getLowStockItems() {
    var inv = (state.bootstrap && state.bootstrap.inventory) || [];
    return inv.filter(isItemLowStock);
  }

  function addLowStockToShopping() {
    return apiFetch("./api/shopping/add-low-stock", { method: "POST" })
      .then(function (res) {
        var added = Number(res.added_count || 0);
        var skipped = Number(res.skipped_count || 0);
        if (added > 0) {
          var already = skipped > 0 ? _tr("lowStockAlreadyNote", " (" + skipped + " zaten listede)", { n: skipped }) : "";
          showToast(_tr("lowStockAdded", added + " dipte ürün alışveriş listesine eklendi", { n: added }) + already);
        } else if (Number(res.low_stock_total || 0) === 0) {
          showToast(_tr("lowStockNone", "Dipte veya azalan ürün bulunmuyor"));
        } else {
          showToast(_tr("lowStockAllInList", "Tüm dipte ürünler zaten alışveriş listesinde"));
        }
        return App.loadBootstrap();
      })
      .catch(function (e) { showToast(e.message); });
  }

  var REFINED_SWEET_KEYS = [
    "seker_surubu", "vanilya_surubu", "nar_surubu", "visne_surubu",
    "carkifelek_surubu", "pudra_sekeri", "esmer_seker", "kola",
    "gazoz", "sade_gazoz", "frambuazli_gazoz", "portakalli_gazoz",
    "mandalinali_gazoz", "cilekli_soda", "enerji_icecegi", "sweet_and_sour"
  ];

  function isRecipeLowSugar(recipe) {
    if (!recipe) return false;
    var sweetScore = Number((recipe.taste && recipe.taste.tatli) || 3);
    if (sweetScore > 2) return false;
    var ings = recipe.ingredients || [];
    return !ings.some(function (ing) {
      if (ing.optional) return false;
      return REFINED_SWEET_KEYS.indexOf(String(ing.ingredient_key || "").trim().toLowerCase()) !== -1;
    });
  }

  function normalizeSuggestionKey(key, name) {
    var k = String(key || "").trim().toLowerCase();
    if (k) return k;
    var n = String(name || "").trim().toLowerCase();
    return n ? ("name:" + n) : "";
  }

  function isRecipeHidden(id) {
    var ids = (state.bootstrap && state.bootstrap.profile && state.bootstrap.profile.hidden_recipe_ids) || [];
    return Boolean(id) && ids.indexOf(String(id)) !== -1;
  }

  function isInventoryHidden(id) {
    var ids = (state.bootstrap && state.bootstrap.profile && state.bootstrap.profile.hidden_inventory_ids) || [];
    return Boolean(id) && ids.indexOf(String(id)) !== -1;
  }

  function isSuggestionHidden(sugKey) {
    var keys = (state.bootstrap && state.bootstrap.profile && state.bootstrap.profile.hidden_suggestion_keys) || [];
    var k = String(sugKey || "").trim().toLowerCase();
    return Boolean(k) && keys.indexOf(k) !== -1;
  }

  function isIngredientAdequatelyStocked(key, name) {
    var inv = (state.bootstrap && state.bootstrap.inventory) || [];
    var k = String(key || "").trim().toLowerCase();
    var n = String(name || "").trim().toLowerCase();
    return inv.some(function (it) {
      if (isInventoryHidden(it.id)) return false;
      var ik = String(it.ingredient_key || "").trim().toLowerCase();
      var matched = false;
      if (k && ik === k) {
        matched = true;
      } else if (!k && n) {
        var b = String(it.brand || "").trim().toLowerCase();
        var nm = String(it.name || "").trim().toLowerCase();
        if ((b && (b === n || n.indexOf(b) !== -1 || b.indexOf(n) !== -1)) ||
            (nm && (nm === n || n.indexOf(nm) !== -1 || nm.indexOf(n) !== -1))) {
          matched = true;
        }
      }
      if (!matched) return false;
      if (it.track_mode === "count") {
        var q = Number(it.quantity || 0);
        var thr = Number(it.low_threshold != null ? it.low_threshold : 1);
        return q > thr;
      }
      return it.status === "Dolu" || it.status === "Yarım";
    });
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).catch(function () {
        return fallbackCopyText(text);
      });
    }
    return fallbackCopyText(text);
  }

  function fallbackCopyText(text) {
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-9999px";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error(_tr("copyFailed", "Panoya kopyalanamadı.")));
      } catch (err) {
        reject(err);
      }
    });
  }

  function normalizeSearchText(str) {
    return String(str || "")
      .toLocaleLowerCase("tr-TR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i");
  }

  App.state = state;
  App.QUICK_SETUP_GROUPS = QUICK_SETUP_GROUPS;
  App.QUICK_SETUP_SUBSTITUTIONS = QUICK_SETUP_SUBSTITUTIONS;
  App.QUICK_SETUP_AVOIDS = QUICK_SETUP_AVOIDS;
  App.BAR_SECTIONS = BAR_SECTIONS;
  App.STATUS_LIST = STATUS_LIST;
  App.ABV_LABELS = ABV_LABELS;
  App.SPIRIT_LABELS = SPIRIT_LABELS;
  App.SORT_LABELS = SORT_LABELS;
  App.LIQUEUR_KEYS = LIQUEUR_KEYS;
  App.DRINK_EQUIVALENTS = DRINK_EQUIVALENTS;
  App.OVERLAY_IDS = OVERLAY_IDS;
  App.compareTr = compareTr;
  App.itemDisplayTitle = itemDisplayTitle;
  App.esc = esc;
  App.formatAiText = formatAiText;
  App.syncViewportVars = syncViewportVars;
  App.initViewportSync = initViewportSync;
  App.updateOverlayScrollLock = updateOverlayScrollLock;
  App.showToast = showToast;
  App.apiFetch = apiFetch;
  App.formatNumber = formatNumber;
  App.getHouseholdHint = getHouseholdHint;
  App.formatIngredientAmount = formatIngredientAmount;
  App.formatAbv = formatAbv;
  App.isItemStocked = isItemStocked;
  App.isItemLowStock = isItemLowStock;
  App.getLowStockItems = getLowStockItems;
  App.addLowStockToShopping = addLowStockToShopping;
  App.getItemSection = getItemSection;
  App.isInShoppingList = isInShoppingList;
  App.addToShoppingList = addToShoppingList;
  App.updateShoppingBadge = updateShoppingBadge;
  App.syncUnitUi = syncUnitUi;
  App.REFINED_SWEET_KEYS = REFINED_SWEET_KEYS;
  App.isRecipeLowSugar = isRecipeLowSugar;
  App.normalizeSuggestionKey = normalizeSuggestionKey;
  App.normalizeSearchText = normalizeSearchText;
  App.isRecipeHidden = isRecipeHidden;
  App.isInventoryHidden = isInventoryHidden;
  App.isSuggestionHidden = isSuggestionHidden;
  App.isIngredientAdequatelyStocked = isIngredientAdequatelyStocked;
  App.copyTextToClipboard = copyTextToClipboard;
  App.initTheme = initTheme;
})(window.BarOS = window.BarOS || {});
