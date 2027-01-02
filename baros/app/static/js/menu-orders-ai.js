/* BarOS — js/menu-orders-ai.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var apiFetch = App.apiFetch;
  var compareTr = App.compareTr;
  var esc = App.esc;
  var formatAiText = App.formatAiText;
  var normalizeSearchText = App.normalizeSearchText;
  var showToast = App.showToast;
  var state = App.state;
  var updateOverlayScrollLock = App.updateOverlayScrollLock;
  var t = App.t;
  function L(tr, en) { return App.getLang() === "en" ? en : tr; }

  /* Guest Menu Management Modal */
  function openMenuModal() {
    var m = state.bootstrap.menu || {};
    var selected = (m.recipe_ids || []).slice();
    var recipes = (state.bootstrap.recipes || []).slice().sort(function (a, b) {
      return compareTr(App.recName(a), App.recName(b));
    });
    var body = document.getElementById("menuModalBody");

    var pickerHtml = recipes.map(function (r) {
      var checked = selected.indexOf(r.id) !== -1;
      var dispName = App.recName(r);
      var searchHay = normalizeSearchText(dispName + " " + (r.name || ""));
      return (
        '<label class="menu-picker-item" data-menu-item-name="' + esc(searchHay) + '">' +
          '<input type="checkbox" data-menu-rid="' + esc(r.id) + '" ' + (checked ? "checked" : "") + ">" +
          '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(dispName) + (r.can_make ? "" : t("menuPickMissing")) + "</span>" +
        "</label>"
      );
    }).join("");

    var rawTheme = String(m.theme_style || "speakeasy").toLowerCase();
    var themeStyle = rawTheme === "mediterranean" ? "coastal" : rawTheme;
    var themeOptions = [
      { id: "speakeasy", label: t("menuThemeSpeakeasy") },
      { id: "paper", label: t("menuThemePaper") },
      { id: "coastal", label: t("menuThemeCoastal") },
      { id: "summer", label: t("menuThemeSummer") },
      { id: "winter", label: t("menuThemeWinter") },
      { id: "minimal", label: t("menuThemeMinimal") }
    ];
    if (!themeOptions.some(function (opt) { return opt.id === themeStyle; })) themeStyle = "speakeasy";

    var themeShort = {
      speakeasy: L("Klasik", "Classic"),
      paper: L("Kağıt", "Paper"),
      coastal: L("Ege", "Coastal"),
      summer: L("Yaz", "Summer"),
      winter: L("Kış", "Winter"),
      minimal: L("Minimal", "Minimal"),
      mediterranean: L("Ege", "Coastal")
    };
    var presets = (state.bootstrap && state.bootstrap.menu_presets) || [];
    var presetsHtml = presets.map(function (p) {
      var isActive = (m.title === p.title && themeStyle === (p.theme_style === "mediterranean" ? "coastal" : p.theme_style));
      var count = (p.recipe_ids || []).length;
      var tLabel = themeShort[p.theme_style] || p.theme_style || "";
      var pName = App.trPresetName(p);
      return (
        '<div class="menu-preset-chip' + (isActive ? " active" : "") + '">' +
          '<button type="button" class="menu-preset-apply" data-preset-apply="' + esc(p.id) + '" title="' + esc(App.getLang() === "en" && p.subtitle_en ? p.subtitle_en : (p.subtitle || pName)) + '">' +
            '<span class="menu-preset-name">' + esc(pName) + "</span>" +
            '<span class="menu-preset-meta">' + esc(t("menuPresetCount", { n: count })) + (tLabel ? " · " + esc(tLabel) : "") + (p.built_in ? " · " + esc(t("menuPresetBuiltIn")) : "") + "</span>" +
          "</button>" +
          (!p.built_in
            ? '<button type="button" class="menu-preset-del" data-preset-del="' + esc(p.id) + '" aria-label="' + esc(L(pName + " şablonunu sil", "Delete preset " + pName)) + '" title="' + esc(t("menuPresetDelTitle")) + '">×</button>'
            : "") +
        "</div>"
      );
    }).join("");

    body.innerHTML =
      '<div class="menu-presets-box">' +
        '<div class="menu-presets-head" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
          '<div><strong>' + esc(t("menuPresetsTitle")) + '</strong> <span class="inv-meta">' + esc(t("menuPresetsSub")) + "</span></div>" +
          '<button id="btnClearMenuPreset" class="btn btn-sm" type="button">' + esc(t("menuClearPresetBtn")) + "</button>" +
        "</div>" +
        '<div class="menu-preset-chips">' +
          (presetsHtml || '<span class="inv-meta">' + esc(t("menuNoPresets")) + "</span>") +
        "</div>" +
      "</div>" +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;align-items:start;">' +
        '<form id="formGuestMenu" style="display:flex;flex-direction:column;gap:10px;">' +
          '<label class="field"><span>' + esc(t("menuTitleLabel")) + '</span><input id="menuTitleInput" type="text" maxlength="100" value="' + esc(m.title || "Bu Akşamın Menüsü") + '"></label>' +
          '<label class="field"><span>' + esc(t("menuSubtitleLabel")) + '</span><input id="menuSubtitleInput" type="text" maxlength="160" value="' + esc(m.subtitle || "") + '"></label>' +
          '<label class="field"><span>' + esc(t("menuTitleEnLabel")) + '</span><input id="menuTitleEnInput" type="text" maxlength="100" placeholder="' + esc(t("menuTitleEnPh")) + '" value="' + esc(m.title_en || "") + '"></label>' +
          '<label class="field"><span>' + esc(t("menuSubtitleEnLabel")) + '</span><input id="menuSubtitleEnInput" type="text" maxlength="160" placeholder="' + esc(t("menuSubtitleEnPh")) + '" value="' + esc(m.subtitle_en || "") + '"></label>' +
          '<label class="field"><span>' + esc(t("menuThemeLabel")) + '</span>' +
            '<select id="menuThemeStyleSelect">' +
              themeOptions.map(function (opt) {
                return '<option value="' + opt.id + '"' + (themeStyle === opt.id ? " selected" : "") + ">" + esc(opt.label) + "</option>";
              }).join("") +
            "</select>" +
          "</label>" +
          '<label class="field"><span>' + esc(t("menuCustomUrlLabel")) + '</span><input id="menuUrlInput" type="text" maxlength="250" placeholder="' + esc(t("menuCustomUrlPh")) + '" value="' + esc(m.custom_guest_url || "") + '"></label>' +
          '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:0.88rem;">' +
            '<input id="menuOrderingToggle" type="checkbox" ' + (m.ordering_enabled !== false ? "checked" : "") + ">" +
            "<span>" + esc(t("menuOrderingToggle")) + " (" + esc(L("maks. " + state.bootstrap.max_active_orders + " aktif", "max " + state.bootstrap.max_active_orders + " active")) + ")</span>" +
          "</label>" +
          '<div>' +
            '<div class="inv-meta" style="margin-bottom:4px;display:flex;justify-content:space-between;gap:8px;"><span>' + esc(t("menuPickRecipesTitle", { n: selected.length })) + '</span><strong id="menuSelectedCount">' + esc(L("Seçili: ", "Selected: ")) + selected.length + "</strong></div>" +
            '<div class="picker-search-wrap"><input id="menuPickerSearch" class="search-input" type="search" placeholder="' + esc(t("menuPickSearchPh")) + '" value="' + esc(state.menuPickerSearch || "") + '"></div>' +
            '<div class="menu-picker-list">' + pickerHtml + "</div>" +
          "</div>" +
          '<div class="menu-preset-save-row">' +
            '<input id="presetNameInput" type="text" maxlength="80" placeholder="' + esc(t("menuPresetNamePh")) + '" aria-label="' + esc(L("Şablon adı", "Preset name")) + '">' +
            '<button id="btnSaveMenuPreset" class="btn btn-sm" type="button">' + esc(t("menuSavePresetBtn")) + "</button>" +
          "</div>" +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button class="btn btn-primary" type="submit">' + esc(t("menuSaveBtn")) + "</button>" +
            '<button id="btnMenuOpenPartyCalc" class="btn" type="button">' + esc(t("guideTabParty")) + "</button>" +
            '<a class="btn" href="./menu' + (App.getLang() === "en" ? "?lang=en" : "") + '" target="_blank" rel="noopener">' + esc(t("menuOpenBtn")) + " ↗</a>" +
          "</div>" +
        "</form>" +
        '<div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;">' +
          '<div class="inv-meta" style="font-weight:600;">' + esc(t("menuQrTitle")) + "</div>" +
          '<div id="qrBox" class="qr-preview-box">' + (state.bootstrap.qr_svg || "") + "</div>" +
          '<div class="inv-meta" style="word-break:break-all;" id="qrUrlLabel">' + esc(state.bootstrap.guest_menu_url || "./menu") + "</div>" +
          '<button id="btnRefreshQr" class="btn btn-sm" type="button">' + esc(t("menuQrRefresh")) + "</button>" +
          (state.bootstrap.is_ha_mode
            ? '<div class="inv-meta" style="max-width:240px;">' + esc(t("menuQrPortNote")) + "</div>"
            : "") +
        "</div>" +
      "</div>";

    var updateSelCount = function () {
      var cntEl = document.getElementById("menuSelectedCount");
      if (cntEl) cntEl.textContent = L("Seçili: ", "Selected: ") + body.querySelectorAll("[data-menu-rid]:checked").length;
    };
    body.querySelectorAll("[data-menu-rid]").forEach(function (cb) {
      cb.addEventListener("change", updateSelCount);
    });

    var clearPresetBtn = document.getElementById("btnClearMenuPreset");
    if (clearPresetBtn) {
      clearPresetBtn.addEventListener("click", function () {
        clearPresetBtn.disabled = true;
        apiFetch("./api/menu", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Bu Akşamın Menüsü",
            subtitle: "Ev Barı Özel Kokteyl Seçkisi",
            title_en: "",
            subtitle_en: "",
            theme_style: "speakeasy",
            custom_guest_url: m.custom_guest_url || "",
            ordering_enabled: m.ordering_enabled !== false,
            recipe_ids: []
          })
        }).then(function (res) {
          state.bootstrap.menu = res.menu;
          state.bootstrap.guest_menu_url = res.guest_menu_url;
          state.bootstrap.qr_svg = res.qr_svg;
          showToast(t("menuPresetClearedToast"));
          openMenuModal();
        }).catch(function (e) {
          clearPresetBtn.disabled = false;
          showToast(e.message);
        });
      });
    }

    body.querySelectorAll("[data-preset-apply]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var pid = btn.getAttribute("data-preset-apply");
        apiFetch("./api/menu/presets/" + encodeURIComponent(pid) + "/apply", {
          method: "POST"
        }).then(function (res) {
          state.bootstrap.menu = res.menu;
          state.bootstrap.guest_menu_url = res.guest_menu_url;
          state.bootstrap.qr_svg = res.qr_svg;
          var pLabel = res.preset ? App.trPresetName(res.preset) : L("Menü", "Menu");
          showToast(t("menuPresetAppliedToast", { name: pLabel }));
          openMenuModal();
        }).catch(function (e) { showToast(e.message); });
      });
    });

    body.querySelectorAll("[data-preset-del]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var pid = btn.getAttribute("data-preset-del");
        apiFetch("./api/menu/presets/" + encodeURIComponent(pid), {
          method: "DELETE"
        }).then(function () {
          state.bootstrap.menu_presets = (state.bootstrap.menu_presets || []).filter(function (x) {
            return x.id !== pid;
          });
          showToast(t("menuPresetDeletedToast"));
          openMenuModal();
        }).catch(function (e) { showToast(e.message); });
      });
    });

    var savePresetBtn = document.getElementById("btnSaveMenuPreset");
    if (savePresetBtn) {
      savePresetBtn.addEventListener("click", function () {
        var nameInput = document.getElementById("presetNameInput");
        var presetName = nameInput ? nameInput.value.trim() : "";
        if (!presetName) {
          showToast(L("Lütfen bir şablon adı yazın.", "Please enter a preset name."));
          if (nameInput) nameInput.focus();
          return;
        }
        var checkedIds = [];
        body.querySelectorAll("[data-menu-rid]:checked").forEach(function (cb) {
          checkedIds.push(cb.getAttribute("data-menu-rid"));
        });
        if (!checkedIds.length) {
          showToast(L("En az 1 kokteyl seçmelisiniz.", "Select at least 1 cocktail."));
          return;
        }
        savePresetBtn.disabled = true;
        apiFetch("./api/menu/presets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: presetName,
            title: document.getElementById("menuTitleInput").value.trim() || presetName,
            subtitle: document.getElementById("menuSubtitleInput").value.trim(),
            title_en: document.getElementById("menuTitleEnInput").value.trim(),
            subtitle_en: document.getElementById("menuSubtitleEnInput").value.trim(),
            theme_style: document.getElementById("menuThemeStyleSelect").value || "speakeasy",
            recipe_ids: checkedIds
          })
        }).then(function (created) {
          state.bootstrap.menu_presets = (state.bootstrap.menu_presets || []).concat([created]);
          showToast(t("menuPresetSavedToast", { name: created.name }));
          openMenuModal();
        }).catch(function (e) {
          savePresetBtn.disabled = false;
          showToast(e.message);
        });
      });
    }

    var mpSearch = document.getElementById("menuPickerSearch");
    if (mpSearch) {
      var applyMpFilter = function () {
        var q = normalizeSearchText(mpSearch.value.trim());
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
      App.switchPage("guide");
    });

    document.getElementById("btnRefreshQr").addEventListener("click", function () {
      var u = document.getElementById("menuUrlInput").value.trim();
      apiFetch("./api/menu/qr?url=" + encodeURIComponent(u))
        .then(function (res) {
          document.getElementById("qrBox").innerHTML = res.qr_svg;
          document.getElementById("qrUrlLabel").textContent = res.url;
          showToast(L("QR güncellendi", "QR code refreshed"));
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
          title_en: document.getElementById("menuTitleEnInput").value.trim(),
          subtitle_en: document.getElementById("menuSubtitleEnInput").value.trim(),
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
        showToast(t("menuSavedToast"));
      }).catch(function (e) { showToast(e.message); });
    });

    document.getElementById("menuModalOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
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
        var notif = (state.bootstrap && state.bootstrap.notifications) || {};
        var notifSuffix = (notif.webhook_configured || notif.notify_service_configured) ? (" · " + L("Bildirim aktif", "Notifications active")) : "";
        meta.textContent = t("ordersMeta", { active: data.active_count || 0, max: data.max_active_orders || 20 }) + notifSuffix;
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
      body.innerHTML = '<div class="empty-state"><strong>' + esc(t("ordersEmptyTitle")) + '</strong><div class="inv-meta" style="margin-top:4px;">' + esc(t("ordersEmptySub")) + "</div></div>";
      return;
    }
    var statusLabel = {
      pending: t("ordersStatusPending"),
      preparing: t("ordersStatusPreparing"),
      done: t("ordersStatusDone"),
      cancelled: t("ordersStatusCancelled")
    };
    var recById = {};
    ((state.bootstrap && state.bootstrap.recipes) || []).forEach(function (r) { recById[r.id] = r; });
    var orderRecName = function (o) {
      var rec = recById[o.recipe_id];
      return rec ? App.recName(rec) : (o.recipe_name || "");
    };
    var sortedOrders = state.orders.slice().sort(function (a, b) {
      var actA = (a.status === "pending" || a.status === "preparing") ? 0 : 1;
      var actB = (b.status === "pending" || b.status === "preparing") ? 0 : 1;
      if (actA !== actB) return actA - actB;
      var nc = compareTr(orderRecName(a), orderRecName(b));
      return nc !== 0 ? nc : compareTr(a.guest_name, b.guest_name);
    });
    var loc = App.getLang() === "en" ? "en-GB" : "tr-TR";

    body.innerHTML = '<div class="orders-list-grid">' + sortedOrders.map(function (o) {
      var active = o.status === "pending" || o.status === "preparing";
      var timeStr = o.created_at ? new Date(o.created_at).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" }) : "";
      var pillCls = o.status === "pending" ? "pill-warn" : (o.status === "preparing" ? "pill-sub" : (o.status === "done" ? "pill-ok" : "pill-danger"));
      return (
        '<div class="order-card ' + (active ? "" : "done") + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
            "<strong>" + esc(orderRecName(o)) + "</strong>" +
            '<span class="pill ' + pillCls + '">' + esc(statusLabel[o.status] || o.status) + "</span>" +
          "</div>" +
          '<div class="inv-meta"><strong>' + esc(o.guest_name) + "</strong> · " + esc(timeStr) + "</div>" +
          (o.note ? '<div style="font-size:0.82rem;font-style:italic;">“' + esc(o.note) + "”</div>" : "") +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button class="btn btn-sm" type="button" data-open-order-recipe="' + esc(o.recipe_id) + '">' + esc(L("Tarifi Aç", "Open Recipe")) + "</button>" +
            (o.status === "pending" ? '<button class="btn btn-sm" type="button" data-order-status="preparing" data-order-id="' + esc(o.id) + '">' + esc(t("ordersBtnPreparing")) + "</button>" : "") +
            (active ? '<button class="btn btn-sm btn-primary" type="button" data-order-status="done" data-order-id="' + esc(o.id) + '">' + esc(t("ordersBtnDone")) + "</button>" : "") +
            (active ? '<button class="btn btn-sm btn-danger" type="button" data-order-status="cancelled" data-order-id="' + esc(o.id) + '">' + esc(t("ordersBtnCancel")) + "</button>" : "") +
          "</div>" +
        "</div>"
      );
    }).join("") + "</div>";

    body.querySelectorAll("[data-open-order-recipe]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        App.openRecipeModal(btn.getAttribute("data-open-order-recipe"));
      });
    });
    body.querySelectorAll("[data-order-status]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var oid = btn.getAttribute("data-order-id");
        var st = btn.getAttribute("data-order-status");
        var msg = st === "done"
          ? L("Sipariş hazırlandı", "Order marked done")
          : (st === "preparing" ? L("Sipariş hazırlanıyor", "Order marked preparing") : L("Sipariş iptal edildi", "Order cancelled"));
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
    var lang = App.getLang();
    if (state.modelsLoaded && state.modelsLang === lang) return;
    apiFetch("./api/models?lang=" + encodeURIComponent(lang)).then(function (data) {
      if (App.getLang() !== lang) return;
      state.modelsLoaded = true;
      state.modelsLang = lang;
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
        sub.textContent = t("aiStatusSafeMode");
        if (!state.aiHistory.length) {
          state.aiHistory.push({
            role: "model",
            isSafeModeWelcome: true,
            text: t("aiWelcomeSafe"),
            suggested_recipe: null
          });
          renderAiMessages();
        } else if (state.aiHistory.length === 1 && state.aiHistory[0].isSafeModeWelcome) {
          state.aiHistory[0].text = t("aiWelcomeSafe");
          renderAiMessages();
        }
      } else {
        sub.textContent = t("aiStatusReady", { n: models.length });
      }
    }).catch(function () {});
  }

  function closeAiFoodPicker() {
    var picker = document.getElementById("aiFoodPicker");
    var foodToggle = document.getElementById("btnAiFoodPairing");
    var wineToggle = document.getElementById("btnAiWinePairing");
    if (picker) picker.hidden = true;
    [foodToggle, wineToggle].forEach(function (toggle) {
      if (toggle) {
        toggle.classList.remove("active");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    state.aiFoodPickerMode = "cocktail";
  }

  function setAiBusy(busy) {
    state.aiBusy = Boolean(busy);
    var sendBtn = document.getElementById("btnAiSend");
    var input = document.getElementById("aiChatInput");
    var modelSel = document.getElementById("aiModelSelect");
    var photoBtn = document.getElementById("btnAiAttachImage");
    var foodBtn = document.getElementById("btnAiFoodPairing");
    var wineBtn = document.getElementById("btnAiWinePairing");
    var foodInp = document.getElementById("aiFoodCustomInput");
    var foodSend = document.getElementById("btnAiFoodCustomSend");
    if (sendBtn) {
      sendBtn.disabled = state.aiBusy;
      sendBtn.textContent = state.aiBusy ? "..." : t("aiSend");
    }
    if (input) input.disabled = state.aiBusy;
    if (modelSel) modelSel.disabled = state.aiBusy;
    if (photoBtn) photoBtn.disabled = state.aiBusy;
    if (foodBtn) foodBtn.disabled = state.aiBusy;
    if (wineBtn) wineBtn.disabled = state.aiBusy;
    if (foodInp) foodInp.disabled = state.aiBusy;
    if (foodSend) foodSend.disabled = state.aiBusy;
    document.querySelectorAll("[data-ai-chip], [data-ai-vision-mode], [data-ai-food]").forEach(function (btn) {
      btn.disabled = state.aiBusy;
    });
  }

  function clearAiImage() {
    state.aiImageData = null;
    state.aiImageMime = null;
    state.aiImagePreviewUrl = null;
    state.aiImageName = "";
    renderAiImagePreview();
  }

  function renderAiImagePreview() {
    var box = document.getElementById("aiImagePreview");
    if (!box) return;
    if (!state.aiImageData || !state.aiImagePreviewUrl) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    box.hidden = false;
    box.innerHTML =
      '<img class="ai-preview-thumb" src="' + esc(state.aiImagePreviewUrl) + '" alt="' + esc(L("Ekli fotoğraf", "Attached photo")) + '">' +
      '<div class="ai-preview-meta">' +
        '<strong>' + esc(state.aiImageName || L("Seçili fotoğraf", "Selected photo")) + "</strong>" +
        '<span class="inv-meta">' + esc(t("aiImageReady")) + "</span>" +
      "</div>" +
      '<button id="btnClearAiImage" class="btn btn-sm btn-icon" type="button" aria-label="' + esc(L("Fotoğrafı kaldır", "Remove photo")) + '">✕</button>';
    var rm = document.getElementById("btnClearAiImage");
    if (rm) rm.addEventListener("click", clearAiImage);
  }

  function compressImageFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error(L("Görsel okunamadı.", "Could not read image."))); };
      reader.onload = function (ev) {
        var dataUrl = String((ev.target && ev.target.result) || "");
        var img = new Image();
        img.onerror = function () {
          var parts = dataUrl.split(",");
          if (parts.length === 2) {
            resolve({ base64: parts[1], mimeType: file.type || "image/jpeg", previewUrl: dataUrl });
          } else {
            reject(new Error(L("Görsel işlenemedi.", "Could not process image.")));
          }
        };
        img.onload = function () {
          var maxDim = 1400;
          var w = img.naturalWidth || img.width || 1000;
          var h = img.naturalHeight || img.height || 1000;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          var canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var outUrl = canvas.toDataURL("image/jpeg", 0.85);
          var base64 = outUrl.split(",")[1] || "";
          resolve({ base64: base64, mimeType: "image/jpeg", previewUrl: outUrl });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function handleAiImageSelected(file) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast(L("Fotoğraf en fazla 10 MB olabilir.", "Image may be at most 10 MB."));
      return;
    }
    compressImageFile(file).then(function (res) {
      state.aiImageData = res.base64;
      state.aiImageMime = res.mimeType;
      state.aiImagePreviewUrl = res.previewUrl;
      state.aiImageName = file.name || L("fotoğraf.jpg", "photo.jpg");
      renderAiImagePreview();
      if (state.aiPendingVisionPrompt) {
        var inp = document.getElementById("aiChatInput");
        if (inp && !inp.value.trim()) {
          inp.value = state.aiPendingVisionPrompt;
        }
        state.aiPendingVisionPrompt = "";
      }
      var inputEl = document.getElementById("aiChatInput");
      if (inputEl) inputEl.focus();
    }).catch(function (e) {
      showToast((e && e.message) || L("Görsel eklenemedi.", "Could not attach image."));
    });
  }

  function triggerAiVisionMode(mode) {
    closeAiFoodPicker();
    var promptText = mode === "menu"
      ? t("aiVisionMenuPrompt")
      : (mode === "shelf" ? t("aiVisionShelfPrompt") : t("aiVisionNotebookPrompt"));
    var inputEl = document.getElementById("aiChatInput");
    if (inputEl) inputEl.value = promptText;
    if (state.aiImageData) {
      sendAiMessage(promptText);
    } else {
      state.aiPendingVisionPrompt = promptText;
      var fileInput = document.getElementById("aiImageInput");
      if (fileInput) fileInput.click();
    }
  }

  function openAiForShelfScan() {
    document.getElementById("aiDrawerOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
    loadAiModels();
    renderAiMessages();
    triggerAiVisionMode("shelf");
  }

  function openAiForRecipeAdaptation(recipe) {
    if (!recipe) return;
    state.activeRecipeId = recipe.id;
    document.getElementById("aiDrawerOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
    loadAiModels();
    renderAiMessages();
    var inp = document.getElementById("aiChatInput");
    if (inp) {
      inp.value = t("aiAdaptRecipePrompt", { name: App.recName(recipe) });
      inp.focus();
    }
  }

  function applySingleStockUpdate(upd) {
    if (!upd) return Promise.resolve();
    if (upd.inventory_id && !upd.is_new) {
      return apiFetch("./api/inventory/" + encodeURIComponent(upd.inventory_id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: upd.status || "Dolu" })
      });
    }
    return apiFetch("./api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ingredient_key: upd.ingredient_key || "diger",
        brand: upd.brand || "",
        name: upd.name || upd.brand || L("Yeni Şişe", "New Bottle"),
        category: upd.category || "Diğer",
        track_mode: "level",
        status: upd.status || "Dolu",
        abv: Number(upd.abv || 40)
      })
    });
  }

  function renderAiMessages() {
    var body = document.getElementById("aiChatBody");
    state.pendingAiRecipes = [];
    state.pendingAiShopping = [];
    state.pendingAiStockUpdates = [];
    if (!state.aiHistory.length && !state.aiBusy) {
      body.innerHTML = '<div class="empty-state">' + esc(t("aiWelcomeReady")) + "</div>";
      return;
    }
    var html = state.aiHistory.map(function (msg, idx) {
      var recipesList = [];
      if (Array.isArray(msg.suggested_recipes) && msg.suggested_recipes.length) {
        recipesList = msg.suggested_recipes;
      } else if (msg.suggested_recipe && msg.suggested_recipe.name) {
        recipesList = [msg.suggested_recipe];
      }
      var recHtml = recipesList.map(function (rec) {
        if (!rec || !rec.name) return "";
        var rIdx = state.pendingAiRecipes.push(rec) - 1;
        return (
          '<div class="ai-recipe-card">' +
            "<strong>" + esc(rec.name) + "</strong>" +
            '<div class="inv-meta">' + esc(rec.description || "") + "</div>" +
            '<button class="btn btn-primary btn-sm" style="margin-top:8px;" type="button" data-save-ai-recipe="' + rIdx + '">' + esc(t("aiSaveRecipeBtn")) + "</button>" +
          "</div>"
        );
      }).join("");
      var imgHtml = msg.image_preview
        ? '<div class="chat-msg-thumb-wrap"><img class="chat-msg-thumb" src="' + esc(msg.image_preview) + '" alt="' + esc(L("Gönderilen fotoğraf", "Sent photo")) + '"></div>'
        : "";
      var retryHtml = "";
      if (msg.isError && msg.retryText) {
        retryHtml =
          '<div style="margin-top:8px;">' +
            '<button class="btn btn-sm" type="button" data-retry-ai="' + idx + '">' + esc(L("Tekrar Dene", "Retry")) + "</button>" +
          "</div>";
      }
      var shopList = Array.isArray(msg.suggested_shopping) ? msg.suggested_shopping : [];
      var shopHtml = shopList.length
        ? '<div class="ai-cards-group">' +
            '<div class="inv-meta" style="font-weight:700;margin-bottom:4px;">' + esc(L("Önerilen Alışverişler", "Suggested Shopping")) + "</div>" +
            shopList.map(function (sh) {
              var sIdx = state.pendingAiShopping.push(sh) - 1;
              var inList = App.isInShoppingList && App.isInShoppingList(sh.ingredient_key || "", sh.name || "");
              return (
                '<div class="ai-shop-card">' +
                  '<div style="min-width:0;flex:1;">' +
                    "<strong>" + esc(sh.name) + "</strong>" +
                    (sh.category ? ' <span class="pill" style="font-size:0.68rem;padding:1px 6px;">' + esc(App.trCat(sh.category)) + "</span>" : "") +
                    (sh.reason ? '<div class="inv-meta">' + esc(sh.reason) + "</div>" : "") +
                  "</div>" +
                  '<button class="btn btn-primary btn-sm" type="button" data-ai-add-shop="' + sIdx + '" ' + (inList ? "disabled" : "") + ">" +
                    esc(inList ? t("barInList") : t("aiAddShopBtn")) +
                  "</button>" +
                "</div>"
              );
            }).join("") +
          "</div>"
        : "";
      var stockList = Array.isArray(msg.suggested_stock_updates) ? msg.suggested_stock_updates : [];
      var stockHtml = stockList.length
        ? (function () {
            var groupIdxs = [];
            var rows = stockList.map(function (st) {
              var stIdx = state.pendingAiStockUpdates.push(st) - 1;
              groupIdxs.push(stIdx);
              var label = st.brand && st.brand !== st.name ? (st.brand + " · " + st.name) : (st.name || st.brand);
              var stateBadge = st.is_new
                ? '<span class="pill pill-sub" style="font-size:0.66rem;padding:1px 6px;">' + esc(L("Yeni şişe", "New bottle")) + "</span>"
                : '<span class="pill" style="font-size:0.66rem;padding:1px 6px;">' + esc(L("Mevcut: ", "Current: ") + (st.current_status ? App.trStatus(st.current_status) : "-")) + "</span>";
              var segBtns = ["Dolu", "Yarım", "Dipte"].map(function (lv) {
                return '<button type="button" class="' + ((st.status || "Dolu") === lv ? "active" : "") + '" data-ai-stock-lvl="' + stIdx + '" data-lvl="' + lv + '">' + esc(App.trStatus(lv)) + "</button>";
              }).join("");
              return (
                '<div class="ai-stock-row">' +
                  '<div class="ai-stock-top">' +
                    '<div style="min-width:0;flex:1;"><strong>' + esc(label) + "</strong> " + stateBadge +
                      (st.note ? '<div class="inv-meta">' + esc(st.note) + "</div>" : "") +
                    "</div>" +
                    '<button class="btn btn-sm btn-primary" type="button" data-ai-apply-stock="' + stIdx + '">' + esc(t("btnApply")) + "</button>" +
                  "</div>" +
                  '<div class="ai-stock-seg">' + segBtns + "</div>" +
                "</div>"
              );
            }).join("");
            return (
              '<div class="ai-cards-group">' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;flex-wrap:wrap;">' +
                  '<span class="inv-meta" style="font-weight:700;">' + esc(L("Raf Taraması Sonuçları", "Shelf Scan Results")) + " (" + stockList.length + ")</span>" +
                  '<button class="btn btn-sm btn-primary" type="button" data-ai-apply-all-stock="' + groupIdxs.join(",") + '">' + esc(t("aiApplyStockBtn", { n: stockList.length })) + "</button>" +
                "</div>" +
                rows +
              "</div>"
            );
          })()
        : "";
      var metaHtml = msg.meta
        ? '<div class="inv-meta" style="margin-top:6px;">' + esc(msg.meta) + "</div>"
        : "";
      var cls = "chat-msg " + esc(msg.role) + (msg.isError ? " error" : "");
      return '<div class="' + cls + '">' + imgHtml + formatAiText(msg.text) + recHtml + shopHtml + stockHtml + retryHtml + metaHtml + "</div>";
    }).join("");

    if (state.aiBusy) {
      html += '<div class="chat-msg model chat-loading">' + esc(t("aiThinking")) + '<span class="typing-dots"><span>.</span><span>.</span><span>.</span></span></div>';
    }

    body.innerHTML = html;

    body.querySelectorAll("[data-save-ai-recipe]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-save-ai-recipe"));
        var rec = state.pendingAiRecipes[idx];
        if (!rec) return;
        btn.disabled = true;
        rec.source = "ai";
        apiFetch("./api/recipes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rec)
        }).then(function () {
          btn.textContent = t("aiRecipeSavedBtn");
          showToast(t("aiRecipeSavedToast", { name: rec.name }));
          return App.loadBootstrap();
        }).catch(function (e) {
          btn.disabled = false;
          showToast(e.message);
        });
      });
    });

    body.querySelectorAll("[data-ai-add-shop]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-ai-add-shop"));
        var sh = state.pendingAiShopping[idx];
        if (!sh) return;
        btn.disabled = true;
        App.addToShoppingList(sh.ingredient_key || "", sh.name || "", sh.category || "", sh.reason || "").then(function () {
          btn.textContent = t("barInList");
        }).catch(function () { btn.disabled = false; });
      });
    });

    body.querySelectorAll("[data-ai-stock-lvl]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-ai-stock-lvl"));
        var lv = btn.getAttribute("data-lvl") || "Dolu";
        var item = state.pendingAiStockUpdates[idx];
        if (!item) return;
        item.status = lv;
        body.querySelectorAll('[data-ai-stock-lvl="' + idx + '"]').forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
      });
    });

    body.querySelectorAll("[data-ai-apply-stock]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-ai-apply-stock"));
        var item = state.pendingAiStockUpdates[idx];
        if (!item) return;
        btn.disabled = true;
        applySingleStockUpdate(item).then(function () {
          btn.textContent = L("✓ Kaydedildi", "✓ Saved");
          showToast((item.brand || item.name) + ": " + App.trStatus(item.status));
          return App.loadBootstrap();
        }).catch(function (e) {
          btn.disabled = false;
          showToast(e.message);
        });
      });
    });

    body.querySelectorAll("[data-ai-apply-all-stock]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var rawIdxs = (btn.getAttribute("data-ai-apply-all-stock") || "").split(",").filter(Boolean).map(Number);
        if (!rawIdxs.length) return;
        btn.disabled = true;
        var chain = Promise.resolve();
        var applied = 0;
        rawIdxs.forEach(function (i) {
          var item = state.pendingAiStockUpdates[i];
          if (!item) return;
          chain = chain.then(function () {
            return applySingleStockUpdate(item).then(function () { applied += 1; });
          });
        });
        chain.then(function () {
          btn.textContent = L("✓ Tümü Uygulandı", "✓ All Applied");
          showToast(t("aiStockAppliedToast", { n: applied }));
          return App.loadBootstrap();
        }).catch(function (e) {
          btn.disabled = false;
          showToast(e.message);
        });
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
    var hasImage = Boolean(state.aiImageData);
    var msg = String(text || "").trim();
    if (!msg && !hasImage) return;
    if (!msg && hasImage) msg = L("Bu fotoğrafı analiz et.", "Analyze this photo.");
    closeAiFoodPicker();

    var imgPayload = hasImage ? {
      base64: state.aiImageData,
      mimeType: state.aiImageMime || "image/jpeg",
      previewUrl: state.aiImagePreviewUrl
    } : null;

    var priorHistory = state.aiHistory
      .filter(function (h) { return !h.isError && h.text; })
      .slice(-8)
      .map(function (h) { return { role: h.role, text: h.text }; });

    state.aiHistory.push({
      role: "user",
      text: msg,
      image_preview: imgPayload ? imgPayload.previewUrl : null
    });
    if (hasImage) clearAiImage();
    setAiBusy(true);
    renderAiMessages();

    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timeoutMs = imgPayload ? 70000 : 55000;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;

    var reqBody = {
      message: msg,
      model: document.getElementById("aiModelSelect").value || null,
      active_recipe_id: state.activeRecipeId,
      history: priorHistory,
      lang: App.getLang()
    };
    if (imgPayload) {
      reqBody.image_base64 = imgPayload.base64;
      reqBody.image_mime_type = imgPayload.mimeType;
    }

    var fetchOpts = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reqBody)
    };
    if (controller) fetchOpts.signal = controller.signal;

    apiFetch("./api/ai/chat", fetchOpts).then(function (res) {
      if (timer) clearTimeout(timer);
      setAiBusy(false);
      var metaStr = "";
      if (res.latency_ms != null) {
        var modelLabel = res.model || "";
        if (res.fallback_from) {
          modelLabel += " " + t("aiFallbackNote", { model: res.fallback_from });
        }
        metaStr = modelLabel + " · " + (res.latency_ms / 1000).toFixed(1) + " " + t("aiLatencySuffix");
      }
      var listRecs = Array.isArray(res.suggested_recipes) && res.suggested_recipes.length
        ? res.suggested_recipes
        : (res.suggested_recipe ? [res.suggested_recipe] : []);
      state.aiHistory.push({
        role: "model",
        text: res.reply || "",
        meta: metaStr,
        suggested_recipe: res.suggested_recipe || null,
        suggested_recipes: listRecs,
        suggested_shopping: Array.isArray(res.suggested_shopping) ? res.suggested_shopping : [],
        suggested_stock_updates: Array.isArray(res.suggested_stock_updates) ? res.suggested_stock_updates : []
      });
      renderAiMessages();
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      setAiBusy(false);
      var errText = e && e.name === "AbortError"
        ? L("Yanıt zaman aşımına uğradı. Lütfen tekrar deneyin.", "Request timed out. Please try again.")
        : L("Bağlantı kesildi (", "Connection lost (") + ((e && e.message) || L("Bilinmeyen hata", "Unknown error")) + L("). Tekrar deneyebilirsiniz.", "). You can retry.");
      state.aiHistory.push({
        role: "model",
        isError: true,
        retryText: msg,
        text: errText,
        suggested_recipe: null,
        suggested_recipes: []
      });
      renderAiMessages();
    });
  }


  App.openMenuModal = openMenuModal;
  App.updateOrdersBadge = updateOrdersBadge;
  App.fetchOrders = fetchOrders;
  App.renderOrdersPage = renderOrdersPage;
  App.loadAiModels = loadAiModels;
  App.closeAiFoodPicker = closeAiFoodPicker;
  App.setAiBusy = setAiBusy;
  App.clearAiImage = clearAiImage;
  App.handleAiImageSelected = handleAiImageSelected;
  App.triggerAiVisionMode = triggerAiVisionMode;
  App.openAiForShelfScan = openAiForShelfScan;
  App.openAiForRecipeAdaptation = openAiForRecipeAdaptation;
  App.renderAiMessages = renderAiMessages;
  App.sendAiMessage = sendAiMessage;
})(window.BarOS = window.BarOS || {});
