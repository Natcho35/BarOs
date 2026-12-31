/* BarOS — js/profile-shopping.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var QUICK_SETUP_SUBSTITUTIONS = App.QUICK_SETUP_SUBSTITUTIONS;
  var QUICK_SETUP_AVOIDS = App.QUICK_SETUP_AVOIDS;
  var addToShoppingList = App.addToShoppingList;
  var apiFetch = App.apiFetch;
  var compareTr = App.compareTr;
  var copyTextToClipboard = App.copyTextToClipboard;
  var esc = App.esc;
  var getItemSection = App.getItemSection;
  var getLowStockItems = App.getLowStockItems;
  var isInShoppingList = App.isInShoppingList;
  var isIngredientAdequatelyStocked = App.isIngredientAdequatelyStocked;
  var isInventoryHidden = App.isInventoryHidden;
  var isItemLowStock = App.isItemLowStock;
  var isItemStocked = App.isItemStocked;
  var isRecipeHidden = App.isRecipeHidden;
  var isSuggestionHidden = App.isSuggestionHidden;
  var itemDisplayTitle = App.itemDisplayTitle;
  var normalizeSearchText = App.normalizeSearchText;
  var normalizeSuggestionKey = App.normalizeSuggestionKey;
  var showToast = App.showToast;
  var state = App.state;
  var updateOverlayScrollLock = App.updateOverlayScrollLock;
  var updateShoppingBadge = App.updateShoppingBadge;

  var importMode = "merge";
  var pendingReplaceFile = null;
  var lastSafetyBackup = "";
  var serverBackups = [];
  var quarantineFiles = [];
  var backupsLoading = false;
  var backupsLoaded = false;
  var pendingBackupAction = null;
  var pendingClearQuarantine = false;

  function formatBytes(bytes) {
    var n = Number(bytes || 0);
    if (isNaN(n) || n < 0) n = 0;
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace(".", ",") + " KB";
    return (n / (1024 * 1024)).toFixed(2).replace(".", ",") + " MB";
  }

  function formatBackupDate(iso) {
    if (!iso) return "";
    var ms = Date.parse(iso);
    if (isNaN(ms)) return String(iso);
    try {
      return new Date(ms).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" });
    } catch (e) {
      return String(iso).slice(0, 16).replace("T", " ");
    }
  }

  function syncProfileAlertButton(qCount) {
    var btnProfile = document.getElementById("btnProfile");
    if (!btnProfile) return;
    btnProfile.classList.toggle("has-quarantine-alert", qCount > 0);
    btnProfile.title = qCount > 0
      ? ("Profil & Ayarlar — " + qCount + " karantina dosyası inceleme bekliyor")
      : "Profil, tema, veri aktarımı ve kurallar";
  }

  function loadServerBackups() {
    backupsLoading = true;
    return apiFetch("./api/profile/backups")
      .then(function (data) {
        serverBackups = Array.isArray(data && data.backups) ? data.backups : [];
        quarantineFiles = Array.isArray(data && data.quarantine) ? data.quarantine : [];
        backupsLoaded = true;
        var qCount = Number(data && data.quarantine_count != null ? data.quarantine_count : quarantineFiles.length);
        if (state.bootstrap) state.bootstrap.quarantine_count = qCount;
        syncProfileAlertButton(qCount);
      })
      .catch(function () {
        backupsLoaded = true;
      })
      .finally(function () {
        backupsLoading = false;
        var ov = document.getElementById("profileModalOverlay");
        if (ov && !ov.classList.contains("hidden")) {
          renderProfileModal();
        }
      });
  }

  /* Profile, Theme, Data Transfer & Rules Modal */
  function openProfileModal() {
    pendingReplaceFile = null;
    pendingBackupAction = null;
    pendingClearQuarantine = false;
    renderProfileModal();
    document.getElementById("profileModalOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
    loadServerBackups();
  }

  function renderProfileModal() {
    if (!state.bootstrap) return;
    var profile = state.bootstrap.profile || { owner_name: "Ev Barım", preferences_note: "", substitutions: [], avoid_rules: [], order_retention_days: 1 };
    var retentionDays = profile.order_retention_days != null ? Number(profile.order_retention_days) : 1;
    var sel = document.getElementById("themeSelect");
    if (sel) {
      var saved = "auto";
      try { saved = localStorage.getItem("baros_theme") || "auto"; } catch (e) {}
      sel.value = saved;
    }

    var existingSubList = profile.substitutions || [];
    var subsHtml = existingSubList.length
      ? existingSubList.map(function (sub) {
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
        }).join("")
      : '<div class="inv-meta">Henüz aktif ikame kuralı yok. Aşağıdaki önerilerden tek tıkla ekleyebilir veya kendiniz oluşturabilirsiniz.</div>';

    var availPresetSubs = QUICK_SETUP_SUBSTITUTIONS.filter(function (preset) {
      return !existingSubList.some(function (s) {
        return s.id === preset.id || (s.from_key === preset.from_key && s.to_key === preset.to_key);
      });
    });
    var subPresetsHtml = availPresetSubs.length
      ? '<div class="profile-preset-strip">' +
          '<span class="profile-preset-label">Önerilen İkameler (Tek Tıkla Ekle):</span>' +
          availPresetSubs.map(function (preset) {
            return '<button type="button" class="chip btn-sm" data-quick-add-sub="' + esc(preset.id) + '">+ ' + esc(preset.from_name) + " → " + esc(preset.to_name) + "</button>";
          }).join("") +
        "</div>"
      : "";

    var existingAvoidList = profile.avoid_rules || [];
    var avoidHtml = existingAvoidList.length
      ? existingAvoidList.map(function (rule) {
          return (
            '<div class="rule-item">' +
              '<div><span class="pill pill-danger">⚠ ' + esc(rule.label) + '</span> <strong>' + esc(rule.ingredient_key) + "</strong>" +
                (rule.reason ? '<div class="inv-meta">' + esc(rule.reason) + "</div>" : "") +
              "</div>" +
              '<button class="btn btn-sm btn-danger" type="button" data-del-avoid="' + esc(rule.id) + '">Sil</button>' +
            "</div>"
          );
        }).join("")
      : '<div class="inv-meta">Henüz kaçınılan malzeme uyarısı yok. Aşağıdaki önerilerden tek tıkla ekleyebilir veya kendiniz oluşturabilirsiniz.</div>';

    var availPresetAvoids = QUICK_SETUP_AVOIDS.filter(function (preset) {
      return !existingAvoidList.some(function (a) { return a.ingredient_key === preset.ingredient_key; });
    });
    var avoidPresetsHtml = availPresetAvoids.length
      ? '<div class="profile-preset-strip">' +
          '<span class="profile-preset-label">Sık Kaçınılanlar (Tek Tıkla Ekle):</span>' +
          availPresetAvoids.map(function (preset) {
            return '<button type="button" class="chip btn-sm" data-quick-add-avoid="' + esc(preset.ingredient_key) + '">+ ' + esc(preset.name) + "</button>";
          }).join("") +
        "</div>"
      : "";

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

    var lastBackupRaw = profile.last_backup_at || "";
    try {
      var localBackup = localStorage.getItem("baros_last_backup_at") || "";
      if (localBackup && (!lastBackupRaw || localBackup > lastBackupRaw)) lastBackupRaw = localBackup;
    } catch (e) {}
    var backupLabel = "Henüz yedek alınmadı";
    var backupCls = "pill-warn";
    if (lastBackupRaw) {
      var backupMs = Date.parse(lastBackupRaw);
      if (!isNaN(backupMs)) {
        var diffDays = Math.max(0, Math.floor((Date.now() - backupMs) / 86400000));
        backupLabel = diffDays === 0 ? "Son yedek: Bugün" : ("Son yedek: " + diffDays + " gün önce");
        backupCls = diffDays >= 30 ? "pill-warn" : "pill-ok";
      }
    }

    var importHint = importMode === "replace"
      ? "Tam Geri Yükle: Mevcut tarifler, listeler, menü şablonları ve fotoğraflar yedekteki hâline bire bir döner. İşlem öncesi otomatik güvenlik yedeği (backups/) alınır."
      : "Birleştir: Mevcut özel kayıtlar korunur; yedekteki envanter, tarif ve notlar üzerine eklenir.";

    var showReplaceConfirm = importMode === "replace" && Boolean(pendingReplaceFile);
    var confirmHtml = showReplaceConfirm
      ? '<div id="importReplaceConfirmBox" class="import-confirm-box" role="alert">' +
          '<div class="import-confirm-title">Tam Geri Yükleme Onayı</div>' +
          '<p class="inv-meta" style="margin:4px 0 8px;">Seçili dosya: <strong>' + esc(pendingReplaceFile.name) + '</strong>. Mevcut özel tarifler, alışveriş listesi, menü şablonları ve fotoğraflar bu yedekle değiştirilecek. Başlamadan önce mevcut verinin otomatik güvenlik yedeği <code>backups/</code> klasörüne alınır.</p>' +
          '<div class="import-confirm-actions">' +
            '<button id="btnCancelReplaceImport" class="btn btn-sm" type="button">Vazgeç</button>' +
            '<button id="btnConfirmReplaceImport" class="btn btn-sm btn-danger" type="button">Evet, Tam Geri Yükle</button>' +
          "</div>" +
        "</div>"
      : '<div id="importReplaceConfirmBox" class="import-confirm-box" hidden></div>';

    var safetyBackupNote = lastSafetyBackup
      ? '<div class="inv-meta" style="margin-top:6px;">Son güvenlik yedeği: <code>backups/' + esc(lastSafetyBackup) + "</code></div>"
      : "";

    var notif = (state.bootstrap && state.bootstrap.notifications) || {};
    var notifParts = [];
    if (notif.notify_service_configured) {
      notifParts.push(notif.supervisor_api_ready ? "HA Notify (hazır)" : "HA Notify (Supervisor token yok)");
    }
    if (notif.webhook_configured) notifParts.push("Webhook");
    var hasNotif = Boolean(notif.notify_service_configured || notif.webhook_configured);
    var notifHtml =
      '<div class="panel" style="margin-bottom:14px;">' +
        '<div class="panel-head" style="margin-bottom:0;">' +
          '<div>' +
            '<h3 class="panel-title">Home Assistant Sipariş Bildirimleri</h3>' +
            '<p class="panel-sub">' +
              (hasNotif
                ? ("Aktif kanallar: <strong>" + esc(notifParts.join(" · ")) + "</strong>. Yeni misafir siparişi geldiğinde bildirim gönderilir.")
                : 'Yapılandırılmadı. İsteğe bağlı olarak HA eklenti ayarlarından <code>order_notify_service</code> veya <code>order_webhook_url</code> girebilirsiniz.') +
            "</p>" +
          "</div>" +
          (hasNotif ? '<button id="btnTestNotification" class="btn btn-sm btn-primary" type="button">Test Bildirimi Gönder</button>' : '<span class="pill">Opsiyonel</span>') +
        "</div>" +
      "</div>";

    var retentionOpts = [
      { v: 1, label: "24 saat (Varsayılan)" },
      { v: 7, label: "7 gün" },
      { v: 14, label: "14 gün" },
      { v: 30, label: "30 gün" },
      { v: 0, label: "Sınırsız (Kapalı)" }
    ].map(function (opt) {
      return '<option value="' + opt.v + '"' + (retentionDays === opt.v ? " selected" : "") + ">" + esc(opt.label) + "</option>";
    }).join("");

    var quarantineHtml = "";
    if (quarantineFiles.length > 0) {
      var qChips = quarantineFiles.slice(0, 6).map(function (qf) {
        return '<code class="quarantine-file-chip">' + esc(qf.filename) + "</code>";
      }).join("");
      var qMore = quarantineFiles.length > 6
        ? '<span class="inv-meta">+' + (quarantineFiles.length - 6) + " dosya daha</span>"
        : "";
      var qConfirmHtml = pendingClearQuarantine
        ? '<div class="import-confirm-box" role="alert" style="margin-top:10px;">' +
            '<div class="import-confirm-title">Karantina Temizleme Onayı</div>' +
            '<p class="inv-meta" style="margin:4px 0 8px;"><code>quarantine/</code> klasöründeki ' + quarantineFiles.length + ' bozuk dosya kopyası kalıcı olarak silinecek.</p>' +
            '<div class="import-confirm-actions">' +
              '<button id="btnCancelClearQuarantine" class="btn btn-sm" type="button">Vazgeç</button>' +
              '<button id="btnConfirmClearQuarantine" class="btn btn-sm btn-danger" type="button">Evet, Temizle</button>' +
            "</div>" +
          "</div>"
        : "";
      quarantineHtml =
        '<div class="panel quarantine-alert-panel" role="alert">' +
          '<div class="panel-head" style="margin-bottom:0;">' +
            '<div style="min-width:0;flex:1;">' +
              '<h3 class="panel-title quarantine-alert-title">Karantina Uyarısı (' + quarantineFiles.length + " dosya)</h3>" +
              '<p class="panel-sub">Bozuk JSON veya şema hatası algılanan veri dosyaları <code>quarantine/</code> klasörüne taşındı ve varsa <code>.bak</code> kopyasından kurtarıldı. İnceledikten sonra güncel bir <code>.zip</code> yedeği alıp temizleyebilirsiniz.</p>' +
              '<div class="quarantine-file-list">' + qChips + qMore + "</div>" +
            "</div>" +
            (!pendingClearQuarantine
              ? '<button id="btnClearQuarantine" class="btn btn-sm btn-danger" type="button">Karantina Kayıtlarını Temizle</button>'
              : "") +
          "</div>" +
          qConfirmHtml +
        "</div>";
    }

    var backupConfirmHtml = "";
    if (pendingBackupAction && pendingBackupAction.filename) {
      var isRestore = pendingBackupAction.type === "restore";
      backupConfirmHtml =
        '<div id="serverBackupConfirmBox" class="import-confirm-box" role="alert">' +
          '<div class="import-confirm-title">' + (isRestore ? "Güvenlik Yedeğine Dönme Onayı" : "Güvenlik Yedeğini Silme Onayı") + "</div>" +
          '<p class="inv-meta" style="margin:4px 0 8px;">' +
            (isRestore
              ? ('<code>backups/' + esc(pendingBackupAction.filename) + '</code> geri yüklenecek. Mevcut verinin önce yeni bir güvenlik yedeği otomatik olarak alınır.')
              : ('<code>backups/' + esc(pendingBackupAction.filename) + '</code> kalıcı olarak silinecek.')) +
          "</p>" +
          '<div class="import-confirm-actions">' +
            '<button id="btnCancelBackupAction" class="btn btn-sm" type="button">Vazgeç</button>' +
            '<button id="btnConfirmBackupAction" class="btn btn-sm btn-danger" type="button">' + (isRestore ? "Evet, Geri Yükle" : "Evet, Sil") + "</button>" +
          "</div>" +
        "</div>";
    }

    var backupRowsHtml = "";
    if (backupsLoading && !backupsLoaded) {
      backupRowsHtml = '<div class="inv-meta">Sunucu güvenlik yedekleri yükleniyor...</div>';
    } else if (serverBackups.length === 0) {
      backupRowsHtml = '<div class="inv-meta">Henüz otomatik güvenlik yedeği yok. Her <strong>Tam Geri Yükle (replace)</strong> işleminden önce otomatik oluşturulur (en yeni 10 kopya tutulur).</div>';
    } else {
      backupRowsHtml = '<div class="server-backup-list">' + serverBackups.map(function (b) {
        var metaParts = [];
        if (b.created_at) metaParts.push(formatBackupDate(b.created_at));
        if (b.size_bytes != null) metaParts.push(formatBytes(b.size_bytes));
        return (
          '<div class="server-backup-row">' +
            '<div class="server-backup-info">' +
              '<code>' + esc(b.filename) + "</code>" +
              '<span class="inv-meta">' + esc(metaParts.join(" · ")) + "</span>" +
            "</div>" +
            '<div class="server-backup-actions">' +
              '<button class="btn btn-sm" type="button" data-backup-download="' + esc(b.filename) + '">İndir</button>' +
              '<button class="btn btn-sm" type="button" data-backup-restore="' + esc(b.filename) + '">Geri Yükle</button>' +
              '<button class="btn btn-sm btn-danger" type="button" data-backup-delete="' + esc(b.filename) + '">Sil</button>' +
            "</div>" +
          "</div>"
        );
      }).join("") + "</div>";
    }

    var serverBackupsHtml =
      '<div class="server-backups-box">' +
        '<div class="server-backups-head">' +
          '<div class="server-backups-title-row">' +
            '<span class="server-backups-title">Sunucu Güvenlik Yedekleri (<code>backups/</code>)</span>' +
            '<span class="pill">' + serverBackups.length + " / 10</span>" +
          "</div>" +
          '<span class="inv-meta">Her Tam Geri Yükle öncesi otomatik alınır</span>' +
        "</div>" +
        backupConfirmHtml +
        backupRowsHtml +
      "</div>";

    var box = document.getElementById("profileDynamicContent");
    box.innerHTML =
      quarantineHtml +
      statsHtml +
      '<div class="panel" style="margin-bottom:14px;">' +
        '<div class="panel-head">' +
          '<div>' +
            '<h3 class="panel-title">Profil &amp; Veri Aktarımı</h3>' +
            '<p class="panel-sub">Fotoğraflı tam yedek (.zip) veya yalnızca profil JSON dosyası indirin; eski v1.9.x JSON yedekleri de içe aktarılabilir.</p>' +
            '<div style="margin-top:6px;"><span id="backupStatusPill" class="pill ' + backupCls + '">' + esc(backupLabel) + "</span></div>" +
          "</div>" +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;">' +
            '<button id="btnExportZip" class="btn btn-sm btn-primary" type="button">Tam Yedek (.zip)</button>' +
            '<button id="btnExportProfile" class="btn btn-sm" type="button">JSON İndir</button>' +
          "</div>" +
        "</div>" +
        '<div class="import-controls-box">' +
          '<div class="import-mode-row">' +
            '<div class="seg-tabs" role="group" aria-label="İçe aktarma kipi">' +
              '<button type="button" data-import-mode="merge" class="' + (importMode === "merge" ? "active" : "") + '">Birleştir</button>' +
              '<button type="button" data-import-mode="replace" class="' + (importMode === "replace" ? "active" : "") + '">Tam Geri Yükle</button>' +
            "</div>" +
            '<label class="btn btn-sm" style="cursor:pointer;">Yedek Yükle (.zip / .json)<input id="inputImportProfile" type="file" accept=".zip,.json,application/zip,application/json" hidden></label>' +
          "</div>" +
          '<div id="importModeHint" class="import-mode-hint">' + esc(importHint) + "</div>" +
          confirmHtml +
          safetyBackupNote +
        "</div>" +
        serverBackupsHtml +
        '<form id="formOwnerProfile" class="form-grid" style="margin-top:12px;">' +
          '<label class="field"><span>Profil Adı</span><input id="ownerNameInput" type="text" maxlength="80" value="' + esc(profile.owner_name) + '"></label>' +
          '<label class="field"><span>Genel Tercih Notu</span><input id="ownerPrefInput" type="text" maxlength="600" value="' + esc(profile.preferences_note || "") + '"></label>' +
          '<label class="field"><span>Sipariş Geçmişi Saklama</span><select id="ownerOrderRetentionSelect">' + retentionOpts + "</select></label>" +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">Profili Kaydet</button></div>' +
        "</form>" +
      "</div>" +
      notifHtml +

      (function () {
        var hRec = (profile.hidden_recipe_ids || []).length;
        var hInv = (profile.hidden_inventory_ids || []).length;
        var hSug = (profile.hidden_suggestion_keys || []).length;
        var hTot = hRec + hInv + hSug;
        return (
          '<div class="panel" style="margin-bottom:14px;">' +
            '<div class="panel-head" style="margin-bottom:0;">' +
              '<div>' +
                '<h3 class="panel-title">Gizlenen Öğeler</h3>' +
                '<p class="panel-sub">' +
                  (hTot > 0
                    ? (hRec + " kokteyl · " + hInv + " bar ürünü · " + hSug + " alışveriş önerisi gizli")
                    : "Şu an gizlenmiş kokteyl, bar ürünü veya alışveriş önerisi yok.") +
                "</p>" +
              "</div>" +
              '<button id="btnProfileManageHidden" class="btn btn-sm" type="button">Gizlenenleri Yönet / Geri Getir' + (hTot > 0 ? " (" + hTot + ")" : "") + "</button>" +
            "</div>" +
          "</div>"
        );
      })() +

      (function () {
        var keyMap = {};
        invAll.forEach(function (it) {
          var k = String(it.ingredient_key || "").trim().toLowerCase();
          if (k && !keyMap[k]) keyMap[k] = it.name || k;
        });
        recsAll.forEach(function (r) {
          (r.ingredients || []).forEach(function (ing) {
            var k = String(ing.ingredient_key || "").trim().toLowerCase();
            if (k && !keyMap[k]) keyMap[k] = ing.name || k;
          });
        });
        var opts = Object.keys(keyMap).sort(compareTr).map(function (k) {
          return '<option value="' + esc(k) + '">' + esc(keyMap[k]) + "</option>";
        }).join("");
        return '<datalist id="barosKeyOptions">' + opts + "</datalist>";
      })() +

      '<div class="panel" style="margin-bottom:14px;">' +
        '<div class="panel-head"><div><h3 class="panel-title">Aktif İkame Kuralları</h3><p class="panel-sub">Eksik malzeme yerine elinizdeki alternatifi otomatik eşleştirir.</p></div></div>' +
        '<div class="rule-list">' + subsHtml + "</div>" +
        subPresetsHtml +
        '<form id="formAddSub" class="form-grid">' +
          '<label class="field"><span>Kaynak Anahtar</span><input name="from_key" list="barosKeyOptions" required placeholder="lime_suyu"></label>' +
          '<label class="field"><span>Kaynak Adı</span><input name="from_name" required placeholder="Lime Suyu"></label>' +
          '<label class="field"><span>Hedef Anahtar</span><input name="to_key" list="barosKeyOptions" required placeholder="limon_suyu"></label>' +
          '<label class="field"><span>Hedef Adı</span><input name="to_name" required placeholder="Limon"></label>' +
          '<label class="field"><span>Rozet Etiketi</span><input name="label" required placeholder="İkame: Limon"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">+ Kural Ekle</button></div>' +
        "</form>" +
      "</div>" +

      '<div class="panel" style="margin-bottom:0;">' +
        '<div class="panel-head"><div><h3 class="panel-title">Kaçınılan Malzeme Uyarıları</h3><p class="panel-sub">Tarifleri gizlemez; konuklar isteyebileceği için kartlarda uyarı rozeti çıkarır.</p></div></div>' +
        '<div class="rule-list">' + avoidHtml + "</div>" +
        avoidPresetsHtml +
        '<form id="formAddAvoid" class="form-grid">' +
          '<label class="field"><span>Malzeme Anahtarı</span><input name="ingredient_key" list="barosKeyOptions" required placeholder="campari"></label>' +
          '<label class="field"><span>Uyarı Etiketi</span><input name="label" required placeholder="Ev sahibi sevmiyor"></label>' +
          '<label class="field"><span>Sebep (opsiyonel)</span><input name="reason" placeholder="Yoğun bitter tadı tercih edilmiyor"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit">+ Uyarı Ekle</button></div>' +
        "</form>" +
      "</div>";

    bindProfileEvents(box);
  }

  function downloadBackup(url, filename, toastMsg) {
    return fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        var expAt = r.headers.get("X-BarOS-Exported-At") || new Date().toISOString();
        return r.blob().then(function (blob) { return { blob: blob, expAt: expAt }; });
      })
      .then(function (res) {
        var objUrl = URL.createObjectURL(res.blob);
        var a = document.createElement("a");
        a.href = objUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objUrl);
        if (state.bootstrap && state.bootstrap.profile) {
          state.bootstrap.profile.last_backup_at = res.expAt;
        }
        try { localStorage.setItem("baros_last_backup_at", res.expAt); } catch (e) {}
        var bp = document.getElementById("backupStatusPill");
        if (bp) {
          bp.className = "pill pill-ok";
          bp.textContent = "Son yedek: Bugün";
        }
        showToast(toastMsg);
      })
      .catch(function () { showToast("Dışa aktarma başarısız"); });
  }

  function performProfileImport(file, mode) {
    var fd = new FormData();
    fd.append("file", file);
    return apiFetch("./api/profile/import?mode=" + encodeURIComponent(mode), {
      method: "POST",
      body: fd
    }).then(function (res) {
      pendingReplaceFile = null;
      if (res.backup_file) lastSafetyBackup = res.backup_file;
      var parts = [res.inventory_count + " ürün"];
      if (Number(res.images_restored_count || 0) > 0) {
        parts.push(res.images_restored_count + " fotoğraf");
      }
      var msg = (mode === "replace" ? "Tam geri yükleme tamamlandı (" : "Profil içe aktarıldı (") + parts.join(", ") + ")";
      if (res.backup_file) msg += " · Güvenlik yedeği: " + res.backup_file;
      showToast(msg);
      return App.loadBootstrap();
    }).then(function () {
      if (mode === "replace") {
        return loadServerBackups();
      }
      if (!document.getElementById("profileModalOverlay").classList.contains("hidden")) {
        renderProfileModal();
      }
      return undefined;
    }).catch(function (e) {
      showToast("İçe aktarma hatası: " + e.message);
    });
  }

  function downloadServerBackup(filename) {
    return fetch("./api/profile/backups/" + encodeURIComponent(filename))
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.blob();
      })
      .then(function (blob) {
        var objUrl = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = objUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objUrl);
        showToast("Güvenlik yedeği indirildi: " + filename);
      })
      .catch(function () {
        showToast("Güvenlik yedeği indirilemedi");
      });
  }

  function bindProfileEvents(box) {
    document.getElementById("formOwnerProfile").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var retEl = document.getElementById("ownerOrderRetentionSelect");
      var retVal = retEl ? Number(retEl.value) : 1;
      var p = Object.assign({}, state.bootstrap.profile, {
        owner_name: document.getElementById("ownerNameInput").value.trim() || "Ev Barım",
        preferences_note: document.getElementById("ownerPrefInput").value.trim(),
        order_retention_days: isNaN(retVal) ? 1 : retVal
      });
      saveProfile(p, "Profil kaydedildi");
    });

    var expZipBtn = document.getElementById("btnExportZip");
    if (expZipBtn) {
      expZipBtn.addEventListener("click", function () {
        downloadBackup("./api/profile/export?format=zip", "baros-backup.zip", "Tam yedek (.zip) indirildi");
      });
    }

    document.getElementById("btnExportProfile").addEventListener("click", function () {
      downloadBackup("./api/profile/export?format=json", "baros-profile.json", "Profil JSON indirildi");
    });

    box.querySelectorAll("[data-import-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextMode = btn.getAttribute("data-import-mode") === "replace" ? "replace" : "merge";
        if (importMode !== nextMode) {
          importMode = nextMode;
          pendingReplaceFile = null;
          renderProfileModal();
        }
      });
    });

    var cancelReplaceBtn = document.getElementById("btnCancelReplaceImport");
    if (cancelReplaceBtn) {
      cancelReplaceBtn.addEventListener("click", function () {
        pendingReplaceFile = null;
        renderProfileModal();
      });
    }

    var confirmReplaceBtn = document.getElementById("btnConfirmReplaceImport");
    if (confirmReplaceBtn) {
      confirmReplaceBtn.addEventListener("click", function () {
        if (!pendingReplaceFile) return;
        var fileToImport = pendingReplaceFile;
        confirmReplaceBtn.disabled = true;
        performProfileImport(fileToImport, "replace").finally(function () {
          confirmReplaceBtn.disabled = false;
        });
      });
    }

    box.querySelectorAll("[data-backup-download]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var fn = btn.getAttribute("data-backup-download");
        if (fn) downloadServerBackup(fn);
      });
    });

    box.querySelectorAll("[data-backup-restore]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var fn = btn.getAttribute("data-backup-restore");
        if (!fn) return;
        pendingClearQuarantine = false;
        pendingReplaceFile = null;
        pendingBackupAction = { type: "restore", filename: fn };
        renderProfileModal();
      });
    });

    box.querySelectorAll("[data-backup-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var fn = btn.getAttribute("data-backup-delete");
        if (!fn) return;
        pendingClearQuarantine = false;
        pendingReplaceFile = null;
        pendingBackupAction = { type: "delete", filename: fn };
        renderProfileModal();
      });
    });

    var cancelBackupActionBtn = document.getElementById("btnCancelBackupAction");
    if (cancelBackupActionBtn) {
      cancelBackupActionBtn.addEventListener("click", function () {
        pendingBackupAction = null;
        renderProfileModal();
      });
    }

    var confirmBackupActionBtn = document.getElementById("btnConfirmBackupAction");
    if (confirmBackupActionBtn) {
      confirmBackupActionBtn.addEventListener("click", function () {
        if (!pendingBackupAction || !pendingBackupAction.filename) return;
        var action = pendingBackupAction;
        confirmBackupActionBtn.disabled = true;
        if (action.type === "restore") {
          apiFetch("./api/profile/backups/" + encodeURIComponent(action.filename) + "/restore", {
            method: "POST"
          }).then(function (res) {
            pendingBackupAction = null;
            if (res && res.backup_file) lastSafetyBackup = res.backup_file;
            var msg = "Güvenlik yedeğine dönüldü";
            if (res && res.backup_file) msg += " (önceki durum yedeklendi)";
            showToast(msg);
            return App.loadBootstrap();
          }).then(function () {
            return loadServerBackups();
          }).catch(function (e) {
            showToast("Geri yükleme hatası: " + e.message);
          }).finally(function () {
            confirmBackupActionBtn.disabled = false;
          });
        } else {
          apiFetch("./api/profile/backups/" + encodeURIComponent(action.filename), {
            method: "DELETE"
          }).then(function () {
            pendingBackupAction = null;
            showToast("Güvenlik yedeği silindi: " + action.filename);
            return loadServerBackups();
          }).catch(function (e) {
            showToast("Silme hatası: " + e.message);
          }).finally(function () {
            confirmBackupActionBtn.disabled = false;
          });
        }
      });
    }

    var clearQBtn = document.getElementById("btnClearQuarantine");
    if (clearQBtn) {
      clearQBtn.addEventListener("click", function () {
        pendingBackupAction = null;
        pendingReplaceFile = null;
        pendingClearQuarantine = true;
        renderProfileModal();
      });
    }

    var cancelQBtn = document.getElementById("btnCancelClearQuarantine");
    if (cancelQBtn) {
      cancelQBtn.addEventListener("click", function () {
        pendingClearQuarantine = false;
        renderProfileModal();
      });
    }

    var confirmQBtn = document.getElementById("btnConfirmClearQuarantine");
    if (confirmQBtn) {
      confirmQBtn.addEventListener("click", function () {
        confirmQBtn.disabled = true;
        apiFetch("./api/profile/quarantine/clear", { method: "POST" })
          .then(function (res) {
            pendingClearQuarantine = false;
            quarantineFiles = [];
            if (state.bootstrap) state.bootstrap.quarantine_count = 0;
            syncProfileAlertButton(0);
            showToast("Karantina temizlendi (" + Number((res && res.cleared) || 0) + " dosya)");
            return App.loadBootstrap();
          })
          .then(function () {
            return loadServerBackups();
          })
          .catch(function (e) {
            showToast("Karantina temizlenemedi: " + e.message);
          })
          .finally(function () {
            confirmQBtn.disabled = false;
          });
      });
    }

    var testNotifBtn = document.getElementById("btnTestNotification");
    if (testNotifBtn) {
      testNotifBtn.addEventListener("click", function () {
        testNotifBtn.disabled = true;
        apiFetch("./api/notifications/test", { method: "POST" })
          .then(function (res) {
            if (res.ok) {
              showToast("Test bildirimi gönderildi!");
            } else {
              var fails = (res.channels || []).filter(function (c) { return !c.ok; }).map(function (c) { return c.channel + ": " + c.detail; }).join(", ");
              showToast("Bildirim hatası: " + (fails || "bilinmiyor"));
            }
          })
          .catch(function (e) { showToast(e.message); })
          .finally(function () { testNotifBtn.disabled = false; });
      });
    }

    document.getElementById("inputImportProfile").addEventListener("change", function (ev) {
      var file = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (!file) return;
      if (importMode === "replace") {
        pendingReplaceFile = file;
        renderProfileModal();
        return;
      }
      performProfileImport(file, "merge");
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

    var normKey = function (raw) {
      return normalizeSearchText(String(raw || "")).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    };

    document.getElementById("formAddSub").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var fd = new FormData(ev.target);
      var fromKey = normKey(fd.get("from_key"));
      var toKey = normKey(fd.get("to_key"));
      if (!fromKey || !toKey) return;
      var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
      p.substitutions.push({
        id: "sub-" + Date.now(),
        from_key: fromKey,
        from_name: String(fd.get("from_name")).trim(),
        to_key: toKey,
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
      var ingKey = normKey(fd.get("ingredient_key"));
      if (!ingKey) return;
      var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
      p.avoid_rules = p.avoid_rules || [];
      p.avoid_rules.push({
        id: "avoid-" + Date.now(),
        ingredient_key: ingKey,
        label: String(fd.get("label")).trim(),
        reason: String(fd.get("reason") || "").trim()
      });
      saveProfile(p, "Uyarı kuralı eklendi");
    });

    box.querySelectorAll("[data-quick-add-sub]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var sid = btn.getAttribute("data-quick-add-sub");
        var preset = QUICK_SETUP_SUBSTITUTIONS.find(function (s) { return s.id === sid; });
        if (!preset) return;
        var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
        p.substitutions = Array.isArray(p.substitutions) ? p.substitutions : [];
        var exists = p.substitutions.some(function (s) {
          return s.id === preset.id || (s.from_key === preset.from_key && s.to_key === preset.to_key);
        });
        if (!exists) {
          p.substitutions.push(Object.assign({ enabled: true }, preset));
          saveProfile(p, "İkame kuralı eklendi");
        }
      });
    });

    box.querySelectorAll("[data-quick-add-avoid]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-quick-add-avoid");
        var preset = QUICK_SETUP_AVOIDS.find(function (a) { return a.ingredient_key === key; });
        if (!preset) return;
        var p = JSON.parse(JSON.stringify(state.bootstrap.profile));
        p.avoid_rules = Array.isArray(p.avoid_rules) ? p.avoid_rules : [];
        var exists = p.avoid_rules.some(function (a) { return a.ingredient_key === preset.ingredient_key; });
        if (!exists) {
          var labelBase = (p.owner_name && p.owner_name !== "Ev Barım")
            ? (p.owner_name + " sevmiyor")
            : "Ev sahibi sevmiyor";
          p.avoid_rules.push({
            id: "avoid-" + preset.ingredient_key + "-" + Date.now(),
            ingredient_key: preset.ingredient_key,
            label: labelBase,
            reason: preset.reason || ""
          });
          saveProfile(p, "Uyarı kuralı eklendi");
        }
      });
    });

    var manageHiddenBtn = document.getElementById("btnProfileManageHidden");
    if (manageHiddenBtn) {
      manageHiddenBtn.addEventListener("click", function () {
        document.getElementById("profileModalOverlay").classList.add("hidden");
        openHiddenItemsModal("recipes");
      });
    }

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

  /* Unified Hide / Restore Helpers & Modal */
  function hideRecipe(recipeId) {
    if (!state.bootstrap || !recipeId) return Promise.resolve();
    var p = JSON.parse(JSON.stringify(state.bootstrap.profile || {}));
    p.hidden_recipe_ids = Array.isArray(p.hidden_recipe_ids) ? p.hidden_recipe_ids.slice() : [];
    if (p.hidden_recipe_ids.indexOf(recipeId) === -1) {
      p.hidden_recipe_ids.push(recipeId);
    }
    return saveProfile(p, "Tarif gizlendi. Gizlenenler'den geri getirebilirsiniz.");
  }

  function hideInventoryItem(itemId) {
    if (!state.bootstrap || !itemId) return Promise.resolve();
    var p = JSON.parse(JSON.stringify(state.bootstrap.profile || {}));
    p.hidden_inventory_ids = Array.isArray(p.hidden_inventory_ids) ? p.hidden_inventory_ids.slice() : [];
    if (p.hidden_inventory_ids.indexOf(itemId) === -1) {
      p.hidden_inventory_ids.push(itemId);
    }
    return saveProfile(p, "Ürün Barım'dan gizlendi. Gizlenenler'den geri getirebilirsiniz.");
  }

  function hideSuggestion(sugKey) {
    var k = String(sugKey || "").trim().toLowerCase();
    if (!state.bootstrap || !k) return Promise.resolve();
    var p = JSON.parse(JSON.stringify(state.bootstrap.profile || {}));
    p.hidden_suggestion_keys = Array.isArray(p.hidden_suggestion_keys) ? p.hidden_suggestion_keys.slice() : [];
    if (p.hidden_suggestion_keys.indexOf(k) === -1) {
      p.hidden_suggestion_keys.push(k);
    }
    return saveProfile(p, "Öneri gizlendi. Gizlenenler'den geri getirebilirsiniz.");
  }

  function resolveHiddenSuggestionMeta(sugKey) {
    var k = String(sugKey || "").trim().toLowerCase();
    var curated = (state.bootstrap && state.bootstrap.knowledge && state.bootstrap.knowledge.shopping_suggestions) || [];
    for (var i = 0; i < curated.length; i++) {
      var c = curated[i];
      if (c && typeof c === "object") {
        var ck = normalizeSuggestionKey(c.ingredient_key, c.name);
        if (ck === k) {
          return { title: c.name || k, sub: c.category || "BarOS Seçkisi" };
        }
      }
    }
    var custom = (state.bootstrap && state.bootstrap.profile && state.bootstrap.profile.custom_shopping_suggestions) || [];
    for (var j = 0; j < custom.length; j++) {
      var cu = custom[j];
      if (normalizeSuggestionKey(cu.ingredient_key, cu.name) === k) {
        return { title: cu.name || k, sub: "Özel Öneri" };
      }
    }
    var oneMiss = (state.bootstrap && state.bootstrap.one_missing) || [];
    for (var m = 0; m < oneMiss.length; m++) {
      if (String(oneMiss[m].ingredient_key || "").toLowerCase() === k) {
        return { title: oneMiss[m].ingredient_name || k, sub: "1 Eksik Analizi" };
      }
    }
    var inv = (state.bootstrap && state.bootstrap.inventory) || [];
    for (var n = 0; n < inv.length; n++) {
      if (String(inv[n].ingredient_key || "").toLowerCase() === k) {
        return { title: itemDisplayTitle(inv[n]), sub: inv[n].category || "Bar Ürünü" };
      }
    }
    var cleanLabel = k.indexOf("name:") === 0 ? k.slice(5) : k.replace(/_/g, " ");
    return { title: cleanLabel, sub: "Gizlenen Öneri" };
  }

  function openHiddenItemsModal(tab) {
    if (tab === "recipes" || tab === "inventory" || tab === "suggestions") {
      state.hiddenModalTab = tab;
    } else if (!state.hiddenModalTab) {
      state.hiddenModalTab = "recipes";
    }
    renderHiddenItemsModal("");
    document.getElementById("hiddenItemsOverlay").classList.remove("hidden");
    updateOverlayScrollLock();
  }

  function restoreHiddenIds(tab, idsToRestore) {
    if (!state.bootstrap || !idsToRestore || !idsToRestore.length) return Promise.resolve();
    var p = JSON.parse(JSON.stringify(state.bootstrap.profile || {}));
    var removeSet = {};
    idsToRestore.forEach(function (id) { removeSet[String(id)] = true; });
    if (tab === "recipes") {
      p.hidden_recipe_ids = (p.hidden_recipe_ids || []).filter(function (id) { return !removeSet[String(id)]; });
    } else if (tab === "inventory") {
      p.hidden_inventory_ids = (p.hidden_inventory_ids || []).filter(function (id) { return !removeSet[String(id)]; });
    } else {
      p.hidden_suggestion_keys = (p.hidden_suggestion_keys || []).filter(function (id) { return !removeSet[String(id)]; });
    }
    return saveProfile(p, idsToRestore.length + " öğe geri getirildi").then(function () {
      if (!document.getElementById("hiddenItemsOverlay").classList.contains("hidden")) {
        var si = document.getElementById("hiddenSearchInput");
        renderHiddenItemsModal(si ? si.value : "");
      }
    });
  }

  function renderHiddenItemsModal(queryText) {
    var body = document.getElementById("hiddenItemsBody");
    if (!body || !state.bootstrap) return;
    var prof = state.bootstrap.profile || {};
    var hRecIds = prof.hidden_recipe_ids || [];
    var hInvIds = prof.hidden_inventory_ids || [];
    var hSugKeys = prof.hidden_suggestion_keys || [];
    var tab = state.hiddenModalTab || "recipes";
    var q = normalizeSearchText(String(queryText || "").trim());

    var recipesById = {};
    (state.bootstrap.recipes || []).forEach(function (r) { recipesById[r.id] = r; });
    var invById = {};
    (state.bootstrap.inventory || []).forEach(function (it) { invById[it.id] = it; });

    var entries = [];
    if (tab === "recipes") {
      entries = hRecIds.map(function (id) {
        var r = recipesById[id];
        return {
          id: id,
          title: r ? r.name : id,
          sub: r ? (r.category + " · " + (r.style || "Klasik")) : "Tarif"
        };
      });
    } else if (tab === "inventory") {
      entries = hInvIds.map(function (id) {
        var it = invById[id];
        return {
          id: id,
          title: it ? itemDisplayTitle(it) : id,
          sub: it ? (it.category + (it.track_mode !== "count" ? " · %" + it.abv + " ABV" : "")) : "Bar Ürünü"
        };
      });
    } else {
      entries = hSugKeys.map(function (k) {
        var m = resolveHiddenSuggestionMeta(k);
        return { id: k, title: m.title, sub: m.sub };
      });
    }
    entries.sort(function (a, b) { return compareTr(a.title, b.title); });
    var visible = q
      ? entries.filter(function (e) { return normalizeSearchText(e.title + " " + e.sub).indexOf(q) !== -1; })
      : entries;

    var tabBtns = [
      { id: "recipes", label: "Kokteyller (" + hRecIds.length + ")" },
      { id: "inventory", label: "Barım (" + hInvIds.length + ")" },
      { id: "suggestions", label: "Öneriler (" + hSugKeys.length + ")" }
    ].map(function (t) {
      return '<button type="button" class="' + (tab === t.id ? "active" : "") + '" data-hidden-tab="' + t.id + '">' + esc(t.label) + "</button>";
    }).join("");

    var rowsHtml = visible.length
      ? visible.map(function (e) {
          return (
            '<div class="hidden-item-row">' +
              '<label class="hidden-item-label">' +
                '<input type="checkbox" class="hidden-restore-cb" value="' + esc(e.id) + '">' +
                '<span style="min-width:0;">' +
                  '<div style="font-weight:650;font-size:0.9rem;">' + esc(e.title) + "</div>" +
                  '<div class="inv-meta">' + esc(e.sub) + "</div>" +
                "</span>" +
              "</label>" +
              '<button class="btn btn-sm" type="button" data-restore-one="' + esc(e.id) + '">Geri Getir</button>' +
            "</div>"
          );
        }).join("")
      : '<div class="empty-state" style="padding:18px;">' + (entries.length ? "Aramaya uyan gizli öğe bulunamadı." : "Bu sekmede gizlenmiş öğe yok.") + "</div>";

    body.innerHTML =
      '<div class="seg-tabs hidden-modal-tabs" role="tablist">' + tabBtns + "</div>" +
      '<input id="hiddenSearchInput" class="search-input" style="padding-left:12px;margin:10px 0;" type="search" placeholder="Gizlenenler içinde ara..." value="' + esc(queryText || "") + '">' +
      '<div class="hidden-items-list">' + rowsHtml + "</div>" +
      '<div class="hidden-modal-foot">' +
        '<button id="btnRestoreSelected" class="btn btn-primary btn-sm" type="button" disabled>Seçilenleri Geri Getir (0)</button>' +
        '<button id="btnRestoreAllTab" class="btn btn-sm" type="button"' + (entries.length ? "" : " disabled") + ">Bu Sekmedekilerin Tümünü Geri Getir</button>" +
      "</div>";

    body.querySelectorAll("[data-hidden-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.hiddenModalTab = btn.getAttribute("data-hidden-tab");
        renderHiddenItemsModal("");
      });
    });

    var searchEl = document.getElementById("hiddenSearchInput");
    if (searchEl) {
      searchEl.addEventListener("input", function () {
        renderHiddenItemsModal(searchEl.value);
      });
      if (queryText) {
        searchEl.focus();
        try { searchEl.setSelectionRange(searchEl.value.length, searchEl.value.length); } catch (e) {}
      }
    }

    var selBtn = document.getElementById("btnRestoreSelected");
    function updateSelCount() {
      var checked = body.querySelectorAll(".hidden-restore-cb:checked").length;
      if (selBtn) {
        selBtn.disabled = checked === 0;
        selBtn.textContent = "Seçilenleri Geri Getir (" + checked + ")";
      }
    }
    body.querySelectorAll(".hidden-restore-cb").forEach(function (cb) {
      cb.addEventListener("change", updateSelCount);
    });

    if (selBtn) {
      selBtn.addEventListener("click", function () {
        var picked = [];
        body.querySelectorAll(".hidden-restore-cb:checked").forEach(function (cb) {
          picked.push(cb.value);
        });
        restoreHiddenIds(tab, picked);
      });
    }

    var allBtn = document.getElementById("btnRestoreAllTab");
    if (allBtn) {
      allBtn.addEventListener("click", function () {
        restoreHiddenIds(tab, entries.map(function (e) { return e.id; }));
      });
    }

    body.querySelectorAll("[data-restore-one]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        restoreHiddenIds(tab, [btn.getAttribute("data-restore-one")]);
      });
    });
  }

  /* Copy Shopping List */
  function getShoppingBroadGroup(cat) {
    var c = String(cat || "").trim();
    if (!c) return "Diğer";
    var spiritCats = ["Votka", "Cin", "Tekila", "Rom", "Viski", "Likör & Aperatif", "Şarap (Kırmızı)", "Şarap (Beyaz)", "Şarap (Pembe / Roze)", "Köpüklü & Vermut", "Bitterler", "Rakı", "Bira"];
    var bevCats = ["Meyve Suyu", "Gazoz", "Tonik", "Maden Suyu", "Soda", "Kola & Enerji", "Şurup", "Kahve & Çay", "Su / Buz"];
    var freshCats = ["Meyve", "Sebze", "Ot", "Baharat", "Sos & Süt Ürünleri"];
    if (spiritCats.indexOf(c) !== -1) return "İçkiler";
    if (bevCats.indexOf(c) !== -1) return "İçecekler & Mikserler";
    if (freshCats.indexOf(c) !== -1) return "Taze Malzeme & Diğer";
    return "Diğer";
  }

  function copyShoppingList() {
    var items = (state.shopping || []).filter(function (s) { return !s.checked; });
    if (!items.length) {
      showToast("Kopyalanacak bekleyen ürün yok");
      return;
    }
    var groupOrder = ["İçkiler", "İçecekler & Mikserler", "Taze Malzeme & Diğer", "Diğer"];
    var buckets = {};
    groupOrder.forEach(function (g) { buckets[g] = []; });
    items.slice().sort(function (a, b) { return compareTr(a.name, b.name); }).forEach(function (it) {
      buckets[getShoppingBroadGroup(it.category)].push(it);
    });
    var lines = ["BarOS Alışveriş Listesi (" + items.length + " ürün)"];
    groupOrder.forEach(function (g) {
      if (!buckets[g].length) return;
      lines.push("");
      lines.push(g + ":");
      buckets[g].forEach(function (it) {
        lines.push("- " + it.name + (it.note ? " (" + it.note + ")" : ""));
      });
    });
    copyTextToClipboard(lines.join("\n")).then(function () {
      showToast(items.length + " ürün panoya kopyalandı!");
    }).catch(function () {
      showToast("Panoya kopyalama desteklenmiyor.");
    });
  }

  /* Shopping List Page */
  function buildSmartSuggestionGroups() {
    var inv = (state.bootstrap && state.bootstrap.inventory) || [];
    var prof = (state.bootstrap && state.bootstrap.profile) || {};
    var oneMissing = (state.bootstrap && state.bootstrap.one_missing) || [];
    var curated = (state.bootstrap && state.bootstrap.knowledge && state.bootstrap.knowledge.shopping_suggestions) || [];
    var customList = prof.custom_shopping_suggestions || [];
    var showStocked = Boolean(state.showStockedSuggestions);
    var hiddenStockedCount = 0;

    // Group 1: En Çok Tarif Açan Eksikler (computed live excluding hidden recipes)
    var topMissingRows = [];
    oneMissing.forEach(function (grp) {
      var key = String(grp.ingredient_key || "").trim().toLowerCase();
      var name = String(grp.ingredient_name || key).trim();
      var sugKey = normalizeSuggestionKey(key, name);
      if (isSuggestionHidden(sugKey)) return;
      var activeRecs = (grp.recipes || []).filter(function (r) { return !isRecipeHidden(r.id); });
      if (!activeRecs.length) return;
      var stocked = isIngredientAdequatelyStocked(key, name);
      if (stocked && !showStocked) {
        hiddenStockedCount += 1;
        return;
      }
      var recNames = activeRecs.slice(0, 3).map(function (r) { return r.name; }).join(", ");
      topMissingRows.push({
        name: name,
        key: key,
        sugKey: sugKey,
        cat: "",
        desc: recNames + (activeRecs.length > 3 ? " +" + (activeRecs.length - 3) + " daha" : ""),
        badge: "+" + activeRecs.length + " tarif",
        badgeCls: "pill-ok",
        stocked: stocked,
        unlockCount: activeRecs.length,
        isCustom: false
      });
    });
    topMissingRows.sort(function (a, b) {
      var d = b.unlockCount - a.unlockCount;
      return d !== 0 ? d : compareTr(a.name, b.name);
    });
    topMissingRows = topMissingRows.slice(0, 8);

    // Group 2: Dipte & Tekrar Alınacaklar
    var lowAndRebuyRows = [];
    var seenLow = {};
    inv.forEach(function (it) {
      if (isInventoryHidden(it.id)) return;
      var isLow = isItemLowStock(it);
      var title = itemDisplayTitle(it);
      var isRebuyMissing = it.rebuy_flag === "rebuy" && !isIngredientAdequatelyStocked(it.ingredient_key, title);
      if (!isLow && !isRebuyMissing) return;
      var sugKey = normalizeSuggestionKey(it.ingredient_key, title);
      if (isSuggestionHidden(sugKey)) return;
      var dedup = it.id;
      if (seenLow[dedup]) return;
      seenLow[dedup] = true;
      var badge = it.track_mode === "count" ? "Azaldı" : (isLow ? "Dipte" : "★ Tekrar Al");
      var badgeCls = isLow ? "pill-warn" : "pill-ok";
      var desc = it.track_mode === "count"
        ? (it.quantity + " " + (it.unit || "adet") + " kaldı")
        : (it.rebuy_flag === "rebuy" && isLow ? "Dipte · ★ Tekrar Al işaretli" : (isLow ? "Şişe dipte" : "Stokta yok · ★ Tekrar Al işaretli"));
      if (it.personal_note) desc += " · " + it.personal_note.slice(0, 50);
      lowAndRebuyRows.push({
        name: title,
        key: it.ingredient_key || "",
        sugKey: sugKey,
        cat: it.category || "",
        desc: desc,
        badge: badge,
        badgeCls: badgeCls,
        stocked: false,
        isCustom: false
      });
    });
    lowAndRebuyRows.sort(function (a, b) { return compareTr(a.name, b.name); });

    // Group 3: BarOS Seçkisi (+ Özel Önerilerim)
    var curatedRows = [];
    customList.forEach(function (entry) {
      var name = String(entry.name || "").trim();
      var key = String(entry.ingredient_key || "").trim().toLowerCase();
      var sugKey = normalizeSuggestionKey(key, name);
      if (isSuggestionHidden(sugKey)) return;
      var stocked = isIngredientAdequatelyStocked(key, name);
      if (stocked && !showStocked) {
        hiddenStockedCount += 1;
        return;
      }
      curatedRows.push({
        customId: entry.id,
        name: name,
        key: key,
        sugKey: sugKey,
        cat: entry.category || "",
        desc: entry.reason || "",
        badge: "Özel",
        badgeCls: "pill-sub",
        stocked: stocked,
        isCustom: true
      });
    });

    curated.forEach(function (entry) {
      var isObj = entry && typeof entry === "object";
      var name = isObj ? String(entry.name || "").trim() : String(entry).split("—")[0].trim().slice(0, 80);
      var key = isObj ? String(entry.ingredient_key || "").trim().toLowerCase() : "";
      var cat = isObj ? String(entry.category || "") : "";
      var desc = isObj ? (entry.reason || "") : String(entry);
      var sugKey = normalizeSuggestionKey(key, name);
      if (isSuggestionHidden(sugKey)) return;
      var stocked = isIngredientAdequatelyStocked(key, name);
      if (stocked && !showStocked) {
        hiddenStockedCount += 1;
        return;
      }
      curatedRows.push({
        name: name,
        key: key,
        sugKey: sugKey,
        cat: cat,
        desc: desc,
        badge: isObj && entry.tier ? entry.tier : "",
        badgeCls: "",
        stocked: stocked,
        isCustom: false
      });
    });

    return {
      groups: [
        { title: "En Çok Tarif Açan Eksikler", rows: topMissingRows },
        { title: "Dipte & Tekrar Alınacaklar", rows: lowAndRebuyRows },
        { title: "BarOS Seçkisi & Özel Öneriler", rows: curatedRows }
      ],
      hiddenStockedCount: hiddenStockedCount,
      hiddenSuggestionsCount: (prof.hidden_suggestion_keys || []).length,
      totalVisible: topMissingRows.length + lowAndRebuyRows.length + curatedRows.length
    };
  }

  function renderShoppingPage() {
    updateShoppingBadge();
    var items = state.shopping || [];
    var pending = items.filter(function (s) { return !s.checked; }).sort(function (a, b) {
      return compareTr(a.name, b.name);
    });
    var checked = items.filter(function (s) { return s.checked; }).sort(function (a, b) {
      return compareTr(a.name, b.name);
    });

    var lowBtn = document.getElementById("btnAddLowStockShopping");
    if (lowBtn) {
      var lowCount = getLowStockItems().length;
      lowBtn.hidden = lowCount === 0;
      lowBtn.textContent = "Diptekileri Ekle (" + lowCount + ")";
    }
    var copyBtn = document.getElementById("btnCopyShoppingList");
    if (copyBtn) {
      copyBtn.hidden = pending.length === 0;
    }

    var body = document.getElementById("shoppingPageBody");
    if (!body) return;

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

    var smart = buildSmartSuggestionGroups();
    var suggestGroupsHtml = smart.groups.filter(function (g) { return g.rows.length > 0; }).map(function (grp) {
      var rowsHtml = grp.rows.map(function (s) {
        var inList = isInShoppingList(s.key, s.name);
        var badgeHtml = s.badge
          ? ' <span class="pill ' + esc(s.badgeCls || "") + ' suggest-pill">' + esc(s.badge) + "</span>"
          : "";
        var stockedPill = s.stocked
          ? ' <span class="pill pill-ok suggest-pill">Stokta ✓</span>'
          : "";
        var actionBtn = s.isCustom
          ? '<button class="btn btn-sm btn-danger" type="button" data-del-custom-sug="' + esc(s.customId) + '">Sil</button>'
          : '<button class="btn btn-sm" type="button" data-hide-sug="' + esc(s.sugKey) + '" title="Bu öneriyi gizle">Gizle</button>';
        return (
          '<div class="shopping-suggest-row">' +
            '<span style="min-width:0;flex:1;">' +
              "<strong>" + esc(s.name) + "</strong>" + badgeHtml + stockedPill +
              (s.desc ? '<div class="inv-meta">' + (s.cat ? esc(s.cat) + " · " : "") + esc(s.desc) + "</div>" : "") +
            "</span>" +
            '<div class="shopping-suggest-actions">' +
              '<button class="btn btn-sm" type="button" data-shop-quick="' + esc(s.name) + '" data-shop-quick-key="' + esc(s.key) + '" data-shop-quick-cat="' + esc(s.cat) + '" ' + (inList ? "disabled" : "") + ">" +
                (inList ? "✓ Listede" : "+ Ekle") +
              "</button>" +
              actionBtn +
            "</div>" +
          "</div>"
        );
      }).join("");
      return '<div class="shopping-section-head">' + esc(grp.title) + " (" + grp.rows.length + ")</div>" + rowsHtml;
    }).join("");

    if (!suggestGroupsHtml) {
      suggestGroupsHtml = '<div class="inv-meta" style="padding:10px 4px;">Gösterilecek yeni öneri kalmadı. Stoktaki önerileri görmek için yukarıdaki anahtarı açabilirsiniz.</div>';
    }

    var stockedBtnLabel = state.showStockedSuggestions
      ? "Stoktakileri Gizle"
      : ("Stoktakileri Göster" + (smart.hiddenStockedCount > 0 ? " (" + smart.hiddenStockedCount + ")" : ""));

    var hiddenSugBtn = smart.hiddenSuggestionsCount > 0
      ? '<button id="btnShopHiddenSuggestions" class="btn btn-sm" type="button">Gizlenenler (' + smart.hiddenSuggestionsCount + ")</button>"
      : "";

    var customFormHtml =
      '<details class="custom-sug-form-box">' +
        '<summary>+ Özel Öneri Ekle</summary>' +
        '<form id="formAddCustomSuggestion" class="form-grid" style="margin-top:8px;">' +
          '<label class="field"><span>Ürün Adı</span><input name="name" required maxlength="120" placeholder="Örn: Maraschino Likörü"></label>' +
          '<label class="field"><span>Tür Anahtarı (opsiyonel)</span><input name="ingredient_key" maxlength="60" placeholder="maraschino"></label>' +
          '<label class="field"><span>Kategori (opsiyonel)</span><input name="category" maxlength="50" placeholder="Likör & Aperatif"></label>' +
          '<label class="field"><span>Neden / Not (opsiyonel)</span><input name="reason" maxlength="300" placeholder="Last Word için gerekli"></label>' +
          '<div style="display:flex;align-items:flex-end;"><button class="btn btn-primary btn-sm" type="submit">Öneriye Kaydet</button></div>' +
        "</form>" +
      "</details>";

    var suggestToolbarHtml =
      '<div class="shopping-suggest-toolbar">' +
        '<button id="btnRefreshSuggestions" class="btn btn-sm" type="button">↻ Güncelle</button>' +
        '<button id="btnToggleStockedSuggestions" class="chip ' + (state.showStockedSuggestions ? "active" : "") + '" type="button" aria-pressed="' + (state.showStockedSuggestions ? "true" : "false") + '">' + esc(stockedBtnLabel) + "</button>" +
        hiddenSugBtn +
      "</div>";

    var suggestOpen = state.shoppingSuggestOpen === null ? !items.length : Boolean(state.shoppingSuggestOpen);
    var suggestHtml =
      '<details class="shopping-suggest-box"' + (suggestOpen ? " open" : "") + ">" +
        '<summary>BarOS Önerileri (' + smart.totalVisible + ") ▸</summary>" +
        '<div class="shopping-suggest-list">' + suggestToolbarHtml + customFormHtml + suggestGroupsHtml + "</div>" +
      "</details>";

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

    var suggestDetails = body.querySelector("details.shopping-suggest-box");
    if (suggestDetails) {
      suggestDetails.addEventListener("toggle", function () {
        state.shoppingSuggestOpen = suggestDetails.open;
      });
    }

    body.querySelectorAll("[data-shop-toggle]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var id = cb.getAttribute("data-shop-toggle");
        apiFetch("./api/shopping/" + encodeURIComponent(id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ checked: cb.checked })
        }).then(function (res) {
          var list = (state.bootstrap && state.bootstrap.shopping) || [];
          var row = list.find(function (x) { return x.id === id; });
          if (row) row.checked = Boolean(res && Object.prototype.hasOwnProperty.call(res, "checked") ? res.checked : cb.checked);
          state.shopping = list;
          if (state.bootstrap) {
            state.bootstrap.shopping_pending_count = list.filter(function (x) { return !x.checked; }).length;
          }
          if (App.updateShoppingBadge) App.updateShoppingBadge();
          if (App.updateNavCounters) App.updateNavCounters();
          renderShoppingPage();
        }).catch(function (e) {
          cb.checked = !cb.checked;
          showToast(e.message);
        });
      });
    });

    body.querySelectorAll("[data-shop-del]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-shop-del");
        apiFetch("./api/shopping/" + encodeURIComponent(id), { method: "DELETE" })
          .then(function () {
            if (state.bootstrap && Array.isArray(state.bootstrap.shopping)) {
              state.bootstrap.shopping = state.bootstrap.shopping.filter(function (x) { return x.id !== id; });
              state.shopping = state.bootstrap.shopping;
              state.bootstrap.shopping_pending_count = state.bootstrap.shopping.filter(function (x) { return !x.checked; }).length;
            }
            if (App.updateShoppingBadge) App.updateShoppingBadge();
            if (App.updateNavCounters) App.updateNavCounters();
            state.dirty.bar = true;
            state.dirty.all = true;
            state.dirty.makeable = true;
            state.dirty.missing = true;
            showToast("Listeden silindi");
            renderShoppingPage();
          })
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

    body.querySelectorAll("[data-hide-sug]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.shoppingSuggestOpen = true;
        hideSuggestion(btn.getAttribute("data-hide-sug"));
      });
    });

    body.querySelectorAll("[data-del-custom-sug]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.shoppingSuggestOpen = true;
        var cid = btn.getAttribute("data-del-custom-sug");
        var p = JSON.parse(JSON.stringify(state.bootstrap.profile || {}));
        p.custom_shopping_suggestions = (p.custom_shopping_suggestions || []).filter(function (x) {
          return x.id !== cid;
        });
        saveProfile(p, "Özel öneri silindi");
      });
    });

    var refreshBtn = document.getElementById("btnRefreshSuggestions");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", function () {
        state.shoppingSuggestOpen = true;
        App.loadBootstrap().then(function () {
          showToast("Öneriler güncellendi");
        });
      });
    }

    var toggleStockBtn = document.getElementById("btnToggleStockedSuggestions");
    if (toggleStockBtn) {
      toggleStockBtn.addEventListener("click", function () {
        state.shoppingSuggestOpen = true;
        state.showStockedSuggestions = !state.showStockedSuggestions;
        renderShoppingPage();
      });
    }

    var hiddenBtn = document.getElementById("btnShopHiddenSuggestions");
    if (hiddenBtn) {
      hiddenBtn.addEventListener("click", function () {
        openHiddenItemsModal("suggestions");
      });
    }

    var addSugForm = document.getElementById("formAddCustomSuggestion");
    if (addSugForm) {
      addSugForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var fd = new FormData(ev.target);
        var nm = String(fd.get("name") || "").trim();
        if (!nm) return;
        state.shoppingSuggestOpen = true;
        var p = JSON.parse(JSON.stringify(state.bootstrap.profile || {}));
        p.custom_shopping_suggestions = Array.isArray(p.custom_shopping_suggestions) ? p.custom_shopping_suggestions.slice() : [];
        p.custom_shopping_suggestions.push({
          id: "csug-" + Date.now(),
          name: nm,
          ingredient_key: String(fd.get("ingredient_key") || "").trim().toLowerCase(),
          category: String(fd.get("category") || "").trim(),
          reason: String(fd.get("reason") || "").trim()
        });
        saveProfile(p, "Özel öneri eklendi");
      });
    }
  }

  App.openProfileModal = openProfileModal;
  App.renderProfileModal = renderProfileModal;
  App.bindProfileEvents = bindProfileEvents;
  App.saveProfile = saveProfile;
  App.hideRecipe = hideRecipe;
  App.hideInventoryItem = hideInventoryItem;
  App.hideSuggestion = hideSuggestion;
  App.openHiddenItemsModal = openHiddenItemsModal;
  App.copyShoppingList = copyShoppingList;
  App.renderShoppingPage = renderShoppingPage;
})(window.BarOS = window.BarOS || {});
