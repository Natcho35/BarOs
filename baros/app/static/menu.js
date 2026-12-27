/* BarOS — Guest Menu Frontend (Read-only + Optional Order Submission) */
(function () {
  "use strict";

  var state = {
    menu: null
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

  function renderMenu(data) {
    state.menu = data;
    document.getElementById("guestMenuTitle").textContent = data.title || "Bu Akşamın Menüsü";
    document.getElementById("guestMenuSubtitle").textContent = data.subtitle || "";

    var notice = document.getElementById("menuQueueNotice");
    if (!data.ordering_enabled) {
      notice.hidden = false;
      notice.textContent = "Bu akşam menü salt-okunur moddadır. Siparişinizi ev sahibine iletebilirsiniz.";
    } else if (data.orders_full) {
      notice.hidden = false;
      notice.textContent = "Barmen şu an biraz yoğun (" + data.active_order_count + " / " + data.max_active_orders + " aktif sipariş). Kısa süre sonra yeniden deneyebilirsiniz.";
    } else {
      notice.hidden = true;
    }

    var list = document.getElementById("guestMenuList");
    if (!data.items || !data.items.length) {
      list.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">Bu akşam için henüz kokteyl seçilmedi.</div>';
      return;
    }

    var html = data.items.map(function (item, idx) {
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
    }).join("");

    list.innerHTML = html;

    list.querySelectorAll("[data-order-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openOrderModal(btn.getAttribute("data-order-id"));
      });
    });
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
  bindEvents();
  loadMenu();
})();
