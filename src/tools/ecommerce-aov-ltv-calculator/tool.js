(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  var CURRENCIES = { USD: "$", SAR: "SAR ", AED: "AED ", JOD: "JOD ", EGP: "EGP ", EUR: "€", GBP: "£" };

  var PRESETS = {
    dtc:      { currency: "USD", aov: 65,  freq: 3.6,  margin: 62, churn: 5.0,  lifespan: 1.67, cac: 55 },
    saas:     { currency: "USD", aov: 49,  freq: 12.0, margin: 82, churn: 3.5,  lifespan: 2.38, cac: 320 },
    regional: { currency: "SAR", aov: 210, freq: 2.8,  margin: 45, churn: 6.5,  lifespan: 1.28, cac: 95 }
  };

  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }
  function fNum(v, d) { return Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : msg("naValue", "—"); }
  function fMoney(v, c) {
    if (!Number.isFinite(v)) return msg("naValue", "—");
    return (v < 0 ? "-" : "") + (CURRENCIES[c] || "$") + fNum(Math.abs(v), 2);
  }

  function computeModel(aov, freq, marginPct, mode, churnPct, lifespanYrs, cac) {
    var lifeMonths = mode === "churn" ? (100 / churnPct) : (lifespanYrs * 12);
    var lifeYears = lifeMonths / 12;
    var monthlyChurn = mode === "churn" ? (churnPct / 100) : Math.min(0.95, 1 / lifeMonths);
    var annualRet = Math.pow(1 - monthlyChurn, 12) * 100;

    var annualRev = aov * freq;
    var annualGrossProfit = annualRev * (marginPct / 100);
    var monthlyGrossProfit = annualGrossProfit / 12;
    var grossLtv = annualRev * lifeYears;
    var netLtv = annualGrossProfit * lifeYears;
    var netValueAfterCac = netLtv - cac;
    var ratio = cac > 0 ? (netLtv / cac) : NaN;
    var paybackMonths = monthlyGrossProfit > 0 ? (cac / monthlyGrossProfit) : NaN;
    var orderGrossProfit = aov * (marginPct / 100);
    var paybackOrders = orderGrossProfit > 0 ? (cac / orderGrossProfit) : NaN;
    var maxCac3 = netLtv / 3;

    var curve = [];
    var cum = 0;
    var crossMonth = NaN;
    for (var m = 1; m <= 24; m++) {
      var prevCum = cum;
      var surv = Math.pow(1 - monthlyChurn, m - 1);
      cum += monthlyGrossProfit * surv;
      curve.push({ m: m, cum: cum });
      if (cac > 0 && !Number.isFinite(crossMonth) && cum >= cac) {
        var stepGain = cum - prevCum;
        var frac = stepGain > 0 ? ((cac - prevCum) / stepGain) : 0;
        crossMonth = (m - 1) + frac;
      }
    }

    return {
      lifeMonths: lifeMonths, lifeYears: lifeYears, monthlyChurn: monthlyChurn, annualRet: annualRet,
      annualRev: annualRev, annualGrossProfit: annualGrossProfit, monthlyGrossProfit: monthlyGrossProfit,
      grossLtv: grossLtv, netLtv: netLtv, netValueAfterCac: netValueAfterCac, ratio: ratio,
      paybackMonths: paybackMonths, paybackOrders: paybackOrders, maxCac3: maxCac3,
      curve: curve, crossMonth: crossMonth
    };
  }

  var app = document.getElementById("ltvc-app");
  if (!app) return;

  var mode = "churn";
  var lastRes = null;
  var fbTimer = null;

  var els = {
    form: document.getElementById("ltvc-form"),
    alert: document.getElementById("ltvc-alert"),
    printMeta: document.getElementById("ltvc-print-meta"),
    printInputs: document.getElementById("ltvc-print-inputs"),
    currency: document.getElementById("ltvc-currency"),
    aov: document.getElementById("ltvc-aov"),
    freq: document.getElementById("ltvc-freq"),
    margin: document.getElementById("ltvc-margin"),
    churn: document.getElementById("ltvc-churn"),
    lifespan: document.getElementById("ltvc-lifespan"),
    cac: document.getElementById("ltvc-cac"),
    churnWrap: document.getElementById("ltvc-churn-wrap"),
    lifeWrap: document.getElementById("ltvc-life-wrap"),
    status: document.getElementById("ltvc-status"),
    outNetLtv: document.getElementById("ltvc-out-net-ltv"),
    outGrossSub: document.getElementById("ltvc-out-gross-sub"),
    outRatio: document.getElementById("ltvc-out-ratio"),
    outNetValSub: document.getElementById("ltvc-out-netval-sub"),
    outPayback: document.getElementById("ltvc-out-payback"),
    outPaybackOrd: document.getElementById("ltvc-out-payback-ord"),
    outLife: document.getElementById("ltvc-out-life"),
    outRetSub: document.getElementById("ltvc-out-ret-sub"),
    outAnnRev: document.getElementById("ltvc-out-ann-rev"),
    outAnnProf: document.getElementById("ltvc-out-ann-prof"),
    outMaxCac: document.getElementById("ltvc-out-max-cac"),
    chart: document.getElementById("ltvc-chart"),
    matrixBody: document.getElementById("ltvc-matrix-body"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-ltvc-preset]")),
    modeBtns: Array.prototype.slice.call(document.querySelectorAll("[data-ltvc-mode]")),
    btnSample: document.getElementById("ltvc-load-sample"),
    btnReset: document.getElementById("ltvc-reset"),
    btnCopy: document.getElementById("ltvc-copy"),
    btnCsv: document.getElementById("ltvc-csv"),
    btnPrint: document.getElementById("ltvc-print"),
    feedback: document.getElementById("ltvc-feedback")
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

  function renderCurve(r, cac) {
    clear(els.chart);
    var ns = "http://www.w3.org/2000/svg";
    var W = 520, H = 200, padL = 52, padR = 24, padT = 22, padB = 28;
    var pw = W - padL - padR, ph = H - padT - padB;
    var maxY = Math.max(r.curve[r.curve.length - 1].cum, cac * 1.15, 1) * 1.1;
    function sx(m) { return padL + (Math.max(0, Math.min(24, m)) / 24) * pw; }
    function sy(v) { return padT + ph - (v / maxY) * ph; }

    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "ltvc-svg");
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

    var pts = [{ m: 0, cum: 0 }].concat(r.curve);
    var area = [sx(0).toFixed(1) + "," + sy(0).toFixed(1)]
      .concat(pts.map(function (p) { return sx(p.m).toFixed(1) + "," + sy(p.cum).toFixed(1); }))
      .concat([sx(24).toFixed(1) + "," + sy(0).toFixed(1)]).join(" ");
    el("polygon", { points: area, fill: "var(--ltvc-neutral-bg)" });

    var dPath = pts.map(function (p, i) { return (i === 0 ? "M" : "L") + sx(p.m).toFixed(1) + " " + sy(p.cum).toFixed(1); }).join(" ");
    el("path", { d: dPath, fill: "none", stroke: "var(--accent-primary)", "stroke-width": 2.8 });

    if (cac > 0 && cac <= maxY) {
      var cy = sy(cac);
      el("line", { x1: padL, y1: cy.toFixed(1), x2: padL + pw, y2: cy.toFixed(1), stroke: "var(--ltvc-danger)", "stroke-width": 1.8, "stroke-dasharray": "5 3" });

      // Payback Intersection Dot & Callout
      if (Number.isFinite(r.crossMonth) && r.crossMonth > 0 && r.crossMonth <= 24) {
        var px = sx(r.crossMonth);
        el("line", { x1: px.toFixed(1), y1: cy.toFixed(1), x2: px.toFixed(1), y2: (padT + ph).toFixed(1), stroke: "var(--ltvc-success)", "stroke-width": 1.4, "stroke-dasharray": "3 3" });
        el("circle", { cx: px.toFixed(1), cy: cy.toFixed(1), r: 5.5, fill: "var(--bg-primary)", stroke: "var(--ltvc-success)", "stroke-width": 2.6 });
        var tagAnchor = r.crossMonth > 18 ? "end" : "start";
        var tagX = r.crossMonth > 18 ? (px - 8) : (px + 8);
        el("text", { x: tagX.toFixed(1), y: Math.max(padT + 10, cy - 8).toFixed(1), fill: "var(--ltvc-success)", "font-size": 10, "font-weight": 700, "text-anchor": tagAnchor },
          msg("axisPaybackTag").replace("{m}", r.crossMonth.toFixed(1)));
      }
    }

    el("text", { x: padL, y: H - 8, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "start" }, msg("axisM1"));
    el("text", { x: (padL + pw / 2).toFixed(1), y: H - 8, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "middle" }, msg("axisM12"));
    el("text", { x: (padL + pw).toFixed(1), y: H - 8, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "end" }, msg("axisM24"));
    el("text", { x: padL - 6, y: padT + 6, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "end" }, Math.round(maxY).toLocaleString("en-US"));
    el("text", { x: padL - 6, y: padT + ph, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "end" }, "0");
    els.chart.appendChild(svg);
  }

  function render() {
    var curr = els.currency.value || "USD";
    var aov = num(els.aov), freq = num(els.freq), margin = num(els.margin);
    var churn = num(els.churn), lifespan = num(els.lifespan), cac = num(els.cac);

    var bad = !Number.isFinite(aov) || aov <= 0 || !Number.isFinite(freq) || freq <= 0 ||
      !Number.isFinite(margin) || margin < 1 || margin > 100 || !Number.isFinite(cac) || cac < 0 ||
      (mode === "churn" && (!Number.isFinite(churn) || churn < 0.1 || churn > 95)) ||
      (mode === "lifespan" && (!Number.isFinite(lifespan) || lifespan <= 0 || lifespan > 30));

    if (bad) {
      var na = msg("naValue", "—");
      els.alert.hidden = false; els.alert.textContent = msg("errInvalid");
      setDisabled(true); lastRes = null;
      els.status.className = "ltvc-status is-warn"; els.status.textContent = msg("stPending");
      [els.outNetLtv, els.outRatio, els.outPayback, els.outLife, els.outAnnRev, els.outMaxCac].forEach(function (e) { e.textContent = na; });
      els.outGrossSub.textContent = msg("kpiGrossLtvSub") + ": " + na;
      els.outNetValSub.textContent = msg("kpiNetValueSub") + ": " + na;
      els.outPaybackOrd.textContent = na;
      els.outRetSub.textContent = msg("kpiRetentionSub") + ": " + na;
      els.outAnnProf.textContent = msg("kpiAnnualProfitSub") + ": " + na;
      if (els.printInputs) els.printInputs.textContent = "";
      clear(els.chart); clear(els.matrixBody);
      return;
    }

    els.alert.hidden = true;
    setDisabled(false);

    var r = computeModel(aov, freq, margin, mode, churn, lifespan, cac);
    lastRes = { curr: curr, aov: aov, freq: freq, margin: margin, cac: cac, r: r };

    if (cac === 0) {
      els.status.className = "ltvc-status"; els.status.textContent = msg("stOrganic");
    } else if (r.ratio >= 5) {
      els.status.className = "ltvc-status"; els.status.textContent = msg("stScale");
    } else if (r.ratio >= 3) {
      els.status.className = "ltvc-status"; els.status.textContent = msg("stHealthy");
    } else if (r.ratio >= 1) {
      els.status.className = "ltvc-status is-warn"; els.status.textContent = msg("stTight");
    } else {
      els.status.className = "ltvc-status is-loss"; els.status.textContent = msg("stLoss");
    }

    els.outNetLtv.textContent = fMoney(r.netLtv, curr);
    els.outGrossSub.textContent = msg("kpiGrossLtvSub") + ": " + fMoney(r.grossLtv, curr);
    els.outRatio.textContent = Number.isFinite(r.ratio) ? (fNum(r.ratio, 2) + " : 1") : msg("naValue");
    els.outNetValSub.textContent = msg("kpiNetValueSub") + ": " + fMoney(r.netValueAfterCac, curr);
    els.outPayback.textContent = Number.isFinite(r.paybackMonths) ? (fNum(r.paybackMonths, 1) + " " + msg("monthsUnit")) : msg("naValue");
    els.outPaybackOrd.textContent = msg("kpiPaybackOrdersSub") + ": " + (Number.isFinite(r.paybackOrders) ? (fNum(r.paybackOrders, 1) + " " + msg("ordersUnit")) : msg("naValue"));
    els.outLife.textContent = fNum(r.lifeMonths, 1) + " " + msg("monthsUnit") + " (" + fNum(r.lifeYears, 2) + " " + msg("yearsUnit") + ")";
    els.outRetSub.textContent = msg("kpiRetentionSub") + ": " + fNum(r.annualRet, 1) + "%";
    els.outAnnRev.textContent = fMoney(r.annualRev, curr);
    els.outAnnProf.textContent = msg("kpiAnnualProfitSub") + ": " + fMoney(r.annualGrossProfit, curr);
    els.outMaxCac.textContent = fMoney(r.maxCac3, curr);

    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputs")
        .replace("{aov}", fMoney(aov, curr)).replace("{freq}", fNum(freq, 1))
        .replace("{m}", fNum(margin, 1)).replace("{life}", fNum(r.lifeYears, 2))
        .replace("{cac}", fMoney(cac, curr));
    }

    renderCurve(r, cac);

    var effChurnPct = r.monthlyChurn * 100;
    var levers = [
      { key: "levBase",    base: true,  m: computeModel(aov,        freq,        margin, "churn", effChurnPct,        0, cac) },
      { key: "levAov10",   base: false, m: computeModel(aov * 1.10, freq,        margin, "churn", effChurnPct,        0, cac) },
      { key: "levFreq15",  base: false, m: computeModel(aov,        freq * 1.15, margin, "churn", effChurnPct,        0, cac) },
      { key: "levChurn20", base: false, m: computeModel(aov,        freq,        margin, "churn", effChurnPct * 0.80, 0, cac) },
      { key: "levCombo",   base: false, m: computeModel(aov * 1.10, freq * 1.15, margin, "churn", effChurnPct * 0.80, 0, cac) }
    ];
    clear(els.matrixBody);
    levers.forEach(function (lv) {
      var tr = document.createElement("tr");
      if (lv.base) tr.className = "is-baseline";
      var gain = lv.m.netLtv - r.netLtv;
      var gainPct = r.netLtv > 0 ? (gain / r.netLtv) * 100 : 0;
      [
        { t: msg(lv.key), ltr: false },
        { t: fMoney(lv.m.netLtv, curr), ltr: true },
        { t: Number.isFinite(lv.m.ratio) ? (fNum(lv.m.ratio, 2) + " : 1") : msg("naValue"), ltr: true },
        { t: Number.isFinite(lv.m.paybackMonths) ? (fNum(lv.m.paybackMonths, 1) + " " + msg("monthsUnit")) : msg("naValue"), ltr: true },
        { t: lv.base ? msg("naValue") : ("+" + fMoney(gain, curr) + " (+" + fNum(gainPct, 1) + "%)"), ltr: true }
      ].forEach(function (cell) {
        var td = document.createElement("td");
        if (cell.ltr) td.setAttribute("dir", "ltr");
        td.textContent = cell.t;
        tr.appendChild(td);
      });
      els.matrixBody.appendChild(tr);
    });
  }

  function setMode(next) {
    var target = next === "lifespan" ? "lifespan" : "churn";
    if (target !== mode) {
      if (target === "lifespan") {
        var cVal = num(els.churn);
        if (Number.isFinite(cVal) && cVal >= 0.1 && cVal <= 95) {
          els.lifespan.value = Math.min(30, Math.max(0.1, (100 / cVal) / 12)).toFixed(2);
        }
      } else {
        var lVal = num(els.lifespan);
        if (Number.isFinite(lVal) && lVal > 0 && lVal <= 30) {
          els.churn.value = Math.min(95, Math.max(0.1, 100 / (lVal * 12))).toFixed(2);
        }
      }
    }
    mode = target;
    els.churnWrap.hidden = (mode === "lifespan");
    els.lifeWrap.hidden = (mode !== "lifespan");
    els.modeBtns.forEach(function (b) {
      var act = b.getAttribute("data-ltvc-mode") === mode;
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
    render();
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-ltvc-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key] || PRESETS.dtc;
    els.currency.value = p.currency; els.aov.value = String(p.aov); els.freq.value = String(p.freq);
    els.margin.value = String(p.margin); els.churn.value = String(p.churn); els.lifespan.value = String(p.lifespan);
    els.cac.value = String(p.cac);
    setPresetState(key);
    render();
  }

  if (els.form) els.form.addEventListener("submit", function (e) { e.preventDefault(); });
  [els.currency, els.aov, els.freq, els.margin, els.churn, els.lifespan, els.cac].forEach(function (el) {
    el.addEventListener("input", function () { setPresetState(null); render(); });
    el.addEventListener("change", render);
  });
  els.modeBtns.forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-ltvc-mode")); }); });
  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-ltvc-preset")); }); });
  els.btnSample.addEventListener("click", function () { setMode("churn"); applyPreset("dtc"); });
  els.btnReset.addEventListener("click", function () {
    [els.aov, els.freq, els.margin, els.churn, els.lifespan, els.cac].forEach(function (el) { el.value = ""; });
    setPresetState(null); render();
  });

  els.btnCopy.addEventListener("click", function () {
    if (!lastRes) return;
    var r = lastRes.r, c = lastRes.curr;
    var payTxt = Number.isFinite(r.paybackMonths) ? (fNum(r.paybackMonths, 1) + " " + msg("monthsUnit")) : msg("naValue");
    var txt = [
      msg("summaryHeader"),
      "----------------------------------------",
      msg("kpiNetLtv") + ": " + fMoney(r.netLtv, c) + " (" + msg("kpiGrossLtvSub") + ": " + fMoney(r.grossLtv, c) + ")",
      msg("kpiRatio") + ": " + (Number.isFinite(r.ratio) ? fNum(r.ratio, 2) + " : 1" : msg("naValue")),
      msg("kpiPayback") + ": " + payTxt,
      msg("kpiMaxCac") + ": " + fMoney(r.maxCac3, c)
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
  });

  els.btnCsv.addEventListener("click", function () {
    if (!lastRes) return;
    var r = lastRes.r;
    var rows = [
      [msg("csvHMetric"), msg("csvHVal"), msg("csvHNote")],
      [msg("lblCurrency"), lastRes.curr, ""],
      [msg("lblAov"), lastRes.aov.toFixed(2), ""],
      [msg("lblFreq"), lastRes.freq.toFixed(2), ""],
      [msg("lblMargin"), lastRes.margin.toFixed(1) + "%", ""],
      [msg("lblCac"), lastRes.cac.toFixed(2), ""],
      [msg("kpiGrossLtvSub"), r.grossLtv.toFixed(2), msg("csvNoteGross")],
      [msg("kpiNetLtv"), r.netLtv.toFixed(2), msg("csvNoteNet")],
      [msg("kpiRatio"), Number.isFinite(r.ratio) ? r.ratio.toFixed(2) : "", msg("csvNoteRatio")],
      [msg("kpiPayback"), Number.isFinite(r.paybackMonths) ? r.paybackMonths.toFixed(1) : "", msg("csvNotePayback")],
      [msg("kpiMaxCac"), r.maxCac3.toFixed(2), msg("csvNoteMaxCac")]
    ];
    var csv = "\uFEFF" + rows.map(function (row) {
      return row.map(function (c) { var s = String(c); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",");
    }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = "eyelysis-aov-ltv-report.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    showFb(msg("csvDoneMsg"));
  });

  els.btnPrint.addEventListener("click", function () { if (lastRes) window.print(); });

  applyPreset("dtc");
})();
