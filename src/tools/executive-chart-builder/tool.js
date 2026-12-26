(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var THEMES = {
    obsidian: {
      bg: "#191C22", cardBorder: "#383D46", title: "#F6F2E9", sub: "#C5C1B8",
      grid: "#2C313B", axis: "#6B7280", label: "#F6F2E9", neg: "#FCA5A5",
      series: ["#D4AA65", "#F1D396", "#B08238", "#E5D3B3", "#8E734B", "#C5C1B8", "#9CA3AF"]
    },
    porcelain: {
      bg: "#F6F2E9", cardBorder: "#D6CFC0", title: "#191C22", sub: "#383D46",
      grid: "#E2DAC9", axis: "#6B7280", label: "#191C22", neg: "#B91C1C",
      series: ["#825B1D", "#B08238", "#191C22", "#383D46", "#D4AA65", "#6B4A14", "#525866"]
    },
    mono: {
      bg: "#FFFFFF", cardBorder: "#D1D5DB", title: "#111827", sub: "#4B5563",
      grid: "#E5E7EB", axis: "#6B7280", label: "#111827", neg: "#6B7280",
      series: ["#111827", "#374151", "#6B7280", "#9CA3AF", "#1F2937", "#4B5563", "#D1D5DB"]
    }
  };

  var ASPECTS = {
    "16:9": { w: 1200, h: 675 },
    "4:3":  { w: 1200, h: 900 },
    "1:1":  { w: 1080, h: 1080 }
  };

  var PRESETS = {
    rev: {
      type: "bar", theme: "obsidian", prefix: "$", suffix: "K",
      titleEn: "Quarterly Revenue Growth", subEn: "Net recognized revenue across fiscal quarters (USD thousands)",
      titleAr: "نمو الإيرادات الفصلي", subAr: "صافي الإيرادات المحققة عبر الأرباع المالية (بالألف دولار)",
      rows: [
        { label: "Q1 2025", val: 142 },
        { label: "Q2 2025", val: 178 },
        { label: "Q3 2025", val: 215 },
        { label: "Q4 2025", val: 284 },
        { label: "Q1 2026", val: 318 },
        { label: "Q2 2026", val: 364 }
      ]
    },
    roas: {
      type: "hbar", theme: "obsidian", prefix: "", suffix: "x",
      titleEn: "Blended ROAS by Acquisition Channel", subEn: "Attributed return on ad spend across active Q4 campaigns",
      titleAr: "عائد الإنفاق الإعلاني حسب القناة", subAr: "متوسط ROAS الإجمالي عبر القنوات التسويقية النشطة",
      rows: [
        { label: "Email / CRM", val: 6.4 },
        { label: "Google Search", val: 4.8 },
        { label: "Meta Retargeting", val: 4.2 },
        { label: "TikTok Ads", val: 3.1 },
        { label: "Display Network", val: 2.3 }
      ]
    },
    budget: {
      type: "donut", theme: "porcelain", prefix: "", suffix: "%",
      titleEn: "Annual Marketing Budget Allocation", subEn: "Share of total digital acquisition spend by discipline",
      titleAr: "توزيع ميزانية التسويق السنوية", subAr: "الحصة النسبية لكل قناة من إجمالي الإنفاق الإعلاني",
      rows: [
        { label: "Paid Search", val: 34 },
        { label: "Paid Social", val: 28 },
        { label: "SEO & Content", val: 18 },
        { label: "Creative Studio", val: 12 },
        { label: "Email & Retention", val: 8 }
      ]
    }
  };

  var app = document.getElementById("exch-app");
  if (!app) return;

  var isAr = (window.EYELYSIS_LANG === "ar");
  var dataRows = [];
  var currentSvgEl = null;
  var fbTimer = null;

  var els = {
    form: document.getElementById("exch-form"),
    alert: document.getElementById("exch-alert"),
    type: document.getElementById("exch-type"),
    theme: document.getElementById("exch-theme"),
    aspect: document.getElementById("exch-aspect"),
    title: document.getElementById("exch-title"),
    sub: document.getElementById("exch-sub"),
    source: document.getElementById("exch-source"),
    prefix: document.getElementById("exch-prefix"),
    suffix: document.getElementById("exch-suffix"),
    optLabels: document.getElementById("exch-opt-labels"),
    optGrid: document.getElementById("exch-opt-grid"),
    rowsBox: document.getElementById("exch-rows"),
    btnAddRow: document.getElementById("exch-add-row"),
    btnSortDesc: document.getElementById("exch-sort-desc"),
    btnSortAsc: document.getElementById("exch-sort-asc"),
    csvUploadBtn: document.getElementById("exch-csv-upload"),
    csvFile: document.getElementById("exch-csv-file"),
    csvPaste: document.getElementById("exch-csv-paste"),
    btnApplyCsv: document.getElementById("exch-apply-csv"),
    stage: document.getElementById("exch-svg-stage"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-exch-preset]")),
    btnSample: document.getElementById("exch-load-sample"),
    btnReset: document.getElementById("exch-reset"),
    btnPng: document.getElementById("exch-dl-png"),
    btnSvg: document.getElementById("exch-dl-svg"),
    btnCsv: document.getElementById("exch-dl-csv"),
    btnPrint: document.getElementById("exch-print"),
    feedback: document.getElementById("exch-feedback")
  };

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function showFb(t) {
    els.feedback.textContent = t;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }
  function showAlert(t) {
    if (!t) { els.alert.hidden = true; els.alert.textContent = ""; return; }
    els.alert.hidden = false; els.alert.textContent = t;
  }
  function setDisabled(dis) {
    [els.btnPng, els.btnSvg, els.btnCsv, els.btnPrint].forEach(function (b) { if (b) b.disabled = dis; });
  }

  function fmtVal(v) {
    var pre = els.prefix.value || "";
    var suf = els.suffix.value || "";
    var sign = v < 0 ? "-" : "";
    var abs = Math.abs(v);
    var numStr = Number.isInteger(abs) ? abs.toLocaleString("en-US") : abs.toLocaleString("en-US", { maximumFractionDigits: 2 });
    return sign + pre + numStr + suf;
  }

  function renderRowEditor() {
    clear(els.rowsBox);
    var canDelete = dataRows.length > 2;
    dataRows.forEach(function (row, idx) {
      var item = document.createElement("div");
      item.className = "exch-row-item";

      var lIn = document.createElement("input");
      lIn.type = "text";
      lIn.className = "exch-input";
      lIn.value = row.label;
      lIn.setAttribute("aria-label", msg("colLabel") + " " + (idx + 1));
      lIn.addEventListener("input", function () { dataRows[idx].label = lIn.value; renderChart(); });

      var vIn = document.createElement("input");
      vIn.type = "number";
      vIn.step = "any";
      vIn.className = "exch-input";
      vIn.setAttribute("dir", "ltr");
      vIn.value = Number.isFinite(row.val) ? String(row.val) : "";
      vIn.setAttribute("aria-label", msg("colValue") + " " + (idx + 1));
      vIn.addEventListener("input", function () {
        var n = Number(vIn.value);
        dataRows[idx].val = (vIn.value.trim() !== "" && Number.isFinite(n)) ? n : NaN;
        renderChart();
      });

      var del = document.createElement("button");
      del.type = "button";
      del.className = "exch-row-del";
      del.textContent = "×";
      del.disabled = !canDelete;
      del.setAttribute("aria-label", msg("btnDelRow") + " " + (idx + 1));
      del.addEventListener("click", function () {
        if (dataRows.length <= 2) return;
        dataRows.splice(idx, 1);
        renderRowEditor();
        renderChart();
      });

      item.appendChild(lIn);
      item.appendChild(vIn);
      item.appendChild(del);
      els.rowsBox.appendChild(item);
    });
  }

  function svgEl(ns, tag, attrs, text) {
    var el = document.createElementNS(ns, tag);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, String(attrs[k])); });
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function parseCsvRows(rawText) {
    var lines = (rawText || "").trim().split(/\r?\n/).filter(function (l) { return l.trim() !== ""; });
    var parsed = [];
    lines.forEach(function (line) {
      var parts = line.split(/[,\t;|]/);
      if (parts.length < 2) return;
      var lbl = parts[0].trim().replace(/^"|"$/g, "");
      var num = Number(parts[1].trim().replace(/[$€£%,\s"]/g, ""));
      if (lbl && Number.isFinite(num)) parsed.push({ label: lbl, val: num });
    });
    return parsed;
  }

  function renderChart() {
    clear(els.stage);
    currentSvgEl = null;

    var valid = dataRows.filter(function (r) { return r.label.trim() !== "" && Number.isFinite(r.val); });
    if (valid.length < 2) {
      showAlert(msg("errNeedData"));
      setDisabled(true);
      return;
    }

    var type = els.type.value;
    var warn = "";
    if (type === "donut") {
      var posOnly = valid.filter(function (r) { return r.val > 0; });
      if (posOnly.length < valid.length) warn = msg("errDonutPos");
      valid = posOnly;
      if (valid.length < 2) {
        showAlert(msg("errNeedData")); setDisabled(true); return;
      }
    }
    showAlert(warn);
    setDisabled(false);

    var th = THEMES[els.theme.value] || THEMES.obsidian;
    var asp = ASPECTS[els.aspect.value] || ASPECTS["16:9"];
    var W = asp.w, H = asp.h;
    var ns = "http://www.w3.org/2000/svg";
    var rtlChart = isAr || /[\u0600-\u06FF]/.test(els.title.value || "");
    var fontSans = rtlChart ? "'Cairo', 'IBM Plex Sans Arabic', sans-serif" : "'Inter', -apple-system, BlinkMacSystemFont, sans-serif";

    var svg = svgEl(ns, "svg", {
      xmlns: ns, class: "exch-chart-svg", width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img",
      "aria-label": els.title.value || "Executive Chart"
    });

    // Background & architectural frame
    svg.appendChild(svgEl(ns, "rect", { x: 0, y: 0, width: W, height: H, fill: th.bg }));
    svg.appendChild(svgEl(ns, "rect", { x: 18, y: 18, width: W - 36, height: H - 36, rx: 14, fill: "none", stroke: th.cardBorder, "stroke-width": 1.5 }));

    // RTL/LTR-aware Header & Footer Alignment
    var padX = 64, headerY = 76;
    var headX = rtlChart ? (W - padX) : padX;
    var headAnchor = rtlChart ? "end" : "start";
    var barX = rtlChart ? (W - padX - 64) : padX;
    var dirAttr = rtlChart ? "rtl" : "ltr";

    svg.appendChild(svgEl(ns, "rect", { x: barX, y: 42, width: 64, height: 5, rx: 2.5, fill: th.series[0] }));
    svg.appendChild(svgEl(ns, "text", { x: headX, y: headerY, fill: th.title, "font-family": fontSans, "font-size": 30, "font-weight": 800, "text-anchor": headAnchor, direction: dirAttr }, (els.title.value || "").slice(0, 62)));
    if (els.sub.value) {
      svg.appendChild(svgEl(ns, "text", { x: headX, y: headerY + 32, fill: th.sub, "font-family": fontSans, "font-size": 16, "font-weight": 500, "text-anchor": headAnchor, direction: dirAttr }, els.sub.value.slice(0, 92)));
    }
    if (els.source.value) {
      svg.appendChild(svgEl(ns, "text", { x: headX, y: H - 36, fill: th.sub, "font-family": fontSans, "font-size": 13, "text-anchor": headAnchor, direction: dirAttr }, els.source.value.slice(0, 100)));
    }

    var showLabels = els.optLabels.checked;
    var showGrid = els.optGrid.checked;
    var hasNeg = valid.some(function (d) { return d.val < 0; });
    var plotTop = 148, plotBot = hasNeg && type === "bar" ? (H - 116) : (H - 96), plotL = 96, plotR = W - 64;
    var pw = plotR - plotL, ph = plotBot - plotTop;

    if (type === "bar" || type === "line") {
      var rawMax = Math.max.apply(null, valid.map(function (d) { return d.val; }).concat([0]));
      var rawMin = Math.min.apply(null, valid.map(function (d) { return d.val; }).concat([0]));
      var maxV = rawMax > 0 ? rawMax * 1.14 : (rawMax === 0 && rawMin === 0 ? 1 : 0);
      var minV = rawMin < 0 ? rawMin * 1.22 : 0;
      var range = (maxV - minV) || 1;
      function sy(v) { return plotBot - ((v - minV) / range) * ph; }

      for (var g = 0; g <= 4; g++) {
        var gv = minV + (range * g) / 4;
        var gy = sy(gv);
        if (showGrid) svg.appendChild(svgEl(ns, "line", { x1: plotL, y1: gy.toFixed(1), x2: plotR, y2: gy.toFixed(1), stroke: th.grid, "stroke-width": 1.2 }));
        svg.appendChild(svgEl(ns, "text", { x: plotL - 12, y: (gy + 5).toFixed(1), fill: th.sub, "font-family": fontSans, "font-size": 13, "text-anchor": "end" }, fmtVal(Math.round(gv * 10) / 10)));
      }
      svg.appendChild(svgEl(ns, "line", { x1: plotL, y1: sy(0).toFixed(1), x2: plotR, y2: sy(0).toFixed(1), stroke: th.axis, "stroke-width": 1.8 }));

      var step = pw / valid.length;
      if (type === "bar") {
        var bw = Math.min(84, step * 0.58);
        valid.forEach(function (d, idx) {
          var cx = plotL + step * (idx + 0.5);
          var y0 = sy(0), yv = sy(d.val);
          var ry = Math.min(y0, yv), rh = Math.max(2, Math.abs(y0 - yv));
          var fillCol = d.val < 0 ? th.neg : th.series[idx % th.series.length];
          svg.appendChild(svgEl(ns, "rect", {
            x: (cx - bw / 2).toFixed(1), y: ry.toFixed(1), width: bw.toFixed(1), height: rh.toFixed(1),
            rx: 6, fill: fillCol
          }));
          if (showLabels) {
            var labelY = d.val >= 0 ? (ry - 10) : Math.min(plotBot + 16, ry + rh + 16);
            svg.appendChild(svgEl(ns, "text", {
              x: cx.toFixed(1), y: labelY.toFixed(1),
              fill: th.label, "font-family": fontSans, "font-size": 13, "font-weight": 700, "text-anchor": "middle"
            }, fmtVal(d.val)));
          }
          svg.appendChild(svgEl(ns, "text", {
            x: cx.toFixed(1), y: (plotBot + (hasNeg ? 36 : 24)).toFixed(1),
            fill: th.sub, "font-family": fontSans, "font-size": 13, "font-weight": 600, "text-anchor": "middle"
          }, d.label.slice(0, 16)));
        });
      } else {
        var pts = valid.map(function (d, idx) {
          return { x: plotL + step * (idx + 0.5), y: sy(d.val), d: d };
        });
        var areaPts = [pts[0].x.toFixed(1) + "," + sy(0).toFixed(1)]
          .concat(pts.map(function (p) { return p.x.toFixed(1) + "," + p.y.toFixed(1); }))
          .concat([pts[pts.length - 1].x.toFixed(1) + "," + sy(0).toFixed(1)]).join(" ");
        svg.appendChild(svgEl(ns, "polygon", { points: areaPts, fill: th.series[0], "fill-opacity": 0.16 }));
        var linePath = pts.map(function (p, i) { return (i === 0 ? "M" : "L") + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" ");
        svg.appendChild(svgEl(ns, "path", { d: linePath, fill: "none", stroke: th.series[0], "stroke-width": 4, "stroke-linejoin": "round", "stroke-linecap": "round" }));
        pts.forEach(function (p) {
          svg.appendChild(svgEl(ns, "circle", { cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: 7, fill: th.bg, stroke: p.d.val < 0 ? th.neg : th.series[0], "stroke-width": 3.5 }));
          if (showLabels) {
            svg.appendChild(svgEl(ns, "text", { x: p.x.toFixed(1), y: (p.y - 14).toFixed(1), fill: th.label, "font-family": fontSans, "font-size": 14, "font-weight": 700, "text-anchor": "middle" }, fmtVal(p.d.val)));
          }
          svg.appendChild(svgEl(ns, "text", { x: p.x.toFixed(1), y: (plotBot + 24).toFixed(1), fill: th.sub, "font-family": fontSans, "font-size": 13, "font-weight": 600, "text-anchor": "middle" }, p.d.label.slice(0, 16)));
        });
      }
    } else if (type === "hbar") {
      /* Full Positive + Negative Horizontal Bar Chart */
      var hLeft = 225, hRight = W - 110, hW = hRight - hLeft;
      var rawMaxH = Math.max.apply(null, valid.map(function (d) { return d.val; }).concat([0]));
      var rawMinH = Math.min.apply(null, valid.map(function (d) { return d.val; }).concat([0]));
      var maxH = rawMaxH > 0 ? rawMaxH * 1.15 : (rawMaxH === 0 && rawMinH === 0 ? 1 : 0);
      var minH = rawMinH < 0 ? rawMinH * 1.22 : 0;
      var spanH = (maxH - minH) || 1;
      function sxH(v) { return hLeft + ((v - minH) / spanH) * hW; }
      var zeroX = sxH(0);

      var rowStep = ph / valid.length;
      var bh = Math.min(42, rowStep * 0.62);

      for (var k = 0; k <= 4; k++) {
        var tickV = minH + (spanH * k) / 4;
        var gx = sxH(tickV);
        if (showGrid) svg.appendChild(svgEl(ns, "line", { x1: gx.toFixed(1), y1: plotTop, x2: gx.toFixed(1), y2: plotBot, stroke: th.grid, "stroke-width": 1.2 }));
        svg.appendChild(svgEl(ns, "text", { x: gx.toFixed(1), y: (plotBot + 22).toFixed(1), fill: th.sub, "font-family": fontSans, "font-size": 12, "text-anchor": "middle" }, fmtVal(Math.round(tickV * 10) / 10)));
      }
      svg.appendChild(svgEl(ns, "line", { x1: zeroX.toFixed(1), y1: plotTop, x2: zeroX.toFixed(1), y2: plotBot, stroke: th.axis, "stroke-width": 1.8 }));

      valid.forEach(function (d, idx) {
        var cy = plotTop + rowStep * (idx + 0.5);
        var xv = sxH(d.val);
        var bx = Math.min(zeroX, xv);
        var wBar = Math.max(2, Math.abs(xv - zeroX));
        var fillC = d.val < 0 ? th.neg : th.series[idx % th.series.length];
        svg.appendChild(svgEl(ns, "text", { x: hLeft - 14, y: (cy + 5).toFixed(1), fill: th.label, "font-family": fontSans, "font-size": 14, "font-weight": 600, "text-anchor": "end" }, d.label.slice(0, 22)));
        svg.appendChild(svgEl(ns, "rect", { x: bx.toFixed(1), y: (cy - bh / 2).toFixed(1), width: wBar.toFixed(1), height: bh.toFixed(1), rx: 6, fill: fillC }));
        if (showLabels) {
          var lxPos = d.val >= 0 ? (bx + wBar + 10) : (bx - 10);
          var lAnch = d.val >= 0 ? "start" : "end";
          svg.appendChild(svgEl(ns, "text", { x: lxPos.toFixed(1), y: (cy + 5).toFixed(1), fill: th.label, "font-family": fontSans, "font-size": 13, "font-weight": 700, "text-anchor": lAnch }, fmtVal(d.val)));
        }
      });
    } else if (type === "donut") {
      var total = valid.reduce(function (s, d) { return s + d.val; }, 0);
      var twoColLegend = valid.length > 6;
      var cx = rtlChart ? (W * 0.68) : (W * 0.32);
      var cy = (plotTop + plotBot) / 2;
      var rad = Math.min(W * 0.22, ph * 0.43);
      var innerR = rad * 0.58;
      var angle = -Math.PI / 2;

      valid.forEach(function (d, idx) {
        var slice = (d.val / total) * Math.PI * 2;
        var a1 = angle, a2 = angle + slice;
        angle = a2;
        var large = slice > Math.PI ? 1 : 0;
        var x1 = cx + rad * Math.cos(a1), y1 = cy + rad * Math.sin(a1);
        var x2 = cx + rad * Math.cos(a2), y2 = cy + rad * Math.sin(a2);
        var ix1 = cx + innerR * Math.cos(a2), iy1 = cy + innerR * Math.sin(a2);
        var ix2 = cx + innerR * Math.cos(a1), iy2 = cy + innerR * Math.sin(a1);
        var pathD = [
          "M", x1.toFixed(2), y1.toFixed(2),
          "A", rad.toFixed(2), rad.toFixed(2), 0, large, 1, x2.toFixed(2), y2.toFixed(2),
          "L", ix1.toFixed(2), iy1.toFixed(2),
          "A", innerR.toFixed(2), innerR.toFixed(2), 0, large, 0, ix2.toFixed(2), iy2.toFixed(2), "Z"
        ].join(" ");
        svg.appendChild(svgEl(ns, "path", { d: pathD, fill: th.series[idx % th.series.length], stroke: th.bg, "stroke-width": 3 }));
      });

      svg.appendChild(svgEl(ns, "text", { x: cx.toFixed(1), y: (cy - 6).toFixed(1), fill: th.sub, "font-family": fontSans, "font-size": 13, "font-weight": 700, "text-anchor": "middle" }, msg("donutTotalLabel")));
      svg.appendChild(svgEl(ns, "text", { x: cx.toFixed(1), y: (cy + 24).toFixed(1), fill: th.title, "font-family": fontSans, "font-size": 25, "font-weight": 800, "text-anchor": "middle" }, fmtVal(Math.round(total * 100) / 100)));

      // Overflow-safe 1-col (<=6 items) or 2-col (7-12 items) Legend, RTL-aware
      var rowsPerCol = twoColLegend ? Math.ceil(valid.length / 2) : valid.length;
      var itemGap = Math.min(44, Math.floor(ph / Math.max(rowsPerCol, 1)));
      var legY0 = cy - ((rowsPerCol - 1) * itemGap) / 2;
      var legZoneStart = rtlChart ? 64 : (W * 0.58);
      var colSpan = twoColLegend ? (W * 0.19) : (W * 0.34);

      valid.forEach(function (d, idx) {
        var colIdx = twoColLegend ? Math.floor(idx / rowsPerCol) : 0;
        var rowIdx = twoColLegend ? (idx % rowsPerCol) : idx;
        var lx = legZoneStart + colIdx * colSpan;
        var ly = legY0 + rowIdx * itemGap;
        var pct = ((d.val / total) * 100).toFixed(1) + "%";
        svg.appendChild(svgEl(ns, "rect", { x: lx.toFixed(1), y: (ly - 11).toFixed(1), width: 14, height: 14, rx: 4, fill: th.series[idx % th.series.length] }));
        svg.appendChild(svgEl(ns, "text", { x: (lx + 22).toFixed(1), y: (ly + 1).toFixed(1), fill: th.label, "font-family": fontSans, "font-size": twoColLegend ? 13 : 15, "font-weight": 700 }, d.label.slice(0, twoColLegend ? 14 : 22)));
        if (showLabels) {
          svg.appendChild(svgEl(ns, "text", { x: (lx + 22).toFixed(1), y: (ly + 17).toFixed(1), fill: th.sub, "font-family": fontSans, "font-size": twoColLegend ? 11 : 13 }, fmtVal(d.val) + " (" + pct + ")"));
        }
      });
    }

    currentSvgEl = svg;
    els.stage.appendChild(svg);
  }

  function serializeSvg() {
    if (!currentSvgEl) return "";
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(currentSvgEl);
  }

  function triggerDownload(blob, name) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
  }

  function downloadSvg() {
    var s = serializeSvg();
    if (!s) return;
    triggerDownload(new Blob([s], { type: "image/svg+xml;charset=utf-8" }), "eyelysis-executive-chart.svg");
    showFb(msg("fbSvg"));
  }

  function downloadPng2x() {
    var s = serializeSvg();
    if (!s) return;
    var asp = ASPECTS[els.aspect.value] || ASPECTS["16:9"];
    var svgBlob = new Blob([s], { type: "image/svg+xml;charset=utf-8" });
    var url = URL.createObjectURL(svgBlob);
    var img = new Image();
    img.onload = function () {
      var c = document.createElement("canvas");
      c.width = asp.w * 2;
      c.height = asp.h * 2;
      var ctx = c.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); showAlert(msg("errPngExport")); return; }
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0, asp.w, asp.h);
      URL.revokeObjectURL(url);
      c.toBlob(function (pngBlob) {
        if (!pngBlob) { showAlert(msg("errPngExport")); return; }
        triggerDownload(pngBlob, "eyelysis-executive-chart-2x.png");
        showFb(msg("fbPng"));
      }, "image/png");
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      showAlert(msg("errPngExport"));
    };
    img.src = url;
  }

  function downloadCsv() {
    var rows = [[msg("colLabel"), msg("colValue")]].concat(
      dataRows.filter(function (r) { return r.label.trim() !== "" && Number.isFinite(r.val); }).map(function (r) { return [r.label, String(r.val)]; })
    );
    var csv = "\uFEFF" + rows.map(function (r) {
      return r.map(function (c) { var v = String(c); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",");
    }).join("\r\n");
    triggerDownload(new Blob([csv], { type: "text/csv;charset=utf-8;" }), "eyelysis-chart-data.csv");
    showFb(msg("fbCsv"));
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-exch-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key] || PRESETS.rev;
    els.type.value = p.type;
    els.theme.value = p.theme;
    els.prefix.value = p.prefix;
    els.suffix.value = p.suffix;
    els.title.value = isAr ? p.titleAr : p.titleEn;
    els.sub.value = isAr ? p.subAr : p.subEn;
    els.source.value = msg("defaultSource");
    dataRows = p.rows.map(function (r) { return { label: r.label, val: r.val }; });
    setPresetState(key);
    renderRowEditor();
    renderChart();
  }

  function applyParsedRows(parsed) {
    if (parsed.length < 2) { showAlert(msg("errNeedData")); return; }
    dataRows = parsed.slice(0, 12);
    setPresetState(null);
    renderRowEditor();
    renderChart();
    showFb(msg("fbApplied").replace("{n}", String(dataRows.length)));
  }

  if (els.form) els.form.addEventListener("submit", function (e) { e.preventDefault(); });

  [els.type, els.theme, els.aspect, els.title, els.sub, els.source, els.prefix, els.suffix, els.optLabels, els.optGrid].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", renderChart);
    el.addEventListener("change", renderChart);
  });

  els.btnAddRow.addEventListener("click", function () {
    if (dataRows.length >= 12) return;
    dataRows.push({ label: "Item " + (dataRows.length + 1), val: 100 });
    renderRowEditor();
    renderChart();
  });

  if (els.btnSortDesc) {
    els.btnSortDesc.addEventListener("click", function () {
      dataRows.sort(function (a, b) { return (Number.isFinite(b.val) ? b.val : -Infinity) - (Number.isFinite(a.val) ? a.val : -Infinity); });
      renderRowEditor(); renderChart();
    });
  }
  if (els.btnSortAsc) {
    els.btnSortAsc.addEventListener("click", function () {
      dataRows.sort(function (a, b) { return (Number.isFinite(a.val) ? a.val : Infinity) - (Number.isFinite(b.val) ? b.val : Infinity); });
      renderRowEditor(); renderChart();
    });
  }

  if (els.csvUploadBtn && els.csvFile) {
    els.csvUploadBtn.addEventListener("click", function () { els.csvFile.click(); });
    els.csvFile.addEventListener("change", function () {
      var f = els.csvFile.files && els.csvFile.files[0];
      els.csvFile.value = "";
      if (!f || f.size <= 0 || f.size > 5 * 1024 * 1024) { showAlert(msg("errFileRead")); return; }
      var reader = new FileReader();
      reader.onload = function () {
        var txt = String(reader.result || "");
        els.csvPaste.value = txt;
        applyParsedRows(parseCsvRows(txt));
      };
      reader.onerror = function () { showAlert(msg("errFileRead")); };
      reader.readAsText(f, "utf-8");
    });
  }

  els.btnApplyCsv.addEventListener("click", function () {
    applyParsedRows(parseCsvRows(els.csvPaste.value));
  });

  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-exch-preset")); }); });
  els.btnSample.addEventListener("click", function () { applyPreset("rev"); });
  els.btnReset.addEventListener("click", function () { applyPreset("rev"); });
  els.btnPng.addEventListener("click", downloadPng2x);
  els.btnSvg.addEventListener("click", downloadSvg);
  els.btnCsv.addEventListener("click", downloadCsv);
  els.btnPrint.addEventListener("click", function () { if (currentSvgEl) window.print(); });

  applyPreset("rev");
})();
