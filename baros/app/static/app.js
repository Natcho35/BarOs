/* BarOS — Main Admin Interface (Strictly Relative Ingress-Safe Paths) */
(function () {
  "use strict";

  var savedUnit = "ml";
  try {
    var su = localStorage.getItem("baros_unit");
    if (su === "ml" || su === "cl") savedUnit = su;
  } catch (e) {}

  var state = {
    page: "cocktails",
    tab: "makeable",
    hasInitializedTab: false,
    unit: savedUnit,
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
    multiplier: 1,
    activeRecipeId: null,
    lastCocktailTab: "makeable",
    quickSetupSelected: [],
    prepMode: false,
    prepChecked: {},
    wakeLock: null,
    partyGuests: 8,
    partyHours: 3,
    partyRecipeIds: null,
    partySearch: "",
    menuPickerSearch: "",
    bootstrap: null,
    modelsLoaded: false,
    aiHistory: [],
    aiBusy: false,
    pendingAiRecipes: [],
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
    "damla_sakizi_likoru"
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
    "aiDrawerOverlay"
  ];

  function compareTr(a, b) {
    return String(a == null ? "" : a).localeCompare(String(b == null ? "" : b), "tr", { sensitivity: "base" });
  }

  function itemDisplayTitle(item) {
    var brand = ((item && item.brand) || "").trim();
    var name = ((item && item.name) || "").trim();
    if (brand && brand.toLowerCase() !== name.toLowerCase()) return brand;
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
          var err = new Error(data.detail || ("İstek hatası (" + res.status + ")"));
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

  function formatIngredientAmount(ing, mult, unit) {
    if (ing.amount_cl > 0) {
      var val = ing.amount_cl * mult;
      if (unit === "ml") return formatNumber(val * 10) + " ml";
      return formatNumber(val) + " cl";
    }
    if (ing.top_up_cl > 0) {
      var top = ing.top_up_cl * mult;
      if (unit === "ml") return formatNumber(top * 10) + " ml (top up)";
      return formatNumber(top) + " cl (top up)";
    }
    if (ing.display_amount) {
      return mult > 1 ? mult + "× " + ing.display_amount : ing.display_amount;
    }
    return "-";
  }

  function formatAbv(val) {
    var v = Number(val || 0);
    if (v === 0) return "Alkolsüz (%0)";
    return "~%" + (v % 1 === 0 ? String(v) : v.toFixed(1)) + " ABV";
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
      showToast(name + " alışveriş listesine eklendi");
      return loadBootstrap();
    }).then(function () {
      if (state.activeRecipeId && !document.getElementById("recipeModalOverlay").classList.contains("hidden")) {
        var updated = (state.bootstrap.recipes || []).find(function (x) { return x.id === state.activeRecipeId; });
        if (updated) renderRecipeModal(updated);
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
      meta.textContent = pending + " alınacak · " + (state.shopping || []).length + " toplam";
    }
  }

  function hasIngredientKey(recipe, keys) {
    return (recipe.ingredients || []).some(function (i) {
      return keys.indexOf((i.ingredient_key || "").toLowerCase()) !== -1;
    });
  }

  function matchesSingleSpirit(recipe, sf) {
    var cat = recipe.category || "";
    if (sf === "votka") return cat === "Votka" || hasIngredientKey(recipe, ["votka"]);
    if (sf === "cin") return cat === "Cin" || hasIngredientKey(recipe, ["cin"]);
    if (sf === "tekila") return cat === "Tekila" || hasIngredientKey(recipe, ["tekila", "mezcal"]);
    if (sf === "viski") return cat === "Viski" || hasIngredientKey(recipe, ["viski", "bourbon", "rye_viski", "iskoc_viski"]);
    if (sf === "rom") return cat === "Rom" || hasIngredientKey(recipe, ["koyu_rom", "beyaz_rom", "altin_rom", "baharatli_rom", "malibu"]);
    if (sf === "raki") return cat === "Rakı" || hasIngredientKey(recipe, ["raki"]);
    if (sf === "bira") return cat === "Bira" || hasIngredientKey(recipe, ["bira", "guinness", "bugday_bira", "ipa"]);
    if (sf === "kopuklu") return cat === "Köpüklü" || hasIngredientKey(recipe, ["prosecco", "sampanya", "cava", "kopuklu_sarap"]);
    if (sf === "likor") return cat === "Likör & Aperatif" || hasIngredientKey(recipe, LIQUEUR_KEYS);
    if (sf === "diger") return cat === "Diğer" || hasIngredientKey(recipe, ["konyak", "cachaca", "absinthe", "sake"]);
    if (sf === "yuksek") return cat === "Yüksek Alkollü";
    if (sf === "alkolsuz") return cat === "Alkolsüz" || Number(recipe.estimated_abv || 0) === 0;
    return false;
  }

  function matchesAbvLevel(recipe, level) {
    var abv = Number(recipe.estimated_abv || 0);
    if (level === "none") return abv === 0;
    if (level === "light") return abv > 0 && abv < 12;
    if (level === "medium") return abv >= 12 && abv <= 20;
    if (level === "strong") return abv > 20;
    return false;
  }

  function matchesFilters(recipe) {
    if (state.abvLevels.length > 0) {
      var abvOk = state.abvLevels.some(function (lv) { return matchesAbvLevel(recipe, lv); });
      if (!abvOk) return false;
    }
    if (state.spiritFilters.length > 0) {
      var spiritOk = state.spiritFilters.some(function (sf) { return matchesSingleSpirit(recipe, sf); });
      if (!spiritOk) return false;
    }
    if (state.styleFilters.length > 0) {
      var rStyle = recipe.style || "Klasik";
      if (state.styleFilters.indexOf(rStyle) === -1) return false;
    }
    if (state.tasteFilters.length > 0) {
      var rTags = recipe.tags || [];
      var hasAll = state.tasteFilters.every(function (tf) {
        return rTags.indexOf(tf) !== -1;
      });
      if (!hasAll) return false;
    }
    if (state.search) {
      var q = state.search.toLowerCase();
      var hay = [
        recipe.name,
        recipe.category,
        recipe.style || "",
        recipe.description,
        recipe.garnish || "",
        recipe.story || "",
        recipe.pairing || "",
        (recipe.tags || []).join(" "),
        (recipe.brand_summary || []).join(" ")
      ];
      (recipe.ingredients || []).forEach(function (i) {
        hay.push(i.name || "");
        (i.available_brands || []).forEach(function (b) {
          hay.push(b.brand || "");
          hay.push(b.name || "");
        });
      });
      if (hay.join(" ").toLowerCase().indexOf(q) === -1) return false;
    }
    return true;
  }

  function sortRecipes(list) {
    var out = list.slice();
    var sortBy = state.sortBy || "alpha_asc";
    if (sortBy === "default") return out;
    var menuIds = (state.bootstrap && state.bootstrap.menu && state.bootstrap.menu.recipe_ids) || [];
    function popScore(r) {
      var orders = Number(r.order_count || 0);
      var made = Number(r.made_count || 0);
      var rating = Number(r.rating || 0);
      var inMenu = menuIds.indexOf(r.id) !== -1 ? 1 : 0;
      return orders * 3 + made * 2 + rating * 2 + inMenu;
    }
    out.sort(function (a, b) {
      if (sortBy === "popular") {
        var diff = popScore(b) - popScore(a);
        return diff !== 0 ? diff : compareTr(a.name, b.name);
      }
      if (sortBy === "abv_asc") {
        var ad = Number(a.estimated_abv || 0) - Number(b.estimated_abv || 0);
        return ad !== 0 ? ad : compareTr(a.name, b.name);
      }
      if (sortBy === "abv_desc") {
        var dd = Number(b.estimated_abv || 0) - Number(a.estimated_abv || 0);
        return dd !== 0 ? dd : compareTr(a.name, b.name);
      }
      if (sortBy === "alpha_asc") {
        return compareTr(a.name, b.name);
      }
      if (sortBy === "alpha_desc") {
        return compareTr(b.name, a.name);
      }
      return 0;
    });
    return out;
  }

  function stylePillHtml(style) {
    var s = style || "Klasik";
    var cls = "pill-style-klasik";
    if (s === "İmza") cls = "pill-style-imza";
    else if (s === "Deneysel") cls = "pill-style-deneysel";
    return '<span class="pill ' + cls + '">' + esc(s) + "</span>";
  }

  function hasAnyFilterActive() {
    return (
      state.tasteFilters.length +
      state.abvLevels.length +
      state.styleFilters.length +
      state.spiritFilters.length +
      (state.search ? 1 : 0)
    ) > 0;
  }

  function updateFilterControlsUi() {
    document.querySelectorAll("[data-taste-filter]").forEach(function (b) {
      var active = state.tasteFilters.indexOf(b.getAttribute("data-taste-filter")) !== -1;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.querySelectorAll("[data-abv-filter]").forEach(function (b) {
      var active = state.abvLevels.indexOf(b.getAttribute("data-abv-filter")) !== -1;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.querySelectorAll("[data-style-filter]").forEach(function (b) {
      var active = state.styleFilters.indexOf(b.getAttribute("data-style-filter")) !== -1;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.querySelectorAll("[data-spirit-filter]").forEach(function (b) {
      var active = state.spiritFilters.indexOf(b.getAttribute("data-spirit-filter")) !== -1;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });

    var modalFilterCount =
      state.tasteFilters.length +
      state.abvLevels.length +
      state.styleFilters.length +
      state.spiritFilters.length;
    var totalCount = modalFilterCount + (state.search ? 1 : 0);

    var badge = document.getElementById("filterCountBadge");
    if (badge) {
      badge.textContent = String(modalFilterCount);
      badge.classList.toggle("zero", modalFilterCount === 0);
    }

    var clearBtn = document.getElementById("btnClearFilters");
    if (clearBtn) {
      clearBtn.hidden = totalCount === 0;
      clearBtn.textContent = totalCount > 0 ? ("Temizle (" + totalCount + ")") : "Temizle";
    }

    var applyBtn = document.getElementById("btnApplyFilters");
    if (applyBtn && state.bootstrap) {
      var pool = state.bootstrap.recipes || [];
      if (state.tab === "makeable") {
        pool = pool.filter(function (r) { return r.can_make; });
      } else if (state.tab === "missing") {
        pool = pool.filter(function (r) { return !r.can_make; });
      }
      var matchCount = pool.filter(matchesFilters).length;
      applyBtn.textContent = "Uygula (" + matchCount + ")";
    }

    renderActiveFilterPills();
  }

  function renderActiveFilterPills() {
    var box = document.getElementById("activeFilterPills");
    if (!box) return;
    var pills = [];
    state.tasteFilters.forEach(function (v) {
      pills.push({ group: "taste", val: v, label: v });
    });
    state.abvLevels.forEach(function (v) {
      pills.push({ group: "abv", val: v, label: ABV_LABELS[v] || v });
    });
    state.styleFilters.forEach(function (v) {
      pills.push({ group: "style", val: v, label: v });
    });
    state.spiritFilters.forEach(function (v) {
      pills.push({ group: "spirit", val: v, label: SPIRIT_LABELS[v] || v });
    });

    if (!pills.length) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    box.hidden = false;
    box.innerHTML = pills.map(function (p) {
      return (
        '<span class="active-filter-pill">' +
          esc(p.label) +
          '<button type="button" data-rm-group="' + esc(p.group) + '" data-rm-val="' + esc(p.val) + '" aria-label="' + esc(p.label) + ' kaldır">×</button>' +
        "</span>"
      );
    }).join("");

    box.querySelectorAll("[data-rm-group]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var g = btn.getAttribute("data-rm-group");
        var v = btn.getAttribute("data-rm-val");
        if (g === "taste") state.tasteFilters = state.tasteFilters.filter(function (x) { return x !== v; });
        else if (g === "abv") state.abvLevels = state.abvLevels.filter(function (x) { return x !== v; });
        else if (g === "style") state.styleFilters = state.styleFilters.filter(function (x) { return x !== v; });
        else if (g === "spirit") state.spiritFilters = state.spiritFilters.filter(function (x) { return x !== v; });
        refreshRecipeViews();
      });
    });
  }

  function clearAllFilters() {
    clearTimeout(state.searchTimer);
    state.tasteFilters = [];
    state.abvLevels = [];
    state.styleFilters = [];
    state.spiritFilters = [];
    state.search = "";
    var si = document.getElementById("searchInput");
    if (si) si.value = "";
    refreshRecipeViews();
  }

  function renderCocktailTab(tabName) {
    if (tabName === "all") {
      renderAllTab();
      state.dirty.all = false;
    } else if (tabName === "makeable") {
      renderMakeableTab();
      state.dirty.makeable = false;
    } else if (tabName === "missing") {
      renderMissingTab();
      state.dirty.missing = false;
    }
  }

  function refreshRecipeViews() {
    updateFilterControlsUi();
    if (!state.bootstrap) return;
    state.dirty.all = true;
    state.dirty.makeable = true;
    state.dirty.missing = true;
    if (state.page === "cocktails") {
      renderCocktailTab(state.tab);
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

  /* Recipe Card Rendering */
  function renderRecipeCardHtml(r, opts) {
    var showAvailability = opts && opts.showAvailability;
    var stars = r.rating ? "★".repeat(r.rating) + "☆".repeat(5 - r.rating) : "";
    var brandsLine = (r.brand_summary && r.brand_summary.length)
      ? '<div class="card-brands"><strong>Stokta:</strong> ' + r.brand_summary.map(esc).join(" · ") + "</div>"
      : "";
    var badges = [];
    if (showAvailability) {
      if (r.can_make) {
        badges.push('<span class="pill pill-ready">Hazır</span>');
      } else {
        badges.push('<span class="pill pill-missing-count">' + (r.missing_ingredients || []).length + " eksik</span>");
      }
    }
    badges.push(stylePillHtml(r.style));
    if (r.has_low_stock) {
      badges.push('<span class="pill pill-warn">Stok Dipte: ' + esc((r.low_stock_items || []).slice(0, 2).join(", ")) + "</span>");
    }
    (r.substitutions_used || []).forEach(function (s) {
      badges.push('<span class="pill pill-sub">' + esc(s.badge_label) + "</span>");
    });
    (r.avoid_warnings || []).forEach(function (w) {
      badges.push('<span class="pill pill-danger">⚠ ' + esc(w.label) + " (" + esc(w.ingredient_name) + ")</span>");
    });
    (r.tags || []).slice(0, 2).forEach(function (t) {
      badges.push('<span class="pill">' + esc(t) + "</span>");
    });

    return (
      '<article class="recipe-card" data-recipe-id="' + esc(r.id) + '" tabindex="0" role="button">' +
        '<div class="card-visual">' +
          '<span class="cat-pill">' + esc(r.category) + "</span>" +
          '<span class="abv-pill ' + (r.estimated_abv < 12 ? "light" : "") + '">' + esc(formatAbv(r.estimated_abv)) + "</span>" +
          window.BarOSVisuals.renderCocktailVisual(r) +
        "</div>" +
        '<div class="card-body">' +
          '<div class="card-title-row">' +
            '<h3 class="card-title">' + esc(r.name) + "</h3>" +
            (stars ? '<span class="card-rating" title="Puanın">' + stars + "</span>" : "") +
          "</div>" +
          '<p class="card-desc">' + esc(r.description) + "</p>" +
          brandsLine +
          '<div class="card-badges">' + badges.join("") + "</div>" +
        "</div>" +
      "</article>"
    );
  }

  function bindRecipeCardClicks(container) {
    container.querySelectorAll("[data-recipe-id]").forEach(function (el) {
      el.addEventListener("click", function () { openRecipeModal(el.getAttribute("data-recipe-id")); });
      el.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openRecipeModal(el.getAttribute("data-recipe-id"));
        }
      });
    });
  }

  function renderAllTab() {
    var container = document.getElementById("tabAll");
    var allRecipes = state.bootstrap.recipes || [];
    var stockedTotal = (state.bootstrap.inventory || []).filter(isItemStocked).length;
    document.getElementById("countAll").textContent = String(allRecipes.length);
    var subAll = document.getElementById("subCountAll");
    if (subAll) subAll.textContent = String(allRecipes.length);
    var filtered = sortRecipes(allRecipes.filter(matchesFilters));

    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">Seçili filtrelere uyan kokteyl bulunamadı.</div>';
      return;
    }

    var bannerHtml = "";
    if (stockedTotal === 0 && !hasAnyFilterActive()) {
      bannerHtml =
        '<div class="welcome-banner">' +
          '<div class="welcome-banner-text"><strong>Barın henüz boş görünüyor.</strong> Elindeki şişeleri ve mikserleri seçerek anında yapabileceğin kokteylleri gör.</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button class="btn btn-primary btn-sm" type="button" id="btnBannerQuickSetup">1 Dakikada Bar Kur</button>' +
            '<button class="btn btn-sm" type="button" id="btnBannerImportProfile">Profil İçe Aktar</button>' +
          "</div>" +
        "</div>";
    }

    var sortLabel = SORT_LABELS[state.sortBy] || "Varsayılan";
    container.innerHTML =
      bannerHtml +
      '<div class="section-meta">' +
        "<span>" + filtered.length + " / " + allRecipes.length + " kokteyl listeleniyor</span>" +
        "<span>Sıralama: " + esc(sortLabel) + "</span>" +
      "</div>" +
      '<div class="recipe-grid">' + filtered.map(function (r) {
        return renderRecipeCardHtml(r, { showAvailability: true });
      }).join("") + "</div>";

    var bqs = document.getElementById("btnBannerQuickSetup");
    if (bqs) bqs.addEventListener("click", function () { switchTab("makeable"); });
    var bip = document.getElementById("btnBannerImportProfile");
    if (bip) bip.addEventListener("click", openProfileModal);
    bindRecipeCardClicks(container);
  }

  function renderMakeableTab() {
    var container = document.getElementById("tabMakeable");
    var allMakeable = (state.bootstrap.recipes || []).filter(function (r) { return r.can_make; });
    var stockedTotal = (state.bootstrap.inventory || []).filter(isItemStocked).length;
    document.getElementById("countMakeable").textContent = String(allMakeable.length);

    if (!allMakeable.length) {
      if (stockedTotal === 0) {
        var selCount = state.quickSetupSelected.length;
        var groupsHtml = QUICK_SETUP_GROUPS.map(function (grp, gIdx) {
          var helperBtn = gIdx === 1
            ? '<button id="btnQuickSelectMixers" class="btn btn-sm" type="button">Temel Mikserleri Seç</button>'
            : "";
          var chipsHtml = grp.items.map(function (it) {
            var active = state.quickSetupSelected.indexOf(it.key) !== -1;
            return (
              '<button type="button" class="quick-chip ' + (active ? "active" : "") + '" data-quick-key="' + esc(it.key) + '" aria-pressed="' + (active ? "true" : "false") + '">' +
                (active ? "✓ " : "") + esc(it.label) +
              "</button>"
            );
          }).join("");
          return (
            '<div class="quick-setup-group">' +
              '<div class="quick-setup-group-head">' +
                '<span class="quick-setup-group-title">' + esc(grp.title) + "</span>" +
                helperBtn +
              "</div>" +
              '<div class="quick-setup-chips">' + chipsHtml + "</div>" +
            "</div>"
          );
        }).join("");

        container.innerHTML =
          '<div class="quick-setup-card">' +
            '<div class="quick-setup-head">' +
              '<h2 class="quick-setup-title">Barını 1 Dakikada Kur</h2>' +
              '<p class="quick-setup-sub">Elindeki temel şişeleri ve mikserleri işaretle; BarOS senin için hemen yapılabilir kokteylleri ve ikameleri açsın.</p>' +
            "</div>" +
            groupsHtml +
            '<div class="quick-setup-actions">' +
              '<button class="btn btn-primary" type="button" id="btnQuickStockApply"' + (selCount === 0 ? " disabled" : "") + ">Seçilenleri Barıma Ekle (" + selCount + ")</button>" +
              '<button class="btn" type="button" id="btnEmptyGoBar">Barım\'dan Detaylı Seç</button>' +
              '<button class="btn" type="button" id="btnEmptyImportProfile">Profil JSON İçe Aktar</button>' +
              '<button class="btn" type="button" id="btnEmptyGoAll">Tüm Tariflere Bak</button>' +
            "</div>" +
          "</div>";

        container.querySelectorAll("[data-quick-key]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var key = btn.getAttribute("data-quick-key");
            var idx = state.quickSetupSelected.indexOf(key);
            if (idx === -1) state.quickSetupSelected.push(key);
            else state.quickSetupSelected.splice(idx, 1);
            renderMakeableTab();
          });
        });

        var mixBtn = document.getElementById("btnQuickSelectMixers");
        if (mixBtn) {
          mixBtn.addEventListener("click", function () {
            ["limon_suyu", "buz", "soda", "tonik", "seker_surubu"].forEach(function (k) {
              if (state.quickSetupSelected.indexOf(k) === -1) state.quickSetupSelected.push(k);
            });
            renderMakeableTab();
          });
        }

        var applyBtn = document.getElementById("btnQuickStockApply");
        if (applyBtn) {
          applyBtn.addEventListener("click", function () {
            if (!state.quickSetupSelected.length) return;
            applyBtn.disabled = true;
            var keys = state.quickSetupSelected.slice();
            apiFetch("./api/inventory/quick-stock", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ingredient_keys: keys })
            }).then(function (res) {
              state.quickSetupSelected = [];
              showToast((res.updated_count || 0) + " malzeme barınıza eklendi!");
              return loadBootstrap();
            }).then(function () {
              var unlocked = (state.bootstrap.recipes || []).some(function (r) { return r.can_make; });
              if (unlocked) switchTab("makeable");
            }).catch(function (e) {
              applyBtn.disabled = false;
              showToast(e.message);
            });
          });
        }

        var impBtn = document.getElementById("btnEmptyImportProfile");
        if (impBtn) impBtn.addEventListener("click", openProfileModal);
        var goBar = document.getElementById("btnEmptyGoBar");
        if (goBar) goBar.addEventListener("click", function () { switchTab("bar"); });
        var goAll = document.getElementById("btnEmptyGoAll");
        if (goAll) goAll.addEventListener("click", function () { switchTab("all"); });
        return;
      }

      container.innerHTML =
        '<div class="empty-state">' +
          '<div style="font-size:1.05rem;font-weight:700;color:var(--text);margin-bottom:6px;">Mevcut stokla tam eşleşen tarif henüz yok</div>' +
          '<p style="margin:0 0 14px;font-size:0.86rem;">Eksik Malzemeli sekmesinden 1 eksikle açılan tariflere bakabilir veya Barım sekmesinden malzeme ekleyebilirsiniz.</p>' +
          '<div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">' +
            '<button class="btn btn-primary" type="button" id="btnEmptyGoMissing">Eksik Malzemeliye Bak</button>' +
            '<button class="btn" type="button" id="btnEmptyGoBar">Barım\'a Git</button>' +
          "</div>" +
        "</div>";
      var goMiss = document.getElementById("btnEmptyGoMissing");
      if (goMiss) goMiss.addEventListener("click", function () { switchTab("missing"); });
      var goBar2 = document.getElementById("btnEmptyGoBar");
      if (goBar2) goBar2.addEventListener("click", function () { switchTab("bar"); });
      return;
    }

    var filtered = sortRecipes(allMakeable.filter(matchesFilters));
    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">Seçili filtrelere uyan hazır kokteyl bulunamadı.</div>';
      return;
    }

    var sortLabel = SORT_LABELS[state.sortBy] || "Varsayılan";
    container.innerHTML =
      '<div class="section-meta">' +
        "<span>" + filtered.length + " kokteyl hazır (mevcut stok + aktif ikamelerle)</span>" +
        "<span>Sıralama: " + esc(sortLabel) + "</span>" +
      "</div>" +
      '<div class="recipe-grid">' + filtered.map(function (r) {
        return renderRecipeCardHtml(r, { showAvailability: false });
      }).join("") + "</div>";
    bindRecipeCardClicks(container);
  }

  function renderMissingTab() {
    var container = document.getElementById("tabMissing");
    var allMissing = (state.bootstrap.recipes || []).filter(function (r) { return !r.can_make; });
    var oneMissingGroups = state.bootstrap.one_missing || [];
    var oneCount = allMissing.filter(function (r) { return (r.missing_ingredients || []).length === 1; }).length;
    var multiCount = allMissing.filter(function (r) { return (r.missing_ingredients || []).length >= 2; }).length;
    document.getElementById("countMissing").textContent = String(allMissing.length);

    if (!allMissing.length) {
      container.innerHTML = '<div class="empty-state">Harika! Tüm kokteylleri mevcut stokla yapabiliyorsunuz.</div>';
      return;
    }

    var modeBarHtml =
      '<div class="missing-mode-bar">' +
        '<div class="seg-tabs" role="group" aria-label="Eksik malzeme sayısı filtresi">' +
          '<button type="button" data-missing-mode="all" class="' + (state.missingMode === "all" ? "active" : "") + '">Tümü (' + allMissing.length + ")</button>" +
          '<button type="button" data-missing-mode="one" class="' + (state.missingMode === "one" ? "active" : "") + '">1 Eksik (' + oneCount + ")</button>" +
          '<button type="button" data-missing-mode="multi" class="' + (state.missingMode === "multi" ? "active" : "") + '">2+ Eksik (' + multiCount + ")</button>" +
        "</div>" +
        '<span class="inv-meta">Eksik malzemeye tıklayarak alışveriş listesine ekleyebilirsiniz.</span>' +
      "</div>";

    var bodyHtml = "";
    var activeFilter = hasAnyFilterActive();

    if (state.missingMode === "one") {
      var sortedGroups = oneMissingGroups.slice().sort(function (a, b) {
        if (state.sortBy === "alpha_desc") return compareTr(b.ingredient_name, a.ingredient_name);
        if (state.sortBy === "popular" || state.sortBy === "default") {
          var diff = (b.unlock_count || 0) - (a.unlock_count || 0);
          return diff !== 0 ? diff : compareTr(a.ingredient_name, b.ingredient_name);
        }
        return compareTr(a.ingredient_name, b.ingredient_name);
      });
      var groupsHtml = sortedGroups.map(function (g) {
        var visible = (g.recipes || []).filter(matchesFilters);
        if (!visible.length && activeFilter) return "";
        var list = sortRecipes(visible.length ? visible : g.recipes);
        var inList = isInShoppingList(g.ingredient_key, g.ingredient_name);
        return (
          '<div class="missing-group">' +
            '<div class="missing-group-head">' +
              '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                '<h3 class="missing-group-title">' + esc(g.ingredient_name) + "</h3>" +
                '<span class="pill pill-sub">+' + g.unlock_count + " yeni kokteyl açar</span>" +
              "</div>" +
              '<button class="btn btn-sm ' + (inList ? "" : "btn-primary") + '" type="button" data-add-shop-key="' + esc(g.ingredient_key) + '" data-add-shop-name="' + esc(g.ingredient_name) + '" ' + (inList ? "disabled" : "") + ">" +
                (inList ? "✓ Listede" : "+ Listeye Ekle") +
              "</button>" +
            "</div>" +
            '<div class="mini-grid">' +
              list.map(function (r) {
                return (
                  '<div class="mini-card" data-recipe-id="' + esc(r.id) + '">' +
                    '<div class="mini-card-art">' + window.BarOSVisuals.renderCocktailVisual(r) + "</div>" +
                    '<div style="min-width:0;">' +
                      '<div style="font-weight:700;font-size:0.9rem;">' + esc(r.name) + "</div>" +
                      '<div class="inv-meta">' + esc(r.category) + " · " + esc(r.style || "Klasik") + " · " + esc(formatAbv(r.estimated_abv)) + "</div>" +
                    "</div>" +
                  "</div>"
                );
              }).join("") +
            "</div>" +
          "</div>"
        );
      }).join("");
      bodyHtml = groupsHtml || '<div class="empty-state">Filtreye uyan 1 eksik tarif bulunamadı.</div>';
    } else {
      var pool = allMissing.filter(function (r) {
        var mc = (r.missing_ingredients || []).length;
        if (state.missingMode === "multi") return mc >= 2;
        return true;
      }).filter(matchesFilters);

      if (state.sortBy === "default") {
        pool.sort(function (a, b) {
          var d = (a.missing_ingredients || []).length - (b.missing_ingredients || []).length;
          return d !== 0 ? d : compareTr(a.name, b.name);
        });
      } else {
        pool = sortRecipes(pool);
      }

      if (!pool.length) {
        bodyHtml = '<div class="empty-state">Filtreye uyan eksik malzemeli tarif bulunamadı.</div>';
      } else {
        bodyHtml = '<div class="missing-recipe-list">' + pool.map(function (r) {
          var missing = r.missing_ingredients || [];
          var pillsHtml = missing.map(function (m) {
            var inList = isInShoppingList(m.key, m.name);
            return (
              '<button type="button" class="missing-ing-btn ' + (inList ? "in-list" : "") + '" data-add-shop-key="' + esc(m.key) + '" data-add-shop-name="' + esc(m.name) + '" ' + (inList ? "disabled" : "") + ">" +
                (inList ? "✓ " : "+ ") + esc(m.name) +
              "</button>"
            );
          }).join("");

          return (
            '<div class="missing-recipe-card">' +
              '<div class="missing-recipe-top" data-recipe-id="' + esc(r.id) + '">' +
                '<div class="mini-card-art">' + window.BarOSVisuals.renderCocktailVisual(r) + "</div>" +
                '<div style="min-width:0;flex:1;">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
                    '<strong style="font-size:0.94rem;">' + esc(r.name) + "</strong>" +
                    '<span class="pill pill-missing-count">' + missing.length + " eksik</span>" +
                  "</div>" +
                  '<div class="inv-meta">' + esc(r.category) + " · " + esc(r.style || "Klasik") + " · " + esc(formatAbv(r.estimated_abv)) + "</div>" +
                "</div>" +
              "</div>" +
              '<div class="missing-ing-pills">' + pillsHtml + "</div>" +
            "</div>"
          );
        }).join("") + "</div>";
      }
    }

    container.innerHTML = modeBarHtml + bodyHtml;

    container.querySelectorAll("[data-missing-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.missingMode = btn.getAttribute("data-missing-mode");
        renderMissingTab();
      });
    });

    container.querySelectorAll("[data-add-shop-name]").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        addToShoppingList(
          btn.getAttribute("data-add-shop-key") || "",
          btn.getAttribute("data-add-shop-name") || ""
        );
      });
    });

    bindRecipeCardClicks(container);
  }

  /* Barım Tab (3 Sections + Collapsible Category Accordions) */
  function renderInvRowHtml(item) {
    var brand = (item.brand || "").trim();
    var name = (item.name || "").trim();
    var hasDistinctBrand = brand && brand.toLowerCase() !== name.toLowerCase();
    var title = hasDistinctBrand ? brand : name;
    var metaParts = [];
    if (hasDistinctBrand) metaParts.push(esc(name));
    if (item.track_mode !== "count") metaParts.push("%" + esc(item.abv) + " ABV");
    if (item.notes) metaParts.push(esc(item.notes));
    var inList = isInShoppingList(item.ingredient_key, title);

    if (item.track_mode === "count") {
      var qty = Number(item.quantity || 0);
      var low = qty > 0 && qty <= (item.low_threshold || 1);
      var cls = qty === 0 ? "out" : (low ? "low" : "");
      var badgeCls = qty === 0 ? "pill-danger" : (low ? "pill-warn" : "pill-ok");
      var badgeText = qty === 0 ? "Yok (0)" : (low ? "Azaldı" : "Stokta");
      var shopBtn = (qty <= (item.low_threshold || 1))
        ? '<button class="btn btn-sm" type="button" data-bar-shop-key="' + esc(item.ingredient_key) + '" data-bar-shop-name="' + esc(title) + '" data-bar-shop-cat="' + esc(item.category) + '" ' + (inList ? "disabled" : "") + ">" + (inList ? "✓ Listede" : "+ Alışveriş") + "</button>"
        : "";
      return (
        '<div class="inv-row ' + cls + '">' +
          '<div class="inv-row-top">' +
            '<div style="min-width:0;">' +
              '<div class="inv-brand"><button type="button" class="inv-brand-btn" data-drink-detail="' + esc(item.id) + '" title="Tadım profilini gör">' + esc(title) + "</button></div>" +
              (metaParts.length ? '<div class="inv-meta">' + metaParts.join(" · ") + "</div>" : "") +
            "</div>" +
            '<div style="display:flex;gap:5px;flex-shrink:0;align-items:center;">' +
              shopBtn +
              '<button class="btn btn-sm btn-danger" type="button" data-del-inv="' + esc(item.id) + '" title="Sil">Sil</button>' +
            "</div>" +
          "</div>" +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div class="counter-ctrl">' +
              '<button class="counter-btn" type="button" data-cnt-id="' + esc(item.id) + '" data-delta="-1" aria-label="Azalt">−</button>' +
              '<span class="counter-val">' + qty + " " + esc(item.unit || "adet") + "</span>" +
              '<button class="counter-btn" type="button" data-cnt-id="' + esc(item.id) + '" data-delta="1" aria-label="Artır">+</button>' +
            "</div>" +
            '<span class="pill ' + badgeCls + '">' + badgeText + "</span>" +
          "</div>" +
        "</div>"
      );
    }

    var sCls = item.status === "Bitti" ? "out" : (item.status === "Dipte" ? "low" : "");
    var segs = STATUS_LIST.map(function (st) {
      return '<button type="button" data-inv-id="' + esc(item.id) + '" data-status="' + st + '" class="' + (item.status === st ? "active" : "") + '">' + st + "</button>";
    }).join("");
    var sShopBtn = (item.status === "Bitti" || item.status === "Dipte")
      ? '<button class="btn btn-sm" type="button" data-bar-shop-key="' + esc(item.ingredient_key) + '" data-bar-shop-name="' + esc(title) + '" data-bar-shop-cat="' + esc(item.category) + '" ' + (inList ? "disabled" : "") + ">" + (inList ? "✓ Listede" : "+ Alışveriş") + "</button>"
      : "";
    return (
      '<div class="inv-row ' + sCls + '">' +
        '<div class="inv-row-top">' +
          '<div style="min-width:0;">' +
            '<div class="inv-brand"><button type="button" class="inv-brand-btn" data-drink-detail="' + esc(item.id) + '" title="Tadım profilini gör">' + esc(title) + "</button></div>" +
            (metaParts.length ? '<div class="inv-meta">' + metaParts.join(" · ") + "</div>" : "") +
          "</div>" +
          '<div style="display:flex;gap:5px;flex-shrink:0;align-items:center;">' +
            sShopBtn +
            '<button class="btn btn-sm btn-danger" type="button" data-del-inv="' + esc(item.id) + '" title="Sil">Sil</button>' +
          "</div>" +
        "</div>" +
        '<div class="status-seg">' + segs + "</div>" +
      "</div>"
    );
  }

  function resolveTastingProfile(item) {
    var tp = (state.bootstrap && state.bootstrap.knowledge && state.bootstrap.knowledge.tasting_profiles) || {};
    var byBrand = tp.by_brand || {};
    var byKey = tp.by_key || {};
    var candidates = [
      String(item.brand || "").trim().toLowerCase(),
      String(itemDisplayTitle(item) || "").trim().toLowerCase(),
      String(item.name || "").trim().toLowerCase()
    ].filter(Boolean);

    var i, c;
    for (i = 0; i < candidates.length; i++) {
      c = candidates[i];
      if (byBrand[c]) return byBrand[c];
    }
    var brandKeys = Object.keys(byBrand).sort(function (a, b) { return b.length - a.length; });
    for (i = 0; i < brandKeys.length; i++) {
      var bk = brandKeys[i];
      if (bk.length < 3) continue;
      for (var j = 0; j < candidates.length; j++) {
        if (candidates[j].indexOf(bk) !== -1) return byBrand[bk];
      }
    }
    var ik = String(item.ingredient_key || "").trim().toLowerCase();
    if (ik && byKey[ik]) return byKey[ik];
    return byKey._default || {
      taste_desc: "Bu ürün için özel tadım notu henüz eklenmedi. Kokteyllerde dengeli karakter sunması için küçük ölçüyle tadarak kullanabilirsiniz.",
      aroma_notes: [item.category || "Bar Malzemesi"],
      mode: item.track_mode === "count" ? "mixer" : "spirit",
      bars: { Sertlik: item.abv > 0 ? Math.min(5, Math.max(1, Math.round(item.abv / 10))) : 1, Tatlılık: 2, Aromatiklik: 3, Yumuşaklık: 3 },
      serve_tip: "Temel tariflerde soğutulmuş kadeh ve taze buzla servis edin."
    };
  }

  function openDrinkDetailModal(item) {
    if (!item) return;
    var title = itemDisplayTitle(item);
    var prof = resolveTastingProfile(item);
    var hasDistinct = item.brand && item.name && item.brand.toLowerCase() !== item.name.toLowerCase();
    var subParts = [];
    if (item.category) subParts.push(item.category);
    if (hasDistinct) subParts.push(item.name);
    if (item.track_mode !== "count") subParts.push("%" + item.abv + " ABV");
    else subParts.push((item.quantity || 0) + " " + (item.unit || "adet"));

    document.getElementById("drinkDetailTitle").textContent = title;
    document.getElementById("drinkDetailSubtitle").textContent = subParts.join(" · ");

    var stocked = isItemStocked(item);
    var inList = isInShoppingList(item.ingredient_key, title);
    var stockBadge = item.track_mode === "count"
      ? (stocked ? '<span class="pill pill-ok">Stokta (' + esc(item.quantity || 0) + " " + esc(item.unit || "adet") + ")</span>" : '<span class="pill pill-danger">Yok (0)</span>')
      : ('<span class="pill ' + (item.status === "Bitti" ? "pill-danger" : (item.status === "Dipte" ? "pill-warn" : "pill-ok")) + '">' + esc(item.status || "Bitti") + "</span>");

    var notesHtml = (prof.aroma_notes || []).map(function (n) {
      return '<span class="pill">' + esc(n) + "</span>";
    }).join("");

    var barsObj = prof.bars || {};
    var barKeys = Object.keys(barsObj);
    var barsHtml = barKeys.length
      ? '<div class="drink-bars-grid">' + barKeys.map(function (label) {
          var v = Math.max(0, Math.min(5, Number(barsObj[label] || 0)));
          var pct = Math.round((v / 5) * 100);
          return (
            '<div class="drink-bar-row">' +
              '<div class="drink-bar-meta"><span>' + esc(label) + "</span><span>" + v + "/5</span></div>" +
              '<div class="drink-bar-track"><div class="drink-bar-fill" style="width:' + pct + '%;"></div></div>' +
            "</div>"
          );
        }).join("") + "</div>"
      : "";

    var ik = String(item.ingredient_key || "").toLowerCase();
    var matchKeys = DRINK_EQUIVALENTS[ik] ? DRINK_EQUIVALENTS[ik].slice() : (ik ? [ik] : []);
    if (ik && matchKeys.indexOf(ik) === -1) matchKeys.push(ik);
    var related = ((state.bootstrap && state.bootstrap.recipes) || []).filter(function (r) {
      return (r.ingredients || []).some(function (ing) {
        return matchKeys.indexOf(String(ing.ingredient_key || "").toLowerCase()) !== -1;
      });
    }).sort(function (a, b) { return compareTr(a.name, b.name); });

    var relatedHtml = related.length
      ? '<div style="margin-top:12px;">' +
          '<div class="filter-section-title" style="margin-bottom:4px;">Bu İçkiyle Yapılan Kokteyller (' + related.length + ")</div>" +
          '<div class="drink-recipes-list">' +
            related.slice(0, 18).map(function (r) {
              return '<button type="button" class="drink-recipe-chip" data-dd-recipe="' + esc(r.id) + '">' + esc(r.name) + (r.can_make ? " ✓" : "") + "</button>";
            }).join("") +
          "</div>" +
        "</div>"
      : '<div class="inv-meta" style="margin-top:10px;">Henüz bu anahtarla eşleşen kokteyl tarifi bulunmuyor.</div>';

    var shopBtnHtml = (!stocked || item.status === "Dipte" || (item.track_mode === "count" && Number(item.quantity || 0) <= (item.low_threshold || 1)))
      ? '<button type="button" id="btnDrinkDetailShop" class="btn btn-sm btn-primary"' + (inList ? " disabled" : "") + ">" + (inList ? "✓ Alışveriş Listesinde" : "+ Alışveriş Listesine Ekle") + "</button>"
      : "";

    var body = document.getElementById("drinkDetailBody");
    body.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
        stockBadge +
        shopBtnHtml +
      "</div>" +
      '<div class="filter-section-title" style="margin-bottom:6px;">Tadı Neye Benzer?</div>' +
      '<div class="drink-taste-box">' + esc(prof.taste_desc || "") + "</div>" +
      (notesHtml ? '<div class="drink-notes-row">' + notesHtml + "</div>" : "") +
      barsHtml +
      (prof.serve_tip ? '<div class="ratio-hero" style="margin-bottom:10px;"><strong>Servis İpucu:</strong> ' + esc(prof.serve_tip) + "</div>" : "") +
      (item.notes ? '<div class="inv-meta" style="margin-bottom:8px;"><strong>Not:</strong> ' + esc(item.notes) + "</div>" : "") +
      relatedHtml;

    var shopBtn = document.getElementById("btnDrinkDetailShop");
    if (shopBtn) {
      shopBtn.addEventListener("click", function () {
        addToShoppingList(item.ingredient_key || "", title, item.category || "").then(function () {
          shopBtn.disabled = true;
          shopBtn.textContent = "✓ Alışveriş Listesinde";
        });
      });
    }

    body.querySelectorAll("[data-dd-recipe]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.getElementById("drinkDetailOverlay").classList.add("hidden");
        openRecipeModal(btn.getAttribute("data-dd-recipe"));
      });
    });

    document.getElementById("drinkDetailOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  function buildBarAccordionsHtml(secItems, activeSec) {
    var q = state.barSearch.trim().toLowerCase();
    var grouped = {};
    secItems.forEach(function (it) {
      if (state.barStockedOnly && !isItemStocked(it)) return;
      if (q) {
        var hay = [it.name, it.brand, it.category, it.ingredient_key, it.notes].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return;
      }
      var cat = it.category || activeSec.categories[activeSec.categories.length - 1];
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(it);
    });

    var orderedCats = activeSec.categories.filter(function (c) { return grouped[c] && grouped[c].length; })
      .concat(Object.keys(grouped).filter(function (c) { return activeSec.categories.indexOf(c) === -1; }).sort(compareTr));

    var secHasAnyStock = orderedCats.some(function (cat) {
      return grouped[cat].some(isItemStocked);
    });

    var accKeys = [];
    var accordionsHtml = orderedCats.map(function (cat, idx) {
      var list = grouped[cat].slice().sort(function (a, b) {
        if (state.barStockedFirst) {
          var sa = isItemStocked(a) ? 0 : 1;
          var sb = isItemStocked(b) ? 0 : 1;
          if (sa !== sb) return sa - sb;
        }
        return compareTr(itemDisplayTitle(a), itemDisplayTitle(b));
      });
      var stCount = list.filter(isItemStocked).length;
      var accKey = state.barSection + ":" + cat;
      accKeys.push(accKey);
      var isOpen;
      if (q) {
        isOpen = true;
      } else if (Object.prototype.hasOwnProperty.call(state.openAccordions, accKey)) {
        isOpen = Boolean(state.openAccordions[accKey]);
      } else {
        isOpen = secHasAnyStock ? stCount > 0 : idx === 0;
      }

      return (
        '<details class="inv-accordion" data-acc-key="' + esc(accKey) + '"' + (isOpen ? " open" : "") + ">" +
          '<summary class="inv-accordion-head">' +
            '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(cat) + "</span>" +
            '<span class="inv-accordion-meta"><span class="pill ' + (stCount > 0 ? "pill-ok" : "") + '">' + stCount + " / " + list.length + " stokta</span></span>" +
          "</summary>" +
          '<div class="inv-accordion-body"><div class="inv-list">' +
            list.map(renderInvRowHtml).join("") +
          "</div></div>" +
        "</details>"
      );
    }).join("");

    return { html: accordionsHtml, accKeys: accKeys };
  }

  function renderBarAccordions(container, accState) {
    var wrap = document.getElementById("barAccordionWrap");
    if (!wrap || !state.bootstrap) return;
    var inv = state.bootstrap.inventory || [];
    var secItems = inv.filter(function (it) { return getItemSection(it) === state.barSection; });
    var activeSec = BAR_SECTIONS[state.barSection] || BAR_SECTIONS.spirits;
    var built = buildBarAccordionsHtml(secItems, activeSec);
    accState.keys = built.accKeys;
    wrap.innerHTML = built.html || '<div class="empty-state">Bu bölümde filtreye uyan malzeme bulunamadı.</div>';

    var toggleAllBtn = document.getElementById("btnToggleAllAccordions");
    if (toggleAllBtn) {
      var allOpen = built.accKeys.length > 0 && built.accKeys.every(function (k) { return state.openAccordions[k] === true; });
      toggleAllBtn.textContent = allOpen ? "Tümünü Kapat" : "Tümünü Aç";
    }

    bindBarAccordionEvents(wrap);
  }

  function bindBarAccordionEvents(wrap) {
    wrap.querySelectorAll("[data-drink-detail]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-drink-detail");
        var item = (state.bootstrap.inventory || []).find(function (x) { return x.id === id; });
        if (item) openDrinkDetailModal(item);
      });
    });

    wrap.querySelectorAll("details.inv-accordion[data-acc-key]").forEach(function (det) {
      det.addEventListener("toggle", function () {
        state.openAccordions[det.getAttribute("data-acc-key")] = det.open;
      });
    });

    wrap.querySelectorAll("[data-inv-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-inv-id");
        var status = btn.getAttribute("data-status");
        apiFetch("./api/inventory/" + encodeURIComponent(id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: status })
        }).then(function () {
          showToast("Stok güncellendi: " + status);
          return loadBootstrap();
        }).catch(function (e) { showToast(e.message); });
      });
    });

    wrap.querySelectorAll("[data-cnt-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-cnt-id");
        var delta = Number(btn.getAttribute("data-delta"));
        var item = (state.bootstrap.inventory || []).find(function (x) { return x.id === id; });
        if (!item) return;
        var nextQty = Math.max(0, Number(item.quantity || 0) + delta);
        apiFetch("./api/inventory/" + encodeURIComponent(id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quantity: nextQty })
        }).then(function () {
          showToast((item.brand || item.name) + ": " + nextQty + " " + (item.unit || "adet"));
          return loadBootstrap();
        }).catch(function (e) { showToast(e.message); });
      });
    });

    wrap.querySelectorAll("[data-del-inv]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-del-inv");
        apiFetch("./api/inventory/" + encodeURIComponent(id), { method: "DELETE" })
          .then(function () { showToast("Ürün silindi"); return loadBootstrap(); })
          .catch(function (e) { showToast(e.message); });
      });
    });

    wrap.querySelectorAll("[data-bar-shop-name]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        addToShoppingList(
          btn.getAttribute("data-bar-shop-key") || "",
          btn.getAttribute("data-bar-shop-name") || "",
          btn.getAttribute("data-bar-shop-cat") || ""
        );
      });
    });
  }

  function renderBarTab() {
    var container = document.getElementById("tabBar");
    var inv = state.bootstrap.inventory || [];
    var stockedTotal = inv.filter(isItemStocked).length;
    document.getElementById("countInventory").textContent = stockedTotal + "/" + inv.length;

    var bySec = { spirits: [], beverages: [], other: [] };
    inv.forEach(function (it) {
      bySec[getItemSection(it)].push(it);
    });

    var subTabsHtml = ["spirits", "beverages", "other"].map(function (secKey) {
      var list = bySec[secKey];
      var stCount = list.filter(isItemStocked).length;
      return (
        '<button type="button" class="bar-subtab ' + (state.barSection === secKey ? "active" : "") + '" data-bar-sec="' + secKey + '">' +
          esc(BAR_SECTIONS[secKey].label) +
          ' <span class="tab-pill">' + stCount + "/" + list.length + "</span>" +
        "</button>"
      );
    }).join("");

    var activeSec = BAR_SECTIONS[state.barSection] || BAR_SECTIONS.spirits;
    var secItems = bySec[state.barSection] || [];
    var built = buildBarAccordionsHtml(secItems, activeSec);
    var accState = { keys: built.accKeys };
    var allOpen = built.accKeys.length > 0 && built.accKeys.every(function (k) { return state.openAccordions[k] === true; });

    var addFormTitle = state.barSection === "spirits"
      ? "+ Yeni Alkollü Şişe Ekle"
      : (state.barSection === "beverages" ? "+ Yeni İçecek / Şurup Ekle" : "+ Yeni Malzeme Ekle");

    var addFormBody = state.barSection === "spirits"
      ? (
        '<form id="formAddBarItem" class="form-grid">' +
          '<label class="field"><span>Tür Anahtarı (örn: votka, beyaz_rom)</span><input name="ingredient_key" list="barosSpiritKeys" required placeholder="beyaz_rom"></label>' +
          '<label class="field"><span>Marka (opsiyonel)</span><input name="brand" list="barosSpiritBrands" placeholder="Örn: Marka adı"></label>' +
          '<label class="field"><span>Ürün Adı</span><input name="name" required placeholder="Beyaz Rom"></label>' +
          '<label class="field"><span>Kategori</span><select name="category">' + activeSec.categories.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("") + "</select></label>" +
          '<label class="field"><span>ABV (%)</span><input name="abv" type="number" step="0.5" min="0" max="100" value="40"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">Şişe Ekle</button></div>' +
          '<datalist id="barosSpiritKeys">' +
            '<option value="votka"><option value="cin"><option value="tekila"><option value="mezcal">' +
            '<option value="beyaz_rom"><option value="koyu_rom"><option value="altin_rom"><option value="baharatli_rom">' +
            '<option value="viski"><option value="bourbon"><option value="rye_viski"><option value="iskoc_viski">' +
            '<option value="cointreau"><option value="aperol"><option value="campari"><option value="kahlua">' +
            '<option value="amaretto"><option value="murver_cicegi_likoru"><option value="kirmizi_sarap"><option value="beyaz_sarap">' +
            '<option value="roze_sarap"><option value="prosecco"><option value="raki"><option value="bira">' +
            '<option value="bugday_bira"><option value="ipa"><option value="guinness"><option value="konyak">' +
            '<option value="cachaca"><option value="sake"><option value="alkolsuz_cin">' +
          "</datalist>" +
          '<datalist id="barosSpiritBrands">' +
            '<option value="Absolut"><option value="Absolut Elyx"><option value="Belvedere"><option value="Grey Goose"><option value="Ketel One">' +
            '<option value="Beefeater"><option value="Tanqueray"><option value="Tanqueray No. TEN"><option value="Hendrick\'s">' +
            '<option value="Gin Mare"><option value="Malfy Con Limone"><option value="Malfy Con Arancia"><option value="Malfy Gin Rosa"><option value="Roku Gin"><option value="Monkey 47">' +
            '<option value="Olmeca Altos Blanco"><option value="Don Julio Blanco"><option value="Espolòn Blanco"><option value="Patrón Silver">' +
            '<option value="Bacardi Carta Blanca"><option value="Havana Club 3 Años"><option value="Havana Club 7 Años"><option value="Diplomático Reserva Exclusiva">' +
            '<option value="Jameson"><option value="Maker\'s Mark"><option value="Bulleit Bourbon"><option value="Monkey Shoulder">' +
            '<option value="Cointreau"><option value="Grand Marnier"><option value="St-Germain"><option value="Disaronno">' +
            '<option value="Yeni Rakı"><option value="Tekirdağ Altın Seri"><option value="Beylerbeyi Göbek"><option value="Kulüp Rakı"><option value="Efes Pilsen">' +
          "</datalist>" +
        "</form>"
      )
      : (
        '<form id="formAddBarItem" class="form-grid">' +
          '<label class="field"><span>Tür Anahtarı (örn: tonik, salatalik)</span><input name="ingredient_key" required placeholder="tonik"></label>' +
          '<label class="field"><span>Marka / Çeşit (opsiyonel)</span><input name="brand" placeholder="Örn: Niğde Gazozu"></label>' +
          '<label class="field"><span>Malzeme Adı</span><input name="name" required placeholder="Frambuazlı Gazoz"></label>' +
          '<label class="field"><span>Kategori</span><select name="category">' + activeSec.categories.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("") + "</select></label>" +
          '<label class="field"><span>Adet</span><input name="quantity" type="number" min="0" max="999" value="1"></label>' +
          '<label class="field"><span>Birim</span><input name="unit" value="şişe" placeholder="şişe / adet / kutu"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">Malzeme Ekle</button></div>' +
        "</form>"
      );

    container.innerHTML =
      '<div class="page-head-row" style="margin-bottom:10px;"><div><h1 class="page-title">Barım</h1><p class="panel-sub">Tadım profilini ve eşleşen kokteylleri görmek için herhangi bir içki adına dokunun. Liste varsayılan olarak A → Z sıralıdır.</p></div></div>' +
      '<div class="bar-subtabs" role="tablist" aria-label="Barım kategorileri">' + subTabsHtml + "</div>" +
      '<div class="bar-toolbar">' +
        '<input id="barSearchInput" class="search-input" type="search" placeholder="Envanterde ara..." value="' + esc(state.barSearch) + '">' +
        '<button id="btnBarStockedOnly" class="chip ' + (state.barStockedOnly ? "active" : "") + '" type="button" aria-pressed="' + (state.barStockedOnly ? "true" : "false") + '">Sadece Stoktakiler</button>' +
        '<button id="btnBarStockedFirst" class="chip ' + (state.barStockedFirst ? "active" : "") + '" type="button" aria-pressed="' + (state.barStockedFirst ? "true" : "false") + '">Stoktakiler Üstte</button>' +
        '<button id="btnToggleAllAccordions" class="btn btn-sm" type="button">' + (allOpen ? "Tümünü Kapat" : "Tümünü Aç") + "</button>" +
      "</div>" +
      '<div id="barAccordionWrap">' +
        (built.html || '<div class="empty-state">Bu bölümde filtreye uyan malzeme bulunamadı.</div>') +
      "</div>" +
      '<details class="add-form-accordion">' +
        "<summary>" + esc(addFormTitle) + ' <span aria-hidden="true">▸</span></summary>' +
        '<div class="add-form-accordion-body">' + addFormBody + "</div>" +
      "</details>";

    bindBarEvents(container, accState);
  }

  function bindBarEvents(container, accState) {
    container.querySelectorAll("[data-bar-sec]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.barSection = btn.getAttribute("data-bar-sec");
        renderBarTab();
      });
    });

    var barSearch = document.getElementById("barSearchInput");
    if (barSearch) {
      barSearch.addEventListener("input", function (ev) {
        state.barSearch = ev.target.value;
        renderBarAccordions(container, accState);
      });
    }

    var stockToggle = document.getElementById("btnBarStockedOnly");
    if (stockToggle) {
      stockToggle.addEventListener("click", function () {
        state.barStockedOnly = !state.barStockedOnly;
        stockToggle.classList.toggle("active", state.barStockedOnly);
        stockToggle.setAttribute("aria-pressed", state.barStockedOnly ? "true" : "false");
        renderBarAccordions(container, accState);
      });
    }

    var stockFirstToggle = document.getElementById("btnBarStockedFirst");
    if (stockFirstToggle) {
      stockFirstToggle.addEventListener("click", function () {
        state.barStockedFirst = !state.barStockedFirst;
        stockFirstToggle.classList.toggle("active", state.barStockedFirst);
        stockFirstToggle.setAttribute("aria-pressed", state.barStockedFirst ? "true" : "false");
        renderBarAccordions(container, accState);
      });
    }

    var toggleAllBtn = document.getElementById("btnToggleAllAccordions");
    if (toggleAllBtn) {
      toggleAllBtn.addEventListener("click", function () {
        var keys = accState.keys || [];
        var allOpen = keys.length > 0 && keys.every(function (k) { return state.openAccordions[k] === true; });
        var next = !allOpen;
        keys.forEach(function (k) { state.openAccordions[k] = next; });
        renderBarAccordions(container, accState);
      });
    }

    var wrap = document.getElementById("barAccordionWrap");
    if (wrap) bindBarAccordionEvents(wrap);

    var addForm = document.getElementById("formAddBarItem");
    if (addForm) {
      addForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var fd = new FormData(ev.target);
        var isSpirit = state.barSection === "spirits";
        var cat = String(fd.get("category") || "");
        var payload = isSpirit
          ? {
              ingredient_key: fd.get("ingredient_key"),
              brand: fd.get("brand") || "",
              name: fd.get("name"),
              category: cat,
              track_mode: "level",
              status: "Dolu",
              abv: Number(fd.get("abv") || 40)
            }
          : {
              ingredient_key: fd.get("ingredient_key"),
              brand: fd.get("brand") || "",
              name: fd.get("name"),
              category: cat,
              track_mode: "count",
              quantity: Number(fd.get("quantity") || 1),
              unit: fd.get("unit") || "adet",
              low_threshold: 1,
              abv: 0
            };
        state.openAccordions[state.barSection + ":" + cat] = true;
        apiFetch("./api/inventory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }).then(function () {
          showToast("Ürün eklendi");
          return loadBootstrap();
        }).catch(function (e) { showToast(e.message); });
      });
    }
  }

  /* Profile, Theme, Data Transfer & Rules Modal */
  function openProfileModal() {
    renderProfileModal();
    document.getElementById("profileModalOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  function renderProfileModal() {
    if (!state.bootstrap) return;
    var profile = state.bootstrap.profile || { owner_name: "Ev Barım", preferences_note: "", substitutions: [], avoid_rules: [] };
    var sel = document.getElementById("themeSelect");
    if (sel) {
      var saved = "auto";
      try { saved = localStorage.getItem("baros_theme") || "auto"; } catch (e) {}
      sel.value = saved;
    }

    var subsHtml = (profile.substitutions || []).map(function (sub) {
      return (
        '<div class="rule-item">' +
          '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;">' +
            '<input type="checkbox" data-sub-toggle="' + esc(sub.id) + '" ' + (sub.enabled ? "checked" : "") + ">" +
            '<span><strong>' + esc(sub.from_name) + " → " + esc(sub.to_name) + '</strong> <span class="inv-meta">(' + esc(sub.label) + ")</span>" +
              (sub.note ? '<div class="inv-meta">' + esc(sub.note) + "</div>" : "") +
            "</span>" +
          "</label>" +
          '<button class="btn btn-sm btn-danger" type="button" data-del-sub="' + esc(sub.id) + '">Sil</button>' +
        "</div>"
      );
    }).join("");

    var avoidHtml = (profile.avoid_rules || []).length
      ? profile.avoid_rules.map(function (rule) {
          return (
            '<div class="rule-item">' +
              '<div><span class="pill pill-danger">⚠ ' + esc(rule.label) + '</span> <strong>' + esc(rule.ingredient_key) + "</strong>" +
                (rule.reason ? '<div class="inv-meta">' + esc(rule.reason) + "</div>" : "") +
              "</div>" +
              '<button class="btn btn-sm btn-danger" type="button" data-del-avoid="' + esc(rule.id) + '">Sil</button>' +
            "</div>"
          );
        }).join("")
      : '<div class="inv-meta">Henüz kaçınılan malzeme uyarısı yok. (Örn. <code>campari</code> → <em>"Ev sahibi sevmiyor"</em>)</div>';

    var invAll = state.bootstrap.inventory || [];
    var recsAll = state.bootstrap.recipes || [];
    var stockedSpirits = invAll.filter(function (it) { return getItemSection(it) === "spirits" && isItemStocked(it); }).length;
    var lowSpirits = invAll.filter(function (it) { return getItemSection(it) === "spirits" && it.status === "Dipte"; }).length;
    var stockedNonSpirits = invAll.filter(function (it) { return getItemSection(it) !== "spirits" && isItemStocked(it); }).length;
    var makeableCount = recsAll.filter(function (r) { return r.can_make; }).length;
    var totalMade = recsAll.reduce(function (sum, r) { return sum + Number(r.made_count || 0); }, 0);
    var topMade = recsAll.slice().filter(function (r) { return Number(r.made_count || 0) > 0; })
      .sort(function (a, b) { return Number(b.made_count || 0) - Number(a.made_count || 0); })[0] || null;
    var topRated = recsAll.slice().filter(function (r) { return Number(r.rating || 0) > 0; })
      .sort(function (a, b) { return Number(b.rating || 0) - Number(a.rating || 0); })[0] || null;
    var topOrdered = recsAll.slice().filter(function (r) { return Number(r.order_count || 0) > 0; })
      .sort(function (a, b) { return Number(b.order_count || 0) - Number(a.order_count || 0); })[0] || null;

    var highlights = [];
    if (topMade) highlights.push('<span class="pill pill-sub">En Çok Hazırlanan: ' + esc(topMade.name) + " (" + topMade.made_count + "×)</span>");
    if (topRated) highlights.push('<span class="pill pill-ok">En Yüksek Puan: ' + esc(topRated.name) + " (" + topRated.rating + "★)</span>");
    if (topOrdered) highlights.push('<span class="pill">En Çok Sipariş: ' + esc(topOrdered.name) + " (" + topOrdered.order_count + "×)</span>");
    if (lowSpirits > 0) highlights.push('<span class="pill pill-warn">Dipte Şişe: ' + lowSpirits + "</span>");

    var statsHtml =
      '<div class="panel" style="margin-bottom:14px;">' +
        '<div class="panel-head" style="margin-bottom:10px;"><div><h3 class="panel-title">Ev Barı Özeti</h3><p class="panel-sub">Stok, hazırlama ve favori istatistiklerin</p></div></div>' +
        '<div class="bar-stats-grid">' +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + stockedSpirits + '</span><span class="bar-stat-label">Alkollü Şişe</span></div>' +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + stockedNonSpirits + '</span><span class="bar-stat-label">Mikser &amp; Malzeme</span></div>' +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + makeableCount + "/" + recsAll.length + '</span><span class="bar-stat-label">Hazır Tarif</span></div>' +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + totalMade + '</span><span class="bar-stat-label">Toplam Hazırlama</span></div>' +
        "</div>" +
        (highlights.length ? '<div class="bar-stats-highlights">' + highlights.join("") + "</div>" : "") +
      "</div>";

    var box = document.getElementById("profileDynamicContent");
    box.innerHTML =
      statsHtml +
      '<div class="panel" style="margin-bottom:14px;">' +
        '<div class="panel-head">' +
          '<div>' +
            '<h3 class="panel-title">Profil &amp; Veri Aktarımı</h3>' +
            '<p class="panel-sub">Kişisel envanter, markalar, kurallar, notlar ve alışveriş listesini JSON olarak yedekleyin veya yükleyin.</p>' +
          "</div>" +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button id="btnExportProfile" class="btn btn-sm" type="button">JSON Dışa Aktar</button>' +
            '<label class="btn btn-sm btn-primary" style="cursor:pointer;">JSON İçe Aktar<input id="inputImportProfile" type="file" accept=".json,application/json" hidden></label>' +
          "</div>" +
        "</div>" +
        '<form id="formOwnerProfile" class="form-grid">' +
          '<label class="field"><span>Profil Adı</span><input id="ownerNameInput" type="text" maxlength="80" value="' + esc(profile.owner_name) + '"></label>' +
          '<label class="field"><span>Genel Tercih Notu</span><input id="ownerPrefInput" type="text" maxlength="600" value="' + esc(profile.preferences_note || "") + '"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">Profili Kaydet</button></div>' +
        "</form>" +
      "</div>" +

      '<div class="panel" style="margin-bottom:14px;">' +
        '<div class="panel-head"><div><h3 class="panel-title">Aktif İkame Kuralları</h3><p class="panel-sub">Eksik malzeme yerine elinizdeki alternatifi otomatik eşleştirir.</p></div></div>' +
        '<div class="rule-list">' + subsHtml + "</div>" +
        '<form id="formAddSub" class="form-grid">' +
          '<label class="field"><span>Kaynak Anahtar</span><input name="from_key" required placeholder="lime_suyu"></label>' +
          '<label class="field"><span>Kaynak Adı</span><input name="from_name" required placeholder="Lime Suyu"></label>' +
          '<label class="field"><span>Hedef Anahtar</span><input name="to_key" required placeholder="limon_suyu"></label>' +
          '<label class="field"><span>Hedef Adı</span><input name="to_name" required placeholder="Limon"></label>' +
          '<label class="field"><span>Rozet Etiketi</span><input name="label" required placeholder="İkame: Limon"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">+ Kural Ekle</button></div>' +
        "</form>" +
      "</div>" +

      '<div class="panel" style="margin-bottom:0;">' +
        '<div class="panel-head"><div><h3 class="panel-title">Kaçınılan Malzeme Uyarıları</h3><p class="panel-sub">Tarifleri gizlemez; konuklar isteyebileceği için kartlarda uyarı rozeti çıkarır.</p></div></div>' +
        '<div class="rule-list">' + avoidHtml + "</div>" +
        '<form id="formAddAvoid" class="form-grid">' +
          '<label class="field"><span>Malzeme Anahtarı</span><input name="ingredient_key" required placeholder="campari"></label>' +
          '<label class="field"><span>Uyarı Etiketi</span><input name="label" required placeholder="Ev sahibi sevmiyor"></label>' +
          '<label class="field"><span>Sebep (opsiyonel)</span><input name="reason" placeholder="Yoğun bitter tadı tercih edilmiyor"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">+ Uyarı Ekle</button></div>' +
        "</form>" +
      "</div>";

    bindProfileEvents(box);
  }

  function bindProfileEvents(box) {
    document.getElementById("formOwnerProfile").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var p = Object.assign({}, state.bootstrap.profile, {
        owner_name: document.getElementById("ownerNameInput").value.trim() || "Ev Barım",
        preferences_note: document.getElementById("ownerPrefInput").value.trim()
      });
      saveProfile(p, "Profil kaydedildi");
    });

    document.getElementById("btnExportProfile").addEventListener("click", function () {
      fetch("./api/profile/export")
        .then(function (r) { return r.blob(); })
        .then(function (blob) {
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "baros-profile.json";
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          showToast("Profil JSON indirildi");
        })
        .catch(function () { showToast("Dışa aktarma başarısız"); });
    });

    document.getElementById("inputImportProfile").addEventListener("change", function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      file.text().then(function (txt) {
        var parsed = JSON.parse(txt);
        return apiFetch("./api/profile/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed)
        });
      }).then(function (res) {
        showToast("Profil içe aktarıldı (" + res.inventory_count + " ürün)");
        return loadBootstrap();
      }).catch(function (e) {
        showToast("İçe aktarma hatası: " + e.message);
      });
      ev.target.value = "";
    });

    box.querySelectorAll("[data-sub-toggle]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var id = cb.getAttribute("data-sub-toggle");
        var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
        p.substitutions.forEach(function (s) { if (s.id === id) s.enabled = cb.checked; });
        saveProfile(p, "İkame kuralı güncellendi");
      });
    });

    box.querySelectorAll("[data-del-sub]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-del-sub");
        var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
        p.substitutions = p.substitutions.filter(function (s) { return s.id !== id; });
        saveProfile(p, "İkame kuralı silindi");
      });
    });

    document.getElementById("formAddSub").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var fd = new FormData(ev.target);
      var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
      p.substitutions.push({
        id: "sub-" + Date.now(),
        from_key: String(fd.get("from_key")).trim().toLowerCase(),
        from_name: String(fd.get("from_name")).trim(),
        to_key: String(fd.get("to_key")).trim().toLowerCase(),
        to_name: String(fd.get("to_name")).trim(),
        label: String(fd.get("label")).trim(),
        note: "",
        enabled: true
      });
      saveProfile(p, "İkame kuralı eklendi");
    });

    box.querySelectorAll("[data-del-avoid]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-del-avoid");
        var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
        p.avoid_rules = (p.avoid_rules || []).filter(function (a) { return a.id !== id; });
        saveProfile(p, "Uyarı kuralı silindi");
      });
    });

    document.getElementById("formAddAvoid").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var fd = new FormData(ev.target);
      var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
      p.avoid_rules = p.avoid_rules || [];
      p.avoid_rules.push({
        id: "avoid-" + Date.now(),
        ingredient_key: String(fd.get("ingredient_key")).trim().toLowerCase(),
        label: String(fd.get("label")).trim(),
        reason: String(fd.get("reason") || "").trim()
      });
      saveProfile(p, "Uyarı kuralı eklendi");
    });
  }

  function saveProfile(profileObj, msg) {
    return apiFetch("./api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profileObj)
    }).then(function () {
      showToast(msg);
      return loadBootstrap();
    }).then(function () {
      if (!document.getElementById("profileModalOverlay").classList.contains("hidden")) {
        renderProfileModal();
      }
    }).catch(function (e) { showToast(e.message); });
  }

  /* Shopping List Page */
  function renderShoppingPage() {
    updateShoppingBadge();
    var body = document.getElementById("shoppingPageBody");
    if (!body) return;
    var items = state.shopping || [];
    var pending = items.filter(function (s) { return !s.checked; }).sort(function (a, b) {
      return compareTr(a.name, b.name);
    });
    var checked = items.filter(function (s) { return s.checked; }).sort(function (a, b) {
      return compareTr(a.name, b.name);
    });

    function rowHtml(it) {
      return (
        '<div class="shopping-item ' + (it.checked ? "checked" : "") + '">' +
          '<div class="shopping-item-top">' +
            '<label class="shopping-check-label">' +
              '<input type="checkbox" data-shop-toggle="' + esc(it.id) + '" ' + (it.checked ? "checked" : "") + ">" +
              '<span style="min-width:0;">' +
                '<div class="shopping-name" style="font-weight:700;font-size:0.9rem;">' + esc(it.name) + "</div>" +
                (it.category || it.note ? '<div class="inv-meta">' + [it.category, it.note].filter(Boolean).map(esc).join(" · ") + "</div>" : "") +
              "</span>" +
            "</label>" +
            '<button class="btn btn-sm btn-danger" type="button" data-shop-del="' + esc(it.id) + '" aria-label="Sil">Sil</button>' +
          "</div>" +
          (!it.checked
            ? '<div class="shopping-actions"><button class="btn btn-sm btn-primary" type="button" data-shop-restock="' + esc(it.id) + '">Alındı → Barıma Ekle</button></div>'
            : "") +
        "</div>"
      );
    }

    var suggestions = ((state.bootstrap && state.bootstrap.knowledge && state.bootstrap.knowledge.shopping_suggestions) || []);
    var suggestHtml = "";
    if (suggestions.length) {
      var byTier = {};
      var tierOrder = [];
      suggestions.forEach(function (entry) {
        var isObj = entry && typeof entry === "object";
        var tier = isObj && entry.tier ? entry.tier : "Genel Öneriler";
        if (!byTier[tier]) {
          byTier[tier] = [];
          tierOrder.push(tier);
        }
        byTier[tier].push({
          name: isObj ? String(entry.name || "").trim() : String(entry).split("—")[0].trim().slice(0, 80),
          key: isObj ? String(entry.ingredient_key || "") : "",
          cat: isObj ? String(entry.category || "") : "",
          desc: isObj ? (entry.reason || "") : String(entry)
        });
      });

      var tierBlocks = tierOrder.map(function (tier) {
        var rows = byTier[tier].slice().sort(function (a, b) {
          return compareTr(a.name, b.name);
        }).map(function (s) {
          var inList = isInShoppingList(s.key, s.name);
          return (
            '<div class="shopping-suggest-row">' +
              '<span style="min-width:0;flex:1;">' +
                "<strong>" + esc(s.name) + "</strong>" +
                (s.desc ? '<div class="inv-meta">' + (s.cat ? esc(s.cat) + " · " : "") + esc(s.desc) + "</div>" : "") +
              "</span>" +
              '<button class="btn btn-sm" type="button" data-shop-quick="' + esc(s.name) + '" data-shop-quick-key="' + esc(s.key) + '" data-shop-quick-cat="' + esc(s.cat) + '" ' + (inList ? "disabled" : "") + ">" +
                (inList ? "✓ Listede" : "+ Ekle") +
              "</button>" +
            "</div>"
          );
        }).join("");
        return '<div class="shopping-section-head">' + esc(tier) + "</div>" + rows;
      }).join("");

      suggestHtml =
        '<details class="shopping-suggest-box"' + (!items.length ? " open" : "") + ">" +
          '<summary>BarOS Önerileri (' + suggestions.length + ") ▸</summary>" +
          '<div class="shopping-suggest-list">' + tierBlocks + "</div>" +
        "</details>";
    }

    var html = "";
    if (!items.length) {
      html = '<div class="empty-state">Alışveriş listeniz boş. Eksik Malzemeli sekmesinden, Barım detaylarından veya yukarıdaki kutudan ekleme yapabilirsiniz.</div>';
    } else {
      if (pending.length) {
        html += '<div class="shopping-section-head">Alınacaklar (' + pending.length + ')</div>' +
          '<div class="shopping-list-grid">' + pending.map(rowHtml).join("") + "</div>";
      } else {
        html += '<div class="inv-meta" style="text-align:center;padding:8px;">Tüm ürünler işaretlendi!</div>';
      }
      if (checked.length) {
        html += '<div class="shopping-section-head" style="margin-top:12px;">Alınanlar (' + checked.length + ")</div>" +
          '<div class="shopping-list-grid">' + checked.map(rowHtml).join("") + "</div>";
      }
    }

    body.innerHTML = html + suggestHtml;

    body.querySelectorAll("[data-shop-toggle]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var id = cb.getAttribute("data-shop-toggle");
        apiFetch("./api/shopping/" + encodeURIComponent(id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ checked: cb.checked })
        }).then(function () { return loadBootstrap(); })
          .catch(function (e) { showToast(e.message); });
      });
    });

    body.querySelectorAll("[data-shop-del]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-shop-del");
        apiFetch("./api/shopping/" + encodeURIComponent(id), { method: "DELETE" })
          .then(function () { showToast("Listeden silindi"); return loadBootstrap(); })
          .catch(function (e) { showToast(e.message); });
      });
    });

    body.querySelectorAll("[data-shop-restock]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-shop-restock");
        apiFetch("./api/shopping/" + encodeURIComponent(id) + "/restock", { method: "POST" })
          .then(function (res) {
            var invName = (res.inventory_item && (res.inventory_item.brand || res.inventory_item.name)) || "Ürün";
            showToast(invName + " barınıza eklendi!");
            return loadBootstrap();
          })
          .catch(function (e) { showToast(e.message); });
      });
    });

    body.querySelectorAll("[data-shop-quick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        addToShoppingList(
          btn.getAttribute("data-shop-quick-key") || "",
          btn.getAttribute("data-shop-quick") || "",
          btn.getAttribute("data-shop-quick-cat") || ""
        );
      });
    });
  }

  /* Recipe Detail Modal + Barmen Modu + Wake Lock */
  function releaseWakeLock() {
    if (state.wakeLock) {
      try { state.wakeLock.release(); } catch (e) {}
      state.wakeLock = null;
    }
  }

  function toggleWakeLock(btnEl) {
    if (state.wakeLock) {
      releaseWakeLock();
      if (btnEl) {
        btnEl.textContent = "Ekranı Açık Tut";
        btnEl.classList.remove("btn-wake-active");
      }
      showToast("Ekran açık tutma kapatıldı");
      return;
    }
    if (!navigator.wakeLock || typeof navigator.wakeLock.request !== "function") {
      showToast("Bu tarayıcı ekran açık tutmayı desteklemiyor.");
      return;
    }
    navigator.wakeLock.request("screen").then(function (sentinel) {
      state.wakeLock = sentinel;
      sentinel.addEventListener("release", function () {
        state.wakeLock = null;
        var b = document.getElementById("btnWakeLock");
        if (b) {
          b.textContent = "Ekranı Açık Tut";
          b.classList.remove("btn-wake-active");
        }
      });
      if (btnEl) {
        btnEl.textContent = "Ekran Açık ✓";
        btnEl.classList.add("btn-wake-active");
      }
      showToast("Ekran açık tutuluyor");
    }).catch(function () {
      showToast("Ekran açık tutulamadı.");
    });
  }

  function markRecipeMade(recipeId) {
    apiFetch("./api/recipes/" + encodeURIComponent(recipeId) + "/made", {
      method: "POST"
    }).then(function (res) {
      showToast("Afiyet olsun! Hazırlama sayacı: " + (res.made_count || 1));
      return loadBootstrap();
    }).then(function () {
      var updated = (state.bootstrap.recipes || []).find(function (x) { return x.id === recipeId; });
      if (updated && !document.getElementById("recipeModalOverlay").classList.contains("hidden")) {
        renderRecipeModal(updated);
      }
    }).catch(function (e) { showToast(e.message); });
  }

  function openRecipeModal(recipeId) {
    var r = (state.bootstrap.recipes || []).find(function (x) { return x.id === recipeId; });
    if (!r) return;
    state.activeRecipeId = recipeId;
    state.multiplier = 1;
    state.prepMode = false;
    state.prepChecked = {};
    renderRecipeModal(r);
    document.getElementById("recipeModalOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  function renderRecipeModal(r) {
    document.getElementById("recipeModalTitle").textContent = r.name;
    document.getElementById("recipeModalSubtitle").textContent =
      r.category + " · " + (r.style || "Klasik") + " · " + r.method + " · " + r.glass + " · " + formatAbv(r.estimated_abv);

    var multBtns = [1, 2, 4, 6].map(function (m) {
      return '<button type="button" class="btn btn-sm ' + (state.multiplier === m ? "btn-primary" : "") + '" data-mult="' + m + '">' + m + "x</button>";
    }).join("");
    var madeCount = Number(r.made_count || 0);
    var madeLabel = madeCount > 0 ? ("Hazırladım (" + madeCount + ")") : "Hazırladım ✓";

    var body = document.getElementById("recipeModalBody");

    if (state.prepMode) {
      var prepRows = (r.ingredients || []).map(function (ing, idx) {
        var checked = Boolean(state.prepChecked[idx]);
        var topBrand = (ing.available_brands && ing.available_brands.length)
          ? (ing.available_brands[0].brand || "")
          : "";
        var noteBits = [];
        if (topBrand) noteBits.push(esc(topBrand));
        if (ing.used_substitution && ing.substitution_label) noteBits.push(esc(ing.substitution_label));
        if (!ing.in_stock && !ing.optional) noteBits.push('<span style="color:var(--danger);">Stokta yok</span>');
        return (
          '<label class="prep-ing-item ' + (checked ? "checked" : "") + '" data-prep-idx="' + idx + '">' +
            '<input type="checkbox" ' + (checked ? "checked" : "") + ">" +
            '<div class="prep-ing-main">' +
              '<div class="prep-ing-name">' + esc(ing.name) + "</div>" +
              (noteBits.length ? '<div class="inv-meta">' + noteBits.join(" · ") + "</div>" : "") +
            "</div>" +
            '<span class="prep-ing-amt">' + esc(formatIngredientAmount(ing, state.multiplier, state.unit)) + "</span>" +
          "</label>"
        );
      }).join("");

      var metaBits = ['<span class="pill">Kadeh: ' + esc(r.glass || "-") + "</span>"];
      if (r.ice_note) metaBits.push('<span class="pill">Buz: ' + esc(r.ice_note) + "</span>");
      if (r.garnish) metaBits.push('<span class="pill">Garnitür: ' + esc(r.garnish) + "</span>");
      var wakeActive = Boolean(state.wakeLock);

      body.innerHTML =
        '<div class="prep-mode-wrap">' +
          '<div class="prep-mode-toolbar">' +
            '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">' + multBtns + "</div>" +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
              '<button id="btnWakeLock" class="btn btn-sm ' + (wakeActive ? "btn-wake-active" : "") + '" type="button">' + (wakeActive ? "Ekran Açık ✓" : "Ekranı Açık Tut") + "</button>" +
              '<button id="btnMarkMade" class="btn btn-primary btn-sm" type="button">' + esc(madeCount > 0 ? ("Hazırladım +1 (" + madeCount + ")") : "Hazırladım (+1)") + "</button>" +
              '<button id="btnTogglePrepMode" class="btn btn-sm" type="button">← Detay</button>' +
            "</div>" +
          "</div>" +
          '<div class="prep-meta-strip">' + metaBits.join("") + "</div>" +
          '<div class="prep-ing-list">' + prepRows + "</div>" +
          '<div class="prep-steps-box">' +
            '<div class="recipe-meta-label" style="margin-bottom:6px;">Hazırlanış (' + esc(r.method || "Shake") + ")</div>" +
            esc(r.instructions || "") +
            (r.adaptation_note ? '<div class="inv-meta" style="margin-top:8px;"><strong>Not:</strong> ' + esc(r.adaptation_note) + "</div>" : "") +
          "</div>" +
        "</div>";

      body.querySelectorAll("[data-mult]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.multiplier = Number(btn.getAttribute("data-mult"));
          renderRecipeModal(r);
        });
      });
      body.querySelectorAll("[data-prep-idx]").forEach(function (lbl) {
        var idx = Number(lbl.getAttribute("data-prep-idx"));
        var cb = lbl.querySelector('input[type="checkbox"]');
        cb.addEventListener("change", function () {
          state.prepChecked[idx] = cb.checked;
          lbl.classList.toggle("checked", cb.checked);
        });
      });
      document.getElementById("btnWakeLock").addEventListener("click", function () {
        toggleWakeLock(this);
      });
      document.getElementById("btnMarkMade").addEventListener("click", function () {
        markRecipeMade(r.id);
      });
      document.getElementById("btnTogglePrepMode").addEventListener("click", function () {
        state.prepMode = false;
        releaseWakeLock();
        renderRecipeModal(r);
      });
      return;
    }

    var menuIds = (state.bootstrap.menu && state.bootstrap.menu.recipe_ids) || [];
    var inMenu = menuIds.indexOf(r.id) !== -1;

    var badges = [stylePillHtml(r.style)];
    if (madeCount > 0) badges.push('<span class="pill pill-ok">' + madeCount + "× hazırlandı</span>");
    if (r.has_low_stock) badges.push('<span class="pill pill-warn">Stok Dipte: ' + esc(r.low_stock_items.join(", ")) + "</span>");
    (r.substitutions_used || []).forEach(function (s) {
      badges.push('<span class="pill pill-sub">' + esc(s.badge_label) + "</span>");
    });
    (r.avoid_warnings || []).forEach(function (w) {
      badges.push('<span class="pill pill-danger">⚠ ' + esc(w.label) + " (" + esc(w.ingredient_name) + ")</span>");
    });

    var ingRows = (r.ingredients || []).map(function (ing) {
      var brandChips = "";
      if (ing.available_brands && ing.available_brands.length) {
        brandChips = '<div class="brand-chips">' +
          ing.available_brands.map(function (b) {
            var lbl = (b.is_recommended ? "★ " : "") + b.brand;
            if (b.track_mode === "count") lbl += " (" + b.quantity + " " + b.unit + ")";
            else lbl += " (" + b.status + ")";
            var cls = "brand-chip" + (b.is_recommended ? " rec" : "") + (b.is_low ? " low" : "");
            return '<span class="' + cls + '">' + esc(lbl) + "</span>";
          }).join("") +
        "</div>";
      } else if (!ing.in_stock && !ing.optional) {
        var inList = isInShoppingList(ing.ingredient_key, ing.name);
        brandChips =
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
            '<span class="inv-meta" style="color:var(--danger);">Stokta yok</span>' +
            '<button type="button" class="btn btn-sm ' + (inList ? "" : "btn-primary") + '" data-modal-shop-key="' + esc(ing.ingredient_key) + '" data-modal-shop-name="' + esc(ing.name) + '" ' + (inList ? "disabled" : "") + ">" +
              (inList ? "✓ Listede" : "+ Listeye Ekle") +
            "</button>" +
          "</div>";
      }

      var subInfo = ing.used_substitution
        ? ' <span class="pill pill-sub" style="padding:1px 6px;">' + esc(ing.substitution_label) + "</span>"
        : "";

      return (
        '<div class="ing-row ' + (!ing.in_stock && !ing.optional ? "missing" : "") + '">' +
          '<div class="ing-main">' +
            '<span><strong>' + esc(ing.name) + "</strong>" + subInfo + "</span>" +
            '<span class="ing-amount">' + esc(formatIngredientAmount(ing, state.multiplier, state.unit)) + "</span>" +
          "</div>" +
          brandChips +
        "</div>"
      );
    }).join("");

    var currentRating = r.rating || 0;
    var starsHtml = [1, 2, 3, 4, 5].map(function (n) {
      return '<button type="button" class="star-btn ' + (n <= currentRating ? "lit" : "") + '" data-star="' + n + '" aria-label="' + n + ' yıldız">★</button>';
    }).join("");

    var metaItems = [];
    if (r.ice_note) metaItems.push('<div class="recipe-meta-item"><span class="recipe-meta-label">Buz / Servis</span><span class="recipe-meta-val">' + esc(r.ice_note) + "</span></div>");
    if (r.garnish) metaItems.push('<div class="recipe-meta-item"><span class="recipe-meta-label">Garnitür</span><span class="recipe-meta-val">' + esc(r.garnish) + "</span></div>");
    if (r.pairing) metaItems.push('<div class="recipe-meta-item"><span class="recipe-meta-label">Eşleştirme</span><span class="recipe-meta-val">' + esc(r.pairing) + "</span></div>");

    body.innerHTML =
      '<div class="detail-hero">' +
        '<div class="detail-art-box">' +
          window.BarOSVisuals.renderCocktailVisual(r) +
          '<div class="detail-art-actions">' +
            '<label class="btn btn-sm" style="cursor:pointer;">Fotoğraf Yükle<input id="inputRecipeImage" type="file" accept="image/*" hidden></label>' +
            (r.image_url ? '<button id="btnDeleteRecipeImage" class="btn btn-sm btn-danger" type="button">Sil</button>' : "") +
          "</div>" +
        "</div>" +
        '<div style="display:flex;flex-direction:column;gap:10px;">' +
          '<p style="margin:0;color:var(--text-soft);">' + esc(r.description) + "</p>" +
          (r.story ? '<p class="recipe-story-box">' + esc(r.story) + "</p>" : "") +
          (badges.length ? '<div class="card-badges">' + badges.join("") + "</div>" : "") +
          (metaItems.length ? '<div class="recipe-meta-grid">' + metaItems.join("") + "</div>" : "") +
          '<div class="multiplier-bar">' +
            '<span class="inv-meta" style="margin-right:4px;">Porsiyon:</span>' + multBtns +
            '<button id="btnTogglePrepMode" class="btn btn-primary btn-sm" type="button">Barmen Modu</button>' +
            '<button id="btnMarkMade" class="btn btn-sm" type="button">' + esc(madeLabel) + "</button>" +
            '<button id="btnEditRecipe" class="btn btn-sm" type="button">Düzenle</button>' +
            '<button id="btnToggleMenuMembership" class="btn btn-sm" type="button" style="margin-left:auto;">' +
              (inMenu ? "Menüden Çıkar" : "+ Misafir Menüsüne Ekle") +
            "</button>" +
          "</div>" +
          ((r.source === "custom" || r.source === "ai") ? '<div><button id="btnDeleteRecipe" class="btn btn-sm btn-danger" type="button">Bu Özel Tarifi Sil</button></div>' : "") +
        "</div>" +
      "</div>" +

      '<div class="detail-radar-wrap">' +
        '<div>' +
          '<h3 style="margin:0 0 6px;font-family:var(--serif);">Malzemeler &amp; Stoktaki Markalar (' + state.multiplier + "x)</h3>" +
          '<div class="ing-list">' + ingRows + "</div>" +
        "</div>" +
        '<div class="radar-box">' + window.BarOSRadar.renderRadarSvg(r.taste, 200) + "</div>" +
      "</div>" +

      '<div style="margin-top:12px;">' +
        '<h3 style="margin:0 0 6px;font-family:var(--serif);">Hazırlanış</h3>' +
        '<p style="margin:0 0 8px;">' + esc(r.instructions) + "</p>" +
        (r.adaptation_note ? '<div class="inv-meta"><strong>Not / Uyarlama:</strong> ' + esc(r.adaptation_note) + "</div>" : "") +
      "</div>" +

      '<form id="formRecipeNote" style="margin-top:16px;padding-top:12px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">' +
          '<strong>Kişisel Puan &amp; Tadım Notu</strong>' +
          '<div class="star-row" id="starRow">' + starsHtml + "</div>" +
        "</div>" +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<input id="tastingNoteInput" class="search-input" style="padding-left:12px;flex:1 1 220px;" type="text" maxlength="400" placeholder="Örn: Şurubu 5 ml azalt" value="' + esc(r.tasting_note || "") + '">' +
          '<button class="btn btn-primary" type="submit">Notu Kaydet</button>' +
        "</div>" +
      "</form>";

    var selectedRating = currentRating || null;
    body.querySelectorAll("[data-mult]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.multiplier = Number(btn.getAttribute("data-mult"));
        renderRecipeModal(r);
      });
    });

    document.getElementById("btnTogglePrepMode").addEventListener("click", function () {
      state.prepMode = true;
      renderRecipeModal(r);
    });

    document.getElementById("btnMarkMade").addEventListener("click", function () {
      markRecipeMade(r.id);
    });

    document.getElementById("btnEditRecipe").addEventListener("click", function () {
      releaseWakeLock();
      openRecipeEditor(r);
    });

    body.querySelectorAll("[data-modal-shop-name]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        addToShoppingList(
          btn.getAttribute("data-modal-shop-key") || "",
          btn.getAttribute("data-modal-shop-name") || ""
        );
      });
    });

    body.querySelectorAll("[data-star]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        selectedRating = Number(btn.getAttribute("data-star"));
        body.querySelectorAll("[data-star]").forEach(function (s) {
          s.classList.toggle("lit", Number(s.getAttribute("data-star")) <= selectedRating);
        });
      });
    });

    document.getElementById("formRecipeNote").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var noteVal = document.getElementById("tastingNoteInput").value.trim();
      apiFetch("./api/recipes/" + encodeURIComponent(r.id) + "/notes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: selectedRating, tasting_note: noteVal })
      }).then(function () {
        showToast("Tadım notu kaydedildi");
        return loadBootstrap();
      }).then(function () {
        var updated = (state.bootstrap.recipes || []).find(function (x) { return x.id === r.id; });
        if (updated) renderRecipeModal(updated);
      }).catch(function (e) { showToast(e.message); });
    });

    document.getElementById("inputRecipeImage").addEventListener("change", function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var fd = new FormData();
      fd.append("file", file);
      fetch("./api/recipes/" + encodeURIComponent(r.id) + "/image", {
        method: "POST",
        body: fd
      }).then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) throw new Error(data.detail || "Yükleme hatası");
          return data;
        });
      }).then(function () {
        showToast("Fotoğraf yüklendi");
        return loadBootstrap();
      }).then(function () {
        var updated = (state.bootstrap.recipes || []).find(function (x) { return x.id === r.id; });
        if (updated) renderRecipeModal(updated);
      }).catch(function (e) { showToast(e.message); });
    });

    var delImgBtn = document.getElementById("btnDeleteRecipeImage");
    if (delImgBtn) {
      delImgBtn.addEventListener("click", function () {
        apiFetch("./api/recipes/" + encodeURIComponent(r.id) + "/image", { method: "DELETE" })
          .then(function () { showToast("Fotoğraf kaldırıldı"); return loadBootstrap(); })
          .then(function () {
            var updated = (state.bootstrap.recipes || []).find(function (x) { return x.id === r.id; });
            if (updated) renderRecipeModal(updated);
          }).catch(function (e) { showToast(e.message); });
      });
    }

    document.getElementById("btnToggleMenuMembership").addEventListener("click", function () {
      var m = Object.assign({}, state.bootstrap.menu);
      var ids = (m.recipe_ids || []).slice();
      var pos = ids.indexOf(r.id);
      if (pos === -1) ids.push(r.id);
      else ids.splice(pos, 1);
      m.recipe_ids = ids;
      apiFetch("./api/menu", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(m)
      }).then(function () {
        showToast(pos === -1 ? "Misafir menüsüne eklendi" : "Misafir menüsünden çıkarıldı");
        return loadBootstrap();
      }).then(function () {
        var updated = (state.bootstrap.recipes || []).find(function (x) { return x.id === r.id; });
        if (updated) renderRecipeModal(updated);
      }).catch(function (e) { showToast(e.message); });
    });

    var delRecBtn = document.getElementById("btnDeleteRecipe");
    if (delRecBtn) {
      delRecBtn.addEventListener("click", function () {
        releaseWakeLock();
        apiFetch("./api/recipes/" + encodeURIComponent(r.id), { method: "DELETE" })
          .then(function () {
            document.getElementById("recipeModalOverlay").classList.add("hidden");
            state.activeRecipeId = null;
            updateOverlayScrollLock();
            showToast("Tarif silindi");
            return loadBootstrap();
          }).catch(function (e) { showToast(e.message); });
      });
    }
  }

  /* Manual Recipe Create / Edit Modal */
  var EDITOR_DILUTION = {
    "shake": 1.25,
    "dry shake": 1.25,
    "dry shake & shake": 1.25,
    "muddle & shake": 1.25,
    "stir": 1.20,
    "roll": 1.15,
    "shake & build": 1.15,
    "shake & layer": 1.15,
    "muddle & build": 1.15,
    "build / stir": 1.15,
    "build": 1.10,
    "drop-shot": 1.00
  };

  function slugifyIngKey(text) {
    return String(text || "")
      .replace(/ç/g, "c").replace(/Ç/g, "c")
      .replace(/ğ/g, "g").replace(/Ğ/g, "g")
      .replace(/ı/g, "i").replace(/İ/g, "i").replace(/I/g, "i")
      .replace(/ö/g, "o").replace(/Ö/g, "o")
      .replace(/ş/g, "s").replace(/Ş/g, "s")
      .replace(/ü/g, "u").replace(/Ü/g, "u")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60);
  }

  function openRecipeEditor(recipeOrNull) {
    var isEdit = Boolean(recipeOrNull);
    var r = recipeOrNull || {
      name: "",
      category: "Cin",
      style: "İmza",
      method: "Shake",
      glass: "Coupe",
      description: "",
      instructions: "",
      adaptation_note: "",
      ice_note: "Bol küp buz",
      garnish: "",
      story: "",
      pairing: "",
      tags: ["Ferah"],
      taste: { tatli: 3, eksi: 3, aci: 2, sertlik: 3, ferahlik: 4 },
      ingredients: [
        { ingredient_key: "cin", name: "Cin", amount_cl: 5.0, top_up_cl: 0, display_amount: "50 ml", default_abv: 40, optional: false }
      ],
      visual: { glass: "coupe", colors: ["#D99B26", "#9E5E12"], layered: false, ice: "cubes", foam: false, rim: "none", garnish: "lemon_wheel" }
    };

    var inv = (state.bootstrap && state.bootstrap.inventory) || [];
    var invByKey = {};
    var invByLabel = {};
    var datalistOpts = [];
    inv.forEach(function (it) {
      var key = String(it.ingredient_key || "").toLowerCase();
      if (key && !invByKey[key]) {
        invByKey[key] = it;
        invByLabel[String(it.name || "").toLowerCase()] = it;
        datalistOpts.push('<option value="' + esc(it.name) + '">' + esc(key) + " · %" + esc(it.abv || 0) + "</option>");
      }
    });

    var unit = state.unit === "cl" ? "cl" : "ml";
    var cats = ["Votka", "Cin", "Tekila", "Rom", "Viski", "Rakı", "Bira", "Köpüklü", "Likör & Aperatif", "Yüksek Alkollü", "Diğer", "Alkolsüz", "Özel"];
    var methods = ["Shake", "Build", "Stir", "Dry Shake", "Muddle & Shake", "Muddle & Build", "Shake & Build", "Shake & Layer", "Roll", "Drop-Shot"];
    var glasses = [
      { v: "Coupe", k: "coupe" },
      { v: "Highball", k: "highball" },
      { v: "Rocks", k: "rocks" },
      { v: "Wine", k: "wine" },
      { v: "Margarita", k: "margarita" },
      { v: "Flute", k: "flute" },
      { v: "Hurricane", k: "hurricane" },
      { v: "Rakı", k: "raki" },
      { v: "Bira", k: "beer" },
      { v: "Bakır Kupa", k: "mug" },
      { v: "Shot", k: "shot" },
      { v: "Tiki", k: "tiki" }
    ];
    var allTags = ["Ferah", "Ekşi", "Tatlı", "Tropikal", "Baharatlı", "Acı/Bitter", "Sert", "Anadolu"];
    var tasteAxes = [
      { key: "tatli", label: "Tatlı" },
      { key: "eksi", label: "Ekşi" },
      { key: "aci", label: "Acı / Bitter" },
      { key: "sertlik", label: "Sertlik" },
      { key: "ferahlik", label: "Ferahlık" }
    ];
    var vis = r.visual || { glass: "rocks", colors: ["#D99B26", "#9E5E12"], ice: "cubes", foam: false, rim: "none", garnish: "none" };
    var col1 = (vis.colors && vis.colors[0]) || "#D99B26";
    var col2 = (vis.colors && vis.colors[1]) || col1;

    document.getElementById("recipeEditorTitle").textContent = isEdit ? ("Tarifi Düzenle: " + r.name) : "Yeni Tarif Ekle";

    function optList(arr, sel) {
      return arr.map(function (x) {
        return '<option value="' + esc(x) + '"' + (x === sel ? " selected" : "") + ">" + esc(x) + "</option>";
      }).join("");
    }

    function makeIngRowHtml(ing) {
      var isTop = Number(ing.top_up_cl || 0) > 0 && Number(ing.amount_cl || 0) === 0;
      var clVal = isTop ? Number(ing.top_up_cl || 0) : Number(ing.amount_cl || 0);
      var shownAmt = clVal > 0 ? formatNumber(unit === "ml" ? clVal * 10 : clVal) : "";
      return (
        '<div class="editor-ing-row">' +
          '<label class="field editor-ing-name"><span>Malzeme</span><input type="text" list="barosEditorIngredients" data-ed="name" required maxlength="100" value="' + esc(ing.name || "") + '" placeholder="Örn: Cin, Şalgam Suyu..."></label>' +
          '<label class="field"><span>Miktar (' + unit + ')</span><input type="number" step="any" min="0" max="1000" data-ed="amount" value="' + esc(shownAmt) + '" placeholder="0"></label>' +
          '<label class="field"><span>ABV %</span><input type="number" step="any" min="0" max="100" data-ed="abv" value="' + esc(ing.default_abv != null ? ing.default_abv : 0) + '"></label>' +
          '<label class="field"><span>Özel Ölçü</span><input type="text" maxlength="60" data-ed="disp" value="' + esc(ing.display_amount || "") + '" placeholder="Örn: 3 damla"></label>' +
          '<button type="button" class="btn btn-sm btn-danger editor-ing-del" data-ed-remove aria-label="Malzemeyi kaldır">✕</button>' +
          '<div class="editor-ing-flags">' +
            '<input type="hidden" data-ed="key" value="' + esc(ing.ingredient_key || "") + '">' +
            '<label><input type="checkbox" data-ed="top_up"' + (isTop ? " checked" : "") + "> Top up (tamamlama)</label>" +
            '<label><input type="checkbox" data-ed="optional"' + (ing.optional ? " checked" : "") + "> Opsiyonel</label>" +
          "</div>" +
        "</div>"
      );
    }

    var body = document.getElementById("recipeEditorBody");
    body.innerHTML =
      '<datalist id="barosEditorIngredients">' + datalistOpts.join("") + "</datalist>" +
      '<form id="recipeEditorForm" class="editor-form">' +
        '<div class="editor-form-grid">' +
          '<label class="field" style="grid-column:1/-1;"><span>Kokteyl Adı *</span><input id="edName" type="text" required maxlength="120" value="' + esc(r.name || "") + '" placeholder="Örn: Ege Esintisi"></label>' +
          '<label class="field"><span>Kategori</span><select id="edCategory">' + optList(cats, r.category || "Cin") + "</select></label>" +
          '<label class="field"><span>Tarif Türü</span><select id="edStyle">' + optList(["Klasik", "İmza", "Deneysel"], r.style || "İmza") + "</select></label>" +
          '<label class="field"><span>Hazırlanış Yöntemi</span><select id="edMethod">' + optList(methods, r.method || "Shake") + "</select></label>" +
          '<label class="field"><span>Kadeh</span><select id="edGlass">' + glasses.map(function (g) {
            var isSel = g.k === (vis.glass || "") || g.v === (r.glass || "Rocks");
            return '<option value="' + g.v + '" data-gk="' + g.k + '"' + (isSel ? " selected" : "") + ">" + g.v + "</option>";
          }).join("") + "</select></label>" +
        "</div>" +

        '<div class="editor-section">' +
          '<div class="editor-section-head">' +
            '<h3 class="editor-section-title">Malzemeler</h3>' +
            '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
              '<span id="editorLiveAbv" class="editor-abv-preview">Tahmini: Alkolsüz (%0)</span>' +
              '<button id="btnEditorAddIng" class="btn btn-sm" type="button">+ Malzeme Ekle</button>' +
            "</div>" +
          "</div>" +
          '<div id="editorIngList" class="editor-ing-list">' +
            (r.ingredients && r.ingredients.length ? r.ingredients : [{ ingredient_key: "", name: "", amount_cl: 0, top_up_cl: 0, display_amount: "", default_abv: 0, optional: false }]).map(makeIngRowHtml).join("") +
          "</div>" +
        "</div>" +

        '<div class="editor-section">' +
          '<h3 class="editor-section-title">Tarif &amp; Sunum Detayları</h3>' +
          '<label class="field"><span>Kısa Açıklama</span><input id="edDesc" type="text" maxlength="400" value="' + esc(r.description || "") + '"></label>' +
          '<label class="field"><span>Hazırlanış Adımları</span><textarea id="edInstr" class="editor-textarea" maxlength="1200">' + esc(r.instructions || "") + "</textarea></label>" +
          '<div class="editor-form-grid">' +
            '<label class="field"><span>Buz / Servis</span><input id="edIceNote" type="text" maxlength="120" value="' + esc(r.ice_note || "") + '" placeholder="Örn: Büyük tek buz"></label>' +
            '<label class="field"><span>Garnitür</span><input id="edGarnish" type="text" maxlength="160" value="' + esc(r.garnish || "") + '" placeholder="Örn: Limon kabuğu, taze nane"></label>' +
            '<label class="field"><span>Yemek / Meze Eşleştirmesi</span><input id="edPairing" type="text" maxlength="160" value="' + esc(r.pairing || "") + '" placeholder="Örn: Aperatif · Izgara balık"></label>' +
          "</div>" +
          '<label class="field"><span>Hikâye (1 cümle — misafir menüsünde görünür)</span><input id="edStory" type="text" maxlength="320" value="' + esc(r.story || "") + '"></label>' +
          '<label class="field"><span>Not / Uyarlama</span><input id="edAdapt" type="text" maxlength="600" value="' + esc(r.adaptation_note || "") + '"></label>' +
        "</div>" +

        '<div class="editor-section">' +
          '<h3 class="editor-section-title">Tat Profili (1–5) &amp; Etiketler</h3>' +
          '<div class="editor-taste-grid">' +
            tasteAxes.map(function (ax) {
              var val = (r.taste && r.taste[ax.key]) || 3;
              return (
                '<label class="editor-range-field">' +
                  '<span>' + ax.label + ': <strong id="edTasteVal_' + ax.key + '">' + val + "</strong></span>" +
                  '<input id="edTaste_' + ax.key + '" type="range" min="1" max="5" step="1" value="' + val + '">' +
                "</label>"
              );
            }).join("") +
          "</div>" +
          '<div class="editor-tag-grid">' +
            allTags.map(function (tg) {
              var checked = (r.tags || []).indexOf(tg) !== -1;
              return '<label class="editor-tag-pill"><input type="checkbox" data-ed-tag="' + esc(tg) + '"' + (checked ? " checked" : "") + "> " + esc(tg) + "</label>";
            }).join("") +
          "</div>" +
        "</div>" +

        '<div class="editor-section">' +
          '<h3 class="editor-section-title">Görsel Sunum</h3>' +
          '<div class="editor-form-grid">' +
            '<label class="field"><span>Ana Renk</span><input id="edColor1" class="editor-color-input" type="color" value="' + esc(col1) + '"></label>' +
            '<label class="field"><span>İkinci Renk</span><input id="edColor2" class="editor-color-input" type="color" value="' + esc(col2) + '"></label>' +
            '<label class="field"><span>Buz Görünümü</span><select id="edVisIce">' +
              '<option value="cubes"' + (vis.ice === "cubes" ? " selected" : "") + ">Küp Buz</option>" +
              '<option value="big_cube"' + (vis.ice === "big_cube" ? " selected" : "") + ">Büyük Tek Buz</option>" +
              '<option value="crushed"' + (vis.ice === "crushed" ? " selected" : "") + ">Kırık Buz</option>" +
              '<option value="none"' + (vis.ice === "none" ? " selected" : "") + ">Buzsuz</option>" +
            "</select></label>" +
            '<label class="field"><span>Kenar (Rim)</span><select id="edVisRim">' +
              '<option value="none"' + (vis.rim === "none" ? " selected" : "") + ">Yok</option>" +
              '<option value="salt"' + (vis.rim === "salt" ? " selected" : "") + ">Tuz</option>" +
              '<option value="sugar"' + (vis.rim === "sugar" ? " selected" : "") + ">Şeker</option>" +
            "</select></label>" +
          "</div>" +
          '<label style="display:inline-flex;align-items:center;gap:6px;font-size:0.85rem;cursor:pointer;">' +
            '<input id="edVisFoam" type="checkbox"' + (vis.foam ? " checked" : "") + ' style="accent-color:var(--accent);"> Köpüklü üst katman' +
          "</label>" +
        "</div>" +

        '<div class="editor-foot">' +
          '<button id="btnCancelEditor" class="btn" type="button">Vazgeç</button>' +
          '<button class="btn btn-primary" type="submit">' + (isEdit ? "Değişiklikleri Kaydet" : "Tarifi Oluştur") + "</button>" +
        "</div>" +
      "</form>";

    var ingListEl = document.getElementById("editorIngList");

    function calcLiveAbv() {
      var totalAlc = 0, baseVol = 0, topVol = 0;
      ingListEl.querySelectorAll(".editor-ing-row").forEach(function (row) {
        if (row.querySelector('[data-ed="optional"]').checked) return;
        var rawAmt = parseFloat(row.querySelector('[data-ed="amount"]').value) || 0;
        var cl = unit === "ml" ? rawAmt / 10 : rawAmt;
        var abv = parseFloat(row.querySelector('[data-ed="abv"]').value) || 0;
        var isTop = row.querySelector('[data-ed="top_up"]').checked;
        if (cl > 0) {
          totalAlc += cl * (abv / 100);
          if (isTop) topVol += cl;
          else baseVol += cl;
        }
      });
      var badge = document.getElementById("editorLiveAbv");
      if (!badge) return;
      if (baseVol + topVol <= 0) {
        badge.textContent = "Tahmini: Alkolsüz (%0)";
        return;
      }
      var methodKey = (document.getElementById("edMethod").value || "shake").trim().toLowerCase();
      var dil = EDITOR_DILUTION[methodKey] || 1.20;
      var finalVol = baseVol * dil + topVol * 1.05;
      var est = finalVol > 0 ? Math.round((totalAlc / finalVol) * 1000) / 10 : 0;
      badge.textContent = "Tahmini: " + formatAbv(est);
    }

    function bindIngRow(row) {
      var nameIn = row.querySelector('[data-ed="name"]');
      var keyIn = row.querySelector('[data-ed="key"]');
      var abvIn = row.querySelector('[data-ed="abv"]');
      nameIn.addEventListener("input", function () {
        var low = nameIn.value.trim().toLowerCase();
        var match = invByLabel[low] || invByKey[low];
        if (match) {
          keyIn.value = match.ingredient_key;
          abvIn.value = match.abv || 0;
        } else {
          keyIn.value = slugifyIngKey(nameIn.value);
        }
        calcLiveAbv();
      });
      row.querySelectorAll("input").forEach(function (inp) {
        inp.addEventListener("input", calcLiveAbv);
        inp.addEventListener("change", calcLiveAbv);
      });
      row.querySelector("[data-ed-remove]").addEventListener("click", function () {
        if (ingListEl.querySelectorAll(".editor-ing-row").length <= 1) {
          showToast("En az 1 malzeme gereklidir.");
          return;
        }
        row.remove();
        calcLiveAbv();
      });
    }

    ingListEl.querySelectorAll(".editor-ing-row").forEach(bindIngRow);
    document.getElementById("edMethod").addEventListener("change", calcLiveAbv);
    document.getElementById("btnEditorAddIng").addEventListener("click", function () {
      var wrap = document.createElement("div");
      wrap.innerHTML = makeIngRowHtml({ ingredient_key: "", name: "", amount_cl: 0, top_up_cl: 0, display_amount: "", default_abv: 0, optional: false });
      var newRow = wrap.firstElementChild;
      ingListEl.appendChild(newRow);
      bindIngRow(newRow);
      newRow.querySelector('[data-ed="name"]').focus();
    });

    tasteAxes.forEach(function (ax) {
      var slider = document.getElementById("edTaste_" + ax.key);
      var lbl = document.getElementById("edTasteVal_" + ax.key);
      slider.addEventListener("input", function () { lbl.textContent = slider.value; });
    });

    document.getElementById("btnCancelEditor").addEventListener("click", function () {
      document.getElementById("recipeEditorOverlay").classList.add("hidden");
      updateOverlayScrollLock();
    });

    document.getElementById("recipeEditorForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var ings = [];
      ingListEl.querySelectorAll(".editor-ing-row").forEach(function (row) {
        var name = row.querySelector('[data-ed="name"]').value.trim();
        if (!name) return;
        var key = row.querySelector('[data-ed="key"]').value.trim() || slugifyIngKey(name);
        var rawAmt = parseFloat(row.querySelector('[data-ed="amount"]').value) || 0;
        var cl = Math.round((unit === "ml" ? rawAmt / 10 : rawAmt) * 100) / 100;
        var isTop = row.querySelector('[data-ed="top_up"]').checked;
        var abv = Math.max(0, Math.min(100, parseFloat(row.querySelector('[data-ed="abv"]').value) || 0));
        var disp = row.querySelector('[data-ed="disp"]').value.trim();
        if (!disp && cl > 0) {
          disp = unit === "ml" ? (formatNumber(cl * 10) + " ml" + (isTop ? " (top up)" : "")) : (formatNumber(cl) + " cl" + (isTop ? " (top up)" : ""));
        }
        ings.push({
          ingredient_key: key,
          name: name,
          amount_cl: isTop ? 0 : cl,
          top_up_cl: isTop ? cl : 0,
          display_amount: disp,
          recommended_brands: [],
          default_abv: abv,
          optional: row.querySelector('[data-ed="optional"]').checked
        });
      });
      if (!ings.length) {
        showToast("En az 1 geçerli malzeme girin.");
        return;
      }

      var glassSel = document.getElementById("edGlass");
      var glassKey = glassSel.options[glassSel.selectedIndex].getAttribute("data-gk") || "rocks";
      var tags = [];
      body.querySelectorAll("[data-ed-tag]:checked").forEach(function (cb) {
        tags.push(cb.getAttribute("data-ed-tag"));
      });

      var payload = {
        name: document.getElementById("edName").value.trim(),
        category: document.getElementById("edCategory").value,
        style: document.getElementById("edStyle").value,
        method: document.getElementById("edMethod").value,
        glass: glassSel.value,
        description: document.getElementById("edDesc").value.trim(),
        instructions: document.getElementById("edInstr").value.trim(),
        adaptation_note: document.getElementById("edAdapt").value.trim(),
        ice_note: document.getElementById("edIceNote").value.trim(),
        garnish: document.getElementById("edGarnish").value.trim(),
        story: document.getElementById("edStory").value.trim(),
        pairing: document.getElementById("edPairing").value.trim(),
        tags: tags.slice(0, 6),
        taste: {
          tatli: Number(document.getElementById("edTaste_tatli").value),
          eksi: Number(document.getElementById("edTaste_eksi").value),
          aci: Number(document.getElementById("edTaste_aci").value),
          sertlik: Number(document.getElementById("edTaste_sertlik").value),
          ferahlik: Number(document.getElementById("edTaste_ferahlik").value)
        },
        ingredients: ings,
        visual: {
          glass: glassKey,
          colors: [document.getElementById("edColor1").value, document.getElementById("edColor2").value],
          layered: vis.layered || false,
          ice: document.getElementById("edVisIce").value,
          foam: document.getElementById("edVisFoam").checked,
          rim: document.getElementById("edVisRim").value,
          garnish: vis.garnish || "none"
        }
      };

      var url = isEdit ? ("./api/recipes/" + encodeURIComponent(r.id)) : "./api/recipes";
      var method = isEdit ? "PUT" : "POST";
      if (!isEdit) payload.source = "custom";

      apiFetch(url, {
        method: method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (saved) {
        showToast(isEdit ? "Tarif güncellendi" : "Yeni tarif eklendi");
        document.getElementById("recipeEditorOverlay").classList.add("hidden");
        return loadBootstrap().then(function () {
          openRecipeModal(saved.id);
        });
      }).catch(function (e) { showToast(e.message); });
    });

    calcLiveAbv();
    document.getElementById("recipeEditorOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  /* Guest Menu Management Modal */
  function openMenuModal() {
    var m = state.bootstrap.menu || {};
    var selected = (m.recipe_ids || []).slice();
    var recipes = (state.bootstrap.recipes || []).slice().sort(function (a, b) {
      return compareTr(a.name, b.name);
    });
    var body = document.getElementById("menuModalBody");

    var pickerHtml = recipes.map(function (r) {
      var checked = selected.indexOf(r.id) !== -1;
      return (
        '<label class="menu-picker-item" data-menu-item-name="' + esc(r.name.toLowerCase()) + '">' +
          '<input type="checkbox" data-menu-rid="' + esc(r.id) + '" ' + (checked ? "checked" : "") + ">" +
          '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(r.name) + (r.can_make ? "" : " (eksik)") + "</span>" +
        "</label>"
      );
    }).join("");

    var rawTheme = String(m.theme_style || "speakeasy").toLowerCase();
    var themeStyle = rawTheme === "mediterranean" ? "coastal" : rawTheme;
    var themeOptions = [
      { id: "speakeasy", label: "Speakeasy Klasik (Altın Çerçeve)" },
      { id: "paper", label: "Kağıt / Vintage Menü (Dokulu)" },
      { id: "coastal", label: "Ege / Deniz (Mavi & Kum)" },
      { id: "summer", label: "Yaz / Narenciye (Mercan & Adaçayı)" },
      { id: "winter", label: "Kış / Şömine (Bordo & Bakır)" },
      { id: "minimal", label: "Minimalist Modern (Sade)" }
    ];
    if (!themeOptions.some(function (t) { return t.id === themeStyle; })) themeStyle = "speakeasy";

    body.innerHTML =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;align-items:start;">' +
        '<form id="formGuestMenu" style="display:flex;flex-direction:column;gap:10px;">' +
          '<label class="field"><span>Menü Başlığı</span><input id="menuTitleInput" type="text" maxlength="100" value="' + esc(m.title || "Bu Akşamın Menüsü") + '"></label>' +
          '<label class="field"><span>Alt Başlık</span><input id="menuSubtitleInput" type="text" maxlength="160" value="' + esc(m.subtitle || "") + '"></label>' +
          '<label class="field"><span>Menü Teması</span>' +
            '<select id="menuThemeStyleSelect">' +
              themeOptions.map(function (opt) {
                return '<option value="' + opt.id + '"' + (themeStyle === opt.id ? " selected" : "") + ">" + esc(opt.label) + "</option>";
              }).join("") +
            "</select>" +
          "</label>" +
          '<label class="field"><span>QR Menü Adresi (opsiyonel LAN URL)</span><input id="menuUrlInput" type="text" maxlength="250" placeholder="http://192.168.1.50:8080/menu" value="' + esc(m.custom_guest_url || "") + '"></label>' +
          '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:0.88rem;">' +
            '<input id="menuOrderingToggle" type="checkbox" ' + (m.ordering_enabled !== false ? "checked" : "") + ">" +
            "<span>Misafir siparişlerini aç (maks. " + state.bootstrap.max_active_orders + " aktif)</span>" +
          "</label>" +
          '<div>' +
            '<div class="inv-meta" style="margin-bottom:4px;">Menüde görünecek kokteyller (A → Z, öneri: 4–6 adet)</div>' +
            '<div class="picker-search-wrap"><input id="menuPickerSearch" class="search-input" type="search" placeholder="Kokteyl ara..." value="' + esc(state.menuPickerSearch || "") + '"></div>' +
            '<div class="menu-picker-list">' + pickerHtml + "</div>" +
          "</div>" +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button class="btn btn-primary" type="submit">Menüyü Kaydet</button>' +
            '<button id="btnMenuOpenPartyCalc" class="btn" type="button">Parti Hesaplayıcı</button>' +
            '<a class="btn" href="./menu" target="_blank" rel="noopener">Menüyü Önizle ↗</a>' +
          "</div>" +
        "</form>" +
        '<div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;">' +
          '<div id="qrBox" class="qr-preview-box">' + (state.bootstrap.qr_svg || "") + "</div>" +
          '<div class="inv-meta" style="word-break:break-all;" id="qrUrlLabel">' + esc(state.bootstrap.guest_menu_url || "./menu") + "</div>" +
          '<button id="btnRefreshQr" class="btn btn-sm" type="button">QR Kodunu Güncelle</button>' +
        "</div>" +
      "</div>";

    var mpSearch = document.getElementById("menuPickerSearch");
    if (mpSearch) {
      var applyMpFilter = function () {
        var q = mpSearch.value.trim().toLowerCase();
        state.menuPickerSearch = mpSearch.value;
        body.querySelectorAll("[data-menu-item-name]").forEach(function (lbl) {
          var nm = lbl.getAttribute("data-menu-item-name") || "";
          lbl.style.display = (!q || nm.indexOf(q) !== -1) ? "" : "none";
        });
      };
      mpSearch.addEventListener("input", applyMpFilter);
      if (state.menuPickerSearch) applyMpFilter();
    }

    document.getElementById("btnMenuOpenPartyCalc").addEventListener("click", function () {
      var checkedIds = [];
      body.querySelectorAll("[data-menu-rid]:checked").forEach(function (cb) {
        checkedIds.push(cb.getAttribute("data-menu-rid"));
      });
      if (checkedIds.length) state.partyRecipeIds = checkedIds;
      document.getElementById("menuModalOverlay").classList.add("hidden");
      updateOverlayScrollLock();
      state.guideTab = "party";
      switchPage("guide");
    });

    document.getElementById("btnRefreshQr").addEventListener("click", function () {
      var u = document.getElementById("menuUrlInput").value.trim();
      apiFetch("./api/menu/qr?url=" + encodeURIComponent(u))
        .then(function (res) {
          document.getElementById("qrBox").innerHTML = res.qr_svg;
          document.getElementById("qrUrlLabel").textContent = res.url;
          showToast("QR güncellendi");
        }).catch(function (e) { showToast(e.message); });
    });

    document.getElementById("formGuestMenu").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var rids = [];
      body.querySelectorAll("[data-menu-rid]:checked").forEach(function (cb) {
        rids.push(cb.getAttribute("data-menu-rid"));
      });
      apiFetch("./api/menu", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: document.getElementById("menuTitleInput").value.trim() || "Bu Akşamın Menüsü",
          subtitle: document.getElementById("menuSubtitleInput").value.trim(),
          theme_style: document.getElementById("menuThemeStyleSelect").value || "speakeasy",
          custom_guest_url: document.getElementById("menuUrlInput").value.trim(),
          ordering_enabled: document.getElementById("menuOrderingToggle").checked,
          recipe_ids: rids
        })
      }).then(function (res) {
        state.bootstrap.menu = res.menu;
        state.bootstrap.guest_menu_url = res.guest_menu_url;
        state.bootstrap.qr_svg = res.qr_svg;
        document.getElementById("qrBox").innerHTML = res.qr_svg;
        document.getElementById("qrUrlLabel").textContent = res.guest_menu_url;
        showToast("Misafir menüsü kaydedildi");
      }).catch(function (e) { showToast(e.message); });
    });

    document.getElementById("menuModalOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  function renderGuideGtResults() {
    var wrap = document.getElementById("guideGtResults");
    if (!wrap || !state.bootstrap) return;
    var k = state.bootstrap.knowledge || {};
    var gtQ = (state.guideGtQuery || "").trim().toLowerCase();
    var gtList = (k.gin_tonic_pairings || []).filter(function (p) {
      if (!gtQ) return true;
      return [p.gin, p.style, p.profile, p.tonic, p.garnish, p.note].join(" ").toLowerCase().indexOf(gtQ) !== -1;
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
              '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(cname) + (idx === 0 && trFirst.length ? ' <span class="pill pill-ok">Öncelikli</span>' : "") + "</span>" +
              '<span class="inv-accordion-meta"><span class="pill">' + (c.regions || []).length + " bölge</span></span>" +
            "</summary>" +
            '<div class="inv-accordion-body">' +
              (c.intro ? '<p style="margin:0 0 10px;font-size:0.85rem;color:var(--text-soft);line-height:1.48;">' + esc(c.intro) + "</p>" : "") +
              '<div class="wine-region-grid">' + regions + "</div>" +
            "</div>" +
          "</details>"
        );
      }).join("");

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

      bodyHtml =
        (tb.golden_ratio ? '<div class="ratio-hero">' + esc(tb.golden_ratio) + "</div>" : "") +
        '<h3 class="guide-section-title">Şeker, Limon &amp; Şurup Oranı Tadı Nasıl Etkiler?</h3>' +
        '<div class="guide-grid">' + effectsHtml + "</div>" +
        '<h3 class="guide-section-title">Klasik Kokteyl Oran Şablonları</h3>' +
        '<div class="guide-grid">' + templatesHtml + "</div>" +
        '<h3 class="guide-section-title">Tadı Bozuldu, Nasıl Düzeltirim?</h3>' +
        '<div class="table-scroll" style="margin-bottom:14px;"><table class="knowledge-table responsive-cards"><thead><tr><th>Durum</th><th>Hızlı Çözüm</th></tr></thead><tbody>' + troubleRows + "</tbody></table></div>" +
        (techCards
          ? '<details class="inv-accordion" open>' +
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
          var key = String(ing.ingredient_key || ing.name || "").toLowerCase();
          if (!key) return;
          if (!aggMap[key]) {
            aggMap[key] = {
              key: ing.ingredient_key || key,
              name: ing.name || key,
              totalMl: 0,
              countUses: 0,
              hasAbv: Number(ing.default_abv || 0) > 0,
              inStock: Boolean(ing.in_stock)
            };
          } else {
            aggMap[key].inStock = aggMap[key].inStock && Boolean(ing.in_stock);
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

      var pq = (state.partySearch || "").trim().toLowerCase();
      var pickerHtml = allRecs.map(function (rec) {
        var checked = state.partyRecipeIds.indexOf(rec.id) !== -1;
        var hiddenAttr = (pq && rec.name.toLowerCase().indexOf(pq) === -1) ? ' style="display:none;"' : "";
        return (
          '<label class="menu-picker-item" data-party-item-name="' + esc(rec.name.toLowerCase()) + '"' + hiddenAttr + ">" +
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
        var q = pSearch.value.trim().toLowerCase();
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
          openMenuModal();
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
          return loadBootstrap();
        }).catch(function (e) {
          pAddMissing.disabled = false;
          showToast(e.message);
        });
      });
    }
  }

  /* Orders Polling & Drawer */
  function updateOrdersBadge(count) {
    ["ordersBadge", "mobOrdersBadge"].forEach(function (bid) {
      var el = document.getElementById(bid);
      if (el) {
        el.textContent = String(count);
        el.classList.toggle("zero", count === 0);
      }
    });
  }

  function fetchOrders(renderIfOpen) {
    state.lastOrderPollAt = Date.now();
    return apiFetch("./api/orders").then(function (data) {
      state.orders = data.orders || [];
      updateOrdersBadge(data.active_count || 0);
      var meta = document.getElementById("ordersPageMeta");
      if (meta) {
        meta.textContent = (data.active_count || 0) + " / " + (data.max_active_orders || 20) + " aktif sipariş";
      }
      if (renderIfOpen || state.page === "orders") {
        renderOrdersPage();
      }
    }).catch(function () {});
  }

  function renderOrdersPage() {
    var body = document.getElementById("ordersPageBody");
    if (!body) return;
    if (!state.orders.length) {
      body.innerHTML = '<div class="empty-state">Henüz misafir siparişi yok. Misafirleriniz <code>./menu</code> üzerinden sipariş verebilir.</div>';
      return;
    }
    var statusLabel = { pending: "Bekliyor", preparing: "Hazırlanıyor", done: "Hazırlandı", cancelled: "İptal" };
    var sortedOrders = state.orders.slice().sort(function (a, b) {
      var actA = (a.status === "pending" || a.status === "preparing") ? 0 : 1;
      var actB = (b.status === "pending" || b.status === "preparing") ? 0 : 1;
      if (actA !== actB) return actA - actB;
      var nc = compareTr(a.recipe_name, b.recipe_name);
      return nc !== 0 ? nc : compareTr(a.guest_name, b.guest_name);
    });

    body.innerHTML = '<div class="orders-list-grid">' + sortedOrders.map(function (o) {
      var active = o.status === "pending" || o.status === "preparing";
      var timeStr = o.created_at ? new Date(o.created_at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "";
      var pillCls = o.status === "pending" ? "pill-warn" : (o.status === "preparing" ? "pill-sub" : (o.status === "done" ? "pill-ok" : "pill-danger"));
      return (
        '<div class="order-card ' + (active ? "" : "done") + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
            "<strong>" + esc(o.recipe_name) + "</strong>" +
            '<span class="pill ' + pillCls + '">' + esc(statusLabel[o.status] || o.status) + "</span>" +
          "</div>" +
          '<div class="inv-meta"><strong>' + esc(o.guest_name) + "</strong> · " + esc(timeStr) + "</div>" +
          (o.note ? '<div style="font-size:0.82rem;font-style:italic;">“' + esc(o.note) + "”</div>" : "") +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button class="btn btn-sm" type="button" data-open-order-recipe="' + esc(o.recipe_id) + '">Tarifi Aç</button>' +
            (o.status === "pending" ? '<button class="btn btn-sm" type="button" data-order-status="preparing" data-order-id="' + esc(o.id) + '">Hazırlanıyor</button>' : "") +
            (active ? '<button class="btn btn-sm btn-primary" type="button" data-order-status="done" data-order-id="' + esc(o.id) + '">Hazırlandı ✓</button>' : "") +
            (active ? '<button class="btn btn-sm btn-danger" type="button" data-order-status="cancelled" data-order-id="' + esc(o.id) + '">İptal</button>' : "") +
          "</div>" +
        "</div>"
      );
    }).join("") + "</div>";

    body.querySelectorAll("[data-open-order-recipe]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openRecipeModal(btn.getAttribute("data-open-order-recipe"));
      });
    });
    body.querySelectorAll("[data-order-status]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var oid = btn.getAttribute("data-order-id");
        var st = btn.getAttribute("data-order-status");
        var msg = st === "done" ? "Sipariş hazırlandı" : (st === "preparing" ? "Sipariş hazırlanıyor" : "Sipariş iptal edildi");
        apiFetch("./api/orders/" + encodeURIComponent(oid), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: st })
        }).then(function () {
          showToast(msg);
          return fetchOrders(true);
        }).catch(function (e) { showToast(e.message); });
      });
    });
  }

  /* AI Bartender Drawer */
  function loadAiModels() {
    if (state.modelsLoaded) return;
    apiFetch("./api/models").then(function (data) {
      state.modelsLoaded = true;
      var sel = document.getElementById("aiModelSelect");
      var models = data.models || [];
      var savedModel = "";
      try { savedModel = localStorage.getItem("baros_ai_model") || ""; } catch (e) {}
      var selectedId = models.some(function (m) { return m.id === savedModel; })
        ? savedModel
        : data.default_model;
      sel.innerHTML = models.map(function (m) {
        return '<option value="' + esc(m.id) + '"' + (m.id === selectedId ? " selected" : "") + ">" + esc(m.label || m.id) + "</option>";
      }).join("");
      var sub = document.getElementById("aiStatusSub");
      if (!data.configured) {
        sub.textContent = "Güvenli mod (API anahtarı tanımlanmadı)";
        if (!state.aiHistory.length) {
          state.aiHistory.push({
            role: "model",
            text: "Merhaba! Şu an Gemini API anahtarı ayarlanmadığı için güvenli moddayım. Anahtar eklemek için Home Assistant eklenti yapılandırmasına `gemini_api_key` (veya lokal `.env` dosyasına `GEMINI_API_KEY`) girin. Yine de üstteki model listesini inceleyebilir ve hızlı çipleri test edebilirsiniz.",
            suggested_recipe: null
          });
          renderAiMessages();
        }
      } else {
        sub.textContent = "Hazır · Bağlam: envanter, Dipte stok, notlar";
      }
    }).catch(function () {});
  }

  function setAiBusy(busy) {
    state.aiBusy = Boolean(busy);
    var sendBtn = document.getElementById("btnAiSend");
    var input = document.getElementById("aiChatInput");
    var modelSel = document.getElementById("aiModelSelect");
    if (sendBtn) {
      sendBtn.disabled = state.aiBusy;
      sendBtn.textContent = state.aiBusy ? "..." : "Gönder";
    }
    if (input) input.disabled = state.aiBusy;
    if (modelSel) modelSel.disabled = state.aiBusy;
    document.querySelectorAll("[data-ai-chip]").forEach(function (btn) {
      btn.disabled = state.aiBusy;
    });
  }

  function renderAiMessages() {
    var body = document.getElementById("aiChatBody");
    state.pendingAiRecipes = [];
    if (!state.aiHistory.length && !state.aiBusy) {
      body.innerHTML = '<div class="empty-state">Stok durumunuza, dipte kalan şişelere ve tadım notlarınıza göre kokteyl sorun.</div>';
      return;
    }
    var html = state.aiHistory.map(function (msg, idx) {
      var recHtml = "";
      if (msg.suggested_recipe && msg.suggested_recipe.name) {
        var rIdx = state.pendingAiRecipes.push(msg.suggested_recipe) - 1;
        recHtml =
          '<div class="ai-recipe-card">' +
            "<strong>" + esc(msg.suggested_recipe.name) + "</strong>" +
            '<div class="inv-meta">' + esc(msg.suggested_recipe.description || "") + "</div>" +
            '<button class="btn btn-primary btn-sm" style="margin-top:8px;" type="button" data-save-ai-recipe="' + rIdx + '">+ Tariflerime Ekle</button>' +
          "</div>";
      }
      var retryHtml = "";
      if (msg.isError && msg.retryText) {
        retryHtml =
          '<div style="margin-top:8px;">' +
            '<button class="btn btn-sm" type="button" data-retry-ai="' + idx + '">Tekrar Dene</button>' +
          "</div>";
      }
      var metaHtml = msg.meta
        ? '<div class="inv-meta" style="margin-top:6px;">' + esc(msg.meta) + "</div>"
        : "";
      var cls = "chat-msg " + esc(msg.role) + (msg.isError ? " error" : "");
      return '<div class="' + cls + '">' + formatAiText(msg.text) + recHtml + retryHtml + metaHtml + "</div>";
    }).join("");

    if (state.aiBusy) {
      html += '<div class="chat-msg model chat-loading">Barmen hazırlıyor<span class="typing-dots"><span>.</span><span>.</span><span>.</span></span></div>';
    }

    body.innerHTML = html;

    body.querySelectorAll("[data-save-ai-recipe]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-save-ai-recipe"));
        var rec = state.pendingAiRecipes[idx];
        if (!rec) return;
        rec.source = "ai";
        apiFetch("./api/recipes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rec)
        }).then(function () {
          showToast(rec.name + " tariflerinize eklendi!");
          return loadBootstrap();
        }).catch(function (e) { showToast(e.message); });
      });
    });

    body.querySelectorAll("[data-retry-ai]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (state.aiBusy) return;
        var idx = Number(btn.getAttribute("data-retry-ai"));
        var errMsg = state.aiHistory[idx];
        if (!errMsg || !errMsg.retryText) return;
        var retryText = errMsg.retryText;
        state.aiHistory.splice(idx, 1);
        sendAiMessage(retryText);
      });
    });

    body.scrollTop = body.scrollHeight;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () {
        body.scrollTop = body.scrollHeight;
      });
    }
  }

  function sendAiMessage(text) {
    if (state.aiBusy) return;
    var msg = String(text || "").trim();
    if (!msg) return;

    var priorHistory = state.aiHistory
      .filter(function (h) { return !h.isError && h.text; })
      .slice(-8)
      .map(function (h) { return { role: h.role, text: h.text }; });

    state.aiHistory.push({ role: "user", text: msg });
    setAiBusy(true);
    renderAiMessages();

    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 55000) : null;

    var fetchOpts = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: msg,
        model: document.getElementById("aiModelSelect").value || null,
        active_recipe_id: state.activeRecipeId,
        history: priorHistory
      })
    };
    if (controller) fetchOpts.signal = controller.signal;

    apiFetch("./api/ai/chat", fetchOpts).then(function (res) {
      if (timer) clearTimeout(timer);
      setAiBusy(false);
      var metaStr = "";
      if (res.latency_ms != null) {
        var modelLabel = res.model || "";
        if (res.fallback_from) {
          modelLabel += " (" + res.fallback_from + " yerine otomatik geçiş)";
        }
        metaStr = modelLabel + " · " + (res.latency_ms / 1000).toFixed(1) + " sn";
      }
      state.aiHistory.push({
        role: "model",
        text: res.reply || "",
        meta: metaStr,
        suggested_recipe: res.suggested_recipe || null
      });
      renderAiMessages();
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      setAiBusy(false);
      var errText = e && e.name === "AbortError"
        ? "Yanıt zaman aşımına uğradı. Lütfen tekrar deneyin."
        : "Bağlantı kesildi (" + ((e && e.message) || "Bilinmeyen hata") + "). Tekrar deneyebilirsiniz.";
      state.aiHistory.push({
        role: "model",
        isError: true,
        retryText: msg,
        text: errText,
        suggested_recipe: null
      });
      renderAiMessages();
    });
  }

  /* Bootstrap, Page & Tab Switch */
  function updateNavCounters() {
    if (!state.bootstrap) return;
    var allRecipes = state.bootstrap.recipes || [];
    var inv = state.bootstrap.inventory || [];
    var makeableCount = 0;
    var missingCount = 0;
    allRecipes.forEach(function (r) {
      if (r.can_make) makeableCount += 1;
      else missingCount += 1;
    });
    var stockedTotal = inv.filter(isItemStocked).length;
    var cAll = document.getElementById("countAll");
    if (cAll) cAll.textContent = String(allRecipes.length);
    var subAll = document.getElementById("subCountAll");
    if (subAll) subAll.textContent = String(allRecipes.length);
    var cMake = document.getElementById("countMakeable");
    if (cMake) cMake.textContent = String(makeableCount);
    var cMiss = document.getElementById("countMissing");
    if (cMiss) cMiss.textContent = String(missingCount);
    var cInv = document.getElementById("countInventory");
    if (cInv) cInv.textContent = stockedTotal + "/" + inv.length;
  }

  function renderAll() {
    if (!state.bootstrap) return;
    document.getElementById("ownerBadge").textContent =
      (state.bootstrap.profile && state.bootstrap.profile.owner_name) || "Ev Barım";
    state.shopping = state.bootstrap.shopping || [];
    updateOrdersBadge(state.bootstrap.active_order_count || 0);
    updateShoppingBadge();
    updateNavCounters();

    if (!state.hasInitializedTab) {
      state.hasInitializedTab = true;
      var makeableCount = (state.bootstrap.recipes || []).filter(function (r) { return r.can_make; }).length;
      state.tab = makeableCount > 0 ? "makeable" : "all";
    }

    var sortSel = document.getElementById("sortSelect");
    if (sortSel) sortSel.value = state.sortBy;

    updateFilterControlsUi();
    state.dirty = { all: true, makeable: true, missing: true, bar: true };

    if (state.page === "cocktails") {
      renderCocktailTab(state.tab);
    } else if (state.page === "bar") {
      renderBarTab();
      state.dirty.bar = false;
    } else if (state.page === "guide") {
      renderGuidePage();
    } else if (state.page === "shopping") {
      renderShoppingPage();
    } else if (state.page === "orders") {
      renderOrdersPage();
    }
    syncPageAndTabDom();
  }

  function loadBootstrap() {
    var url = state.knowledgeCache ? "./api/bootstrap?include_knowledge=0" : "./api/bootstrap";
    state.lastOrderPollAt = Date.now();
    return apiFetch(url).then(function (data) {
      if (data.knowledge) {
        state.knowledgeCache = data.knowledge;
      } else if (state.knowledgeCache) {
        data.knowledge = state.knowledgeCache;
      }
      state.bootstrap = data;
      renderAll();
    }).catch(function (e) {
      showToast("Veri yüklenemedi: " + e.message);
    });
  }

  function syncPageAndTabDom() {
    var pageName = state.page || "cocktails";
    var pageMap = {
      cocktails: "pageCocktails",
      bar: "pageBar",
      guide: "pageGuide",
      shopping: "pageShopping",
      orders: "pageOrders"
    };
    Object.keys(pageMap).forEach(function (k) {
      var el = document.getElementById(pageMap[k]);
      if (el) el.hidden = k !== pageName;
    });

    document.querySelectorAll("[data-page-nav]").forEach(function (btn) {
      var active = btn.getAttribute("data-page-nav") === pageName;
      btn.classList.toggle("active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    document.querySelectorAll("[data-mob-nav]").forEach(function (btn) {
      var active = btn.getAttribute("data-mob-nav") === pageName;
      btn.classList.toggle("active", active);
    });

    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      var active = btn.getAttribute("data-tab") === state.tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.getElementById("tabAll").hidden = state.tab !== "all";
    document.getElementById("tabMakeable").hidden = state.tab !== "makeable";
    document.getElementById("tabMissing").hidden = state.tab !== "missing";
  }

  function switchPage(pageName) {
    if (!pageName) pageName = "cocktails";
    state.page = pageName;
    syncPageAndTabDom();
    if (!state.bootstrap) return;
    if (pageName === "cocktails") {
      updateFilterControlsUi();
      if (state.dirty[state.tab]) {
        renderCocktailTab(state.tab);
      }
    } else if (pageName === "bar") {
      if (state.dirty.bar) {
        renderBarTab();
        state.dirty.bar = false;
      }
    } else if (pageName === "guide") {
      renderGuidePage();
    } else if (pageName === "shopping") {
      renderShoppingPage();
    } else if (pageName === "orders") {
      renderOrdersPage();
      fetchOrders(true);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function switchTab(tabName) {
    if (tabName === "bar") {
      switchPage("bar");
      return;
    }
    state.page = "cocktails";
    state.tab = tabName;
    state.lastCocktailTab = tabName;
    syncPageAndTabDom();
    updateFilterControlsUi();
    if (state.bootstrap && state.dirty[tabName]) {
      renderCocktailTab(tabName);
    }
  }

  function bindGlobalEvents() {
    document.getElementById("searchInput").addEventListener("input", function (ev) {
      var val = ev.target.value.trim();
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(function () {
        state.search = val;
        if (state.search && state.page !== "cocktails") {
          state.page = "cocktails";
          state.tab = "all";
          state.lastCocktailTab = "all";
          syncPageAndTabDom();
        }
        refreshRecipeViews();
      }, 120);
    });

    document.getElementById("btnOpenFilters").addEventListener("click", function () {
      updateFilterControlsUi();
      document.getElementById("filterModalOverlay").classList.remove("hidden");
      updateOverlayScrollLock();
    });

    document.getElementById("btnApplyFilters").addEventListener("click", function () {
      document.getElementById("filterModalOverlay").classList.add("hidden");
      updateOverlayScrollLock();
      if (state.page !== "cocktails") switchTab("all");
      refreshRecipeViews();
    });

    document.getElementById("btnResetFiltersInModal").addEventListener("click", clearAllFilters);
    document.getElementById("btnClearFilters").addEventListener("click", clearAllFilters);

    function toggleMulti(arr, val) {
      var idx = arr.indexOf(val);
      if (idx === -1) arr.push(val);
      else arr.splice(idx, 1);
      refreshRecipeViews();
    }

    document.querySelectorAll("[data-taste-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        toggleMulti(state.tasteFilters, btn.getAttribute("data-taste-filter"));
      });
    });

    document.querySelectorAll("[data-abv-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        toggleMulti(state.abvLevels, btn.getAttribute("data-abv-filter"));
      });
    });

    document.querySelectorAll("[data-style-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        toggleMulti(state.styleFilters, btn.getAttribute("data-style-filter"));
      });
    });

    document.querySelectorAll("[data-spirit-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        toggleMulti(state.spiritFilters, btn.getAttribute("data-spirit-filter"));
      });
    });

    document.getElementById("sortSelect").addEventListener("change", function (ev) {
      state.sortBy = ev.target.value;
      refreshRecipeViews();
    });

    document.querySelectorAll("[data-unit]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.unit = btn.getAttribute("data-unit");
        try { localStorage.setItem("baros_unit", state.unit); } catch (e) {}
        syncUnitUi();
        if (state.activeRecipeId && !document.getElementById("recipeModalOverlay").classList.contains("hidden")) {
          var r = (state.bootstrap.recipes || []).find(function (x) { return x.id === state.activeRecipeId; });
          if (r) renderRecipeModal(r);
        }
        if (state.page === "guide" && state.guideTab === "party") {
          renderGuidePage();
        }
      });
    });

    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTab(btn.getAttribute("data-tab"));
      });
    });

    document.getElementById("btnRandom").addEventListener("click", function () {
      var all = (state.bootstrap && state.bootstrap.recipes) || [];
      var list = all.filter(function (r) { return r.can_make && matchesFilters(r); });
      if (!list.length) {
        list = all.filter(matchesFilters);
      }
      if (!list.length) {
        showToast("Filtreye uyan kokteyl bulunamadı.");
        return;
      }
      var pick = list[Math.floor(Math.random() * list.length)];
      openRecipeModal(pick.id);
    });

    document.getElementById("shoppingAddForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var input = document.getElementById("shoppingAddInput");
      var val = input.value.trim();
      if (!val) return;
      input.value = "";
      addToShoppingList("", val);
    });
    document.getElementById("btnClearCheckedShopping").addEventListener("click", function () {
      apiFetch("./api/shopping/clear-checked", { method: "POST" }).then(function (res) {
        showToast(res.removed + " alınan madde temizlendi");
        return loadBootstrap();
      }).catch(function (e) { showToast(e.message); });
    });

    document.getElementById("btnNewRecipe").addEventListener("click", function () { openRecipeEditor(null); });
    document.getElementById("btnProfile").addEventListener("click", openProfileModal);
    document.getElementById("btnMenuModal").addEventListener("click", openMenuModal);

    document.getElementById("btnClearCompletedOrders").addEventListener("click", function () {
      apiFetch("./api/orders/clear-completed", { method: "POST" }).then(function (res) {
        showToast(res.removed + " kayıt temizlendi");
        return fetchOrders(true);
      }).catch(function (e) { showToast(e.message); });
    });

    document.getElementById("btnAiDrawer").addEventListener("click", function () {
      document.getElementById("aiDrawerOverlay").classList.remove("hidden");
      updateOverlayScrollLock();
      loadAiModels();
      renderAiMessages();
    });

    document.getElementById("aiModelSelect").addEventListener("change", function (ev) {
      try {
        localStorage.setItem("baros_ai_model", ev.target.value);
      } catch (e) {}
    });

    document.querySelectorAll("[data-ai-chip]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        sendAiMessage(btn.getAttribute("data-ai-chip"));
      });
    });

    document.getElementById("aiChatForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (state.aiBusy) return;
      var input = document.getElementById("aiChatInput");
      var text = input.value.trim();
      if (!text) return;
      input.value = "";
      sendAiMessage(text);
    });

    document.querySelectorAll("[data-page-nav]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchPage(btn.getAttribute("data-page-nav"));
      });
    });

    document.querySelectorAll("[data-mob-nav]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchPage(btn.getAttribute("data-mob-nav"));
      });
    });

    function closePair(overlayId, btnId) {
      document.getElementById(btnId).addEventListener("click", function () {
        document.getElementById(overlayId).classList.add("hidden");
        if (overlayId === "recipeModalOverlay") {
          state.activeRecipeId = null;
          releaseWakeLock();
        }
        updateOverlayScrollLock();
      });
      document.getElementById(overlayId).addEventListener("click", function (ev) {
        if (ev.target === this) {
          this.classList.add("hidden");
          if (overlayId === "recipeModalOverlay") {
            state.activeRecipeId = null;
            releaseWakeLock();
          }
          updateOverlayScrollLock();
        }
      });
    }
    closePair("filterModalOverlay", "btnCloseFilterModal");
    closePair("profileModalOverlay", "btnCloseProfileModal");
    closePair("recipeModalOverlay", "btnCloseRecipeModal");
    closePair("drinkDetailOverlay", "btnCloseDrinkDetail");
    closePair("recipeEditorOverlay", "btnCloseRecipeEditor");
    closePair("menuModalOverlay", "btnCloseMenuModal");
    closePair("aiDrawerOverlay", "btnCloseAiDrawer");

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        OVERLAY_IDS.forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.classList.add("hidden");
        });
        state.activeRecipeId = null;
        releaseWakeLock();
        updateOverlayScrollLock();
      }
    });
  }

  // Visibility-aware adaptive order polling (5s active/orders, 30s idle) — safe behind HA Ingress proxy
  setInterval(function () {
    if (document.visibilityState !== "visible") return;
    var orderingOn = !state.bootstrap || !state.bootstrap.menu || state.bootstrap.menu.ordering_enabled !== false;
    var intervalMs = (state.page === "orders" || orderingOn) ? 5000 : 30000;
    if (Date.now() - state.lastOrderPollAt < intervalMs - 250) return;
    fetchOrders(false);
  }, 5000);

  initTheme();
  syncUnitUi();
  initViewportSync();
  bindGlobalEvents();
  loadBootstrap();
})();
