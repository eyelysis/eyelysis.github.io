(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  var isAr = (window.EYELYSIS_LANG === "ar");
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var PRESETS = {
    editorial: { base: 16, ratio: "1.250", root: 16, minVp: 375, maxVp: 1440, mob: 0.80 },
    golden:    { base: 16, ratio: "1.618", root: 16, minVp: 375, maxVp: 1440, mob: 0.68 },
    saas:      { base: 15, ratio: "1.125", root: 16, minVp: 375, maxVp: 1440, mob: 0.90 },
    arabic:    { base: 16, ratio: "1.200", root: 16, minVp: 375, maxVp: 1440, mob: 0.84 }
  };

  var STEPS = [
    { key: "h1",      i18nKey: "stepH1",      exp: 5,  lhEn: 1.12, lhAr: 1.24, body: false },
    { key: "h2",      i18nKey: "stepH2",      exp: 4,  lhEn: 1.18, lhAr: 1.30, body: false },
    { key: "h3",      i18nKey: "stepH3",      exp: 3,  lhEn: 1.25, lhAr: 1.38, body: false },
    { key: "h4",      i18nKey: "stepH4",      exp: 2,  lhEn: 1.32, lhAr: 1.45, body: false },
    { key: "h5",      i18nKey: "stepH5",      exp: 1,  lhEn: 1.40, lhAr: 1.55, body: false },
    { key: "body",    i18nKey: "stepBody",    exp: 0,  lhEn: 1.65, lhAr: 1.80, body: true  },
    { key: "small",   i18nKey: "stepSmall",   exp: -1, lhEn: 1.55, lhAr: 1.70, body: true  },
    { key: "caption", i18nKey: "stepCaption", exp: -2, lhEn: 1.45, lhAr: 1.60, body: true  }
  ];

  function buildClampExact(minPx, maxPx, minVp, maxVp, rootPx) {
    if (Math.abs(maxPx - minPx) < 0.25) return (maxPx / rootPx).toFixed(3) + "rem";
    var minRem = minPx / rootPx;
    var maxRem = maxPx / rootPx;
    var slope = (maxPx - minPx) / (maxVp - minVp);
    var interceptRem = (minPx - slope * minVp) / rootPx;
    var vwStr = (slope * 100).toFixed(3) + "vw";
    var pref = interceptRem >= 0
      ? interceptRem.toFixed(3) + "rem + " + vwStr
      : vwStr + " - " + Math.abs(interceptRem).toFixed(3) + "rem";
    return "clamp(" + minRem.toFixed(3) + "rem, " + pref + ", " + maxRem.toFixed(3) + "rem)";
  }

  var app = document.getElementById("typs-app");
  if (!app) return;

  var lastRows = [];
  var fbTimer = null;

  var els = {
    form: document.getElementById("typs-form"),
    alert: document.getElementById("typs-alert"),
    printMeta: document.getElementById("typs-print-meta"),
    printInputs: document.getElementById("typs-print-inputs"),
    base: document.getElementById("typs-base"),
    ratio: document.getElementById("typs-ratio"),
    customWrap: document.getElementById("typs-custom-wrap"),
    custom: document.getElementById("typs-custom"),
    root: document.getElementById("typs-root"),
    minVp: document.getElementById("typs-min-vp"),
    maxVp: document.getElementById("typs-max-vp"),
    mobFactor: document.getElementById("typs-mob-factor"),
    mobVal: document.getElementById("typs-mob-val"),
    fontSel: document.getElementById("typs-font"),
    sampleTxt: document.getElementById("typs-sample-txt"),
    specList: document.getElementById("typs-spec-list"),
    tableBody: document.getElementById("typs-table-body"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-typs-preset]")),
    btnSample: document.getElementById("typs-load-sample"),
    btnReset: document.getElementById("typs-reset"),
    btnFluid: document.getElementById("typs-copy-fluid"),
    btnRem: document.getElementById("typs-copy-rem"),
    btnJson: document.getElementById("typs-copy-json"),
    btnCsv: document.getElementById("typs-csv"),
    btnPrint: document.getElementById("typs-print"),
    feedback: document.getElementById("typs-feedback")
  };

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function num(el) {
    if (!el || (el.validity && el.validity.badInput)) return NaN;
    var s = String(el.value || "").trim();
    return s === "" ? NaN : Number(s);
  }
  function setDisabled(dis) {
    [els.btnFluid, els.btnRem, els.btnJson, els.btnCsv, els.btnPrint].forEach(function (b) { if (b) b.disabled = dis; });
  }
  function showFb(t) {
    els.feedback.textContent = t;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }

  function copyStr(txt, feedbackText) {
    function fb() {
      var ta = document.createElement("textarea");
      ta.value = txt; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.top = "-9999px";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      showFb(ok ? feedbackText : msg("fbCopyErr"));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { showFb(feedbackText); }, fb);
    } else { fb(); }
  }

  function render() {
    var isCustom = els.ratio.value === "custom";
    els.customWrap.hidden = !isCustom;
    var ratio = isCustom ? num(els.custom) : Number(els.ratio.value);
    var base = num(els.base), root = num(els.root), minVp = num(els.minVp), maxVp = num(els.maxVp);
    var mob = Number(els.mobFactor.value);
    var chosenFont = els.fontSel ? els.fontSel.value : "inherit";
    els.mobVal.textContent = mob.toFixed(2) + "x";

    if (![base, ratio, root, minVp, maxVp, mob].every(Number.isFinite) ||
        base < 10 || base > 32 || ratio < 1.05 || ratio > 2.0 || root < 10 || root > 24 || minVp < 280 || maxVp <= minVp) {
      els.alert.hidden = false; els.alert.textContent = msg("errInvalid");
      setDisabled(true); lastRows = [];
      clear(els.specList); clear(els.tableBody);
      if (els.printInputs) els.printInputs.textContent = "";
      return;
    }

    els.alert.hidden = true;
    setDisabled(false);

    var sampleText = (els.sampleTxt.value || "").trim() || msg("defaultPreview");
    lastRows = STEPS.map(function (st) {
      var maxPx = base * Math.pow(ratio, st.exp);
      var rawMin = st.exp > 0 ? Math.max(base, maxPx * mob) : (st.exp === 0 ? base : Math.max(11.5, maxPx));
      var minPx = Math.min(maxPx, rawMin);
      var rem = maxPx / root;
      var lh = isAr ? st.lhAr : st.lhEn;
      var clampRule = buildClampExact(minPx, maxPx, minVp, maxVp, root);
      return {
        key: st.key, label: msg(st.i18nKey), maxPx: maxPx, minPx: minPx, rem: rem,
        lh: lh, clamp: clampRule, body: st.body
      };
    });

    clear(els.specList);
    clear(els.tableBody);

    lastRows.forEach(function (r) {
      var sRow = document.createElement("div");
      sRow.className = "typs-spec-row";
      var meta = document.createElement("div");
      meta.className = "typs-spec-meta";
      meta.textContent = r.label + " · " + r.maxPx.toFixed(1) + "px (" + r.rem.toFixed(3) + "rem) · " + msg("lhShort") + " " + r.lh.toFixed(2);
      var sample = document.createElement("p");
      sample.className = "typs-spec-sample" + (r.body ? " is-body" : "");
      sample.style.fontSize = Math.min(64, r.maxPx).toFixed(1) + "px";
      sample.style.lineHeight = String(r.lh);
      if (chosenFont && chosenFont !== "inherit") sample.style.fontFamily = chosenFont;
      sample.textContent = sampleText;
      sRow.appendChild(meta);
      sRow.appendChild(sample);
      els.specList.appendChild(sRow);

      var tr = document.createElement("tr");
      var tdTok = document.createElement("td"); tdTok.textContent = r.label; tr.appendChild(tdTok);
      var tdDesk = document.createElement("td"); tdDesk.setAttribute("dir", "ltr"); tdDesk.textContent = r.maxPx.toFixed(1) + "px / " + r.rem.toFixed(3) + "rem"; tr.appendChild(tdDesk);
      var tdMob = document.createElement("td"); tdMob.setAttribute("dir", "ltr"); tdMob.textContent = r.minPx.toFixed(1) + "px"; tr.appendChild(tdMob);
      var tdLh = document.createElement("td"); tdLh.setAttribute("dir", "ltr"); tdLh.textContent = r.lh.toFixed(2); tr.appendChild(tdLh);

      var tdCl = document.createElement("td");
      var clWrap = document.createElement("div");
      clWrap.className = "typs-clamp-cell";
      var code = document.createElement("code"); code.setAttribute("dir", "ltr"); code.textContent = r.clamp;
      var cBtn = document.createElement("button");
      cBtn.type = "button";
      cBtn.className = "typs-copy-mini";
      cBtn.textContent = msg("btnCopyRow");
      cBtn.addEventListener("click", function () {
        copyStr(r.clamp, msg("fbCopiedRow").replace("{key}", r.key.toUpperCase()));
      });
      clWrap.appendChild(code);
      clWrap.appendChild(cBtn);
      tdCl.appendChild(clWrap);
      tr.appendChild(tdCl);
      els.tableBody.appendChild(tr);
    });

    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputs")
        .replace("{base}", String(base)).replace("{ratio}", ratio.toFixed(3))
        .replace("{root}", String(root)).replace("{minv}", String(minVp)).replace("{maxv}", String(maxVp));
    }
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-typs-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key] || PRESETS.editorial;
    els.base.value = String(p.base); els.ratio.value = p.ratio; els.root.value = String(p.root);
    els.minVp.value = String(p.minVp); els.maxVp.value = String(p.maxVp); els.mobFactor.value = String(p.mob);
    setPresetState(key);
    render();
  }

  if (els.form) els.form.addEventListener("submit", function (e) { e.preventDefault(); });
  [els.base, els.ratio, els.custom, els.root, els.minVp, els.maxVp, els.mobFactor, els.fontSel, els.sampleTxt].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", function () { if (el !== els.sampleTxt && el !== els.fontSel) setPresetState(null); render(); });
    el.addEventListener("change", render);
  });
  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-typs-preset")); }); });
  els.btnSample.addEventListener("click", function () { applyPreset(isAr ? "arabic" : "editorial"); });
  els.btnReset.addEventListener("click", function () { applyPreset(isAr ? "arabic" : "editorial"); });

  els.btnFluid.addEventListener("click", function () {
    if (!lastRows.length) return;
    var lines = [":root {"]
      .concat(lastRows.map(function (r) { return "  --font-" + r.key + ": " + r.clamp + ";"; }))
      .concat(lastRows.map(function (r) { return "  --lh-" + r.key + ": " + r.lh.toFixed(2) + ";"; }))
      .concat(["}"]);
    copyStr(lines.join("\n"), msg("fbCopiedFluid"));
  });
  els.btnRem.addEventListener("click", function () {
    if (!lastRows.length) return;
    var lines = [":root {"]
      .concat(lastRows.map(function (r) { return "  --font-" + r.key + ": " + r.rem.toFixed(3) + "rem; /* " + r.maxPx.toFixed(1) + "px */"; }))
      .concat(lastRows.map(function (r) { return "  --lh-" + r.key + ": " + r.lh.toFixed(2) + ";"; }))
      .concat(["}"]);
    copyStr(lines.join("\n"), msg("fbCopiedRem"));
  });
  els.btnJson.addEventListener("click", function () {
    if (!lastRows.length) return;
    var obj = {};
    lastRows.forEach(function (r) { obj[r.key] = { px: Number(r.maxPx.toFixed(2)), rem: Number(r.rem.toFixed(3)), lineHeight: r.lh, clamp: r.clamp }; });
    copyStr(JSON.stringify(obj, null, 2), msg("fbCopiedJson"));
  });
  els.btnCsv.addEventListener("click", function () {
    if (!lastRows.length) return;
    var hdr = [msg("colToken"), msg("colDesktop"), msg("colMobile"), msg("colLh"), msg("colClamp")];
    var rows = lastRows.map(function (r) { return [r.label, r.maxPx.toFixed(1) + "px / " + r.rem.toFixed(3) + "rem", r.minPx.toFixed(1) + "px", r.lh.toFixed(2), r.clamp]; });
    var csv = "\uFEFF" + [hdr].concat(rows).map(function (row) {
      return row.map(function (c) { var s = String(c); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",");
    }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = "eyelysis-typography-scale.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    showFb(msg("fbCsv"));
  });
  els.btnPrint.addEventListener("click", function () { if (lastRows.length) window.print(); });

  applyPreset(isAr ? "arabic" : "editorial");
})();
