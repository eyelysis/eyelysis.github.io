(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  var isAr = (window.EYELYSIS_LANG === "ar");
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var PRESETS = {
    reel: {
      wpm: 135, pause: 3, fps: "30",
      text: "Stop losing hours formatting messy spreadsheets and resizing graphics one slide at a time. Eyelysis brings twenty free analytics and design utilities directly inside your browser—with zero logins, zero watermarks, and complete local privacy. Calculate true ad profit, check color contrast, slice seamless carousels, and export crisp vector charts in seconds. Visit eyelysis.com today and upgrade your workflow."
    },
    explainer: {
      wpm: 135, pause: 5, fps: "24",
      text: "Modern marketing and design teams juggle dozens of scattered tabs just to ship one campaign. Financial numbers live in bloated spreadsheets, brand colors fail mobile contrast tests, and client images slow down landing pages. Eyelysis unites analytical precision with visual clarity in a single lightweight workspace. Every calculator, data cleaner, pre-press guide, and chart studio executes completely inside your browser so confidential client data never touches a remote server. Whether you are modeling break-even ROAS, validating an A/B test, slicing a five-slide carousel, or preparing 300 DPI print specs, Eyelysis delivers boardroom-ready exports in one click. Start exploring all twenty bilingual tools free at eyelysis.com."
    },
    arabic: {
      wpm: 115, pause: 3.5, fps: "30",
      text: "هل تقضي ساعات طويلة بين جداول البيانات وبرامج التصميم لإنجاز حملة تسويقية واحدة؟ منصة Eyelysis تجمع لك عشرين أداة احترافية مجانية لتحليل البيانات والتصميم الجرافيكي مباشرة داخل متصفحك، دون تسجيل حساب ودون رفع ملفاتك لأي خادم. احسب ربحية إعلاناتك بدقة، وافحص تباين ألوان هويتك، وصدّر رسوماً بيانية فائقة الوضوح بضغطة زر واحدة."
    }
  };

  function pad2(n) { return String(Math.floor(Math.max(0, n))).padStart(2, "0"); }

  function nominalFps(fps) { return Math.round(fps); }

  function framesToTimecode(totalFrames, fps) {
    var base = nominalFps(fps);
    var sign = totalFrames < 0 ? "-" : "";
    var f = Math.round(Math.abs(totalFrames));
    var frames = f % base;
    var totalSec = Math.floor(f / base);
    var sec = totalSec % 60;
    var totalMin = Math.floor(totalSec / 60);
    var min = totalMin % 60;
    var hrs = Math.floor(totalMin / 60);
    return sign + pad2(hrs) + ":" + pad2(min) + ":" + pad2(sec) + ":" + pad2(frames);
  }

  function parseTimecode(str, fps) {
    var base = nominalFps(fps);
    var m = String(str || "").trim().match(/^(\d{1,2}):(\d{1,2}):(\d{1,2}):(\d{1,2})$/);
    if (!m) return NaN;
    var h = Number(m[1]), mn = Number(m[2]), s = Number(m[3]), f = Number(m[4]);
    if (mn >= 60 || s >= 60 || f >= base) return NaN;
    return (((h * 60 + mn) * 60) + s) * base + f;
  }

  function countSpokenWords(text) {
    var trimmed = String(text || "").trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).filter(function (tok) {
      return /[A-Za-z0-9\u0600-\u06FF\u0750-\u077F]/.test(tok);
    }).length;
  }

  function formatDuration(sec) {
    var mins = Math.floor(sec / 60);
    var rem = sec - mins * 60;
    return pad2(mins) + ":" + (rem < 10 ? "0" : "") + rem.toFixed(1);
  }

  var app = document.getElementById("mfps-app");
  if (!app) return;

  var activeTab = "script";
  var lastExport = null;
  var fbTimer = null;

  var els = {
    alert: document.getElementById("mfps-alert"),
    printMeta: document.getElementById("mfps-print-meta"),
    printInputs: document.getElementById("mfps-print-inputs"),
    forms: [document.getElementById("mfps-form-script"), document.getElementById("mfps-form-tc")],
    tabs: Array.prototype.slice.call(document.querySelectorAll("[data-mfps-tab]")),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-mfps-preset]")),
    panels: {
      script: document.getElementById("mfps-panel-script"),
      tc: document.getElementById("mfps-panel-tc")
    },
    script: document.getElementById("mfps-script"),
    pace: document.getElementById("mfps-pace"),
    wpm: document.getElementById("mfps-wpm"),
    pause: document.getElementById("mfps-pause"),
    fps: document.getElementById("mfps-fps"),
    outDur: document.getElementById("mfps-out-dur"),
    outSpeakSub: document.getElementById("mfps-out-speak-sub"),
    outWords: document.getElementById("mfps-out-words"),
    outChars: document.getElementById("mfps-out-chars"),
    outFrames: document.getElementById("mfps-out-frames"),
    outFpsSub: document.getElementById("mfps-out-fps-sub"),
    outTc: document.getElementById("mfps-out-tc"),
    b30: document.getElementById("mfps-b-30"),
    b60: document.getElementById("mfps-b-60"),
    b90: document.getElementById("mfps-b-90"),
    fpsBody: document.getElementById("mfps-fps-body"),

    tcFps: document.getElementById("mfps-tc-fps"),
    framesIn: document.getElementById("mfps-frames-in"),
    tcA: document.getElementById("mfps-tc-a"),
    tcB: document.getElementById("mfps-tc-b"),
    tcOp: document.getElementById("mfps-tc-op"),
    outF2tc: document.getElementById("mfps-out-f2tc"),
    outF2sec: document.getElementById("mfps-out-f2sec"),
    outTcMath: document.getElementById("mfps-out-tcmath"),
    outTcMathF: document.getElementById("mfps-out-tcmath-f"),

    btnSample: document.getElementById("mfps-load-sample"),
    btnReset: document.getElementById("mfps-reset"),
    btnCopy: document.getElementById("mfps-copy"),
    btnCsv: document.getElementById("mfps-csv"),
    btnPrint: document.getElementById("mfps-print"),
    feedback: document.getElementById("mfps-feedback")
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

  function renderScript() {
    var raw = els.script.value || "";
    var words = countSpokenWords(raw);
    var chars = raw.replace(/\s+/g, "").length;
    var wpm = els.wpm.value.trim() === "" ? NaN : Number(els.wpm.value);
    var pause = els.pause.value.trim() === "" ? 0 : Number(els.pause.value);
    var fps = Number(els.fps.value) || 30;

    if (!Number.isFinite(wpm) || wpm < 40 || wpm > 300 || !Number.isFinite(pause) || pause < 0) {
      var na = msg("naValue", "—");
      showAlert(msg("errScript")); setDisabled(true); lastExport = null;
      [els.outDur, els.outWords, els.outFrames, els.outTc, els.b30, els.b60, els.b90].forEach(function (e) { if (e) e.textContent = na; });
      els.outSpeakSub.textContent = na;
      els.outChars.textContent = msg("kpiCharsSub") + ": " + na;
      clear(els.fpsBody);
      if (els.printInputs) els.printInputs.textContent = "";
      return;
    }
    showAlert(""); setDisabled(false);

    var speakSec = words > 0 ? (words / wpm) * 60 : 0;
    var totalSec = speakSec + pause;
    var totalFrames = Math.round(totalSec * fps);
    var tc = framesToTimecode(totalFrames, fps);

    els.outDur.textContent = formatDuration(totalSec);
    els.outSpeakSub.textContent = speakSec.toFixed(1) + msg("secUnit") + " + " + pause.toFixed(1) + msg("secUnit");
    els.outWords.textContent = words.toLocaleString("en-US");
    els.outChars.textContent = msg("kpiCharsSub") + ": " + chars.toLocaleString("en-US");
    els.outFrames.textContent = totalFrames.toLocaleString("en-US");
    els.outFpsSub.textContent = fps + " FPS";
    els.outTc.textContent = tc;

    // Reverse Word Budget for 30s / 60s / 90s
    function budgetWords(targetSec) {
      var avail = Math.max(0, targetSec - pause);
      return Math.round((avail / 60) * wpm) + " " + msg("wordsUnit");
    }
    if (els.b30) els.b30.textContent = budgetWords(30);
    if (els.b60) els.b60.textContent = budgetWords(60);
    if (els.b90) els.b90.textContent = budgetWords(90);

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputsScript")
        .replace("{w}", String(words)).replace("{wpm}", String(wpm))
        .replace("{p}", pause.toFixed(1)).replace("{fps}", String(fps));
    }

    clear(els.fpsBody);
    [23.976, 24, 25, 29.97, 30, 60].forEach(function (f) {
      var fr = Math.round(totalSec * f);
      var tr = document.createElement("tr");
      [f + " FPS", fr.toLocaleString("en-US"), framesToTimecode(fr, f), (1000 / f).toFixed(2) + " ms"].forEach(function (val) {
        var td = document.createElement("td"); td.setAttribute("dir", "ltr"); td.textContent = val;
        tr.appendChild(td);
      });
      els.fpsBody.appendChild(tr);
    });

    lastExport = [
      [msg("kpiWords"), String(words), wpm + " WPM"],
      [msg("kpiDuration"), formatDuration(totalSec), totalSec.toFixed(2) + " " + msg("secUnit")],
      [msg("kpiFrames"), String(totalFrames), fps + " FPS"],
      [msg("kpiTimecode"), tc, msg("kpiTcSub")]
    ];
  }

  function renderTimecode() {
    var fps = Number(els.tcFps.value) || 30;
    var fIn = els.framesIn.value.trim() === "" ? NaN : Number(els.framesIn.value);
    var fA = parseTimecode(els.tcA.value, fps);
    var fB = parseTimecode(els.tcB.value, fps);

    if (!Number.isFinite(fIn) || fIn < 0 || !Number.isFinite(fA) || !Number.isFinite(fB)) {
      var na = msg("naValue", "—");
      showAlert(msg("errTc")); setDisabled(true); lastExport = null;
      [els.outF2tc, els.outF2sec, els.outTcMath, els.outTcMathF].forEach(function (e) { e.textContent = na; });
      if (els.printInputs) els.printInputs.textContent = "";
      return;
    }
    showAlert(""); setDisabled(false);

    var tcFromF = framesToTimecode(fIn, fps);
    var secFromF = fIn / fps;
    var isSub = els.tcOp.value === "sub";
    var resFrames = isSub ? (fA - fB) : (fA + fB);
    var resTc = framesToTimecode(resFrames, fps);

    els.outF2tc.textContent = tcFromF;
    els.outF2sec.textContent = secFromF.toFixed(2) + " " + msg("secUnit");
    els.outTcMath.textContent = resTc;
    els.outTcMathF.textContent = Math.round(resFrames).toLocaleString("en-US") + " " + msg("framesUnit");

    if (els.printInputs) {
      els.printInputs.textContent = msg("printInputsTc")
        .replace("{fps}", String(fps)).replace("{f}", String(fIn))
        .replace("{a}", els.tcA.value).replace("{op}", isSub ? "-" : "+").replace("{b}", els.tcB.value);
    }

    lastExport = [
      [msg("lblTcFps"), fps + " FPS", ""],
      [msg("kpiTcFromF"), tcFromF, fIn + " " + msg("framesUnit") + " (" + secFromF.toFixed(2) + " " + msg("secUnit") + ")"],
      [msg("kpiTcMath"), resTc, resFrames + " " + msg("framesUnit")]
    ];
  }

  function render() {
    if (els.printMeta) els.printMeta.textContent = msg("printGen") + " · " + new Date().toISOString().slice(0, 10);
    if (activeTab === "script") renderScript();
    else renderTimecode();
  }

  function switchTab(tab) {
    activeTab = tab;
    els.tabs.forEach(function (b) {
      var act = b.getAttribute("data-mfps-tab") === tab;
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    Object.keys(els.panels).forEach(function (k) { els.panels[k].hidden = (k !== tab); });
    render();
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-mfps-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key] || PRESETS.reel;
    els.script.value = p.text;
    els.wpm.value = String(p.wpm);
    els.pace.value = (p.wpm === 115 || p.wpm === 135 || p.wpm === 160) ? String(p.wpm) : "custom";
    els.pause.value = String(p.pause);
    els.fps.value = p.fps;
    setPresetState(key);
    switchTab("script");
  }

  els.forms.forEach(function (f) { if (f) f.addEventListener("submit", function (e) { e.preventDefault(); }); });
  els.tabs.forEach(function (b, idx) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-mfps-tab")); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        var next = (idx + (e.key === "ArrowRight" ? 1 : -1) + els.tabs.length) % els.tabs.length;
        els.tabs[next].focus();
        switchTab(els.tabs[next].getAttribute("data-mfps-tab"));
      }
    });
  });

  els.pace.addEventListener("change", function () {
    if (els.pace.value !== "custom") els.wpm.value = els.pace.value;
    setPresetState(null); render();
  });
  els.wpm.addEventListener("input", function () {
    els.pace.value = "custom"; setPresetState(null); render();
  });
  [els.script, els.pause, els.fps, els.tcFps, els.framesIn, els.tcA, els.tcB, els.tcOp].forEach(function (el) {
    el.addEventListener("input", function () { setPresetState(null); render(); });
    el.addEventListener("change", render);
  });

  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-mfps-preset")); }); });
  els.btnSample.addEventListener("click", function () { applyPreset(isAr ? "arabic" : "reel"); });
  els.btnReset.addEventListener("click", function () {
    if (activeTab === "script") { els.script.value = ""; els.pause.value = "0"; }
    else { els.framesIn.value = "0"; els.tcA.value = "00:00:00:00"; els.tcB.value = "00:00:00:00"; }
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
    a.href = u; a.download = "eyelysis-motion-fps-timing.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    showFb(msg("csvDoneMsg"));
  });

  els.btnPrint.addEventListener("click", function () { if (lastExport) window.print(); });

  applyPreset(isAr ? "arabic" : "reel");
})();
