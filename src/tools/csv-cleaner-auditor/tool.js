(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var SAMPLES = {
    orders: [
      'Order_ID,Customer_Name,Email,City,Order_Total,Order_Date',
      'ORD-1001,  Sara   Al-Mansoor ,SARA@Example.COM,"Amman, Jordan",$125.50,2026-11-01',
      'ORD-1002,Omar Haddad,omar.h@shop.io,"Riyadh, KSA",$89.00,2026-11-02',
      'ORD-1001,  Sara   Al-Mansoor ,SARA@Example.COM,"Amman, Jordan",$125.50,2026-11-01',
      ',,,,,',
      'ORD-1003,Lina  Khoury,N/A,"Dubai, UAE",$240.00,2026-11-03',
      'ORD-1004, Tariq Naser ,TARIQ@mail.net,null,$54.25,2026-11-04',
      'ORD-1005,Noor   Saleh,noor@brand.co,"Cairo, Egypt",-,2026-11-05'
    ].join("\n"),
    leads: [
      'ID;Full_Name;Email;Country;Budget',
      'L-01;  أحمد   خالد ;AHMED@Company.com;الأردن;1,500',
      'L-02;منى سعيد;mona@agency.ae;الإمارات;N/A',
      'L-01;  أحمد   خالد ;AHMED@Company.com;الأردن;1,500',
      'L-03; كريم   ناصر ;KARIM@Tech.sa;السعودية;3,200',
      ';;;;',
      'L-04;سلمى حسن;null;مصر;950'
    ].join("\n")
  };

  var MISSING_TOKENS = { "n/a": 1, "na": 1, "null": 1, "none": 1, "nil": 1, "-": 1, "--": 1, "?": 1, "undefined": 1 };
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var NUM_RE = /^-?\d+(?:\.\d+)?$/;

  /* Quote-aware delimiter auto-detection (ignores commas/semicolons inside "...") */
  function stripQuotedSegments(line) {
    var out = "", inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') {
        if (inQ && i + 1 < line.length && line[i + 1] === '"') { i += 1; continue; }
        inQ = !inQ;
        continue;
      }
      if (!inQ) out += ch;
    }
    return out;
  }

  function detectDelimiter(text) {
    var firstLines = text.split(/\r?\n/).filter(function (l) { return l.trim().length > 0; }).slice(0, 5);
    var sample = firstLines.map(stripQuotedSegments).join("\n");
    var cands = [",", ";", "\t", "|"];
    var best = ",", bestScore = -1;
    cands.forEach(function (d) {
      var count = sample.split(d).length - 1;
      if (count > bestScore) { bestScore = count; best = d; }
    });
    return best;
  }

  /* RFC 4180 Stateful CSV Parser */
  function parseCsv(text, delimiter) {
    var rows = [];
    var row = [];
    var cell = "";
    var inQuotes = false;
    var i = 0, len = text.length;
    if (len > 0 && text.charCodeAt(0) === 0xFEFF) i = 1;

    while (i < len) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < len && text[i + 1] === '"') { cell += '"'; i += 2; continue; }
          inQuotes = false; i += 1; continue;
        }
        cell += ch; i += 1; continue;
      }
      if (ch === '"' && cell.length === 0) { inQuotes = true; i += 1; continue; }
      if (ch === delimiter) { row.push(cell); cell = ""; i += 1; continue; }
      if (ch === "\r" || ch === "\n") {
        row.push(cell); rows.push(row); row = []; cell = "";
        if (ch === "\r" && i + 1 < len && text[i + 1] === "\n") i += 2;
        else i += 1;
        continue;
      }
      cell += ch; i += 1;
    }
    if (cell.length > 0 || row.length > 0) {
      row.push(cell); rows.push(row);
    }
    return rows;
  }

  function csvEscape(cell, delim) {
    var s = String(cell == null ? "" : cell);
    if (s.indexOf(delim) !== -1 || /[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function inferColType(values) {
    var nonEmpty = values.filter(function (v) { return v !== ""; });
    if (!nonEmpty.length) return msg("typeEmpty");
    var nNum = 0, nEmail = 0, nDate = 0;
    nonEmpty.forEach(function (v) {
      var stripped = v.replace(/[$€£,]/g, "");
      if (NUM_RE.test(stripped)) nNum += 1;
      if (EMAIL_RE.test(v)) nEmail += 1;
      if (DATE_RE.test(v)) nDate += 1;
    });
    var thr = nonEmpty.length * 0.8;
    if (nEmail >= thr) return msg("typeEmail");
    if (nDate >= thr) return msg("typeDate");
    if (nNum >= thr) return msg("typeNumber");
    return msg("typeText");
  }

  var app = document.getElementById("csvc-app");
  if (!app) return;

  var els = {
    dropArea: document.getElementById("csvc-drop-area"),
    raw: document.getElementById("csvc-raw"),
    file: document.getElementById("csvc-file"),
    uploadBtn: document.getElementById("csvc-upload-btn"),
    delim: document.getElementById("csvc-delim"),
    dedupeCol: document.getElementById("csvc-dedupe-col"),
    dedupeStrat: document.getElementById("csvc-dedupe-strat"),
    nullFill: document.getElementById("csvc-null-fill"),
    optHeader: document.getElementById("csvc-opt-header"),
    optTrim: document.getElementById("csvc-opt-trim"),
    optCollapse: document.getElementById("csvc-opt-collapse"),
    optEmpty: document.getElementById("csvc-opt-empty"),
    optDedupe: document.getElementById("csvc-opt-dedupe"),
    optNulls: document.getElementById("csvc-opt-nulls"),
    optEmail: document.getElementById("csvc-opt-email"),
    optCurr: document.getElementById("csvc-opt-curr"),
    alert: document.getElementById("csvc-alert"),
    stOrig: document.getElementById("csvc-st-orig"),
    stClean: document.getElementById("csvc-st-clean"),
    stRem: document.getElementById("csvc-st-rem"),
    stFixed: document.getElementById("csvc-st-fixed"),
    stHealth: document.getElementById("csvc-st-health"),
    auditBody: document.getElementById("csvc-audit-body"),
    prevHead: document.getElementById("csvc-prev-head"),
    prevBody: document.getElementById("csvc-prev-body"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-csvc-preset]")),
    btnSample: document.getElementById("csvc-load-sample"),
    btnClear: document.getElementById("csvc-clear"),
    btnDlCsv: document.getElementById("csvc-dl-csv"),
    btnDlJson: document.getElementById("csvc-dl-json"),
    btnDlAudit: document.getElementById("csvc-dl-audit"),
    btnCopy: document.getElementById("csvc-copy-csv"),
    feedback: document.getElementById("csvc-feedback")
  };

  var lastClean = null;
  var fbTimer = null;
  var debounceTimer = null;

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function showFb(t) {
    els.feedback.textContent = t;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }
  function showAlert(t) {
    if (!t) { els.alert.hidden = true; els.alert.textContent = ""; return; }
    els.alert.hidden = false;
    els.alert.textContent = t;
  }
  function setDisabled(dis) {
    [els.btnDlCsv, els.btnDlJson, els.btnDlAudit, els.btnCopy].forEach(function (b) { if (b) b.disabled = dis; });
  }

  function appendEmptyRow(tbody, colspan) {
    var tr = document.createElement("tr");
    var td = document.createElement("td");
    td.setAttribute("colspan", String(colspan));
    td.className = "csvc-empty-td";
    td.textContent = msg("emptyState");
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  function updateDedupeDropdown(headers) {
    var prevVal = els.dedupeCol.value;
    clear(els.dedupeCol);
    var optAll = document.createElement("option");
    optAll.value = "__all__";
    optAll.textContent = msg("dedupeAll");
    els.dedupeCol.appendChild(optAll);
    headers.forEach(function (h, idx) {
      var o = document.createElement("option");
      o.value = String(idx);
      o.textContent = h;
      els.dedupeCol.appendChild(o);
    });
    if (prevVal === "__all__" || (Number(prevVal) >= 0 && Number(prevVal) < headers.length)) {
      els.dedupeCol.value = prevVal;
    } else {
      els.dedupeCol.value = "__all__";
    }
  }

  function process() {
    var rawText = els.raw.value || "";
    if (!rawText.trim()) {
      lastClean = null;
      setDisabled(true);
      [els.stOrig, els.stClean, els.stRem, els.stFixed].forEach(function (e) { e.textContent = "0"; });
      els.stHealth.textContent = "0%";
      clear(els.auditBody); clear(els.prevHead); clear(els.prevBody);
      appendEmptyRow(els.auditBody, 6);
      appendEmptyRow(els.prevBody, 1);
      return;
    }

    var rawDelim = els.delim.value;
    var delim = rawDelim === "auto" ? detectDelimiter(rawText) : (rawDelim === "tab" ? "\t" : rawDelim);
    var matrix = parseCsv(rawText, delim);
    if (!matrix.length) return;

    var maxCols = matrix.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    var hasHeader = els.optHeader.checked;
    var headers = hasHeader
      ? matrix[0].map(function (h, i) { var t = h.trim(); return t || ("Col_" + (i + 1)); })
      : Array.from({ length: maxCols }, function (_, i) { return "Col_" + (i + 1); });
    while (headers.length < maxCols) headers.push("Col_" + (headers.length + 1));

    updateDedupeDropdown(headers);

    var dataRows = hasHeader ? matrix.slice(1) : matrix.slice(0);
    var origCount = dataRows.length;
    var fixedCells = 0, removedCount = 0;
    var nullFill = els.nullFill.value || "";
    var doTrim = els.optTrim.checked, doCollapse = els.optCollapse.checked;
    var doEmpty = els.optEmpty.checked, doDedupe = els.optDedupe.checked;
    var doNulls = els.optNulls.checked, doEmail = els.optEmail.checked, doCurr = els.optCurr.checked;
    var dedupeKey = els.dedupeCol.value;
    var keepLast = els.dedupeStrat && els.dedupeStrat.value === "last";

    var normalized = [];
    dataRows.forEach(function (row) {
      var norm = [];
      for (var c = 0; c < maxCols; c++) {
        var origVal = c < row.length ? row[c] : "";
        var v = origVal;
        if (doTrim) v = v.trim();
        if (doCollapse) v = v.replace(/[ \t]{2,}/g, " ");
        if (doNulls && MISSING_TOKENS[v.toLowerCase()]) v = nullFill;
        if (doEmail && EMAIL_RE.test(v)) v = v.toLowerCase();
        if (doCurr && /^[$€£]?\s*-?\d[\d,]*(?:\.\d+)?$/.test(v)) {
          v = v.replace(/[$€£,\s]/g, "");
        }
        if (v !== origVal) fixedCells += 1;
        norm.push(v);
      }

      var isEmptyRow = norm.every(function (cell) { return cell === "" || cell === nullFill; });
      if (doEmpty && isEmptyRow) { removedCount += 1; return; }
      normalized.push(norm);
    });

    var cleaned = [];
    if (doDedupe) {
      var seen = Object.create(null);
      if (keepLast) {
        var keptRev = [];
        for (var idxR = normalized.length - 1; idxR >= 0; idxR--) {
          var rowR = normalized[idxR];
          var keyR = dedupeKey === "__all__" ? rowR.join("\x1F") : (rowR[Number(dedupeKey)] || "").toLowerCase();
          if (keyR !== "" && seen[keyR]) { removedCount += 1; continue; }
          if (keyR !== "") seen[keyR] = 1;
          keptRev.push(rowR);
        }
        cleaned = keptRev.reverse();
      } else {
        normalized.forEach(function (rowF) {
          var keyF = dedupeKey === "__all__" ? rowF.join("\x1F") : (rowF[Number(dedupeKey)] || "").toLowerCase();
          if (keyF !== "" && seen[keyF]) { removedCount += 1; return; }
          if (keyF !== "") seen[keyF] = 1;
          cleaned.push(rowF);
        });
      }
    } else {
      cleaned = normalized;
    }

    var totalCells = cleaned.length * maxCols;
    var totalFilled = 0;
    var colAudit = headers.map(function (name, idx) {
      var vals = cleaned.map(function (r) { return r[idx]; });
      var filled = vals.filter(function (v) { return v !== ""; }).length;
      var missing = cleaned.length - filled;
      var uniq = Object.keys(vals.reduce(function (acc, v) { if (v !== "") acc[v] = 1; return acc; }, Object.create(null))).length;
      var pct = cleaned.length > 0 ? (filled / cleaned.length) * 100 : 0;
      totalFilled += filled;
      return { name: name, type: inferColType(vals), filled: filled, missing: missing, missingPct: cleaned.length > 0 ? (missing / cleaned.length) * 100 : 0, unique: uniq, score: pct };
    });

    var healthPct = totalCells > 0 ? (totalFilled / totalCells) * 100 : 0;

    els.stOrig.textContent = origCount.toLocaleString("en-US");
    els.stClean.textContent = cleaned.length.toLocaleString("en-US");
    els.stRem.textContent = removedCount.toLocaleString("en-US");
    els.stFixed.textContent = fixedCells.toLocaleString("en-US");
    els.stHealth.textContent = healthPct.toFixed(1) + "%";

    clear(els.auditBody);
    colAudit.forEach(function (ca) {
      var tr = document.createElement("tr");
      [ca.name, ca.type, String(ca.filled), ca.missing + " (" + ca.missingPct.toFixed(1) + "%)", String(ca.unique), ca.score.toFixed(1) + "%"].forEach(function (txt, idx) {
        var td = document.createElement("td");
        if (idx >= 2) td.setAttribute("dir", "ltr");
        td.textContent = txt;
        tr.appendChild(td);
      });
      els.auditBody.appendChild(tr);
    });

    clear(els.prevHead); clear(els.prevBody);
    var htr = document.createElement("tr");
    headers.forEach(function (h) {
      var th = document.createElement("th"); th.setAttribute("scope", "col"); th.textContent = h;
      htr.appendChild(th);
    });
    els.prevHead.appendChild(htr);

    if (!cleaned.length) {
      appendEmptyRow(els.prevBody, headers.length);
    } else {
      cleaned.slice(0, 50).forEach(function (r) {
        var tr = document.createElement("tr");
        r.forEach(function (cell) {
          var td = document.createElement("td"); td.textContent = cell;
          tr.appendChild(td);
        });
        els.prevBody.appendChild(tr);
      });
    }

    lastClean = { headers: headers, rows: cleaned, audit: colAudit, delim: "," };
    setDisabled(cleaned.length === 0);
  }

  function scheduleProcess() {
    if (debounceTimer) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(process, 180);
  }

  function buildCsvString(headers, rows) {
    var all = [headers].concat(rows);
    return all.map(function (r) {
      return r.map(function (c) { return csvEscape(c, ","); }).join(",");
    }).join("\r\n");
  }

  function downloadBlob(content, mime, filename, feedbackKey) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg(feedbackKey));
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-csvc-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function loadPreset(key) {
    showAlert("");
    els.raw.value = SAMPLES[key] || SAMPLES.orders;
    els.delim.value = "auto";
    els.dedupeCol.value = "__all__";
    if (els.dedupeStrat) els.dedupeStrat.value = "first";
    setPresetState(key);
    process();
  }

  function readUploadedFile(f) {
    if (!f) return;
    if (f.size <= 0) { showAlert(msg("errFileEmpty")); return; }
    if (f.size > 15 * 1024 * 1024) { showAlert(msg("errFileLarge")); return; }
    showAlert("");
    var reader = new FileReader();
    reader.onload = function () {
      els.raw.value = String(reader.result || "");
      setPresetState(null);
      process();
    };
    reader.onerror = function () { showAlert(msg("errFileEmpty")); };
    reader.readAsText(f, "utf-8");
  }

  els.uploadBtn.addEventListener("click", function () { els.file.click(); });
  els.file.addEventListener("change", function () {
    var f = els.file.files && els.file.files[0];
    els.file.value = "";
    readUploadedFile(f);
  });

  if (els.dropArea) {
    els.dropArea.addEventListener("dragover", function (e) { e.preventDefault(); els.dropArea.classList.add("is-dragover"); });
    els.dropArea.addEventListener("dragleave", function () { els.dropArea.classList.remove("is-dragover"); });
    els.dropArea.addEventListener("drop", function (e) {
      e.preventDefault();
      els.dropArea.classList.remove("is-dragover");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        readUploadedFile(e.dataTransfer.files[0]);
      }
    });
  }

  els.raw.addEventListener("input", function () { setPresetState(null); scheduleProcess(); });
  els.raw.addEventListener("change", process);

  [els.delim, els.dedupeCol, els.dedupeStrat, els.nullFill, els.optHeader, els.optTrim, els.optCollapse, els.optEmpty, els.optDedupe, els.optNulls, els.optEmail, els.optCurr].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", process);
    el.addEventListener("change", process);
  });

  els.presets.forEach(function (b) { b.addEventListener("click", function () { loadPreset(b.getAttribute("data-csvc-preset")); }); });
  els.btnSample.addEventListener("click", function () { loadPreset("orders"); });
  els.btnClear.addEventListener("click", function () { showAlert(""); els.raw.value = ""; setPresetState(null); process(); });

  els.btnDlCsv.addEventListener("click", function () {
    if (!lastClean) return;
    downloadBlob("\uFEFF" + buildCsvString(lastClean.headers, lastClean.rows), "text/csv;charset=utf-8;", "eyelysis-cleaned-data.csv", "fbDlCsv");
  });
  els.btnDlJson.addEventListener("click", function () {
    if (!lastClean) return;
    var arr = lastClean.rows.map(function (r) {
      var o = {}; lastClean.headers.forEach(function (h, i) { o[h] = r[i]; }); return o;
    });
    downloadBlob(JSON.stringify(arr, null, 2), "application/json;charset=utf-8;", "eyelysis-cleaned-data.json", "fbDlJson");
  });
  els.btnDlAudit.addEventListener("click", function () {
    if (!lastClean) return;
    var ah = [msg("colName"), msg("colType"), msg("colFilled"), msg("colMissing"), msg("colUnique"), msg("colScore")];
    var ar = lastClean.audit.map(function (c) { return [c.name, c.type, String(c.filled), String(c.missing), String(c.unique), c.score.toFixed(1) + "%"]; });
    downloadBlob("\uFEFF" + buildCsvString(ah, ar), "text/csv;charset=utf-8;", "eyelysis-csv-quality-audit.csv", "fbDlAudit");
  });
  els.btnCopy.addEventListener("click", function () {
    if (!lastClean) return;
    var txt = buildCsvString(lastClean.headers, lastClean.rows);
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
  });

  loadPreset("orders");
})();
