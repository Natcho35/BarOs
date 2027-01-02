/* BarOS — js/bar.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var BAR_SECTIONS = App.BAR_SECTIONS;
  var DRINK_EQUIVALENTS = App.DRINK_EQUIVALENTS;
  var STATUS_LIST = App.STATUS_LIST;
  var addLowStockToShopping = App.addLowStockToShopping;
  var addToShoppingList = App.addToShoppingList;
  var apiFetch = App.apiFetch;
  var compareTr = App.compareTr;
  var esc = App.esc;
  var getItemSection = App.getItemSection;
  var getLowStockItems = App.getLowStockItems;
  var isInShoppingList = App.isInShoppingList;
  var isInventoryHidden = App.isInventoryHidden;
  var isItemStocked = App.isItemStocked;
  var itemDisplayTitle = App.itemDisplayTitle;
  var normalizeSearchText = App.normalizeSearchText;
  var showToast = App.showToast;
  var state = App.state;
  var updateOverlayScrollLock = App.updateOverlayScrollLock;

  var barReqSeq = {};
  var barSyncTimer = null;

  function scheduleBarSync() {
    clearTimeout(barSyncTimer);
    barSyncTimer = setTimeout(function () {
      App.loadBootstrap({ skipBarRender: true });
    }, 450);
  }

  function L(tr, en) {
    return App.getLang() === "en" ? en : tr;
  }

  function updateBarCountersInPlace(accEl) {
    if (!state.bootstrap) return;
    var rawInv = state.bootstrap.inventory || [];
    var inv = rawInv.filter(function (it) { return !isInventoryHidden(it.id); });
    var stockedTotal = inv.filter(isItemStocked).length;
    var cntEl = document.getElementById("countInventory");
    if (cntEl) cntEl.textContent = stockedTotal + "/" + inv.length;

    var bySec = { spirits: [], beverages: [], other: [] };
    inv.forEach(function (it) { bySec[getItemSection(it)].push(it); });
    ["spirits", "beverages", "other"].forEach(function (secKey) {
      var tabBtn = document.querySelector('[data-bar-sec="' + secKey + '"] .tab-pill');
      if (tabBtn) {
        var list = bySec[secKey] || [];
        tabBtn.textContent = list.filter(isItemStocked).length + "/" + list.length;
      }
    });

    if (accEl) {
      var accKey = accEl.getAttribute("data-acc-key") || "";
      var colonIdx = accKey.indexOf(":");
      if (colonIdx > 0) {
        var sec = accKey.slice(0, colonIdx);
        var cat = accKey.slice(colonIdx + 1);
        var activeSec = BAR_SECTIONS[sec] || BAR_SECTIONS.spirits;
        var catItems = (bySec[sec] || []).filter(function (it) {
          return (it.category || activeSec.categories[activeSec.categories.length - 1]) === cat;
        });
        var stCount = catItems.filter(isItemStocked).length;
        var pill = accEl.querySelector(".inv-accordion-meta .pill");
        if (pill) {
          pill.textContent = App.t("barInStockCount", { s: stCount, t: catItems.length });
          pill.classList.toggle("pill-ok", stCount > 0);
        }
      }
    }
  }

  function dispItemTitle(item) {
    var brand = ((item && item.brand) || "").trim();
    var name = App.invName(item).trim();
    if (brand && brand.toLowerCase() !== String((item && item.name) || "").trim().toLowerCase()) return brand;
    return name || brand;
  }

  /* Barım Tab (3 Sections + Collapsible Category Accordions) */
  function renderInvRowHtml(item) {
    var brand = (item.brand || "").trim();
    var rawName = (item.name || "").trim();
    var dispName = App.invName(item).trim();
    var dispNote = App.invNote(item);
    var hasDistinctBrand = brand && brand.toLowerCase() !== rawName.toLowerCase();
    var title = hasDistinctBrand ? brand : dispName;
    var metaParts = [];
    if (hasDistinctBrand) metaParts.push(esc(dispName));
    if (item.track_mode !== "count") {
      metaParts.push(App.getLang() === "en" ? (esc(item.abv) + "% ABV") : ("%" + esc(item.abv) + " ABV"));
    }
    if (dispNote) metaParts.push(esc(dispNote));
    var rebuyBadge = "";
    if (item.rebuy_flag === "rebuy") rebuyBadge = ' <span class="pill pill-ok" style="padding:1px 6px;font-size:0.68rem;">' + esc(App.t("barRebuyBadge")) + "</span>";
    else if (item.rebuy_flag === "avoid") rebuyBadge = ' <span class="pill pill-danger" style="padding:1px 6px;font-size:0.68rem;">' + esc(App.t("barAvoidBadge")) + "</span>";
    if (item.personal_note) metaParts.push("<em>" + esc(App.t("barNotePrefix")) + " " + esc(item.personal_note.slice(0, 60)) + (item.personal_note.length > 60 ? "…" : "") + "</em>");
    var inList = isInShoppingList(item.ingredient_key, title);

    if (item.track_mode === "count") {
      var qty = Number(item.quantity || 0);
      var low = qty > 0 && qty <= (item.low_threshold || 1);
      var cls = qty === 0 ? "out" : (low ? "low" : "");
      var badgeCls = qty === 0 ? "pill-danger" : (low ? "pill-warn" : "pill-ok");
      var badgeText = qty === 0 ? App.t("barNoneCount") : (low ? App.t("barLowBadge") : App.t("barStockedBadge"));
      var shopBtn = (qty <= (item.low_threshold || 1))
        ? '<button class="btn btn-sm" type="button" data-bar-shop-key="' + esc(item.ingredient_key) + '" data-bar-shop-name="' + esc(itemDisplayTitle(item)) + '" data-bar-shop-cat="' + esc(item.category) + '" ' + (inList ? "disabled" : "") + ">" + esc(inList ? App.t("barInList") : App.t("barAddShop")) + "</button>"
        : "";
      return (
        '<div class="inv-row ' + cls + '">' +
          '<div class="inv-row-top">' +
            '<div style="min-width:0;">' +
              '<div class="inv-brand"><button type="button" class="inv-brand-btn" data-drink-detail="' + esc(item.id) + '" title="' + esc(L("Tadım profilini gör", "View tasting profile")) + '">' + esc(title) + "</button>" + rebuyBadge + "</div>" +
              (metaParts.length ? '<div class="inv-meta">' + metaParts.join(" · ") + "</div>" : "") +
            "</div>" +
            '<div style="display:flex;gap:5px;flex-shrink:0;align-items:center;">' +
              shopBtn +
              '<button class="btn btn-sm" type="button" data-hide-inv="' + esc(item.id) + '" title="' + esc(App.t("barHideTitle")) + '">' + esc(App.t("cardHideBtn")) + "</button>" +
              '<button class="btn btn-sm btn-danger" type="button" data-del-inv="' + esc(item.id) + '" title="' + esc(App.t("barDeleteTitle")) + '">' + esc(App.t("ordersBtnDelete")) + "</button>" +
            "</div>" +
          "</div>" +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div class="counter-ctrl">' +
              '<button class="counter-btn" type="button" data-cnt-id="' + esc(item.id) + '" data-delta="-1" aria-label="' + esc(App.t("barQtyDecAria")) + '">−</button>' +
              '<span class="counter-val">' + qty + " " + esc(App.trUnit(item.unit || "adet")) + "</span>" +
              '<button class="counter-btn" type="button" data-cnt-id="' + esc(item.id) + '" data-delta="1" aria-label="' + esc(App.t("barQtyIncAria")) + '">+</button>' +
            "</div>" +
            '<span class="pill ' + badgeCls + '">' + esc(badgeText) + "</span>" +
          "</div>" +
        "</div>"
      );
    }

    var sCls = item.status === "Bitti" ? "out" : (item.status === "Dipte" ? "low" : "");
    var segs = STATUS_LIST.map(function (st) {
      return '<button type="button" data-inv-id="' + esc(item.id) + '" data-status="' + st + '" class="' + (item.status === st ? "active" : "") + '">' + esc(App.trStatus(st)) + "</button>";
    }).join("");
    var sShopBtn = (item.status === "Bitti" || item.status === "Dipte")
      ? '<button class="btn btn-sm" type="button" data-bar-shop-key="' + esc(item.ingredient_key) + '" data-bar-shop-name="' + esc(itemDisplayTitle(item)) + '" data-bar-shop-cat="' + esc(item.category) + '" ' + (inList ? "disabled" : "") + ">" + esc(inList ? App.t("barInList") : App.t("barAddShop")) + "</button>"
      : "";
    return (
      '<div class="inv-row ' + sCls + '">' +
        '<div class="inv-row-top">' +
          '<div style="min-width:0;">' +
            '<div class="inv-brand"><button type="button" class="inv-brand-btn" data-drink-detail="' + esc(item.id) + '" title="' + esc(L("Tadım profilini gör", "View tasting profile")) + '">' + esc(title) + "</button>" + rebuyBadge + "</div>" +
            (metaParts.length ? '<div class="inv-meta">' + metaParts.join(" · ") + "</div>" : "") +
          "</div>" +
          '<div style="display:flex;gap:5px;flex-shrink:0;align-items:center;">' +
            sShopBtn +
            '<button class="btn btn-sm" type="button" data-hide-inv="' + esc(item.id) + '" title="' + esc(App.t("barHideTitle")) + '">' + esc(App.t("cardHideBtn")) + "</button>" +
            '<button class="btn btn-sm btn-danger" type="button" data-del-inv="' + esc(item.id) + '" title="' + esc(App.t("barDeleteTitle")) + '">' + esc(App.t("ordersBtnDelete")) + "</button>" +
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
    var ik = String(item.ingredient_key || "").trim().toLowerCase();
    var noSubstrKeys = {
      alkolsuz_cin: 1, alkolsuz_bira: 1, pembe_cin: 1, narenciye_cin: 1,
      roze_sarap: 1, prosecco: 1, cava: 1, kopuklu_sarap: 1,
      armutlu_votka: 1, ahududulu_votka: 1, narenciye_votka: 1,
      vanilyali_votka: 1, meyveli_votka: 1, biberli_votka: 1
    };
    var cat = String(item.category || "");
    var isWineCat = cat.indexOf("Şarap") === 0 || cat.indexOf("Köpüklü") === 0;
    var allowSubstr = item.track_mode !== "count" && Number(item.abv || 0) > 0 && !noSubstrKeys[ik];
    if (allowSubstr) {
      var brandKeys = Object.keys(byBrand).sort(function (a, b) { return b.length - a.length; });
      for (i = 0; i < brandKeys.length; i++) {
        var bk = brandKeys[i];
        if (bk.length < 4) continue;
        var candProf = byBrand[bk];
        var candIsWine = Boolean(candProf && candProf.bars && Object.prototype.hasOwnProperty.call(candProf.bars, "Gövde"));
        if (isWineCat !== candIsWine) continue;
        for (var j = 0; j < candidates.length; j++) {
          if (candidates[j].indexOf(bk) !== -1) return candProf;
        }
      }
    }
    if (ik && byKey[ik]) return byKey[ik];
    return byKey._default || {
      taste_desc: App.t("drinkDefaultDesc"),
      aroma_notes: [item.category ? App.trCat(item.category) : App.t("drinkFallbackCat")],
      mode: item.track_mode === "count" ? "mixer" : "spirit",
      bars: { Sertlik: item.abv > 0 ? Math.min(5, Math.max(1, Math.round(item.abv / 10))) : 1, Tatlılık: 2, Aromatiklik: 3, Yumuşaklık: 3 },
      serve_tip: App.t("drinkDefaultTip")
    };
  }

  function openDrinkDetailModal(item) {
    if (!item) return;
    state.activeDrinkId = item.id;
    if ((!state.knowledgeCache || state.knowledgeLang !== App.getLang()) && App.ensureKnowledgeLoaded) {
      App.ensureKnowledgeLoaded().then(function () {
        var fresh = (state.bootstrap && state.bootstrap.inventory || []).find(function (x) { return x.id === item.id; }) || item;
        openDrinkDetailModal(fresh);
      }).catch(function () {});
      return;
    }
    var title = dispItemTitle(item);
    var rawTitle = itemDisplayTitle(item);
    var dispName = App.invName(item);
    var dispNote = App.invNote(item);
    var prof = resolveTastingProfile(item);
    var hasDistinct = item.brand && item.name && item.brand.toLowerCase() !== item.name.toLowerCase();
    var subParts = [];
    if (item.category) subParts.push(App.trCat(item.category));
    if (hasDistinct) subParts.push(dispName);
    if (item.track_mode !== "count") subParts.push(App.getLang() === "en" ? (item.abv + "% ABV") : ("%" + item.abv + " ABV"));
    else subParts.push((item.quantity || 0) + " " + App.trUnit(item.unit || "adet"));

    document.getElementById("drinkDetailTitle").textContent = title;
    document.getElementById("drinkDetailSubtitle").textContent = subParts.join(" · ");

    var stocked = isItemStocked(item);
    var inList = isInShoppingList(item.ingredient_key, rawTitle);
    var stockBadge = item.track_mode === "count"
      ? (stocked
          ? '<span class="pill pill-ok">' + esc(App.t("barStockedBadge") + " (" + (item.quantity || 0) + " " + App.trUnit(item.unit || "adet") + ")") + "</span>"
          : '<span class="pill pill-danger">' + esc(App.t("barNoneCount")) + "</span>")
      : ('<span class="pill ' + (item.status === "Bitti" ? "pill-danger" : (item.status === "Dipte" ? "pill-warn" : "pill-ok")) + '">' + esc(App.trStatus(item.status || "Bitti")) + "</span>");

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
              '<div class="drink-bar-meta"><span>' + esc(App.trTastingAxis(label)) + "</span><span>" + v + "/5</span></div>" +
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
    }).sort(function (a, b) { return compareTr(App.recName(a), App.recName(b)); });

    var relatedHtml = related.length
      ? '<div style="margin-top:12px;">' +
          '<div class="filter-section-title" style="margin-bottom:4px;">' + esc(App.t("drinkUsedInTitle", { n: related.length })) + "</div>" +
          '<div class="drink-recipes-list">' +
            related.slice(0, 18).map(function (r) {
              return '<button type="button" class="drink-recipe-chip" data-dd-recipe="' + esc(r.id) + '">' + esc(App.recName(r)) + (r.can_make ? " ✓" : "") + "</button>";
            }).join("") +
          "</div>" +
        "</div>"
      : '<div class="inv-meta" style="margin-top:10px;">' + esc(App.t("drinkUsedInEmpty")) + "</div>";

    var hideBtnHtml = '<button type="button" id="btnHideDrinkDetail" class="btn btn-sm">' + esc(App.t("drinkHideFromBar")) + "</button>";
    var shopBtnHtml = (!stocked || item.status === "Dipte" || (item.track_mode === "count" && Number(item.quantity || 0) <= (item.low_threshold || 1)))
      ? '<button type="button" id="btnDrinkDetailShop" class="btn btn-sm btn-primary"' + (inList ? " disabled" : "") + ">" + esc(inList ? L("✓ Alışveriş Listesinde", "✓ On Shopping List") : L("+ Alışveriş Listesine Ekle", "+ Add to Shopping List")) + "</button>"
      : "";

    var currentRebuy = item.rebuy_flag || "none";
    var rebuySegHtml = [
      { v: "none", lbl: App.t("drinkRebuyUnset") },
      { v: "rebuy", lbl: App.t("drinkRebuyYes") },
      { v: "avoid", lbl: App.t("drinkRebuyNo") }
    ].map(function (opt) {
      return '<button type="button" data-rebuy-val="' + opt.v + '" class="' + (currentRebuy === opt.v ? "active" : "") + '">' + esc(opt.lbl) + "</button>";
    }).join("");

    var personalNoteFormHtml =
      '<form id="formBottlePersonalNote" class="bottle-personal-box">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">' +
          '<span class="filter-section-title" style="margin:0;">' + esc(App.t("drinkPersonalNoteHeading")) + "</span>" +
          '<div class="rebuy-seg" id="rebuySeg">' + rebuySegHtml + "</div>" +
        "</div>" +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<input id="bottlePersonalNoteInput" class="search-input" style="padding-left:10px;flex:1 1 180px;" type="text" maxlength="300" placeholder="' + esc(App.t("drinkPersonalNotePh")) + '" value="' + esc(item.personal_note || "") + '">' +
          '<button type="submit" class="btn btn-primary btn-sm">' + esc(App.t("drinkSaveNote")) + "</button>" +
        "</div>" +
      "</form>";

    var body = document.getElementById("drinkDetailBody");
    body.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
        stockBadge +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' + shopBtnHtml + hideBtnHtml + "</div>" +
      "</div>" +
      '<div class="filter-section-title" style="margin-bottom:6px;">' + esc(App.t("drinkTasteHeading")) + "</div>" +
      '<div class="drink-taste-box">' + esc(prof.taste_desc || "") + "</div>" +
      (notesHtml ? '<div class="drink-notes-row">' + notesHtml + "</div>" : "") +
      barsHtml +
      (prof.serve_tip ? '<div class="ratio-hero" style="margin-bottom:10px;"><strong>' + esc(App.t("drinkServeTipHeading")) + "</strong> " + esc(prof.serve_tip) + "</div>" : "") +
      (dispNote ? '<div class="inv-meta" style="margin-bottom:8px;"><strong>' + esc(App.t("drinkCatalogNote")) + "</strong> " + esc(dispNote) + "</div>" : "") +
      personalNoteFormHtml +
      relatedHtml;

    var selectedRebuy = currentRebuy;
    body.querySelectorAll("[data-rebuy-val]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        selectedRebuy = btn.getAttribute("data-rebuy-val") || "none";
        body.querySelectorAll("[data-rebuy-val]").forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
      });
    });

    var noteForm = document.getElementById("formBottlePersonalNote");
    if (noteForm) {
      noteForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var noteText = document.getElementById("bottlePersonalNoteInput").value.trim();
        apiFetch("./api/inventory/" + encodeURIComponent(item.id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ personal_note: noteText, rebuy_flag: selectedRebuy })
        }).then(function () {
          var fresh = (state.bootstrap && state.bootstrap.inventory || []).find(function (x) { return x.id === item.id; });
          if (fresh) {
            fresh.personal_note = noteText;
            fresh.rebuy_flag = selectedRebuy;
          }
          showToast(App.t("drinkNoteSaved"));
          if (fresh && !document.getElementById("drinkDetailOverlay").classList.contains("hidden")) {
            openDrinkDetailModal(fresh);
          }
          if (state.page === "bar") renderBarTab();
          else state.dirty.bar = true;
        }).catch(function (e) { showToast(e.message); });
      });
    }

    var hideDetailBtn = document.getElementById("btnHideDrinkDetail");
    if (hideDetailBtn) {
      hideDetailBtn.addEventListener("click", function () {
        document.getElementById("drinkDetailOverlay").classList.add("hidden");
        state.activeDrinkId = null;
        updateOverlayScrollLock();
        if (App.hideInventoryItem) App.hideInventoryItem(item.id);
      });
    }

    var shopBtn = document.getElementById("btnDrinkDetailShop");
    if (shopBtn) {
      shopBtn.addEventListener("click", function () {
        addToShoppingList(item.ingredient_key || "", rawTitle, item.category || "").then(function () {
          shopBtn.disabled = true;
          shopBtn.textContent = L("✓ Alışveriş Listesinde", "✓ On Shopping List");
        });
      });
    }

    body.querySelectorAll("[data-dd-recipe]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.getElementById("drinkDetailOverlay").classList.add("hidden");
        state.activeDrinkId = null;
        App.openRecipeModal(btn.getAttribute("data-dd-recipe"));
      });
    });

    document.getElementById("drinkDetailOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  function buildBarAccordionsHtml(secItems, activeSec) {
    var q = normalizeSearchText(state.barSearch.trim());
    var grouped = {};
    secItems.forEach(function (it) {
      if (state.barStockedOnly && !isItemStocked(it)) return;
      if (q) {
        var hay = normalizeSearchText(App.getSearchableInvText(it));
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
        return compareTr(dispItemTitle(a), dispItemTitle(b));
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
            '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(App.trCat(cat)) + "</span>" +
            '<span class="inv-accordion-meta"><span class="pill ' + (stCount > 0 ? "pill-ok" : "") + '">' + esc(App.t("barInStockCount", { s: stCount, t: list.length })) + "</span></span>" +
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
    var inv = (state.bootstrap.inventory || []).filter(function (it) { return !isInventoryHidden(it.id); });
    var secItems = inv.filter(function (it) { return getItemSection(it) === state.barSection; });
    var activeSec = BAR_SECTIONS[state.barSection] || BAR_SECTIONS.spirits;
    var built = buildBarAccordionsHtml(secItems, activeSec);
    accState.keys = built.accKeys;
    wrap.innerHTML = built.html || '<div class="empty-state">' + esc(App.t("barEmptySection")) + "</div>";

    var toggleAllBtn = document.getElementById("btnToggleAllAccordions");
    if (toggleAllBtn) {
      var allOpen = built.accKeys.length > 0 && built.accKeys.every(function (k) { return state.openAccordions[k] === true; });
      toggleAllBtn.textContent = allOpen ? App.t("barCollapseAll") : App.t("barExpandAll");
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
        var item = (state.bootstrap.inventory || []).find(function (x) { return x.id === id; });
        if (!item || item.status === status) return;
        var prevStatus = item.status;
        var seq = (barReqSeq[id] || 0) + 1;
        barReqSeq[id] = seq;

        item.status = status;
        var row = btn.closest(".inv-row");
        if (row) {
          row.classList.toggle("out", status === "Bitti");
          row.classList.toggle("low", status === "Dipte");
          row.querySelectorAll("[data-inv-id]").forEach(function (b) {
            b.classList.toggle("active", b.getAttribute("data-status") === status);
          });
        }
        updateBarCountersInPlace(btn.closest("details.inv-accordion"));
        showToast(App.t("barStatusUpdated", { name: dispItemTitle(item), status: App.trStatus(status) }));

        apiFetch("./api/inventory/" + encodeURIComponent(id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: status })
        }).then(function () {
          if (barReqSeq[id] !== seq) return;
          scheduleBarSync();
        }).catch(function (e) {
          if (barReqSeq[id] !== seq) return;
          item.status = prevStatus;
          renderBarTab();
          showToast(e.message);
        });
      });
    });

    wrap.querySelectorAll("[data-cnt-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-cnt-id");
        var delta = Number(btn.getAttribute("data-delta"));
        var item = (state.bootstrap.inventory || []).find(function (x) { return x.id === id; });
        if (!item) return;
        var prevQty = Number(item.quantity || 0);
        var nextQty = Math.max(0, prevQty + delta);
        if (nextQty === prevQty) return;
        var seq = (barReqSeq[id] || 0) + 1;
        barReqSeq[id] = seq;

        item.quantity = nextQty;
        var unitDisp = App.trUnit(item.unit || "adet");
        var row = btn.closest(".inv-row");
        if (row) {
          var low = nextQty > 0 && nextQty <= (item.low_threshold || 1);
          row.classList.toggle("out", nextQty === 0);
          row.classList.toggle("low", low);
          var valEl = row.querySelector(".counter-val");
          if (valEl) valEl.textContent = nextQty + " " + unitDisp;
          var pills = row.querySelectorAll(".pill");
          var badgeEl = pills.length ? pills[pills.length - 1] : null;
          if (badgeEl && !badgeEl.closest(".inv-brand")) {
            badgeEl.className = "pill " + (nextQty === 0 ? "pill-danger" : (low ? "pill-warn" : "pill-ok"));
            badgeEl.textContent = nextQty === 0 ? App.t("barNoneCount") : (low ? App.t("barLowBadge") : App.t("barStockedBadge"));
          }
        }
        updateBarCountersInPlace(btn.closest("details.inv-accordion"));
        showToast(App.t("barQtyUpdated", { name: dispItemTitle(item), qty: nextQty, unit: unitDisp }));

        apiFetch("./api/inventory/" + encodeURIComponent(id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quantity: nextQty })
        }).then(function () {
          if (barReqSeq[id] !== seq) return;
          scheduleBarSync();
        }).catch(function (e) {
          if (barReqSeq[id] !== seq) return;
          item.quantity = prevQty;
          renderBarTab();
          showToast(e.message);
        });
      });
    });

    wrap.querySelectorAll("[data-hide-inv]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (App.hideInventoryItem) App.hideInventoryItem(btn.getAttribute("data-hide-inv"));
      });
    });

    wrap.querySelectorAll("[data-del-inv]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-del-inv");
        apiFetch("./api/inventory/" + encodeURIComponent(id), { method: "DELETE" })
          .then(function () { showToast(App.t("barDeletedToast")); return App.loadBootstrap(); })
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
    var rawInv = state.bootstrap.inventory || [];
    var hiddenInvCount = rawInv.filter(function (it) { return isInventoryHidden(it.id); }).length;
    var inv = rawInv.filter(function (it) { return !isInventoryHidden(it.id); });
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
          esc(App.getBarSectionLabel(secKey)) +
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
      ? App.t("barAddSpiritTitle")
      : App.t("barAddOtherTitle");

    var addFormBody = state.barSection === "spirits"
      ? (
        '<form id="formAddBarItem" class="form-grid">' +
          '<label class="field"><span>' + esc(L("Tür Anahtarı (örn: votka, beyaz_rom)", "Ingredient Key (e.g. votka, beyaz_rom)")) + '</span><input name="ingredient_key" list="barosSpiritKeys" required placeholder="beyaz_rom"></label>' +
          '<label class="field"><span>' + esc(L("Marka (opsiyonel)", "Brand (optional)")) + '</span><input name="brand" list="barosSpiritBrands" placeholder="' + esc(App.t("barFormBrandPh")) + '"></label>' +
          '<label class="field"><span>' + esc(App.t("barFormName")) + '</span><input name="name" required placeholder="' + esc(App.t("barFormNamePh")) + '"></label>' +
          '<label class="field"><span>' + esc(App.t("barFormCat")) + '</span><select name="category">' + activeSec.categories.map(function (c) { return '<option value="' + esc(c) + '">' + esc(App.trCat(c)) + "</option>"; }).join("") + "</select></label>" +
          '<label class="field"><span>' + esc(App.t("barFormAbv")) + '</span><input name="abv" type="number" step="0.5" min="0" max="100" value="40"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">' + esc(App.t("barFormSave")) + "</button></div>" +
          '<datalist id="barosSpiritKeys">' +
            '<option value="votka"><option value="armutlu_votka"><option value="ahududulu_votka"><option value="narenciye_votka"><option value="vanilyali_votka">' +
            '<option value="cin"><option value="pembe_cin"><option value="narenciye_cin"><option value="tekila"><option value="mezcal">' +
            '<option value="beyaz_rom"><option value="koyu_rom"><option value="altin_rom"><option value="baharatli_rom">' +
            '<option value="viski"><option value="bourbon"><option value="rye_viski"><option value="iskoc_viski">' +
            '<option value="cointreau"><option value="aperol"><option value="campari"><option value="kahlua"><option value="safari">' +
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
          '<label class="field"><span>' + esc(L("Tür Anahtarı (örn: tonik, salatalik)", "Ingredient Key (e.g. tonik, salatalik)")) + '</span><input name="ingredient_key" required placeholder="tonik"></label>' +
          '<label class="field"><span>' + esc(L("Marka / Çeşit (opsiyonel)", "Brand / Variety (optional)")) + '</span><input name="brand" placeholder="' + esc(L("Örn: Schweppes", "e.g. Fever-Tree")) + '"></label>' +
          '<label class="field"><span>' + esc(App.t("barFormName")) + '</span><input name="name" required placeholder="' + esc(App.t("barFormNameOtherPh")) + '"></label>' +
          '<label class="field"><span>' + esc(App.t("barFormCat")) + '</span><select name="category">' + activeSec.categories.map(function (c) { return '<option value="' + esc(c) + '">' + esc(App.trCat(c)) + "</option>"; }).join("") + "</select></label>" +
          '<label class="field"><span>' + esc(App.t("barFormQty")) + '</span><input name="quantity" type="number" min="0" max="999" value="1"></label>' +
          '<label class="field"><span>' + esc(App.t("barFormUnit")) + '</span><input name="unit" value="şişe" placeholder="şişe / adet / kutu"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">' + esc(App.t("barFormSave")) + "</button></div>" +
        "</form>"
      );

    var lowCount = getLowStockItems().length;
    var lowBtnHtml = lowCount > 0
      ? '<button id="btnBarAddLowStock" class="btn btn-sm btn-warn-outline" type="button">' + esc(App.t("btnAddLowStock", { n: lowCount })) + "</button>"
      : "";

    container.innerHTML =
      '<div class="page-head-row" style="margin-bottom:10px;"><div><h1 class="page-title">' + esc(App.t("barHeaderTitle")) + '</h1><p class="panel-sub">' + esc(App.t("barHeaderSub")) + "</p></div></div>" +
      '<div class="bar-subtabs" role="tablist" aria-label="' + esc(L("Barım kategorileri", "My Bar sections")) + '">' + subTabsHtml + "</div>" +
      '<div class="bar-toolbar">' +
        '<input id="barSearchInput" class="search-input" type="search" placeholder="' + esc(App.t("barSearchPh")) + '" value="' + esc(state.barSearch) + '">' +
        '<button id="btnBarStockedOnly" class="chip ' + (state.barStockedOnly ? "active" : "") + '" type="button" aria-pressed="' + (state.barStockedOnly ? "true" : "false") + '">' + esc(App.t("barStockedOnly")) + "</button>" +
        '<button id="btnBarStockedFirst" class="chip ' + (state.barStockedFirst ? "active" : "") + '" type="button" aria-pressed="' + (state.barStockedFirst ? "true" : "false") + '">' + esc(App.t("barStockedFirst")) + "</button>" +
        '<button id="btnBarShelfScan" class="btn btn-sm btn-shelf-scan" type="button">📷 ' + esc(App.t("barScanShelf")) + "</button>" +
        (hiddenInvCount > 0 ? '<button id="btnBarHiddenItems" class="btn btn-sm" type="button">' + esc(App.t("btnHiddenCount", { n: hiddenInvCount })) + "</button>" : "") +
        lowBtnHtml +
        '<button id="btnToggleAllAccordions" class="btn btn-sm" type="button">' + esc(allOpen ? App.t("barCollapseAll") : App.t("barExpandAll")) + "</button>" +
      "</div>" +
      '<div id="barAccordionWrap">' +
        (built.html || '<div class="empty-state">' + esc(App.t("barEmptySection")) + "</div>") +
      "</div>" +
      '<details class="add-form-accordion">' +
        "<summary>+ " + esc(addFormTitle) + ' <span aria-hidden="true">▸</span></summary>' +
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

    var shelfScanBtn = document.getElementById("btnBarShelfScan");
    if (shelfScanBtn) {
      shelfScanBtn.addEventListener("click", function () {
        if (App.openAiForShelfScan) App.openAiForShelfScan();
      });
    }

    var barHiddenBtn = document.getElementById("btnBarHiddenItems");
    if (barHiddenBtn) {
      barHiddenBtn.addEventListener("click", function () {
        if (App.openHiddenItemsModal) App.openHiddenItemsModal("inventory");
      });
    }

    var lowStockBtn = document.getElementById("btnBarAddLowStock");
    if (lowStockBtn) {
      lowStockBtn.addEventListener("click", function () {
        addLowStockToShopping();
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
          showToast(App.t("barCreatedToast", { name: payload.brand || payload.name }));
          return App.loadBootstrap();
        }).catch(function (e) { showToast(e.message); });
      });
    }
  }


  App.renderInvRowHtml = renderInvRowHtml;
  App.resolveTastingProfile = resolveTastingProfile;
  App.openDrinkDetailModal = openDrinkDetailModal;
  App.buildBarAccordionsHtml = buildBarAccordionsHtml;
  App.renderBarAccordions = renderBarAccordions;
  App.bindBarAccordionEvents = bindBarAccordionEvents;
  App.renderBarTab = renderBarTab;
  App.bindBarEvents = bindBarEvents;
})(window.BarOS = window.BarOS || {});
