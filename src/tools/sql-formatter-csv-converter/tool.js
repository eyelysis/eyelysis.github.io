(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var SAMPLE_SQL = "with monthly_roas as (select c.campaign_id, c.channel, sum(o.net_revenue) as revenue, sum(c.ad_spend) as spend from campaigns c inner join orders o on o.campaign_id = c.campaign_id where o.order_date >= '2026-01-01' and o.status in ('delivered', 'completed') group by c.campaign_id, c.channel) select channel, count(campaign_id) as campaigns, round(sum(revenue) / nullif(sum(spend), 0), 2) as blended_roas from monthly_roas group by channel having sum(spend) > 500 order by blended_roas desc limit 20;";

  var SAMPLE_CSV = [
    'order_id,customer_name,country,is_paid,amount,order_date',
    '1001,Sara Al-Mansoor,Jordan,true,125.50,2026-11-01',
    '1002,Omar O\'Connor,Saudi Arabia,true,89.00,2026-11-02',
    '1003,Lina Khoury,UAE,false,240.00,2026-11-03',
    '1004,Tariq Naser,,true,54.25,2026-11-04'
  ].join("\n");

  var SQL_KEYWORDS = {
    "SELECT":1,"FROM":1,"WHERE":1,"INNER":1,"LEFT":1,"RIGHT":1,"FULL":1,"OUTER":1,"CROSS":1,"JOIN":1,"ON":1,
    "GROUP":1,"BY":1,"HAVING":1,"ORDER":1,"LIMIT":1,"OFFSET":1,"UNION":1,"ALL":1,"DISTINCT":1,"AS":1,"AND":1,"OR":1,
    "NOT":1,"IN":1,"IS":1,"NULL":1,"WITH":1,"CASE":1,"WHEN":1,"THEN":1,"ELSE":1,"END":1,"INSERT":1,"INTO":1,
    "VALUES":1,"UPDATE":1,"SET":1,"DELETE":1,"CREATE":1,"TABLE":1,"DESC":1,"ASC":1,"BETWEEN":1,"LIKE":1,"EXISTS":1
  };

  var SQL_FUNCTIONS = {
    "SUM":1,"COUNT":1,"AVG":1,"MIN":1,"MAX":1,"ROUND":1,"NULLIF":1,"COALESCE":1,"CAST":1,"CONVERT":1,
    "CONCAT":1,"LOWER":1,"UPPER":1,"TRIM":1,"SUBSTRING":1,"DATE_TRUNC":1,"EXTRACT":1,"NOW":1,"ABS":1,"FLOOR":1,"CEIL":1,"IFNULL":1
  };

  var NEWLINE_CLAUSES = [
    "LEFT OUTER JOIN", "RIGHT OUTER JOIN", "FULL OUTER JOIN", "INNER JOIN", "LEFT JOIN",
    "RIGHT JOIN", "FULL JOIN", "CROSS JOIN", "GROUP BY", "ORDER BY", "UNION ALL",
    "INSERT INTO", "CREATE TABLE", "SELECT", "FROM", "WHERE", "HAVING", "LIMIT",
    "OFFSET", "UNION", "VALUES", "UPDATE", "SET", "DELETE", "WITH", "JOIN"
  ];

  function tokenizeSql(sql) {
    var tokens = [];
    var i = 0, n = sql.length;
    while (i < n) {
      var ch = sql[i];
      if (/\s/.test(ch)) { i += 1; continue; }
      if (ch === "-" && i + 1 < n && sql[i + 1] === "-") {
        var e = sql.indexOf("\n", i);
        if (e === -1) e = n;
        tokens.push({ t: "comment", v: sql.slice(i, e) });
        i = e; continue;
      }
      if (ch === "/" && i + 1 < n && sql[i + 1] === "*") {
        var eb = sql.indexOf("*/", i + 2);
        eb = eb === -1 ? n : eb + 2;
        tokens.push({ t: "comment", v: sql.slice(i, eb) });
        i = eb; continue;
      }
      if (ch === "[") {
        var br = sql.indexOf("]", i + 1);
        br = br === -1 ? n : br + 1;
        tokens.push({ t: "quoted", v: sql.slice(i, br) });
        i = br; continue;
      }
      if (ch === "'" || ch === '"' || ch === "`") {
        var q = ch, j = i + 1;
        while (j < n) {
          if (sql[j] === q && j + 1 < n && sql[j + 1] === q) { j += 2; continue; }
          if (sql[j] === q) { j += 1; break; }
          j += 1;
        }
        tokens.push({ t: "quoted", v: sql.slice(i, j) });
        i = j; continue;
      }
      if (/[a-zA-Z_]/.test(ch)) {
        var w = i + 1;
        while (w < n && /[a-zA-Z0-9_$.]/.test(sql[w])) w += 1;
        var word = sql.slice(i, w);
        var up = word.toUpperCase();
        if (SQL_KEYWORDS[up]) tokens.push({ t: "kw", v: word, up: up });
        else if (SQL_FUNCTIONS[up]) tokens.push({ t: "fn", v: word, up: up });
        else tokens.push({ t: "ident", v: word, up: up });
        i = w; continue;
      }
      if (/[0-9]/.test(ch)) {
        var d = i + 1;
        while (d < n && /[0-9.]/.test(sql[d])) d += 1;
        tokens.push({ t: "num", v: sql.slice(i, d) });
        i = d; continue;
      }
      if ((ch === "<" || ch === ">" || ch === "!" || ch === ":") && i + 1 < n && /[=>:]/.test(sql[i + 1])) {
        tokens.push({ t: "op", v: sql.slice(i, i + 2) });
        i += 2; continue;
      }
      tokens.push({ t: "punc", v: ch });
      i += 1;
    }
    return tokens;
  }

  function formatSql(sql, caseMode, indentUnit, minify) {
    var rawTokens = tokenizeSql(sql);
    if (!rawTokens.length) return { text: "", stmts: 0 };

    var tokens = [];
    for (var i = 0; i < rawTokens.length; i++) {
      var cur = rawTokens[i];
      if (cur.t === "kw") {
        var w2 = i + 1 < rawTokens.length && rawTokens[i + 1].t === "kw" ? cur.up + " " + rawTokens[i + 1].up : "";
        var w3 = i + 2 < rawTokens.length && rawTokens[i + 1].t === "kw" && rawTokens[i + 2].t === "kw" ? w2 + " " + rawTokens[i + 2].up : "";
        if (w3 && NEWLINE_CLAUSES.indexOf(w3) !== -1) {
          tokens.push({ t: "kw", v: caseMode === "lower" ? w3.toLowerCase() : w3, up: w3 });
          i += 2; continue;
        }
        if (w2 && NEWLINE_CLAUSES.indexOf(w2) !== -1) {
          tokens.push({ t: "kw", v: caseMode === "lower" ? w2.toLowerCase() : w2, up: w2 });
          i += 1; continue;
        }
        tokens.push({ t: "kw", v: caseMode === "lower" ? cur.up.toLowerCase() : cur.up, up: cur.up });
      } else if (cur.t === "fn") {
        tokens.push({ t: "fn", v: caseMode === "lower" ? cur.up.toLowerCase() : cur.up, up: cur.up });
      } else {
        tokens.push(cur);
      }
    }

    var stmts = 1;
    if (minify) {
      var minOut = [];
      tokens.forEach(function (tk, idx) {
        if (tk.t === "comment") return;
        if (tk.v === ";") stmts += (idx < tokens.length - 1 ? 1 : 0);
        var prevTk = idx > 0 ? tokens[idx - 1] : null;
        var prevStr = minOut.length ? minOut[minOut.length - 1] : "";
        var noSpaceBefore = tk.v === "," || tk.v === ";" || tk.v === ")" || (tk.v === "(" && prevTk && (prevTk.t === "fn" || prevTk.t === "ident"));
        var noSpaceAfterPrev = prevStr === "(" || prevStr === "";
        if (!noSpaceBefore && !noSpaceAfterPrev) minOut.push(" ");
        minOut.push(tk.v);
      });
      return { text: minOut.join("").trim(), stmts: stmts };
    }

    var out = [];
    var parenStack = []; // tracks { isSubquery: bool, wasInSelect: bool }
    var subqueryDepth = 0;
    var inSelect = false;
    function pad(extra) { return new Array(Math.max(0, subqueryDepth + (extra || 0)) + 1).join(indentUnit); }

    tokens.forEach(function (tk, idx) {
      var prev = idx > 0 ? tokens[idx - 1] : null;
      var next = idx + 1 < tokens.length ? tokens[idx + 1] : null;

      if (tk.t === "comment") {
        out.push((out.length ? "\n" + pad() : "") + tk.v + "\n" + pad());
        return;
      }
      if (tk.v === ";") {
        out.push(";\n\n");
        inSelect = false;
        if (idx < tokens.length - 1) stmts += 1;
        return;
      }
      if (tk.v === "(") {
        var isSubq = Boolean(next && next.t === "kw" && (next.up === "SELECT" || next.up === "WITH"));
        var isFnCall = Boolean(prev && (prev.t === "fn" || (prev.t === "ident" && !isSubq)));
        parenStack.push({ isSubquery: isSubq, wasInSelect: inSelect });
        if (isSubq) {
          out.push(" (\n");
          subqueryDepth += 1;
          inSelect = false;
        } else {
          out.push(isFnCall ? "(" : " (");
        }
        return;
      }
      if (tk.v === ")") {
        var frame = parenStack.length ? parenStack.pop() : { isSubquery: false, wasInSelect: false };
        if (frame.isSubquery) {
          subqueryDepth = Math.max(0, subqueryDepth - 1);
          inSelect = frame.wasInSelect;
          out.push("\n" + pad() + ")");
        } else {
          out.push(")");
        }
        return;
      }
      if (tk.v === ",") {
        var insideFnParen = parenStack.some(function (f) { return !f.isSubquery; });
        if (inSelect && !insideFnParen) out.push(",\n" + pad(1));
        else out.push(", ");
        return;
      }
      if (tk.t === "kw" && NEWLINE_CLAUSES.indexOf(tk.up) !== -1) {
        inSelect = (tk.up === "SELECT");
        var lastS = out.length ? out[out.length - 1] : "";
        var prefix = lastS === "" ? "" : (lastS.endsWith("\n") ? pad() : "\n" + pad());
        out.push(prefix + tk.v + (inSelect ? "\n" + pad(1) : " "));
        return;
      }
      if (tk.t === "kw" && (tk.up === "AND" || tk.up === "OR")) {
        var insideFn = parenStack.some(function (f) { return !f.isSubquery; });
        if (!insideFn) {
          out.push("\n" + pad(1) + tk.v + " ");
          return;
        }
      }
      var last = out.length ? out[out.length - 1] : "";
      var needsSpace = last !== "" && !/[\s(]$/.test(last);
      out.push((needsSpace ? " " : "") + tk.v);
    });

    return { text: out.join("").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(), stmts: stmts };
  }

  /* Quote-aware delimiter auto-detection + RFC 4180 CSV parser for Tab 2 */
  function stripQuoted(line) {
    var out = "", inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') {
        if (inQ && i + 1 < line.length && line[i + 1] === '"') { i += 1; continue; }
        inQ = !inQ; continue;
      }
      if (!inQ) out += ch;
    }
    return out;
  }

  function detectCsvDelimiter(text) {
    var lines = text.split(/\r?\n/).filter(function (l) { return l.trim().length > 0; }).slice(0, 5);
    var sample = lines.map(stripQuoted).join("\n");
    var cands = [",", ";", "\t", "|"];
    var best = ",", bestScore = -1;
    cands.forEach(function (d) {
      var cnt = sample.split(d).length - 1;
      if (cnt > bestScore) { bestScore = cnt; best = d; }
    });
    return best;
  }

  function parseCsv(text) {
    var delim = detectCsvDelimiter(text);
    var rows = [], row = [], cell = "", inQ = false, i = 0, len = text.length;
    if (len > 0 && text.charCodeAt(0) === 0xFEFF) i = 1;
    while (i < len) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"') {
          if (i + 1 < len && text[i + 1] === '"') { cell += '"'; i += 2; continue; }
          inQ = false; i += 1; continue;
        }
        cell += ch; i += 1; continue;
      }
      if (ch === '"' && !cell.length) { inQ = true; i += 1; continue; }
      if (ch === delim) { row.push(cell); cell = ""; i += 1; continue; }
      if (ch === "\r" || ch === "\n") {
        row.push(cell); rows.push(row); row = []; cell = "";
        i += (ch === "\r" && i + 1 < len && text[i + 1] === "\n") ? 2 : 1;
        continue;
      }
      cell += ch; i += 1;
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ""; }); });
  }

  function quoteId(name, dialect) {
    var clean = String(name || "col").trim().replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, "_") || "col";
    if (dialect === "mysql") return "`" + clean + "`";
    if (dialect === "mssql") return "[" + clean + "]";
    return '"' + clean + '"';
  }

  function inferSqlType(values, dialect) {
    var nonEmpty = values.filter(function (v) { return v !== ""; });
    if (!nonEmpty.length) return "VARCHAR(255)";
    if (nonEmpty.every(function (v) { return /^(?:true|false)$/i.test(v); })) return dialect === "mssql" ? "BIT" : "BOOLEAN";
    if (nonEmpty.every(function (v) { return /^-?\d+$/.test(v); })) return "INTEGER";
    if (nonEmpty.every(function (v) { return /^-?\d+(?:\.\d+)?$/.test(v); })) return "DECIMAL(12,2)";
    if (nonEmpty.every(function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(v); })) return "DATE";
    return "VARCHAR(255)";
  }

  function sqlLiteral(val, type, useNull) {
    if (val === "") return useNull ? "NULL" : "''";
    if (type === "INTEGER" || type === "DECIMAL(12,2)") return /^-?\d+(?:\.\d+)?$/.test(val) ? val : "'" + val.replace(/'/g, "''") + "'";
    if (type === "BOOLEAN" || type === "BIT") {
      var low = val.toLowerCase();
      if (type === "BIT") return low === "true" ? "1" : "0";
      return low === "true" ? "TRUE" : "FALSE";
    }
    return "'" + val.replace(/'/g, "''") + "'";
  }

  function convertCsv(csvText, tableName, dialect, outFmt, incCreate, useBatch, useNull) {
    var matrix = parseCsv(csvText);
    if (matrix.length < 2) return { text: "", count: 0, tooFewRows: matrix.length > 0 };
    var headers = matrix[0].map(function (h, i) { return h.trim() || ("col_" + (i + 1)); });
    var rows = matrix.slice(1).map(function (r) {
      return headers.map(function (_, i) { return i < r.length ? r[i].trim() : ""; });
    });

    if (outFmt === "json") {
      var jsonArr = rows.map(function (r) {
        var obj = {};
        headers.forEach(function (h, i) {
          var v = r[i];
          if (v === "" && useNull) obj[h] = null;
          else if (/^-?\d+(?:\.\d+)?$/.test(v)) obj[h] = Number(v);
          else if (/^(?:true|false)$/i.test(v)) obj[h] = v.toLowerCase() === "true";
          else obj[h] = v;
        });
        return obj;
      });
      return { text: JSON.stringify(jsonArr, null, 2), count: rows.length, tooFewRows: false };
    }

    var types = headers.map(function (_, i) {
      return inferSqlType(rows.map(function (r) { return r[i]; }), dialect);
    });
    var qTable = quoteId(tableName || "imported_data", dialect);
    var qCols = headers.map(function (h) { return quoteId(h, dialect); });
    var chunks = [];

    if (incCreate) {
      var colDefs = headers.map(function (_, i) { return "  " + qCols[i] + " " + types[i]; }).join(",\n");
      chunks.push("CREATE TABLE " + qTable + " (\n" + colDefs + "\n);");
    }

    var batchSize = useBatch ? 50 : 1;
    for (var start = 0; start < rows.length; start += batchSize) {
      var slice = rows.slice(start, start + batchSize);
      var tuples = slice.map(function (r) {
        return "  (" + r.map(function (v, idx) { return sqlLiteral(v, types[idx], useNull); }).join(", ") + ")";
      });
      chunks.push("INSERT INTO " + qTable + " (" + qCols.join(", ") + ") VALUES\n" + tuples.join(",\n") + ";");
    }
    return { text: chunks.join("\n\n"), count: rows.length, tooFewRows: false };
  }

  var app = document.getElementById("sqlx-app");
  if (!app) return;

  var activeTab = "format";
  var formatMode = "beautify";
  var fbTimer = null;

  var els = {
    alert: document.getElementById("sqlx-alert"),
    tabs: Array.prototype.slice.call(document.querySelectorAll("[data-sqlx-tab]")),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-sqlx-preset]")),
    panels: {
      format: document.getElementById("sqlx-panel-format"),
      csvsql: document.getElementById("sqlx-panel-csvsql")
    },
    sqlIn: document.getElementById("sqlx-sql-in"),
    sqlOut: document.getElementById("sqlx-sql-out"),
    caseSel: document.getElementById("sqlx-case"),
    indentSel: document.getElementById("sqlx-indent"),
    btnBeautify: document.getElementById("sqlx-do-beautify"),
    btnMinify: document.getElementById("sqlx-do-minify"),

    tableField: document.getElementById("sqlx-table-field"),
    dialectField: document.getElementById("sqlx-dialect-field"),
    createWrap: document.getElementById("sqlx-create-wrap"),
    batchWrap: document.getElementById("sqlx-batch-wrap"),
    table: document.getElementById("sqlx-table"),
    dialect: document.getElementById("sqlx-dialect"),
    outFmt: document.getElementById("sqlx-outfmt"),
    optCreate: document.getElementById("sqlx-opt-create"),
    optBatch: document.getElementById("sqlx-opt-batch"),
    optNull: document.getElementById("sqlx-opt-null"),
    csvIn: document.getElementById("sqlx-csv-in"),
    csvUploadBtn: document.getElementById("sqlx-csv-upload"),
    csvFile: document.getElementById("sqlx-csv-file"),
    convOut: document.getElementById("sqlx-conv-out"),

    stStmts: document.getElementById("sqlx-st-stmts"),
    stLines: document.getElementById("sqlx-st-lines"),
    stChars: document.getElementById("sqlx-st-chars"),
    btnSample: document.getElementById("sqlx-load-sample"),
    btnClear: document.getElementById("sqlx-clear"),
    btnCopy: document.getElementById("sqlx-copy"),
    btnDownload: document.getElementById("sqlx-download"),
    feedback: document.getElementById("sqlx-feedback")
  };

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

  function syncSqlOnlyVisibility() {
    var isJson = els.outFmt && els.outFmt.value === "json";
    if (els.tableField) els.tableField.hidden = isJson;
    if (els.dialectField) els.dialectField.hidden = isJson;
    if (els.createWrap) els.createWrap.hidden = isJson;
    if (els.batchWrap) els.batchWrap.hidden = isJson;
  }

  function syncFormatModeButtons() {
    var isB = formatMode === "beautify";
    els.btnBeautify.classList.toggle("is-active", isB);
    els.btnBeautify.setAttribute("aria-pressed", isB ? "true" : "false");
    els.btnMinify.classList.toggle("is-active", !isB);
    els.btnMinify.setAttribute("aria-pressed", !isB ? "true" : "false");
  }

  function updateStats(text, count) {
    var empty = !text;
    els.btnCopy.disabled = empty;
    els.btnDownload.disabled = empty;
    els.stStmts.textContent = String(count || 0);
    els.stLines.textContent = text ? String(text.split("\n").length) : "0";
    els.stChars.textContent = text ? text.length.toLocaleString("en-US") : "0";
  }

  function render() {
    showAlert("");
    syncSqlOnlyVisibility();
    syncFormatModeButtons();
    if (activeTab === "format") {
      var raw = els.sqlIn.value || "";
      if (!raw.trim()) { els.sqlOut.value = ""; updateStats("", 0); return; }
      var ind = els.indentSel.value === "tab" ? "\t" : (els.indentSel.value === "4" ? "    " : "  ");
      var res = formatSql(raw, els.caseSel.value, ind, formatMode === "minify");
      els.sqlOut.value = res.text;
      updateStats(res.text, res.stmts);
    } else {
      var csv = els.csvIn.value || "";
      if (!csv.trim()) { els.convOut.value = ""; updateStats("", 0); return; }
      var cRes = convertCsv(csv, els.table.value, els.dialect.value, els.outFmt.value, els.optCreate.checked, els.optBatch.checked, els.optNull.checked);
      if (cRes.tooFewRows) {
        showAlert(msg("errCsvRows"));
      }
      els.convOut.value = cRes.text;
      updateStats(cRes.text, cRes.count);
    }
  }

  function switchTab(tab) {
    activeTab = tab;
    els.tabs.forEach(function (b) {
      var act = b.getAttribute("data-sqlx-tab") === tab;
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    Object.keys(els.panels).forEach(function (k) { els.panels[k].hidden = (k !== tab); });
    render();
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-sqlx-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    setPresetState(key);
    if (key === "csv") {
      els.csvIn.value = SAMPLE_CSV;
      els.table.value = "ecommerce_orders";
      els.outFmt.value = "sql";
      switchTab("csvsql");
    } else {
      els.sqlIn.value = SAMPLE_SQL;
      formatMode = "beautify";
      switchTab("format");
    }
  }

  function getActiveOutput() { return activeTab === "format" ? els.sqlOut.value : els.convOut.value; }

  els.tabs.forEach(function (b, idx) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-sqlx-tab")); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        var dir = e.key === "ArrowRight" ? 1 : -1;
        var next = (idx + dir + els.tabs.length) % els.tabs.length;
        els.tabs[next].focus();
        switchTab(els.tabs[next].getAttribute("data-sqlx-tab"));
      }
    });
  });

  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-sqlx-preset")); }); });
  els.btnBeautify.addEventListener("click", function () { formatMode = "beautify"; render(); });
  els.btnMinify.addEventListener("click", function () { formatMode = "minify"; render(); });

  if (els.csvUploadBtn && els.csvFile) {
    els.csvUploadBtn.addEventListener("click", function () { els.csvFile.click(); });
    els.csvFile.addEventListener("change", function () {
      var f = els.csvFile.files && els.csvFile.files[0];
      els.csvFile.value = "";
      if (!f) return;
      if (f.size <= 0) { showAlert(msg("errFileEmpty")); return; }
      if (f.size > 15 * 1024 * 1024) { showAlert(msg("errFileLarge")); return; }
      var reader = new FileReader();
      reader.onload = function () {
        els.csvIn.value = String(reader.result || "");
        setPresetState(null);
        render();
      };
      reader.onerror = function () { showAlert(msg("errFileEmpty")); };
      reader.readAsText(f, "utf-8");
    });
  }

  [els.sqlIn, els.caseSel, els.indentSel, els.csvIn, els.table, els.dialect, els.outFmt, els.optCreate, els.optBatch, els.optNull].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", render);
    el.addEventListener("change", render);
  });

  els.btnSample.addEventListener("click", function () { applyPreset(activeTab === "csvsql" ? "csv" : "sql"); });
  els.btnClear.addEventListener("click", function () {
    if (activeTab === "format") els.sqlIn.value = "";
    else els.csvIn.value = "";
    setPresetState(null);
    render();
  });

  els.btnCopy.addEventListener("click", function () {
    var txt = getActiveOutput();
    if (!txt) return;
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

  els.btnDownload.addEventListener("click", function () {
    var txt = getActiveOutput();
    if (!txt) return;
    var isJson = (activeTab === "csvsql" && els.outFmt.value === "json");
    var blob = new Blob([txt], { type: isJson ? "application/json;charset=utf-8;" : "text/sql;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = isJson ? "eyelysis-data.json" : (activeTab === "format" ? "eyelysis-formatted-query.sql" : "eyelysis-import-script.sql");
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg("fbDownloaded"));
  });

  els.sqlIn.value = SAMPLE_SQL;
  els.csvIn.value = SAMPLE_CSV;
  render();
})();
