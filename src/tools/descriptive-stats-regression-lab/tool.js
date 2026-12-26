(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var SAMPLE_1D = "42, 48, 51, 52, 55, 58, 60, 62, 66, 68, 104, 220";
  var SAMPLE_2D = [
    "1000, 4900",
    "1500, 7100",
    "2000, 8600",
    "2500, 11100",
    "3000, 12900",
    "3500, 14400",
    "4000, 16800",
    "4500, 18500"
  ].join("\n");

  function fDec(v, d) { return Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : msg("naValue", "—"); }

  function parseCleanNum(token) {
    var cleaned = String(token || "").replace(/[$€£%"]/g, "").trim();
    if (!cleaned) return NaN;
    // Strip thousands commas when formatted like 1,250 or 12,345.67
    if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, "");
    }
    var n = Number(cleaned);
    return Number.isFinite(n) ? n : NaN;
  }

  function quantileSorted(sorted, q) {
    var pos = (sorted.length - 1) * q;
    var base = Math.floor(pos);
    var rest = pos - base;
    if (sorted[base + 1] !== undefined) return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
    return sorted[base];
  }

  function calc1D(nums, isSample) {
    var n = nums.length;
    var sorted = nums.slice().sort(function (a, b) { return a - b; });
    var sum = nums.reduce(function (a, b) { return a + b; }, 0);
    var mean = sum / n;
    var q1 = quantileSorted(sorted, 0.25);
    var median = quantileSorted(sorted, 0.50);
    var q3 = quantileSorted(sorted, 0.75);
    var iqr = q3 - q1;
    var loFence = q1 - 1.5 * iqr;
    var hiFence = q3 + 1.5 * iqr;
    var outliers = sorted.filter(function (v) { return v < loFence || v > hiFence; });

    var sqDiff = nums.reduce(function (s, v) { return s + Math.pow(v - mean, 2); }, 0);
    var variance = sqDiff / (isSample ? (n - 1) : n);
    var std = Math.sqrt(variance);
    var sem = std / Math.sqrt(n);
    var ciLo = mean - 1.96 * sem;
    var ciHi = mean + 1.96 * sem;
    var cv = mean !== 0 ? (std / Math.abs(mean)) * 100 : NaN;

    var skew = 0;
    if (std > 0 && n >= 3) {
      var m3 = nums.reduce(function (s, v) { return s + Math.pow((v - mean) / std, 3); }, 0);
      skew = isSample ? (n / ((n - 1) * (n - 2))) * m3 : (m3 / n);
    }

    return {
      n: n, sum: sum, mean: mean, median: median, q1: q1, q3: q3, iqr: iqr,
      loFence: loFence, hiFence: hiFence, outliers: outliers,
      min: sorted[0], max: sorted[n - 1], range: sorted[n - 1] - sorted[0],
      variance: variance, std: std, sem: sem, ciLo: ciLo, ciHi: ciHi, cv: cv, skew: skew, sorted: sorted
    };
  }

  function calc2D(pairs) {
    var n = pairs.length;
    var sx = 0, sy = 0;
    pairs.forEach(function (p) { sx += p.x; sy += p.y; });
    var mx = sx / n, my = sy / n;
    var sxx = 0, syy = 0, sxy = 0;
    pairs.forEach(function (p) {
      var dx = p.x - mx, dy = p.y - my;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    });
    if (sxx === 0) return null;
    var slope = sxy / sxx;
    var intercept = my - slope * mx;
    var r = (syy > 0) ? (sxy / Math.sqrt(sxx * syy)) : 0;
    var r2 = r * r;
    var sse = pairs.reduce(function (acc, p) {
      var pred = slope * p.x + intercept;
      return acc + Math.pow(p.y - pred, 2);
    }, 0);
    var se = n > 2 ? Math.sqrt(sse / (n - 2)) : 0;
    return { n: n, slope: slope, intercept: intercept, r: r, r2: r2, se: se, pairs: pairs };
  }

  var app = document.getElementById("statl-app");
  if (!app) return;

  var activeTab = "desc";
  var lastExport = null;
  var fbTimer = null;

  var els = {
    alert: document.getElementById("statl-alert"),
    printMeta: document.getElementById("statl-print-meta"),
    printInputs: document.getElementById("statl-print-inputs"),
    forms: [document.getElementById("statl-form-desc"), document.getElementById("statl-form-reg")],
    tabs: Array.prototype.slice.call(document.querySelectorAll("[data-statl-tab]")),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-statl-preset]")),
    panels: {
      desc: document.getElementById("statl-panel-desc"),
      reg: document.getElementById("statl-panel-reg")
    },
    data1d: document.getElementById("statl-data-1d"),
    up1d: document.getElementById("statl-up-1d"),
    file1d: document.getElementById("statl-file-1d"),
    modeSel: document.getElementById("statl-mode"),
    outMean: document.getElementById("statl-out-mean"),
    outMedian: document.getElementById("statl-out-median"),
    outStd: document.getElementById("statl-out-std"),
    outVar: document.getElementById("statl-out-var"),
    outIqr: document.getElementById("statl-out-iqr"),
    outQuarts: document.getElementById("statl-out-quarts"),
    outN: document.getElementById("statl-out-n"),
    outSum: document.getElementById("statl-out-sum"),
    outMm: document.getElementById("statl-out-mm"),
    outRange: document.getElementById("statl-out-range"),
    outSkew: document.getElementById("statl-out-skew"),
    outCv: document.getElementById("statl-out-cv"),
    outSem: document.getElementById("statl-out-sem"),
    outlierBox: document.getElementById("statl-outlier-box"),
    outlierMsg: document.getElementById("statl-outlier-msg"),
    histWrap: document.getElementById("statl-hist-wrap"),

    data2d: document.getElementById("statl-data-2d"),
    up2d: document.getElementById("statl-up-2d"),
    file2d: document.getElementById("statl-file-2d"),
    predX: document.getElementById("statl-pred-x"),
    outEq: document.getElementById("statl-out-eq"),
    outSlope: document.getElementById("statl-out-slope"),
    outR: document.getElementById("statl-out-r"),
    outRStr: document.getElementById("statl-out-r-str"),
    outR2: document.getElementById("statl-out-r2"),
    outPredY: document.getElementById("statl-out-predy"),
    outSe: document.getElementById("statl-out-se"),
    scatterWrap: document.getElementById("statl-scatter-wrap"),

    btnSample: document.getElementById("statl-load-sample"),
    btnReset: document.getElementById("statl-reset"),
    btnCopy: document.getElementById("statl-copy"),
    btnCsv: document.getElementById("statl-csv"),
    btnPrint: document.getElementById("statl-print"),
    feedback: document.getElementById("statl-feedback")
  };

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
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

  function renderHistogram(r) {
    clear(els.histWrap);
    var ns = "http://www.w3.org/2000/svg";
    var W = 520, H = 200, padL = 38, padR = 16, padT = 16, padB = 28;
    var pw = W - padL - padR, ph = H - padT - padB;
    var binsCount = r.range > 0 ? Math.max(4, Math.min(10, Math.ceil(Math.sqrt(r.n)))) : 1;
    var span = r.range > 0 ? r.range : 1;
    var binW = span / binsCount;
    var counts = new Array(binsCount).fill(0);
    r.sorted.forEach(function (v) {
      var idx = binsCount === 1 ? 0 : Math.min(binsCount - 1, Math.floor((v - r.min) / binW));
      counts[Math.max(0, idx)] += 1;
    });
    var maxC = Math.max.apply(null, counts.concat([1]));

    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "statl-svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("aria-hidden", "true");

    function el(tag, attrs, txt) {
      var n = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
      if (txt !== undefined) n.textContent = txt;
      svg.appendChild(n);
    }

    el("line", { x1: padL, y1: padT, x2: padL, y2: padT + ph, stroke: "var(--border-strong)", "stroke-width": 1.2 });
    el("line", { x1: padL, y1: padT + ph, x2: padL + pw, y2: padT + ph, stroke: "var(--border-strong)", "stroke-width": 1.2 });

    var stepW = pw / binsCount;
    counts.forEach(function (cnt, i) {
      var bh = (cnt / maxC) * (ph - 12);
      var bx = padL + i * stepW + 4;
      var bw = Math.max(8, stepW - 8);
      var by = padT + ph - bh;
      el("rect", { x: bx.toFixed(1), y: by.toFixed(1), width: bw.toFixed(1), height: Math.max(1, bh).toFixed(1), rx: 4, fill: "var(--accent-primary)", "fill-opacity": 0.85 });
      if (cnt > 0) {
        el("text", { x: (bx + bw / 2).toFixed(1), y: (by - 4).toFixed(1), fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "middle" }, String(cnt));
      }
    });

    el("text", { x: padL, y: H - 8, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "start" }, fDec(r.min, 1));
    if (r.range > 0) {
      el("text", { x: (padL + pw / 2).toFixed(1), y: H - 8, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "middle" }, fDec((r.min + r.max) / 2, 1));
      el("text", { x: (padL + pw).toFixed(1), y: H - 8, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "end" }, fDec(r.max, 1));
    }
    els.histWrap.appendChild(svg);
  }

  function renderScatter(r, predX, predY) {
    clear(els.scatterWrap);
    var ns = "http://www.w3.org/2000/svg";
    var W = 520, H = 220, padL = 54, padR = 26, padT = 22, padB = 28;
    var pw = W - padL - padR, ph = H - padT - padB;
    var hasPred = Number.isFinite(predX) && Number.isFinite(predY);

    var xs = r.pairs.map(function (p) { return p.x; });
    var ys = r.pairs.map(function (p) { return p.y; });
    if (hasPred) { xs.push(predX); ys.push(predY); }

    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var padX = (maxX - minX) * 0.09 || 1;
    var padY = (maxY - minY) * 0.14 || 1;
    var loX = minX - padX, hiX = maxX + padX, loY = minY - padY, hiY = maxY + padY;
    function sx(x) { return padL + ((x - loX) / (hiX - loX)) * pw; }
    function sy(y) { return padT + ph - ((y - loY) / (hiY - loY)) * ph; }

    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "statl-svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("aria-hidden", "true");

    function el(tag, attrs, txt) {
      var n = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
      if (txt !== undefined) n.textContent = txt;
      svg.appendChild(n);
    }

    el("line", { x1: padL, y1: padT, x2: padL, y2: padT + ph, stroke: "var(--border-strong)", "stroke-width": 1.2 });
    el("line", { x1: padL, y1: padT + ph, x2: padL + pw, y2: padT + ph, stroke: "var(--border-strong)", "stroke-width": 1.2 });

    var yAtLo = r.slope * loX + r.intercept;
    var yAtHi = r.slope * hiX + r.intercept;
    el("line", { x1: sx(loX).toFixed(1), y1: sy(yAtLo).toFixed(1), x2: sx(hiX).toFixed(1), y2: sy(yAtHi).toFixed(1), stroke: "var(--accent-primary)", "stroke-width": 2.4 });

    r.pairs.forEach(function (p) {
      el("circle", { cx: sx(p.x).toFixed(1), cy: sy(p.y).toFixed(1), r: 5, fill: "var(--bg-primary)", stroke: "var(--statl-success)", "stroke-width": 2.4 });
    });

    // Competitive Upgrade: Highlight Predicted (X, Ŷ) marker on Scatter Plot
    if (hasPred) {
      var px = sx(predX), py = sy(predY);
      el("line", { x1: px.toFixed(1), y1: py.toFixed(1), x2: px.toFixed(1), y2: (padT + ph).toFixed(1), stroke: "var(--accent-primary)", "stroke-width": 1.3, "stroke-dasharray": "3 3" });
      el("line", { x1: padL, y1: py.toFixed(1), x2: px.toFixed(1), y2: py.toFixed(1), stroke: "var(--accent-primary)", "stroke-width": 1.3, "stroke-dasharray": "3 3" });
      el("circle", { cx: px.toFixed(1), cy: py.toFixed(1), r: 6.5, fill: "var(--accent-primary)", stroke: "var(--bg-primary)", "stroke-width": 2 });
      var anch = px > (padL + pw * 0.65) ? "end" : "start";
      var tx = anch === "end" ? (px - 9) : (px + 9);
      el("text", { x: tx.toFixed(1), y: Math.max(padT + 10, py - 9).toFixed(1), fill: "var(--accent-primary)", "font-size": 10.5, "font-weight": 700, "text-anchor": anch },
        msg("predTag").replace("{x}", fDec(predX, 0)).replace("{y}", fDec(predY, 1)));
    }

    el("text", { x: padL, y: H - 8, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "start" }, fDec(minX, 0));
    el("text", { x: (padL + pw).toFixed(1), y: H - 8, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "end" }, fDec(maxX, 0));
    el("text", { x: padL - 6, y: padT + 6, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "end" }, fDec(maxY, 0));
    el("text", { x: padL - 6, y: padT + ph, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "end" }, fDec(minY, 0));
    els.scatterWrap.appendChild(svg);
  }

  function renderDesc() {
    var tokens = (els.data1d.value || "").split(/[\s;\t\r\n]+|,(?=\s|$)/).filter(Boolean);
    var nums = [];
    tokens.forEach(function (tok) {
      // Handle comma-separated lists without spaces (e.g. "42,48,51") vs "$1,250"
      if (/^-?[$€£]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(tok.trim())) {
        var nv = parseCleanNum(tok);
        if (Number.isFinite(nv)) nums.push(nv);
      } else {
        tok.split(",").forEach(function (sub) {
          var nv2 = parseCleanNum(sub);
          if (Number.isFinite(nv2)) nums.push(nv2);
        });
      }
    });

    if (nums.length < 3) {
      var na = msg("naValue", "—");
      showAlert(msg("errNeed1d")); setDisabled(true); lastExport = null;
      [els.outMean, els.outStd, els.outIqr, els.outN, els.outMm, els.outSkew, els.outSem].forEach(function (e) { if (e) e.textContent = na; });
      els.outMedian.textContent = msg("kpiMedianSub") + ": " + na;
      els.outVar.textContent = msg("kpiVarSub") + ": " + na;
      els.outQuarts.textContent = msg("kpiQuartsSub") + ": " + na;
      els.outSum.textContent = msg("kpiSumSub") + ": " + na;
      els.outRange.textContent = msg("kpiRangeSub") + ": " + na;
      els.outCv.textContent = msg("kpiCvSub") + ": " + na;
      els.outlierBox.className = "statl-outlier-box";
      els.outlierMsg.textContent = na;
      if (els.printInputs) els.printInputs.textContent = "";
      clear(els.histWrap); return;
    }
    showAlert(""); setDisabled(false);

    var isSample = els.modeSel.value !== "pop";
    var basisLabel = isSample ? msg("modeSample") : msg("modePop");
    var r = calc1D(nums, isSample);

    els.outMean.textContent = fDec(r.mean, 2);
    els.outMedian.textContent = msg("kpiMedianSub") + ": " + fDec(r.median, 2);
    els.outStd.textContent = fDec(r.std, 2);
    els.outVar.textContent = msg("kpiVarSub") + ": " + fDec(r.variance, 2);
    els.outIqr.textContent = fDec(r.iqr, 2);
    els.outQuarts.textContent = "Q1: " + fDec(r.q1, 2) + " / Q3: " + fDec(r.q3, 2);
    els.outN.textContent = String(r.n);
    els.outSum.textContent = msg("kpiSumSub") + ": " + fDec(r.sum, 2);
    els.outMm.textContent = fDec(r.min, 2) + " – " + fDec(r.max, 2);
    els.outRange.textContent = msg("kpiRangeSub") + ": " + fDec(r.range, 2);
    els.outSkew.textContent = (r.skew >= 0 ? "+" : "") + fDec(r.skew, 2);
    els.outCv.textContent = msg("kpiCvSub") + ": " + (Number.isFinite(r.cv) ? fDec(r.cv, 1) + "%" : msg("naValue"));
    if (els.outSem) {
      els.outSem.textContent = msg("semCiVal")
        .replace("{sem}", fDec(r.sem, 2))
        .replace("{lo}", fDec(r.ciLo, 2))
        .replace("{hi}", fDec(r.ciHi, 2));
    }

    if (r.outliers.length) {
      els.outlierBox.className = "statl-outlier-box has-outliers";
      els.outlierMsg.textContent = msg("outlierFound")
        .replace("{n}", String(r.outliers.length))
        .replace("{lo}", fDec(r.loFence, 2))
        .replace("{hi}", fDec(r.hiFence, 2))
        .replace("{list}", r.outliers.join(", "));
    } else {
      els.outlierBox.className = "statl-outlier-box";
      els.outlierMsg.textContent = msg("outlierNone")
        .replace("{lo}", fDec(r.loFence, 2))
        .replace("{hi}", fDec(r.hiFence, 2));
    }

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputs1d").replace("{n}", String(r.n)).replace("{basis}", basisLabel);
    }

    renderHistogram(r);
    lastExport = [
      [msg("kpiCount"), String(r.n), basisLabel],
      [msg("kpiSumSub"), r.sum.toFixed(4), ""],
      [msg("kpiMean"), r.mean.toFixed(4), els.outSem ? els.outSem.textContent : ""],
      [msg("kpiMedianSub"), r.median.toFixed(4), ""],
      [msg("kpiStd"), r.std.toFixed(4), basisLabel],
      [msg("kpiVarSub"), r.variance.toFixed(4), ""],
      [msg("kpiIqr"), r.iqr.toFixed(4), "Q1=" + r.q1.toFixed(2) + " / Q3=" + r.q3.toFixed(2)],
      [msg("kpiMinMax"), r.min + " / " + r.max, msg("kpiRangeSub") + ": " + r.range],
      [msg("kpiSkew"), r.skew.toFixed(4), msg("kpiCvSub") + ": " + (Number.isFinite(r.cv) ? r.cv.toFixed(1) + "%" : msg("naValue"))],
      [msg("outlierTitle"), String(r.outliers.length), r.outliers.join(" | ")]
    ];
  }

  function renderReg() {
    var lines = (els.data2d.value || "").split(/\r?\n/).filter(function (l) { return l.trim() !== ""; });
    var pairs = [];
    lines.forEach(function (l) {
      var trimmed = l.trim();
      var parts = trimmed.indexOf("\t") !== -1 ? trimmed.split("\t") : (trimmed.indexOf(";") !== -1 ? trimmed.split(";") : trimmed.split(/,\s+|\s+|,(?!\d{3}(?:\D|$))/));
      parts = parts.map(function (p) { return p.trim(); }).filter(Boolean);
      if (parts.length >= 2) {
        var x = parseCleanNum(parts[0]), y = parseCleanNum(parts[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) pairs.push({ x: x, y: y });
      }
    });
    var r = pairs.length >= 3 ? calc2D(pairs) : null;
    if (!r) {
      var na = msg("naValue", "—");
      showAlert(msg("errNeed2d")); setDisabled(true); lastExport = null;
      [els.outEq, els.outR, els.outR2, els.outPredY].forEach(function (e) { e.textContent = na; });
      els.outSlope.textContent = na;
      els.outRStr.textContent = na;
      els.outSe.textContent = msg("kpiSeSub") + ": " + na;
      if (els.printInputs) els.printInputs.textContent = "";
      clear(els.scatterWrap); return;
    }
    showAlert(""); setDisabled(false);

    var signB = r.intercept >= 0 ? " + " : " - ";
    els.outEq.textContent = "y = " + fDec(r.slope, 3) + "x" + signB + fDec(Math.abs(r.intercept), 2);
    els.outSlope.textContent = "m = " + fDec(r.slope, 4) + " | b = " + fDec(r.intercept, 2);
    els.outR.textContent = fDec(r.r, 4);
    var ar = Math.abs(r.r);
    els.outRStr.textContent = ar >= 0.7 ? msg("kpiStrengthStrong") : (ar >= 0.4 ? msg("kpiStrengthMod") : msg("kpiStrengthWeak"));
    els.outR2.textContent = fDec(r.r2 * 100, 2) + "%";

    var px = parseCleanNum(els.predX.value);
    var predY = Number.isFinite(px) && els.predX.value.trim() !== "" ? (r.slope * px + r.intercept) : NaN;
    els.outPredY.textContent = fDec(predY, 2);
    els.outSe.textContent = msg("kpiSeSub") + ": " + fDec(r.se, 2);

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputs2d")
        .replace("{n}", String(r.n)).replace("{eq}", els.outEq.textContent).replace("{r}", r.r.toFixed(4));
    }

    renderScatter(r, px, predY);
    lastExport = [
      [msg("kpiCount"), String(r.n), msg("csvNotePairs")],
      [msg("kpiEq"), els.outEq.textContent, msg("csvNoteOls")],
      [msg("kpiR"), r.r.toFixed(5), els.outRStr.textContent],
      [msg("kpiR2"), (r.r2 * 100).toFixed(2) + "%", ""],
      [msg("kpiSeSub"), r.se.toFixed(4), ""],
      [msg("kpiPredY"), Number.isFinite(predY) ? predY.toFixed(4) : "", msg("csvNoteAtX").replace("{x}", els.predX.value)]
    ];
  }

  function render() {
    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    if (activeTab === "desc") renderDesc();
    else renderReg();
  }

  function switchTab(tab) {
    activeTab = tab;
    els.tabs.forEach(function (b) {
      var act = b.getAttribute("data-statl-tab") === tab;
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    Object.keys(els.panels).forEach(function (k) { els.panels[k].hidden = (k !== tab); });
    render();
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-statl-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    setPresetState(key);
    if (key === "reg") {
      els.data2d.value = SAMPLE_2D; els.predX.value = "5000";
      switchTab("reg");
    } else {
      els.data1d.value = SAMPLE_1D; els.modeSel.value = "sample";
      switchTab("desc");
    }
  }

  function wireCsvUpload(btn, fileInput, targetTextarea) {
    if (!btn || !fileInput || !targetTextarea) return;
    btn.addEventListener("click", function () { fileInput.click(); });
    fileInput.addEventListener("change", function () {
      var f = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!f || f.size <= 0 || f.size > 5 * 1024 * 1024) { showAlert(msg("errFileRead")); return; }
      var reader = new FileReader();
      reader.onload = function () {
        targetTextarea.value = String(reader.result || "");
        setPresetState(null);
        render();
      };
      reader.onerror = function () { showAlert(msg("errFileRead")); };
      reader.readAsText(f, "utf-8");
    });
  }

  wireCsvUpload(els.up1d, els.file1d, els.data1d);
  wireCsvUpload(els.up2d, els.file2d, els.data2d);

  els.forms.forEach(function (f) { if (f) f.addEventListener("submit", function (e) { e.preventDefault(); }); });
  els.tabs.forEach(function (b, idx) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-statl-tab")); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        var next = (idx + (e.key === "ArrowRight" ? 1 : -1) + els.tabs.length) % els.tabs.length;
        els.tabs[next].focus();
        switchTab(els.tabs[next].getAttribute("data-statl-tab"));
      }
    });
  });

  [els.data1d, els.modeSel, els.data2d, els.predX].forEach(function (el) {
    el.addEventListener("input", function () { setPresetState(null); render(); });
    el.addEventListener("change", render);
  });

  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-statl-preset")); }); });
  els.btnSample.addEventListener("click", function () { applyPreset(activeTab === "reg" ? "reg" : "orders"); });
  els.btnReset.addEventListener("click", function () {
    if (activeTab === "desc") els.data1d.value = "";
    else els.data2d.value = "";
    setPresetState(null); render();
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
    a.href = u; a.download = "eyelysis-statistics-regression-report.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    showFb(msg("csvDoneMsg"));
  });

  els.btnPrint.addEventListener("click", function () { if (lastExport) window.print(); });

  els.data1d.value = SAMPLE_1D;
  els.data2d.value = SAMPLE_2D;
  render();
})();
