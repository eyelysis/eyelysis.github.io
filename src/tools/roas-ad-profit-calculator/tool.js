(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};

  var CURRENCIES = {
    USD: { symbol: "$", code: "USD", decimals: 2 },
    SAR: { symbol: "SAR ", code: "SAR", decimals: 2 },
    AED: { symbol: "AED ", code: "AED", decimals: 2 },
    JOD: { symbol: "JOD ", code: "JOD", decimals: 2 },
    EGP: { symbol: "EGP ", code: "EGP", decimals: 2 },
    EUR: { symbol: "€", code: "EUR", decimals: 2 },
    GBP: { symbol: "£", code: "GBP", decimals: 2 }
  };

  var PRESETS = {
    dtc: {
      currency: "USD",
      adSpend: 4500,
      revenue: 18900,
      orders: 210,
      overhead: 600,
      cogsPct: 32,
      paymentFeePct: 2.9,
      shippingPerOrder: 6.5,
      returnRatePct: 8,
      targetMarginPct: 20
    },
    saas: {
      currency: "USD",
      adSpend: 8000,
      revenue: 36000,
      orders: 18,
      overhead: 1500,
      cogsPct: 12,
      paymentFeePct: 2.5,
      shippingPerOrder: 0,
      returnRatePct: 3,
      targetMarginPct: 35
    },
    cod: {
      currency: "SAR",
      adSpend: 2500,
      revenue: 9750,
      orders: 195,
      overhead: 300,
      cogsPct: 35,
      paymentFeePct: 2.0,
      shippingPerOrder: 4.5,
      returnRatePct: 18,
      targetMarginPct: 15
    }
  };

  function msg(key, fallback) {
    return Object.prototype.hasOwnProperty.call(T, key) ? T[key] : (fallback || key);
  }

  function formatNum(value, decimals) {
    if (!Number.isFinite(value)) return msg("naValue", "—");
    return value.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function formatRawDecimal(value, decimals) {
    if (!Number.isFinite(value)) return "";
    return value.toFixed(decimals);
  }

  function formatMoney(value, currencyCode) {
    if (!Number.isFinite(value)) return msg("naValue", "—");
    var cfg = CURRENCIES[currencyCode] || CURRENCIES.USD;
    var sign = value < 0 ? "-" : "";
    return sign + cfg.symbol + formatNum(Math.abs(value), cfg.decimals);
  }

  function formatRoas(value) {
    if (!Number.isFinite(value) || value < 0) return msg("naValue", "—");
    return formatNum(value, 2) + "x";
  }

  function formatSignedMultiple(value) {
    if (!Number.isFinite(value)) return msg("naValue", "—");
    var sign = value < 0 ? "-" : "";
    return sign + formatNum(Math.abs(value), 2) + "x";
  }

  function formatPct(value) {
    if (!Number.isFinite(value)) return msg("naValue", "—");
    return formatNum(value, 1) + "%";
  }

  /* ========================================================================
     PURE CALCULATION ENGINE (Zero DOM dependencies for deterministic audits)
     ======================================================================== */
  function calculateMetrics(input) {
    var errors = [];
    var warnings = [];

    var adSpend = input.adSpend;
    var revenue = input.revenue;
    var orders = input.orders;
    var overhead = input.overhead;
    var cogsPct = input.cogsPct;
    var paymentFeePct = input.paymentFeePct;
    var shippingPerOrder = input.shippingPerOrder;
    var returnRatePct = input.returnRatePct;
    var targetMarginPct = input.targetMarginPct;

    var numericFields = [
      adSpend, revenue, orders, overhead,
      cogsPct, paymentFeePct, shippingPerOrder,
      returnRatePct, targetMarginPct
    ];

    if (numericFields.some(function (v) { return !Number.isFinite(v); })) {
      errors.push(msg("errInvalidNumber"));
      return { valid: false, errors: errors, warnings: warnings };
    }

    if (numericFields.some(function (v) { return v < 0; })) {
      errors.push(msg("errNegativeInput"));
    }

    if (returnRatePct > 99 || cogsPct > 100 || paymentFeePct > 50 || targetMarginPct > 90) {
      errors.push(msg("errRateBounds"));
    }

    if (adSpend <= 0) {
      errors.push(msg("errAdSpendZero"));
    }

    if (errors.length > 0) {
      return { valid: false, errors: errors, warnings: warnings };
    }

    var returnCost = revenue * (returnRatePct / 100);
    var netRevenue = Math.max(0, revenue - returnCost);
    var cogsCost = netRevenue * (cogsPct / 100);
    var paymentCost = netRevenue * (paymentFeePct / 100);
    var shippingCost = orders * shippingPerOrder;
    var grossContribution = netRevenue - cogsCost - paymentCost - shippingCost;

    var cmRatioGross;
    if (revenue > 0) {
      cmRatioGross = grossContribution / revenue;
    } else if (shippingCost > 0) {
      cmRatioGross = NaN;
    } else {
      cmRatioGross = (1 - returnRatePct / 100) * (1 - (cogsPct + paymentFeePct) / 100);
    }

    var grossRoas = revenue / adSpend;
    var netRoas = netRevenue / adSpend;
    var poas = grossContribution / adSpend;
    var netProfit = grossContribution - adSpend - overhead;
    var netMarginGrossPct = revenue > 0 ? (netProfit / revenue) * 100 : NaN;
    var acosPct = revenue > 0 ? (adSpend / revenue) * 100 : NaN;

    var hasPositiveCm = Number.isFinite(cmRatioGross) && cmRatioGross > 0;
    var variableBreakEvenRoas = hasPositiveCm ? (1 / cmRatioGross) : NaN;
    var fullBreakEvenRoas = hasPositiveCm ? ((1 + overhead / adSpend) / cmRatioGross) : NaN;

    var targetRatio = targetMarginPct / 100;
    var availMarginForTarget = hasPositiveCm ? (cmRatioGross - targetRatio) : NaN;
    var targetRoas = (Number.isFinite(availMarginForTarget) && availMarginForTarget > 0)
      ? ((1 + overhead / adSpend) / availMarginForTarget)
      : NaN;

    if (!hasPositiveCm) {
      warnings.push(msg("warnNegativeMargin"));
    } else if (!Number.isFinite(availMarginForTarget) || availMarginForTarget <= 0) {
      warnings.push(msg("warnTargetTooHigh").replace("{cm}", formatNum(cmRatioGross * 100, 1)));
    }

    var aov = orders > 0 ? revenue / orders : NaN;
    var cpa = orders > 0 ? adSpend / orders : NaN;
    var maxCpa = orders > 0 ? grossContribution / orders : NaN;
    var netProfitPerOrder = orders > 0 ? netProfit / orders : NaN;

    var status = "neutral";
    if (!hasPositiveCm) {
      status = "negative-unit";
    } else if (netProfit > adSpend * 0.03) {
      status = "profitable";
    } else if (netProfit >= -adSpend * 0.03) {
      status = "breakeven";
    } else {
      status = "loss";
    }

    var scenarios = [];
    if (revenue > 0 && Number.isFinite(cmRatioGross)) {
      var scenarioDefs = [
        { key: "scenDown20", mult: 0.80, baseline: false },
        { key: "scenDown10", mult: 0.90, baseline: false },
        { key: "scenCurrent", mult: 1.00, baseline: true },
        { key: "scenUp15", mult: 1.15, baseline: false },
        { key: "scenUp30", mult: 1.30, baseline: false }
      ];

      scenarios = scenarioDefs.map(function (def) {
        var projRoas = grossRoas * def.mult;
        var projRev = projRoas * adSpend;
        var projContrib = projRev * cmRatioGross;
        var projNet = projContrib - adSpend - overhead;
        var projMargin = projRev > 0 ? (projNet / projRev) * 100 : NaN;
        var verdict = "loss";
        if (projNet > adSpend * 0.02) {
          verdict = "profit";
        } else if (projNet >= -adSpend * 0.02) {
          verdict = "breakeven";
        }
        return {
          label: msg(def.key),
          baseline: def.baseline,
          roas: projRoas,
          revenue: projRev,
          netProfit: projNet,
          netMarginPct: projMargin,
          verdict: verdict
        };
      });
    }

    return {
      valid: true,
      errors: [],
      warnings: warnings,
      currency: input.currency,
      adSpend: adSpend,
      revenue: revenue,
      orders: orders,
      overhead: overhead,
      cogsPct: cogsPct,
      returnRatePct: returnRatePct,
      shippingPerOrder: shippingPerOrder,
      targetMarginPct: targetMarginPct,
      returnCost: returnCost,
      netRevenue: netRevenue,
      cogsCost: cogsCost,
      paymentCost: paymentCost,
      shippingCost: shippingCost,
      grossContribution: grossContribution,
      cmRatioGross: cmRatioGross,
      grossRoas: grossRoas,
      netRoas: netRoas,
      poas: poas,
      netProfit: netProfit,
      netMarginGrossPct: netMarginGrossPct,
      acosPct: acosPct,
      variableBreakEvenRoas: variableBreakEvenRoas,
      fullBreakEvenRoas: fullBreakEvenRoas,
      targetRoas: targetRoas,
      aov: aov,
      cpa: cpa,
      maxCpa: maxCpa,
      netProfitPerOrder: netProfitPerOrder,
      status: status,
      scenarios: scenarios
    };
  }

  /* ========================================================================
     DOM BINDING & SAFE RENDERING (Zero innerHTML)
     ======================================================================== */
  var app = document.getElementById("roas-app");
  if (!app) return;

  var inputs = {
    currency: document.getElementById("roas-currency"),
    adSpend: document.getElementById("roas-ad-spend"),
    revenue: document.getElementById("roas-revenue"),
    orders: document.getElementById("roas-orders"),
    overhead: document.getElementById("roas-overhead"),
    cogsPct: document.getElementById("roas-cogs"),
    paymentFeePct: document.getElementById("roas-payment-fee"),
    shippingPerOrder: document.getElementById("roas-shipping"),
    returnRatePct: document.getElementById("roas-return-rate"),
    targetMarginPct: document.getElementById("roas-target-margin")
  };

  var els = {
    form: document.getElementById("roas-form"),
    printMeta: document.getElementById("roas-print-meta"),
    printInputs: document.getElementById("roas-print-inputs"),
    alertBox: document.getElementById("roas-alert-box"),
    statusBadge: document.getElementById("roas-status-badge"),
    grossRoas: document.getElementById("roas-out-gross-roas"),
    netRoasSub: document.getElementById("roas-out-net-roas-sub"),
    beRoas: document.getElementById("roas-out-be-roas"),
    beFullSub: document.getElementById("roas-out-be-full-sub"),
    netProfit: document.getElementById("roas-out-net-profit"),
    netMarginSub: document.getElementById("roas-out-net-margin-sub"),
    profitCard: document.querySelector(".roas-kpi-profit"),
    poas: document.getElementById("roas-out-poas"),
    targetRoas: document.getElementById("roas-out-target-roas"),
    targetSub: document.getElementById("roas-out-target-sub"),
    acos: document.getElementById("roas-out-acos"),
    aov: document.getElementById("roas-out-aov"),
    cpa: document.getElementById("roas-out-cpa"),
    maxCpa: document.getElementById("roas-out-max-cpa"),
    netOrder: document.getElementById("roas-out-net-order"),
    cmPct: document.getElementById("roas-out-cm-pct"),
    waterfall: document.getElementById("roas-waterfall-chart"),
    sensitivityBody: document.getElementById("roas-sensitivity-body"),
    feedback: document.getElementById("roas-feedback"),
    btnSample: document.getElementById("roas-load-sample"),
    btnReset: document.getElementById("roas-reset"),
    btnCopy: document.getElementById("roas-copy-summary"),
    btnCsv: document.getElementById("roas-export-csv"),
    btnPrint: document.getElementById("roas-print-pdf"),
    presetBtns: Array.prototype.slice.call(document.querySelectorAll("[data-roas-preset]"))
  };

  var lastResult = null;
  var feedbackTimer = null;

  function parseField(el) {
    if (!el) return 0;
    if (el.validity && el.validity.badInput) return NaN;
    var raw = String(el.value || "").replace(/,/g, "").trim();
    if (raw === "") return 0;
    var num = Number(raw);
    return Number.isFinite(num) ? num : NaN;
  }

  function readInputs() {
    return {
      currency: inputs.currency ? inputs.currency.value : "USD",
      adSpend: parseField(inputs.adSpend),
      revenue: parseField(inputs.revenue),
      orders: parseField(inputs.orders),
      overhead: parseField(inputs.overhead),
      cogsPct: parseField(inputs.cogsPct),
      paymentFeePct: parseField(inputs.paymentFeePct),
      shippingPerOrder: parseField(inputs.shippingPerOrder),
      returnRatePct: parseField(inputs.returnRatePct),
      targetMarginPct: parseField(inputs.targetMarginPct)
    };
  }

  function clearChildren(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function setExportButtonsDisabled(disabled) {
    if (els.btnCopy) els.btnCopy.disabled = disabled;
    if (els.btnCsv) els.btnCsv.disabled = disabled;
    if (els.btnPrint) els.btnPrint.disabled = disabled;
  }

  function updatePrintHeader(res) {
    var today = new Date().toISOString().slice(0, 10);
    if (els.printMeta) {
      els.printMeta.textContent = msg("printGeneratedLabel") + " · " + today;
    }
    if (els.printInputs) {
      if (!res || !res.valid) {
        els.printInputs.textContent = "";
      } else {
        els.printInputs.textContent = msg("printInputsSummary")
          .replace("{spend}", formatMoney(res.adSpend, res.currency))
          .replace("{rev}", formatMoney(res.revenue, res.currency))
          .replace("{orders}", formatNum(res.orders, 0))
          .replace("{cogs}", formatNum(res.cogsPct, 1))
          .replace("{ret}", formatNum(res.returnRatePct, 1))
          .replace("{ship}", formatMoney(res.shippingPerOrder, res.currency));
      }
    }
  }

  function renderWaterfall(res) {
    clearChildren(els.waterfall);
    if (!res || !res.valid) return;
    if (res.revenue <= 0) {
      var emptyNote = document.createElement("p");
      emptyNote.className = "roas-wf-empty";
      emptyNote.textContent = msg("matrixZeroRevNote");
      els.waterfall.appendChild(emptyNote);
      return;
    }

    var svgNS = "http://www.w3.org/2000/svg";
    var list = document.createElement("div");
    list.className = "roas-waterfall-list";

    var items = [
      { label: msg("wfGrossRev"), val: res.revenue, fill: "var(--accent-primary)" },
      { label: msg("wfReturns"), val: res.returnCost, fill: "var(--text-secondary)" },
      { label: msg("wfCogs"), val: res.cogsCost, fill: "var(--accent-secondary)" },
      { label: msg("wfFulfillPay"), val: res.shippingCost + res.paymentCost, fill: "var(--roas-warn)" },
      { label: msg("wfAdSpend"), val: res.adSpend, fill: "var(--roas-danger)" }
    ];

    if (res.overhead > 0) {
      items.push({ label: msg("wfOverhead"), val: res.overhead, fill: "var(--text-secondary)" });
    }

    items.push({
      label: res.netProfit >= 0 ? msg("wfNetProfit") : msg("wfNetLoss"),
      val: Math.abs(res.netProfit),
      signedVal: res.netProfit,
      fill: res.netProfit >= 0 ? "var(--roas-success)" : "var(--roas-danger)"
    });

    var maxBase = Math.max(res.revenue, Math.abs(res.netProfit), 1);

    items.forEach(function (item) {
      var row = document.createElement("div");
      row.className = "roas-wf-row";

      var meta = document.createElement("div");
      meta.className = "roas-wf-meta";

      var nameSpan = document.createElement("span");
      nameSpan.className = "roas-wf-name";
      nameSpan.textContent = item.label;

      var displayVal = typeof item.signedVal === "number" ? item.signedVal : item.val;
      var pctOfGross = (displayVal / res.revenue) * 100;
      var numSpan = document.createElement("span");
      numSpan.className = "roas-wf-num";
      numSpan.setAttribute("dir", "ltr");
      numSpan.textContent = formatMoney(displayVal, res.currency) + " (" + formatPct(pctOfGross) + ")";

      meta.appendChild(nameSpan);
      meta.appendChild(numSpan);

      var svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("class", "roas-wf-svg");
      svg.setAttribute("viewBox", "0 0 100 6");
      svg.setAttribute("preserveAspectRatio", "none");
      svg.setAttribute("aria-hidden", "true");

      var track = document.createElementNS(svgNS, "rect");
      track.setAttribute("x", "0");
      track.setAttribute("y", "0");
      track.setAttribute("width", "100");
      track.setAttribute("height", "6");
      track.setAttribute("rx", "3");
      track.setAttribute("fill", "var(--roas-bar-track)");

      var barWidth = Math.max(0, Math.min(100, (item.val / maxBase) * 100));
      var bar = document.createElementNS(svgNS, "rect");
      bar.setAttribute("x", "0");
      bar.setAttribute("y", "0");
      bar.setAttribute("width", barWidth.toFixed(2));
      bar.setAttribute("height", "6");
      bar.setAttribute("rx", "3");
      bar.setAttribute("fill", item.fill);

      svg.appendChild(track);
      svg.appendChild(bar);

      row.appendChild(meta);
      row.appendChild(svg);
      list.appendChild(row);
    });

    els.waterfall.appendChild(list);
  }

  function renderSensitivity(res) {
    clearChildren(els.sensitivityBody);
    if (!res || !res.valid) return;

    if (!res.scenarios.length) {
      var emptyTr = document.createElement("tr");
      var emptyTd = document.createElement("td");
      emptyTd.setAttribute("colspan", "6");
      emptyTd.className = "roas-empty-row";
      emptyTd.textContent = msg("matrixZeroRevNote");
      emptyTr.appendChild(emptyTd);
      els.sensitivityBody.appendChild(emptyTr);
      return;
    }

    res.scenarios.forEach(function (sc) {
      var tr = document.createElement("tr");
      if (sc.baseline) tr.className = "is-baseline";

      var tdLabel = document.createElement("td");
      tdLabel.textContent = sc.label;

      var tdRoas = document.createElement("td");
      tdRoas.setAttribute("dir", "ltr");
      tdRoas.textContent = formatRoas(sc.roas);

      var tdRev = document.createElement("td");
      tdRev.setAttribute("dir", "ltr");
      tdRev.textContent = formatMoney(sc.revenue, res.currency);

      var tdProfit = document.createElement("td");
      tdProfit.setAttribute("dir", "ltr");
      tdProfit.textContent = formatMoney(sc.netProfit, res.currency);

      var tdMargin = document.createElement("td");
      tdMargin.setAttribute("dir", "ltr");
      tdMargin.textContent = formatPct(sc.netMarginPct);

      var tdVerdict = document.createElement("td");
      var pill = document.createElement("span");
      if (sc.verdict === "profit") {
        pill.className = "roas-pill roas-pill-profit";
        pill.textContent = msg("verdictProfit");
      } else if (sc.verdict === "breakeven") {
        pill.className = "roas-pill roas-pill-be";
        pill.textContent = msg("verdictBreakEven");
      } else {
        pill.className = "roas-pill roas-pill-loss";
        pill.textContent = msg("verdictLoss");
      }
      tdVerdict.appendChild(pill);

      tr.appendChild(tdLabel);
      tr.appendChild(tdRoas);
      tr.appendChild(tdRev);
      tr.appendChild(tdProfit);
      tr.appendChild(tdMargin);
      tr.appendChild(tdVerdict);
      els.sensitivityBody.appendChild(tr);
    });
  }

  function setInvalidState(errors) {
    var na = msg("naValue", "—");
    setExportButtonsDisabled(true);
    updatePrintHeader(null);

    els.alertBox.hidden = false;
    els.alertBox.className = "roas-alert-box";
    els.alertBox.textContent = errors.join(" ");

    els.statusBadge.className = "roas-status-badge is-neutral";
    els.statusBadge.textContent = msg("statusPending");

    els.grossRoas.textContent = na;
    els.netRoasSub.textContent = msg("kpiNetRoasSub") + ": " + na;
    els.beRoas.textContent = na;
    els.beFullSub.textContent = msg("kpiFullBreakEvenSub") + ": " + na;
    els.netProfit.textContent = na;
    els.netMarginSub.textContent = msg("kpiNetMarginSub") + ": " + na;
    if (els.profitCard) els.profitCard.className = "roas-kpi-card roas-kpi-profit";
    els.poas.textContent = na;
    els.targetRoas.textContent = na;
    els.targetSub.textContent = msg("kpiTargetSub").replace("{target}", na);
    els.acos.textContent = na;
    els.aov.textContent = na;
    els.cpa.textContent = na;
    els.maxCpa.textContent = na;
    els.netOrder.textContent = na;
    els.cmPct.textContent = na;

    clearChildren(els.waterfall);
    clearChildren(els.sensitivityBody);
  }

  function render() {
    var res = calculateMetrics(readInputs());
    lastResult = res;

    if (!res.valid) {
      setInvalidState(res.errors);
      return;
    }

    setExportButtonsDisabled(false);
    updatePrintHeader(res);

    if (res.warnings.length > 0) {
      els.alertBox.hidden = false;
      els.alertBox.className = "roas-alert-box is-warning";
      els.alertBox.textContent = res.warnings.join(" ");
    } else {
      els.alertBox.hidden = true;
      els.alertBox.textContent = "";
    }

    if (res.status === "profitable") {
      els.statusBadge.className = "roas-status-badge";
      els.statusBadge.textContent = msg("statusProfitable");
    } else if (res.status === "breakeven") {
      els.statusBadge.className = "roas-status-badge is-warning";
      els.statusBadge.textContent = msg("statusBreakEven");
    } else if (res.status === "negative-unit") {
      els.statusBadge.className = "roas-status-badge is-loss";
      els.statusBadge.textContent = msg("statusNegativeUnit");
    } else {
      els.statusBadge.className = "roas-status-badge is-loss";
      els.statusBadge.textContent = msg("statusLoss");
    }

    els.grossRoas.textContent = formatRoas(res.grossRoas);
    els.netRoasSub.textContent = msg("kpiNetRoasSub") + ": " + formatRoas(res.netRoas);

    els.beRoas.textContent = Number.isFinite(res.variableBreakEvenRoas)
      ? formatRoas(res.variableBreakEvenRoas)
      : msg("kpiUnreachable");

    if (res.overhead > 0 && Number.isFinite(res.fullBreakEvenRoas)) {
      els.beFullSub.textContent = msg("kpiFullBreakEvenSub") + ": " + formatRoas(res.fullBreakEvenRoas);
    } else {
      els.beFullSub.textContent = msg("kpiVariableOnlySub");
    }

    els.netProfit.textContent = formatMoney(res.netProfit, res.currency);
    els.netMarginSub.textContent = msg("kpiNetMarginSub") + ": " + formatPct(res.netMarginGrossPct);
    if (els.profitCard) {
      els.profitCard.className = "roas-kpi-card roas-kpi-profit " + (res.netProfit >= 0 ? "is-positive" : "is-negative");
    }

    els.poas.textContent = formatSignedMultiple(res.poas);

    els.targetRoas.textContent = Number.isFinite(res.targetRoas)
      ? formatRoas(res.targetRoas)
      : msg("kpiUnreachable");
    els.targetSub.textContent = msg("kpiTargetSub").replace("{target}", formatNum(res.targetMarginPct, 1));

    els.acos.textContent = formatPct(res.acosPct);
    els.aov.textContent = formatMoney(res.aov, res.currency);
    els.cpa.textContent = formatMoney(res.cpa, res.currency);
    els.maxCpa.textContent = formatMoney(res.maxCpa, res.currency);
    els.netOrder.textContent = formatMoney(res.netProfitPerOrder, res.currency);
    els.cmPct.textContent = Number.isFinite(res.cmRatioGross)
      ? formatPct(res.cmRatioGross * 100)
      : msg("naValue", "—");

    renderWaterfall(res);
    renderSensitivity(res);
  }

  function showFeedback(text) {
    if (!els.feedback) return;
    els.feedback.textContent = text;
    if (feedbackTimer) window.clearTimeout(feedbackTimer);
    feedbackTimer = window.setTimeout(function () {
      els.feedback.textContent = "";
    }, 3500);
  }

  function setPresetState(activeKey) {
    els.presetBtns.forEach(function (btn) {
      var isAct = activeKey && btn.getAttribute("data-roas-preset") === activeKey;
      btn.classList.toggle("is-active", Boolean(isAct));
      btn.setAttribute("aria-pressed", isAct ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    Object.keys(p).forEach(function (field) {
      if (inputs[field]) inputs[field].value = String(p[field]);
    });
    setPresetState(key);
    render();
  }

  function resetAll() {
    var zeroFields = ["adSpend", "revenue", "orders", "overhead", "cogsPct", "paymentFeePct", "shippingPerOrder", "returnRatePct", "targetMarginPct"];
    zeroFields.forEach(function (field) {
      if (inputs[field]) inputs[field].value = "";
    });
    setPresetState(null);
    render();
  }

  function buildSummaryText(res) {
    return [
      msg("summaryHeader"),
      "----------------------------------------",
      msg("lblAdSpend") + ": " + formatMoney(res.adSpend, res.currency),
      msg("lblRevenue") + ": " + formatMoney(res.revenue, res.currency),
      msg("kpiGrossRoas") + ": " + formatRoas(res.grossRoas) + " (" + msg("kpiNetRoasSub") + ": " + formatRoas(res.netRoas) + ")",
      msg("kpiBreakEvenRoas") + ": " + (Number.isFinite(res.variableBreakEvenRoas) ? formatRoas(res.variableBreakEvenRoas) : msg("kpiUnreachable")) + (res.overhead > 0 && Number.isFinite(res.fullBreakEvenRoas) ? " | " + msg("kpiFullBreakEvenSub") + ": " + formatRoas(res.fullBreakEvenRoas) : ""),
      msg("kpiNetProfit") + ": " + formatMoney(res.netProfit, res.currency) + " (" + formatPct(res.netMarginGrossPct) + ")",
      msg("kpiPoas") + ": " + formatSignedMultiple(res.poas),
      msg("kpiTargetRoas") + ": " + (Number.isFinite(res.targetRoas) ? formatRoas(res.targetRoas) : msg("kpiUnreachable")),
      msg("unitContribMargin") + ": " + (Number.isFinite(res.cmRatioGross) ? formatPct(res.cmRatioGross * 100) : msg("naValue", "—")),
      msg("unitAov") + ": " + formatMoney(res.aov, res.currency) + " | " + msg("unitCpa") + ": " + formatMoney(res.cpa, res.currency) + " | " + msg("unitMaxCpa") + ": " + formatMoney(res.maxCpa, res.currency)
    ].join("\n");
  }

  function csvEscape(cell) {
    var str = String(cell == null ? "" : cell);
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function exportCsv() {
    if (!lastResult || !lastResult.valid) return;
    var r = lastResult;
    var targetNote = msg("csvNoteTarget").replace("{target}", formatNum(r.targetMarginPct, 1));
    var rows = [
      [msg("csvHeaderMetric"), msg("csvHeaderValue"), msg("csvHeaderNotes")],
      [msg("lblCurrency"), r.currency, ""],
      [msg("lblAdSpend"), formatRawDecimal(r.adSpend, 2), ""],
      [msg("lblRevenue"), formatRawDecimal(r.revenue, 2), ""],
      [msg("wfReturns"), formatRawDecimal(r.returnCost, 2), formatPct(r.returnRatePct)],
      [msg("wfCogs"), formatRawDecimal(r.cogsCost, 2), formatPct(r.cogsPct)],
      [msg("wfFulfillPay"), formatRawDecimal(r.shippingCost + r.paymentCost, 2), ""],
      [msg("wfOverhead"), formatRawDecimal(r.overhead, 2), ""],
      [msg("kpiGrossRoas"), formatRawDecimal(r.grossRoas, 2), msg("csvNoteGrossRoas")],
      [msg("kpiNetRoasSub"), formatRawDecimal(r.netRoas, 2), msg("csvNoteNetRoas")],
      [msg("kpiBreakEvenRoas"), formatRawDecimal(r.variableBreakEvenRoas, 2), msg("csvNoteBreakEvenVar")],
      [msg("kpiFullBreakEvenSub"), formatRawDecimal(r.fullBreakEvenRoas, 2), msg("csvNoteBreakEvenFull")],
      [msg("kpiPoas"), formatRawDecimal(r.poas, 2), msg("csvNotePoas")],
      [msg("kpiTargetRoas"), Number.isFinite(r.targetRoas) ? formatRawDecimal(r.targetRoas, 2) : msg("kpiUnreachable"), targetNote],
      [msg("kpiNetProfit"), formatRawDecimal(r.netProfit, 2), formatPct(r.netMarginGrossPct)],
      [msg("kpiAcos"), formatRawDecimal(r.acosPct, 2), msg("csvNoteAcos")],
      [msg("unitContribMargin"), Number.isFinite(r.cmRatioGross) ? formatRawDecimal(r.cmRatioGross * 100, 2) : "", msg("csvNoteContribMargin")],
      [msg("unitAov"), formatRawDecimal(r.aov, 2), msg("csvNoteAov")],
      [msg("unitCpa"), formatRawDecimal(r.cpa, 2), msg("csvNoteCpa")],
      [msg("unitMaxCpa"), formatRawDecimal(r.maxCpa, 2), msg("csvNoteMaxCpa")]
    ];

    var csvText = "\uFEFF" + rows.map(function (row) {
      return row.map(csvEscape).join(",");
    }).join("\r\n");

    var blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "eyelysis-roas-profit-report.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    showFeedback(msg("csvDownloaded"));
  }

  function fallbackCopyText(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copySummary() {
    if (!lastResult || !lastResult.valid) return;
    var text = buildSummaryText(lastResult);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showFeedback(msg("copiedFeedback"));
      }, function () {
        showFeedback(fallbackCopyText(text) ? msg("copiedFeedback") : msg("copyErrorFeedback"));
      });
    } else {
      showFeedback(fallbackCopyText(text) ? msg("copiedFeedback") : msg("copyErrorFeedback"));
    }
  }

  /* Event Listeners */
  if (els.form) {
    els.form.addEventListener("submit", function (e) { e.preventDefault(); });
  }

  Object.keys(inputs).forEach(function (k) {
    var el = inputs[k];
    if (!el) return;
    el.addEventListener("input", function () {
      setPresetState(null);
      render();
    });
    el.addEventListener("change", render);
  });

  els.presetBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyPreset(btn.getAttribute("data-roas-preset"));
    });
  });

  if (els.btnSample) {
    els.btnSample.addEventListener("click", function () { applyPreset("dtc"); });
  }
  if (els.btnReset) {
    els.btnReset.addEventListener("click", resetAll);
  }
  if (els.btnCopy) {
    els.btnCopy.addEventListener("click", copySummary);
  }
  if (els.btnCsv) {
    els.btnCsv.addEventListener("click", exportCsv);
  }
  if (els.btnPrint) {
    els.btnPrint.addEventListener("click", function () {
      if (!lastResult || !lastResult.valid) return;
      updatePrintHeader(lastResult);
      window.print();
    });
  }

  render();
})();
