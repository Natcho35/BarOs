/* BarOS — app.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var OVERLAY_IDS = App.OVERLAY_IDS;
  var addToShoppingList = App.addToShoppingList;
  var apiFetch = App.apiFetch;
  var initTheme = App.initTheme;
  var initViewportSync = App.initViewportSync;
  var isItemStocked = App.isItemStocked;
  var showToast = App.showToast;
  var state = App.state;
  var syncUnitUi = App.syncUnitUi;
  var updateOverlayScrollLock = App.updateOverlayScrollLock;
  var updateShoppingBadge = App.updateShoppingBadge;

  /* Bootstrap, Page & Tab Switch */
  function updateNavCounters() {
    if (!state.bootstrap) return;
    var allRecipes = (state.bootstrap.recipes || []).filter(function (r) { return !App.isRecipeHidden(r.id); });
    var inv = (state.bootstrap.inventory || []).filter(function (it) { return !App.isInventoryHidden(it.id); });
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

  function renderAll(opts) {
    if (!state.bootstrap) return;
    opts = opts || {};
    var rawOwner = (state.bootstrap.profile && state.bootstrap.profile.owner_name) || "";
    document.getElementById("ownerBadge").textContent =
      (!rawOwner || (App.getLang() === "en" && rawOwner === "Ev Barım")) ? App.t("ownerDefault") : rawOwner;
    var btnProfile = document.getElementById("btnProfile");
    if (btnProfile) {
      var qCount = Number(state.bootstrap.quarantine_count || 0);
      btnProfile.classList.toggle("has-quarantine-alert", qCount > 0);
      btnProfile.title = qCount > 0
        ? App.t("navProfileAlertTitle", { n: qCount })
        : App.t("navProfileTitle");
    }
    state.shopping = state.bootstrap.shopping || [];
    App.updateOrdersBadge(state.bootstrap.active_order_count || 0);
    updateShoppingBadge();
    updateNavCounters();

    if (!state.hasInitializedTab) {
      state.hasInitializedTab = true;
      var makeableCount = (state.bootstrap.recipes || []).filter(function (r) { return !App.isRecipeHidden(r.id) && r.can_make; }).length;
      state.tab = makeableCount > 0 ? "makeable" : "all";
    }

    var sortSel = document.getElementById("sortSelect");
    if (sortSel) sortSel.value = state.sortBy;

    App.updateFilterControlsUi();
    state.dirty = { all: true, makeable: true, missing: true, bar: !opts.skipBarRender };

    if (state.page === "cocktails") {
      App.renderCocktailTab(state.tab);
    } else if (state.page === "bar") {
      if (!opts.skipBarRender) {
        App.renderBarTab();
        state.dirty.bar = false;
      }
    } else if (state.page === "guide") {
      App.renderGuidePage();
    } else if (state.page === "shopping") {
      App.renderShoppingPage();
    } else if (state.page === "orders") {
      App.renderOrdersPage();
    }
    syncPageAndTabDom();
  }

  function ensureKnowledgeLoaded() {
    var lang = App.getLang();
    if (state.knowledgeCache && state.knowledgeLang === lang) {
      if (state.bootstrap && !state.bootstrap.knowledge) {
        state.bootstrap.knowledge = state.knowledgeCache;
      }
      return Promise.resolve(state.knowledgeCache);
    }
    if (state.knowledgePromise && state.knowledgePromiseLang === lang) return state.knowledgePromise;
    state.knowledgePromiseLang = lang;
    state.knowledgePromise = apiFetch("./api/knowledge?lang=" + encodeURIComponent(lang)).then(function (data) {
      if (App.getLang() !== lang) {
        state.knowledgePromise = null;
        return ensureKnowledgeLoaded();
      }
      state.knowledgeCache = data;
      state.knowledgeLang = lang;
      if (state.bootstrap) state.bootstrap.knowledge = data;
      state.knowledgePromise = null;
      return data;
    }).catch(function (e) {
      state.knowledgePromise = null;
      throw e;
    });
    return state.knowledgePromise;
  }

  function rerenderOpenOverlays() {
    var isVisible = function (id) {
      var el = document.getElementById(id);
      return el && !el.classList.contains("hidden");
    };
    if (state.bootstrap) {
      if (state.activeRecipeId && isVisible("recipeModalOverlay")) {
        var r = (state.bootstrap.recipes || []).find(function (x) { return x.id === state.activeRecipeId; });
        if (r) App.renderRecipeModal(r);
      }
      if (state.activeDrinkId && isVisible("drinkDetailOverlay") && typeof App.openDrinkDetailModal === "function") {
        var dItem = (state.bootstrap.inventory || []).find(function (x) { return x.id === state.activeDrinkId; });
        if (dItem) App.openDrinkDetailModal(dItem);
      }
      if (isVisible("profileModalOverlay")) {
        App.openProfileModal();
      }
      if (isVisible("menuModalOverlay")) {
        App.openMenuModal();
      }
      if (isVisible("hiddenItemsOverlay")) {
        App.openHiddenItemsModal(state.hiddenModalTab || "recipes");
      }
    }
    if (isVisible("aiDrawerOverlay")) {
      App.loadAiModels();
      App.renderAiMessages();
    }
  }

  function switchAppLanguage(nextLang) {
    var lang = App.setLang(nextLang);
    App.applyStaticLang();
    state.knowledgeCache = null;
    state.knowledgeLang = null;
    state.knowledgePromise = null;
    state.modelsLoaded = false;
    if (state.bootstrap) state.bootstrap.knowledge = null;

    var tasks = [];
    if (lang === "en") {
      tasks.push(App.ensureEnContent().catch(function (e) {
        showToast(App.t("loadEnErr", { msg: e.message }));
      }));
    }
    if (state.page === "guide" || state.page === "shopping" || state.activeDrinkId) {
      if (state.page === "guide") {
        var gBody = document.getElementById("guidePageBody");
        if (gBody) gBody.innerHTML = '<div class="empty-state">' + App.esc(App.t("loadingGuide")) + "</div>";
      }
      tasks.push(ensureKnowledgeLoaded().catch(function (e) {
        if (state.page === "guide") showToast(App.t("loadGuideErr", { msg: e.message }));
      }));
    }
    if (state.bootstrap) renderAll();
    rerenderOpenOverlays();
    if (tasks.length) {
      Promise.all(tasks).then(function () {
        if (state.bootstrap) renderAll();
        rerenderOpenOverlays();
      });
    }
  }

  function loadBootstrap(opts) {
    var url = "./api/bootstrap?include_knowledge=0";
    state.lastOrderPollAt = Date.now();
    var enTask = App.getLang() === "en"
      ? App.ensureEnContent().catch(function () { return null; })
      : Promise.resolve(null);
    return Promise.all([apiFetch(url), enTask]).then(function (results) {
      var data = results[0];
      if (state.knowledgeCache && state.knowledgeLang === App.getLang()) {
        data.knowledge = state.knowledgeCache;
      }
      state.bootstrap = data;
      renderAll(opts);
      if (!state.knowledgeCache && !state.knowledgePromise) {
        var idle = window.requestIdleCallback || function (cb) { return window.setTimeout(cb, 350); };
        idle(function () {
          if (!state.knowledgeCache && !state.knowledgePromise) {
            ensureKnowledgeLoaded().then(function () {
              if (state.page === "guide") App.renderGuidePage();
              else if (state.page === "shopping") App.renderShoppingPage();
            }).catch(function () {});
          }
        });
      }
    }).catch(function (e) {
      showToast(App.t("loadDataErr", { msg: e.message }));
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
      App.updateFilterControlsUi();
      if (state.dirty[state.tab]) {
        App.renderCocktailTab(state.tab);
      }
    } else if (pageName === "bar") {
      if (state.dirty.bar) {
        App.renderBarTab();
        state.dirty.bar = false;
      }
    } else if (pageName === "guide") {
      if (!state.knowledgeCache || state.knowledgeLang !== App.getLang()) {
        var gBody = document.getElementById("guidePageBody");
        if (gBody) gBody.innerHTML = '<div class="empty-state">' + App.esc(App.t("loadingGuide")) + "</div>";
        ensureKnowledgeLoaded().then(function () {
          if (state.page === "guide") App.renderGuidePage();
        }).catch(function (e) {
          showToast(App.t("loadGuideErr", { msg: e.message }));
        });
      } else {
        App.renderGuidePage();
      }
    } else if (pageName === "shopping") {
      App.renderShoppingPage();
      if (!state.knowledgeCache || state.knowledgeLang !== App.getLang()) {
        ensureKnowledgeLoaded().then(function () {
          if (state.page === "shopping") App.renderShoppingPage();
        }).catch(function () {});
      }
    } else if (pageName === "orders") {
      App.renderOrdersPage();
      App.fetchOrders(true);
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
    App.updateFilterControlsUi();
    if (state.bootstrap && state.dirty[tabName]) {
      App.renderCocktailTab(tabName);
    }
  }

  function bindGlobalEvents() {
    document.querySelectorAll("[data-app-lang]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var next = btn.getAttribute("data-app-lang") === "en" ? "en" : "tr";
        if (next === App.getLang()) return;
        switchAppLanguage(next);
      });
    });

    var langSel = document.getElementById("langSelect");
    if (langSel) {
      langSel.addEventListener("change", function (ev) {
        var next = ev.target.value === "en" ? "en" : "tr";
        if (next === App.getLang()) return;
        switchAppLanguage(next);
      });
    }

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
        App.refreshRecipeViews();
      }, 120);
    });

    document.getElementById("btnOpenFilters").addEventListener("click", function () {
      App.updateFilterControlsUi();
      document.getElementById("filterModalOverlay").classList.remove("hidden");
      updateOverlayScrollLock();
    });

    document.getElementById("btnApplyFilters").addEventListener("click", function () {
      document.getElementById("filterModalOverlay").classList.add("hidden");
      updateOverlayScrollLock();
      if (state.page !== "cocktails") switchTab("all");
      App.refreshRecipeViews();
    });

    document.getElementById("btnResetFiltersInModal").addEventListener("click", App.clearAllFilters);
    document.getElementById("btnClearFilters").addEventListener("click", App.clearAllFilters);

    function toggleMulti(arr, val) {
      var idx = arr.indexOf(val);
      if (idx === -1) arr.push(val);
      else arr.splice(idx, 1);
      App.refreshRecipeViews();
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

    var hideAvoidBtn = document.getElementById("btnToggleHideAvoid");
    if (hideAvoidBtn) {
      hideAvoidBtn.addEventListener("click", function () {
        state.hideAvoid = !state.hideAvoid;
        try { localStorage.setItem("baros_hide_avoid", state.hideAvoid ? "1" : "0"); } catch (e) {}
        App.refreshRecipeViews();
      });
    }

    var lowSugarBtn = document.getElementById("btnToggleLowSugar");
    if (lowSugarBtn) {
      lowSugarBtn.addEventListener("click", function () {
        state.lowSugar = !state.lowSugar;
        try { localStorage.setItem("baros_low_sugar", state.lowSugar ? "1" : "0"); } catch (e) {}
        App.refreshRecipeViews();
      });
    }

    var showHiddenRecBtn = document.getElementById("btnShowHiddenRecipes");
    if (showHiddenRecBtn) {
      showHiddenRecBtn.addEventListener("click", function () {
        App.openHiddenItemsModal("recipes");
      });
    }

    function syncViewModeUi() {
      document.querySelectorAll("[data-view-mode]").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-view-mode") === state.viewMode);
      });
    }
    syncViewModeUi();
    document.querySelectorAll("[data-view-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.viewMode = btn.getAttribute("data-view-mode") === "list" ? "list" : "grid";
        try { localStorage.setItem("baros_view_mode", state.viewMode); } catch (e) {}
        syncViewModeUi();
        App.refreshRecipeViews();
      });
    });

    document.getElementById("sortSelect").addEventListener("change", function (ev) {
      state.sortBy = ev.target.value;
      App.refreshRecipeViews();
    });

    document.querySelectorAll("[data-unit]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.unit = btn.getAttribute("data-unit");
        try { localStorage.setItem("baros_unit", state.unit); } catch (e) {}
        syncUnitUi();
        if (state.activeRecipeId && !document.getElementById("recipeModalOverlay").classList.contains("hidden")) {
          var r = (state.bootstrap.recipes || []).find(function (x) { return x.id === state.activeRecipeId; });
          if (r) App.renderRecipeModal(r);
        }
        if (state.page === "guide" && state.guideTab === "party") {
          App.renderGuidePage();
        }
      });
    });

    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTab(btn.getAttribute("data-tab"));
      });
    });

    document.getElementById("btnRandom").addEventListener("click", function () {
      var all = ((state.bootstrap && state.bootstrap.recipes) || []).filter(function (r) { return !App.isRecipeHidden(r.id); });
      var list = all.filter(function (r) { return r.can_make && App.matchesFilters(r); });
      if (!list.length) {
        list = all.filter(App.matchesFilters);
      }
      if (!list.length) {
        showToast(App.t("randomEmpty"));
        return;
      }
      var pick = list[Math.floor(Math.random() * list.length)];
      App.openRecipeModal(pick.id);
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
        showToast(App.t("shopClearedToast", { n: res.removed }));
        return loadBootstrap();
      }).catch(function (e) { showToast(e.message); });
    });
    var copyShopBtn = document.getElementById("btnCopyShoppingList");
    if (copyShopBtn) {
      copyShopBtn.addEventListener("click", function () {
        App.copyShoppingList();
      });
    }
    var addLowBtn = document.getElementById("btnAddLowStockShopping");
    if (addLowBtn) {
      addLowBtn.addEventListener("click", function () {
        App.addLowStockToShopping();
      });
    }

    document.getElementById("btnNewRecipe").addEventListener("click", function () { App.openRecipeEditor(null); });
    document.getElementById("btnProfile").addEventListener("click", App.openProfileModal);
    document.getElementById("btnMenuModal").addEventListener("click", App.openMenuModal);

    document.getElementById("btnClearCompletedOrders").addEventListener("click", function () {
      apiFetch("./api/orders/clear-completed", { method: "POST" }).then(function (res) {
        showToast(App.t("ordersClearedToast", { n: res.removed }));
        return App.fetchOrders(true);
      }).catch(function (e) { showToast(e.message); });
    });

    document.getElementById("btnAiDrawer").addEventListener("click", function () {
      document.getElementById("aiDrawerOverlay").classList.remove("hidden");
      updateOverlayScrollLock();
      App.loadAiModels();
      App.renderAiMessages();
    });

    document.getElementById("aiModelSelect").addEventListener("change", function (ev) {
      try {
        localStorage.setItem("baros_ai_model", ev.target.value);
      } catch (e) {}
    });

    document.querySelectorAll("[data-ai-chip]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        App.closeAiFoodPicker();
        App.sendAiMessage(btn.getAttribute("data-ai-chip"));
      });
    });

    var aiFoodBtn = document.getElementById("btnAiFoodPairing");
    var aiWineBtn = document.getElementById("btnAiWinePairing");
    var aiFoodPicker = document.getElementById("aiFoodPicker");
    var aiFoodLabel = document.getElementById("aiFoodPickerLabel");
    var openFoodPickerFor = function (mode, activeBtn, otherBtn) {
      if (state.aiBusy || !aiFoodPicker) return;
      var sameOpen = !aiFoodPicker.hidden && state.aiFoodPickerMode === mode;
      if (sameOpen) {
        App.closeAiFoodPicker();
        return;
      }
      state.aiFoodPickerMode = mode;
      if (aiFoodLabel) {
        aiFoodLabel.textContent = mode === "wine"
          ? App.t("aiWinePickerPrompt")
          : App.t("aiFoodPickerPrompt");
      }
      aiFoodPicker.hidden = false;
      if (activeBtn) {
        activeBtn.classList.add("active");
        activeBtn.setAttribute("aria-expanded", "true");
      }
      if (otherBtn) {
        otherBtn.classList.remove("active");
        otherBtn.setAttribute("aria-expanded", "false");
      }
      var fi = document.getElementById("aiFoodCustomInput");
      if (fi) fi.focus();
    };
    if (aiFoodBtn && aiFoodPicker) {
      aiFoodBtn.addEventListener("click", function () {
        openFoodPickerFor("cocktail", aiFoodBtn, aiWineBtn);
      });
    }
    if (aiWineBtn && aiFoodPicker) {
      aiWineBtn.addEventListener("click", function () {
        openFoodPickerFor("wine", aiWineBtn, aiFoodBtn);
      });
    }
    var buildFoodPrompt = function (food) {
      if (state.aiFoodPickerMode === "wine") {
        return App.t("aiWineSendPrompt", { food: food });
      }
      return App.t("aiFoodSendPrompt", { food: food });
    };
    var aiFoodCloseBtn = document.getElementById("btnCloseAiFoodPicker");
    if (aiFoodCloseBtn) {
      aiFoodCloseBtn.addEventListener("click", App.closeAiFoodPicker);
    }
    document.querySelectorAll("[data-ai-food]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var food = btn.getAttribute("data-ai-food") || "";
        var prompt = buildFoodPrompt(food);
        App.closeAiFoodPicker();
        if (food) {
          App.sendAiMessage(prompt);
        }
      });
    });
    var submitCustomFood = function () {
      var fi = document.getElementById("aiFoodCustomInput");
      if (!fi || state.aiBusy) return;
      var val = fi.value.trim();
      if (!val) return;
      var prompt = buildFoodPrompt(val);
      fi.value = "";
      App.closeAiFoodPicker();
      App.sendAiMessage(prompt);
    };
    var aiFoodCustomSend = document.getElementById("btnAiFoodCustomSend");
    if (aiFoodCustomSend) aiFoodCustomSend.addEventListener("click", submitCustomFood);
    var aiFoodCustomInp = document.getElementById("aiFoodCustomInput");
    if (aiFoodCustomInp) {
      aiFoodCustomInp.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") {
          ev.preventDefault();
          submitCustomFood();
        }
      });
    }

    document.querySelectorAll("[data-ai-vision-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        App.closeAiFoodPicker();
        App.triggerAiVisionMode(btn.getAttribute("data-ai-vision-mode") || "notebook");
      });
    });

    var aiAttachBtn = document.getElementById("btnAiAttachImage");
    var aiImageInp = document.getElementById("aiImageInput");
    if (aiAttachBtn && aiImageInp) {
      aiAttachBtn.addEventListener("click", function () {
        aiImageInp.click();
      });
      aiImageInp.addEventListener("change", function (ev) {
        var file = ev.target.files && ev.target.files[0];
        if (file) App.handleAiImageSelected(file);
        aiImageInp.value = "";
      });
    }

    document.getElementById("aiChatForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (state.aiBusy) return;
      var input = document.getElementById("aiChatInput");
      var text = input.value.trim();
      if (!text && !state.aiImageData) return;
      input.value = "";
      App.sendAiMessage(text);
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
          App.releaseWakeLock();
        }
        updateOverlayScrollLock();
      });
      document.getElementById(overlayId).addEventListener("click", function (ev) {
        if (ev.target === this) {
          this.classList.add("hidden");
          if (overlayId === "recipeModalOverlay") {
            state.activeRecipeId = null;
            App.releaseWakeLock();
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
    closePair("hiddenItemsOverlay", "btnCloseHiddenItems");

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        OVERLAY_IDS.forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.classList.add("hidden");
        });
        state.activeRecipeId = null;
        App.releaseWakeLock();
        updateOverlayScrollLock();
      }
    });
  }

  // Visibility-aware adaptive order polling (5s on orders page or active orders, 30s idle) — safe behind HA Ingress proxy
  setInterval(function () {
    if (document.visibilityState !== "visible") return;
    var orderingOn = !state.bootstrap || !state.bootstrap.menu || state.bootstrap.menu.ordering_enabled !== false;
    var hasActiveOrders = Boolean(state.bootstrap && (state.bootstrap.active_order_count || 0) > 0);
    if (state.page !== "orders" && !orderingOn && !hasActiveOrders) return;
    var intervalMs = (state.page === "orders" || hasActiveOrders) ? 5000 : 30000;
    if (Date.now() - state.lastOrderPollAt < intervalMs - 250) return;
    App.fetchOrders(false);
  }, 5000);

  App.updateNavCounters = updateNavCounters;
  App.renderAll = renderAll;
  App.ensureKnowledgeLoaded = ensureKnowledgeLoaded;
  App.switchAppLanguage = switchAppLanguage;
  App.loadBootstrap = loadBootstrap;
  App.syncPageAndTabDom = syncPageAndTabDom;
  App.switchPage = switchPage;
  App.switchTab = switchTab;
  App.bindGlobalEvents = bindGlobalEvents;

  App.applyStaticLang();
  initTheme();
  syncUnitUi();
  initViewportSync();
  bindGlobalEvents();
  loadBootstrap();
})(window.BarOS = window.BarOS || {});
