(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var SAMPLE_SVG = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- Created with Vector Studio Pro v14.2 (bloated sample) -->',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" viewBox="0 0 240.0000 160.0000" width="240" height="160">',
    '  <metadata>Unneeded editor metadata payload taking extra bytes</metadata>',
    '  <title>Eyelysis Emblem Sample</title>',
    '  <desc>Sample bloated vector file for testing client-side optimization</desc>',
    '  <g inkscape:groupmode="layer" inkscape:label="EmptyLayer"></g>',
    '  <g id="eye-mark" sodipodi:insensitive="true">',
    '    <rect x="0.0000" y="0.0000" width="240.0000" height="160.0000" rx="16.0000" fill="#191C22"/>',
    '    <path d="M 30.123456 80.000000 C 65.456789 28.123456 174.543211 28.123456 209.876544 80.000000 C 174.543211 131.876544 65.456789 131.876544 30.123456 80.000000 Z" fill="none" stroke="#D4AA65" stroke-width="6.500000"/>',
    '    <circle cx="120.000000" cy="80.000000" r="28.500000" fill="none" stroke="#F1D396" stroke-width="5.250000"/>',
    '    <circle cx="120.000000" cy="80.000000" r="10.000000" fill="#D4AA65"/>',
    '  </g>',
    '</svg>'
  ].join("\n");

  var PAT_PRESETS = {
    obsidian:  { type: "grid",     size: 40, stroke: 1.5, op: 35, rot: 0,  fg: "#D4AA65", bg: "#191C22" },
    porcelain: { type: "dots",     size: 28, stroke: 1.5, op: 40, rot: 0,  fg: "#825B1D", bg: "#F6F2E9" },
    blueprint: { type: "cross",    size: 44, stroke: 1.0, op: 30, rot: 15, fg: "#93C5FD", bg: "#0F172A" }
  };

  /* Strictly round decimals ONLY inside numeric/geometric SVG attributes (never inside <text> or id="...") */
  var GEOM_ATTR_RE = /\b(d|points|viewBox|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|stroke-width|transform|offset)\s*=\s*("([^"]*)"|'([^']*)')/gi;

  function fmtBytes(n) {
    if (n >= 1024) return (n / 1024).toFixed(2) + " KB";
    return n + " B";
  }

  function optimizeSvg(raw, opts) {
    var s = String(raw || "").trim();
    if (!/<svg\b/i.test(s) || !/<\/svg>/i.test(s)) return null;

    if (opts.security) {
      s = s.replace(/<script\b[\s\S]*?<\/script>/gi, "");
      s = s.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
      s = s.replace(/javascript:/gi, "");
    }
    if (opts.comments) {
      s = s.replace(/<\?xml[\s\S]*?\?>/gi, "");
      s = s.replace(/<!DOCTYPE[\s\S]*?>/gi, "");
      s = s.replace(/<!--[\s\S]*?-->/g, "");
    }
    if (opts.meta) {
      s = s.replace(/<metadata\b[\s\S]*?<\/metadata>/gi, "");
      s = s.replace(/<title\b[\s\S]*?<\/title>/gi, "");
      s = s.replace(/<desc\b[\s\S]*?<\/desc>/gi, "");
    }
    if (opts.editor) {
      s = s.replace(/\s+xmlns:(?:inkscape|sodipodi|sketch|illustrator|xlink_old)="[^"]*"/gi, "");
      s = s.replace(/\s+(?:inkscape|sodipodi|sketch):[a-zA-Z0-9_-]+="[^"]*"/gi, "");
      s = s.replace(/<sodipodi:namedview[\s\S]*?\/>/gi, "");
    }
    if (opts.precision >= 0) {
      var p = opts.precision;
      s = s.replace(GEOM_ATTR_RE, function (full, attrName, quoted, dqVal, sqVal) {
        var q = dqVal !== undefined ? '"' : "'";
        var val = dqVal !== undefined ? dqVal : sqVal;
        var rounded = val.replace(/(\d+\.\d{2,})/g, function (m) {
          var v = Number(m);
          return Number.isFinite(v) ? String(Number(v.toFixed(p))) : m;
        });
        return attrName + "=" + q + rounded + q;
      });
    }
    if (opts.empty) {
      var prev;
      do {
        prev = s;
        s = s.replace(/<g(?:\s+[^>]*)?>\s*<\/g>/gi, "");
      } while (s !== prev);
    }
    if (opts.collapse) {
      s = s.replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim();
    } else {
      s = s.replace(/\n{3,}/g, "\n\n").trim();
    }
    return s;
  }

  function svgToDataUri(svgStr) {
    var encoded = encodeURIComponent(svgStr)
      .replace(/%20/g, " ")
      .replace(/%3D/g, "=")
      .replace(/%3A/g, ":")
      .replace(/%2F/g, "/")
      .replace(/%22/g, "'");
    return 'url("data:image/svg+xml,' + encoded + '")';
  }

  function buildPatternShape(type, size, stroke, opacity, fg) {
    var half = size / 2;
    var op = (opacity / 100).toFixed(2);
    if (type === "grid") {
      return '<path d="M ' + size + ' 0 L 0 0 0 ' + size + '" fill="none" stroke="' + fg + '" stroke-width="' + stroke + '" stroke-opacity="' + op + '"/>';
    }
    if (type === "dots") {
      return '<circle cx="' + half + '" cy="' + half + '" r="' + (stroke * 1.1).toFixed(2) + '" fill="' + fg + '" fill-opacity="' + op + '"/>';
    }
    if (type === "diag") {
      return '<path d="M 0 ' + size + ' L ' + size + ' 0 M -' + half + ' ' + half + ' L ' + half + ' -' + half + ' M ' + half + ' ' + (size + half) + ' L ' + (size + half) + ' ' + half + '" fill="none" stroke="' + fg + '" stroke-width="' + stroke + '" stroke-opacity="' + op + '"/>';
    }
    if (type === "cross") {
      return '<path d="M 0 0 L ' + size + ' ' + size + ' M ' + size + ' 0 L 0 ' + size + '" fill="none" stroke="' + fg + '" stroke-width="' + stroke + '" stroke-opacity="' + op + '"/>';
    }
    if (type === "rings") {
      return '<circle cx="' + half + '" cy="' + half + '" r="' + (half * 0.82).toFixed(1) + '" fill="none" stroke="' + fg + '" stroke-width="' + stroke + '" stroke-opacity="' + op + '"/>' +
             '<circle cx="' + half + '" cy="' + half + '" r="' + (half * 0.42).toFixed(1) + '" fill="none" stroke="' + fg + '" stroke-width="' + stroke + '" stroke-opacity="' + op + '"/>';
    }
    return '<path d="M ' + half + ' 0 L ' + size + ' ' + half + ' L ' + half + ' ' + size + ' L 0 ' + half + ' Z" fill="none" stroke="' + fg + '" stroke-width="' + stroke + '" stroke-opacity="' + op + '"/>';
  }

  function buildPatternSvg(type, size, stroke, opacity, rot, fg, bg, includeBg) {
    var shape = buildPatternShape(type, size, stroke, opacity, fg);
    var bgRect = includeBg ? '<rect width="100%" height="100%" fill="' + bg + '"/>' : '';
    if (rot === 0) {
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' + bgRect + shape + '</svg>';
    }
    // Seamless rotated pattern using <defs><pattern patternTransform="rotate(...)">
    var canvasDim = Math.max(240, size * 4);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + canvasDim + '" height="' + canvasDim + '" viewBox="0 0 ' + canvasDim + ' ' + canvasDim + '">' +
      '<defs><pattern id="p" width="' + size + '" height="' + size + '" patternUnits="userSpaceOnUse" patternTransform="rotate(' + rot + ')">' + shape + '</pattern></defs>' +
      bgRect + '<rect width="100%" height="100%" fill="url(#p)"/></svg>';
  }

  var app = document.getElementById("svgp-app");
  if (!app) return;

  var activeTab = "opt";
  var previewBlobUrl = null;
  var lastOptimized = "";
  var lastPatternSvg = "";
  var fbTimer = null;

  var els = {
    alert: document.getElementById("svgp-alert"),
    tabs: Array.prototype.slice.call(document.querySelectorAll("[data-svgp-tab]")),
    bgBtns: Array.prototype.slice.call(document.querySelectorAll("[data-svgp-bg]")),
    patPresets: Array.prototype.slice.call(document.querySelectorAll("[data-svgp-pat-preset]")),
    panels: {
      opt: document.getElementById("svgp-panel-opt"),
      pat: document.getElementById("svgp-panel-pat")
    },
    drop: document.getElementById("svgp-drop"),
    raw: document.getElementById("svgp-raw"),
    file: document.getElementById("svgp-file"),
    uploadBtn: document.getElementById("svgp-upload-btn"),
    prec: document.getElementById("svgp-prec"),
    cComments: document.getElementById("svgp-c-comments"),
    cMeta: document.getElementById("svgp-c-meta"),
    cEditor: document.getElementById("svgp-c-editor"),
    cEmpty: document.getElementById("svgp-c-empty"),
    cCollapse: document.getElementById("svgp-c-collapse"),
    cSec: document.getElementById("svgp-c-sec"),
    stOrig: document.getElementById("svgp-st-orig"),
    stOut: document.getElementById("svgp-st-out"),
    stSaved: document.getElementById("svgp-st-saved"),
    out: document.getElementById("svgp-out"),
    previewStage: document.getElementById("svgp-preview-stage"),
    previewImg: document.getElementById("svgp-preview-img"),
    btnCopySvg: document.getElementById("svgp-copy-svg"),
    btnCopyUri: document.getElementById("svgp-copy-uri"),
    btnDlSvg: document.getElementById("svgp-dl-svg"),

    patForm: document.getElementById("svgp-pat-form"),
    patType: document.getElementById("svgp-pat-type"),
    patSize: document.getElementById("svgp-pat-size"),
    patSizeVal: document.getElementById("svgp-pat-size-val"),
    patStroke: document.getElementById("svgp-pat-stroke"),
    patStrokeVal: document.getElementById("svgp-pat-stroke-val"),
    patOp: document.getElementById("svgp-pat-op"),
    patOpVal: document.getElementById("svgp-pat-op-val"),
    patRot: document.getElementById("svgp-pat-rot"),
    patRotVal: document.getElementById("svgp-pat-rot-val"),
    patFg: document.getElementById("svgp-pat-fg"),
    patBg: document.getElementById("svgp-pat-bg"),
    patIncBg: document.getElementById("svgp-pat-inc-bg"),
    patPreview: document.getElementById("svgp-pat-preview"),
    cssOut: document.getElementById("svgp-css-out"),
    btnPatCss: document.getElementById("svgp-pat-copy-css"),
    btnPatSvg: document.getElementById("svgp-pat-dl-svg"),
    btnPatPng: document.getElementById("svgp-pat-dl-png"),

    btnSample: document.getElementById("svgp-load-sample"),
    btnClear: document.getElementById("svgp-clear"),
    feedback: document.getElementById("svgp-feedback")
  };

  function showFb(t) {
    els.feedback.textContent = t;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }
  function showAlert(t) {
    if (!t) { els.alert.hidden = true; els.alert.textContent = ""; return; }
    els.alert.hidden = false; els.alert.textContent = t;
  }

  function clearOptPreview() {
    lastOptimized = "";
    els.out.value = "";
    els.stOrig.textContent = "0 B";
    els.stOut.textContent = "0 B";
    els.stSaved.textContent = "0%";
    [els.btnCopySvg, els.btnCopyUri, els.btnDlSvg].forEach(function (b) { b.disabled = true; });
    if (previewBlobUrl) { URL.revokeObjectURL(previewBlobUrl); previewBlobUrl = null; }
    els.previewImg.removeAttribute("src");
  }

  function copyStr(txt) {
    function fb() {
      var ta = document.createElement("textarea");
      ta.value = txt; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.top = "-9999px";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      showFb(ok ? msg("fbCopied") : msg("fbCopyErr"));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { showFb(msg("fbCopied")); }, fb);
    } else { fb(); }
  }

  function downloadBlob(blob, filename, fbKey) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    showFb(msg(fbKey));
  }

  function renderOptimizer() {
    var raw = els.raw.value || "";
    if (!raw.trim()) {
      showAlert("");
      clearOptPreview();
      return;
    }

    var cleaned = optimizeSvg(raw, {
      comments: els.cComments.checked,
      meta: els.cMeta.checked,
      editor: els.cEditor.checked,
      empty: els.cEmpty.checked,
      collapse: els.cCollapse.checked,
      security: els.cSec.checked,
      precision: Number(els.prec.value)
    });

    if (!cleaned) {
      showAlert(msg("errInvalidSvg"));
      clearOptPreview();
      return;
    }

    showAlert("");
    lastOptimized = cleaned;
    els.out.value = cleaned;
    [els.btnCopySvg, els.btnCopyUri, els.btnDlSvg].forEach(function (b) { b.disabled = false; });

    var origBytes = new Blob([raw]).size;
    var outBytes = new Blob([cleaned]).size;
    var savedPct = origBytes > 0 ? ((1 - outBytes / origBytes) * 100) : 0;
    els.stOrig.textContent = fmtBytes(origBytes);
    els.stOut.textContent = fmtBytes(outBytes);
    els.stSaved.textContent = (savedPct >= 0 ? "-" : "+") + Math.abs(savedPct).toFixed(1) + "%";

    if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    previewBlobUrl = URL.createObjectURL(new Blob([cleaned], { type: "image/svg+xml;charset=utf-8" }));
    els.previewImg.src = previewBlobUrl;
  }

  function renderPattern() {
    var type = els.patType.value;
    var size = Number(els.patSize.value);
    var stroke = Number(els.patStroke.value);
    var op = Number(els.patOp.value);
    var rot = Number(els.patRot.value);
    var fg = els.patFg.value;
    var bg = els.patBg.value;
    var incBg = els.patIncBg.checked;

    els.patSizeVal.textContent = size + " px";
    els.patStrokeVal.textContent = stroke + " px";
    els.patOpVal.textContent = op + "%";
    els.patRotVal.textContent = rot + "°";

    var cssTileSvg = buildPatternSvg(type, size, stroke, op, rot, fg, bg, false);
    lastPatternSvg = buildPatternSvg(type, size, stroke, op, rot, fg, bg, incBg);
    var uri = svgToDataUri(cssTileSvg);

    els.patPreview.style.backgroundColor = bg;
    els.patPreview.style.backgroundImage = uri;
    els.patPreview.style.backgroundSize = rot === 0 ? (size + "px " + size + "px") : "auto";

    var cssLines = [
      ".eyelysis-pattern {",
      "  background-color: " + bg + ";",
      "  background-image: " + uri + ";"
    ];
    if (rot === 0) cssLines.push("  background-size: " + size + "px " + size + "px;");
    cssLines.push("}");
    els.cssOut.value = cssLines.join("\n");
  }

  function downloadPatternPng() {
    var type = els.patType.value;
    var size = Number(els.patSize.value);
    var stroke = Number(els.patStroke.value);
    var op = Number(els.patOp.value);
    var rot = Number(els.patRot.value);
    var fg = els.patFg.value;
    var bg = els.patBg.value;

    // Render full 1200x1200 seamless SVG pattern directly onto Canvas
    var shape = buildPatternShape(type, size, stroke, op, fg);
    var fullSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">' +
      '<defs><pattern id="p" width="' + size + '" height="' + size + '" patternUnits="userSpaceOnUse"' +
      (rot ? ' patternTransform="rotate(' + rot + ')"' : '') + '>' + shape + '</pattern></defs>' +
      '<rect width="1200" height="1200" fill="' + bg + '"/><rect width="1200" height="1200" fill="url(#p)"/></svg>';

    var blob = new Blob([fullSvg], { type: "image/svg+xml;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var img = new Image();
    img.onload = function () {
      var c = document.createElement("canvas");
      c.width = 1200; c.height = 1200;
      var ctx = c.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); showAlert(msg("errPngFail")); return; }
      ctx.drawImage(img, 0, 0, 1200, 1200);
      URL.revokeObjectURL(url);
      c.toBlob(function (pngBlob) {
        if (!pngBlob) { showAlert(msg("errPngFail")); return; }
        downloadBlob(pngBlob, "eyelysis-pattern-1200x1200.png", "fbDlPng");
      }, "image/png");
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      showAlert(msg("errPngFail"));
    };
    img.src = url;
  }

  function switchTab(tab) {
    activeTab = tab;
    els.tabs.forEach(function (b) {
      var act = b.getAttribute("data-svgp-tab") === tab;
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    Object.keys(els.panels).forEach(function (k) { els.panels[k].hidden = (k !== tab); });
    showAlert("");
  }

  function applyPatPreset(key) {
    var p = PAT_PRESETS[key] || PAT_PRESETS.obsidian;
    els.patType.value = p.type; els.patSize.value = String(p.size); els.patStroke.value = String(p.stroke);
    els.patOp.value = String(p.op); els.patRot.value = String(p.rot); els.patFg.value = p.fg; els.patBg.value = p.bg;
    els.patPresets.forEach(function (b) {
      var act = b.getAttribute("data-svgp-pat-preset") === key;
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
    renderPattern();
  }

  function readSvgFile(f) {
    if (!f) return;
    if (f.size <= 0) { showAlert(msg("errFileEmpty")); return; }
    if (f.size > 5 * 1024 * 1024) { showAlert(msg("errFileLarge")); return; }
    var reader = new FileReader();
    reader.onload = function () { els.raw.value = String(reader.result || ""); renderOptimizer(); };
    reader.onerror = function () { showAlert(msg("errFileEmpty")); };
    reader.readAsText(f, "utf-8");
  }

  if (els.patForm) els.patForm.addEventListener("submit", function (e) { e.preventDefault(); });
  els.tabs.forEach(function (b, idx) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-svgp-tab")); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        var next = (idx + (e.key === "ArrowRight" ? 1 : -1) + els.tabs.length) % els.tabs.length;
        els.tabs[next].focus();
        switchTab(els.tabs[next].getAttribute("data-svgp-tab"));
      }
    });
  });

  els.bgBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      var mode = b.getAttribute("data-svgp-bg");
      els.previewStage.className = "svgp-preview-stage is-" + mode;
      els.bgBtns.forEach(function (btn) {
        var act = btn === b;
        btn.classList.toggle("is-active", act);
        btn.setAttribute("aria-pressed", act ? "true" : "false");
      });
    });
  });

  els.patPresets.forEach(function (b) {
    b.addEventListener("click", function () { applyPatPreset(b.getAttribute("data-svgp-pat-preset")); });
  });

  els.uploadBtn.addEventListener("click", function () { els.file.click(); });
  els.file.addEventListener("change", function () {
    readSvgFile(els.file.files && els.file.files[0]);
    els.file.value = "";
  });
  els.drop.addEventListener("dragover", function (e) { e.preventDefault(); els.drop.classList.add("is-dragover"); });
  els.drop.addEventListener("dragleave", function () { els.drop.classList.remove("is-dragover"); });
  els.drop.addEventListener("drop", function (e) {
    e.preventDefault(); els.drop.classList.remove("is-dragover");
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) readSvgFile(e.dataTransfer.files[0]);
  });

  [els.raw, els.prec, els.cComments, els.cMeta, els.cEditor, els.cEmpty, els.cCollapse, els.cSec].forEach(function (el) {
    el.addEventListener("input", renderOptimizer);
    el.addEventListener("change", renderOptimizer);
  });

  els.btnCopySvg.addEventListener("click", function () { if (lastOptimized) copyStr(lastOptimized); });
  els.btnCopyUri.addEventListener("click", function () { if (lastOptimized) copyStr(svgToDataUri(lastOptimized)); });
  els.btnDlSvg.addEventListener("click", function () {
    if (lastOptimized) downloadBlob(new Blob([lastOptimized], { type: "image/svg+xml;charset=utf-8" }), "eyelysis-optimized.svg", "fbDlSvg");
  });

  [els.patType, els.patSize, els.patStroke, els.patOp, els.patRot, els.patFg, els.patBg, els.patIncBg].forEach(function (el) {
    el.addEventListener("input", function () {
      els.patPresets.forEach(function (b) { b.classList.remove("is-active"); b.setAttribute("aria-pressed", "false"); });
      renderPattern();
    });
    el.addEventListener("change", renderPattern);
  });

  els.btnPatCss.addEventListener("click", function () { copyStr(els.cssOut.value); });
  els.btnPatSvg.addEventListener("click", function () {
    if (lastPatternSvg) downloadBlob(new Blob([lastPatternSvg], { type: "image/svg+xml;charset=utf-8" }), "eyelysis-pattern-tile.svg", "fbDlSvg");
  });
  els.btnPatPng.addEventListener("click", downloadPatternPng);

  els.btnSample.addEventListener("click", function () {
    if (activeTab === "opt") { els.raw.value = SAMPLE_SVG; renderOptimizer(); }
    else { applyPatPreset("obsidian"); }
  });
  els.btnClear.addEventListener("click", function () {
    if (activeTab === "opt") { els.raw.value = ""; renderOptimizer(); }
    else { applyPatPreset("obsidian"); }
  });

  window.addEventListener("pagehide", function () {
    if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
  });

  els.raw.value = SAMPLE_SVG;
  renderOptimizer();
  renderPattern();
})();
