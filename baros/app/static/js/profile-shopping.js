/* BarOS — js/profile-shopping.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var addToShoppingList = App.addToShoppingList;
  var apiFetch = App.apiFetch;
  var compareTr = App.compareTr;
  var esc = App.esc;
  var getItemSection = App.getItemSection;
  var getLowStockItems = App.getLowStockItems;
  var isInShoppingList = App.isInShoppingList;
  var isItemStocked = App.isItemStocked;
  var showToast = App.showToast;
  var state = App.state;
  var updateOverlayScrollLock = App.updateOverlayScrollLock;
  var updateShoppingBadge = App.updateShoppingBadge;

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
    var topMadeList = recsAll.slice().filter(function (r) { return Number(r.made_count || 0) > 0; })
      .sort(function (a, b) {
        var diff = Number(b.made_count || 0) - Number(a.made_count || 0);
        return diff !== 0 ? diff : compareTr(a.name, b.name);
      }).slice(0, 5);
    var topMade = topMadeList[0] || null;
    var topRated = recsAll.slice().filter(function (r) { return Number(r.rating || 0) > 0; })
      .sort(function (a, b) {
        var diff = Number(b.rating || 0) - Number(a.rating || 0);
        return diff !== 0 ? diff : compareTr(a.name, b.name);
      })[0] || null;
    var topOrdered = recsAll.slice().filter(function (r) { return Number(r.order_count || 0) > 0; })
      .sort(function (a, b) { return Number(b.order_count || 0) - Number(a.order_count || 0); })[0] || null;

    var highlights = [];
    if (topMade) highlights.push('<span class="pill pill-sub">En Çok Hazırlanan: ' + esc(topMade.name) + " (" + topMade.made_count + "×)</span>");
    if (topRated) highlights.push('<span class="pill pill-ok">En Yüksek Puan: ' + esc(topRated.name) + " (" + topRated.rating + "★)</span>");
    if (topOrdered) highlights.push('<span class="pill">En Çok Sipariş: ' + esc(topOrdered.name) + " (" + topOrdered.order_count + "×)</span>");
    if (lowSpirits > 0) highlights.push('<span class="pill pill-warn">Dipte Şişe: ' + lowSpirits + "</span>");

    var topMadeHtml = topMadeList.length
      ? (function () {
          var maxMade = Number(topMadeList[0].made_count || 1);
          return '<div class="stat-bar-list">' + topMadeList.map(function (r) {
            var cnt = Number(r.made_count || 0);
            var pct = Math.max(8, Math.round((cnt / maxMade) * 100));
            return (
              '<button type="button" class="stat-bar-row" data-stat-recipe="' + esc(r.id) + '">' +
                '<span class="stat-bar-label">' + esc(r.name) + "</span>" +
                '<span class="stat-bar-track"><span class="stat-bar-fill" style="width:' + pct + '%;"></span></span>' +
                '<span class="stat-bar-val">' + cnt + "×</span>" +
              "</button>"
            );
          }).join("") + "</div>";
        })()
      : '<div class="inv-meta">Henüz hazırlama kaydı yok. Bir tarifte <strong>Hazırladım (+1)</strong> tuşunu kullandıkça burada sıralanır.</div>';

    var distTitle = totalMade > 0 ? "En Çok Kullanılan Baz İçkiler" : "Stoktaki İçki Dağılımı";
    var distCounts = {};
    if (totalMade > 0) {
      recsAll.forEach(function (r) {
        var cnt = Number(r.made_count || 0);
        if (cnt > 0) {
          var cat = r.category || "Diğer";
          distCounts[cat] = (distCounts[cat] || 0) + cnt;
        }
      });
    } else {
      invAll.forEach(function (it) {
        if (getItemSection(it) === "spirits" && isItemStocked(it)) {
          var cat = it.category || "Diğer";
          distCounts[cat] = (distCounts[cat] || 0) + 1;
        }
      });
    }
    var distEntries = Object.keys(distCounts).map(function (k) {
      return { label: k, count: distCounts[k] };
    }).sort(function (a, b) {
      var diff = b.count - a.count;
      return diff !== 0 ? diff : compareTr(a.label, b.label);
    }).slice(0, 5);
    var distHtml = distEntries.length
      ? (function () {
          var maxDist = distEntries[0].count || 1;
          var unitSuffix = totalMade > 0 ? "×" : " şişe";
          return '<div class="stat-bar-list">' + distEntries.map(function (d) {
            var pct = Math.max(8, Math.round((d.count / maxDist) * 100));
            return (
              '<div class="stat-bar-row stat-bar-row-static">' +
                '<span class="stat-bar-label">' + esc(d.label) + "</span>" +
                '<span class="stat-bar-track"><span class="stat-bar-fill stat-bar-fill-alt" style="width:' + pct + '%;"></span></span>' +
                '<span class="stat-bar-val">' + d.count + unitSuffix + "</span>" +
              "</div>"
            );
          }).join("") + "</div>";
        })()
      : '<div class="inv-meta">Stokta henüz alkollü şişe görünmüyor.</div>';

    var favList = recsAll.slice().filter(function (r) { return Number(r.rating || 0) >= 4; })
      .sort(function (a, b) {
        var diff = Number(b.rating || 0) - Number(a.rating || 0);
        return diff !== 0 ? diff : compareTr(a.name, b.name);
      }).slice(0, 6);
    var favHtml = favList.length
      ? '<div class="bar-fav-wrap"><div class="bar-stats-subhead">Favori Tarifler (4–5 ★)</div><div class="bar-fav-strip">' +
          favList.map(function (r) {
            return '<button type="button" class="chip" data-stat-recipe="' + esc(r.id) + '">' + esc(r.name) + ' <span style="color:var(--accent);font-weight:700;">' + r.rating + "★</span></button>";
          }).join("") +
        "</div></div>"
      : "";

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
        '<div class="bar-stats-breakdown">' +
          '<div class="bar-stats-col"><div class="bar-stats-subhead">En Çok Hazırlananlar (Top 5)</div>' + topMadeHtml + "</div>" +
          '<div class="bar-stats-col"><div class="bar-stats-subhead">' + esc(distTitle) + "</div>" + distHtml + "</div>" +
        "</div>" +
        favHtml +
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
        return App.loadBootstrap();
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

    box.querySelectorAll("[data-stat-recipe]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var rid = btn.getAttribute("data-stat-recipe");
        document.getElementById("profileModalOverlay").classList.add("hidden");
        updateOverlayScrollLock();
        App.openRecipeModal(rid);
      });
    });
  }

  function saveProfile(profileObj, msg) {
    return apiFetch("./api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profileObj)
    }).then(function () {
      showToast(msg);
      return App.loadBootstrap();
    }).then(function () {
      if (!document.getElementById("profileModalOverlay").classList.contains("hidden")) {
        renderProfileModal();
      }
    }).catch(function (e) { showToast(e.message); });
  }

  /* Shopping List Page */
  function renderShoppingPage() {
    updateShoppingBadge();
    var lowBtn = document.getElementById("btnAddLowStockShopping");
    if (lowBtn) {
      var lowCount = getLowStockItems().length;
      lowBtn.hidden = lowCount === 0;
      lowBtn.textContent = "Diptekileri Ekle (" + lowCount + ")";
    }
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
        }).then(function () { return App.loadBootstrap(); })
          .catch(function (e) { showToast(e.message); });
      });
    });

    body.querySelectorAll("[data-shop-del]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-shop-del");
        apiFetch("./api/shopping/" + encodeURIComponent(id), { method: "DELETE" })
          .then(function () { showToast("Listeden silindi"); return App.loadBootstrap(); })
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
            return App.loadBootstrap();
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


  App.openProfileModal = openProfileModal;
  App.renderProfileModal = renderProfileModal;
  App.bindProfileEvents = bindProfileEvents;
  App.saveProfile = saveProfile;
  App.renderShoppingPage = renderShoppingPage;
})(window.BarOS = window.BarOS || {});
