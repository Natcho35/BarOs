/* BarOS — js/recipes.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var LIQUEUR_KEYS = App.LIQUEUR_KEYS;
  var QUICK_SETUP_GROUPS = App.QUICK_SETUP_GROUPS;
  var QUICK_SETUP_SUBSTITUTIONS = App.QUICK_SETUP_SUBSTITUTIONS;
  var QUICK_SETUP_AVOIDS = App.QUICK_SETUP_AVOIDS;
  var addToShoppingList = App.addToShoppingList;
  var apiFetch = App.apiFetch;
  var compareTr = App.compareTr;
  var esc = App.esc;
  var formatAbv = App.formatAbv;
  var isInShoppingList = App.isInShoppingList;
  var isItemStocked = App.isItemStocked;
  var isRecipeHidden = App.isRecipeHidden;
  var isRecipeLowSugar = App.isRecipeLowSugar;
  var normalizeSearchText = App.normalizeSearchText;
  var showToast = App.showToast;
  var state = App.state;

  function L(tr, en) {
    return App.getLang() === "en" ? en : tr;
  }

  function hasIngredientKey(recipe, keys) {
    return (recipe.ingredients || []).some(function (i) {
      return keys.indexOf((i.ingredient_key || "").toLowerCase()) !== -1;
    });
  }

  function matchesSingleSpirit(recipe, sf) {
    var cat = recipe.category || "";
    if (sf === "votka") {
      return cat === "Votka" || hasIngredientKey(recipe, [
        "votka", "armutlu_votka", "ahududulu_votka", "narenciye_votka",
        "vanilyali_votka", "meyveli_votka", "biberli_votka"
      ]);
    }
    if (sf === "cin") {
      return cat === "Cin" || hasIngredientKey(recipe, ["cin", "pembe_cin", "narenciye_cin"]);
    }
    if (sf === "tekila") return cat === "Tekila" || hasIngredientKey(recipe, ["tekila", "mezcal"]);
    if (sf === "viski") return cat === "Viski" || hasIngredientKey(recipe, ["viski", "bourbon", "rye_viski", "iskoc_viski"]);
    if (sf === "rom") return cat === "Rom" || hasIngredientKey(recipe, ["koyu_rom", "beyaz_rom", "altin_rom", "baharatli_rom", "malibu"]);
    if (sf === "raki") return cat === "Rakı" || hasIngredientKey(recipe, ["raki"]);
    if (sf === "bira") return cat === "Bira" || hasIngredientKey(recipe, ["bira", "guinness", "bugday_bira", "ipa"]);
    if (sf === "sarap") return cat === "Şarap" || hasIngredientKey(recipe, ["kirmizi_sarap", "beyaz_sarap", "roze_sarap", "sarap"]);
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
    if (isRecipeHidden(recipe.id)) {
      return false;
    }
    if (state.hideAvoid && (recipe.avoid_warnings || []).length > 0) {
      return false;
    }
    if (state.lowSugar && !isRecipeLowSugar(recipe)) {
      return false;
    }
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
      var q = normalizeSearchText(state.search);
      var hay = [
        App.getSearchableRecipeText(recipe),
        recipe.style || "",
        App.trStyle(recipe.style || ""),
        recipe.garnish || "",
        App.recField(recipe, "garnish"),
        recipe.story || "",
        App.recField(recipe, "story"),
        recipe.pairing || "",
        App.recField(recipe, "pairing"),
        (recipe.tags || []).join(" "),
        (recipe.tags || []).map(App.trTag).join(" "),
        (recipe.brand_summary || []).join(" ")
      ];
      (recipe.ingredients || []).forEach(function (i) {
        hay.push(i.name || "");
        if (i.substitution_target) hay.push(i.substitution_target);
        if (i.substitution_label) hay.push(i.substitution_label);
        (i.available_brands || []).forEach(function (b) {
          hay.push(b.brand || "");
          hay.push(b.name || "");
        });
      });
      if (normalizeSearchText(hay.join(" ")).indexOf(q) === -1) return false;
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
      var an = App.recName(a);
      var bn = App.recName(b);
      if (sortBy === "popular") {
        var diff = popScore(b) - popScore(a);
        return diff !== 0 ? diff : compareTr(an, bn);
      }
      if (sortBy === "abv_asc") {
        var ad = Number(a.estimated_abv || 0) - Number(b.estimated_abv || 0);
        return ad !== 0 ? ad : compareTr(an, bn);
      }
      if (sortBy === "abv_desc") {
        var dd = Number(b.estimated_abv || 0) - Number(a.estimated_abv || 0);
        return dd !== 0 ? dd : compareTr(an, bn);
      }
      if (sortBy === "alpha_asc") {
        return compareTr(an, bn);
      }
      if (sortBy === "alpha_desc") {
        return compareTr(bn, an);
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
    return '<span class="pill ' + cls + '">' + esc(App.trStyle(s)) + "</span>";
  }

  function hasAnyFilterActive() {
    return (
      state.tasteFilters.length +
      state.abvLevels.length +
      state.styleFilters.length +
      state.spiritFilters.length +
      (state.hideAvoid ? 1 : 0) +
      (state.lowSugar ? 1 : 0) +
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

    var hideAvoidBtn = document.getElementById("btnToggleHideAvoid");
    if (hideAvoidBtn) {
      hideAvoidBtn.classList.toggle("active", Boolean(state.hideAvoid));
      hideAvoidBtn.setAttribute("aria-pressed", state.hideAvoid ? "true" : "false");
    }

    var lowSugarBtn = document.getElementById("btnToggleLowSugar");
    if (lowSugarBtn) {
      lowSugarBtn.classList.toggle("active", Boolean(state.lowSugar));
      lowSugarBtn.setAttribute("aria-pressed", state.lowSugar ? "true" : "false");
    }

    var hiddenRecBtn = document.getElementById("btnShowHiddenRecipes");
    if (hiddenRecBtn) {
      var hiddenRecCount = ((state.bootstrap && state.bootstrap.profile && state.bootstrap.profile.hidden_recipe_ids) || []).length;
      hiddenRecBtn.hidden = hiddenRecCount === 0;
      hiddenRecBtn.textContent = App.t("btnHiddenCount", { n: hiddenRecCount });
    }

    var modalFilterCount =
      state.tasteFilters.length +
      state.abvLevels.length +
      state.styleFilters.length +
      state.spiritFilters.length +
      (state.hideAvoid ? 1 : 0) +
      (state.lowSugar ? 1 : 0);
    var totalCount = modalFilterCount + (state.search ? 1 : 0);

    var badge = document.getElementById("filterCountBadge");
    if (badge) {
      badge.textContent = String(modalFilterCount);
      badge.classList.toggle("zero", modalFilterCount === 0);
    }

    var clearBtn = document.getElementById("btnClearFilters");
    if (clearBtn) {
      clearBtn.hidden = totalCount === 0;
      clearBtn.textContent = totalCount > 0 ? (App.t("btnClear") + " (" + totalCount + ")") : App.t("btnClear");
    }

    var applyBtn = document.getElementById("btnApplyFilters");
    if (applyBtn && state.bootstrap) {
      var pool = (state.bootstrap.recipes || []).filter(function (r) { return !isRecipeHidden(r.id); });
      if (state.tab === "makeable") {
        pool = pool.filter(function (r) { return r.can_make; });
      } else if (state.tab === "missing") {
        pool = pool.filter(function (r) { return !r.can_make; });
      }
      var matchCount = pool.filter(matchesFilters).length;
      applyBtn.textContent = App.t("btnApply") + " (" + matchCount + ")";
    }

    renderActiveFilterPills();
  }

  function renderActiveFilterPills() {
    var box = document.getElementById("activeFilterPills");
    if (!box) return;
    var pills = [];
    state.tasteFilters.forEach(function (v) {
      pills.push({ group: "taste", val: v, label: App.trTag(v) });
    });
    state.abvLevels.forEach(function (v) {
      pills.push({ group: "abv", val: v, label: App.getAbvLabel(v) });
    });
    state.styleFilters.forEach(function (v) {
      pills.push({ group: "style", val: v, label: App.trStyle(v) });
    });
    state.spiritFilters.forEach(function (v) {
      pills.push({ group: "spirit", val: v, label: App.getSpiritLabel(v) });
    });
    if (state.hideAvoid) {
      pills.push({ group: "hideAvoid", val: "1", label: App.t("pillAvoidOff") });
    }
    if (state.lowSugar) {
      pills.push({ group: "lowSugar", val: "1", label: App.t("pillLowSugar") });
    }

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
          '<button type="button" data-rm-group="' + esc(p.group) + '" data-rm-val="' + esc(p.val) + '" aria-label="' + esc(p.label + " · " + App.t("removeFilterAria")) + '">×</button>' +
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
        else if (g === "hideAvoid") {
          state.hideAvoid = false;
          try { localStorage.setItem("baros_hide_avoid", "0"); } catch (e) {}
        }
        else if (g === "lowSugar") {
          state.lowSugar = false;
          try { localStorage.setItem("baros_low_sugar", "0"); } catch (e) {}
        }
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
    state.hideAvoid = false;
    try { localStorage.setItem("baros_hide_avoid", "0"); } catch (e) {}
    state.lowSugar = false;
    try { localStorage.setItem("baros_low_sugar", "0"); } catch (e) {}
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

  /* Recipe Card & Compact List Rendering */
  function trAvoidLabel(lbl) {
    if (App.getLang() === "en" && lbl === "Ev sahibi sevmiyor") return App.t("profAvoidHostDislikes");
    return lbl;
  }

  function renderRecipeCardHtml(r, opts) {
    var showAvailability = opts && opts.showAvailability;
    var rName = App.recName(r);
    var rDesc = App.recField(r, "description");
    var stars = r.rating ? "★".repeat(r.rating) + "☆".repeat(5 - r.rating) : "";
    var brandsLine = (r.brand_summary && r.brand_summary.length)
      ? '<div class="card-brands"><strong>' + esc(App.t("cardInStock")) + "</strong> " + r.brand_summary.map(function (b) { return esc(App.ingName(b)); }).join(" · ") + "</div>"
      : "";
    var badges = [];
    if (showAvailability) {
      if (r.can_make) {
        badges.push('<span class="pill pill-ready">' + esc(App.t("cardReady")) + "</span>");
      } else {
        badges.push('<span class="pill pill-missing-count">' + esc(App.t("cardMissingCount", { n: (r.missing_ingredients || []).length })) + "</span>");
      }
    }
    badges.push(stylePillHtml(r.style));
    if (r.has_low_stock) {
      var lowNames = (r.low_stock_items || []).slice(0, 2).map(function (nm) { return App.ingName(nm); });
      badges.push('<span class="pill pill-warn">' + esc(App.t("cardLowPrefix")) + " " + esc(lowNames.join(", ")) + "</span>");
    }
    (r.substitutions_used || []).forEach(function (s) {
      badges.push('<span class="pill pill-sub">' + esc(s.badge_label) + "</span>");
    });
    (r.avoid_warnings || []).forEach(function (w) {
      badges.push('<span class="pill pill-danger">⚠ ' + esc(trAvoidLabel(w.label)) + " (" + esc(App.ingName(w.ingredient_name, w.ingredient_key)) + ")</span>");
    });
    if (r.techniques && r.techniques.length) {
      badges.push('<span class="pill pill-tech">' + esc(App.trTechnique(r.techniques[0])) + "</span>");
    }
    (r.tags || []).slice(0, 2).forEach(function (tg) {
      badges.push('<span class="pill">' + esc(App.trTag(tg)) + "</span>");
    });

    var visualRecipe = App.getLang() === "en" ? Object.assign({}, r, { name: rName }) : r;
    return (
      '<article class="recipe-card" data-recipe-id="' + esc(r.id) + '" tabindex="0" role="button">' +
        '<div class="card-visual">' +
          '<span class="cat-pill">' + esc(App.trCat(r.category)) + "</span>" +
          '<span class="abv-pill ' + (r.estimated_abv < 12 ? "light" : "") + '">' + esc(formatAbv(r.estimated_abv)) + "</span>" +
          window.BarOSVisuals.renderCocktailVisual(visualRecipe) +
        "</div>" +
        '<div class="card-body">' +
          '<div class="card-title-row">' +
            '<h3 class="card-title">' + esc(rName) + "</h3>" +
            (stars ? '<span class="card-rating" title="' + esc(L("Puanın", "Your rating")) + '">' + stars + "</span>" : "") +
          "</div>" +
          '<p class="card-desc">' + esc(rDesc) + "</p>" +
          brandsLine +
          '<div class="card-badges">' + badges.join("") + "</div>" +
        "</div>" +
      "</article>"
    );
  }

  function renderRecipeListRowHtml(r, opts) {
    var showAvailability = opts && opts.showAvailability;
    var rName = App.recName(r);
    var badges = [];
    if (showAvailability) {
      if (r.can_make) badges.push('<span class="pill pill-ready">' + esc(App.t("cardReady")) + "</span>");
      else badges.push('<span class="pill pill-missing-count">' + esc(App.t("cardMissingCount", { n: (r.missing_ingredients || []).length })) + "</span>");
    }
    if (r.has_low_stock) badges.push('<span class="pill pill-warn">' + esc(L("Dipte", "Low")) + "</span>");
    (r.substitutions_used || []).slice(0, 2).forEach(function (s) {
      badges.push('<span class="pill pill-sub">' + esc(s.badge_label) + "</span>");
    });
    (r.avoid_warnings || []).slice(0, 1).forEach(function (w) {
      badges.push('<span class="pill pill-danger">⚠ ' + esc(App.ingName(w.ingredient_name, w.ingredient_key)) + "</span>");
    });
    if (r.rating) badges.push('<span class="card-rating">' + r.rating + "★</span>");

    var visualRecipe = App.getLang() === "en" ? Object.assign({}, r, { name: rName }) : r;
    return (
      '<div class="recipe-list-row" data-recipe-id="' + esc(r.id) + '" tabindex="0" role="button">' +
        '<div class="recipe-list-art">' + window.BarOSVisuals.renderCocktailVisual(visualRecipe) + "</div>" +
        '<div class="recipe-list-main">' +
          '<div class="recipe-list-title">' + esc(rName) + "</div>" +
          '<div class="inv-meta">' + esc(App.trCat(r.category)) + " · " + esc(App.trStyle(r.style || "Klasik")) + " · " + esc(formatAbv(r.estimated_abv)) +
            (r.techniques && r.techniques.length ? " · " + esc(App.trTechnique(r.techniques[0])) : "") +
          "</div>" +
        "</div>" +
        '<div class="recipe-list-badges">' + badges.join("") + "</div>" +
      "</div>"
    );
  }

  function renderRecipeCollectionHtml(list, opts) {
    if (state.viewMode === "list") {
      return '<div class="recipe-list-view">' + list.map(function (r) {
        return renderRecipeListRowHtml(r, opts);
      }).join("") + "</div>";
    }
    return '<div class="recipe-grid">' + list.map(function (r) {
      return renderRecipeCardHtml(r, opts);
    }).join("") + "</div>";
  }

  function bindRecipeCardClicks(container) {
    container.querySelectorAll("[data-recipe-id]").forEach(function (el) {
      el.addEventListener("click", function () { App.openRecipeModal(el.getAttribute("data-recipe-id")); });
      el.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          App.openRecipeModal(el.getAttribute("data-recipe-id"));
        }
      });
    });
  }

  function renderAllTab() {
    var container = document.getElementById("tabAll");
    var allRecipes = (state.bootstrap.recipes || []).filter(function (r) { return !isRecipeHidden(r.id); });
    var stockedTotal = (state.bootstrap.inventory || []).filter(isItemStocked).length;
    document.getElementById("countAll").textContent = String(allRecipes.length);
    var subAll = document.getElementById("subCountAll");
    if (subAll) subAll.textContent = String(allRecipes.length);
    var filtered = sortRecipes(allRecipes.filter(matchesFilters));

    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">' + esc(App.t("noFilterMatchTitle")) + "</div>";
      return;
    }

    var bannerHtml = "";
    if (stockedTotal === 0 && !hasAnyFilterActive()) {
      bannerHtml =
        '<div class="welcome-banner">' +
          '<div class="welcome-banner-text"><strong>' + esc(L("Barın henüz boş görünüyor.", "Your bar looks empty so far.")) + "</strong> " + esc(L("Elindeki şişeleri ve mikserleri seçerek anında yapabileceğin kokteylleri gör.", "Pick the bottles and mixers you own to immediately see what you can craft.")) + "</div>" +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button class="btn btn-primary btn-sm" type="button" id="btnBannerQuickSetup">' + esc(App.t("quickStartBtn")) + "</button>" +
            '<button class="btn btn-sm" type="button" id="btnBannerImportProfile">' + esc(L("Profil İçe Aktar", "Import Profile")) + "</button>" +
          "</div>" +
        "</div>";
    }

    var sortLabel = App.getSortLabel(state.sortBy);
    container.innerHTML =
      bannerHtml +
      '<div class="section-meta">' +
        "<span>" + esc(L(filtered.length + " / " + allRecipes.length + " kokteyl listeleniyor", "Showing " + filtered.length + " / " + allRecipes.length + " cocktails")) + "</span>" +
        "<span>" + esc(App.t("summarySort", { label: sortLabel })) + "</span>" +
      "</div>" +
      renderRecipeCollectionHtml(filtered, { showAvailability: true });

    var bqs = document.getElementById("btnBannerQuickSetup");
    if (bqs) bqs.addEventListener("click", function () { App.switchTab("makeable"); });
    var bip = document.getElementById("btnBannerImportProfile");
    if (bip) bip.addEventListener("click", App.openProfileModal);
    bindRecipeCardClicks(container);
  }

  function renderMakeableTab() {
    var container = document.getElementById("tabMakeable");
    var allMakeable = (state.bootstrap.recipes || []).filter(function (r) { return !isRecipeHidden(r.id) && r.can_make; });
    var stockedTotal = (state.bootstrap.inventory || []).filter(isItemStocked).length;
    document.getElementById("countMakeable").textContent = String(allMakeable.length);

    if (!allMakeable.length) {
      if (stockedTotal === 0) {
        var step = state.quickSetupStep || 1;
        if (step < 1 || step > 3) step = 1;
        var selStockCount = state.quickSetupSelected.length;
        var selSubCount = state.quickSetupSubs.length;
        var selAvoidCount = state.quickSetupAvoids.length;
        var totalChoices = selStockCount + selSubCount + selAvoidCount;
        var setupGroups = App.getQuickSetupGroups(QUICK_SETUP_GROUPS);
        var setupSubs = App.getQuickSetupSubs(QUICK_SETUP_SUBSTITUTIONS);
        var setupAvoids = App.getQuickSetupAvoids(QUICK_SETUP_AVOIDS);

        var stepTabs = [
          { n: 1, label: L("1. Şişe & Mikserler", "1. Bottles & Mixers"), count: selStockCount },
          { n: 2, label: L("2. İkame Önerileri", "2. Substitutions"), count: selSubCount },
          { n: 3, label: L("3. Sevmediklerim", "3. Avoided"), count: selAvoidCount }
        ].map(function (st) {
          return (
            '<button type="button" class="quick-step-btn ' + (step === st.n ? "active" : "") + '" data-quick-step="' + st.n + '">' +
              esc(st.label) + (st.count > 0 ? ' <span class="quick-step-badge">' + st.count + "</span>" : "") +
            "</button>"
          );
        }).join("");

        var stepBodyHtml = "";
        var actionsHtml = "";

        if (step === 1) {
          var groupsHtml = setupGroups.map(function (grp, gIdx) {
            var helperBtn = gIdx === 1
              ? '<button id="btnQuickSelectMixers" class="btn btn-sm" type="button">' + esc(L("Temel Mikserleri Seç", "Select Core Mixers")) + "</button>"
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

          stepBodyHtml = groupsHtml;
          actionsHtml =
            '<button class="btn btn-primary" type="button" id="btnQuickNextStep">' + esc(L("İleri: İkame Önerileri →", "Next: Substitutions →") + (selStockCount > 0 ? " (" + App.t("quickSelectedCount", { n: selStockCount }) + ")" : "")) + "</button>" +
            '<button class="btn" type="button" id="btnQuickSkipStep">' + esc(App.t("quickSkip")) + "</button>" +
            '<button class="btn" type="button" id="btnEmptyGoBar">' + esc(L("Barım'dan Detaylı Seç", "Pick in My Bar")) + "</button>" +
            '<button class="btn" type="button" id="btnEmptyImportProfile">' + esc(L("Profil JSON İçe Aktar", "Import Profile JSON")) + "</button>";
        } else if (step === 2) {
          var subCardsHtml = setupSubs.map(function (sub) {
            var active = state.quickSetupSubs.indexOf(sub.id) !== -1;
            return (
              '<button type="button" class="quick-sub-card ' + (active ? "active" : "") + '" data-quick-sub="' + esc(sub.id) + '" aria-pressed="' + (active ? "true" : "false") + '">' +
                '<span class="quick-sub-check">' + (active ? "✓" : "+") + "</span>" +
                '<span class="quick-sub-text">' +
                  "<strong>" + esc(sub.from_name) + " → " + esc(sub.to_name) + "</strong>" +
                  '<span class="inv-meta">' + esc(sub.note) + "</span>" +
                "</span>" +
              "</button>"
            );
          }).join("");

          stepBodyHtml =
            '<div class="quick-setup-group">' +
              '<div class="quick-setup-group-head">' +
                '<span class="quick-setup-group-title">' + esc(App.t("quickStep2Title")) + "</span>" +
                '<button id="btnQuickSelectPopularSubs" class="btn btn-sm" type="button">' + esc(L("Popülerleri Seç", "Select Popular")) + "</button>" +
              "</div>" +
              '<p class="inv-meta" style="margin:0;">' + esc(App.t("quickStep2Sub")) + "</p>" +
              '<div class="quick-sub-list">' + subCardsHtml + "</div>" +
            "</div>";

          actionsHtml =
            '<button class="btn" type="button" id="btnQuickPrevStep">' + esc(App.t("quickBack")) + "</button>" +
            '<button class="btn btn-primary" type="button" id="btnQuickNextStep">' + esc(L("İleri: Sevmediklerim →", "Next: Avoided →") + (selSubCount > 0 ? " (" + App.t("quickSelectedCount", { n: selSubCount }) + ")" : "")) + "</button>" +
            '<button class="btn" type="button" id="btnQuickSkipStep">' + esc(App.t("quickSkip")) + "</button>";
        } else {
          var presetAvoidKeys = setupAvoids.map(function (a) { return a.ingredient_key; });
          var avoidChipsHtml = setupAvoids.map(function (av) {
            var active = state.quickSetupAvoids.some(function (x) { return x.ingredient_key === av.ingredient_key; });
            return (
              '<button type="button" class="quick-chip ' + (active ? "active" : "") + '" data-quick-avoid="' + esc(av.ingredient_key) + '" aria-pressed="' + (active ? "true" : "false") + '">' +
                (active ? "✓ " : "") + esc(av.name) +
              "</button>"
            );
          }).join("");
          var customAvoids = state.quickSetupAvoids.filter(function (x) { return presetAvoidKeys.indexOf(x.ingredient_key) === -1; });
          var customAvoidChips = customAvoids.map(function (av) {
            return (
              '<button type="button" class="quick-chip active" data-quick-avoid-remove="' + esc(av.ingredient_key) + '">' +
                "✓ " + esc(av.name) + " ×" +
              "</button>"
            );
          }).join("");

          var finishLabel = totalChoices > 0
            ? (App.t("quickFinish") + " (" + totalChoices + ")")
            : L("Kurulumu Tamamla (Boş Geç)", "Finish Setup (Skip)");

          stepBodyHtml =
            '<div class="quick-setup-group">' +
              '<div class="quick-setup-group-head">' +
                '<span class="quick-setup-group-title">' + esc(App.t("quickStep3Title")) + "</span>" +
              "</div>" +
              '<p class="inv-meta" style="margin:0;">' + esc(App.t("quickStep3Sub")) + "</p>" +
              '<label class="field" style="max-width:340px;">' +
                "<span>" + esc(App.t("quickOwnerNameLabel")) + "</span>" +
                '<input id="quickSetupOwnerInput" type="text" maxlength="80" placeholder="' + esc(App.t("quickOwnerNamePh")) + '" value="' + esc(state.quickSetupOwnerName || "") + '">' +
              "</label>" +
              '<div class="quick-setup-chips">' + avoidChipsHtml + customAvoidChips + "</div>" +
              '<div class="quick-custom-avoid-row">' +
                '<input id="quickCustomAvoidInput" class="search-input" style="padding-left:10px;" type="text" maxlength="60" placeholder="' + esc(App.t("quickCustomAvoidPh")) + '">' +
                '<button id="btnQuickAddCustomAvoid" class="btn btn-sm" type="button">' + esc(App.t("quickAvoidAdd")) + "</button>" +
              "</div>" +
            "</div>";

          actionsHtml =
            '<button class="btn" type="button" id="btnQuickPrevStep">' + esc(App.t("quickBack")) + "</button>" +
            '<button class="btn btn-primary" type="button" id="btnQuickSetupFinish">' + esc(finishLabel) + "</button>" +
            '<button class="btn" type="button" id="btnEmptyGoAll">' + esc(L("Tamamını Atla → Tüm Tarifler", "Skip All → All Recipes")) + "</button>";
        }

        container.innerHTML =
          '<div class="quick-setup-card">' +
            '<div class="quick-setup-top-row">' +
              '<div class="quick-setup-head" style="text-align:left;">' +
                '<h2 class="quick-setup-title">' + esc(App.t("quickStep1Title")) + "</h2>" +
                '<p class="quick-setup-sub" style="margin:0;">' + esc(L("Tüm aşamalar tamamen isteğe bağlıdır; dilediğiniz adımı veya kurulumun tamamını atlayabilirsiniz.", "Every step is optional; skip any step or the entire wizard anytime.")) + "</p>" +
              "</div>" +
              '<button class="btn btn-sm" type="button" id="btnQuickSkipAllTop">' + esc(L("Kurulumu Atla", "Skip Setup")) + "</button>" +
            "</div>" +
            '<div class="quick-setup-stepper">' + stepTabs + "</div>" +
            stepBodyHtml +
            '<div class="quick-setup-actions">' + actionsHtml + "</div>" +
          "</div>";

        function resetQuickWizard() {
          state.quickSetupStep = 1;
          state.quickSetupSelected = [];
          state.quickSetupSubs = [];
          state.quickSetupAvoids = [];
          state.quickSetupOwnerName = "";
        }

        container.querySelectorAll("[data-quick-step]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            state.quickSetupStep = Number(btn.getAttribute("data-quick-step") || 1);
            renderMakeableTab();
          });
        });

        var skipAllTop = document.getElementById("btnQuickSkipAllTop");
        if (skipAllTop) {
          skipAllTop.addEventListener("click", function () {
            resetQuickWizard();
            App.switchTab("all");
          });
        }

        var prevBtn = document.getElementById("btnQuickPrevStep");
        if (prevBtn) {
          prevBtn.addEventListener("click", function () {
            state.quickSetupStep = Math.max(1, step - 1);
            renderMakeableTab();
          });
        }

        var nextBtn = document.getElementById("btnQuickNextStep");
        if (nextBtn) {
          nextBtn.addEventListener("click", function () {
            state.quickSetupStep = Math.min(3, step + 1);
            renderMakeableTab();
          });
        }

        var skipStepBtn = document.getElementById("btnQuickSkipStep");
        if (skipStepBtn) {
          skipStepBtn.addEventListener("click", function () {
            if (step === 2) state.quickSetupSubs = [];
            state.quickSetupStep = Math.min(3, step + 1);
            renderMakeableTab();
          });
        }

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

        container.querySelectorAll("[data-quick-sub]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var sid = btn.getAttribute("data-quick-sub");
            var idx = state.quickSetupSubs.indexOf(sid);
            if (idx === -1) state.quickSetupSubs.push(sid);
            else state.quickSetupSubs.splice(idx, 1);
            renderMakeableTab();
          });
        });

        var popSubsBtn = document.getElementById("btnQuickSelectPopularSubs");
        if (popSubsBtn) {
          popSubsBtn.addEventListener("click", function () {
            ["sub-lime-lemon", "sub-cranberry-cherry"].forEach(function (sid) {
              if (state.quickSetupSubs.indexOf(sid) === -1) state.quickSetupSubs.push(sid);
            });
            renderMakeableTab();
          });
        }

        var ownerInp = document.getElementById("quickSetupOwnerInput");
        if (ownerInp) {
          ownerInp.addEventListener("input", function () {
            state.quickSetupOwnerName = ownerInp.value;
          });
        }

        container.querySelectorAll("[data-quick-avoid]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var key = btn.getAttribute("data-quick-avoid");
            var idx = state.quickSetupAvoids.findIndex(function (x) { return x.ingredient_key === key; });
            if (idx === -1) {
              var preset = setupAvoids.find(function (a) { return a.ingredient_key === key; });
              if (preset) state.quickSetupAvoids.push(Object.assign({}, preset));
            } else {
              state.quickSetupAvoids.splice(idx, 1);
            }
            renderMakeableTab();
          });
        });

        container.querySelectorAll("[data-quick-avoid-remove]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var key = btn.getAttribute("data-quick-avoid-remove");
            state.quickSetupAvoids = state.quickSetupAvoids.filter(function (x) { return x.ingredient_key !== key; });
            renderMakeableTab();
          });
        });

        var addCustomAvoid = function () {
          var inp = document.getElementById("quickCustomAvoidInput");
          if (!inp) return;
          var raw = inp.value.trim();
          if (!raw) return;
          var key = normalizeSearchText(raw).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
          if (!key) return;
          if (!state.quickSetupAvoids.some(function (x) { return x.ingredient_key === key; })) {
            state.quickSetupAvoids.push({ ingredient_key: key, name: raw, reason: "" });
          }
          inp.value = "";
          renderMakeableTab();
        };
        var addCustomAvoidBtn = document.getElementById("btnQuickAddCustomAvoid");
        if (addCustomAvoidBtn) addCustomAvoidBtn.addEventListener("click", addCustomAvoid);
        var addCustomAvoidInp = document.getElementById("quickCustomAvoidInput");
        if (addCustomAvoidInp) {
          addCustomAvoidInp.addEventListener("keydown", function (ev) {
            if (ev.key === "Enter") {
              ev.preventDefault();
              addCustomAvoid();
            }
          });
        }

        var finishBtn = document.getElementById("btnQuickSetupFinish");
        if (finishBtn) {
          finishBtn.addEventListener("click", function () {
            var keys = state.quickSetupSelected.slice();
            var subIds = state.quickSetupSubs.slice();
            var avoids = state.quickSetupAvoids.slice();
            var ownerName = (state.quickSetupOwnerName || "").trim();

            if (!keys.length && !subIds.length && !avoids.length && !ownerName) {
              resetQuickWizard();
              showToast(L("Kurulum atlandı, tüm tariflere göz atabilirsin", "Setup skipped — browse all recipes anytime"));
              App.switchTab("all");
              return;
            }

            finishBtn.disabled = true;
            var chain = Promise.resolve();
            var addedStock = 0;

            if (keys.length) {
              chain = chain.then(function () {
                return apiFetch("./api/inventory/quick-stock", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ ingredient_keys: keys })
                }).then(function (res) {
                  addedStock = Number(res.updated_count || keys.length);
                });
              });
            }

            if (subIds.length || avoids.length || ownerName) {
              chain = chain.then(function () {
                var prof = JSON.parse(JSON.stringify((state.bootstrap && state.bootstrap.profile) || {}));
                if (ownerName) prof.owner_name = ownerName;
                prof.substitutions = Array.isArray(prof.substitutions) ? prof.substitutions : [];
                prof.avoid_rules = Array.isArray(prof.avoid_rules) ? prof.avoid_rules : [];
                subIds.forEach(function (sid) {
                  var preset = setupSubs.find(function (s) { return s.id === sid; });
                  if (!preset) return;
                  var exists = prof.substitutions.some(function (s) {
                    return s.id === preset.id || (s.from_key === preset.from_key && s.to_key === preset.to_key);
                  });
                  if (!exists) prof.substitutions.push(Object.assign({ enabled: true }, preset));
                });
                var labelBase = (prof.owner_name && prof.owner_name !== "Ev Barım" && prof.owner_name !== "My Home Bar")
                  ? App.t("profAvoidOwnerDislikes", { owner: prof.owner_name })
                  : App.t("profAvoidHostDislikes");
                avoids.forEach(function (av) {
                  var exists = prof.avoid_rules.some(function (a) { return a.ingredient_key === av.ingredient_key; });
                  if (!exists) {
                    prof.avoid_rules.push({
                      id: "avoid-" + av.ingredient_key + "-" + Date.now(),
                      ingredient_key: av.ingredient_key,
                      label: labelBase,
                      reason: av.reason || ""
                    });
                  }
                });
                return apiFetch("./api/profile", {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(prof)
                });
              });
            }

            chain.then(function () {
              resetQuickWizard();
              return App.loadBootstrap();
            }).then(function () {
              var parts = [];
              if (addedStock > 0) parts.push(L(addedStock + " malzeme", addedStock + " items"));
              if (subIds.length > 0) parts.push(L(subIds.length + " ikame", subIds.length + " swaps"));
              if (avoids.length > 0) parts.push(L(avoids.length + " uyarı", avoids.length + " warnings"));
              showToast(App.t("quickSavedEmptyToast") + (parts.length ? ": " + parts.join(", ") : "!"));
              var unlocked = (state.bootstrap.recipes || []).some(function (r) { return r.can_make; });
              App.switchTab(unlocked ? "makeable" : "all");
            }).catch(function (e) {
              finishBtn.disabled = false;
              showToast(e.message);
            });
          });
        }

        var impBtn = document.getElementById("btnEmptyImportProfile");
        if (impBtn) impBtn.addEventListener("click", App.openProfileModal);
        var goBar = document.getElementById("btnEmptyGoBar");
        if (goBar) goBar.addEventListener("click", function () { App.switchTab("bar"); });
        var goAll = document.getElementById("btnEmptyGoAll");
        if (goAll) {
          goAll.addEventListener("click", function () {
            resetQuickWizard();
            App.switchTab("all");
          });
        }
        return;
      }

      container.innerHTML =
        '<div class="empty-state">' +
          '<div style="font-size:1.05rem;font-weight:700;color:var(--text);margin-bottom:6px;">' + esc(App.t("emptyMakeableTitle")) + "</div>" +
          '<p style="margin:0 0 14px;font-size:0.86rem;">' + esc(App.t("emptyMakeableSub")) + "</p>" +
          '<div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">' +
            '<button class="btn btn-primary" type="button" id="btnEmptyGoMissing">' + esc(L("Eksik Malzemeliye Bak", "Browse Missing Items")) + "</button>" +
            '<button class="btn" type="button" id="btnEmptyGoBar">' + esc(App.t("quickGoBarBtn")) + "</button>" +
          "</div>" +
        "</div>";
      var goMiss = document.getElementById("btnEmptyGoMissing");
      if (goMiss) goMiss.addEventListener("click", function () { App.switchTab("missing"); });
      var goBar2 = document.getElementById("btnEmptyGoBar");
      if (goBar2) goBar2.addEventListener("click", function () { App.switchTab("bar"); });
      return;
    }

    var filtered = sortRecipes(allMakeable.filter(matchesFilters));
    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">' + esc(App.t("noFilterMatchTitle")) + "</div>";
      return;
    }

    var sortLabel = App.getSortLabel(state.sortBy);
    container.innerHTML =
      '<div class="section-meta">' +
        "<span>" + esc(App.t("summaryMakeable", { n: filtered.length })) + "</span>" +
        "<span>" + esc(App.t("summarySort", { label: sortLabel })) + "</span>" +
      "</div>" +
      renderRecipeCollectionHtml(filtered, { showAvailability: false });
    bindRecipeCardClicks(container);
  }

  function renderMissingTab() {
    var container = document.getElementById("tabMissing");
    var allMissing = (state.bootstrap.recipes || []).filter(function (r) { return !isRecipeHidden(r.id) && !r.can_make; });
    var oneMissingGroups = (state.bootstrap.one_missing || []).map(function (g) {
      var recs = (g.recipes || []).filter(function (r) { return !isRecipeHidden(r.id); });
      return { ingredient_key: g.ingredient_key, ingredient_name: g.ingredient_name, unlock_count: recs.length, recipes: recs };
    }).filter(function (g) { return g.unlock_count > 0; });
    var oneCount = allMissing.filter(function (r) { return (r.missing_ingredients || []).length === 1; }).length;
    var multiCount = allMissing.filter(function (r) { return (r.missing_ingredients || []).length >= 2; }).length;
    document.getElementById("countMissing").textContent = String(allMissing.length);

    if (!allMissing.length) {
      container.innerHTML = '<div class="empty-state">' + esc(App.t("emptyMissingTitle")) + "</div>";
      return;
    }

    var modeBarHtml =
      '<div class="missing-mode-bar">' +
        '<div class="seg-tabs" role="group" aria-label="' + esc(L("Eksik malzeme sayısı filtresi", "Missing count filter")) + '">' +
          '<button type="button" data-missing-mode="all" class="' + (state.missingMode === "all" ? "active" : "") + '">' + esc(App.t("missingFilterAll", { n: allMissing.length })) + "</button>" +
          '<button type="button" data-missing-mode="one" class="' + (state.missingMode === "one" ? "active" : "") + '">' + esc(App.t("missingFilterOne", { n: oneCount })) + "</button>" +
          '<button type="button" data-missing-mode="multi" class="' + (state.missingMode === "multi" ? "active" : "") + '">' + esc(App.t("missingFilterMulti", { n: multiCount })) + "</button>" +
        "</div>" +
        '<span class="inv-meta">' + esc(App.t("missingHint")) + "</span>" +
      "</div>";

    var bodyHtml = "";
    var activeFilter = hasAnyFilterActive();

    if (state.missingMode === "one") {
      var sortedGroups = oneMissingGroups.slice().sort(function (a, b) {
        var an = App.ingName(a.ingredient_name, a.ingredient_key);
        var bn = App.ingName(b.ingredient_name, b.ingredient_key);
        if (state.sortBy === "alpha_desc") return compareTr(bn, an);
        if (state.sortBy === "popular" || state.sortBy === "default") {
          var diff = (b.unlock_count || 0) - (a.unlock_count || 0);
          return diff !== 0 ? diff : compareTr(an, bn);
        }
        return compareTr(an, bn);
      });
      var groupsHtml = sortedGroups.map(function (g) {
        var visible = (g.recipes || []).filter(matchesFilters);
        if (!visible.length && activeFilter) return "";
        var list = sortRecipes(visible.length ? visible : g.recipes);
        var dispIng = App.ingName(g.ingredient_name, g.ingredient_key);
        var inList = isInShoppingList(g.ingredient_key, g.ingredient_name);
        return (
          '<div class="missing-group">' +
            '<div class="missing-group-head">' +
              '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                '<h3 class="missing-group-title">' + esc(dispIng) + "</h3>" +
                '<span class="pill pill-sub">' + esc(App.t("guideShopUnlock", { n: g.unlock_count })) + "</span>" +
              "</div>" +
              '<button class="btn btn-sm ' + (inList ? "" : "btn-primary") + '" type="button" data-add-shop-key="' + esc(g.ingredient_key) + '" data-add-shop-name="' + esc(g.ingredient_name) + '" ' + (inList ? "disabled" : "") + ">" +
                esc(inList ? App.t("barInList") : L("+ Listeye Ekle", "+ Add to List")) +
              "</button>" +
            "</div>" +
            '<div class="mini-grid">' +
              list.map(function (r) {
                var rName = App.recName(r);
                var visualRecipe = App.getLang() === "en" ? Object.assign({}, r, { name: rName }) : r;
                return (
                  '<div class="mini-card" data-recipe-id="' + esc(r.id) + '">' +
                    '<div class="mini-card-art">' + window.BarOSVisuals.renderCocktailVisual(visualRecipe) + "</div>" +
                    '<div style="min-width:0;">' +
                      '<div style="font-weight:700;font-size:0.9rem;">' + esc(rName) + "</div>" +
                      '<div class="inv-meta">' + esc(App.trCat(r.category)) + " · " + esc(App.trStyle(r.style || "Klasik")) + " · " + esc(formatAbv(r.estimated_abv)) + "</div>" +
                    "</div>" +
                  "</div>"
                );
              }).join("") +
            "</div>" +
          "</div>"
        );
      }).join("");
      bodyHtml = groupsHtml || '<div class="empty-state">' + esc(App.t("noFilterMatchTitle")) + "</div>";
    } else {
      var pool = allMissing.filter(function (r) {
        var mc = (r.missing_ingredients || []).length;
        if (state.missingMode === "multi") return mc >= 2;
        return true;
      }).filter(matchesFilters);

      if (state.sortBy === "default") {
        pool.sort(function (a, b) {
          var d = (a.missing_ingredients || []).length - (b.missing_ingredients || []).length;
          return d !== 0 ? d : compareTr(App.recName(a), App.recName(b));
        });
      } else {
        pool = sortRecipes(pool);
      }

      if (!pool.length) {
        bodyHtml = '<div class="empty-state">' + esc(App.t("noFilterMatchTitle")) + "</div>";
      } else {
        bodyHtml = '<div class="missing-recipe-list">' + pool.map(function (r) {
          var rName = App.recName(r);
          var visualRecipe = App.getLang() === "en" ? Object.assign({}, r, { name: rName }) : r;
          var missing = r.missing_ingredients || [];
          var pillsHtml = missing.map(function (m) {
            var inList = isInShoppingList(m.key, m.name);
            var dispM = App.ingName(m.name, m.key);
            var origDisp = App.ingName(m.original_name || m.name, m.key);
            var tipAttr = m.substitution_label
              ? ' title="' + esc(L("Orijinal: ", "Original: ") + origDisp + " (" + m.substitution_label + ")") + '"'
              : "";
            var subTag = m.substitution_label ? (" " + App.t("cardSubTag")) : "";
            return (
              '<button type="button" class="missing-ing-btn ' + (inList ? "in-list" : "") + '"' + tipAttr + ' data-add-shop-key="' + esc(m.key) + '" data-add-shop-name="' + esc(m.name) + '" ' + (inList ? "disabled" : "") + ">" +
                (inList ? "✓ " : "+ ") + esc(dispM + subTag) +
              "</button>"
            );
          }).join("");

          return (
            '<div class="missing-recipe-card">' +
              '<div class="missing-recipe-top" data-recipe-id="' + esc(r.id) + '">' +
                '<div class="mini-card-art">' + window.BarOSVisuals.renderCocktailVisual(visualRecipe) + "</div>" +
                '<div style="min-width:0;flex:1;">' +
                  '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
                    '<strong style="font-size:0.94rem;">' + esc(rName) + "</strong>" +
                    '<span class="pill pill-missing-count">' + esc(App.t("cardMissingCount", { n: missing.length })) + "</span>" +
                  "</div>" +
                  '<div class="inv-meta">' + esc(App.trCat(r.category)) + " · " + esc(App.trStyle(r.style || "Klasik")) + " · " + esc(formatAbv(r.estimated_abv)) + "</div>" +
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


  App.hasIngredientKey = hasIngredientKey;
  App.matchesSingleSpirit = matchesSingleSpirit;
  App.matchesAbvLevel = matchesAbvLevel;
  App.matchesFilters = matchesFilters;
  App.sortRecipes = sortRecipes;
  App.stylePillHtml = stylePillHtml;
  App.hasAnyFilterActive = hasAnyFilterActive;
  App.updateFilterControlsUi = updateFilterControlsUi;
  App.renderActiveFilterPills = renderActiveFilterPills;
  App.clearAllFilters = clearAllFilters;
  App.renderCocktailTab = renderCocktailTab;
  App.refreshRecipeViews = refreshRecipeViews;
  App.renderRecipeCardHtml = renderRecipeCardHtml;
  App.bindRecipeCardClicks = bindRecipeCardClicks;
  App.renderAllTab = renderAllTab;
  App.renderMakeableTab = renderMakeableTab;
  App.renderMissingTab = renderMissingTab;
})(window.BarOS = window.BarOS || {});
