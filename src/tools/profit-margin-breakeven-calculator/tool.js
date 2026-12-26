(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  var CURRENCIES = {
    USD: "$", SAR: "SAR ", AED: "AED ", JOD: "JOD ", EGP: "EGP ", EUR: "€", GBP: "£"
  };

  var PRESETS = {
    ecom: { currency: "USD", unitCost: 28, sellPrice: 75, targetUnitMargin: 50, varPct: 3.5, varFlat: 5.5, fixed: 6500, units: 320, targetProfit: 8000 },
    saas: { currency: "USD", unitCost: 4, sellPrice: 49, targetUnitMargin: 80, varPct: 2.9, varFlat: 1.2, fixed: 12000, units: 420, targetProfit: 15000 },
    cafe: { currency: "SAR", unitCost: 4.5, sellPrice: 18, targetUnitMargin: 65, varPct: 2.0, varFlat: 1.0, fixed: 18000, units: 2400, targetProfit: 12000 }
  };

  var mode = "price";
  var lastResult = null;
  var feedbackTimer = null;

  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }
  function fNum(v, d) { return Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : msg("naValue", "—"); }
  function fRaw(v, d) { return Number.isFinite(v) ? v.toFixed(d) : ""; }
  function fMoney(v, c) {
    if (!Number.isFinite(v)) return msg("naValue", "—");
    var sym = CURRENCIES[c] || "$";
    return (v < 0 ? "-" : "") + sym + fNum(Math.abs(v), 2);
  }
  function fPct(v) { return Number.isFinite(v) ? fNum(v, 1) + "%" : msg("naValue", "—"); }

  function calculate(inp) {
    var errors = [];
    var warnings = [];
    var nums = [inp.unitCost, inp.sellPrice, inp.targetUnitMargin, inp.varPct, inp.varFlat, inp.fixed, inp.units, inp.targetProfit];
    if (nums.some(function (v) { return !Number.isFinite(v); })) {
      return { valid: false, errors: [msg("errInvalid")], warnings: [] };
    }
    if (nums.some(function (v) { return v < 0; })) {
      errors.push(msg("errNegative"));
    }
    if (inp.varPct >= 99) {
      errors.push(msg("errRateBounds"));
    }

    var price = inp.sellPrice;
    if (inp.mode === "target") {
      var denom = 1 - (inp.varPct / 100) - (inp.targetUnitMargin / 100);
      if (denom <= 0.01) {
        errors.push(msg("errTargetHigh"));
      } else {
        price = (inp.unitCost + inp.varFlat) / denom;
      }
    } else if (price <= 0) {
      errors.push(msg("errPriceZero"));
    }

    if (errors.length) return { valid: false, errors: errors, warnings: [] };

    var varFeeAmount = price * (inp.varPct / 100);
    var totalVarUnit = inp.unitCost + inp.varFlat + varFeeAmount;
    var grossUnitProfit = price - inp.unitCost;
    var grossMarginPct = (grossUnitProfit / price) * 100;
    var unitContribution = price - totalVarUnit;
    var contribMarginPct = (unitContribution / price) * 100;
    var markupPct = inp.unitCost > 0 ? (grossUnitProfit / inp.unitCost) * 100 : NaN;

    var hasPosUnit = unitContribution > 0;
    if (!hasPosUnit) warnings.push(msg("warnUnitLoss"));

    var beUnitsExact = hasPosUnit ? (inp.fixed / unitContribution) : NaN;
    var beUnits = hasPosUnit ? Math.ceil(beUnitsExact) : NaN;
    var beRevenue = hasPosUnit ? (beUnitsExact * price) : NaN;

    var varDenom = 1 - (inp.varPct / 100);
    var bePrice = (inp.units > 0 && varDenom > 0.01)
      ? ((inp.unitCost + inp.varFlat + (inp.fixed / inp.units)) / varDenom)
      : NaN;

    var monthlyRev = inp.units * price;
    var monthlyProfit = (inp.units * unitContribution) - inp.fixed;
    var monthlyNetMarginPct = monthlyRev > 0 ? (monthlyProfit / monthlyRev) * 100 : NaN;
    var safetyPct = (hasPosUnit && inp.units > 0) ? ((inp.units - beUnitsExact) / inp.units) * 100 : NaN;

    var targetUnitsExact = hasPosUnit ? ((inp.fixed + inp.targetProfit) / unitContribution) : NaN;
    var targetUnits = hasPosUnit ? Math.ceil(targetUnitsExact) : NaN;
    var targetRevenue = hasPosUnit ? (targetUnitsExact * price) : NaN;

    var status = "neutral";
    if (!hasPosUnit) status = "neg-unit";
    else if (monthlyProfit > inp.fixed * 0.05) status = "healthy";
    else if (monthlyProfit >= -inp.fixed * 0.05) status = "tight";
    else status = "below";

    var scenDefs = [
      { key: "scenDown20", m: 0.80, base: false },
      { key: "scenDown10", m: 0.90, base: false },
      { key: "scenCurrent", m: 1.00, base: true },
      { key: "scenUp10", m: 1.10, base: false },
      { key: "scenUp20", m: 1.20, base: false }
    ];
    var scenarios = scenDefs.map(function (sd) {
      var sp = price * sd.m;
      var uc = sp - inp.unitCost - inp.varFlat - sp * (inp.varPct / 100);
      var cm = sp > 0 ? (uc / sp) * 100 : NaN;
      var mk = inp.unitCost > 0 ? ((sp - inp.unitCost) / inp.unitCost) * 100 : NaN;
      var bu = uc > 0 ? Math.ceil(inp.fixed / uc) : NaN;
      var mp = (inp.units * uc) - inp.fixed;
      return { label: msg(sd.key), base: sd.base, price: sp, contribPct: cm, markupPct: mk, beUnits: bu, monthlyProfit: mp };
    });

    return {
      valid: true, errors: [], warnings: warnings, mode: inp.mode, currency: inp.currency,
      price: price, unitCost: inp.unitCost, varPct: inp.varPct, varFlat: inp.varFlat,
      totalVarUnit: totalVarUnit, grossUnitProfit: grossUnitProfit, fixed: inp.fixed, units: inp.units, targetProfit: inp.targetProfit,
      hasPosUnit: hasPosUnit, grossMarginPct: grossMarginPct, unitContribution: unitContribution, contribMarginPct: contribMarginPct,
      markupPct: markupPct, beUnitsExact: beUnitsExact, beUnits: beUnits, beRevenue: beRevenue, bePrice: bePrice,
      monthlyRev: monthlyRev, monthlyProfit: monthlyProfit, monthlyNetMarginPct: monthlyNetMarginPct, safetyPct: safetyPct,
      targetUnits: targetUnits, targetRevenue: targetRevenue, status: status, scenarios: scenarios
    };
  }

  var app = document.getElementById("pmbe-app");
  if (!app) return;

  var inputs = {
    currency: document.getElementById("pmbe-currency"),
    unitCost: document.getElementById("pmbe-unit-cost"),
    sellPrice: document.getElementById("pmbe-sell-price"),
    targetUnitMargin: document.getElementById("pmbe-target-unit-margin"),
    varPct: document.getElementById("pmbe-var-pct"),
    varFlat: document.getElementById("pmbe-var-flat"),
    fixed: document.getElementById("pmbe-fixed"),
    units: document.getElementById("pmbe-units"),
    targetProfit: document.getElementById("pmbe-target-profit")
  };

  var els = {
    form: document.getElementById("pmbe-form"),
    priceWrap: document.getElementById("pmbe-price-wrap"),
    targetWrap: document.getElementById("pmbe-target-margin-wrap"),
    alert: document.getElementById("pmbe-alert"),
    status: document.getElementById("pmbe-status"),
    margin: document.getElementById("pmbe-out-margin"),
    grossSub: document.getElementById("pmbe-out-gross-sub"),
    markup: document.getElementById("pmbe-out-markup"),
    unitSub: document.getElementById("pmbe-out-unit-sub"),
    beUnits: document.getElementById("pmbe-out-be-units"),
    beRevSub: document.getElementById("pmbe-out-be-rev-sub"),
    monthlyProfit: document.getElementById("pmbe-out-monthly-profit"),
    monthlyRevSub: document.getElementById("pmbe-out-monthly-rev-sub"),
    profitCard: document.getElementById("pmbe-profit-card"),
    safety: document.getElementById("pmbe-out-safety"),
    sixthLabel: document.getElementById("pmbe-sixth-label"),
    targetUnits: document.getElementById("pmbe-out-target-units"),
    targetRevSub: document.getElementById("pmbe-out-target-rev-sub"),
    bePrice: document.getElementById("pmbe-out-be-price"),
    totalVar: document.getElementById("pmbe-out-total-var"),
    grossUnit: document.getElementById("pmbe-out-gross-unit"),
    netMargin: document.getElementById("pmbe-out-net-margin"),
    chartWrap: document.getElementById("pmbe-chart-wrap"),
    matrixBody: document.getElementById("pmbe-matrix-body"),
    feedback: document.getElementById("pmbe-feedback"),
    printMeta: document.getElementById("pmbe-print-meta"),
    printInputs: document.getElementById("pmbe-print-inputs"),
    presetBtns: Array.prototype.slice.call(document.querySelectorAll("[data-pmbe-preset]")),
    modeBtns: Array.prototype.slice.call(document.querySelectorAll("[data-pmbe-mode]")),
    btnSample: document.getElementById("pmbe-load-sample"),
    btnReset: document.getElementById("pmbe-reset"),
    btnCopy: document.getElementById("pmbe-copy"),
    btnCsv: document.getElementById("pmbe-csv"),
    btnPrint: document.getElementById("pmbe-print")
  };

  function parseVal(el) {
    if (!el) return 0;
    if (el.validity && el.validity.badInput) return NaN;
    var s = String(el.value || "").replace(/,/g, "").trim();
    if (s === "") return 0;
    var n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  function renderChart(r) {
    clear(els.chartWrap);
    if (!r || !r.valid) return;
    if (!r.hasPosUnit) {
      var note = document.createElement("p");
      note.className = "pmbe-chart-empty";
      note.textContent = msg("chartLossNote");
      els.chartWrap.appendChild(note);
      return;
    }

    var ns = "http://www.w3.org/2000/svg";
    var W = 520, H = 205, padL = 52, padR = 18, padT = 16, padB = 28;
    var pw = W - padL - padR, ph = H - padT - padB;
    var maxUnits = Math.max(r.units * 1.4, Number.isFinite(r.beUnitsExact) ? r.beUnitsExact * 1.8 : 0, 100);
    var maxMoney = Math.max(maxUnits * r.price, r.fixed + maxUnits * r.totalVarUnit, 1);

    function sx(u) { return padL + (u / maxUnits) * pw; }
    function sy(m) { return padT + ph - (m / maxMoney) * ph; }

    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "pmbe-be-svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("aria-hidden", "true");

    function line(x1, y1, x2, y2, stroke, width, dash) {
      var l = document.createElementNS(ns, "line");
      l.setAttribute("x1", x1.toFixed(1)); l.setAttribute("y1", y1.toFixed(1));
      l.setAttribute("x2", x2.toFixed(1)); l.setAttribute("y2", y2.toFixed(1));
      l.setAttribute("stroke", stroke); l.setAttribute("stroke-width", String(width));
      if (dash) l.setAttribute("stroke-dasharray", dash);
      svg.appendChild(l);
    }

    // Axes
    line(padL, padT, padL, padT + ph, "var(--border-strong)", 1.2);
    line(padL, padT + ph, padL + pw, padT + ph, "var(--border-strong)", 1.2);

    if (Number.isFinite(r.beUnitsExact) && r.beUnitsExact >= 0 && r.beUnitsExact <= maxUnits) {
      var bx = sx(r.beUnitsExact), by = sy(r.beRevenue);

      // Loss Zone shaded triangle (0 -> Break-Even)
      if (r.beUnitsExact > 0) {
        var lossPoly = document.createElementNS(ns, "polygon");
        lossPoly.setAttribute("points", [
          sx(0).toFixed(1) + "," + sy(0).toFixed(1),
          sx(0).toFixed(1) + "," + sy(r.fixed).toFixed(1),
          bx.toFixed(1) + "," + by.toFixed(1)
        ].join(" "));
        lossPoly.setAttribute("fill", "var(--pmbe-danger-bg)");
        svg.appendChild(lossPoly);
      }

      // Profit Zone shaded triangle (Break-Even -> maxUnits)
      if (r.beUnitsExact < maxUnits) {
        var profitPoly = document.createElementNS(ns, "polygon");
        profitPoly.setAttribute("points", [
          bx.toFixed(1) + "," + by.toFixed(1),
          sx(maxUnits).toFixed(1) + "," + sy(maxUnits * r.price).toFixed(1),
          sx(maxUnits).toFixed(1) + "," + sy(r.fixed + maxUnits * r.totalVarUnit).toFixed(1)
        ].join(" "));
        profitPoly.setAttribute("fill", "var(--pmbe-success-bg)");
        svg.appendChild(profitPoly);
      }

      // Cost & Revenue Lines
      line(sx(0), sy(r.fixed), sx(maxUnits), sy(r.fixed + maxUnits * r.totalVarUnit), "var(--text-secondary)", 2.2);
      line(sx(0), sy(0), sx(maxUnits), sy(maxUnits * r.price), "var(--accent-primary)", 2.8);

      // Break-Even drop line + marker
      line(bx, by, bx, padT + ph, "var(--pmbe-success)", 1.4, "4 3");
      var c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", bx.toFixed(1)); c.setAttribute("cy", by.toFixed(1));
      c.setAttribute("r", "5.5");
      c.setAttribute("fill", "var(--bg-primary)");
      c.setAttribute("stroke", "var(--pmbe-success)");
      c.setAttribute("stroke-width", "2.6");
      svg.appendChild(c);
    } else {
      line(sx(0), sy(r.fixed), sx(maxUnits), sy(r.fixed + maxUnits * r.totalVarUnit), "var(--text-secondary)", 2.2);
      line(sx(0), sy(0), sx(maxUnits), sy(maxUnits * r.price), "var(--accent-primary)", 2.8);
    }

    function label(x, y, text, anchor) {
      var t = document.createElementNS(ns, "text");
      t.setAttribute("x", x.toFixed(1)); t.setAttribute("y", y.toFixed(1));
      t.setAttribute("fill", "var(--text-secondary)");
      t.setAttribute("font-size", "10");
      t.setAttribute("text-anchor", anchor || "middle");
      t.textContent = text;
      svg.appendChild(t);
    }
    label(padL, H - 8, "0", "start");
    label(padL + pw / 2, H - 8, fNum(Math.round(maxUnits / 2), 0), "middle");
    label(padL + pw, H - 8, fNum(Math.round(maxUnits), 0), "end");
    label(padL - 6, padT + 6, fNum(Math.round(maxMoney), 0), "end");
    label(padL - 6, padT + ph, "0", "end");

    els.chartWrap.appendChild(svg);
  }

  function renderMatrix(r) {
    clear(els.matrixBody);
    if (!r || !r.valid) return;
    r.scenarios.forEach(function (sc) {
      var tr = document.createElement("tr");
      if (sc.base) tr.className = "is-baseline";
      [
        { txt: sc.label, ltr: false },
        { txt: fMoney(sc.price, r.currency), ltr: true },
        { txt: fPct(sc.contribPct), ltr: true },
        { txt: fPct(sc.markupPct), ltr: true },
        { txt: Number.isFinite(sc.beUnits) ? fNum(sc.beUnits, 0) : msg("kpiUnreachable"), ltr: true },
        { txt: fMoney(sc.monthlyProfit, r.currency), ltr: true }
      ].forEach(function (cell) {
        var td = document.createElement("td");
        if (cell.ltr) td.setAttribute("dir", "ltr");
        td.textContent = cell.txt;
        tr.appendChild(td);
      });
      els.matrixBody.appendChild(tr);
    });
  }

  function setDisabled(dis) {
    if (els.btnCopy) els.btnCopy.disabled = dis;
    if (els.btnCsv) els.btnCsv.disabled = dis;
    if (els.btnPrint) els.btnPrint.disabled = dis;
  }

  function updatePrint(r) {
    var today = new Date().toISOString().slice(0, 10);
    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + today;
    if (els.printInputs) {
      els.printInputs.textContent = (r && r.valid)
        ? msg("printInputs")
            .replace("{price}", fMoney(r.price, r.currency))
            .replace("{cost}", fMoney(r.unitCost, r.currency))
            .replace("{fixed}", fMoney(r.fixed, r.currency))
            .replace("{units}", fNum(r.units, 0))
        : "";
    }
  }

  function render() {
    var inp = {
      mode: mode,
      currency: inputs.currency ? inputs.currency.value : "USD",
      unitCost: parseVal(inputs.unitCost),
      sellPrice: parseVal(inputs.sellPrice),
      targetUnitMargin: parseVal(inputs.targetUnitMargin),
      varPct: parseVal(inputs.varPct),
      varFlat: parseVal(inputs.varFlat),
      fixed: parseVal(inputs.fixed),
      units: parseVal(inputs.units),
      targetProfit: parseVal(inputs.targetProfit)
    };
    var r = calculate(inp);
    lastResult = r;

    if (!r.valid) {
      var na = msg("naValue", "—");
      setDisabled(true);
      updatePrint(null);
      els.alert.hidden = false;
      els.alert.className = "pmbe-alert";
      els.alert.textContent = r.errors.join(" ");
      els.status.className = "pmbe-status is-neutral";
      els.status.textContent = msg("statusPending");
      [els.margin, els.markup, els.beUnits, els.monthlyProfit, els.safety, els.targetUnits, els.bePrice, els.totalVar, els.grossUnit, els.netMargin].forEach(function (el) {
        if (el) el.textContent = na;
      });
      if (els.grossSub) els.grossSub.textContent = msg("kpiGrossSub") + ": " + na;
      if (els.unitSub) els.unitSub.textContent = msg("kpiUnitProfitSub") + ": " + na;
      if (els.beRevSub) els.beRevSub.textContent = msg("kpiBeRevSub") + ": " + na;
      if (els.monthlyRevSub) els.monthlyRevSub.textContent = msg("kpiNetRevSub") + ": " + na;
      if (els.targetRevSub) els.targetRevSub.textContent = msg("kpiTargetRevSub") + ": " + na;
      if (els.profitCard) els.profitCard.className = "pmbe-kpi pmbe-kpi-profit";
      clear(els.chartWrap);
      clear(els.matrixBody);
      return;
    }

    setDisabled(false);
    updatePrint(r);

    if (r.warnings.length) {
      els.alert.hidden = false;
      els.alert.className = "pmbe-alert is-warning";
      els.alert.textContent = r.warnings.join(" ");
    } else {
      els.alert.hidden = true;
      els.alert.textContent = "";
    }

    var statusMap = {
      healthy: ["pmbe-status", "statusHealthy"],
      tight: ["pmbe-status is-warning", "statusTight"],
      below: ["pmbe-status is-loss", "statusBelow"],
      "neg-unit": ["pmbe-status is-loss", "statusNegUnit"]
    };
    var st = statusMap[r.status] || ["pmbe-status is-neutral", "statusPending"];
    els.status.className = st[0];
    els.status.textContent = msg(st[1]);

    els.margin.textContent = fPct(r.contribMarginPct);
    els.grossSub.textContent = msg("kpiGrossSub") + ": " + fPct(r.grossMarginPct);
    els.markup.textContent = fPct(r.markupPct);
    els.unitSub.textContent = msg("kpiUnitProfitSub") + ": " + fMoney(r.unitContribution, r.currency);
    els.beUnits.textContent = Number.isFinite(r.beUnits) ? fNum(r.beUnits, 0) : msg("kpiUnreachable");
    els.beRevSub.textContent = msg("kpiBeRevSub") + ": " + (Number.isFinite(r.beRevenue) ? fMoney(r.beRevenue, r.currency) : msg("kpiUnreachable"));
    els.monthlyProfit.textContent = fMoney(r.monthlyProfit, r.currency);
    els.monthlyRevSub.textContent = msg("kpiNetRevSub") + ": " + fMoney(r.monthlyRev, r.currency);
    if (els.profitCard) {
      els.profitCard.className = "pmbe-kpi pmbe-kpi-profit " + (r.monthlyProfit >= 0 ? "is-positive" : "is-negative");
    }
    els.safety.textContent = fPct(r.safetyPct);

    if (r.mode === "target") {
      els.sixthLabel.textContent = msg("kpiSolvedPrice");
      els.targetUnits.textContent = fMoney(r.price, r.currency);
      els.targetRevSub.textContent = msg("kpiTargetUnits") + ": " + (Number.isFinite(r.targetUnits) ? fNum(r.targetUnits, 0) : msg("kpiUnreachable"));
    } else {
      els.sixthLabel.textContent = msg("kpiTargetUnits");
      els.targetUnits.textContent = Number.isFinite(r.targetUnits) ? fNum(r.targetUnits, 0) : msg("kpiUnreachable");
      els.targetRevSub.textContent = msg("kpiTargetRevSub") + ": " + (Number.isFinite(r.targetRevenue) ? fMoney(r.targetRevenue, r.currency) : msg("kpiUnreachable"));
    }

    if (els.bePrice) els.bePrice.textContent = fMoney(r.bePrice, r.currency);
    if (els.totalVar) els.totalVar.textContent = fMoney(r.totalVarUnit, r.currency);
    if (els.grossUnit) els.grossUnit.textContent = fMoney(r.grossUnitProfit, r.currency);
    if (els.netMargin) els.netMargin.textContent = fPct(r.monthlyNetMarginPct);

    renderChart(r);
    renderMatrix(r);
  }

  function setMode(nextMode) {
    mode = nextMode === "target" ? "target" : "price";
    if (els.priceWrap) els.priceWrap.hidden = (mode === "target");
    if (els.targetWrap) els.targetWrap.hidden = (mode !== "target");
    els.modeBtns.forEach(function (b) {
      var act = b.getAttribute("data-pmbe-mode") === mode;
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
    render();
  }

  function setPresetState(key) {
    els.presetBtns.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-pmbe-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    Object.keys(p).forEach(function (k) { if (inputs[k]) inputs[k].value = String(p[k]); });
    setPresetState(key);
    render();
  }

  function showFb(text) {
    if (!els.feedback) return;
    els.feedback.textContent = text;
    if (feedbackTimer) window.clearTimeout(feedbackTimer);
    feedbackTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }

  function fallbackCopy(text) {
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
    return ok;
  }

  function copySummary() {
    if (!lastResult || !lastResult.valid) return;
    var r = lastResult;
    var beTxt = Number.isFinite(r.beUnits)
      ? fNum(r.beUnits, 0) + " (" + msg("kpiBeRevSub") + ": " + fMoney(r.beRevenue, r.currency) + ")"
      : msg("kpiUnreachable");
    var txt = [
      msg("summaryHeader"),
      "----------------------------------------",
      msg("lblSellPrice") + ": " + fMoney(r.price, r.currency) + " | " + msg("lblUnitCost") + ": " + fMoney(r.unitCost, r.currency),
      msg("kpiMargin") + ": " + fPct(r.contribMarginPct) + " (" + msg("kpiGrossSub") + ": " + fPct(r.grossMarginPct) + ")",
      msg("kpiMarkup") + ": " + fPct(r.markupPct) + " | " + msg("kpiUnitProfitSub") + ": " + fMoney(r.unitContribution, r.currency),
      msg("kpiBeUnits") + ": " + beTxt,
      msg("unitBePrice") + ": " + fMoney(r.bePrice, r.currency),
      msg("kpiNetMonthly") + ": " + fMoney(r.monthlyProfit, r.currency) + " | " + msg("kpiSafety") + ": " + fPct(r.safetyPct)
    ].join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { showFb(msg("copiedMsg")); }, function () {
        showFb(fallbackCopy(txt) ? msg("copiedMsg") : msg("copyErrMsg"));
      });
    } else {
      showFb(fallbackCopy(txt) ? msg("copiedMsg") : msg("copyErrMsg"));
    }
  }

  function csvEsc(v) {
    var s = String(v == null ? "" : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportCsv() {
    if (!lastResult || !lastResult.valid) return;
    var r = lastResult;
    var rows = [
      [msg("csvHMetric"), msg("csvHVal"), msg("csvHNote")],
      [msg("lblCurrency"), r.currency, ""],
      [msg("lblSellPrice"), fRaw(r.price, 2), ""],
      [msg("lblUnitCost"), fRaw(r.unitCost, 2), ""],
      [msg("unitTotalVar"), fRaw(r.totalVarUnit, 2), ""],
      [msg("kpiGrossSub"), fRaw(r.grossMarginPct, 2), msg("csvNoteGross")],
      [msg("kpiMargin"), fRaw(r.contribMarginPct, 2), msg("csvNoteContrib")],
      [msg("kpiMarkup"), fRaw(r.markupPct, 2), msg("csvNoteMarkup")],
      [msg("kpiUnitProfitSub"), fRaw(r.unitContribution, 2), ""],
      [msg("kpiBeUnits"), Number.isFinite(r.beUnits) ? fRaw(r.beUnits, 0) : msg("kpiUnreachable"), msg("csvNoteBeUnits")],
      [msg("kpiBeRevSub"), Number.isFinite(r.beRevenue) ? fRaw(r.beRevenue, 2) : msg("kpiUnreachable"), msg("csvNoteBeRev")],
      [msg("unitBePrice"), fRaw(r.bePrice, 2), msg("csvNoteBePrice")],
      [msg("kpiNetMonthly"), fRaw(r.monthlyProfit, 2), fPct(r.monthlyNetMarginPct)],
      [msg("kpiSafety"), fRaw(r.safetyPct, 2), msg("csvNoteSafety")],
      [msg("kpiTargetUnits"), Number.isFinite(r.targetUnits) ? fRaw(r.targetUnits, 0) : msg("kpiUnreachable"), msg("csvNoteTarget")]
    ];
    var csv = "\uFEFF" + rows.map(function (row) { return row.map(csvEsc).join(","); }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "eyelysis-margin-breakeven-report.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg("csvDoneMsg"));
  }

  if (els.form) els.form.addEventListener("submit", function (e) { e.preventDefault(); });
  Object.keys(inputs).forEach(function (k) {
    if (!inputs[k]) return;
    inputs[k].addEventListener("input", function () { setPresetState(null); render(); });
    inputs[k].addEventListener("change", render);
  });
  els.presetBtns.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-pmbe-preset")); }); });
  els.modeBtns.forEach(function (b) { b.addEventListener("click", function () { setMode(b.getAttribute("data-pmbe-mode")); }); });
  if (els.btnSample) els.btnSample.addEventListener("click", function () { setMode("price"); applyPreset("ecom"); });
  if (els.btnReset) els.btnReset.addEventListener("click", function () {
    ["unitCost", "sellPrice", "varPct", "varFlat", "fixed", "units", "targetProfit"].forEach(function (k) { if (inputs[k]) inputs[k].value = ""; });
    setPresetState(null);
    render();
  });
  if (els.btnCopy) els.btnCopy.addEventListener("click", copySummary);
  if (els.btnCsv) els.btnCsv.addEventListener("click", exportCsv);
  if (els.btnPrint) els.btnPrint.addEventListener("click", function () { if (lastResult && lastResult.valid) { updatePrint(lastResult); window.print(); } });

  render();
})();
