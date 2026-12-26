(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var PRESETS = {
    eyelysis: { fg: "#D4AA65", bg: "#191C22", harmony: "analogous" },
    navy: { fg: "#1D4ED8", bg: "#F8FAFC", harmony: "complementary" },
    earth: { fg: "#9A3412", bg: "#FEFCE8", harmony: "split" }
  };

  function normalizeHex(raw) {
    var s = String(raw || "").trim().toUpperCase();
    if (!s.startsWith("#")) s = "#" + s;
    if (/^#[0-9A-F]{3}$/.test(s)) {
      s = "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    return /^#[0-9A-F]{6}$/.test(s) ? s : null;
  }

  function hexToRgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex(r, g, b) {
    function c(v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0").toUpperCase(); }
    return "#" + c(r) + c(g) + c(b);
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s * 100, l: l * 100 };
  }

  function formatColorSpecs(hex) {
    var rgb = hexToRgb(hex);
    var hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    return "rgb(" + rgb.r + ", " + rgb.g + ", " + rgb.b + ") · hsl(" + Math.round(hsl.h) + "°, " + Math.round(hsl.s) + "%, " + Math.round(hsl.l) + "%)";
  }

  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(100, s)) / 100;
    l = Math.max(0, Math.min(100, l)) / 100;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = l - c / 2;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }

  function relLuminance(hex) {
    var rgb = hexToRgb(hex);
    function lin(v) {
      var s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
  }

  function contrastRatio(h1, h2) {
    var l1 = relLuminance(h1), l2 = relLuminance(h2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function buildPalette(primaryHex, bgHex, harmony) {
    var rgb = hexToRgb(primaryHex);
    var hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    var secHex, accHex;
    if (harmony === "analogous") {
      secHex = hslToHex(hsl.h + 24, Math.min(90, hsl.s), Math.min(78, hsl.l + 12));
      accHex = hslToHex(hsl.h - 24, Math.max(25, hsl.s - 8), Math.max(28, hsl.l - 12));
    } else if (harmony === "triadic") {
      secHex = hslToHex(hsl.h + 120, Math.min(82, hsl.s), hsl.l);
      accHex = hslToHex(hsl.h + 240, Math.min(82, hsl.s), hsl.l);
    } else if (harmony === "monochromatic") {
      secHex = hslToHex(hsl.h, hsl.s, Math.min(86, hsl.l + 18));
      accHex = hslToHex(hsl.h, hsl.s, Math.max(20, hsl.l - 18));
    } else if (harmony === "split") {
      secHex = hslToHex(hsl.h + 150, Math.min(82, hsl.s), hsl.l);
      accHex = hslToHex(hsl.h + 210, Math.min(82, hsl.s), hsl.l);
    } else {
      secHex = hslToHex(hsl.h + 180, Math.min(85, hsl.s), hsl.l);
      accHex = hslToHex(hsl.h + 180, Math.max(25, hsl.s - 15), Math.min(80, hsl.l + 18));
    }
    var darkSurface = relLuminance(bgHex) < 0.2 ? bgHex : hslToHex(hsl.h, Math.min(22, hsl.s), 12);
    var lightSurface = relLuminance(bgHex) > 0.7 ? bgHex : hslToHex(hsl.h, Math.min(25, hsl.s), 95);
    return [
      { key: "primary", role: msg("rolePrimary"), hex: primaryHex },
      { key: "secondary", role: msg("roleSecondary"), hex: secHex },
      { key: "accent", role: msg("roleAccent"), hex: accHex },
      { key: "dark", role: msg("roleDark"), hex: darkSurface },
      { key: "light", role: msg("roleLight"), hex: lightSurface }
    ];
  }

  function findAccessibleShade(fgHex, bgHex, targetRatio) {
    var rgb = hexToRgb(fgHex);
    var hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    var bestHex = null;
    var bestDist = 999;
    for (var l = 0; l <= 100; l += 1) {
      var cand = hslToHex(hsl.h, hsl.s, l);
      var r = contrastRatio(cand, bgHex);
      if (r >= targetRatio) {
        var dist = Math.abs(l - hsl.l);
        if (dist < bestDist) {
          bestDist = dist;
          bestHex = cand;
        }
      }
    }
    return bestHex;
  }

  var app = document.getElementById("wcag-app");
  if (!app) return;

  var els = {
    fgPicker: document.getElementById("wcag-fg-picker"),
    fgHex: document.getElementById("wcag-fg-hex"),
    fgSpecs: document.getElementById("wcag-fg-specs"),
    bgPicker: document.getElementById("wcag-bg-picker"),
    bgHex: document.getElementById("wcag-bg-hex"),
    bgSpecs: document.getElementById("wcag-bg-specs"),
    harmony: document.getElementById("wcag-harmony"),
    alert: document.getElementById("wcag-alert"),
    ratio: document.getElementById("wcag-out-ratio"),
    bAan: document.getElementById("wcag-b-aan"), sAan: document.getElementById("wcag-s-aan"),
    bAal: document.getElementById("wcag-b-aal"), sAal: document.getElementById("wcag-s-aal"),
    bAaan: document.getElementById("wcag-b-aaan"), sAaan: document.getElementById("wcag-s-aaan"),
    bUi: document.getElementById("wcag-b-ui"), sUi: document.getElementById("wcag-s-ui"),
    preview: document.getElementById("wcag-preview-surface"),
    previewBtn: document.getElementById("wcag-preview-btn"),
    swatches: document.getElementById("wcag-swatches-grid"),
    mHead: document.getElementById("wcag-matrix-head"),
    mBody: document.getElementById("wcag-matrix-body"),
    feedback: document.getElementById("wcag-feedback"),
    printMeta: document.getElementById("wcag-print-meta"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-wcag-preset]")),
    btnSwap: document.getElementById("wcag-swap"),
    btnAutoFix: document.getElementById("wcag-autofix"),
    btnAutoFixAaa: document.getElementById("wcag-autofix-aaa"),
    btnSample: document.getElementById("wcag-load-sample"),
    btnReset: document.getElementById("wcag-reset"),
    btnCss: document.getElementById("wcag-copy-css"),
    btnJson: document.getElementById("wcag-copy-json"),
    btnSvg: document.getElementById("wcag-export-svg"),
    btnPrint: document.getElementById("wcag-print-pdf")
  };

  var currentPalette = [];
  var isValidPair = true;
  var fbTimer = null;

  function showFb(text) {
    if (!els.feedback) return;
    els.feedback.textContent = text;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }

  function setActionButtonsDisabled(dis) {
    [els.btnSwap, els.btnAutoFix, els.btnAutoFixAaa, els.btnCss, els.btnJson, els.btnSvg, els.btnPrint].forEach(function (b) {
      if (b) b.disabled = dis;
    });
  }

  function copyText(text, successMsg) {
    function fbCopy() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      showFb(ok ? successMsg : msg("copyErr"));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { showFb(successMsg); }, fbCopy);
    } else {
      fbCopy();
    }
  }

  function setBadge(box, labelEl, ok) {
    if (!box || !labelEl) return;
    box.classList.toggle("is-fail", !ok);
    labelEl.textContent = ok ? msg("passLabel") : msg("failLabel");
  }

  function renderPaletteAndMatrix(fg, bg) {
    var harm = els.harmony ? els.harmony.value : "analogous";
    currentPalette = buildPalette(fg, bg, harm);

    clear(els.swatches);
    currentPalette.forEach(function (sw) {
      var card = document.createElement("div");
      card.className = "wcag-swatch-card";

      var col = document.createElement("span");
      col.className = "wcag-swatch-color";
      col.style.backgroundColor = sw.hex;

      var meta = document.createElement("div");
      meta.className = "wcag-swatch-meta";

      var top = document.createElement("div");
      top.className = "wcag-swatch-top";

      var role = document.createElement("span");
      role.className = "wcag-swatch-role";
      role.textContent = sw.role;

      var hex = document.createElement("span");
      hex.className = "wcag-swatch-hex";
      hex.setAttribute("dir", "ltr");
      hex.textContent = sw.hex;

      top.appendChild(role);
      top.appendChild(hex);

      var acts = document.createElement("div");
      acts.className = "wcag-swatch-actions";

      var bFg = document.createElement("button");
      bFg.type = "button";
      bFg.className = "wcag-mini-btn";
      bFg.textContent = msg("btnSetFg");
      bFg.addEventListener("click", function () {
        els.fgHex.value = sw.hex;
        els.fgPicker.value = sw.hex;
        setPresetState(null);
        render();
      });

      var bBg = document.createElement("button");
      bBg.type = "button";
      bBg.className = "wcag-mini-btn";
      bBg.textContent = msg("btnSetBg");
      bBg.addEventListener("click", function () {
        els.bgHex.value = sw.hex;
        els.bgPicker.value = sw.hex;
        setPresetState(null);
        render();
      });

      var bCopy = document.createElement("button");
      bCopy.type = "button";
      bCopy.className = "wcag-mini-btn";
      bCopy.textContent = msg("btnCopyHex");
      bCopy.addEventListener("click", function () {
        copyText(sw.hex, msg("copiedHex").replace("{hex}", sw.hex));
      });

      acts.appendChild(bFg);
      acts.appendChild(bBg);
      acts.appendChild(bCopy);
      meta.appendChild(top);
      meta.appendChild(acts);
      card.appendChild(col);
      card.appendChild(meta);
      els.swatches.appendChild(card);
    });

    clear(els.mHead);
    clear(els.mBody);
    var hr = document.createElement("tr");
    var corner = document.createElement("th");
    corner.setAttribute("scope", "col");
    corner.textContent = msg("colCorner");
    hr.appendChild(corner);
    currentPalette.forEach(function (colItem) {
      var th = document.createElement("th");
      th.setAttribute("scope", "col");
      th.setAttribute("dir", "ltr");
      th.textContent = colItem.hex;
      hr.appendChild(th);
    });
    els.mHead.appendChild(hr);

    currentPalette.forEach(function (rowItem) {
      var tr = document.createElement("tr");
      var th = document.createElement("th");
      th.setAttribute("scope", "row");
      th.setAttribute("dir", "ltr");
      th.textContent = rowItem.hex;
      tr.appendChild(th);

      currentPalette.forEach(function (colItem) {
        var td = document.createElement("td");
        var chip = document.createElement("span");
        chip.setAttribute("dir", "ltr");
        if (rowItem.hex === colItem.hex) {
          chip.className = "wcag-m-chip is-same";
          chip.setAttribute("title", msg("sameColorLabel"));
          chip.textContent = msg("sameColorDash");
        } else {
          var r = contrastRatio(rowItem.hex, colItem.hex);
          chip.className = "wcag-m-chip";
          chip.style.backgroundColor = colItem.hex;
          chip.style.color = rowItem.hex;
          var grade = r >= 7 ? "AAA" : (r >= 4.5 ? "AA" : (r >= 3 ? "AA18" : "FAIL"));
          chip.textContent = r.toFixed(1) + " (" + grade + ")";
        }
        td.appendChild(chip);
        tr.appendChild(td);
      });
      els.mBody.appendChild(tr);
    });
  }

  function render() {
    var fg = normalizeHex(els.fgHex.value);
    var bg = normalizeHex(els.bgHex.value);
    if (!fg || !bg) {
      isValidPair = false;
      setActionButtonsDisabled(true);
      els.alert.hidden = false;
      els.alert.textContent = msg("errHex");
      els.ratio.textContent = msg("sameColorDash");
      if (els.fgSpecs) els.fgSpecs.textContent = fg ? formatColorSpecs(fg) : msg("sameColorDash");
      if (els.bgSpecs) els.bgSpecs.textContent = bg ? formatColorSpecs(bg) : msg("sameColorDash");
      return;
    }
    isValidPair = true;
    setActionButtonsDisabled(false);
    els.alert.hidden = true;
    els.alert.textContent = "";
    els.fgPicker.value = fg;
    els.bgPicker.value = bg;
    if (els.fgSpecs) els.fgSpecs.textContent = formatColorSpecs(fg);
    if (els.bgSpecs) els.bgSpecs.textContent = formatColorSpecs(bg);

    var ratio = contrastRatio(fg, bg);
    els.ratio.textContent = ratio.toFixed(2) + ":1";
    setBadge(els.bAan, els.sAan, ratio >= 4.5);
    setBadge(els.bAal, els.sAal, ratio >= 3.0);
    setBadge(els.bAaan, els.sAaan, ratio >= 7.0);
    setBadge(els.bUi, els.sUi, ratio >= 3.0);

    if (els.preview) {
      els.preview.style.backgroundColor = bg;
      els.preview.style.color = fg;
    }
    if (els.previewBtn) {
      els.previewBtn.style.backgroundColor = fg;
      els.previewBtn.style.color = bg;
    }
    if (els.printMeta) {
      els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    }

    renderPaletteAndMatrix(fg, bg);
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-wcag-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    els.fgHex.value = p.fg;
    els.bgHex.value = p.bg;
    if (els.harmony) els.harmony.value = p.harmony;
    setPresetState(key);
    render();
  }

  function runAutoFix(target, doneKey, alreadyKey, noneKey) {
    var fg = normalizeHex(els.fgHex.value);
    var bg = normalizeHex(els.bgHex.value);
    if (!fg || !bg) return;
    if (contrastRatio(fg, bg) >= target) {
      showFb(msg(alreadyKey));
      return;
    }
    var fixed = findAccessibleShade(fg, bg, target);
    if (!fixed) {
      showFb(msg(noneKey));
      return;
    }
    els.fgHex.value = fixed;
    els.fgPicker.value = fixed;
    setPresetState(null);
    render();
    showFb(msg(doneKey).replace("{hex}", fixed).replace("{ratio}", contrastRatio(fixed, bg).toFixed(2)));
  }

  function exportSvg() {
    if (!isValidPair || !currentPalette.length) return;
    var w = 800, h = 240, cardW = 144, gap = 12, x0 = 16;
    var rects = currentPalette.map(function (sw, idx) {
      var x = x0 + idx * (cardW + gap);
      return (
        '<rect x="' + x + '" y="44" width="' + cardW + '" height="130" rx="10" fill="' + sw.hex + '" stroke="#383D46" stroke-width="1"/>' +
        '<text x="' + (x + 8) + '" y="196" fill="#F6F2E9" font-family="sans-serif" font-size="13" font-weight="700">' + sw.key.toUpperCase() + '</text>' +
        '<text x="' + (x + 8) + '" y="216" fill="#D4AA65" font-family="monospace" font-size="13">' + sw.hex + '</text>'
      );
    }).join("");
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<rect width="' + w + '" height="' + h + '" fill="#191C22"/>' +
      '<text x="16" y="28" fill="#F1D396" font-family="sans-serif" font-size="14" font-weight="700">EYELYSIS BRAND COLOR PALETTE</text>' +
      rects + '</svg>';
    var blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "eyelysis-brand-palette.svg";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg("svgDone"));
  }

  els.fgPicker.addEventListener("input", function () { els.fgHex.value = els.fgPicker.value.toUpperCase(); setPresetState(null); render(); });
  els.bgPicker.addEventListener("input", function () { els.bgHex.value = els.bgPicker.value.toUpperCase(); setPresetState(null); render(); });
  els.fgHex.addEventListener("input", function () { setPresetState(null); render(); });
  els.bgHex.addEventListener("input", function () { setPresetState(null); render(); });
  if (els.harmony) els.harmony.addEventListener("change", render);

  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-wcag-preset")); }); });
  if (els.btnSample) els.btnSample.addEventListener("click", function () { applyPreset("eyelysis"); });
  if (els.btnReset) els.btnReset.addEventListener("click", function () { applyPreset("eyelysis"); });

  if (els.btnSwap) els.btnSwap.addEventListener("click", function () {
    if (!isValidPair) return;
    var tmp = els.fgHex.value;
    els.fgHex.value = els.bgHex.value;
    els.bgHex.value = tmp;
    setPresetState(null);
    render();
  });

  if (els.btnAutoFix) els.btnAutoFix.addEventListener("click", function () {
    runAutoFix(4.5, "autoFixDone", "autoFixAlready", "autoFixNone");
  });
  if (els.btnAutoFixAaa) els.btnAutoFixAaa.addEventListener("click", function () {
    runAutoFix(7.0, "autoFixAaaDone", "autoFixAaaAlready", "autoFixAaaNone");
  });

  if (els.btnCss) els.btnCss.addEventListener("click", function () {
    if (!isValidPair) return;
    var lines = [":root {"].concat(currentPalette.map(function (sw) {
      return "  --brand-" + sw.key + ": " + sw.hex + ";";
    })).concat(["}"]);
    copyText(lines.join("\n"), msg("copiedCss"));
  });

  if (els.btnJson) els.btnJson.addEventListener("click", function () {
    if (!isValidPair) return;
    var obj = {};
    currentPalette.forEach(function (sw) { obj[sw.key] = sw.hex; });
    copyText(JSON.stringify(obj, null, 2), msg("copiedJson"));
  });

  if (els.btnSvg) els.btnSvg.addEventListener("click", exportSvg);
  if (els.btnPrint) els.btnPrint.addEventListener("click", function () { if (isValidPair) window.print(); });

  render();
})();
