/* BarOS — js/recipes.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var ABV_LABELS = App.ABV_LABELS;
  var LIQUEUR_KEYS = App.LIQUEUR_KEYS;
  var QUICK_SETUP_GROUPS = App.QUICK_SETUP_GROUPS;
  var SORT_LABELS = App.SORT_LABELS;
  var SPIRIT_LABELS = App.SPIRIT_LABELS;
  var addToShoppingList = App.addToShoppingList;
  var apiFetch = App.apiFetch;
  var compareTr = App.compareTr;
  var esc = App.esc;
  var formatAbv = App.formatAbv;
  var isInShoppingList = App.isInShoppingList;
  var isItemStocked = App.isItemStocked;
  var isRecipeHidden = App.isRecipeHidden;
  var isRecipeLowSugar = App.isRecipeLowSugar;
  var showToast = App.showToast;
  var state = App.state;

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
      hiddenRecBtn.textContent = "Gizlenenler (" + hiddenRecCount + ")";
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
      clearBtn.textContent = totalCount > 0 ? ("Temizle (" + totalCount + ")") : "Temizle";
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
    if (state.hideAvoid) {
      pills.push({ group: "hideAvoid", val: "1", label: "Kaçınılanlar gizli" });
    }
    if (state.lowSugar) {
      pills.push({ group: "lowSugar", val: "1", label: "Düşük Şeker / Şekersiz" });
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
    if (r.techniques && r.techniques.length) {
      badges.push('<span class="pill pill-tech">' + esc(r.techniques[0]) + "</span>");
    }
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

  function renderRecipeListRowHtml(r, opts) {
    var showAvailability = opts && opts.showAvailability;
    var badges = [];
    if (showAvailability) {
      if (r.can_make) badges.push('<span class="pill pill-ready">Hazır</span>');
      else badges.push('<span class="pill pill-missing-count">' + (r.missing_ingredients || []).length + " eksik</span>");
    }
    if (r.has_low_stock) badges.push('<span class="pill pill-warn">Dipte</span>');
    (r.avoid_warnings || []).slice(0, 1).forEach(function (w) {
      badges.push('<span class="pill pill-danger">⚠ ' + esc(w.ingredient_name) + "</span>");
    });
    if (r.rating) badges.push('<span class="card-rating">' + r.rating + "★</span>");

    return (
      '<div class="recipe-list-row" data-recipe-id="' + esc(r.id) + '" tabindex="0" role="button">' +
        '<div class="recipe-list-art">' + window.BarOSVisuals.renderCocktailVisual(r) + "</div>" +
        '<div class="recipe-list-main">' +
          '<div class="recipe-list-title">' + esc(r.name) + "</div>" +
          '<div class="inv-meta">' + esc(r.category) + " · " + esc(r.style || "Klasik") + " · " + esc(formatAbv(r.estimated_abv)) +
            (r.techniques && r.techniques.length ? " · " + esc(r.techniques[0]) : "") +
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
              return App.loadBootstrap();
            }).then(function () {
              var unlocked = (state.bootstrap.recipes || []).some(function (r) { return r.can_make; });
              if (unlocked) App.switchTab("makeable");
            }).catch(function (e) {
              applyBtn.disabled = false;
              showToast(e.message);
            });
          });
        }

        var impBtn = document.getElementById("btnEmptyImportProfile");
        if (impBtn) impBtn.addEventListener("click", App.openProfileModal);
        var goBar = document.getElementById("btnEmptyGoBar");
        if (goBar) goBar.addEventListener("click", function () { App.switchTab("bar"); });
        var goAll = document.getElementById("btnEmptyGoAll");
        if (goAll) goAll.addEventListener("click", function () { App.switchTab("all"); });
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
      if (goMiss) goMiss.addEventListener("click", function () { App.switchTab("missing"); });
      var goBar2 = document.getElementById("btnEmptyGoBar");
      if (goBar2) goBar2.addEventListener("click", function () { App.switchTab("bar"); });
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
