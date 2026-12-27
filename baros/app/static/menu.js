/* BarOS — Guest Menu Frontend (Editorial Sections, Filters, Live Order Tracking & Themes) */
(function () {
  "use strict";

  var ORDER_STORAGE_KEY = "baros_guest_orders";
  var ORDER_TTL_MS = 12 * 60 * 60 * 1000;

  var state = {
    menu: null,
    filter: "all",
    trackedOrders: [],
    pollTimer: null
  };

  var FILTER_DEFS = [
    { id: "all", label: "Tümü" },
    { id: "light", label: "Hafif" },
    { id: "eksi", label: "Ekşi" },
    { id: "tatli", label: "Tatlı" },
    { id: "anadolu", label: "Anadolu" },
    { id: "mocktail", label: "Alkolsüz" }
  ];

  var SECTION_DEFS = [
    { id: "fresh", title: "Ferah Başlangıçlar & Spritz" },
    { id: "signature", title: "Anadolu & İmza Seçkisi" },
    { id: "classic", title: "Klasikler & Sert" },
    { id: "mocktail", title: "Alkolsüz Seçkisi" }
  ];

  var STATUS_META = {
    pending: { label: "Sırada", cls: "pill-warn" },
    preparing: { label: "Hazırlanıyor", cls: "pill-sub" },
    done: { label: "Hazır! ✓", cls: "pill-ok" },
    cancelled: { label: "İptal", cls: "pill-danger" }
  };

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
    box.hidden = false;
    var rowsHtml = state.trackedOrders.map(function (o) {
      var meta = STATUS_META[o.status] || { label: o.status || "Sırada", cls: "pill-warn" };
      var timeStr = "";
      if (o.created_at) {
        try {
          timeStr = new Date(o.created_at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
        } catch (e) {}
      }
      return (
        '<div class="guest-tracker-row">' +
          '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
            '<strong>' + esc(o.recipe_name || "Kokteyl") + "</strong>" +
            (timeStr ? ' <span class="inv-meta">' + esc(timeStr) + "</span>" : "") +
          "</span>" +
          '<span class="pill ' + meta.cls + '">' + esc(meta.label) + "</span>" +
        "</div>"
      );
    }).join("");

    box.innerHTML =
      '<div class="guest-tracker-head">' +
        '<span>Siparişlerim (' + state.trackedOrders.length + ")</span>" +
        '<button id="btnClearTrackedOrders" class="btn btn-sm" type="button">Temizle</button>' +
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
    var visibleDefs = FILTER_DEFS.filter(function (f) {
      if (f.id === "all") return true;
      return items.some(function (it) { return matchesGuestFilter(it, f.id); });
    });
    if (visibleDefs.length < 2) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }
    if (!visibleDefs.some(function (f) { return f.id === state.filter; })) {
      state.filter = "all";
    }
    bar.hidden = false;
    bar.innerHTML = visibleDefs.map(function (f) {
      var active = state.filter === f.id;
      return (
        '<button type="button" class="chip btn-sm ' + (active ? "active" : "") + '" data-guest-filter="' + esc(f.id) + '" aria-pressed="' + (active ? "true" : "false") + '">' +
          esc(f.label) +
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
    var num = (idx + 1 < 10 ? "0" : "") + (idx + 1);
    var brands = Array.isArray(item.brand_summary) && item.brand_summary.length
      ? item.brand_summary.map(esc).join(" · ")
      : "";
    var tags = (item.tags || []).slice(0, 3).map(function (t) {
      return '<span class="pill">' + esc(t) + "</span>";
    }).join("");
    var warnings = (item.avoid_warnings || []).map(function (w) {
      return '<span class="pill pill-danger">⚠ ' + esc(w.label) + " (" + esc(w.ingredient_name) + ")</span>";
    }).join("");
    var abvVal = Number(item.estimated_abv || 0);
    var abvLabel = abvVal === 0 ? "Alkolsüz (%0)" : "~%" + abvVal.toFixed(abvVal % 1 === 0 ? 0 : 1) + " ABV";
    var orderBtn = data.ordering_enabled
      ? '<button class="btn btn-primary btn-sm" type="button" data-order-id="' + esc(item.id) + '" ' + (data.orders_full ? "disabled" : "") + ">Sipariş Ver</button>"
      : "";
    var extraMeta = [];
    if (item.garnish) extraMeta.push("Garnitür: " + esc(item.garnish));
    if (item.pairing) extraMeta.push(esc(item.pairing));

    return (
      '<article class="menu-entry">' +
        '<div class="menu-entry-art">' + window.BarOSVisuals.renderCocktailVisual(item) + "</div>" +
        '<div style="min-width:0;">' +
          '<div class="menu-entry-num">NO. ' + num + " · " + esc(item.category) + (item.style ? " · " + esc(item.style) : "") + "</div>" +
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
    return String((a && a.name) || "").localeCompare(String((b && b.name) || ""), "tr", { sensitivity: "base" });
  }

  function renderMenuItems(data) {
    renderFilterBar(data.items || []);
    var list = document.getElementById("guestMenuList");
    var allItems = (data.items || []).slice().sort(compareTrAlpha);
    if (!allItems.length) {
      list.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">Bu akşam için henüz kokteyl seçilmedi.</div>';
      return;
    }

    var filtered = allItems.filter(function (it) {
      return matchesGuestFilter(it, state.filter);
    });
    if (!filtered.length) {
      list.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">Bu filtreye uyan kokteyl bulunamadı.</div>';
      return;
    }

    var html = "";
    if (state.filter === "all") {
      var grouped = { fresh: [], signature: [], classic: [], mocktail: [] };
      filtered.forEach(function (it) {
        grouped[classifyMenuSection(it)].push(it);
      });
      var nonEmptySections = SECTION_DEFS.filter(function (sd) {
        return grouped[sd.id].length > 0;
      });
      if (nonEmptySections.length >= 2) {
        var counter = 0;
        nonEmptySections.forEach(function (sd) {
          grouped[sd.id].sort(compareTrAlpha);
          html += '<div class="menu-section-heading">' + esc(sd.title) + "</div>";
          grouped[sd.id].forEach(function (it) {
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
    var frame = document.getElementById("menuFrame");
    if (frame) {
      var rawTheme = String(data.theme_style || "speakeasy").toLowerCase();
      var themeStyle = VALID_MENU_THEMES[rawTheme] || "speakeasy";
      frame.setAttribute("data-menu-theme", themeStyle);
    }

    document.getElementById("guestMenuTitle").textContent = data.title || "Bu Akşamın Menüsü";
    document.getElementById("guestMenuSubtitle").textContent = data.subtitle || "";

    var notice = document.getElementById("menuQueueNotice");
    if (data.ordering_enabled && data.orders_full) {
      notice.hidden = false;
      notice.textContent = "Barmen şu an biraz yoğun (" + data.active_order_count + " / " + data.max_active_orders + " aktif sipariş). Kısa süre sonra yeniden deneyebilirsiniz.";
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
    fetch("./api/menu")
      .then(function (r) {
        if (!r.ok) throw new Error("Menü yüklenemedi");
        return r.json();
      })
      .then(renderMenu)
      .catch(function () {
        document.getElementById("guestMenuSubtitle").textContent = "Menü şu anda yüklenemiyor.";
      });
  }

  function bindEvents() {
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
      var recipeId = document.getElementById("orderRecipeId").value;
      var guestName = document.getElementById("orderGuestName").value.trim();
      var note = document.getElementById("orderNote").value.trim();
      if (!guestName) {
        showToast("Lütfen adınızı yazın.");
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
            showToast(res.body.detail || "Sipariş iletilemedi.");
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
          showToast("Siparişiniz barmene iletildi!");
          loadMenu();
        })
        .catch(function () {
          submitBtn.disabled = false;
          showToast("Bağlantı hatası, tekrar deneyin.");
        });
    });
  }

  initTheme();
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
