(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  var isAr = (window.EYELYSIS_LANG === "ar");
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }
  function fDec(v, d) { return Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : msg("naValue", "—"); }

  var PRESETS = {
    growth: {
      titleEn: "Q4 Growth & Marketing Scorecard", titleAr: "بطاقة أداء النمو والتسويق Q4", elapsed: 100,
      rowsEn: [
        { name: "Net Revenue ($K)", actual: 260, target: 250, weight: 30, dir: "high", kind: "cum" },
        { name: "Blended ROAS (x)", actual: 4.5, target: 4.0, weight: 25, dir: "high", kind: "rate" },
        { name: "Customer Acquisition Cost ($)", actual: 22, target: 25, weight: 20, dir: "low", kind: "rate" },
        { name: "Checkout Conversion (%)", actual: 3.1, target: 3.5, weight: 15, dir: "high", kind: "rate" },
        { name: "Monthly Churn Rate (%)", actual: 6.5, target: 5.0, weight: 10, dir: "low", kind: "rate" }
      ],
      rowsAr: [
        { name: "صافي الإيرادات (ألف $)", actual: 260, target: 250, weight: 30, dir: "high", kind: "cum" },
        { name: "عائد الإعلان ROAS", actual: 4.5, target: 4.0, weight: 25, dir: "high", kind: "rate" },
        { name: "تكلفة الاستحواذ CPA ($)", actual: 22, target: 25, weight: 20, dir: "low", kind: "rate" },
        { name: "معدل إتمام الشراء (%)", actual: 3.1, target: 3.5, weight: 15, dir: "high", kind: "rate" },
        { name: "معدل التسرّب الشهري (%)", actual: 6.5, target: 5.0, weight: 10, dir: "low", kind: "rate" }
      ]
    },
    sales: {
      titleEn: "B2B Sales Team Quarterly OKRs", titleAr: "أهداف فريق المبيعات الربع سنوية", elapsed: 75,
      rowsEn: [
        { name: "New ARR Closed ($K)", actual: 320, target: 400, weight: 40, dir: "high", kind: "cum" },
        { name: "Qualified Demos Booked", actual: 92, target: 120, weight: 25, dir: "high", kind: "cum" },
        { name: "Win Rate (%)", actual: 26, target: 28, weight: 20, dir: "high", kind: "rate" },
        { name: "Avg. Sales Cycle (Days)", actual: 34, target: 30, weight: 15, dir: "low", kind: "rate" }
      ],
      rowsAr: [
        { name: "الإيراد المتكرر الجديد (ألف $)", actual: 320, target: 400, weight: 40, dir: "high", kind: "cum" },
        { name: "العروض التجريبية المؤهلة", actual: 92, target: 120, weight: 25, dir: "high", kind: "cum" },
        { name: "نسبة إغلاق الصفقات (%)", actual: 26, target: 28, weight: 20, dir: "high", kind: "rate" },
        { name: "متوسط دورة البيع (يوم)", actual: 34, target: 30, weight: 15, dir: "low", kind: "rate" }
      ]
    },
    ops: {
      titleEn: "E-Commerce Fulfillment & Service", titleAr: "أداء عمليات وتوصيل المتجر الإلكتروني", elapsed: 100,
      rowsEn: [
        { name: "On-Time Delivery (%)", actual: 95.5, target: 95.0, weight: 35, dir: "high", kind: "rate" },
        { name: "COD Return / RTO Rate (%)", actual: 14.0, target: 12.0, weight: 30, dir: "low", kind: "rate" },
        { name: "Support CSAT (%)", actual: 92.0, target: 90.0, weight: 20, dir: "high", kind: "rate" },
        { name: "Avg. Pack Time (Min)", actual: 18, target: 20, weight: 15, dir: "low", kind: "rate" }
      ],
      rowsAr: [
        { name: "التوصيل في الموعد (%)", actual: 95.5, target: 95.0, weight: 35, dir: "high", kind: "rate" },
        { name: "نسبة مرتجعات الدفع عند الاستلام (%)", actual: 14.0, target: 12.0, weight: 30, dir: "low", kind: "rate" },
        { name: "رضا العملاء CSAT (%)", actual: 92.0, target: 90.0, weight: 20, dir: "high", kind: "rate" },
        { name: "متوسط زمن التجهيز (دقيقة)", actual: 18, target: 20, weight: 15, dir: "low", kind: "rate" }
      ]
    }
  };

  var app = document.getElementById("kpis-app");
  if (!app) return;

  var rows = [];
  var lastData = null;
  var fbTimer = null;

  var els = {
    form: document.getElementById("kpis-form"),
    alert: document.getElementById("kpis-alert"),
    printMeta: document.getElementById("kpis-print-meta"),
    printInputs: document.getElementById("kpis-print-inputs"),
    title: document.getElementById("kpis-title"),
    elapsed: document.getElementById("kpis-elapsed"),
    elapsedVal: document.getElementById("kpis-elapsed-val"),
    optCap: document.getElementById("kpis-opt-cap"),
    rowsList: document.getElementById("kpis-rows-list"),
    btnAdd: document.getElementById("kpis-add-row"),
    gaugeWrap: document.getElementById("kpis-gauge-wrap"),
    outScore: document.getElementById("kpis-out-score"),
    outWeight: document.getElementById("kpis-out-weight"),
    cntG: document.getElementById("kpis-cnt-g"),
    cntA: document.getElementById("kpis-cnt-a"),
    cntR: document.getElementById("kpis-cnt-r"),
    tableBody: document.getElementById("kpis-table-body"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-kpis-preset]")),
    btnSample: document.getElementById("kpis-load-sample"),
    btnReset: document.getElementById("kpis-reset"),
    btnCopy: document.getElementById("kpis-copy"),
    btnCsv: document.getElementById("kpis-csv"),
    btnPrint: document.getElementById("kpis-print"),
    feedback: document.getElementById("kpis-feedback")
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

  function renderGauge(scorePct) {
    clear(els.gaugeWrap);
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "kpis-gauge-svg");
    svg.setAttribute("viewBox", "0 0 160 94");
    svg.setAttribute("aria-hidden", "true");

    var frac = Math.max(0, Math.min(1, scorePct / 100));
    var r = 60, arcLen = Math.PI * r;

    var track = document.createElementNS(ns, "path");
    track.setAttribute("d", "M 20 80 A 60 60 0 0 1 140 80");
    track.setAttribute("fill", "none");
    track.setAttribute("stroke", "var(--border-subtle)");
    track.setAttribute("stroke-width", "14");
    track.setAttribute("stroke-linecap", "round");
    svg.appendChild(track);

    var fillCol = scorePct >= 95 ? "var(--kpis-g)" : (scorePct >= 80 ? "var(--kpis-a)" : "var(--kpis-r)");
    var prog = document.createElementNS(ns, "path");
    prog.setAttribute("d", "M 20 80 A 60 60 0 0 1 140 80");
    prog.setAttribute("fill", "none");
    prog.setAttribute("stroke", fillCol);
    prog.setAttribute("stroke-width", "14");
    prog.setAttribute("stroke-linecap", "round");
    prog.setAttribute("stroke-dasharray", (arcLen * frac).toFixed(1) + " " + arcLen.toFixed(1));
    svg.appendChild(prog);

    els.gaugeWrap.appendChild(svg);
  }

  function moveRow(idx, delta) {
    var tgt = idx + delta;
    if (tgt < 0 || tgt >= rows.length) return;
    var tmp = rows[idx];
    rows[idx] = rows[tgt];
    rows[tgt] = tmp;
    setPresetState(null);
    renderEditor();
    render();
  }

  function renderEditor() {
    clear(els.rowsList);
    var canDel = rows.length > 2;
    els.btnAdd.disabled = (rows.length >= 10);

    rows.forEach(function (r, idx) {
      var line = document.createElement("div");
      line.className = "kpis-edit-row";

      function wrapCell(lblKey, controlEl, extraClass) {
        var cell = document.createElement("div");
        cell.className = "kpis-cell" + (extraClass ? (" " + extraClass) : "");
        var lbl = document.createElement("span");
        lbl.className = "kpis-mob-lbl";
        lbl.textContent = msg(lblKey);
        cell.appendChild(lbl);
        cell.appendChild(controlEl);
        return cell;
      }

      function mkIn(type, val, lblKey, prop, isLtr) {
        var inp = document.createElement("input");
        inp.type = type; inp.className = "kpis-input";
        if (type === "number") { inp.step = "any"; inp.inputMode = "decimal"; }
        inp.value = (type === "number" ? (Number.isFinite(val) ? String(val) : "") : val);
        if (isLtr) inp.setAttribute("dir", "ltr");
        inp.setAttribute("aria-label", msg(lblKey) + " " + (idx + 1));
        inp.placeholder = msg(lblKey);
        inp.addEventListener("input", function () {
          if (type === "number") rows[idx][prop] = inp.value.trim() === "" ? NaN : Number(inp.value);
          else rows[idx][prop] = inp.value;
          render();
        });
        return wrapCell(lblKey, inp, prop === "name" ? "kpis-cell-name" : "");
      }

      var dirSel = document.createElement("select");
      dirSel.className = "kpis-input";
      dirSel.setAttribute("aria-label", msg("colDir") + " " + (idx + 1));
      [{ v: "high", t: msg("dirHigh") }, { v: "low", t: msg("dirLow") }].forEach(function (o) {
        var opt = document.createElement("option");
        opt.value = o.v; opt.textContent = o.t;
        if (r.dir === o.v) opt.selected = true;
        dirSel.appendChild(opt);
      });
      dirSel.addEventListener("change", function () { rows[idx].dir = dirSel.value; render(); });

      var kindSel = document.createElement("select");
      kindSel.className = "kpis-input";
      kindSel.setAttribute("aria-label", msg("colKind") + " " + (idx + 1));
      [{ v: "cum", t: msg("kindCum") }, { v: "rate", t: msg("kindRate") }].forEach(function (o) {
        var opt = document.createElement("option");
        opt.value = o.v; opt.textContent = o.t;
        if ((r.kind || "cum") === o.v) opt.selected = true;
        kindSel.appendChild(opt);
      });
      kindSel.addEventListener("change", function () { rows[idx].kind = kindSel.value; render(); });

      var acts = document.createElement("div");
      acts.className = "kpis-row-acts";

      var up = document.createElement("button");
      up.type = "button"; up.className = "kpis-move"; up.textContent = "↑";
      up.disabled = (idx === 0);
      up.setAttribute("aria-label", msg("btnMoveUp") + " " + (idx + 1));
      up.addEventListener("click", function () { moveRow(idx, -1); });

      var dn = document.createElement("button");
      dn.type = "button"; dn.className = "kpis-move"; dn.textContent = "↓";
      dn.disabled = (idx === rows.length - 1);
      dn.setAttribute("aria-label", msg("btnMoveDown") + " " + (idx + 1));
      dn.addEventListener("click", function () { moveRow(idx, 1); });

      var del = document.createElement("button");
      del.type = "button"; del.className = "kpis-del"; del.textContent = "×";
      del.disabled = !canDel;
      del.setAttribute("aria-label", msg("btnDel") + " " + (idx + 1));
      del.addEventListener("click", function () {
        if (rows.length <= 2) return;
        rows.splice(idx, 1);
        renderEditor(); render();
      });

      acts.appendChild(up);
      acts.appendChild(dn);
      acts.appendChild(del);

      line.appendChild(mkIn("text", r.name, "colName", "name", false));
      line.appendChild(mkIn("number", r.actual, "colActual", "actual", true));
      line.appendChild(mkIn("number", r.target, "colTarget", "target", true));
      line.appendChild(mkIn("number", r.weight, "colWeight", "weight", true));
      line.appendChild(wrapCell("colDir", dirSel, ""));
      line.appendChild(wrapCell("colKind", kindSel, ""));
      line.appendChild(acts);
      els.rowsList.appendChild(line);
    });
  }

  function render() {
    var elapsed = Number(els.elapsed.value);
    els.elapsedVal.textContent = elapsed + "%";
    var cap120 = els.optCap.checked;

    var valid = rows.filter(function (r) {
      return r.name.trim() !== "" && Number.isFinite(r.actual) && r.actual >= 0 && Number.isFinite(r.target) && r.target > 0 && Number.isFinite(r.weight) && r.weight > 0;
    });

    if (valid.length < 2) {
      var na = msg("naValue", "—");
      els.alert.hidden = false; els.alert.textContent = msg("errInvalid");
      setDisabled(true); lastData = null;
      els.outScore.textContent = na; els.outWeight.textContent = msg("kpiWeightSub") + ": 0";
      [els.cntG, els.cntA, els.cntR].forEach(function (e) { e.textContent = "0"; });
      clear(els.gaugeWrap); clear(els.tableBody);
      if (els.printInputs) els.printInputs.textContent = "";
      return;
    }

    els.alert.hidden = true; setDisabled(false);

    var sumW = 0, sumWeighted = 0, cG = 0, cA = 0, cR = 0;
    var scored = valid.map(function (r) {
      var rawAttain = r.dir === "low"
        ? (r.actual > 0 ? (r.target / r.actual) * 100 : 120)
        : (r.actual / r.target) * 100;
      // Cumulative KPIs pace against elapsed%, while Rate/Ratio KPIs (Win Rate, ROAS, CPA, Churn) always pace against 100%!
      var isCum = (r.kind || "cum") === "cum" && r.dir === "high";
      var paceRef = isCum ? elapsed : 100;
      var paceRatio = (rawAttain / paceRef) * 100;
      var capped = cap120 ? Math.min(120, rawAttain) : rawAttain;
      sumW += r.weight;
      sumWeighted += capped * r.weight;

      var rag = "r";
      if (paceRatio >= 95) { rag = "g"; cG += 1; }
      else if (paceRatio >= 80) { rag = "a"; cA += 1; }
      else { rag = "r"; cR += 1; }

      return { name: r.name.trim(), actual: r.actual, target: r.target, weight: r.weight, dir: r.dir, kind: r.kind || "cum", attain: rawAttain, paceRatio: paceRatio, rag: rag };
    });

    var weightedScore = sumW > 0 ? (sumWeighted / sumW) : 0;
    els.outScore.textContent = fDec(weightedScore, 1) + "%";
    els.outWeight.textContent = msg("kpiWeightSub") + ": " + fDec(sumW, 0);
    els.cntG.textContent = String(cG);
    els.cntA.textContent = String(cA);
    els.cntR.textContent = String(cR);

    renderGauge(weightedScore);

    clear(els.tableBody);
    scored.forEach(function (s) {
      var tr = document.createElement("tr");
      [
        { t: s.name, ltr: false },
        { t: fDec(s.actual, 2), ltr: true },
        { t: fDec(s.target, 2), ltr: true },
        { t: fDec(s.weight, 0), ltr: true },
        { t: s.kind === "cum" ? msg("kindCum") : msg("kindRate"), ltr: false },
        { t: fDec(s.attain, 1) + "%", ltr: true },
        { t: fDec(s.paceRatio, 1) + "%", ltr: true }
      ].forEach(function (c) {
        var td = document.createElement("td");
        if (c.ltr) td.setAttribute("dir", "ltr");
        td.textContent = c.t;
        tr.appendChild(td);
      });
      var tdSt = document.createElement("td");
      var pill = document.createElement("span");
      pill.className = "kpis-pill kpis-pill-" + s.rag;
      pill.textContent = s.rag === "g" ? msg("stGreen") : (s.rag === "a" ? msg("stAmber") : msg("stRed"));
      tdSt.appendChild(pill);
      tr.appendChild(tdSt);
      els.tableBody.appendChild(tr);
    });

    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputs")
        .replace("{title}", els.title.value || "KPI")
        .replace("{el}", String(elapsed))
        .replace("{score}", fDec(weightedScore, 1));
    }

    lastData = { title: els.title.value, elapsed: elapsed, score: weightedScore, sumW: sumW, scored: scored };
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-kpis-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key] || PRESETS.growth;
    els.title.value = isAr ? p.titleAr : p.titleEn;
    els.elapsed.value = String(p.elapsed);
    var src = isAr ? p.rowsAr : p.rowsEn;
    rows = src.map(function (r) { return { name: r.name, actual: r.actual, target: r.target, weight: r.weight, dir: r.dir, kind: r.kind }; });
    setPresetState(key);
    renderEditor();
    render();
  }

  if (els.form) els.form.addEventListener("submit", function (e) { e.preventDefault(); });
  [els.title, els.elapsed, els.optCap].forEach(function (el) {
    el.addEventListener("input", render);
    el.addEventListener("change", render);
  });
  els.btnAdd.addEventListener("click", function () {
    if (rows.length >= 10) return;
    rows.push({ name: (isAr ? "مؤشر " : "KPI ") + (rows.length + 1), actual: 85, target: 100, weight: 10, dir: "high", kind: "cum" });
    setPresetState(null);
    renderEditor(); render();
  });
  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-kpis-preset")); }); });
  els.btnSample.addEventListener("click", function () { applyPreset("growth"); });
  els.btnReset.addEventListener("click", function () { applyPreset("growth"); });

  els.btnCopy.addEventListener("click", function () {
    if (!lastData) return;
    var lines = [msg("summaryHeader") + " — " + lastData.title, "----------------------------------------", msg("kpiScoreTitle") + ": " + fDec(lastData.score, 1) + "%"].concat(
      lastData.scored.map(function (s) { return s.name + ": " + s.actual + " / " + s.target + " (" + fDec(s.attain, 1) + "%)"; })
    );
    var txt = lines.join("\n");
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
    var hdr = [msg("colName"), msg("colActual"), msg("colTarget"), msg("colWeight"), msg("colKind"), msg("colAttain"), msg("colPace"), msg("colStatus")];
    var body = lastData.scored.map(function (s) {
      var st = s.rag === "g" ? msg("stGreen") : (s.rag === "a" ? msg("stAmber") : msg("stRed"));
      var kd = s.kind === "cum" ? msg("kindCum") : msg("kindRate");
      return [s.name, String(s.actual), String(s.target), String(s.weight), kd, s.attain.toFixed(1) + "%", s.paceRatio.toFixed(1) + "%", st];
    });
    var csv = "\uFEFF" + [hdr].concat(body).map(function (r) {
      return r.map(function (c) { var v = String(c); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",");
    }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = "eyelysis-kpi-scorecard.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    showFb(msg("csvDoneMsg"));
  });

  els.btnPrint.addEventListener("click", function () { if (lastData) window.print(); });

  applyPreset("growth");
})();
