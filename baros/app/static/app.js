/* BarOS — Main Admin Interface (Strictly Relative Ingress-Safe Paths) */
(function () {
  "use strict";

  var state = {
    tab: "makeable",
    unit: "cl",
    search: "",
    tasteFilters: [],
    styleFilters: [],
    spiritFilter: "",
    sortBy: "default",
    lightAbvOnly: false,
    multiplier: 1,
    activeRecipeId: null,
    bootstrap: null,
    modelsLoaded: false,
    aiHistory: [],
    aiBusy: false,
    pendingAiRecipes: [],
    orders: []
  };

  var SPIRIT_CATEGORIES = ["Votka", "Cin", "Tekila & Rom", "Viski", "Likör & Aperatif", "Diğer"];
  var STATUS_LIST = ["Dolu", "Yarım", "Dipte", "Bitti"];

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  var OVERLAY_IDS = [
    "recipeModalOverlay",
    "menuModalOverlay",
    "guideModalOverlay",
    "ordersDrawerOverlay",
    "aiDrawerOverlay"
  ];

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
    return "~%" + (v % 1 === 0 ? String(v) : v.toFixed(1)) + " ABV";
  }

  var LIQUEUR_KEYS = [
    "aperol", "campari", "becherovka", "limoncello",
    "cointreau", "jager_cold_brew", "carkifelek_likoru", "blue_curacao",
    "kahlua", "amaro_nonino", "baileys", "seftali_likoru", "nane_likoru"
  ];

  var SORT_LABELS = {
    default: "Varsayılan",
    popular: "Çok Tercih Edilen",
    abv_asc: "Alkol Oranı (Düşük → Yüksek)",
    abv_desc: "Alkol Oranı (Yüksek → Düşük)",
    alpha_asc: "Alfabetik (A → Z)",
    alpha_desc: "Alfabetik (Z → A)"
  };

  function hasIngredientKey(recipe, keys) {
    return (recipe.ingredients || []).some(function (i) {
      return keys.indexOf((i.ingredient_key || "").toLowerCase()) !== -1;
    });
  }

  function matchesSpiritFilter(recipe) {
    var sf = state.spiritFilter;
    if (!sf) return true;
    var cat = recipe.category || "";
    if (sf === "votka") return cat === "Votka" || hasIngredientKey(recipe, ["votka"]);
    if (sf === "cin") return cat === "Cin" || hasIngredientKey(recipe, ["cin"]);
    if (sf === "tekila") return cat === "Tekila" || hasIngredientKey(recipe, ["tekila"]);
    if (sf === "viski") return cat === "Viski" || hasIngredientKey(recipe, ["viski", "bourbon"]);
    if (sf === "rom") return cat === "Rom" || hasIngredientKey(recipe, ["koyu_rom", "beyaz_rom", "malibu"]);
    if (sf === "kopuklu") return cat === "Köpüklü" || hasIngredientKey(recipe, ["prosecco"]);
    if (sf === "likor") return cat === "Likör & Aperatif" || hasIngredientKey(recipe, LIQUEUR_KEYS);
    if (sf === "yuksek") return cat === "Yüksek Alkollü";
    return true;
  }

  function sortRecipes(list) {
    var out = list.slice();
    var sortBy = state.sortBy || "default";
    if (sortBy === "default") return out;
    var menuIds = (state.bootstrap && state.bootstrap.menu && state.bootstrap.menu.recipe_ids) || [];
    function popScore(r) {
      var orders = Number(r.order_count || 0);
      var rating = Number(r.rating || 0);
      var inMenu = menuIds.indexOf(r.id) !== -1 ? 1 : 0;
      return orders * 3 + rating * 2 + inMenu;
    }
    out.sort(function (a, b) {
      if (sortBy === "popular") {
        var diff = popScore(b) - popScore(a);
        return diff !== 0 ? diff : a.name.localeCompare(b.name, "tr");
      }
      if (sortBy === "abv_asc") {
        var ad = Number(a.estimated_abv || 0) - Number(b.estimated_abv || 0);
        return ad !== 0 ? ad : a.name.localeCompare(b.name, "tr");
      }
      if (sortBy === "abv_desc") {
        var dd = Number(b.estimated_abv || 0) - Number(a.estimated_abv || 0);
        return dd !== 0 ? dd : a.name.localeCompare(b.name, "tr");
      }
      if (sortBy === "alpha_asc") {
        return a.name.localeCompare(b.name, "tr");
      }
      if (sortBy === "alpha_desc") {
        return b.name.localeCompare(a.name, "tr");
      }
      return 0;
    });
    return out;
  }

  function matchesFilters(recipe) {
    if (state.lightAbvOnly && Number(recipe.estimated_abv) >= 12) {
      return false;
    }
    if (!matchesSpiritFilter(recipe)) {
      return false;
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

  function stylePillHtml(style) {
    var s = style || "Klasik";
    var cls = "pill-style-klasik";
    if (s === "İmza") cls = "pill-style-imza";
    else if (s === "Deneysel") cls = "pill-style-deneysel";
    return '<span class="pill ' + cls + '">' + esc(s) + "</span>";
  }

  function updateFilterControlsUi() {
    document.querySelectorAll("[data-taste-filter]").forEach(function (b) {
      var active = state.tasteFilters.indexOf(b.getAttribute("data-taste-filter")) !== -1;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.querySelectorAll("[data-style-filter]").forEach(function (b) {
      var active = state.styleFilters.indexOf(b.getAttribute("data-style-filter")) !== -1;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    var lightBtn = document.getElementById("btnLightAbv");
    if (lightBtn) {
      lightBtn.classList.toggle("active", state.lightAbvOnly);
      lightBtn.setAttribute("aria-pressed", state.lightAbvOnly ? "true" : "false");
    }
    var count = state.tasteFilters.length
      + state.styleFilters.length
      + (state.lightAbvOnly ? 1 : 0)
      + (state.spiritFilter ? 1 : 0)
      + (state.search ? 1 : 0);
    var clearBtn = document.getElementById("btnClearFilters");
    if (clearBtn) {
      clearBtn.hidden = count === 0;
      clearBtn.textContent = count > 0 ? ("Temizle (" + count + ")") : "Temizle";
    }
  }

  /* Theme */
  function initTheme() {
    var sel = document.getElementById("themeSelect");
    var saved = "auto";
    try { saved = localStorage.getItem("baros_theme") || "auto"; } catch (e) {}
    if (saved !== "auto" && saved !== "dark" && saved !== "light") saved = "auto";
    sel.value = saved;
    document.documentElement.setAttribute("data-theme", saved);
    sel.addEventListener("change", function () {
      document.documentElement.setAttribute("data-theme", sel.value);
      try { localStorage.setItem("baros_theme", sel.value); } catch (e) {}
    });
  }

  /* Rendering Recipe Cards */
  function renderRecipeCardHtml(r) {
    var stars = r.rating ? "★".repeat(r.rating) + "☆".repeat(5 - r.rating) : "";
    var brandsLine = (r.brand_summary && r.brand_summary.length)
      ? '<div class="card-brands"><strong>Stokta:</strong> ' + r.brand_summary.map(esc).join(" · ") + "</div>"
      : "";
    var badges = [stylePillHtml(r.style)];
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

  function renderMakeableTab() {
    var container = document.getElementById("tabMakeable");
    var allMakeable = (state.bootstrap.recipes || []).filter(function (r) { return r.can_make; });
    var filtered = sortRecipes(allMakeable.filter(matchesFilters));
    document.getElementById("countMakeable").textContent = String(allMakeable.length);

    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">Seçili filtrelere uyan hazır kokteyl bulunamadı.</div>';
      return;
    }

    var sortLabel = SORT_LABELS[state.sortBy] || "Varsayılan";
    var activeParts = [];
    if (state.tasteFilters.length) activeParts.push(state.tasteFilters.join(" + "));
    if (state.styleFilters.length) activeParts.push(state.styleFilters.join(" / "));
    if (state.lightAbvOnly) activeParts.push("Hafif");
    var filterSummary = activeParts.length ? (" · Filtre: " + activeParts.join(" · ")) : "";
    container.innerHTML =
      '<div class="section-meta">' +
        "<span>" + filtered.length + " kokteyl hazır (mevcut stok + aktif ikamelerle)" + esc(filterSummary) + "</span>" +
        "<span>Sıralama: " + esc(sortLabel) + "</span>" +
      "</div>" +
      '<div class="recipe-grid">' + filtered.map(renderRecipeCardHtml).join("") + "</div>";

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

  function renderMissingTab() {
    var container = document.getElementById("tabMissing");
    var groups = state.bootstrap.one_missing || [];
    var totalUnlocked = groups.reduce(function (acc, g) { return acc + g.unlock_count; }, 0);
    document.getElementById("countMissing").textContent = String(totalUnlocked);

    if (!groups.length) {
      container.innerHTML = '<div class="empty-state">Harika! 1 şişe eksik kalan tarif yok.</div>';
      return;
    }

    var hasActiveFilter = Boolean(
      state.search || state.tasteFilters.length > 0 || state.styleFilters.length > 0 || state.lightAbvOnly || state.spiritFilter
    );
    var html = groups.map(function (g) {
      var visible = (g.recipes || []).filter(matchesFilters);
      if (!visible.length && hasActiveFilter) return "";
      var list = sortRecipes(visible.length ? visible : g.recipes);
      return (
        '<div class="missing-group">' +
          '<div class="missing-group-head">' +
            '<h3 class="missing-group-title">' + esc(g.ingredient_name) + "</h3>" +
            '<span class="pill pill-sub">+' + g.unlock_count + " yeni kokteyl açar</span>" +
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

    container.innerHTML = html || '<div class="empty-state">Filtreye uyan eksik tarif bulunamadı.</div>';
    container.querySelectorAll("[data-recipe-id]").forEach(function (el) {
      el.addEventListener("click", function () { openRecipeModal(el.getAttribute("data-recipe-id")); });
    });
  }

  function renderBarTab() {
    var container = document.getElementById("tabBar");
    var inv = state.bootstrap.inventory || [];
    var profile = state.bootstrap.profile || { owner_name: "Ev Barım", preferences_note: "", substitutions: [], avoid_rules: [] };
    document.getElementById("countInventory").textContent = String(inv.length);

    var spirits = inv.filter(function (i) { return i.track_mode !== "count"; });
    var mixers = inv.filter(function (i) { return i.track_mode === "count"; });

    // Spirits HTML grouped by category
    var grouped = {};
    spirits.forEach(function (item) {
      var cat = item.category || "Diğer";
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(item);
    });
    var orderedCats = SPIRIT_CATEGORIES.filter(function (c) { return grouped[c]; })
      .concat(Object.keys(grouped).filter(function (c) { return SPIRIT_CATEGORIES.indexOf(c) === -1; }));

    var spiritsHtml = orderedCats.map(function (cat) {
      return (
        '<div class="inv-cat-title">' + esc(cat) + "</div>" +
        '<div class="inv-list">' +
          grouped[cat].map(function (item) {
            var cls = item.status === "Bitti" ? "out" : (item.status === "Dipte" ? "low" : "");
            var segs = STATUS_LIST.map(function (st) {
              return '<button type="button" data-inv-id="' + esc(item.id) + '" data-status="' + st + '" class="' + (item.status === st ? "active" : "") + '">' + st + "</button>";
            }).join("");
            return (
              '<div class="inv-row ' + cls + '">' +
                '<div class="inv-row-top">' +
                  '<div style="min-width:0;">' +
                    '<div class="inv-brand">' + esc(item.brand || item.name) + "</div>" +
                    '<div class="inv-meta">' + esc(item.name) + " · <code>" + esc(item.ingredient_key) + "</code> · %" + esc(item.abv) + " ABV</div>" +
                  "</div>" +
                  '<button class="btn btn-sm btn-danger" type="button" data-del-inv="' + esc(item.id) + '" title="Sil">Sil</button>' +
                "</div>" +
                '<div class="status-seg">' + segs + "</div>" +
              "</div>"
            );
          }).join("") +
        "</div>"
      );
    }).join("");

    // Mixers HTML (numeric counters)
    var mixersHtml = mixers.map(function (item) {
      var qty = Number(item.quantity || 0);
      var cls = qty === 0 ? "out" : (qty <= (item.low_threshold || 1) ? "low" : "");
      return (
        '<div class="inv-row ' + cls + '">' +
          '<div class="inv-row-top">' +
            '<div style="min-width:0;">' +
              '<div class="inv-brand">' + esc(item.brand || item.name) + "</div>" +
              '<div class="inv-meta">' + esc(item.name) + " · <code>" + esc(item.ingredient_key) + "</code>" + (qty > 0 && qty <= item.low_threshold ? " · <strong style='color:var(--warn)'>Azaldı</strong>" : "") + "</div>" +
            "</div>" +
            '<button class="btn btn-sm btn-danger" type="button" data-del-inv="' + esc(item.id) + '" title="Sil">Sil</button>' +
          "</div>" +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div class="counter-ctrl">' +
              '<button class="counter-btn" type="button" data-cnt-id="' + esc(item.id) + '" data-delta="-1" aria-label="Azalt">−</button>' +
              '<span class="counter-val">' + qty + " " + esc(item.unit || "adet") + "</span>" +
              '<button class="counter-btn" type="button" data-cnt-id="' + esc(item.id) + '" data-delta="1" aria-label="Artır">+</button>' +
            "</div>" +
            '<span class="pill ' + (qty === 0 ? "pill-danger" : (qty <= item.low_threshold ? "pill-warn" : "pill-ok")) + '">' + (qty === 0 ? "Bitti" : (qty <= item.low_threshold ? "Stok Dipte" : "Stokta")) + "</span>" +
          "</div>" +
        "</div>"
      );
    }).join("");

    // Substitution rules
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

    // Avoid rules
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

    container.innerHTML =
      // Profile & Import/Export Panel
      '<div class="panel">' +
        '<div class="panel-head">' +
          '<div>' +
            '<h3 class="panel-title">Profil &amp; Veri Aktarımı</h3>' +
            '<p class="panel-sub">Kişisel bar envanterinizi, markalarınızı, kurallarınızı ve notlarınızı JSON olarak dışa/içe aktarın.</p>' +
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

      // Spirits Panel
      '<div class="panel">' +
        '<div class="panel-head">' +
          '<div><h3 class="panel-title">Alkollü Şişeler (3 Aşamalı Stok)</h3><p class="panel-sub">Dolu, Yarım ve Dipte olanlar stokta sayılır; Dipte şişeler tarif kartlarında amber uyarı verir.</p></div>' +
        "</div>" +
        spiritsHtml +
        '<form id="formAddSpirit" class="form-grid" style="margin-top:16px;padding-top:12px;border-top:1px dashed var(--border);">' +
          '<label class="field"><span>Tür Anahtarı (örn: votka, cin, beyaz_rom)</span><input name="ingredient_key" required placeholder="beyaz_rom"></label>' +
          '<label class="field"><span>Marka</span><input name="brand" required placeholder="Havana Club 3 Años"></label>' +
          '<label class="field"><span>Ürün Adı</span><input name="name" required placeholder="Beyaz Rom"></label>' +
          '<label class="field"><span>Kategori</span><select name="category">' + SPIRIT_CATEGORIES.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("") + "</select></label>" +
          '<label class="field"><span>ABV (%)</span><input name="abv" type="number" step="0.5" min="0" max="100" value="40"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">+ Şişe Ekle</button></div>' +
        "</form>" +
      "</div>" +

      // Mixers Panel
      '<div class="panel">' +
        '<div class="panel-head">' +
          '<div><h3 class="panel-title">Alkolsüz Mikser &amp; Taze Malzemeler (Sayı Takibi)</h3><p class="panel-sub">Adet / şişe / kutu olarak takip edin. 1 ve altı <em>Stok Dipte</em>, 0 ise <em>Bitti</em> sayılır.</p></div>' +
        "</div>" +
        '<div class="inv-list">' + mixersHtml + "</div>" +
        '<form id="formAddMixer" class="form-grid" style="margin-top:16px;padding-top:12px;border-top:1px dashed var(--border);">' +
          '<label class="field"><span>Tür Anahtarı (örn: tonik, salatalik)</span><input name="ingredient_key" required placeholder="tonik"></label>' +
          '<label class="field"><span>Marka / Çeşit</span><input name="brand" required placeholder="Fever-Tree Mediterranean"></label>' +
          '<label class="field"><span>Malzeme Adı</span><input name="name" required placeholder="Akdeniz Tonik"></label>' +
          '<label class="field"><span>Adet</span><input name="quantity" type="number" min="0" max="999" value="4"></label>' +
          '<label class="field"><span>Birim</span><input name="unit" value="şişe" placeholder="şişe / adet / kutu"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">+ Mikser Ekle</button></div>' +
        "</form>" +
      "</div>" +

      // Substitutions Panel
      '<div class="panel">' +
        '<div class="panel-head"><div><h3 class="panel-title">Aktif İkame Kuralları</h3><p class="panel-sub">Eksik malzeme yerine elinizdeki alternatifi otomatik eşleştirir.</p></div></div>' +
        '<div class="rule-list">' + subsHtml + "</div>" +
        '<form id="formAddSub" class="form-grid">' +
          '<label class="field"><span>Kaynak Anahtar</span><input name="from_key" required placeholder="lime_suyu"></label>' +
          '<label class="field"><span>Kaynak Adı</span><input name="from_name" required placeholder="Lime Suyu"></label>' +
          '<label class="field"><span>Hedef Anahtar</span><input name="to_key" required placeholder="limon_suyu"></label>' +
          '<label class="field"><span>Hedef Adı</span><input name="to_name" required placeholder="Taze Limon"></label>' +
          '<label class="field"><span>Rozet Etiketi</span><input name="label" required placeholder="İkame: Limon"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">+ Kural Ekle</button></div>' +
        "</form>" +
      "</div>" +

      // Avoid Rules Panel
      '<div class="panel">' +
        '<div class="panel-head"><div><h3 class="panel-title">Kaçınılan Malzeme Uyarıları</h3><p class="panel-sub">Tarifleri gizlemez; konuklar isteyebileceği için kartlarda uyarı rozeti çıkarır.</p></div></div>' +
        '<div class="rule-list">' + avoidHtml + "</div>" +
        '<form id="formAddAvoid" class="form-grid">' +
          '<label class="field"><span>Malzeme Anahtarı</span><input name="ingredient_key" required placeholder="campari"></label>' +
          '<label class="field"><span>Uyarı Etiketi</span><input name="label" required placeholder="Ev sahibi sevmiyor"></label>' +
          '<label class="field"><span>Sebep (opsiyonel)</span><input name="reason" placeholder="Yoğun bitter tadı tercih edilmiyor"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">+ Uyarı Ekle</button></div>' +
        "</form>" +
      "</div>";

    bindBarEvents(container);
  }

  function bindBarEvents(container) {
    // Spirit status buttons
    container.querySelectorAll("[data-inv-id]").forEach(function (btn) {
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

    // Mixer counters
    container.querySelectorAll("[data-cnt-id]").forEach(function (btn) {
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

    // Delete inventory
    container.querySelectorAll("[data-del-inv]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-del-inv");
        apiFetch("./api/inventory/" + encodeURIComponent(id), { method: "DELETE" })
          .then(function () { showToast("Ürün silindi"); return loadBootstrap(); })
          .catch(function (e) { showToast(e.message); });
      });
    });

    // Add spirit
    document.getElementById("formAddSpirit").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var fd = new FormData(ev.target);
      apiFetch("./api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredient_key: fd.get("ingredient_key"),
          brand: fd.get("brand"),
          name: fd.get("name"),
          category: fd.get("category"),
          track_mode: "level",
          status: "Dolu",
          abv: Number(fd.get("abv") || 40)
        })
      }).then(function () {
        showToast("Şişe eklendi");
        return loadBootstrap();
      }).catch(function (e) { showToast(e.message); });
    });

    // Add mixer
    document.getElementById("formAddMixer").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var fd = new FormData(ev.target);
      apiFetch("./api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredient_key: fd.get("ingredient_key"),
          brand: fd.get("brand"),
          name: fd.get("name"),
          category: "Taze & Mikser",
          track_mode: "count",
          quantity: Number(fd.get("quantity") || 0),
          unit: fd.get("unit") || "adet",
          low_threshold: 1,
          abv: 0
        })
      }).then(function () {
        showToast("Mikser eklendi");
        return loadBootstrap();
      }).catch(function (e) { showToast(e.message); });
    });

    // Profile save
    document.getElementById("formOwnerProfile").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var p = Object.assign({}, state.bootstrap.profile, {
        owner_name: document.getElementById("ownerNameInput").value.trim() || "Ev Barım",
        preferences_note: document.getElementById("ownerPrefInput").value.trim()
      });
      saveProfile(p, "Profil kaydedildi");
    });

    // Export JSON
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

    // Import JSON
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

    // Substitutions toggle / delete / add
    container.querySelectorAll("[data-sub-toggle]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var id = cb.getAttribute("data-sub-toggle");
        var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
        p.substitutions.forEach(function (s) { if (s.id === id) s.enabled = cb.checked; });
        saveProfile(p, "İkame kuralı güncellendi");
      });
    });
    container.querySelectorAll("[data-del-sub]").forEach(function (btn) {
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

    // Avoid rules delete / add
    container.querySelectorAll("[data-del-avoid]").forEach(function (btn) {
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
    }).catch(function (e) { showToast(e.message); });
  }

  /* Recipe Detail Modal */
  function openRecipeModal(recipeId) {
    var r = (state.bootstrap.recipes || []).find(function (x) { return x.id === recipeId; });
    if (!r) return;
    state.activeRecipeId = recipeId;
    state.multiplier = 1;
    renderRecipeModal(r);
    document.getElementById("recipeModalOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  function renderRecipeModal(r) {
    document.getElementById("recipeModalTitle").textContent = r.name;
    document.getElementById("recipeModalSubtitle").textContent =
      r.category + " · " + (r.style || "Klasik") + " · " + r.method + " · " + r.glass + " · " + formatAbv(r.estimated_abv);

    var menuIds = (state.bootstrap.menu && state.bootstrap.menu.recipe_ids) || [];
    var inMenu = menuIds.indexOf(r.id) !== -1;

    var badges = [stylePillHtml(r.style)];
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
        brandChips = '<div class="inv-meta" style="color:var(--danger);">Stokta yok</div>';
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

    var multBtns = [1, 2, 4, 6].map(function (m) {
      return '<button type="button" class="btn btn-sm ' + (state.multiplier === m ? "btn-primary" : "") + '" data-mult="' + m + '">' + m + "x</button>";
    }).join("");

    var body = document.getElementById("recipeModalBody");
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
          (badges.length ? '<div class="card-badges">' + badges.join("") + "</div>" : "") +
          '<div class="multiplier-bar">' +
            '<span class="inv-meta" style="margin-right:4px;">Porsiyon:</span>' + multBtns +
            '<button id="btnToggleMenuMembership" class="btn btn-sm" type="button" style="margin-left:auto;">' +
              (inMenu ? "Menüden Çıkar" : "+ Misafir Menüsüne Ekle") +
            "</button>" +
          "</div>" +
          (r.source !== "seed" ? '<div><button id="btnDeleteRecipe" class="btn btn-sm btn-danger" type="button">Bu Özel Tarifi Sil</button></div>' : "") +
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
          '<input id="tastingNoteInput" class="search-input" style="padding-left:12px;flex:1 1 220px;" type="text" maxlength="400" placeholder="Örn: Şurubu 0.5 cl azalt" value="' + esc(r.tasting_note || "") + '">' +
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

  /* Guest Menu Management Modal */
  function openMenuModal() {
    var m = state.bootstrap.menu || {};
    var selected = m.recipe_ids || [];
    var recipes = state.bootstrap.recipes || [];
    var body = document.getElementById("menuModalBody");

    var pickerHtml = recipes.map(function (r) {
      var checked = selected.indexOf(r.id) !== -1;
      return (
        '<label class="menu-picker-item">' +
          '<input type="checkbox" data-menu-rid="' + esc(r.id) + '" ' + (checked ? "checked" : "") + ">" +
          '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(r.name) + (r.can_make ? "" : " (eksik)") + "</span>" +
        "</label>"
      );
    }).join("");

    body.innerHTML =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;align-items:start;">' +
        '<form id="formGuestMenu" style="display:flex;flex-direction:column;gap:10px;">' +
          '<label class="field"><span>Menü Başlığı</span><input id="menuTitleInput" type="text" maxlength="100" value="' + esc(m.title || "Bu Akşamın Menüsü") + '"></label>' +
          '<label class="field"><span>Alt Başlık</span><input id="menuSubtitleInput" type="text" maxlength="160" value="' + esc(m.subtitle || "") + '"></label>' +
          '<label class="field"><span>QR Menü Adresi (opsiyonel LAN URL)</span><input id="menuUrlInput" type="text" maxlength="250" placeholder="http://192.168.1.50:8080/menu" value="' + esc(m.custom_guest_url || "") + '"></label>' +
          '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:0.88rem;">' +
            '<input id="menuOrderingToggle" type="checkbox" ' + (m.ordering_enabled !== false ? "checked" : "") + ">" +
            "<span>Misafir siparişlerini aç (maks. " + state.bootstrap.max_active_orders + " aktif)</span>" +
          "</label>" +
          '<div><div class="inv-meta" style="margin-bottom:4px;">Menüde görünecek kokteyller (öneri: 4–6 adet)</div>' +
            '<div class="menu-picker-list">' + pickerHtml + "</div>" +
          "</div>" +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button class="btn btn-primary" type="submit">Menüyü Kaydet</button>' +
            '<a class="btn" href="./menu" target="_blank" rel="noopener">Menüyü Önizle ↗</a>' +
          "</div>" +
        "</form>" +
        '<div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;">' +
          '<div id="qrBox" class="qr-preview-box">' + (state.bootstrap.qr_svg || "") + "</div>" +
          '<div class="inv-meta" style="word-break:break-all;" id="qrUrlLabel">' + esc(state.bootstrap.guest_menu_url || "./menu") + "</div>" +
          '<button id="btnRefreshQr" class="btn btn-sm" type="button">QR Kodunu Güncelle</button>' +
        "</div>" +
      "</div>";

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

  /* Spirits Guide Modal */
  function openGuideModal() {
    var k = state.bootstrap.knowledge || {};
    var rows = (k.gin_tonic_pairings || []).map(function (p) {
      return (
        "<tr><td><strong>" + esc(p.gin) + "</strong><div class='inv-meta'>" + esc(p.profile) + "</div></td>" +
        "<td>" + esc(p.tonic) + "</td><td>" + esc(p.garnish) + "</td></tr>"
      );
    }).join("");
    var listBlock = function (title, items) {
      if (!items || !items.length) return "";
      return '<h3 style="margin:14px 0 6px;font-family:var(--serif);">' + esc(title) + "</h3>" +
        '<ul style="margin:0;padding-left:18px;font-size:0.86rem;display:flex;flex-direction:column;gap:4px;">' +
        items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    };
    document.getElementById("guideModalBody").innerHTML =
      '<h3 style="margin:0 0 8px;font-family:var(--serif);">Cin &amp; Tonik Eşleştirme Matrisi</h3>' +
      '<div class="table-scroll"><table class="knowledge-table"><thead><tr><th>Cin</th><th>Önerilen Tonik</th><th>Garnitür</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      listBlock("Votka Rehberi", k.vodka_notes) +
      listBlock("Tekila & Mezkal Notları", k.tequila_mezcal_notes) +
      listBlock("Ev Yapımı İnfüzyon", k.diy_infusions) +
      listBlock("Alışveriş Önerileri", k.shopping_suggestions);
    document.getElementById("guideModalOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  /* Orders Polling & Drawer */
  function updateOrdersBadge(count) {
    var el = document.getElementById("ordersBadge");
    el.textContent = String(count);
    el.classList.toggle("zero", count === 0);
  }

  function fetchOrders(renderIfOpen) {
    return apiFetch("./api/orders").then(function (data) {
      state.orders = data.orders || [];
      updateOrdersBadge(data.active_count || 0);
      document.getElementById("ordersDrawerMeta").textContent =
        (data.active_count || 0) + " / " + (data.max_active_orders || 20) + " aktif sipariş";
      if (renderIfOpen || !document.getElementById("ordersDrawerOverlay").classList.contains("hidden")) {
        renderOrdersDrawer();
      }
    }).catch(function () {});
  }

  function renderOrdersDrawer() {
    var body = document.getElementById("ordersDrawerBody");
    if (!state.orders.length) {
      body.innerHTML = '<div class="empty-state">Henüz misafir siparişi yok.</div>';
      return;
    }
    var statusLabel = { pending: "Bekliyor", preparing: "Hazırlanıyor", done: "Hazırlandı", cancelled: "İptal" };
    body.innerHTML = state.orders.map(function (o) {
      var active = o.status === "pending" || o.status === "preparing";
      var timeStr = o.created_at ? new Date(o.created_at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "";
      return (
        '<div class="order-card ' + (active ? "" : "done") + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
            "<strong>" + esc(o.recipe_name) + "</strong>" +
            '<span class="pill ' + (o.status === "pending" ? "pill-warn" : (o.status === "done" ? "pill-ok" : "")) + '">' + esc(statusLabel[o.status] || o.status) + "</span>" +
          "</div>" +
          '<div class="inv-meta"><strong>' + esc(o.guest_name) + "</strong> · " + esc(timeStr) + "</div>" +
          (o.note ? '<div style="font-size:0.82rem;font-style:italic;">“' + esc(o.note) + "”</div>" : "") +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button class="btn btn-sm" type="button" data-open-order-recipe="' + esc(o.recipe_id) + '">Tarifi Aç</button>' +
            (active ? '<button class="btn btn-sm btn-primary" type="button" data-order-status="done" data-order-id="' + esc(o.id) + '">Hazırlandı ✓</button>' : "") +
            (active ? '<button class="btn btn-sm btn-danger" type="button" data-order-status="cancelled" data-order-id="' + esc(o.id) + '">İptal</button>' : "") +
          "</div>" +
        "</div>"
      );
    }).join("");

    body.querySelectorAll("[data-open-order-recipe]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.getElementById("ordersDrawerOverlay").classList.add("hidden");
        updateOverlayScrollLock();
        openRecipeModal(btn.getAttribute("data-open-order-recipe"));
      });
    });
    body.querySelectorAll("[data-order-status]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var oid = btn.getAttribute("data-order-id");
        var st = btn.getAttribute("data-order-status");
        apiFetch("./api/orders/" + encodeURIComponent(oid), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: st })
        }).then(function () {
          showToast(st === "done" ? "Sipariş hazırlandı" : "Sipariş iptal edildi");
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

    // Snapshot clean prior history BEFORE pushing current user message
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

  /* Bootstrap & Tab Switch */
  function renderAll() {
    if (!state.bootstrap) return;
    document.getElementById("ownerBadge").textContent =
      (state.bootstrap.profile && state.bootstrap.profile.owner_name) || "Ev Barım";
    updateOrdersBadge(state.bootstrap.active_order_count || 0);
    updateFilterControlsUi();
    renderMakeableTab();
    renderMissingTab();
    renderBarTab();
  }

  function loadBootstrap() {
    return apiFetch("./api/bootstrap").then(function (data) {
      state.bootstrap = data;
      renderAll();
    }).catch(function (e) {
      showToast("Veri yüklenemedi: " + e.message);
    });
  }

  function switchTab(tabName) {
    state.tab = tabName;
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      var active = btn.getAttribute("data-tab") === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.getElementById("tabMakeable").hidden = tabName !== "makeable";
    document.getElementById("tabMissing").hidden = tabName !== "missing";
    document.getElementById("tabBar").hidden = tabName !== "bar";
  }

  function bindGlobalEvents() {
    document.getElementById("searchInput").addEventListener("input", function (ev) {
      state.search = ev.target.value.trim();
      updateFilterControlsUi();
      renderMakeableTab();
      renderMissingTab();
    });

    document.querySelectorAll("[data-taste-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var val = btn.getAttribute("data-taste-filter");
        var idx = state.tasteFilters.indexOf(val);
        if (idx === -1) state.tasteFilters.push(val);
        else state.tasteFilters.splice(idx, 1);
        updateFilterControlsUi();
        renderMakeableTab();
        renderMissingTab();
      });
    });

    document.querySelectorAll("[data-style-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var val = btn.getAttribute("data-style-filter");
        var idx = state.styleFilters.indexOf(val);
        if (idx === -1) state.styleFilters.push(val);
        else state.styleFilters.splice(idx, 1);
        updateFilterControlsUi();
        renderMakeableTab();
        renderMissingTab();
      });
    });

    document.getElementById("btnLightAbv").addEventListener("click", function () {
      state.lightAbvOnly = !state.lightAbvOnly;
      updateFilterControlsUi();
      renderMakeableTab();
      renderMissingTab();
    });

    document.getElementById("spiritFilter").addEventListener("change", function (ev) {
      state.spiritFilter = ev.target.value;
      updateFilterControlsUi();
      renderMakeableTab();
      renderMissingTab();
    });

    document.getElementById("btnClearFilters").addEventListener("click", function () {
      state.tasteFilters = [];
      state.styleFilters = [];
      state.lightAbvOnly = false;
      state.spiritFilter = "";
      state.search = "";
      document.getElementById("searchInput").value = "";
      document.getElementById("spiritFilter").value = "";
      updateFilterControlsUi();
      renderMakeableTab();
      renderMissingTab();
    });

    document.getElementById("sortSelect").addEventListener("change", function (ev) {
      state.sortBy = ev.target.value;
      renderMakeableTab();
      renderMissingTab();
    });

    document.querySelectorAll("[data-unit]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.unit = btn.getAttribute("data-unit");
        document.querySelectorAll("[data-unit]").forEach(function (b) {
          b.classList.toggle("active", b.getAttribute("data-unit") === state.unit);
        });
        if (state.activeRecipeId && !document.getElementById("recipeModalOverlay").classList.contains("hidden")) {
          var r = (state.bootstrap.recipes || []).find(function (x) { return x.id === state.activeRecipeId; });
          if (r) renderRecipeModal(r);
        }
      });
    });

    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTab(btn.getAttribute("data-tab"));
      });
    });

    document.getElementById("btnRandom").addEventListener("click", function () {
      var list = ((state.bootstrap && state.bootstrap.recipes) || []).filter(function (r) {
        return r.can_make && matchesFilters(r);
      });
      if (!list.length) {
        showToast("Filtreye uyan hazır kokteyl bulunamadı.");
        return;
      }
      var pick = list[Math.floor(Math.random() * list.length)];
      openRecipeModal(pick.id);
    });

    document.getElementById("btnGuide").addEventListener("click", openGuideModal);
    document.getElementById("btnMenuModal").addEventListener("click", openMenuModal);

    document.getElementById("btnOrders").addEventListener("click", function () {
      document.getElementById("ordersDrawerOverlay").classList.remove("hidden");
      updateOverlayScrollLock();
      fetchOrders(true);
    });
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

    // Close modals & drawers
    function closePair(overlayId, btnId) {
      document.getElementById(btnId).addEventListener("click", function () {
        document.getElementById(overlayId).classList.add("hidden");
        if (overlayId === "recipeModalOverlay") state.activeRecipeId = null;
        updateOverlayScrollLock();
      });
      document.getElementById(overlayId).addEventListener("click", function (ev) {
        if (ev.target === this) {
          this.classList.add("hidden");
          if (overlayId === "recipeModalOverlay") state.activeRecipeId = null;
          updateOverlayScrollLock();
        }
      });
    }
    closePair("recipeModalOverlay", "btnCloseRecipeModal");
    closePair("menuModalOverlay", "btnCloseMenuModal");
    closePair("guideModalOverlay", "btnCloseGuideModal");
    closePair("ordersDrawerOverlay", "btnCloseOrdersDrawer");
    closePair("aiDrawerOverlay", "btnCloseAiDrawer");

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        OVERLAY_IDS.forEach(function (id) {
          document.getElementById(id).classList.add("hidden");
        });
        state.activeRecipeId = null;
        updateOverlayScrollLock();
      }
    });
  }

  // Visibility-aware lightweight order polling (5s) — safe behind HA Ingress proxy
  setInterval(function () {
    if (document.visibilityState === "visible") {
      fetchOrders(false);
    }
  }, 5000);

  initTheme();
  initViewportSync();
  bindGlobalEvents();
  loadBootstrap();
})();
