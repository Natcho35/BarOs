/* BarOS — js/recipe-modal.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var addToShoppingList = App.addToShoppingList;
  var apiFetch = App.apiFetch;
  var esc = App.esc;
  var formatAbv = App.formatAbv;
  var formatIngredientAmount = App.formatIngredientAmount;
  var formatNumber = App.formatNumber;
  var isInShoppingList = App.isInShoppingList;
  var isRecipeHidden = App.isRecipeHidden;
  var showToast = App.showToast;
  var state = App.state;
  var updateOverlayScrollLock = App.updateOverlayScrollLock;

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
      var updated = (state.bootstrap && state.bootstrap.recipes || []).find(function (x) { return x.id === recipeId; });
      var nextCount = (res && res.made_count) || ((updated && updated.made_count || 0) + 1);
      if (updated) updated.made_count = nextCount;
      state.dirty.all = true;
      state.dirty.makeable = true;
      state.dirty.missing = true;
      showToast("Afiyet olsun! Hazırlama sayacı: " + nextCount);
      if (updated && !document.getElementById("recipeModalOverlay").classList.contains("hidden")) {
        renderRecipeModal(updated);
      }
      if (state.page === "cocktails" && App.renderCocktailTab) {
        App.renderCocktailTab(state.tab);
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

  var FAMILY_TOKENS = [
    ["martini", "gibson", "50:50"],
    ["mojito", "nojito"],
    ["daiquiri"],
    ["margarita"],
    ["spritz"],
    ["sex on the beach"],
    ["blue lagoon", "blue lake", "blue hawaii"],
    ["sour"],
    ["mule"],
    ["tonic", "tonik", "beton"],
    ["negroni", "artillery", "campari"],
    ["fizz", "collins"],
    ["paloma", "greyhound"],
    ["bloody mary", "adana mary", "michelada"],
    ["long island", "dead island", "love island"],
    ["espresso martini", "rakıpresso", "türk kahveli"],
    ["colada"]
  ];

  function findRelatedRecipes(target) {
    var all = (state.bootstrap && state.bootstrap.recipes) || [];
    var tName = String(target.name || "").toLowerCase();
    var tKeys = (target.ingredients || []).filter(function (i) {
      return !i.optional && i.ingredient_key !== "buz" && i.ingredient_key !== "su" && i.ingredient_key !== "soda";
    }).map(function (i) { return String(i.ingredient_key || "").toLowerCase(); });
    var tTaste = target.taste || {};
    var tFamilies = FAMILY_TOKENS.filter(function (grp) {
      return grp.some(function (tok) { return tName.indexOf(tok) !== -1; });
    });

    return all.filter(function (r) { return r.id !== target.id && !isRecipeHidden(r.id); }).map(function (r) {
      var score = 0;
      var rName = String(r.name || "").toLowerCase();
      tFamilies.forEach(function (grp) {
        if (grp.some(function (tok) { return rName.indexOf(tok) !== -1; })) score += 12;
      });
      if (r.category === target.category) score += 4;
      (r.ingredients || []).forEach(function (ing) {
        var ik = String(ing.ingredient_key || "").toLowerCase();
        if (tKeys.indexOf(ik) !== -1) score += 2.5;
      });
      var rTaste = r.taste || {};
      var dist = ["tatli", "eksi", "aci", "sertlik", "ferahlik"].reduce(function (acc, ax) {
        return acc + Math.abs(Number(tTaste[ax] || 3) - Number(rTaste[ax] || 3));
      }, 0);
      score += Math.max(0, 6 - dist * 0.6);
      return { recipe: r, score: score };
    }).sort(function (a, b) {
      return b.score - a.score;
    }).slice(0, 4).map(function (x) { return x.recipe; });
  }

  function findTasteSimilarRecipes(target, excludeIds) {
    var all = (state.bootstrap && state.bootstrap.recipes) || [];
    var excl = {};
    excl[target.id] = true;
    (excludeIds || []).forEach(function (id) { excl[id] = true; });
    var tTaste = target.taste || {};
    var axes = ["tatli", "eksi", "aci", "sertlik", "ferahlik"];
    var maxDist = Math.sqrt(80);
    return all.filter(function (r) {
      return !excl[r.id] && !isRecipeHidden(r.id);
    }).map(function (r) {
      var rTaste = r.taste || {};
      var sumSq = axes.reduce(function (acc, ax) {
        var d = Number(tTaste[ax] || 3) - Number(rTaste[ax] || 3);
        return acc + d * d;
      }, 0);
      var dist = Math.sqrt(sumSq);
      var simPct = Math.max(50, Math.round((1 - dist / maxDist) * 100));
      var rankDist = dist - (r.category !== target.category ? 0.35 : 0);
      return { recipe: r, simPct: simPct, rankDist: rankDist };
    }).sort(function (a, b) {
      return a.rankDist - b.rankDist;
    }).slice(0, 4);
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
        var isSub = Boolean(ing.used_substitution || ing.substitution_configured);
        if (isSub) {
          noteBits.push("Orijinal: " + esc(ing.name));
          if (ing.substitution_label) noteBits.push(esc(ing.substitution_label));
          if (ing.substitution_note) noteBits.push(esc(ing.substitution_note));
        }
        if (!ing.in_stock && !ing.optional) noteBits.push('<span style="color:var(--danger);">Stokta yok</span>');
        var hhHint = (!/dash/i.test(String(ing.display_amount || "")) && App.getHouseholdHint)
          ? App.getHouseholdHint(ing.amount_cl, state.multiplier)
          : "";
        var prepName = (isSub && (ing.effective_name || ing.substitution_target))
          ? (ing.effective_name || ing.substitution_target)
          : ing.name;
        return (
          '<label class="prep-ing-item ' + (checked ? "checked" : "") + '" data-prep-idx="' + idx + '">' +
            '<input type="checkbox" ' + (checked ? "checked" : "") + ">" +
            '<div class="prep-ing-main">' +
              '<div class="prep-ing-name">' + esc(prepName) + "</div>" +
              (noteBits.length ? '<div class="inv-meta">' + noteBits.join(" · ") + "</div>" : "") +
              (state.unit === "br" && hhHint ? '<div class="inv-meta">' + esc(hhHint) + "</div>" : "") +
            "</div>" +
            '<span class="prep-ing-amt">' + esc(formatIngredientAmount(ing, state.multiplier, state.unit, r.ingredients)) + "</span>" +
          "</label>"
        );
      }).join("");

      var metaBits = ['<span class="pill">Kadeh: ' + esc(r.glass || "-") + "</span>"];
      if (r.ice_note) metaBits.push('<span class="pill">Buz: ' + esc(r.ice_note) + "</span>");
      if (r.garnish) metaBits.push('<span class="pill">Garnitür: ' + esc(r.garnish) + "</span>");
      (r.techniques || []).forEach(function (t) {
        metaBits.push('<span class="pill pill-tech">' + esc(t) + "</span>");
      });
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

    var badges = [App.stylePillHtml(r.style)];
    if (r.source === "edited") badges.push('<span class="pill pill-sub">Kişiselleştirildi</span>');
    if (madeCount > 0) badges.push('<span class="pill pill-ok">' + madeCount + "× hazırlandı</span>");
    if (r.has_low_stock) badges.push('<span class="pill pill-warn">Stok Dipte: ' + esc(r.low_stock_items.join(", ")) + "</span>");
    (r.substitutions_used || []).forEach(function (s) {
      badges.push('<span class="pill pill-sub">' + esc(s.badge_label) + "</span>");
    });
    (r.avoid_warnings || []).forEach(function (w) {
      badges.push('<span class="pill pill-danger">⚠ ' + esc(w.label) + " (" + esc(w.ingredient_name) + ")</span>");
    });
    (r.techniques || []).forEach(function (t) {
      badges.push('<span class="pill pill-tech">' + esc(t) + "</span>");
    });

    var ingRows = (r.ingredients || []).map(function (ing) {
      var isSub = Boolean(ing.used_substitution || ing.substitution_configured);
      var effKey = ing.effective_key || ing.ingredient_key;
      var effName = (isSub && (ing.effective_name || ing.substitution_target))
        ? (ing.effective_name || ing.substitution_target)
        : ing.name;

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
        var inList = isInShoppingList(effKey, effName);
        brandChips =
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
            '<span class="inv-meta" style="color:var(--danger);">Stokta yok</span>' +
            '<button type="button" class="btn btn-sm ' + (inList ? "" : "btn-primary") + '" data-modal-shop-key="' + esc(effKey) + '" data-modal-shop-name="' + esc(effName) + '" ' + (inList ? "disabled" : "") + ">" +
              (inList ? "✓ Listede" : "+ Listeye Ekle") +
            "</button>" +
          "</div>";
      }

      var subInfo = isSub
        ? ' <span class="inv-meta">(orijinal: ' + esc(ing.name) + ')</span> <span class="pill pill-sub" style="padding:1px 6px;">' + esc(ing.substitution_label) + "</span>"
        : "";
      var subNoteHtml = (isSub && ing.substitution_note)
        ? '<div class="inv-meta">' + esc(ing.substitution_note) + "</div>"
        : "";
      var hhHint = (state.unit === "br" && !/dash/i.test(String(ing.display_amount || "")) && App.getHouseholdHint)
        ? App.getHouseholdHint(ing.amount_cl, state.multiplier)
        : "";

      return (
        '<div class="ing-row ' + (!ing.in_stock && !ing.optional ? "missing" : "") + '">' +
          '<div class="ing-main">' +
            '<span><strong>' + esc(effName) + "</strong>" + subInfo +
              (hhHint ? ' <span class="inv-meta">(' + esc(hhHint) + ")</span>" : "") +
            "</span>" +
            '<span class="ing-amount">' + esc(formatIngredientAmount(ing, state.multiplier, state.unit, r.ingredients)) + "</span>" +
          "</div>" +
          subNoteHtml +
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

    var relatedRecipes = findRelatedRecipes(r);
    var relatedIds = relatedRecipes.map(function (rr) { return rr.id; });
    var similarRecipes = findTasteSimilarRecipes(r, relatedIds);
    var relatedHtml = relatedRecipes.length
      ? '<div class="related-recipes-box">' +
          '<div class="recipe-meta-label" style="margin-bottom:6px;">Kardeş &amp; Benzer Tarifler</div>' +
          '<div class="related-recipes-row">' +
            relatedRecipes.map(function (rr) {
              return '<button type="button" class="related-recipe-chip" data-related-recipe="' + esc(rr.id) + '">' +
                esc(rr.name) + ' <span class="inv-meta">' + esc(formatAbv(rr.estimated_abv)) + (rr.can_make ? " ✓" : "") + "</span>" +
              "</button>";
            }).join("") +
          "</div>" +
        "</div>"
      : "";
    var similarHtml = similarRecipes.length
      ? '<div class="related-recipes-box similar-recipes-box">' +
          '<div class="recipe-meta-label" style="margin-bottom:6px;">Bunu Sevdiysen (Tat Benzerliği)</div>' +
          '<div class="related-recipes-row">' +
            similarRecipes.map(function (entry) {
              var sr = entry.recipe;
              return '<button type="button" class="related-recipe-chip similar-recipe-chip" data-related-recipe="' + esc(sr.id) + '">' +
                esc(sr.name) +
                ' <span class="pill pill-sim">%' + entry.simPct + " benzer</span>" +
                ' <span class="inv-meta">' + esc(sr.category) + " · " + esc(formatAbv(sr.estimated_abv)) + (sr.can_make ? " ✓" : "") + "</span>" +
              "</button>";
            }).join("") +
          "</div>" +
        "</div>"
      : "";

    var extraActions = ['<button id="btnHideRecipe" class="btn btn-sm" type="button">Tarifi Gizle</button>'];
    if (r.source === "edited") {
      extraActions.push('<button id="btnResetSeedRecipe" class="btn btn-sm" type="button">Orijinale Dön</button>');
    }
    if (r.source === "custom" || r.source === "ai") {
      extraActions.push('<button id="btnDeleteRecipe" class="btn btn-sm btn-danger" type="button">Bu Özel Tarifi Sil</button>');
    }

    var householdBar = state.unit === "br"
      ? '<div class="household-hint-bar">Ev ölçüsü: 1 tatlı kaşığı ≈ 5 ml · 1 yemek kaşığı ≈ 15 ml · 1 limon ≈ 30 ml · 1 dash ≈ 1 ml</div>'
      : "";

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
            '<button id="btnDuplicateRecipe" class="btn btn-sm" type="button">Varyasyon Oluştur</button>' +
            '<button id="btnAiAdaptRecipe" class="btn btn-sm" type="button">AI ile Uyarla</button>' +
            '<button id="btnToggleMenuMembership" class="btn btn-sm" type="button" style="margin-left:auto;">' +
              (inMenu ? "Menüden Çıkar" : "+ Misafir Menüsüne Ekle") +
            "</button>" +
          "</div>" +
          (extraActions.length ? '<div style="display:flex;gap:6px;flex-wrap:wrap;">' + extraActions.join("") + "</div>" : "") +
        "</div>" +
      "</div>" +

      '<div class="detail-radar-wrap">' +
        '<div>' +
          '<h3 style="margin:0 0 6px;font-family:var(--serif);">Malzemeler &amp; Stoktaki Markalar (' + state.multiplier + "x)</h3>" +
          '<div class="ing-list">' + ingRows + "</div>" +
          householdBar +
        "</div>" +
        '<div class="radar-box">' + window.BarOSRadar.renderRadarSvg(r.taste, 200) + "</div>" +
      "</div>" +

      '<div style="margin-top:12px;">' +
        '<h3 style="margin:0 0 6px;font-family:var(--serif);">Hazırlanış</h3>' +
        '<p style="margin:0 0 8px;">' + esc(r.instructions) + "</p>" +
        (r.adaptation_note ? '<div class="inv-meta"><strong>Not / Uyarlama:</strong> ' + esc(r.adaptation_note) + "</div>" : "") +
      "</div>" +

      relatedHtml +
      similarHtml +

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
      openRecipeEditor(r, false);
    });

    document.getElementById("btnDuplicateRecipe").addEventListener("click", function () {
      releaseWakeLock();
      var clone = JSON.parse(JSON.stringify(r));
      clone.id = "";
      clone.name = r.name + " (Varyasyon)";
      clone.source = "custom";
      clone.style = "İmza";
      openRecipeEditor(clone, true);
    });

    document.getElementById("btnAiAdaptRecipe").addEventListener("click", function () {
      releaseWakeLock();
      document.getElementById("recipeModalOverlay").classList.add("hidden");
      updateOverlayScrollLock();
      if (App.openAiForRecipeAdaptation) {
        App.openAiForRecipeAdaptation(r);
      }
    });

    var hideRecBtn = document.getElementById("btnHideRecipe");
    if (hideRecBtn) {
      hideRecBtn.addEventListener("click", function () {
        releaseWakeLock();
        document.getElementById("recipeModalOverlay").classList.add("hidden");
        state.activeRecipeId = null;
        updateOverlayScrollLock();
        if (App.hideRecipe) App.hideRecipe(r.id);
      });
    }

    var resetBtn = document.getElementById("btnResetSeedRecipe");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        apiFetch("./api/recipes/" + encodeURIComponent(r.id) + "/reset", {
          method: "POST"
        }).then(function () {
          showToast("Tarif orijinal ölçülere döndürüldü");
          return App.loadBootstrap();
        }).then(function () {
          var restored = (state.bootstrap.recipes || []).find(function (x) { return x.id === r.id; });
          if (restored) renderRecipeModal(restored);
        }).catch(function (e) { showToast(e.message); });
      });
    }

    body.querySelectorAll("[data-related-recipe]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openRecipeModal(btn.getAttribute("data-related-recipe"));
      });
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
        var updated = (state.bootstrap && state.bootstrap.recipes || []).find(function (x) { return x.id === r.id; });
        if (updated) {
          updated.rating = selectedRating;
          updated.tasting_note = noteVal;
        }
        state.dirty.all = true;
        state.dirty.makeable = true;
        state.dirty.missing = true;
        showToast("Tadım notu kaydedildi");
        if (updated && !document.getElementById("recipeModalOverlay").classList.contains("hidden")) {
          renderRecipeModal(updated);
        }
        if (state.page === "cocktails" && App.renderCocktailTab) {
          App.renderCocktailTab(state.tab);
        }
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
        return App.loadBootstrap();
      }).then(function () {
        var updated = (state.bootstrap.recipes || []).find(function (x) { return x.id === r.id; });
        if (updated) renderRecipeModal(updated);
      }).catch(function (e) { showToast(e.message); });
    });

    var delImgBtn = document.getElementById("btnDeleteRecipeImage");
    if (delImgBtn) {
      delImgBtn.addEventListener("click", function () {
        apiFetch("./api/recipes/" + encodeURIComponent(r.id) + "/image", { method: "DELETE" })
          .then(function () { showToast("Fotoğraf kaldırıldı"); return App.loadBootstrap(); })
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
        return App.loadBootstrap();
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
            return App.loadBootstrap();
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

  function openRecipeEditor(recipeOrNull, forceCreate) {
    var isEdit = Boolean(recipeOrNull) && !forceCreate;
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
    var cats = ["Votka", "Cin", "Tekila", "Rom", "Viski", "Rakı", "Bira", "Şarap", "Köpüklü", "Likör & Aperatif", "Yüksek Alkollü", "Diğer", "Alkolsüz", "Özel"];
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
        return App.loadBootstrap().then(function () {
          openRecipeModal(saved.id);
        });
      }).catch(function (e) { showToast(e.message); });
    });

    calcLiveAbv();
    document.getElementById("recipeEditorOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }


  App.EDITOR_DILUTION = EDITOR_DILUTION;
  App.releaseWakeLock = releaseWakeLock;
  App.toggleWakeLock = toggleWakeLock;
  App.markRecipeMade = markRecipeMade;
  App.openRecipeModal = openRecipeModal;
  App.renderRecipeModal = renderRecipeModal;
  App.slugifyIngKey = slugifyIngKey;
  App.openRecipeEditor = openRecipeEditor;
})(window.BarOS = window.BarOS || {});
