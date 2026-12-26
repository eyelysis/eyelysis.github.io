(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var PRESETS = {
    gold: { hex: "#D4AA65" },
    obsidian: { hex: "#191C22" },
    richblack: { cmyk: { c: 40, m: 30, y: 30, k: 100 } },
    cyan: { hex: "#009FE3" },
    crimson: { hex: "#B91C1C" },
    forest: { hex: "#065F46" }
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function normHex(raw, allowShort) {
    var s = String(raw || "").trim().toUpperCase();
    if (!s.startsWith("#")) s = "#" + s;
    if (allowShort && /^#[0-9A-F]{3}$/.test(s)) {
      s = "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    return /^#[0-9A-F]{6}$/.test(s) ? s : null;
  }

  function hexToRgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex(r, g, b) {
    function h(v) { return clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0").toUpperCase(); }
    return "#" + h(r) + h(g) + h(b);
  }

  function rgbToCmyk(r, g, b) {
    var rf = r / 255, gf = g / 255, bf = b / 255;
    var k = 1 - Math.max(rf, gf, bf);
    if (k >= 0.9999) return { c: 0, m: 0, y: 0, k: 100 };
    var c = ((1 - rf - k) / (1 - k)) * 100;
    var m = ((1 - gf - k) / (1 - k)) * 100;
    var y = ((1 - bf - k) / (1 - k)) * 100;
    return { c: Math.round(c), m: Math.round(m), y: Math.round(y), k: Math.round(k * 100) };
  }

  function cmykToRgb(c, m, y, k) {
    var cf = c / 100, mf = m / 100, yf = y / 100, kf = k / 100;
    return {
      r: Math.round(255 * (1 - cf) * (1 - kf)),
      g: Math.round(255 * (1 - mf) * (1 - kf)),
      b: Math.round(255 * (1 - yf) * (1 - kf))
    };
  }

  function rgbToHsl(r, g, b) {
    var rf = r / 255, gf = g / 255, bf = b / 255;
    var max = Math.max(rf, gf, bf), min = Math.min(rf, gf, bf);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rf) h = (gf - bf) / d + (gf < bf ? 6 : 0);
      else if (max === gf) h = (bf - rf) / d + 2;
      else h = (rf - gf) / d + 4;
      h *= 60;
    }
    return { h: Math.round(h) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function hslToRgb(h, s, l) {
    var hn = ((h % 360) + 360) % 360;
    var sn = clamp(s, 0, 100) / 100;
    var ln = clamp(l, 0, 100) / 100;
    var c = (1 - Math.abs(2 * ln - 1)) * sn;
    var x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    var m = ln - c / 2;
    var r = 0, g = 0, b = 0;
    if (hn < 60) { r = c; g = x; }
    else if (hn < 120) { r = x; g = c; }
    else if (hn < 180) { g = c; b = x; }
    else if (hn < 240) { g = x; b = c; }
    else if (hn < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
  }

  function rgbToHsv(r, g, b) {
    var rf = r / 255, gf = g / 255, bf = b / 255;
    var max = Math.max(rf, gf, bf), min = Math.min(rf, gf, bf);
    var d = max - min, h = 0;
    var s = max === 0 ? 0 : d / max;
    if (d !== 0) {
      if (max === rf) h = (gf - bf) / d + (gf < bf ? 6 : 0);
      else if (max === gf) h = (bf - rf) / d + 2;
      else h = (rf - gf) / d + 4;
      h *= 60;
    }
    return { h: Math.round(h) % 360, s: Math.round(s * 100), v: Math.round(max * 100) };
  }

  function relLum(r, g, b) {
    function lin(v) { var s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function mixRgb(a, b, t) {
    return {
      r: Math.round(a.r + (b.r - a.r) * t),
      g: Math.round(a.g + (b.g - a.g) * t),
      b: Math.round(a.b + (b.b - a.b) * t)
    };
  }

  function clampCmykToTac(cmyk, maxTac) {
    var c = cmyk.c, m = cmyk.m, y = cmyk.y, k = cmyk.k;
    var tac = c + m + y + k;
    if (tac <= maxTac) return cmyk;
    var kNew = Math.min(100, k);
    var remain = Math.max(0, maxTac - kNew);
    var cmySum = c + m + y;
    if (cmySum <= 0) return { c: 0, m: 0, y: 0, k: Math.min(maxTac, kNew) };
    var ratio = remain / cmySum;
    var nc = Math.floor(c * ratio);
    var nm = Math.floor(m * ratio);
    var ny = Math.floor(y * ratio);
    return { c: nc, m: nm, y: ny, k: kNew };
  }

  var app = document.getElementById("cconv-app");
  if (!app) return;

  var els = {
    form: document.getElementById("cconv-form"),
    alert: document.getElementById("cconv-alert"),
    printMeta: document.getElementById("cconv-print-meta"),
    heroSwatch: document.getElementById("cconv-hero-swatch"),
    heroHex: document.getElementById("cconv-hero-hex"),
    crWhite: document.getElementById("cconv-cr-white"),
    crBlack: document.getElementById("cconv-cr-black"),
    outTac: document.getElementById("cconv-out-tac"),
    tacBar: document.getElementById("cconv-tac-bar"),
    tacStatus: document.getElementById("cconv-tac-status"),
    gamutNote: document.getElementById("cconv-gamut-note"),
    btnClampTac: document.getElementById("cconv-clamp-tac"),
    picker: document.getElementById("cconv-picker"),
    hex: document.getElementById("cconv-hex"),
    r: document.getElementById("cconv-r"),
    g: document.getElementById("cconv-g"),
    b: document.getElementById("cconv-b"),
    c: document.getElementById("cconv-c"),
    m: document.getElementById("cconv-m"),
    y: document.getElementById("cconv-y"),
    k: document.getElementById("cconv-k"),
    h: document.getElementById("cconv-h"),
    s: document.getElementById("cconv-s"),
    l: document.getElementById("cconv-l"),
    outHsv: document.getElementById("cconv-out-hsv"),
    snippets: document.getElementById("cconv-snippets"),
    ramp: document.getElementById("cconv-ramp"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-cconv-preset]")),
    btnSample: document.getElementById("cconv-load-sample"),
    btnReset: document.getElementById("cconv-reset"),
    btnCopyAll: document.getElementById("cconv-copy-all"),
    btnCopyCss: document.getElementById("cconv-copy-css"),
    btnCsv: document.getElementById("cconv-csv"),
    btnSvg: document.getElementById("cconv-svg"),
    btnPrint: document.getElementById("cconv-print"),
    feedback: document.getElementById("cconv-feedback")
  };

  var state = null;
  var fbTimer = null;

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function showFb(t) {
    els.feedback.textContent = t;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }
  function setDisabled(dis) {
    [els.btnCopyAll, els.btnCopyCss, els.btnCsv, els.btnSvg, els.btnPrint].forEach(function (b) { if (b) b.disabled = dis; });
  }

  function copyStr(str, feedbackTxt) {
    function fb() {
      var ta = document.createElement("textarea");
      ta.value = str; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.top = "-9999px";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      showFb(ok ? feedbackTxt : msg("fbCopyErr"));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).then(function () { showFb(feedbackTxt); }, fb);
    } else { fb(); }
  }

  function buildRamp(rgb) {
    var white = { r: 255, g: 255, b: 255 }, black = { r: 0, g: 0, b: 0 };
    var defs = [
      { label: "100", col: mixRgb(rgb, white, 0.78), base: false },
      { label: "200", col: mixRgb(rgb, white, 0.58), base: false },
      { label: "300", col: mixRgb(rgb, white, 0.36), base: false },
      { label: "400", col: mixRgb(rgb, white, 0.18), base: false },
      { label: "500", col: rgb, base: true },
      { label: "600", col: mixRgb(rgb, black, 0.18), base: false },
      { label: "700", col: mixRgb(rgb, black, 0.36), base: false },
      { label: "800", col: mixRgb(rgb, black, 0.56), base: false },
      { label: "900", col: mixRgb(rgb, black, 0.76), base: false }
    ];
    return defs.map(function (d) {
      return { step: d.label, base: d.base, hex: rgbToHex(d.col.r, d.col.g, d.col.b) };
    });
  }

  function syncFromRgb(rgb, skipSource, exactCmyk) {
    els.alert.hidden = true;
    setDisabled(false);

    var hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    var cmyk = exactCmyk || rgbToCmyk(rgb.r, rgb.g, rgb.b);
    var hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    var hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    var tac = cmyk.c + cmyk.m + cmyk.y + cmyk.k;
    var ramp = buildRamp(rgb);

    if (skipSource !== "hex") els.hex.value = hex;
    els.picker.value = hex;
    if (skipSource !== "rgb") {
      els.r.value = String(rgb.r); els.g.value = String(rgb.g); els.b.value = String(rgb.b);
    }
    if (skipSource !== "cmyk") {
      els.c.value = String(cmyk.c); els.m.value = String(cmyk.m); els.y.value = String(cmyk.y); els.k.value = String(cmyk.k);
    }
    if (skipSource !== "hsl") {
      els.h.value = String(hsl.h); els.s.value = String(hsl.s); els.l.value = String(hsl.l);
    }

    var lum = relLum(rgb.r, rgb.g, rgb.b);
    var crW = (1.05) / (lum + 0.05);
    var crB = (lum + 0.05) / 0.05;

    els.heroSwatch.style.backgroundColor = hex;
    els.heroHex.style.color = crW >= crB ? "#F6F2E9" : "#191C22";
    els.heroHex.textContent = hex;
    els.crWhite.textContent = msg("contrastWhite") + ": " + crW.toFixed(2) + ":1";
    els.crBlack.textContent = msg("contrastBlack") + ": " + crB.toFixed(2) + ":1";
    els.outHsv.textContent = "hsv(" + hsv.h + "°, " + hsv.s + "%, " + hsv.v + "%)";

    // TAC Gauge & Auto-Clamp button
    els.outTac.textContent = tac + "%";
    els.tacBar.style.width = Math.min(100, (tac / 400) * 100).toFixed(1) + "%";
    if (els.btnClampTac) els.btnClampTac.hidden = (tac <= 300);

    if (tac > 300) {
      els.tacBar.style.backgroundColor = "var(--cconv-danger)";
      els.tacStatus.className = "cconv-tac-status is-danger";
      els.tacStatus.textContent = msg("tacHigh");
    } else if (tac > 240) {
      els.tacBar.style.backgroundColor = "var(--cconv-warn)";
      els.tacStatus.className = "cconv-tac-status is-warn";
      els.tacStatus.textContent = msg("tacCoated");
    } else {
      els.tacBar.style.backgroundColor = "var(--cconv-success)";
      els.tacStatus.className = "cconv-tac-status";
      els.tacStatus.textContent = msg("tacSafe");
    }

    var highChroma = hsv.s >= 82 && hsv.v >= 78 && ((hsl.h >= 90 && hsl.h <= 165) || (hsl.h >= 210 && hsl.h <= 325));
    els.gamutNote.textContent = highChroma ? msg("gamutShift") : msg("gamutSafe");

    var snippets = [
      hex,
      "rgb(" + rgb.r + ", " + rgb.g + ", " + rgb.b + ")",
      "cmyk(" + cmyk.c + "%, " + cmyk.m + "%, " + cmyk.y + "%, " + cmyk.k + "%)",
      "hsl(" + hsl.h + ", " + hsl.s + "%, " + hsl.l + "%)",
      "hsv(" + hsv.h + ", " + hsv.s + "%, " + hsv.v + "%)"
    ];

    clear(els.snippets);
    snippets.forEach(function (val) {
      var box = document.createElement("div");
      box.className = "cconv-snip";
      var code = document.createElement("code");
      code.setAttribute("dir", "ltr");
      code.textContent = val;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cconv-snip-btn";
      btn.textContent = msg("btnCopy");
      btn.addEventListener("click", function () {
        copyStr(val, msg("fbCopied").replace("{val}", val));
      });
      box.appendChild(code);
      box.appendChild(btn);
      els.snippets.appendChild(box);
    });

    clear(els.ramp);
    ramp.forEach(function (step) {
      var card = document.createElement("div");
      card.className = "cconv-ramp-card" + (step.base ? " is-base" : "");

      var sw = document.createElement("span");
      sw.className = "cconv-ramp-sw";
      sw.style.backgroundColor = step.hex;

      var meta = document.createElement("div");
      meta.className = "cconv-ramp-meta";
      var st = document.createElement("span");
      st.className = "cconv-ramp-step";
      st.textContent = step.step;
      var hx = document.createElement("span");
      hx.className = "cconv-ramp-hex";
      hx.setAttribute("dir", "ltr");
      hx.textContent = step.hex;
      meta.appendChild(st);
      meta.appendChild(hx);

      var acts = document.createElement("div");
      acts.className = "cconv-ramp-acts";

      var loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "cconv-ramp-mini";
      loadBtn.textContent = msg("btnLoadSwatch");
      loadBtn.addEventListener("click", function () {
        setPresetState(null);
        syncFromRgb(hexToRgb(step.hex), null, null);
      });

      var copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "cconv-ramp-mini";
      copyBtn.textContent = msg("btnCopy");
      copyBtn.addEventListener("click", function () {
        copyStr(step.hex, msg("fbCopied").replace("{val}", step.hex));
      });

      acts.appendChild(loadBtn);
      acts.appendChild(copyBtn);
      card.appendChild(sw);
      card.appendChild(meta);
      card.appendChild(acts);
      els.ramp.appendChild(card);
    });

    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    state = { hex: hex, rgb: rgb, cmyk: cmyk, hsl: hsl, hsv: hsv, tac: tac, ramp: ramp };
  }

  function num(el) {
    if (!el || (el.validity && el.validity.badInput)) return NaN;
    var s = String(el.value || "").trim();
    return s === "" ? NaN : Number(s);
  }

  function showErr(key) {
    var na = msg("naValue", "—");
    els.alert.hidden = false;
    els.alert.textContent = msg(key);
    setDisabled(true);
    state = null;
    els.heroHex.textContent = na;
    els.crWhite.textContent = msg("contrastWhite") + ": " + na;
    els.crBlack.textContent = msg("contrastBlack") + ": " + na;
    els.outTac.textContent = na;
    els.tacBar.style.width = "0%";
    els.tacStatus.className = "cconv-tac-status is-danger";
    els.tacStatus.textContent = msg(key);
    els.gamutNote.textContent = "";
    if (els.btnClampTac) els.btnClampTac.hidden = true;
    els.outHsv.textContent = na;
    clear(els.snippets);
    clear(els.ramp);
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-cconv-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key] || PRESETS.gold;
    setPresetState(key);
    if (p.cmyk) {
      syncFromRgb(cmykToRgb(p.cmyk.c, p.cmyk.m, p.cmyk.y, p.cmyk.k), null, { c: p.cmyk.c, m: p.cmyk.m, y: p.cmyk.y, k: p.cmyk.k });
    } else {
      syncFromRgb(hexToRgb(p.hex), null, null);
    }
  }

  if (els.form) els.form.addEventListener("submit", function (e) { e.preventDefault(); });

  els.picker.addEventListener("input", function () {
    setPresetState(null);
    syncFromRgb(hexToRgb(els.picker.value.toUpperCase()), null, null);
  });

  // Only sync 6-digit HEX while typing (prevents premature 3-digit jump at #D4A); accept 3-digit shorthand on blur/change!
  els.hex.addEventListener("input", function () {
    setPresetState(null);
    var v6 = normHex(els.hex.value, false);
    if (v6) {
      syncFromRgb(hexToRgb(v6), "hex", null);
      return;
    }
    var rawClean = String(els.hex.value || "").trim().replace(/^#/, "");
    if (/^[0-9A-Fa-f]{0,5}$/.test(rawClean)) {
      els.alert.hidden = true;
      setDisabled(true);
      state = null;
      return;
    }
    showErr("errHex");
  });

  els.hex.addEventListener("change", function () {
    var valid = normHex(els.hex.value, true);
    if (!valid) { showErr("errHex"); return; }
    syncFromRgb(hexToRgb(valid), null, null);
  });

  [els.r, els.g, els.b].forEach(function (el) {
    el.addEventListener("input", function () {
      setPresetState(null);
      var r = num(els.r), g = num(els.g), b = num(els.b);
      if (![r, g, b].every(Number.isFinite) || r < 0 || r > 255 || g < 0 || g > 255 || b < 0 || b > 255) {
        showErr("errRange"); return;
      }
      syncFromRgb({ r: Math.round(r), g: Math.round(g), b: Math.round(b) }, "rgb", null);
    });
  });

  [els.c, els.m, els.y, els.k].forEach(function (el) {
    el.addEventListener("input", function () {
      setPresetState(null);
      var c = num(els.c), m = num(els.m), y = num(els.y), k = num(els.k);
      if (![c, m, y, k].every(Number.isFinite) || c < 0 || c > 100 || m < 0 || m > 100 || y < 0 || y > 100 || k < 0 || k > 100) {
        showErr("errRange"); return;
      }
      syncFromRgb(cmykToRgb(c, m, y, k), "cmyk", { c: Math.round(c), m: Math.round(m), y: Math.round(y), k: Math.round(k) });
    });
  });

  [els.h, els.s, els.l].forEach(function (el) {
    el.addEventListener("input", function () {
      setPresetState(null);
      var h = num(els.h), s = num(els.s), l = num(els.l);
      if (![h, s, l].every(Number.isFinite) || h < 0 || h > 360 || s < 0 || s > 100 || l < 0 || l > 100) {
        showErr("errRange"); return;
      }
      syncFromRgb(hslToRgb(h, s, l), "hsl", null);
    });
  });

  if (els.btnClampTac) {
    els.btnClampTac.addEventListener("click", function () {
      if (!state || state.tac <= 300) return;
      var clamped = clampCmykToTac(state.cmyk, 300);
      setPresetState(null);
      syncFromRgb(cmykToRgb(clamped.c, clamped.m, clamped.y, clamped.k), null, clamped);
      var newTac = clamped.c + clamped.m + clamped.y + clamped.k;
      showFb(msg("fbClamped").replace("{tac}", String(newTac)).replace("{c}", String(clamped.c)).replace("{m}", String(clamped.m)).replace("{y}", String(clamped.y)).replace("{k}", String(clamped.k)));
    });
  }

  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-cconv-preset")); }); });
  els.btnSample.addEventListener("click", function () { applyPreset("gold"); });
  els.btnReset.addEventListener("click", function () { applyPreset("gold"); });

  els.btnCopyAll.addEventListener("click", function () {
    if (!state) return;
    var s = state;
    var txt = [
      msg("summaryHeader"),
      "----------------------------------------",
      "HEX: " + s.hex,
      "RGB: rgb(" + s.rgb.r + ", " + s.rgb.g + ", " + s.rgb.b + ")",
      "CMYK: cmyk(" + s.cmyk.c + "%, " + s.cmyk.m + "%, " + s.cmyk.y + "%, " + s.cmyk.k + "%)",
      "TAC: " + s.tac + "%",
      "HSL: hsl(" + s.hsl.h + ", " + s.hsl.s + "%, " + s.hsl.l + "%)",
      "HSV: hsv(" + s.hsv.h + ", " + s.hsv.s + "%, " + s.hsv.v + "%)"
    ].join("\n");
    copyStr(txt, msg("fbCopiedAll"));
  });

  els.btnCopyCss.addEventListener("click", function () {
    if (!state) return;
    var lines = [":root {"].concat(state.ramp.map(function (r) {
      return "  --color-" + r.step + ": " + r.hex + ";";
    })).concat(["}"]);
    copyStr(lines.join("\n"), msg("fbCopiedCss"));
  });

  els.btnCsv.addEventListener("click", function () {
    if (!state) return;
    var s = state;
    var rows = [
      [msg("csvHModel"), msg("csvHVal"), msg("csvHNote")],
      ["HEX", s.hex, msg("csvNoteHex")],
      ["RGB", "rgb(" + s.rgb.r + ", " + s.rgb.g + ", " + s.rgb.b + ")", msg("csvNoteRgb")],
      ["CMYK", "cmyk(" + s.cmyk.c + "%, " + s.cmyk.m + "%, " + s.cmyk.y + "%, " + s.cmyk.k + "%)", msg("csvNoteCmyk")],
      ["TAC", s.tac + "%", msg("csvNoteTac")],
      ["HSL", "hsl(" + s.hsl.h + ", " + s.hsl.s + "%, " + s.hsl.l + "%)", msg("csvNoteHsl")],
      ["HSV", "hsv(" + s.hsv.h + ", " + s.hsv.s + "%, " + s.hsv.v + "%)", msg("csvNoteHsv")]
    ];
    var csv = "\uFEFF" + rows.map(function (r) {
      return r.map(function (c) { var v = String(c); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",");
    }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = "eyelysis-color-spec-" + s.hex.slice(1) + ".csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg("fbCsv"));
  });

  els.btnSvg.addEventListener("click", function () {
    if (!state) return;
    var s = state;
    var rampRects = s.ramp.map(function (step, idx) {
      var x = 20 + idx * 84;
      return '<rect x="' + x + '" y="168" width="76" height="44" rx="6" fill="' + step.hex + '" stroke="#383D46" stroke-width="1"/>' +
        '<text x="' + (x + 38) + '" y="226" fill="#C5C1B8" font-family="monospace" font-size="10" text-anchor="middle">' + step.hex + '</text>';
    }).join("");
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="250" viewBox="0 0 800 250">' +
      '<rect width="800" height="250" fill="#191C22"/>' +
      '<rect x="20" y="20" width="220" height="126" rx="12" fill="' + s.hex + '" stroke="#D4AA65" stroke-width="2"/>' +
      '<text x="264" y="48" fill="#D4AA65" font-family="sans-serif" font-size="13" font-weight="700">EYELYSIS COLOR SPEC</text>' +
      '<text x="264" y="80" fill="#F6F2E9" font-family="monospace" font-size="24" font-weight="700">' + s.hex + '</text>' +
      '<text x="264" y="106" fill="#C5C1B8" font-family="monospace" font-size="13">RGB: ' + s.rgb.r + ', ' + s.rgb.g + ', ' + s.rgb.b + '  |  HSL: ' + s.hsl.h + '°, ' + s.hsl.s + '%, ' + s.hsl.l + '%</text>' +
      '<text x="264" y="130" fill="#F1D396" font-family="monospace" font-size="13">CMYK: ' + s.cmyk.c + '%, ' + s.cmyk.m + '%, ' + s.cmyk.y + '%, ' + s.cmyk.k + '%  |  TAC: ' + s.tac + '%</text>' +
      rampRects + '</svg>';
    var blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = "eyelysis-color-" + s.hex.slice(1) + ".svg";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg("fbSvg"));
  });

  els.btnPrint.addEventListener("click", function () { if (state) window.print(); });

  applyPreset("gold");
})();
