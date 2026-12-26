(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  var isAr = (window.EYELYSIS_LANG === "ar");
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var THEMES = {
    obsidian:  { bg: "#191C22", card: "#232833", border: "#383D46", accent: "#D4AA65", hi: "#F1D396", text: "#F6F2E9", muted: "#C5C1B8", posBg: "#16332B", posTx: "#34D399", negBg: "#3B1D24", negTx: "#FCA5A5" },
    porcelain: { bg: "#F6F2E9", card: "#FFFFFF", border: "#D6CFC0", accent: "#825B1D", hi: "#B08238", text: "#191C22", muted: "#4B505B", posBg: "#DCFCE7", posTx: "#065F46", negBg: "#FEE2E2", negTx: "#991B1B" },
    midnight:  { bg: "#0F172A", card: "#1E293B", border: "#334155", accent: "#F59E0B", hi: "#FCD34D", text: "#F8FAFC", muted: "#CBD5E1", posBg: "#064E3B", posTx: "#6EE7B7", negBg: "#450A0A", negTx: "#FCA5A5" }
  };

  var ASPECTS = {
    "16:9": { w: 1200, h: 675 },
    "1:1":  { w: 1080, h: 1080 },
    "4:5":  { w: 1080, h: 1350 }
  };

  var PRESETS = {
    growth: {
      layout: "hero", theme: "obsidian", aspect: "16:9", spark: "18, 24, 29, 35, 42, 56, 68, 84",
      tagEn: "ANNUAL PERFORMANCE", headEn: "Net Revenue Crossed $1.42M in Q4", footEn: "Source: Eyelysis Finance Analytics · 2026",
      tagAr: "تقرير الأداء السنوي", headAr: "صافي الإيرادات يتجاوز 1.42 مليون دولار", footAr: "المصدر: تحليلات الأداء المالي · Eyelysis 2026",
      metricsEn: [
        { val: "$1.42M", label: "Net Recognized Revenue", delta: "+42.8% YoY" },
        { val: "4.6x", label: "Blended ROAS", delta: "+0.8x" },
        { val: "64.2%", label: "Gross Margin", delta: "+3.1 pp" },
        { val: "94.5%", label: "Customer Retention", delta: "+5.0%" }
      ],
      metricsAr: [
        { val: "$1.42M", label: "صافي الإيرادات المحققة", delta: "+42.8% سنوياً" },
        { val: "4.6x", label: "متوسط عائد الإعلان ROAS", delta: "+0.8x" },
        { val: "64.2%", label: "هامش الربح الإجمالي", delta: "+3.1 نقطة" },
        { val: "94.5%", label: "معدل الاحتفاظ بالعملاء", delta: "+5.0%" }
      ]
    },
    strip: {
      layout: "strip", theme: "obsidian", aspect: "16:9", spark: "18, 24, 29, 35, 42, 56, 68, 84",
      tagEn: "Q4 MARKETING BRIEF", headEn: "Paid Acquisition Efficiency Highlights", footEn: "Source: Growth Attribution Report · eyelysis.com",
      tagAr: "ملخص التسويق للربع الرابع", headAr: "أبرز مؤشرات كفاءة الحملات الإعلانية", footAr: "المصدر: تقرير الأداء التسويقي · eyelysis.com",
      metricsEn: [
        { val: "4.85x", label: "Blended ROAS", delta: "+18% QoQ" },
        { val: "$19.40", label: "Average CPA", delta: "-14% Cost" },
        { val: "3.92%", label: "Checkout Conversion", delta: "+0.6 pp" },
        { val: "$248", label: "Net Customer LTV", delta: "+22%" }
      ],
      metricsAr: [
        { val: "4.85x", label: "عائد الإنفاق الإعلاني", delta: "+18% فصلياً" },
        { val: "$19.40", label: "تكلفة الاستحواذ CPA", delta: "-14% انخفاض" },
        { val: "3.92%", label: "معدل إتمام الشراء", delta: "+0.6 نقطة" },
        { val: "$248", label: "صافي القيمة الدائمة", delta: "+22%" }
      ]
    },
    grid: {
      layout: "grid", theme: "porcelain", aspect: "1:1", spark: "18, 24, 29, 35, 42, 56, 68, 84",
      tagEn: "EXECUTIVE SCORECARD", headEn: "2026 Full-Year SaaS Unit Economics", footEn: "Source: Board Packet Summary · eyelysis.com",
      tagAr: "بطاقة الأداء التنفيذية", headAr: "ملخص اقتصاديات النمو السنوي 2026", footAr: "المصدر: ملخص مجلس الإدارة · eyelysis.com",
      metricsEn: [
        { val: "$3.8M", label: "Annual Recurring Revenue", delta: "+54% YoY" },
        { val: "4.2 : 1", label: "LTV : CAC Ratio", delta: "Above 3:1" },
        { val: "82.4%", label: "Gross Margin", delta: "+2.4 pp" },
        { val: "2.1%", label: "Monthly Churn", delta: "-0.7 pp" }
      ],
      metricsAr: [
        { val: "$3.8M", label: "الإيرادات السنوية المتكررة", delta: "+54% سنوياً" },
        { val: "4.2 : 1", label: "نسبة LTV إلى CAC", delta: "فوق المعيار 3:1" },
        { val: "82.4%", label: "هامش الربح الإجمالي", delta: "+2.4 نقطة" },
        { val: "2.1%", label: "معدل التسرّب الشهري", delta: "-0.7 نقطة" }
      ]
    }
  };

  var app = document.getElementById("infoc-app");
  if (!app) return;

  var metrics = [];
  var currentSvg = null;
  var fbTimer = null;

  var els = {
    form: document.getElementById("infoc-form"),
    alert: document.getElementById("infoc-alert"),
    layout: document.getElementById("infoc-layout"),
    theme: document.getElementById("infoc-theme"),
    aspect: document.getElementById("infoc-aspect"),
    accent: document.getElementById("infoc-accent"),
    accentHex: document.getElementById("infoc-accent-hex"),
    tag: document.getElementById("infoc-tag"),
    headline: document.getElementById("infoc-headline"),
    footer: document.getElementById("infoc-footer"),
    editor: document.getElementById("infoc-metrics-editor"),
    sparkWrap: document.getElementById("infoc-spark-wrap"),
    spark: document.getElementById("infoc-spark"),
    stage: document.getElementById("infoc-svg-stage"),
    presets: Array.prototype.slice.call(document.querySelectorAll("[data-infoc-preset]")),
    btnSample: document.getElementById("infoc-load-sample"),
    btnReset: document.getElementById("infoc-reset"),
    btnPng: document.getElementById("infoc-dl-png"),
    btnSvg: document.getElementById("infoc-dl-svg"),
    btnCopySvg: document.getElementById("infoc-copy-svg"),
    btnPrint: document.getElementById("infoc-print"),
    feedback: document.getElementById("infoc-feedback")
  };

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function showFb(t) {
    els.feedback.textContent = t;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }
  function showAlert(t) {
    if (!t) { els.alert.hidden = true; els.alert.textContent = ""; return; }
    els.alert.hidden = false; els.alert.textContent = t;
  }

  function svgEl(ns, tag, attrs, text) {
    var n = document.createElementNS(ns, tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function activeMetricCount() {
    var lay = els.layout.value;
    return lay === "hero" ? 1 : (lay === "strip" ? 3 : 4);
  }

  function renderMetricsEditor() {
    clear(els.editor);
    var count = activeMetricCount();
    els.sparkWrap.hidden = (els.layout.value !== "hero");

    for (var i = 0; i < count; i++) {
      (function (idx) {
        var m = metrics[idx] || { val: "0", label: "", delta: "" };
        var box = document.createElement("div");
        box.className = "infoc-m-group";

        function mkField(lblKey, prop, spanFull, isLtr) {
          var f = document.createElement("div");
          f.className = "infoc-field" + (spanFull ? " infoc-full" : "");
          var id = "infoc-m-" + idx + "-" + prop;
          var lb = document.createElement("label");
          lb.setAttribute("for", id);
          lb.textContent = msg(lblKey) + " #" + (idx + 1);
          var inp = document.createElement("input");
          inp.type = "text"; inp.id = id; inp.className = "infoc-input";
          inp.value = m[prop] || "";
          if (isLtr) inp.setAttribute("dir", "ltr");
          inp.addEventListener("input", function () {
            metrics[idx][prop] = inp.value;
            renderCard();
          });
          f.appendChild(lb); f.appendChild(inp);
          return f;
        }

        box.appendChild(mkField("lblMVal", "val", false, true));
        box.appendChild(mkField("lblMDelta", "delta", false, false));
        box.appendChild(mkField("lblMLabel", "label", true, false));
        els.editor.appendChild(box);
      })(i);
    }
  }

  /* Unified exact-width badge renderer with align: "left" | "center" | "right" */
  function drawBadge(svg, ns, anchorX, y, deltaText, th, fontSans, align) {
    if (!deltaText || !deltaText.trim()) return;
    var txt = deltaText.trim().slice(0, 22);
    var isNeg = txt.startsWith("-");
    var bg = isNeg ? th.negBg : th.posBg;
    var fg = isNeg ? th.negTx : th.posTx;
    var pillW = Math.max(120, txt.length * 10.2 + 36);
    var rx = align === "right" ? (anchorX - pillW) : (align === "center" ? (anchorX - pillW / 2) : anchorX);
    svg.appendChild(svgEl(ns, "rect", { x: rx.toFixed(1), y: y.toFixed(1), width: pillW.toFixed(1), height: 36, rx: 18, fill: bg, stroke: fg, "stroke-width": 1.4 }));
    svg.appendChild(svgEl(ns, "text", {
      x: (rx + pillW / 2).toFixed(1), y: (y + 23).toFixed(1),
      fill: fg, "font-family": fontSans, "font-size": 15, "font-weight": 700, "text-anchor": "middle"
    }, txt));
  }

  function renderCard() {
    clear(els.stage);
    var baseTheme = THEMES[els.theme.value] || THEMES.obsidian;
    var accentVal = (els.accent && els.accent.value) ? els.accent.value.toUpperCase() : baseTheme.accent;
    if (els.accentHex) els.accentHex.textContent = accentVal;

    var th = {
      bg: baseTheme.bg, card: baseTheme.card, border: baseTheme.border,
      accent: accentVal, hi: accentVal, text: baseTheme.text, muted: baseTheme.muted,
      posBg: baseTheme.posBg, posTx: baseTheme.posTx, negBg: baseTheme.negBg, negTx: baseTheme.negTx
    };

    var aspKey = els.aspect.value || "16:9";
    var asp = ASPECTS[aspKey] || ASPECTS["16:9"];
    var W = asp.w, H = asp.h;
    var isTall = (aspKey === "4:5");
    var isSquareOrTall = (aspKey === "1:1" || aspKey === "4:5");
    var ns = "http://www.w3.org/2000/svg";
    var rtl = isAr || /[\u0600-\u06FF]/.test((els.headline.value || "") + (els.tag.value || ""));
    var fontSans = rtl ? "'Cairo', 'IBM Plex Sans Arabic', sans-serif" : "'Inter', -apple-system, BlinkMacSystemFont, sans-serif";
    var lay = els.layout.value;

    var svg = svgEl(ns, "svg", {
      xmlns: ns, class: "infoc-svg", width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img",
      "aria-label": els.headline.value || "Stat Infographic Card"
    });

    svg.appendChild(svgEl(ns, "rect", { x: 0, y: 0, width: W, height: H, fill: th.bg }));
    for (var gx = 80; gx < W; gx += 80) {
      svg.appendChild(svgEl(ns, "line", { x1: gx, y1: 24, x2: gx, y2: H - 24, stroke: th.border, "stroke-opacity": 0.28, "stroke-width": 1 }));
    }
    svg.appendChild(svgEl(ns, "rect", { x: 24, y: 24, width: W - 48, height: H - 48, rx: 20, fill: "none", stroke: th.border, "stroke-width": 2 }));

    var padX = 72;
    var headX = rtl ? (W - padX) : padX;
    var anchor = rtl ? "end" : "start";
    var dir = rtl ? "rtl" : "ltr";
    var barX = rtl ? (W - padX - 72) : padX;

    svg.appendChild(svgEl(ns, "rect", { x: barX, y: 58, width: 72, height: 6, rx: 3, fill: th.accent }));
    if (els.tag.value) {
      svg.appendChild(svgEl(ns, "text", { x: headX, y: 98, fill: th.accent, "font-family": fontSans, "font-size": 17, "font-weight": 800, "letter-spacing": rtl ? "0" : "0.1em", "text-anchor": anchor, direction: dir }, els.tag.value.slice(0, 42)));
    }
    svg.appendChild(svgEl(ns, "text", { x: headX, y: 146, fill: th.text, "font-family": fontSans, "font-size": W >= 1150 ? 34 : 30, "font-weight": 800, "text-anchor": anchor, direction: dir }, (els.headline.value || "").slice(0, 56)));

    svg.appendChild(svgEl(ns, "line", { x1: padX, y1: H - 84, x2: W - padX, y2: H - 84, stroke: th.border, "stroke-width": 1.2 }));
    svg.appendChild(svgEl(ns, "text", { x: headX, y: H - 52, fill: th.muted, "font-family": fontSans, "font-size": 15, "font-weight": 600, "text-anchor": anchor, direction: dir }, (els.footer.value || "").slice(0, 80)));

    var bodyTop = 190, bodyBot = H - 112, bodyH = bodyBot - bodyTop, bodyW = W - padX * 2;

    if (lay === "hero") {
      var m0 = metrics[0] || { val: "$0", label: "", delta: "" };
      var valStr = (m0.val || "").slice(0, 14);
      svg.appendChild(svgEl(ns, "rect", { x: padX, y: bodyTop, width: bodyW, height: bodyH, rx: 18, fill: th.card, stroke: th.border, "stroke-width": 1.5 }));
      var inPad = 48;
      var tx = rtl ? (W - padX - inPad) : (padX + inPad);
      var spNums = (els.spark.value || "").split(/[\s,]+/).map(Number).filter(Number.isFinite);
      var hasSpark = spNums.length >= 2;

      // Dynamic font sizing so wide values never collide with side sparkline on 16:9
      var maxHeroFont = isSquareOrTall ? 124 : (valStr.length > 8 ? 78 : (valStr.length > 6 ? 98 : 116));
      var heroFont = Math.min(maxHeroFont, Math.round(bodyH * 0.30));

      if (isSquareOrTall) {
        // Stack hero text in upper zone and full-width sparkline cleanly below (zero overlap!)
        svg.appendChild(svgEl(ns, "text", { x: tx, y: bodyTop + bodyH * 0.26, fill: th.accent, "font-family": fontSans, "font-size": heroFont, "font-weight": 800, "text-anchor": anchor }, valStr));
        svg.appendChild(svgEl(ns, "text", { x: tx, y: bodyTop + bodyH * 0.37, fill: th.text, "font-family": fontSans, "font-size": 28, "font-weight": 700, "text-anchor": anchor, direction: dir }, (m0.label || "").slice(0, 44)));
        drawBadge(svg, ns, tx, bodyTop + bodyH * 0.43, m0.delta, th, fontSans, rtl ? "right" : "left");
        if (hasSpark) {
          var swB = bodyW - inPad * 2, shB = bodyH * 0.34;
          var sxB = padX + inPad, syB = bodyTop + bodyH * 0.58;
          drawSparkline(svg, ns, spNums, sxB, syB, swB, shB, th);
        }
      } else {
        svg.appendChild(svgEl(ns, "text", { x: tx, y: bodyTop + bodyH * 0.42, fill: th.accent, "font-family": fontSans, "font-size": heroFont, "font-weight": 800, "text-anchor": anchor }, valStr));
        svg.appendChild(svgEl(ns, "text", { x: tx, y: bodyTop + bodyH * 0.58, fill: th.text, "font-family": fontSans, "font-size": 25, "font-weight": 700, "text-anchor": anchor, direction: dir }, (m0.label || "").slice(0, 38)));
        drawBadge(svg, ns, tx, bodyTop + bodyH * 0.68, m0.delta, th, fontSans, rtl ? "right" : "left");
        if (hasSpark) {
          var sw = bodyW * 0.34, sh = bodyH * 0.46;
          var sx0 = rtl ? (padX + inPad) : (W - padX - inPad - sw);
          var sy0 = bodyTop + (bodyH - sh) / 2;
          drawSparkline(svg, ns, spNums, sx0, sy0, sw, sh, th);
        }
      }
    } else if (lay === "strip") {
      var gap = 24, cols = 3;
      if (isTall) {
        // Portrait 4:5: Stack 3 horizontal executive rows cleanly instead of cramped skinny columns!
        var rh = (bodyH - gap * 2) / 3;
        for (var r = 0; r < 3; r++) {
          var mr = metrics[r] || { val: "", label: "", delta: "" };
          var ry0 = bodyTop + r * (rh + gap);
          svg.appendChild(svgEl(ns, "rect", { x: padX, y: ry0.toFixed(1), width: bodyW, height: rh.toFixed(1), rx: 16, fill: th.card, stroke: r === 0 ? th.accent : th.border, "stroke-width": r === 0 ? 2.2 : 1.4 }));
          var rTx = rtl ? (W - padX - 40) : (padX + 40);
          var badgeX = rtl ? (padX + 40) : (W - padX - 40);
          svg.appendChild(svgEl(ns, "text", { x: rTx, y: (ry0 + rh * 0.48).toFixed(1), fill: r === 0 ? th.accent : th.text, "font-family": fontSans, "font-size": 66, "font-weight": 800, "text-anchor": anchor }, (mr.val || "").slice(0, 12)));
          svg.appendChild(svgEl(ns, "text", { x: rTx, y: (ry0 + rh * 0.74).toFixed(1), fill: th.muted, "font-family": fontSans, "font-size": 22, "font-weight": 700, "text-anchor": anchor, direction: dir }, (mr.label || "").slice(0, 32)));
          drawBadge(svg, ns, badgeX, ry0 + rh / 2 - 18, mr.delta, th, fontSans, rtl ? "left" : "right");
        }
      } else {
        var cw = (bodyW - gap * (cols - 1)) / cols;
        for (var i = 0; i < cols; i++) {
          var mi = metrics[i] || { val: "", label: "", delta: "" };
          var posIdx = rtl ? (cols - 1 - i) : i;
          var cx0 = padX + posIdx * (cw + gap);
          svg.appendChild(svgEl(ns, "rect", { x: cx0.toFixed(1), y: bodyTop, width: cw.toFixed(1), height: bodyH, rx: 16, fill: th.card, stroke: i === 0 ? th.accent : th.border, "stroke-width": i === 0 ? 2.2 : 1.4 }));
          var midX = cx0 + cw / 2;
          svg.appendChild(svgEl(ns, "text", { x: midX.toFixed(1), y: (bodyTop + bodyH * 0.40).toFixed(1), fill: i === 0 ? th.accent : th.text, "font-family": fontSans, "font-size": Math.min(64, Math.round(cw * 0.20)), "font-weight": 800, "text-anchor": "middle" }, (mi.val || "").slice(0, 12)));
          svg.appendChild(svgEl(ns, "text", { x: midX.toFixed(1), y: (bodyTop + bodyH * 0.57).toFixed(1), fill: th.muted, "font-family": fontSans, "font-size": 19, "font-weight": 700, "text-anchor": "middle", direction: dir }, (mi.label || "").slice(0, 24)));
          drawBadge(svg, ns, midX, bodyTop + bodyH * 0.68, mi.delta, th, fontSans, "center");
        }
      }
    } else {
      var gGap = 24;
      var gw = (bodyW - gGap) / 2, gh = (bodyH - gGap) / 2;
      for (var j = 0; j < 4; j++) {
        var mj = metrics[j] || { val: "", label: "", delta: "" };
        var col = j % 2, row = Math.floor(j / 2);
        var drawCol = rtl ? (1 - col) : col;
        var x0 = padX + drawCol * (gw + gGap);
        var y0 = bodyTop + row * (gh + gGap);
        svg.appendChild(svgEl(ns, "rect", { x: x0.toFixed(1), y: y0.toFixed(1), width: gw.toFixed(1), height: gh.toFixed(1), rx: 16, fill: th.card, stroke: j === 0 ? th.accent : th.border, "stroke-width": j === 0 ? 2.2 : 1.4 }));
        var innerX = rtl ? (x0 + gw - 34) : (x0 + 34);
        svg.appendChild(svgEl(ns, "text", { x: innerX.toFixed(1), y: (y0 + gh * 0.42).toFixed(1), fill: j === 0 ? th.accent : th.text, "font-family": fontSans, "font-size": Math.min(60, Math.round(gh * 0.30)), "font-weight": 800, "text-anchor": anchor }, (mj.val || "").slice(0, 12)));
        svg.appendChild(svgEl(ns, "text", { x: innerX.toFixed(1), y: (y0 + gh * 0.62).toFixed(1), fill: th.muted, "font-family": fontSans, "font-size": 19, "font-weight": 700, "text-anchor": anchor, direction: dir }, (mj.label || "").slice(0, 28)));
        drawBadge(svg, ns, innerX, y0 + gh * 0.71, mj.delta, th, fontSans, rtl ? "right" : "left");
      }
    }

    currentSvg = svg;
    els.stage.appendChild(svg);
  }

  function drawSparkline(svg, ns, spNums, sx0, sy0, sw, sh, th) {
    var sMin = Math.min.apply(null, spNums), sMax = Math.max.apply(null, spNums);
    var sRange = (sMax - sMin) || 1;
    var pts = spNums.map(function (v, idx) {
      return {
        x: sx0 + (idx / (spNums.length - 1)) * sw,
        y: sy0 + sh - ((v - sMin) / sRange) * sh
      };
    });
    var polyPts = [sx0.toFixed(1) + "," + (sy0 + sh).toFixed(1)]
      .concat(pts.map(function (p) { return p.x.toFixed(1) + "," + p.y.toFixed(1); }))
      .concat([(sx0 + sw).toFixed(1) + "," + (sy0 + sh).toFixed(1)]).join(" ");
    svg.appendChild(svgEl(ns, "polygon", { points: polyPts, fill: th.accent, "fill-opacity": 0.16 }));
    var dPath = pts.map(function (p, i) { return (i === 0 ? "M" : "L") + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" ");
    svg.appendChild(svgEl(ns, "path", { d: dPath, fill: "none", stroke: th.accent, "stroke-width": 4.5, "stroke-linecap": "round", "stroke-linejoin": "round" }));
    var lastP = pts[pts.length - 1];
    svg.appendChild(svgEl(ns, "circle", { cx: lastP.x.toFixed(1), cy: lastP.y.toFixed(1), r: 8, fill: th.bg, stroke: th.hi, "stroke-width": 4 }));
  }

  function serializeSvg() {
    if (!currentSvg) return "";
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(currentSvg);
  }

  function triggerDl(blob, filename) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
  }

  function downloadPng2x() {
    var s = serializeSvg();
    if (!s) return;
    showAlert("");
    var asp = ASPECTS[els.aspect.value] || ASPECTS["16:9"];
    var url = URL.createObjectURL(new Blob([s], { type: "image/svg+xml;charset=utf-8" }));
    var img = new Image();
    img.onload = function () {
      var c = document.createElement("canvas");
      c.width = asp.w * 2; c.height = asp.h * 2;
      var ctx = c.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); showAlert(msg("errPng")); return; }
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0, asp.w, asp.h);
      URL.revokeObjectURL(url);
      c.toBlob(function (pngBlob) {
        if (!pngBlob) { showAlert(msg("errPng")); return; }
        triggerDl(pngBlob, "eyelysis-infographic-card-2x.png");
        showFb(msg("fbPng"));
      }, "image/png");
    };
    img.onerror = function () { URL.revokeObjectURL(url); showAlert(msg("errPng")); };
    img.src = url;
  }

  function copySvgCode() {
    var s = serializeSvg();
    if (!s) return;
    function fb() {
      var ta = document.createElement("textarea");
      ta.value = s; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.top = "-9999px";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      showFb(ok ? msg("fbCopiedSvg") : msg("fbCopyErr"));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(s).then(function () { showFb(msg("fbCopiedSvg")); }, fb);
    } else { fb(); }
  }

  function setPresetState(key) {
    els.presets.forEach(function (b) {
      var act = Boolean(key && b.getAttribute("data-infoc-preset") === key);
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-pressed", act ? "true" : "false");
    });
  }

  function applyPreset(key) {
    var p = PRESETS[key] || PRESETS.growth;
    els.layout.value = p.layout; els.theme.value = p.theme; els.aspect.value = p.aspect;
    if (els.accent) els.accent.value = (THEMES[p.theme] || THEMES.obsidian).accent;
    els.spark.value = p.spark;
    els.tag.value = isAr ? p.tagAr : p.tagEn;
    els.headline.value = isAr ? p.headAr : p.headEn;
    els.footer.value = isAr ? p.footAr : p.footEn;
    var src = isAr ? p.metricsAr : p.metricsEn;
    metrics = src.map(function (m) { return { val: m.val, label: m.label, delta: m.delta }; });
    setPresetState(key);
    renderMetricsEditor();
    renderCard();
  }

  if (els.form) els.form.addEventListener("submit", function (e) { e.preventDefault(); });
  els.layout.addEventListener("change", function () { setPresetState(null); renderMetricsEditor(); renderCard(); });
  els.theme.addEventListener("change", function () {
    var base = THEMES[els.theme.value] || THEMES.obsidian;
    if (els.accent) els.accent.value = base.accent;
    renderCard();
  });
  [els.aspect, els.accent, els.tag, els.headline, els.footer, els.spark].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", renderCard);
    el.addEventListener("change", renderCard);
  });

  els.presets.forEach(function (b) { b.addEventListener("click", function () { applyPreset(b.getAttribute("data-infoc-preset")); }); });
  els.btnSample.addEventListener("click", function () { applyPreset("growth"); });
  els.btnReset.addEventListener("click", function () { applyPreset("growth"); });
  els.btnPng.addEventListener("click", downloadPng2x);
  els.btnSvg.addEventListener("click", function () {
    var s = serializeSvg();
    if (!s) return;
    triggerDl(new Blob([s], { type: "image/svg+xml;charset=utf-8" }), "eyelysis-infographic-card.svg");
    showFb(msg("fbSvg"));
  });
  if (els.btnCopySvg) els.btnCopySvg.addEventListener("click", copySvgCode);
  els.btnPrint.addEventListener("click", function () { if (currentSvg) window.print(); });

  applyPreset("growth");
})();
