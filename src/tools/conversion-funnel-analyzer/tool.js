(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  var isAr = (window.EYELYSIS_LANG === "ar");
  var CURRENCIES = { USD: "$", SAR: "SAR ", AED: "AED ", JOD: "JOD ", EGP: "EGP ", EUR: "€", GBP: "£" };

  var PRESETS = {
    ecom: {
      currency: "USD", spend: 6000, value: 85,
      stagesEn: [
        { name: "Ad Clicks / Sessions", count: 20000 },
        { name: "Product Page Views", count: 8000 },
        { name: "Add to Cart", count: 1800 },
        { name: "Initiate Checkout", count: 720 },
        { name: "Completed Orders", count: 420 }
      ],
      stagesAr: [
        { name: "النقرات / الجلسات", count: 20000 },
        { name: "مشاهدات المنتج", count: 8000 },
        { name: "إضافة للسلة", count: 1800 },
        { name: "بدء إتمام الشراء", count: 720 },
        { name: "طلبات مكتملة", count: 420 }
      ]
    },
    saas: {
      currency: "USD", spend: 12000, value: 1800,
      stagesEn: [
        { name: "Landing Visitors", count: 15000 },
        { name: "Demo Requests", count: 450 },
        { name: "Qualified Demos", count: 270 },
        { name: "Proposals Sent", count: 108 },
        { name: "Closed Won", count: 36 }
      ],
      stagesAr: [
        { name: "زوار صفحة الهبوط", count: 15000 },
        { name: "طلبات عرض تجريبي", count: 450 },
        { name: "عملاء مؤهلون", count: 270 },
        { name: "عروض أسعار مرسلة", count: 108 },
        { name: "صفقات مغلقة", count: 36 }
      ]
    },
    lead: {
      currency: "SAR", spend: 4500, value: 420,
      stagesEn: [
        { name: "Ad Clicks", count: 9000 },
        { name: "Lead Form Submits", count: 540 },
        { name: "WhatsApp Replies", count: 270 },
        { name: "Confirmed Sales", count: 81 }
      ],
      stagesAr: [
        { name: "نقرات الإعلان", count: 9000 },
        { name: "تسجيل النموذج", count: 540 },
        { name: "تجاوب واتساب", count: 270 },
        { name: "مبيعات مؤكدة", count: 81 }
      ]
    }
  };

  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }
  function fInt(v) { return Number.isFinite(v) ? Math.round(v).toLocaleString("en-US") : msg("naValue", "—"); }
  function fDec(v, d) { return Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : msg("naValue", "—"); }
  function fMoney(v, c) {
    if (!Number.isFinite(v)) return msg("naValue", "—");
    return (v < 0 ? "-" : "") + (CURRENCIES[c] || "$") + fDec(Math.abs(v), 2);
  }

  var app = document.getElementById("fnla-app");
  if (!app) return;

  var stages = [];
  var lastData = null;
  var fbTimer = null;

  var els = {
    form: document.getElementById("fnla-form"),
    alert: document.getElementById("fnla-alert"),
    printMeta: document.getElementById("fnla-print-meta"),
    printInputs: document.getElementById("fnla-print-inputs"),
    currency: document.getElementById("fnla-currency"),
    spend: document.getElementById("fnla-spend"),
    value: document.getElementById("fnla-value"),
    stagesList: document.getElementById("fnla-stages-list"),
    btnAddStage: document.getElementById("fnla-add-stage"),
    outOverall: document.getElementById("fnla-out-overall"),
    outFinalSub: document.getElementById("fnla-out-final-sub"),
    outBottleneck: document.getElementById("fnla-out-bottleneck"),
    outDropSub: document.getElementById("fnla-out-drop-sub"),
    outCpa: document.getElementById("fnla-out-cpa"),
    outCpcSub: document.getElementById("fnla-out-cpc-sub"),
    outRev: document.getElementById("fnla-out-rev"),
    outRoasSub: document.getElementById("fnla-out-roas-sub"),
    svgWrap: document.getElementById("fnla-svg-wrap"),
    tableBody: document.getElementById("fnla-table-body"),
    simSub: document.getElementById("fnla-sim-sub"),
    simBody: document.getElementById("fnla-sim-body"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-fnla-preset]")),
    btnSample: document.getElementById("fnla-load-sample"),
    btnReset: document.getElementById("fnla-reset"),
    btnCopy: document.getElementById("fnla-copy"),
    btnCsv: document.getElementById("fnla-csv"),
    btnPrint: document.getElementById("fnla-print"),
    feedback: document.getElementById("fnla-feedback")
  };

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function num(el, allowEmpty) {
    if (!el || (el.validity && el.validity.badInput)) return NaN;
    var s = String(el.value || "").replace(/,/g, "").trim();
    if (s === "") return allowEmpty ? 0 : NaN;
    return Number(s);
  }
  function setDisabled(dis) {
    [els.btnCopy, els.btnCsv, els.btnPrint].forEach(function (b) { if (b) b.disabled = dis; });
  }
  function showFb(t) {
    els.feedback.textContent = t;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }

  function moveStage(idx, delta) {
    var target = idx + delta;
    if (target < 0 || target >= stages.length) return;
    var tmp = stages[idx];
    stages[idx] = stages[target];
    stages[target] = tmp;
    setPresetState(null);
    renderStageEditor();
    render();
  }

  function renderStageEditor() {
    clear(els.stagesList);
    var canDel = stages.length > 2;
    if (els.btnAddStage) els.btnAddStage.disabled = (stages.length >= 8);

    stages.forEach(function (st, idx) {
      var row = document.createElement("div");
      row.className = "fnla-stage-row";

      var nIn = document.createElement("input");
      nIn.type = "text"; nIn.className = "fnla-input"; nIn.value = st.name;
      nIn.setAttribute("aria-label", msg("colStageName") + " " + (idx + 1));
      nIn.addEventListener("input", function () { stages[idx].name = nIn.value; render(); });

      var cIn = document.createElement("input");
      cIn.type = "number"; cIn.inputMode = "numeric"; cIn.min = "0"; cIn.step = "1";
      cIn.className = "fnla-input"; cIn.setAttribute("dir", "ltr");
      cIn.value = Number.isFinite(st.count) ? String(st.count) : "";
      cIn.setAttribute("aria-label", msg("colStageCount") + " " + (idx + 1));
      cIn.addEventListener("input", function () {
        var v = cIn.value.trim() === "" ? NaN : Number(cIn.value);
        stages[idx].count = Number.isFinite(v) ? v : NaN;
        render();
      });

      var btns = document.createElement("div");
      btns.className = "fnla-stage-btns";

      var upBtn = document.createElement("button");
      upBtn.type = "button"; upBtn.className = "fnla-stage-move"; upBtn.textContent = "↑";
      upBtn.disabled = (idx === 0);
      upBtn.setAttribute("aria-label", msg("btnMoveUp") + " " + (idx + 1));
      upBtn.addEventListener("click", function () { moveStage(idx, -1); });

      var dnBtn = document.createElement("button");
      dnBtn.type = "button"; dnBtn.className = "fnla-stage-move"; dnBtn.textContent = "↓";
      dnBtn.disabled = (idx === stages.length - 1);
      dnBtn.setAttribute("aria-label", msg("btnMoveDown") + " " + (idx + 1));
      dnBtn.addEventListener("click", function () { moveStage(idx, 1); });

      var del = document.createElement("button");
      del.type = "button"; del.className = "fnla-stage-del"; del.textContent = "×";
      del.disabled = !canDel;
      del.setAttribute("aria-label", msg("btnDelStage") + " " + (idx + 1));
      del.addEventListener("click", function () {
        if (stages.length <= 2) return;
        stages.splice(idx, 1);
        renderStageEditor();
        render();
      });

      btns.appendChild(upBtn);
      btns.appendChild(dnBtn);
      btns.appendChild(del);

      row.appendChild(nIn);
      row.appendChild(cIn);
      row.appendChild(btns);
      els.stagesList.appendChild(row);
    });
  }

  /* High-Contrast WCAG AA (>= 10:1 Dark & Light) Proportional Funnel SVG */
  function renderFunnelSvg(rows, bottleneckIdx) {
    clear(els.svgWrap);
    var ns = "http://www.w3.org/2000/svg";
    var W = 540, rowH = 46, gap = 8, padY = 12;
    var H = padY * 2 + rows.length * (rowH + gap);
    var maxBarW = 360, cx = W / 2;
    var maxCount = Math.max.apply(null, rows.map(function (r) { return r.count; }).concat([1]));

    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "fnla-svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("aria-hidden", "true");

    rows.forEach(function (r, idx) {
      var wTop = Math.max(96, (r.count / maxCount) * maxBarW);
      var nextCount = idx + 1 < rows.length ? rows[idx + 1].count : r.count * 0.88;
      var wBot = Math.max(82, (Math.min(r.count, nextCount) / maxCount) * maxBarW);
      var y1 = padY + idx * (rowH + gap);
      var y2 = y1 + rowH;
      var pts = [
        (cx - wTop / 2).toFixed(1) + "," + y1.toFixed(1),
        (cx + wTop / 2).toFixed(1) + "," + y1.toFixed(1),
        (cx + wBot / 2).toFixed(1) + "," + y2.toFixed(1),
        (cx - wBot / 2).toFixed(1) + "," + y2.toFixed(1)
      ].join(" ");

      var isBn = (idx === bottleneckIdx && bottleneckIdx > 0);
      var poly = document.createElementNS(ns, "polygon");
      poly.setAttribute("points", pts);
      poly.setAttribute("fill", isBn ? "var(--fnla-danger)" : "var(--accent-primary)");
      poly.setAttribute("fill-opacity", isBn ? "0.18" : String(Math.max(0.09, 0.17 - idx * 0.015).toFixed(3)));
      poly.setAttribute("stroke", isBn ? "var(--fnla-danger)" : "var(--accent-primary)");
      poly.setAttribute("stroke-width", "1.8");
      svg.appendChild(poly);

      var tLbl = document.createElementNS(ns, "text");
      tLbl.setAttribute("x", String(cx)); tLbl.setAttribute("y", (y1 + 20).toFixed(1));
      tLbl.setAttribute("fill", "var(--text-primary)");
      tLbl.setAttribute("font-size", "12.5"); tLbl.setAttribute("font-weight", "700");
      tLbl.setAttribute("text-anchor", "middle");
      tLbl.textContent = r.name.slice(0, 28);
      svg.appendChild(tLbl);

      var tVal = document.createElementNS(ns, "text");
      tVal.setAttribute("x", String(cx)); tVal.setAttribute("y", (y1 + 37).toFixed(1));
      tVal.setAttribute("fill", isBn ? "var(--fnla-danger)" : "var(--text-secondary)");
      tVal.setAttribute("font-size", "11"); tVal.setAttribute("font-weight", "700");
      tVal.setAttribute("text-anchor", "middle");
      tVal.textContent = fInt(r.count) + " (" + fDec(r.cumCr, 1) + "%)";
      svg.appendChild(tVal);
    });
    els.svgWrap.appendChild(svg);
  }

  function setInvalid() {
    var na = msg("naValue", "—");
    els.alert.hidden = false; els.alert.className = "fnla-alert"; els.alert.textContent = msg("errInvalid");
    setDisabled(true); lastData = null;
    [els.outOverall, els.outBottleneck, els.outCpa, els.outRev].forEach(function (e) { e.textContent = na; });
    els.outFinalSub.textContent = na;
    els.outDropSub.textContent = msg("kpiDropSub") + ": " + na;
    els.outCpcSub.textContent = msg("kpiCpcSub") + ": " + na;
    els.outRoasSub.textContent = msg("kpiRoasSub") + ": " + na;
    if (els.printInputs) els.printInputs.textContent = "";
    clear(els.svgWrap); clear(els.tableBody); clear(els.simBody);
  }

  function render() {
    var curr = els.currency.value || "USD";
    var spend = num(els.spend, true), dealVal = num(els.value, true);
    var validStages = stages.filter(function (s) { return s.name.trim() !== "" && Number.isFinite(s.count); });

    if (!Number.isFinite(spend) || spend < 0 || !Number.isFinite(dealVal) || dealVal < 0 ||
        validStages.length < 2 || validStages[0].count <= 0 || validStages.some(function (s) { return s.count < 0; })) {
      setInvalid(); return;
    }

    var topCount = validStages[0].count;
    var finalCount = validStages[validStages.length - 1].count;
    var nonMono = false;
    var maxDropPct = 0, bottleneckIdx = -1;

    var rows = validStages.map(function (st, idx) {
      var prev = idx === 0 ? st.count : validStages[idx - 1].count;
      if (idx > 0 && st.count > prev) nonMono = true;
      var stepCr = idx === 0 ? 100 : (prev > 0 ? (st.count / prev) * 100 : 0);
      var dropCnt = idx === 0 ? 0 : Math.max(0, prev - st.count);
      var dropPct = idx === 0 ? 0 : (prev > 0 ? Math.max(0, (prev - st.count) / prev) * 100 : 0);
      var cumCr = (st.count / topCount) * 100;
      var costUser = (spend > 0 && st.count > 0) ? (spend / st.count) : NaN;
      if (idx > 0 && dropPct > maxDropPct) { maxDropPct = dropPct; bottleneckIdx = idx; }
      return { name: st.name.trim(), count: st.count, stepCr: stepCr, dropCnt: dropCnt, dropPct: dropPct, cumCr: cumCr, costUser: costUser };
    });

    if (nonMono) {
      els.alert.hidden = false; els.alert.className = "fnla-alert is-warning"; els.alert.textContent = msg("warnNonMono");
    } else {
      els.alert.hidden = true; els.alert.textContent = "";
    }
    setDisabled(false);

    var overallCr = (finalCount / topCount) * 100;
    var cpa = (spend > 0 && finalCount > 0) ? (spend / finalCount) : NaN;
    var cpc = spend > 0 ? (spend / topCount) : NaN;
    var revenue = finalCount * dealVal;
    var roas = spend > 0 ? (revenue / spend) : NaN;
    var bnRow = bottleneckIdx > 0 ? rows[bottleneckIdx] : null;

    els.outOverall.textContent = fDec(overallCr, 2) + "%";
    els.outFinalSub.textContent = fInt(finalCount) + " / " + fInt(topCount) + " (" + msg("kpiFinalSub") + ")";
    els.outBottleneck.textContent = bnRow ? bnRow.name : msg("noBottleneck");
    els.outDropSub.textContent = msg("kpiDropSub") + ": " + (bnRow ? (fDec(bnRow.dropPct, 1) + "%") : "0.0%");
    els.outCpa.textContent = fMoney(cpa, curr);
    els.outCpcSub.textContent = msg("kpiCpcSub") + ": " + fMoney(cpc, curr);
    els.outRev.textContent = fMoney(revenue, curr);
    els.outRoasSub.textContent = msg("kpiRoasSub") + ": " + (Number.isFinite(roas) ? (fDec(roas, 2) + "x") : msg("naValue"));

    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputs")
        .replace("{spend}", fMoney(spend, curr)).replace("{val}", fMoney(dealVal, curr))
        .replace("{top}", fInt(topCount)).replace("{bot}", fInt(finalCount));
    }

    renderFunnelSvg(rows, bottleneckIdx);

    clear(els.tableBody);
    rows.forEach(function (r, idx) {
      var tr = document.createElement("tr");
      var isBn = (idx === bottleneckIdx && bottleneckIdx > 0);
      if (isBn) tr.className = "is-bottleneck";
      var tdName = document.createElement("td");
      tdName.textContent = r.name;
      if (isBn) {
        var pill = document.createElement("span");
        pill.className = "fnla-pill";
        pill.textContent = msg("badgeBottleneck");
        tdName.appendChild(pill);
      }
      tr.appendChild(tdName);
      [fInt(r.count), fDec(r.stepCr, 1) + "%", idx === 0 ? msg("naValue") : fInt(r.dropCnt),
       idx === 0 ? msg("naValue") : fDec(r.dropPct, 1) + "%", fDec(r.cumCr, 2) + "%", fMoney(r.costUser, curr)].forEach(function (val) {
        var td = document.createElement("td"); td.setAttribute("dir", "ltr"); td.textContent = val;
        tr.appendChild(td);
      });
      els.tableBody.appendChild(tr);
    });

    // Bottleneck Recovery Simulator
    var simRows = [];
    clear(els.simBody);
    if (!bnRow || finalCount <= 0) {
      els.simSub.textContent = bnRow ? msg("simSub").replace("{stage}", bnRow.name) : msg("noBottleneck");
      var emptyTr = document.createElement("tr");
      var emptyTd = document.createElement("td");
      emptyTd.setAttribute("colspan", "5");
      emptyTd.className = "fnla-sim-empty";
      emptyTd.textContent = finalCount <= 0 ? msg("simZeroNote") : msg("noBottleneck");
      emptyTr.appendChild(emptyTd);
      els.simBody.appendChild(emptyTr);
    } else {
      els.simSub.textContent = msg("simSub").replace("{stage}", bnRow.name);
      [
        { key: "simCur", mult: 1.00, base: true },
        { key: "simPlus10", mult: 1.10, base: false },
        { key: "simPlus20", mult: 1.20, base: false },
        { key: "simPlus35", mult: 1.35, base: false }
      ].forEach(function (sc) {
        var newRate = Math.min(100, bnRow.stepCr * sc.mult);
        var effMult = bnRow.stepCr > 0 ? (newRate / bnRow.stepCr) : 1;
        var projFinal = Math.round(finalCount * effMult);
        var projRev = projFinal * dealVal;
        var delta = projRev - revenue;
        simRows.push({ label: msg(sc.key), newRate: newRate, projFinal: projFinal, projRev: projRev, delta: delta, base: sc.base });

        var tr = document.createElement("tr");
        if (sc.base) tr.className = "is-baseline";
        [
          { t: msg(sc.key), ltr: false },
          { t: fDec(newRate, 1) + "%", ltr: true },
          { t: fInt(projFinal), ltr: true },
          { t: fMoney(projRev, curr), ltr: true },
          { t: sc.base ? msg("naValue") : ("+" + fMoney(delta, curr)), ltr: true }
        ].forEach(function (cell) {
          var td = document.createElement("td");
          if (cell.ltr) td.setAttribute("dir", "ltr");
          td.textContent = cell.t;
          tr.appendChild(td);
        });
        els.simBody.appendChild(tr);
      });
    }

    lastData = { curr: curr, spend: spend, dealVal: dealVal, overallCr: overallCr, cpa: cpa, revenue: revenue, roas: roas, bnRow: bnRow, rows: rows, simRows: simRows };
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-fnla-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key] || PRESETS.ecom;
    els.currency.value = p.currency; els.spend.value = String(p.spend); els.value.value = String(p.value);
    var src = isAr ? p.stagesAr : p.stagesEn;
    stages = src.map(function (s) { return { name: s.name, count: s.count }; });
    setPresetState(key);
    renderStageEditor();
    render();
  }

  if (els.form) els.form.addEventListener("submit", function (e) { e.preventDefault(); });
  [els.currency, els.spend, els.value].forEach(function (el) {
    el.addEventListener("input", function () { setPresetState(null); render(); });
    el.addEventListener("change", render);
  });
  els.btnAddStage.addEventListener("click", function () {
    if (stages.length >= 8) return;
    var lastCnt = stages.length ? Math.max(1, Math.round((stages[stages.length - 1].count || 100) * 0.5)) : 100;
    stages.push({ name: (isAr ? "مرحلة " : "Stage ") + (stages.length + 1), count: lastCnt });
    setPresetState(null);
    renderStageEditor();
    render();
  });
  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-fnla-preset")); }); });
  els.btnSample.addEventListener("click", function () { applyPreset("ecom"); });
  els.btnReset.addEventListener("click", function () { applyPreset("ecom"); });

  els.btnCopy.addEventListener("click", function () {
    if (!lastData) return;
    var d = lastData;
    var bnTxt = d.bnRow ? (d.bnRow.name + " (" + fDec(d.bnRow.dropPct, 1) + "%)") : msg("noBottleneck");
    var txt = [
      msg("summaryHeader"),
      "----------------------------------------",
      msg("kpiOverall") + ": " + fDec(d.overallCr, 2) + "%",
      msg("kpiBottleneck") + ": " + bnTxt,
      msg("kpiCpa") + ": " + fMoney(d.cpa, d.curr) + " | " + msg("kpiRev") + ": " + fMoney(d.revenue, d.curr)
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
    if (!lastData) return;
    var header = [msg("colStage"), msg("colUsers"), msg("colStepCr"), msg("colDropCnt"), msg("colDropPct"), msg("colCumCr"), msg("colCostStage")];
    var body = lastData.rows.map(function (r) {
      return [r.name, String(r.count), r.stepCr.toFixed(2) + "%", String(r.dropCnt), r.dropPct.toFixed(2) + "%", r.cumCr.toFixed(2) + "%", Number.isFinite(r.costUser) ? r.costUser.toFixed(2) : ""];
    });
    var allRows = [header].concat(body);
    if (lastData.simRows && lastData.simRows.length) {
      allRows.push([""]);
      allRows.push([msg("csvSimSection"), msg("colSimRate"), msg("colSimFinal"), msg("colSimRev"), msg("colSimDelta")]);
      lastData.simRows.forEach(function (sr) {
        allRows.push([sr.label, sr.newRate.toFixed(2) + "%", String(sr.projFinal), sr.projRev.toFixed(2), sr.base ? "0.00" : sr.delta.toFixed(2)]);
      });
    }
    var csv = "\uFEFF" + allRows.map(function (row) {
      return row.map(function (c) { var s = String(c); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",");
    }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = "eyelysis-conversion-funnel-report.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    showFb(msg("csvDoneMsg"));
  });

  els.btnPrint.addEventListener("click", function () { if (lastData) window.print(); });

  applyPreset("ecom");
})();
