(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  var CURRENCIES = { USD: "$", SAR: "SAR ", AED: "AED ", JOD: "JOD ", EGP: "EGP ", EUR: "€", GBP: "£" };
  var SAMPLE_SERIES = [
    "Q1 2025, 140000",
    "Q2 2025, 162400",
    "Q3 2025, 154280",
    "Q4 2025, 185000",
    "Q1 2026, 229400"
  ].join("\n");

  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }
  function fDec(v, d) { return Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : msg("naValue", "—"); }
  function fMoney(v, c, signed) {
    if (!Number.isFinite(v)) return msg("naValue", "—");
    var sign = v < 0 ? "-" : (signed && v > 0 ? "+" : "");
    return sign + (CURRENCIES[c] || "$") + fDec(Math.abs(v), 2);
  }
  function fPct(v, d) {
    if (!Number.isFinite(v)) return msg("naValue", "—");
    return (v > 0 ? "+" : "") + fDec(v, d) + "%";
  }

  /* Smart line parser: preserves thousands commas like "Q1 2025, $140,000" or '"Q1 2025","$140,000"' */
  function parseSeriesLine(line) {
    var s = String(line || "").trim();
    if (!s) return null;
    var lbl = "", valRaw = "";
    if (s.indexOf("\t") !== -1) {
      var tp = s.split("\t"); lbl = tp[0]; valRaw = tp[1];
    } else if (s.indexOf(";") !== -1) {
      var sp = s.split(";"); lbl = sp[0]; valRaw = sp[1];
    } else if (s.indexOf("|") !== -1) {
      var pp = s.split("|"); lbl = pp[0]; valRaw = pp[1];
    } else {
      // Quoted CSV first: "Label","$140,000"
      var qm = s.match(/^"([^"]+)"\s*,\s*"?([^"]+)"?$/);
      if (qm) {
        lbl = qm[1]; valRaw = qm[2];
      } else {
        // Split at first comma so "Q1 2025, $140,000.50" keeps "$140,000.50" intact!
        var idx = s.indexOf(",");
        if (idx === -1) return null;
        lbl = s.slice(0, idx);
        valRaw = s.slice(idx + 1);
      }
    }
    lbl = String(lbl || "").trim().replace(/^"|"$/g, "");
    var cleaned = String(valRaw || "").trim().replace(/^"|"$/g, "").replace(/[$€£%\s]/g, "").replace(/,/g, "");
    var val = cleaned === "" ? NaN : Number(cleaned);
    return (lbl && Number.isFinite(val)) ? { label: lbl, val: val } : null;
  }

  var app = document.getElementById("varg-app");
  if (!app) return;

  var activeTab = "single";
  var lastExport = null;
  var fbTimer = null;

  var els = {
    alert: document.getElementById("varg-alert"),
    printMeta: document.getElementById("varg-print-meta"),
    printInputs: document.getElementById("varg-print-inputs"),
    currency: document.getElementById("varg-currency"),
    type: document.getElementById("varg-type"),
    forms: [document.getElementById("varg-form-single"), document.getElementById("varg-form-cagr"), document.getElementById("varg-form-series")],
    tabs: Array.prototype.slice.call(document.querySelectorAll("[data-varg-tab]")),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-varg-preset]")),
    panels: {
      single: document.getElementById("varg-panel-single"),
      cagr: document.getElementById("varg-panel-cagr"),
      series: document.getElementById("varg-panel-series")
    },
    prior: document.getElementById("varg-prior"),
    actual: document.getElementById("varg-actual"),
    verdict: document.getElementById("varg-verdict"),
    outPct: document.getElementById("varg-out-pct"),
    outAbs: document.getElementById("varg-out-abs"),
    outMult: document.getElementById("varg-out-mult"),

    start: document.getElementById("varg-start"),
    end: document.getElementById("varg-end"),
    periods: document.getElementById("varg-periods"),
    outCagr: document.getElementById("varg-out-cagr"),
    outTotg: document.getElementById("varg-out-totg"),
    outCmult: document.getElementById("varg-out-cmult"),
    outDouble: document.getElementById("varg-out-double"),

    seriesIn: document.getElementById("varg-series-in"),
    upCsv: document.getElementById("varg-up-csv"),
    fileCsv: document.getElementById("varg-file-csv"),
    serCagr: document.getElementById("varg-ser-cagr"),
    serAvg: document.getElementById("varg-ser-avg"),
    serCum: document.getElementById("varg-ser-cum"),
    svgWrap: document.getElementById("varg-svg-wrap"),
    seriesBody: document.getElementById("varg-series-body"),

    btnSample: document.getElementById("varg-load-sample"),
    btnReset: document.getElementById("varg-reset"),
    btnCopy: document.getElementById("varg-copy"),
    btnCsv: document.getElementById("varg-csv"),
    btnPrint: document.getElementById("varg-print"),
    feedback: document.getElementById("varg-feedback")
  };

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function num(el) {
    if (!el || (el.validity && el.validity.badInput)) return NaN;
    var s = String(el.value || "").replace(/,/g, "").trim();
    return s === "" ? NaN : Number(s);
  }
  function setDisabled(dis) {
    [els.btnCopy, els.btnCsv, els.btnPrint].forEach(function (b) { if (b) b.disabled = dis; });
  }
  function showFb(t) {
    els.feedback.textContent = t;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }
  function showAlert(t) {
    if (!t) { els.alert.hidden = true; els.alert.textContent = ""; return; }
    els.alert.hidden = false; els.alert.textContent = t;
  }

  function renderSingle() {
    var curr = els.currency.value || "USD";
    var prior = num(els.prior), actual = num(els.actual);
    if (!Number.isFinite(prior) || !Number.isFinite(actual)) {
      var na = msg("naValue", "—");
      showAlert(msg("errInvalid")); setDisabled(true); lastExport = null;
      els.verdict.className = "varg-status is-flat"; els.verdict.textContent = msg("verdPending");
      [els.outPct, els.outAbs, els.outMult].forEach(function (e) { e.textContent = na; });
      if (els.printInputs) els.printInputs.textContent = "";
      return;
    }
    showAlert(""); setDisabled(false);

    var diff = actual - prior;
    var pct = prior !== 0 ? (diff / Math.abs(prior)) * 100 : NaN;
    var mult = (prior > 0 && actual >= 0) ? (actual / prior) : NaN;
    var isCost = els.type.value === "cost";
    var isFav = isCost ? (diff < 0) : (diff > 0);

    if (Math.abs(diff) < 1e-9) {
      els.verdict.className = "varg-status is-flat"; els.verdict.textContent = msg("verdFlat");
    } else if (isFav) {
      els.verdict.className = "varg-status"; els.verdict.textContent = msg("verdFav");
    } else {
      els.verdict.className = "varg-status is-unfav"; els.verdict.textContent = msg("verdUnfav");
    }

    els.outPct.textContent = fPct(pct, 1);
    els.outAbs.textContent = fMoney(diff, curr, true);
    els.outMult.textContent = Number.isFinite(mult) ? (fDec(mult, 2) + "x") : msg("naValue");

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputsSingle")
        .replace("{p}", fMoney(prior, curr, false))
        .replace("{a}", fMoney(actual, curr, false))
        .replace("{m}", isCost ? msg("typeCost") : msg("typeRev"));
    }

    lastExport = [
      [msg("lblPrior"), fMoney(prior, curr, false), ""],
      [msg("lblActual"), fMoney(actual, curr, false), ""],
      [msg("kpiAbsVar"), fMoney(diff, curr, true), els.verdict.textContent],
      [msg("kpiPctVar"), fPct(pct, 2), ""],
      [msg("kpiMultiple"), els.outMult.textContent, ""]
    ];
  }

  function renderCagr() {
    var curr = els.currency.value || "USD";
    var s = num(els.start), e = num(els.end), n = num(els.periods);
    if (!Number.isFinite(s) || !Number.isFinite(e) || !Number.isFinite(n) || s <= 0 || e <= 0 || n <= 0) {
      var na = msg("naValue", "—");
      showAlert(msg("errCagr")); setDisabled(true); lastExport = null;
      [els.outCagr, els.outTotg, els.outCmult, els.outDouble].forEach(function (el) { el.textContent = na; });
      if (els.printInputs) els.printInputs.textContent = "";
      return;
    }
    showAlert(""); setDisabled(false);

    var mult = e / s;
    var cagr = (Math.pow(mult, 1 / n) - 1) * 100;
    var totg = (mult - 1) * 100;
    var dbl = cagr > 0 ? (Math.log(2) / Math.log(1 + cagr / 100)) : NaN;

    els.outCagr.textContent = fPct(cagr, 2);
    els.outTotg.textContent = fPct(totg, 1);
    els.outCmult.textContent = fDec(mult, 2) + "x";
    els.outDouble.textContent = Number.isFinite(dbl) ? (fDec(dbl, 1) + " " + msg("yearsUnit")) : msg("naValue");

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputsCagr")
        .replace("{s}", fMoney(s, curr, false))
        .replace("{e}", fMoney(e, curr, false))
        .replace("{n}", String(n));
    }

    lastExport = [
      [msg("lblStartVal"), fMoney(s, curr, false), ""],
      [msg("lblEndVal"), fMoney(e, curr, false), ""],
      [msg("lblPeriods"), String(n), ""],
      [msg("kpiCagr"), fPct(cagr, 2), ""],
      [msg("kpiTotalGrowth"), fPct(totg, 2), fDec(mult, 2) + "x"],
      [msg("kpiDouble"), els.outDouble.textContent, ""]
    ];
  }

  function renderSeriesChart(rows) {
    clear(els.svgWrap);
    var deltas = rows.slice(1);
    if (!deltas.length) return;
    var isCost = els.type.value === "cost";
    var ns = "http://www.w3.org/2000/svg";
    var W = 520, H = 212, padL = 44, padR = 16, padT = 26, padB = 38;
    var pw = W - padL - padR, ph = H - padT - padB;
    var maxAbs = Math.max.apply(null, deltas.map(function (d) { return Number.isFinite(d.pct) ? Math.abs(d.pct) : 0; }).concat([5])) * 1.25;
    var midY = padT + ph / 2;
    function sy(v) { return midY - (v / maxAbs) * (ph / 2); }

    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "varg-svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("aria-hidden", "true");

    function el(tag, attrs, txt) {
      var node = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (k) { node.setAttribute(k, String(attrs[k])); });
      if (txt !== undefined) node.textContent = txt;
      svg.appendChild(node);
    }

    el("line", { x1: padL, y1: midY.toFixed(1), x2: padL + pw, y2: midY.toFixed(1), stroke: "var(--border-strong)", "stroke-width": 1.6 });
    el("text", { x: padL - 6, y: (midY + 4).toFixed(1), fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "end" }, "0%");

    var step = pw / deltas.length;
    var bw = Math.min(64, step * 0.56);
    deltas.forEach(function (d, idx) {
      var val = Number.isFinite(d.pct) ? d.pct : 0;
      var cx = padL + step * (idx + 0.5);
      var yv = sy(val);
      var ry = Math.min(midY, yv), rh = Math.max(2, Math.abs(yv - midY));
      var favorable = isCost ? (val <= 0) : (val >= 0);
      var col = favorable ? "var(--accent-primary)" : "var(--varg-danger)";
      el("rect", { x: (cx - bw / 2).toFixed(1), y: ry.toFixed(1), width: bw.toFixed(1), height: rh.toFixed(1), rx: 4, fill: col });
      el("text", { x: cx.toFixed(1), y: (val >= 0 ? Math.max(14, ry - 6) : Math.min(H - 22, ry + rh + 13)).toFixed(1), fill: "var(--text-primary)", "font-size": 10.5, "font-weight": 700, "text-anchor": "middle" }, fPct(val, 1));
      el("text", { x: cx.toFixed(1), y: (H - 6).toFixed(1), fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "middle" }, d.label.slice(0, 12));
    });
    els.svgWrap.appendChild(svg);
  }

  function renderSeries() {
    var curr = els.currency.value || "USD";
    var lines = (els.seriesIn.value || "").split(/\r?\n/).filter(function (l) { return l.trim() !== ""; });
    var raw = lines.map(parseSeriesLine).filter(Boolean);
    if (raw.length < 2) {
      var na = msg("naValue", "—");
      showAlert(msg("errSeries")); setDisabled(true); lastExport = null;
      [els.serCagr, els.serAvg, els.serCum].forEach(function (e) { if (e) e.textContent = na; });
      if (els.printInputs) els.printInputs.textContent = "";
      clear(els.svgWrap); clear(els.seriesBody); return;
    }
    showAlert(""); setDisabled(false);

    var baseVal = raw[0].val;
    var lastVal = raw[raw.length - 1].val;
    var rows = raw.map(function (r, idx) {
      var prev = idx === 0 ? r.val : raw[idx - 1].val;
      var absD = idx === 0 ? NaN : (r.val - prev);
      var pct = (idx === 0 || prev === 0) ? NaN : ((r.val - prev) / Math.abs(prev)) * 100;
      var cum = (idx === 0 || baseVal === 0) ? NaN : ((r.val - baseVal) / Math.abs(baseVal)) * 100;
      return { label: r.label, val: r.val, absD: absD, pct: pct, cum: cum };
    });

    var stepPcts = rows.slice(1).map(function (r) { return r.pct; }).filter(Number.isFinite);
    var avgGrowth = stepPcts.length ? (stepPcts.reduce(function (a, b) { return a + b; }, 0) / stepPcts.length) : NaN;
    var serCagr = (baseVal > 0 && lastVal > 0) ? ((Math.pow(lastVal / baseVal, 1 / (rows.length - 1)) - 1) * 100) : NaN;
    var totalCum = rows[rows.length - 1].cum;

    if (els.serCagr) els.serCagr.textContent = fPct(serCagr, 1);
    if (els.serAvg) els.serAvg.textContent = fPct(avgGrowth, 1);
    if (els.serCum) els.serCum.textContent = fPct(totalCum, 1);

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputsSeries")
        .replace("{n}", String(rows.length))
        .replace("{first}", rows[0].label)
        .replace("{last}", rows[rows.length - 1].label);
    }

    renderSeriesChart(rows);
    clear(els.seriesBody);
    rows.forEach(function (r) {
      var tr = document.createElement("tr");
      [
        { t: r.label, ltr: false },
        { t: fMoney(r.val, curr, false), ltr: true },
        { t: fMoney(r.absD, curr, true), ltr: true },
        { t: fPct(r.pct, 1), ltr: true },
        { t: fPct(r.cum, 1), ltr: true }
      ].forEach(function (c) {
        var td = document.createElement("td");
        if (c.ltr) td.setAttribute("dir", "ltr");
        td.textContent = c.t;
        tr.appendChild(td);
      });
      els.seriesBody.appendChild(tr);
    });

    lastExport = rows.map(function (r) {
      return [r.label, r.val.toFixed(2), Number.isFinite(r.pct) ? fPct(r.pct, 2) : ""];
    });
  }

  function render() {
    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    if (activeTab === "single") renderSingle();
    else if (activeTab === "cagr") renderCagr();
    else renderSeries();
  }

  function switchTab(tab) {
    activeTab = tab;
    els.tabs.forEach(function (b) {
      var act = b.getAttribute("data-varg-tab") === tab;
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    Object.keys(els.panels).forEach(function (k) { els.panels[k].hidden = (k !== tab); });
    render();
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-varg-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    setPresetState(key);
    if (key === "budget") {
      els.type.value = "cost"; els.prior.value = "42000"; els.actual.value = "38220";
      switchTab("single");
    } else if (key === "cagr") {
      els.start.value = "120000"; els.end.value = "380000"; els.periods.value = "5";
      switchTab("cagr");
    } else {
      els.type.value = "rev"; els.prior.value = "185000"; els.actual.value = "229400";
      switchTab("single");
    }
  }

  if (els.upCsv && els.fileCsv) {
    els.upCsv.addEventListener("click", function () { els.fileCsv.click(); });
    els.fileCsv.addEventListener("change", function () {
      var f = els.fileCsv.files && els.fileCsv.files[0];
      els.fileCsv.value = "";
      if (!f || f.size <= 0 || f.size > 5 * 1024 * 1024) { showAlert(msg("errFileRead")); return; }
      var reader = new FileReader();
      reader.onload = function () { els.seriesIn.value = String(reader.result || ""); setPresetState(null); render(); };
      reader.onerror = function () { showAlert(msg("errFileRead")); };
      reader.readAsText(f, "utf-8");
    });
  }

  els.forms.forEach(function (f) { if (f) f.addEventListener("submit", function (e) { e.preventDefault(); }); });
  els.tabs.forEach(function (b, idx) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-varg-tab")); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        var next = (idx + (e.key === "ArrowRight" ? 1 : -1) + els.tabs.length) % els.tabs.length;
        els.tabs[next].focus();
        switchTab(els.tabs[next].getAttribute("data-varg-tab"));
      }
    });
  });

  [els.currency, els.type, els.prior, els.actual, els.start, els.end, els.periods, els.seriesIn].forEach(function (el) {
    el.addEventListener("input", function () { setPresetState(null); render(); });
    el.addEventListener("change", render);
  });

  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-varg-preset")); }); });
  els.btnSample.addEventListener("click", function () {
    if (activeTab === "cagr") applyPreset("cagr");
    else if (activeTab === "series") { els.seriesIn.value = SAMPLE_SERIES; render(); }
    else applyPreset("rev");
  });
  els.btnReset.addEventListener("click", function () {
    setPresetState(null);
    if (activeTab === "single") { els.prior.value = ""; els.actual.value = ""; }
    else if (activeTab === "cagr") { els.start.value = ""; els.end.value = ""; els.periods.value = ""; }
    else els.seriesIn.value = "";
    render();
  });

  els.btnCopy.addEventListener("click", function () {
    if (!lastExport) return;
    var txt = [msg("summaryHeader"), "----------------------------------------"].concat(
      lastExport.map(function (r) { return r[0] + ": " + r[1] + (r[2] ? " (" + r[2] + ")" : ""); })
    ).join("\n");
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
  });

  els.btnCsv.addEventListener("click", function () {
    if (!lastExport) return;
    var rows = [[msg("csvHMetric"), msg("csvHVal"), msg("csvHNote")]].concat(lastExport);
    var csv = "\uFEFF" + rows.map(function (r) {
      return r.map(function (c) { var s = String(c); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",");
    }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = "eyelysis-variance-growth-report.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    showFb(msg("csvDoneMsg"));
  });

  els.btnPrint.addEventListener("click", function () { if (lastExport) window.print(); });

  els.seriesIn.value = SAMPLE_SERIES;
  render();
})();
