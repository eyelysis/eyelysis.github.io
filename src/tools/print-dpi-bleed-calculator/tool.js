(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var TO_MM = { mm: 1, cm: 10, in: 25.4 };
  var PRESETS = {
    card: { unit: "mm", w: 90, h: 50, bleed: 3, safe: 4, dpi: 300, iw: 1134, ih: 661 },
    a4: { unit: "mm", w: 210, h: 297, bleed: 3, safe: 5, dpi: 300, iw: 2551, ih: 3579 },
    poster: { unit: "mm", w: 420, h: 594, bleed: 5, safe: 10, dpi: 150, iw: 2539, ih: 3567 },
    rollup: { unit: "cm", w: 85, h: 200, bleed: 1, safe: 3, dpi: 100, iw: 3425, ih: 7953 }
  };

  function mmToPx(mm, dpi) { return Math.round((mm / 25.4) * dpi); }
  function fInt(n) { return Math.round(n).toLocaleString("en-US"); }
  function fDec(n, d) { return n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function cleanFloat(n, d) { return String(Number(n.toFixed(d))); }

  var app = document.getElementById("pdpi-app");
  if (!app) return;

  var els = {
    form: document.getElementById("pdpi-form"),
    unit: document.getElementById("pdpi-unit"),
    w: document.getElementById("pdpi-width"),
    h: document.getElementById("pdpi-height"),
    bleed: document.getElementById("pdpi-bleed"),
    safe: document.getElementById("pdpi-safe"),
    dpi: document.getElementById("pdpi-dpi"),
    iw: document.getElementById("pdpi-img-w"),
    ih: document.getElementById("pdpi-img-h"),
    alert: document.getElementById("pdpi-alert"),
    printMeta: document.getElementById("pdpi-print-meta"),
    printInputs: document.getElementById("pdpi-print-inputs"),
    outBleedPx: document.getElementById("pdpi-out-bleed-px"),
    outBleedMm: document.getElementById("pdpi-out-bleed-mm"),
    outBleedSide: document.getElementById("pdpi-out-bleed-side"),
    outTrimPx: document.getElementById("pdpi-out-trim-px"),
    outTrimMm: document.getElementById("pdpi-out-trim-mm"),
    outSafePx: document.getElementById("pdpi-out-safe-px"),
    outSafeMm: document.getElementById("pdpi-out-safe-mm"),
    outMp: document.getElementById("pdpi-out-mp"),
    outMb: document.getElementById("pdpi-out-mb"),
    photoBadge: document.getElementById("pdpi-photo-badge"),
    photoSub: document.getElementById("pdpi-photo-sub"),
    blueprint: document.getElementById("pdpi-blueprint"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-pdpi-preset]")),
    btnSwapOrient: document.getElementById("pdpi-swap-orient"),
    btnSample: document.getElementById("pdpi-load-sample"),
    btnReset: document.getElementById("pdpi-reset"),
    btnSvg: document.getElementById("pdpi-svg"),
    btnCopy: document.getElementById("pdpi-copy"),
    btnCsv: document.getElementById("pdpi-csv"),
    btnPrint: document.getElementById("pdpi-print"),
    feedback: document.getElementById("pdpi-feedback")
  };

  var prevUnit = els.unit ? (els.unit.value || "mm") : "mm";
  var lastRes = null;
  var fbTimer = null;

  function numVal(el, allowEmptyZero) {
    if (!el) return NaN;
    if (el.validity && el.validity.badInput) return NaN;
    var s = String(el.value || "").replace(/,/g, "").trim();
    if (s === "") return allowEmptyZero ? 0 : NaN;
    var n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }

  function setDisabled(dis) {
    [els.btnSvg, els.btnCopy, els.btnCsv, els.btnPrint].forEach(function (b) { if (b) b.disabled = dis; });
  }

  function setInvalidState(errText) {
    var na = msg("naValue", "—");
    els.alert.hidden = false;
    els.alert.textContent = errText;
    setDisabled(true);
    lastRes = null;
    [els.outBleedPx, els.outBleedMm, els.outBleedSide, els.outTrimPx, els.outTrimMm, els.outSafePx, els.outSafeMm, els.outMp, els.outMb].forEach(function (e) {
      if (e) e.textContent = na;
    });
    if (els.photoBadge) { els.photoBadge.className = "pdpi-photo-badge is-idle"; els.photoBadge.textContent = msg("photoStatusNone"); }
    if (els.photoSub) els.photoSub.textContent = "";
    if (els.printInputs) els.printInputs.textContent = "";
    clear(els.blueprint);
  }

  function convertUnitsOnSwitch() {
    var nextUnit = els.unit.value || "mm";
    if (nextUnit === prevUnit) return;
    var factor = (TO_MM[prevUnit] || 1) / (TO_MM[nextUnit] || 1);
    var dec = nextUnit === "in" ? 3 : (nextUnit === "cm" ? 2 : 1);
    [els.w, els.h, els.bleed, els.safe].forEach(function (el) {
      var v = numVal(el, false);
      if (Number.isFinite(v) && v >= 0) el.value = cleanFloat(v * factor, dec);
    });
    prevUnit = nextUnit;
  }

  function renderBlueprint(r) {
    clear(els.blueprint);
    var ns = "http://www.w3.org/2000/svg";
    var W = 500, H = 250;
    var maxDrawW = 340, maxDrawH = 180;
    var scale = Math.min(maxDrawW / r.bleedWmm, maxDrawH / r.bleedHmm);
    var bw = r.bleedWmm * scale, bh = r.bleedHmm * scale;
    var bx = (W - bw) / 2, by = (H - bh) / 2;
    var bOff = r.bleedMm * scale;
    var sOff = r.safeMm * scale;
    var tx = bx + bOff, ty = by + bOff, tw = Math.max(4, bw - 2 * bOff), th = Math.max(4, bh - 2 * bOff);
    var sx = tx + sOff, sy = ty + sOff, sw = Math.max(2, tw - 2 * sOff), sh = Math.max(2, th - 2 * sOff);

    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "pdpi-svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("aria-hidden", "true");

    function add(tag, attrs, txt) {
      var n = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
      if (txt !== undefined) n.textContent = txt;
      svg.appendChild(n);
    }

    add("rect", { x: bx.toFixed(1), y: by.toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1), fill: "var(--bg-primary)", stroke: "var(--pdpi-danger)", "stroke-width": 1.6, "stroke-dasharray": "5 3" });
    add("rect", { x: tx.toFixed(1), y: ty.toFixed(1), width: tw.toFixed(1), height: th.toFixed(1), fill: "var(--bg-card)", stroke: "var(--accent-primary)", "stroke-width": 2.2 });
    add("rect", { x: sx.toFixed(1), y: sy.toFixed(1), width: sw.toFixed(1), height: sh.toFixed(1), fill: "none", stroke: "var(--pdpi-success)", "stroke-width": 1.4, "stroke-dasharray": "4 3" });

    var cm = 14, gap = 6;
    [[tx, ty, -1, -1], [tx + tw, ty, 1, -1], [tx, ty + th, -1, 1], [tx + tw, ty + th, 1, 1]].forEach(function (c) {
      var cx = c[0], cy = c[1], dx = c[2], dy = c[3];
      var ox = (dx < 0 ? bx : bx + bw) + dx * gap;
      var oy = (dy < 0 ? by : by + bh) + dy * gap;
      add("line", { x1: ox.toFixed(1), y1: cy.toFixed(1), x2: (ox + dx * cm).toFixed(1), y2: cy.toFixed(1), stroke: "var(--text-primary)", "stroke-width": 1.4 });
      add("line", { x1: cx.toFixed(1), y1: oy.toFixed(1), x2: cx.toFixed(1), y2: (oy + dy * cm).toFixed(1), stroke: "var(--text-primary)", "stroke-width": 1.4 });
    });

    add("text", { x: (W / 2).toFixed(1), y: (H / 2 - 4).toFixed(1), fill: "var(--text-primary)", "font-size": 12, "font-weight": 700, "text-anchor": "middle" }, r.trimWmm.toFixed(1) + " × " + r.trimHmm.toFixed(1) + " mm");
    add("text", { x: (W / 2).toFixed(1), y: (H / 2 + 14).toFixed(1), fill: "var(--accent-primary)", "font-size": 11, "font-weight": 600, "text-anchor": "middle" }, fInt(r.bleedWpx) + " × " + fInt(r.bleedHpx) + " px @ " + r.dpi + " DPI");
    els.blueprint.appendChild(svg);
  }

  function render() {
    var unit = els.unit.value || "mm";
    var k = TO_MM[unit] || 1;
    var w = numVal(els.w, false), h = numVal(els.h, false);
    var bleed = numVal(els.bleed, true), safe = numVal(els.safe, true);
    var dpi = numVal(els.dpi, false);
    var iw = numVal(els.iw, true), ih = numVal(els.ih, true);

    if (![w, h, bleed, safe, dpi, iw, ih].every(Number.isFinite) || w <= 0 || h <= 0 || bleed < 0 || safe < 0 || dpi < 10 || dpi > 2400 || iw < 0 || ih < 0) {
      setInvalidState(msg("errInvalid")); return;
    }

    var trimWmm = w * k, trimHmm = h * k;
    var bleedMm = bleed * k, safeMm = safe * k;
    if (safeMm * 2 >= trimWmm || safeMm * 2 >= trimHmm) {
      setInvalidState(msg("errSafeTooBig")); return;
    }
    els.alert.hidden = true; els.alert.textContent = "";
    setDisabled(false);

    var bleedWmm = trimWmm + 2 * bleedMm;
    var bleedHmm = trimHmm + 2 * bleedMm;
    var safeWmm = trimWmm - 2 * safeMm;
    var safeHmm = trimHmm - 2 * safeMm;

    var trimWpx = mmToPx(trimWmm, dpi), trimHpx = mmToPx(trimHmm, dpi);
    var bleedWpx = mmToPx(bleedWmm, dpi), bleedHpx = mmToPx(bleedHmm, dpi);
    var safeWpx = mmToPx(safeWmm, dpi), safeHpx = mmToPx(safeHmm, dpi);
    var bleedPxPerSide = mmToPx(bleedMm, dpi);
    var mp = (bleedWpx * bleedHpx) / 1e6;
    var rgbMb = (bleedWpx * bleedHpx * 3) / (1024 * 1024);
    var cmykMb = (bleedWpx * bleedHpx * 4) / (1024 * 1024);

    lastRes = {
      unit: unit, dpi: dpi, trimWmm: trimWmm, trimHmm: trimHmm, bleedMm: bleedMm, safeMm: safeMm,
      bleedWmm: bleedWmm, bleedHmm: bleedHmm, safeWmm: safeWmm, safeHmm: safeHmm,
      trimWpx: trimWpx, trimHpx: trimHpx, bleedWpx: bleedWpx, bleedHpx: bleedHpx,
      safeWpx: safeWpx, safeHpx: safeHpx, bleedPxPerSide: bleedPxPerSide,
      mp: mp, rgbMb: rgbMb, cmykMb: cmykMb
    };

    els.outBleedPx.textContent = fInt(bleedWpx) + " × " + fInt(bleedHpx) + " px";
    els.outBleedMm.textContent = fDec(bleedWmm, 1) + " × " + fDec(bleedHmm, 1) + " mm (" + fDec(bleedWmm / 25.4, 2) + " × " + fDec(bleedHmm / 25.4, 2) + " in)";
    if (els.outBleedSide) els.outBleedSide.textContent = msg("bleedPxSide").replace("{px}", fInt(bleedPxPerSide));
    els.outTrimPx.textContent = fInt(trimWpx) + " × " + fInt(trimHpx) + " px";
    els.outTrimMm.textContent = fDec(trimWmm, 1) + " × " + fDec(trimHmm, 1) + " mm (" + fDec(trimWmm / 10, 2) + " × " + fDec(trimHmm / 10, 2) + " cm)";
    els.outSafePx.textContent = fInt(safeWpx) + " × " + fInt(safeHpx) + " px";
    els.outSafeMm.textContent = fDec(safeWmm, 1) + " × " + fDec(safeHmm, 1) + " mm";
    els.outMp.textContent = fDec(mp, 2) + " MP";
    els.outMb.textContent = "CMYK: " + fDec(cmykMb, 1) + " MB · RGB: " + fDec(rgbMb, 1) + " MB";

    if (iw > 0 && ih > 0) {
      var effDpi = Math.min(iw / (bleedWmm / 25.4), ih / (bleedHmm / 25.4));
      var dpiStr = Math.round(effDpi).toString();
      if (effDpi >= 285) {
        els.photoBadge.className = "pdpi-photo-badge";
        els.photoBadge.textContent = msg("photoStatusSharp").replace("{dpi}", dpiStr);
      } else if (effDpi >= 150) {
        els.photoBadge.className = "pdpi-photo-badge is-warn";
        els.photoBadge.textContent = msg("photoStatusGood").replace("{dpi}", dpiStr);
      } else if (effDpi >= 72) {
        els.photoBadge.className = "pdpi-photo-badge is-warn";
        els.photoBadge.textContent = msg("photoStatusDist").replace("{dpi}", dpiStr);
      } else {
        els.photoBadge.className = "pdpi-photo-badge is-low";
        els.photoBadge.textContent = msg("photoStatusLow").replace("{dpi}", dpiStr);
      }
      var maxW300 = (iw / 300) * 25.4;
      var maxH300 = (ih / 300) * 25.4;
      els.photoSub.textContent = msg("photoMaxSub").replace("{w}", fDec(maxW300, 1)).replace("{h}", fDec(maxH300, 1));
    } else {
      els.photoBadge.className = "pdpi-photo-badge is-idle";
      els.photoBadge.textContent = msg("photoStatusNone");
      els.photoSub.textContent = "";
    }

    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputs")
        .replace("{w}", trimWmm.toFixed(1)).replace("{h}", trimHmm.toFixed(1))
        .replace("{b}", bleedMm.toFixed(1)).replace("{s}", safeMm.toFixed(1))
        .replace("{dpi}", String(dpi));
    }
    renderBlueprint(lastRes);
  }

  function showFb(text) {
    if (!els.feedback) return;
    els.feedback.textContent = text;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-pdpi-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    prevUnit = p.unit;
    els.unit.value = p.unit; els.w.value = String(p.w); els.h.value = String(p.h);
    els.bleed.value = String(p.bleed); els.safe.value = String(p.safe); els.dpi.value = String(p.dpi);
    els.iw.value = String(p.iw); els.ih.value = String(p.ih);
    setPresetState(key);
    render();
  }

  /* Export Vector SVG Pre-Press Blueprint WITH 4 Corner Crop Marks */
  function exportSvgTemplate() {
    if (!lastRes) return;
    var r = lastRes;
    var pad = 8; // 8mm outer margin for crisp crop marks
    var cw = (r.bleedWmm + 2 * pad).toFixed(2);
    var ch = (r.bleedHmm + 2 * pad).toFixed(2);
    var bx = pad, by = pad;
    var tx = pad + r.bleedMm, ty = pad + r.bleedMm;
    var sx = tx + r.safeMm, sy = ty + r.safeMm;
    var cm = 5, gap = 2;

    var cropLines = [
      [tx, ty, -1, -1],
      [tx + r.trimWmm, ty, 1, -1],
      [tx, ty + r.trimHmm, -1, 1],
      [tx + r.trimWmm, ty + r.trimHmm, 1, 1]
    ].map(function (c) {
      var cx = c[0], cy = c[1], dx = c[2], dy = c[3];
      var ox = (dx < 0 ? bx : bx + r.bleedWmm) + dx * gap;
      var oy = (dy < 0 ? by : by + r.bleedHmm) + dy * gap;
      return (
        '    <line x1="' + ox.toFixed(2) + '" y1="' + cy.toFixed(2) + '" x2="' + (ox + dx * cm).toFixed(2) + '" y2="' + cy.toFixed(2) + '" stroke="#111111" stroke-width="0.25"/>\n' +
        '    <line x1="' + cx.toFixed(2) + '" y1="' + oy.toFixed(2) + '" x2="' + cx.toFixed(2) + '" y2="' + (oy + dy * cm).toFixed(2) + '" stroke="#111111" stroke-width="0.25"/>'
      );
    }).join("\n");

    var svg = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + cw + 'mm" height="' + ch + 'mm" viewBox="0 0 ' + cw + ' ' + ch + '">',
      '  <title>Eyelysis Pre-Press Template (' + r.trimWmm.toFixed(1) + 'x' + r.trimHmm.toFixed(1) + 'mm @ ' + r.dpi + ' DPI)</title>',
      '  <g id="crop-marks">',
      cropLines,
      '  </g>',
      '  <rect id="bleed-guide" x="' + bx.toFixed(2) + '" y="' + by.toFixed(2) + '" width="' + r.bleedWmm.toFixed(2) + '" height="' + r.bleedHmm.toFixed(2) + '" fill="none" stroke="#DC2626" stroke-width="0.35" stroke-dasharray="2 1"/>',
      '  <rect id="trim-guide" x="' + tx.toFixed(2) + '" y="' + ty.toFixed(2) + '" width="' + r.trimWmm.toFixed(2) + '" height="' + r.trimHmm.toFixed(2) + '" fill="none" stroke="#111111" stroke-width="0.35"/>',
      '  <rect id="safe-guide" x="' + sx.toFixed(2) + '" y="' + sy.toFixed(2) + '" width="' + r.safeWmm.toFixed(2) + '" height="' + r.safeHmm.toFixed(2) + '" fill="none" stroke="#059669" stroke-width="0.35" stroke-dasharray="2 1.5"/>',
      '</svg>'
    ].join("\n");
    var blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = "eyelysis-prepress-" + Math.round(r.trimWmm) + "x" + Math.round(r.trimHmm) + "mm.svg";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg("svgDoneMsg"));
  }

  function copySpecs() {
    if (!lastRes) return;
    var r = lastRes;
    var txt = [
      msg("summaryHeader"),
      "----------------------------------------",
      msg("kpiBleedPx") + ": " + fInt(r.bleedWpx) + " x " + fInt(r.bleedHpx) + " px (" + r.bleedWmm.toFixed(1) + " x " + r.bleedHmm.toFixed(1) + " mm | " + msg("bleedPxSide").replace("{px}", fInt(r.bleedPxPerSide)) + ")",
      msg("kpiTrimPx") + ": " + fInt(r.trimWpx) + " x " + fInt(r.trimHpx) + " px (" + r.trimWmm.toFixed(1) + " x " + r.trimHmm.toFixed(1) + " mm)",
      msg("kpiSafePx") + ": " + fInt(r.safeWpx) + " x " + fInt(r.safeHpx) + " px (" + r.safeWmm.toFixed(1) + " x " + r.safeHmm.toFixed(1) + " mm)",
      msg("lblDpi") + ": " + r.dpi + " DPI | " + r.mp.toFixed(2) + " MP | CMYK ~" + r.cmykMb.toFixed(1) + " MB"
    ].join("\n");
    function fb() {
      var ta = document.createElement("textarea");
      ta.value = txt; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.top = "-9999px";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      showFb(ok ? msg("copiedMsg") : msg("copyErrMsg"));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { showFb(msg("copiedMsg")); }, fb);
    } else { fb(); }
  }

  function exportCsv() {
    if (!lastRes) return;
    var r = lastRes;
    var rows = [
      [msg("csvHMetric"), msg("csvHVal"), msg("csvHNote")],
      [msg("kpiBleedPx"), r.bleedWpx + " x " + r.bleedHpx, r.bleedWmm.toFixed(1) + " x " + r.bleedHmm.toFixed(1) + " mm (" + msg("csvNoteBleedPx").replace("{px}", String(r.bleedPxPerSide)) + ")"],
      [msg("kpiTrimPx"), r.trimWpx + " x " + r.trimHpx, r.trimWmm.toFixed(1) + " x " + r.trimHmm.toFixed(1) + " mm"],
      [msg("kpiSafePx"), r.safeWpx + " x " + r.safeHpx, r.safeWmm.toFixed(1) + " x " + r.safeHmm.toFixed(1) + " mm"],
      [msg("lblDpi"), String(r.dpi), "DPI / PPI"],
      [msg("kpiMp"), r.mp.toFixed(2) + " MP", "CMYK " + r.cmykMb.toFixed(1) + " MB / RGB " + r.rgbMb.toFixed(1) + " MB"]
    ];
    var csv = "\uFEFF" + rows.map(function (row) {
      return row.map(function (c) {
        var s = String(c); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(",");
    }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = "eyelysis-print-dpi-specs.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg("csvDoneMsg"));
  }

  if (els.form) els.form.addEventListener("submit", function (e) { e.preventDefault(); });
  if (els.unit) {
    els.unit.addEventListener("change", function () {
      convertUnitsOnSwitch();
      setPresetState(null);
      render();
    });
  }
  [els.w, els.h, els.bleed, els.safe, els.dpi, els.iw, els.ih].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", function () { setPresetState(null); render(); });
    el.addEventListener("change", render);
  });
  if (els.btnSwapOrient) {
    els.btnSwapOrient.addEventListener("click", function () {
      var tmp = els.w.value;
      els.w.value = els.h.value;
      els.h.value = tmp;
      setPresetState(null);
      render();
    });
  }
  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-pdpi-preset")); }); });
  if (els.btnSample) els.btnSample.addEventListener("click", function () { applyPreset("a4"); });
  if (els.btnReset) els.btnReset.addEventListener("click", function () { applyPreset("a4"); });
  if (els.btnSvg) els.btnSvg.addEventListener("click", exportSvgTemplate);
  if (els.btnCopy) els.btnCopy.addEventListener("click", copySpecs);
  if (els.btnCsv) els.btnCsv.addEventListener("click", exportCsv);
  if (els.btnPrint) els.btnPrint.addEventListener("click", function () { if (lastRes) window.print(); });

  render();
})();
