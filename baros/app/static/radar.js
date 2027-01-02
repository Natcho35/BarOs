/* BarOS — 5-Axis Inline SVG Taste Radar */
(function (global) {
  "use strict";

  var AXES = [
    { key: "tatli", i18nKey: "radarSweet", label: "Tatlı" },
    { key: "eksi", i18nKey: "radarSour", label: "Ekşi" },
    { key: "aci", i18nKey: "radarBitter", label: "Acı/Bitter" },
    { key: "sertlik", i18nKey: "radarStrong", label: "Sertlik" },
    { key: "ferahlik", i18nKey: "radarFresh", label: "Ferahlık" }
  ];

  function tr(key, fallback) {
    if (global.BarOS && typeof global.BarOS.t === "function") {
      return global.BarOS.t(key);
    }
    return fallback;
  }

  function pointFor(index, value, radius, cx, cy) {
    var angle = (-Math.PI / 2) + (index * 2 * Math.PI) / AXES.length;
    var r = (Math.max(0, Math.min(5, value)) / 5) * radius;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  }

  function polygonPoints(values, radius, cx, cy) {
    return values
      .map(function (v, i) {
        var pt = pointFor(i, v, radius, cx, cy);
        return pt[0].toFixed(1) + "," + pt[1].toFixed(1);
      })
      .join(" ");
  }

  function renderRadarSvg(taste, size) {
    var s = size || 200;
    var w = Math.round(s * 1.4);
    var h = Math.round(s * 1.05);
    var cx = w / 2;
    var cy = h / 2 + 4;
    var radius = s * 0.29;
    var t = taste || {};
    var vals = AXES.map(function (a) {
      var v = Number(t[a.key]);
      return isFinite(v) ? Math.max(1, Math.min(5, v)) : 3;
    });

    var grid = "";
    for (var ring = 1; ring <= 5; ring++) {
      var rPts = polygonPoints([ring, ring, ring, ring, ring], radius, cx, cy);
      grid += '<polygon points="' + rPts + '" fill="none" stroke="var(--radar-grid)" stroke-width="1"/>';
    }

    var spokes = "";
    var labels = "";
    for (var i = 0; i < AXES.length; i++) {
      var outer = pointFor(i, 5, radius, cx, cy);
      var lblPt = pointFor(i, 5, radius + 14, cx, cy);
      spokes += '<line x1="' + cx + '" y1="' + cy + '" x2="' + outer[0].toFixed(1) + '" y2="' + outer[1].toFixed(1) + '" stroke="var(--radar-grid)" stroke-width="1"/>';
      var anchor = "middle";
      if (lblPt[0] < cx - 14) anchor = "end";
      else if (lblPt[0] > cx + 14) anchor = "start";
      labels += '<text x="' + lblPt[0].toFixed(1) + '" y="' + (lblPt[1] + 4).toFixed(1) + '" text-anchor="' + anchor + '" fill="var(--text-soft)" font-size="11" font-weight="600">' + tr(AXES[i].i18nKey, AXES[i].label) + '</text>';
    }

    var dataPts = polygonPoints(vals, radius, cx, cy);
    var dots = vals
      .map(function (v, i) {
        var pt = pointFor(i, v, radius, cx, cy);
        return '<circle cx="' + pt[0].toFixed(1) + '" cy="' + pt[1].toFixed(1) + '" r="3.2" fill="var(--accent)"/>';
      })
      .join("");

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="100%" style="max-width:' + w + 'px;height:auto;display:block;" role="img" aria-label="' + tr("radarAria", "5 eksenli tat radarı") + '">' +
        grid +
        spokes +
        '<polygon points="' + dataPts + '" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2"/>' +
        dots +
        labels +
      '</svg>'
    );
  }

  global.BarOSRadar = {
    renderRadarSvg: renderRadarSvg
  };
})(window);
