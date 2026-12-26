(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  function erf(x) {
    var sign = x < 0 ? -1 : 1;
    var ax = Math.abs(x);
    var t = 1 / (1 + 0.3275911 * ax);
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
    return sign * y;
  }

  function normCdf(z) { return 0.5 * (1 + erf(z / Math.SQRT2)); }

  function normInv(p) {
    if (p <= 0 || p >= 1) return NaN;
    var a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    var b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    var c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    var d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    var plow = 0.02425, phigh = 1 - plow;
    var q, r;
    if (p < plow) {
      q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
    }
    if (p <= phigh) {
      q = p - 0.5; r = q * q;
      return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
    }
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }

  function fInt(v) { return Number.isFinite(v) ? Math.round(v).toLocaleString("en-US") : msg("naValue", "—"); }
  function fDec(v, d) { return Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : msg("naValue", "—"); }

  function calcAbSampleSize(p1, p2, alpha, power, tails) {
    if (!(p1 > 0 && p1 < 1 && p2 > 0 && p2 < 1 && p1 !== p2)) return NaN;
    var zAlpha = normInv(1 - alpha / tails);
    var zBeta = normInv(power);
    var pBar = (p1 + p2) / 2;
    var num = zAlpha * Math.sqrt(2 * pBar * (1 - pBar)) + zBeta * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
    return Math.ceil((num * num) / Math.pow(p2 - p1, 2));
  }

  function calcLiveZTest(nA, cA, nB, cB, confPct, tails) {
    var pA = cA / nA, pB = cB / nB;
    var absDiff = pB - pA;
    var relLift = pA > 0 ? (absDiff / pA) * 100 : NaN;
    var pPool = (cA + cB) / (nA + nB);
    var sePool = Math.sqrt(pPool * (1 - pPool) * (1 / nA + 1 / nB));
    var z = sePool > 0 ? (absDiff / sePool) : 0;
    var pVal = tails === 2 ? 2 * (1 - normCdf(Math.abs(z))) : (1 - normCdf(z));
    var alpha = 1 - confPct / 100;
    var zCrit = normInv(1 - alpha / tails);
    var seUnpool = Math.sqrt((pA * (1 - pA)) / nA + (pB * (1 - pB)) / nB);
    var zCi = normInv(1 - alpha / 2);
    var ciLow = absDiff - zCi * seUnpool;
    var ciHigh = absDiff + zCi * seUnpool;
    var obsPower = seUnpool > 0
      ? (tails === 2 ? normCdf(Math.abs(absDiff) / seUnpool - zCrit) + normCdf(-Math.abs(absDiff) / seUnpool - zCrit) : normCdf(absDiff / seUnpool - zCrit))
      : 0;

    // Bayesian Chance B > A via Beta(c+1, n-c+1) normal approximation
    var aA = cA + 1, bA = nA - cA + 1;
    var aB = cB + 1, bB = nB - cB + 1;
    var muA = aA / (aA + bA), varA = (aA * bA) / (Math.pow(aA + bA, 2) * (aA + bA + 1));
    var muB = aB / (aB + bB), varB = (aB * bB) / (Math.pow(aB + bB, 2) * (aB + bB + 1));
    var bayesB = normCdf((muB - muA) / Math.sqrt(varA + varB));

    // Sample Ratio Mismatch (SRM) 50/50 Chi-Square check (p < 0.001 <=> chi2 > 10.8276)
    var totalN = nA + nB;
    var expHalf = totalN / 2;
    var chi2Srm = totalN >= 100 ? (Math.pow(nA - expHalf, 2) / expHalf + Math.pow(nB - expHalf, 2) / expHalf) : 0;
    var hasSrm = chi2Srm > 10.8276;

    return {
      pA: pA, pB: pB, absDiff: absDiff, relLift: relLift, z: z, pVal: pVal,
      ciLow: ciLow, ciHigh: ciHigh, obsPower: Math.min(1, Math.max(0, obsPower)),
      bayesB: Math.min(1, Math.max(0, bayesB)),
      hasSrm: hasSrm, pctA: (nA / totalN) * 100, pctB: (nB / totalN) * 100,
      isSig: pVal < alpha, alpha: alpha
    };
  }

  function calcSurvey(pop, moePct, confPct, propPct, respPct) {
    var z = normInv(1 - (1 - confPct / 100) / 2);
    var p = propPct / 100;
    var e = moePct / 100;
    var n0 = (z * z * p * (1 - p)) / (e * e);
    var nAdj = pop > 0 ? (n0 / (1 + (n0 - 1) / pop)) : n0;
    var nFinal = Math.ceil(nAdj);
    var invites = Math.ceil(nFinal / (respPct / 100));
    var cov = pop > 0 ? Math.min(100, (nFinal / pop) * 100) : NaN;
    return { z: z, n0: Math.ceil(n0), nFinal: nFinal, invites: invites, cov: cov };
  }

  var app = document.getElementById("ablab-app");
  if (!app) return;

  var activeTab = "planner";
  var lastExport = null;
  var fbTimer = null;

  var els = {
    alert: document.getElementById("ablab-alert"),
    srmWarn: document.getElementById("ablab-srm-warn"),
    printMeta: document.getElementById("ablab-print-meta"),
    printInputs: document.getElementById("ablab-print-inputs"),
    forms: [
      document.getElementById("ablab-form-planner"),
      document.getElementById("ablab-form-sig"),
      document.getElementById("ablab-form-survey")
    ],
    tabs: Array.prototype.slice.call(document.querySelectorAll("[data-ablab-tab]")),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-ablab-preset]")),
    panels: {
      planner: document.getElementById("ablab-panel-planner"),
      significance: document.getElementById("ablab-panel-significance"),
      survey: document.getElementById("ablab-panel-survey")
    },
    baseline: document.getElementById("ablab-baseline"),
    mde: document.getElementById("ablab-mde"),
    mdeMode: document.getElementById("ablab-mde-mode"),
    conf: document.getElementById("ablab-conf"),
    power: document.getElementById("ablab-power"),
    tails: document.getElementById("ablab-tails"),
    variants: document.getElementById("ablab-variants"),
    daily: document.getElementById("ablab-daily"),
    outPerVar: document.getElementById("ablab-out-pervar"),
    outTargetRate: document.getElementById("ablab-out-target-rate"),
    outTotal: document.getElementById("ablab-out-total"),
    outVarSub: document.getElementById("ablab-out-variants-sub"),
    outDays: document.getElementById("ablab-out-days"),
    outWeeks: document.getElementById("ablab-out-weeks-sub"),
    outAp: document.getElementById("ablab-out-ap"),
    outTailsSub: document.getElementById("ablab-out-tails-sub"),
    mdeBody: document.getElementById("ablab-mde-body"),

    visA: document.getElementById("ablab-vis-a"),
    convA: document.getElementById("ablab-conv-a"),
    visB: document.getElementById("ablab-vis-b"),
    convB: document.getElementById("ablab-conv-b"),
    sigConf: document.getElementById("ablab-sig-conf"),
    sigTails: document.getElementById("ablab-sig-tails"),
    sigVerdict: document.getElementById("ablab-sig-verdict"),
    outRa: document.getElementById("ablab-out-ra"),
    outRb: document.getElementById("ablab-out-rb"),
    outLift: document.getElementById("ablab-out-lift"),
    outAbsDiff: document.getElementById("ablab-out-absdiff"),
    outPval: document.getElementById("ablab-out-pval"),
    outZ: document.getElementById("ablab-out-zscore"),
    outCi: document.getElementById("ablab-out-ci"),
    outBayes: document.getElementById("ablab-out-bayes"),
    outObsPower: document.getElementById("ablab-out-obspower"),
    ciChart: document.getElementById("ablab-ci-chart"),

    pop: document.getElementById("ablab-pop"),
    moe: document.getElementById("ablab-moe"),
    survConf: document.getElementById("ablab-surv-conf"),
    prop: document.getElementById("ablab-prop"),
    resp: document.getElementById("ablab-resp"),
    outSurvN: document.getElementById("ablab-out-surv-n"),
    outSurvN0: document.getElementById("ablab-out-surv-n0"),
    outSurvInv: document.getElementById("ablab-out-surv-inv"),
    outSurvResp: document.getElementById("ablab-out-surv-resp"),
    outSurvZ: document.getElementById("ablab-out-surv-z"),
    outSurvCov: document.getElementById("ablab-out-surv-cov"),

    btnSample: document.getElementById("ablab-load-sample"),
    btnReset: document.getElementById("ablab-reset"),
    btnCopy: document.getElementById("ablab-copy"),
    btnCsv: document.getElementById("ablab-csv"),
    btnPrint: document.getElementById("ablab-print"),
    feedback: document.getElementById("ablab-feedback")
  };

  function numVal(el) {
    if (!el) return NaN;
    if (el.validity && el.validity.badInput) return NaN;
    var s = String(el.value || "").replace(/,/g, "").trim();
    if (s === "") return NaN;
    var n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }

  function setDisabled(dis) {
    if (els.btnCopy) els.btnCopy.disabled = dis;
    if (els.btnCsv) els.btnCsv.disabled = dis;
    if (els.btnPrint) els.btnPrint.disabled = dis;
  }

  function showAlert(txt) {
    if (!txt) { els.alert.hidden = true; els.alert.textContent = ""; return; }
    els.alert.hidden = false;
    els.alert.textContent = txt;
  }

  function clearPlannerOutputs() {
    var na = msg("naValue", "—");
    lastExport = null;
    els.outPerVar.textContent = na;
    els.outTargetRate.textContent = msg("kpiTargetRateSub") + ": " + na;
    els.outTotal.textContent = na;
    els.outVarSub.textContent = na;
    els.outDays.textContent = na;
    els.outWeeks.textContent = na;
    els.outAp.textContent = na;
    clear(els.mdeBody);
    if (els.printInputs) els.printInputs.textContent = "";
  }

  function clearSigOutputs() {
    var na = msg("naValue", "—");
    lastExport = null;
    els.sigVerdict.className = "ablab-status is-neutral";
    els.sigVerdict.textContent = msg("verdictPending");
    if (els.srmWarn) { els.srmWarn.hidden = true; els.srmWarn.textContent = ""; }
    [els.outRa, els.outRb, els.outLift, els.outPval, els.outCi, els.outBayes].forEach(function (e) { if (e) e.textContent = na; });
    els.outAbsDiff.textContent = msg("kpiAbsDiffSub") + ": " + na;
    els.outZ.textContent = msg("kpiZscoreSub") + ": " + na;
    els.outObsPower.textContent = msg("kpiObsPower") + ": " + na;
    clear(els.ciChart);
    if (els.printInputs) els.printInputs.textContent = "";
  }

  function clearSurveyOutputs() {
    var na = msg("naValue", "—");
    lastExport = null;
    [els.outSurvN, els.outSurvInv, els.outSurvZ, els.outSurvCov].forEach(function (e) { if (e) e.textContent = na; });
    els.outSurvN0.textContent = msg("kpiSurvUnadjSub") + ": " + na;
    els.outSurvResp.textContent = na;
    if (els.printInputs) els.printInputs.textContent = "";
  }

  function renderCiChart(res) {
    clear(els.ciChart);
    var ns = "http://www.w3.org/2000/svg";
    var W = 500, H = 92, padL = 24, padR = 24, midY = 44;
    var lo = res.ciLow * 100, hi = res.ciHigh * 100, pt = res.absDiff * 100;
    var span = Math.max(Math.abs(lo), Math.abs(hi), 0.5) * 1.25;
    function sx(v) { return padL + ((v + span) / (2 * span)) * (W - padL - padR); }

    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "ablab-ci-svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("aria-hidden", "true");

    function el(tag, attrs, text) {
      var node = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (k) { node.setAttribute(k, String(attrs[k])); });
      if (text !== undefined) node.textContent = text;
      svg.appendChild(node);
    }

    el("line", { x1: padL, y1: midY, x2: W - padR, y2: midY, stroke: "var(--border-strong)", "stroke-width": 1.5 });
    var zx = sx(0);
    el("line", { x1: zx.toFixed(1), y1: 14, x2: zx.toFixed(1), y2: 72, stroke: "var(--text-secondary)", "stroke-width": 1.4, "stroke-dasharray": "4 3" });
    el("text", { x: zx.toFixed(1), y: 86, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "middle" }, "0.00");

    var barColor = res.isSig ? (pt >= 0 ? "var(--ablab-success)" : "var(--ablab-danger)") : "var(--accent-primary)";
    var x1 = sx(lo), x2 = sx(hi), xp = sx(pt);
    el("line", { x1: x1.toFixed(1), y1: midY, x2: x2.toFixed(1), y2: midY, stroke: barColor, "stroke-width": 6, "stroke-linecap": "round" });
    el("circle", { cx: xp.toFixed(1), cy: midY, r: 6.5, fill: "var(--bg-primary)", stroke: barColor, "stroke-width": 3 });
    el("text", { x: x1.toFixed(1), y: 24, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "middle" }, (lo >= 0 ? "+" : "") + lo.toFixed(2));
    el("text", { x: x2.toFixed(1), y: 24, fill: "var(--text-secondary)", "font-size": 10, "text-anchor": "middle" }, (hi >= 0 ? "+" : "") + hi.toFixed(2));
    els.ciChart.appendChild(svg);
  }

  function renderPlanner() {
    var base = numVal(els.baseline);
    var mde = numVal(els.mde);
    var mdeMode = els.mdeMode.value;
    var conf = Number(els.conf.value);
    var power = Number(els.power.value) / 100;
    var tails = Number(els.tails.value);
    var variants = numVal(els.variants);
    var daily = numVal(els.daily);

    if (![base, mde, variants, daily].every(Number.isFinite)) {
      showAlert(msg("errInvalid")); setDisabled(true); clearPlannerOutputs(); return;
    }
    var p1 = base / 100;
    var p2 = mdeMode === "relative" ? p1 * (1 + mde / 100) : p1 + mde / 100;
    if (base < 0.01 || base > 99 || mde <= 0 || p2 >= 1 || p2 <= 0 || variants < 2 || variants > 5 || daily <= 0) {
      showAlert(msg("errPlannerBounds")); setDisabled(true); clearPlannerOutputs(); return;
    }
    showAlert("");
    setDisabled(false);

    var alpha = 1 - conf / 100;
    var vCount = Math.round(variants);
    var perVar = calcAbSampleSize(p1, p2, alpha, power, tails);
    var total = perVar * vCount;
    var days = Math.ceil(total / daily);
    var weeks = (days / 7).toFixed(1);
    var mdeText = mde.toFixed(2) + (mdeMode === "relative" ? msg("unitRel") : (" " + msg("unitPp")));

    els.outPerVar.textContent = fInt(perVar);
    els.outTargetRate.textContent = msg("kpiTargetRateSub") + ": " + fDec(p2 * 100, 2) + "%";
    els.outTotal.textContent = fInt(total);
    els.outVarSub.textContent = msg("kpiVariantsSub").replace("{v}", String(vCount));
    els.outDays.textContent = fInt(days) + " " + msg("daysUnit");
    els.outWeeks.textContent = msg("kpiWeeksSub").replace("{w}", weeks);
    els.outAp.textContent = "α=" + alpha.toFixed(2) + " / " + Math.round(power * 100) + "%";
    els.outTailsSub.textContent = tails === 2 ? msg("tailTwo") : msg("tailOne");

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputsPlanner")
        .replace("{b}", base.toFixed(2)).replace("{m}", mdeText)
        .replace("{c}", String(conf)).replace("{p}", String(Math.round(power * 100)))
        .replace("{d}", fInt(daily));
    }

    clear(els.mdeBody);
    [5, 10, 15, 20, 25].forEach(function (lift) {
      var tp2 = p1 * (1 + lift / 100);
      if (tp2 >= 0.999) return;
      var pv = calcAbSampleSize(p1, tp2, alpha, power, tails);
      var tot = pv * vCount;
      var d = Math.ceil(tot / daily);
      var tr = document.createElement("tr");
      if (mdeMode === "relative" && Math.abs(lift - mde) < 0.01) tr.className = "is-baseline";
      ["+" + lift + "%", fDec(tp2 * 100, 2) + "%", fInt(pv), fInt(tot), fInt(d) + " " + msg("daysUnit")].forEach(function (val) {
        var td = document.createElement("td");
        td.setAttribute("dir", "ltr");
        td.textContent = val;
        tr.appendChild(td);
      });
      els.mdeBody.appendChild(tr);
    });

    lastExport = {
      mode: "planner",
      rows: [
        [msg("lblBaseline"), base.toFixed(2) + "%", ""],
        [msg("lblMde"), mdeText, ""],
        [msg("kpiPerVariant"), String(perVar), msg("csvNoteSample")],
        [msg("kpiTotalSample"), String(total), String(vCount) + " " + msg("unitVariants")],
        [msg("kpiDuration"), String(days), weeks + " " + msg("unitWeeks")]
      ]
    };
  }

  function renderSignificance() {
    var nA = numVal(els.visA), cA = numVal(els.convA), nB = numVal(els.visB), cB = numVal(els.convB);
    var conf = Number(els.sigConf.value), tails = Number(els.sigTails.value);
    if (![nA, cA, nB, cB].every(Number.isFinite)) {
      showAlert(msg("errInvalid")); setDisabled(true); clearSigOutputs(); return;
    }
    if (nA <= 0 || nB <= 0 || cA < 0 || cB < 0 || cA > nA || cB > nB) {
      showAlert(msg("errSigBounds")); setDisabled(true); clearSigOutputs(); return;
    }
    showAlert("");
    setDisabled(false);

    var r = calcLiveZTest(nA, cA, nB, cB, conf, tails);
    if (r.isSig && r.absDiff > 0) {
      els.sigVerdict.className = "ablab-status";
      els.sigVerdict.textContent = msg("verdictSigWin");
    } else if (r.isSig && r.absDiff < 0) {
      els.sigVerdict.className = "ablab-status is-loss";
      els.sigVerdict.textContent = msg("verdictSigLoss");
    } else {
      els.sigVerdict.className = "ablab-status is-neutral";
      els.sigVerdict.textContent = msg("verdictNotSig");
    }

    if (els.srmWarn) {
      if (r.hasSrm) {
        els.srmWarn.hidden = false;
        els.srmWarn.textContent = msg("warnSrm")
          .replace("{pctA}", r.pctA.toFixed(1))
          .replace("{pctB}", r.pctB.toFixed(1));
      } else {
        els.srmWarn.hidden = true;
        els.srmWarn.textContent = "";
      }
    }

    els.outRa.textContent = fDec(r.pA * 100, 2) + "%";
    els.outRb.textContent = fDec(r.pB * 100, 2) + "%";
    var liftSign = r.relLift >= 0 ? "+" : "";
    var diffSign = r.absDiff >= 0 ? "+" : "";
    els.outLift.textContent = Number.isFinite(r.relLift) ? (liftSign + fDec(r.relLift, 1) + "%") : msg("naValue");
    els.outAbsDiff.textContent = msg("kpiAbsDiffSub") + ": " + diffSign + fDec(r.absDiff * 100, 2) + " " + msg("unitPp");
    els.outPval.textContent = r.pVal < 0.0001 ? "< 0.0001" : r.pVal.toFixed(4);
    els.outZ.textContent = msg("kpiZscoreSub") + ": " + r.z.toFixed(2);
    els.outCi.textContent = "[" + (r.ciLow >= 0 ? "+" : "") + (r.ciLow * 100).toFixed(2) + ", " + (r.ciHigh >= 0 ? "+" : "") + (r.ciHigh * 100).toFixed(2) + "]";
    els.outBayes.textContent = fDec(r.bayesB * 100, 1) + "%";
    els.outObsPower.textContent = msg("kpiObsPower") + ": " + fDec(r.obsPower * 100, 1) + "%";

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputsSig")
        .replace("{ca}", fInt(cA)).replace("{na}", fInt(nA)).replace("{ra}", (r.pA * 100).toFixed(2))
        .replace("{cb}", fInt(cB)).replace("{nb}", fInt(nB)).replace("{rb}", (r.pB * 100).toFixed(2))
        .replace("{c}", String(conf));
    }
    renderCiChart(r);

    lastExport = {
      mode: "significance",
      rows: [
        [msg("kpiRateA"), (r.pA * 100).toFixed(2) + "%", cA + "/" + nA],
        [msg("kpiRateB"), (r.pB * 100).toFixed(2) + "%", cB + "/" + nB],
        [msg("kpiRelLift"), Number.isFinite(r.relLift) ? r.relLift.toFixed(2) + "%" : "", ""],
        [msg("kpiPval"), r.pVal.toFixed(5), msg("csvNoteZ")],
        [msg("kpiZscoreSub"), r.z.toFixed(3), ""],
        [msg("kpiBayesWin"), (r.bayesB * 100).toFixed(1) + "%", msg("csvNoteBayes")],
        [msg("kpiObsPower"), (r.obsPower * 100).toFixed(1) + "%", ""]
      ]
    };
  }

  function renderSurvey() {
    var pop = numVal(els.pop), moe = numVal(els.moe), conf = Number(els.survConf.value), prop = numVal(els.prop), resp = numVal(els.resp);
    if (![pop, moe, prop, resp].every(Number.isFinite)) {
      showAlert(msg("errInvalid")); setDisabled(true); clearSurveyOutputs(); return;
    }
    if (pop < 0 || moe < 0.1 || moe > 49 || prop < 1 || prop > 99 || resp < 1 || resp > 100) {
      showAlert(msg("errSurvBounds")); setDisabled(true); clearSurveyOutputs(); return;
    }
    showAlert("");
    setDisabled(false);

    var r = calcSurvey(pop, moe, conf, prop, resp);
    els.outSurvN.textContent = fInt(r.nFinal);
    els.outSurvN0.textContent = msg("kpiSurvUnadjSub") + ": " + fInt(r.n0);
    els.outSurvInv.textContent = fInt(r.invites);
    els.outSurvResp.textContent = msg("kpiSurvRespSub").replace("{r}", fDec(resp, 0));
    els.outSurvZ.textContent = r.z.toFixed(2);
    els.outSurvCov.textContent = Number.isFinite(r.cov) ? fDec(r.cov, 2) + "%" : msg("naValue");

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputsSurvey")
        .replace("{pop}", fInt(pop)).replace("{moe}", moe.toFixed(1))
        .replace("{c}", String(conf)).replace("{r}", fDec(resp, 0));
    }

    lastExport = {
      mode: "survey",
      rows: [
        [msg("lblPop"), String(pop), ""],
        [msg("lblMarginErr"), moe.toFixed(1) + "%", ""],
        [msg("kpiSurvSample"), String(r.nFinal), msg("csvNoteSurv")],
        [msg("kpiSurvUnadjSub"), String(r.n0), ""],
        [msg("kpiSurvInvites"), String(r.invites), resp + msg("unitRespRate")],
        [msg("kpiSurvZ"), r.z.toFixed(2), conf + "%"]
      ]
    };
  }

  function render() {
    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    if (activeTab === "planner") renderPlanner();
    else if (activeTab === "significance") renderSignificance();
    else renderSurvey();
  }

  function switchTab(tab) {
    activeTab = tab;
    els.tabs.forEach(function (btn) {
      var act = btn.getAttribute("data-ablab-tab") === tab;
      btn.classList.toggle("is-active", act);
      btn.setAttribute("aria-selected", act ? "true" : "false");
    });
    Object.keys(els.panels).forEach(function (k) {
      if (els.panels[k]) els.panels[k].hidden = (k !== tab);
    });
    render();
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-ablab-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    setPresetState(key);
    if (key === "checkout") {
      els.baseline.value = "3.5"; els.mde.value = "15"; els.mdeMode.value = "relative";
      els.conf.value = "95"; els.power.value = "80"; els.tails.value = "2"; els.variants.value = "2"; els.daily.value = "3500";
      switchTab("planner");
    } else if (key === "winner") {
      els.visA.value = "12500"; els.convA.value = "425"; els.visB.value = "12600"; els.convB.value = "498";
      els.sigConf.value = "95"; els.sigTails.value = "2";
      switchTab("significance");
    } else if (key === "survey") {
      els.pop.value = "25000"; els.moe.value = "5"; els.survConf.value = "95"; els.prop.value = "50"; els.resp.value = "20";
      switchTab("survey");
    }
  }

  function resetActiveTab() {
    setPresetState(null);
    if (activeTab === "planner") {
      [els.baseline, els.mde, els.variants, els.daily].forEach(function (el) { el.value = ""; });
    } else if (activeTab === "significance") {
      [els.visA, els.convA, els.visB, els.convB].forEach(function (el) { el.value = ""; });
    } else {
      [els.pop, els.moe, els.prop, els.resp].forEach(function (el) { el.value = ""; });
    }
    render();
  }

  function showFb(text) {
    if (!els.feedback) return;
    els.feedback.textContent = text;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }

  function copySummary() {
    if (!lastExport) return;
    var txt = [msg("summaryHeader"), "----------------------------------------"].concat(
      lastExport.rows.map(function (r) { return r[0] + ": " + r[1] + (r[2] ? " (" + r[2] + ")" : ""); })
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
  }

  function csvEsc(v) {
    var s = String(v == null ? "" : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportCsv() {
    if (!lastExport) return;
    var rows = [[msg("csvHMetric"), msg("csvHVal"), msg("csvHNote")]].concat(lastExport.rows);
    var csv = "\uFEFF" + rows.map(function (r) { return r.map(csvEsc).join(","); }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = "eyelysis-ab-sample-size-report.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg("csvDoneMsg"));
  }

  els.forms.forEach(function (f) {
    if (f) f.addEventListener("submit", function (e) { e.preventDefault(); });
  });

  els.tabs.forEach(function (b, idx) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-ablab-tab")); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        var dir = e.key === "ArrowRight" ? 1 : -1;
        var next = (idx + dir + els.tabs.length) % els.tabs.length;
        els.tabs[next].focus();
        switchTab(els.tabs[next].getAttribute("data-ablab-tab"));
      }
    });
  });

  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-ablab-preset")); }); });

  [els.baseline, els.mde, els.mdeMode, els.conf, els.power, els.tails, els.variants, els.daily,
   els.visA, els.convA, els.visB, els.convB, els.sigConf, els.sigTails,
   els.pop, els.moe, els.survConf, els.prop, els.resp].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", function () { setPresetState(null); render(); });
    el.addEventListener("change", render);
  });

  if (els.btnSample) els.btnSample.addEventListener("click", function () {
    applyPreset(activeTab === "significance" ? "winner" : (activeTab === "survey" ? "survey" : "checkout"));
  });
  if (els.btnReset) els.btnReset.addEventListener("click", resetActiveTab);
  if (els.btnCopy) els.btnCopy.addEventListener("click", copySummary);
  if (els.btnCsv) els.btnCsv.addEventListener("click", exportCsv);
  if (els.btnPrint) els.btnPrint.addEventListener("click", function () { if (lastExport) window.print(); });

  render();
})();
