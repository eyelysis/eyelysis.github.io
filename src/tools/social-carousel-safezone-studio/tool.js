(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var MAX_BYTES = 25 * 1024 * 1024;
  var MAX_NATIVE_DIM = 4096;
  var ALLOWED = { "image/png": 1, "image/jpeg": 1, "image/webp": 1 };
  var EXT = { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg" };
  var RATIOS = {
    "4:5": { w: 1080, h: 1350 },
    "1:1": { w: 1080, h: 1080 },
    "16:9": { w: 1920, h: 1080 }
  };

  var PLATFORMS = {
    reels:  { top: 250, bottom: 420, left: 60, right: 160, label: "INSTAGRAM REELS" },
    tiktok: { top: 230, bottom: 460, left: 60, right: 180, label: "TIKTOK" },
    shorts: { top: 260, bottom: 440, left: 60, right: 170, label: "YOUTUBE SHORTS" },
    story:  { top: 250, bottom: 260, left: 60, right: 60,  label: "INSTAGRAM STORY" }
  };

  var app = document.getElementById("socsz-app");
  if (!app) return;

  var activeTab = "carousel";
  var carImg = null;
  var carOrigUrl = null;
  var slidesOut = [];
  var vertImgEl = null;
  var vertOrigUrl = null;
  var fbTimer = null;

  var els = {
    alert: document.getElementById("socsz-alert"),
    tabs: Array.prototype.slice.call(document.querySelectorAll("[data-socsz-tab]")),
    panels: {
      carousel: document.getElementById("socsz-panel-carousel"),
      safezone: document.getElementById("socsz-panel-safezone")
    },
    btnSample: document.getElementById("socsz-load-sample"),
    btnClear: document.getElementById("socsz-clear"),
    carDrop: document.getElementById("socsz-car-drop"),
    carBrowse: document.getElementById("socsz-car-browse"),
    carFile: document.getElementById("socsz-car-file"),
    slidesInput: document.getElementById("socsz-slides"),
    slidesVal: document.getElementById("socsz-slides-val"),
    ratioSel: document.getElementById("socsz-ratio"),
    fitSel: document.getElementById("socsz-fit"),
    fmtSel: document.getElementById("socsz-fmt"),
    qualityInput: document.getElementById("socsz-quality"),
    qualityVal: document.getElementById("socsz-quality-val"),
    stCanvas: document.getElementById("socsz-st-canvas"),
    stDim: document.getElementById("socsz-st-dim"),
    stCount: document.getElementById("socsz-st-count"),
    panoWrap: document.getElementById("socsz-pano-wrap"),
    panoImg: document.getElementById("socsz-pano-img"),
    panoLines: document.getElementById("socsz-pano-lines"),
    slidesGrid: document.getElementById("socsz-slides-grid"),
    carEmpty: document.getElementById("socsz-car-empty"),
    btnDlAll: document.getElementById("socsz-dl-all"),

    platSel: document.getElementById("socsz-platform"),
    showOverlay: document.getElementById("socsz-show-overlay"),
    vertBrowse: document.getElementById("socsz-vert-browse"),
    vertFile: document.getElementById("socsz-vert-file"),
    vertSample: document.getElementById("socsz-vert-sample"),
    btnDlOverlay: document.getElementById("socsz-dl-overlay"),
    btnDlComposite: document.getElementById("socsz-dl-composite"),
    phoneStage: document.getElementById("socsz-phone-stage"),
    mTop: document.getElementById("socsz-m-top"),
    mBot: document.getElementById("socsz-m-bot"),
    mRight: document.getElementById("socsz-m-right"),
    mSafe: document.getElementById("socsz-m-safe"),
    vertImg: document.getElementById("socsz-vert-img"),
    overlayWrap: document.getElementById("socsz-overlay-wrap"),
    feedback: document.getElementById("socsz-feedback")
  };

  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function fInt(n) { return Math.round(n).toLocaleString("en-US"); }
  function showFb(t) {
    els.feedback.textContent = t;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }
  function showAlert(t) {
    if (!t) { els.alert.hidden = true; els.alert.textContent = ""; return; }
    els.alert.hidden = false; els.alert.textContent = t;
  }

  function revokeSlides() {
    slidesOut.forEach(function (s) { if (s.url) URL.revokeObjectURL(s.url); });
    slidesOut = [];
  }

  function renderPanoOverlayLines(count) {
    clear(els.panoLines);
    for (var i = 1; i <= count; i++) {
      var seg = document.createElement("div");
      seg.className = "socsz-pano-seg";
      var num = document.createElement("span");
      num.className = "socsz-pano-num";
      num.textContent = String(i);
      seg.appendChild(num);
      els.panoLines.appendChild(seg);
    }
  }

  function syncQualityControl() {
    var isPng = els.fmtSel.value === "image/png";
    if (els.qualityInput) els.qualityInput.disabled = isPng;
    if (els.qualityVal) els.qualityVal.textContent = els.qualityInput.value + "%";
  }

  function updateCarouselStatsOnly() {
    syncQualityControl();
    var count = Number(els.slidesInput.value);
    var r = RATIOS[els.ratioSel.value] || RATIOS["4:5"];
    els.slidesVal.textContent = String(count);
    els.stCanvas.textContent = fInt(r.w * count) + " × " + fInt(r.h) + " px";
    els.stDim.textContent = fInt(r.w) + " × " + fInt(r.h) + " px";
    if (carImg && !els.panoWrap.hidden) renderPanoOverlayLines(count);
  }

  function triggerBlobDownload(blob, filename) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = u; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
  }

  function sliceCarousel() {
    updateCarouselStatsOnly();
    if (!carImg) {
      revokeSlides();
      els.panoWrap.hidden = true;
      clear(els.slidesGrid);
      els.slidesGrid.appendChild(els.carEmpty);
      els.stCount.textContent = "0";
      els.btnDlAll.disabled = true;
      return;
    }

    var count = Number(els.slidesInput.value);
    var rSpec = RATIOS[els.ratioSel.value] || RATIOS["4:5"];
    var fitMode = els.fitSel.value;
    var mime = els.fmtSel.value || "image/png";
    var qual = Math.max(0.4, Math.min(1, Number(els.qualityInput.value) / 100));

    els.panoWrap.hidden = false;
    els.panoImg.src = carOrigUrl;
    renderPanoOverlayLines(count);

    var iw = carImg.naturalWidth || carImg.width;
    var ih = carImg.naturalHeight || carImg.height;
    var srcX = 0, srcY = 0, srcW = iw, srcH = ih;
    var outW = rSpec.w, outH = rSpec.h;

    if (fitMode === "cover") {
      var targetRatio = (rSpec.w * count) / rSpec.h;
      var imgRatio = iw / ih;
      if (imgRatio > targetRatio) {
        srcW = ih * targetRatio;
        srcX = (iw - srcW) / 2;
      } else {
        srcH = iw / targetRatio;
        srcY = (ih - srcH) / 2;
      }
    } else {
      outW = Math.max(1, Math.round(iw / count));
      outH = ih;
      // Guard mobile Safari canvas memory limit
      if (outW > MAX_NATIVE_DIM || outH > MAX_NATIVE_DIM) {
        var downScale = Math.min(MAX_NATIVE_DIM / outW, MAX_NATIVE_DIM / outH);
        outW = Math.max(1, Math.round(outW * downScale));
        outH = Math.max(1, Math.round(outH * downScale));
      }
      els.stDim.textContent = fInt(outW) + " × " + fInt(outH) + " px";
    }

    var sliceSrcW = srcW / count;
    var promises = [];
    for (var s = 0; s < count; s++) {
      (function (idx) {
        promises.push(new Promise(function (resolve) {
          var c = document.createElement("canvas");
          c.width = outW;
          c.height = outH;
          var ctx = c.getContext("2d");
          if (!ctx) { resolve(null); return; }
          if (mime === "image/jpeg") {
            ctx.fillStyle = "#191C22";
            ctx.fillRect(0, 0, outW, outH);
          }
          ctx.drawImage(carImg, srcX + idx * sliceSrcW, srcY, sliceSrcW, srcH, 0, 0, outW, outH);
          c.toBlob(function (blob) {
            if (!blob) { resolve(null); return; }
            var actualExt = EXT[blob.type] || EXT[mime] || "png";
            resolve({
              index: idx + 1,
              blob: blob,
              url: URL.createObjectURL(blob),
              name: "eyelysis-carousel-slide-" + String(idx + 1).padStart(2, "0") + "." + actualExt,
              w: outW,
              h: outH
            });
          }, mime, qual);
        }));
      })(s);
    }

    Promise.all(promises).then(function (list) {
      revokeSlides();
      slidesOut = list.filter(Boolean);
      clear(els.slidesGrid);
      slidesOut.forEach(function (sl) {
        var card = document.createElement("div");
        card.className = "socsz-slide-card";
        var img = document.createElement("img");
        img.className = "socsz-slide-thumb";
        img.src = sl.url;
        img.alt = sl.name;
        img.width = 200;
        img.height = Math.round(200 * (sl.h / sl.w));
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "socsz-btn-secondary";
        btn.textContent = msg("btnDownloadSlide").replace("{n}", String(sl.index));
        btn.addEventListener("click", function () {
          triggerBlobDownload(sl.blob, sl.name);
          showFb(msg("fbDownloaded"));
        });
        card.appendChild(img);
        card.appendChild(btn);
        els.slidesGrid.appendChild(card);
      });
      els.stCount.textContent = String(slidesOut.length);
      els.btnDlAll.disabled = slidesOut.length === 0;
      showFb(msg("fbSliced").replace("{n}", String(slidesOut.length)));
    });
  }

  function loadCarouselFile(file) {
    if (!file || file.size <= 0 || file.size > MAX_BYTES || !ALLOWED[file.type]) {
      showAlert(msg("errFile")); return;
    }
    showAlert("");
    var u = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      if (carOrigUrl) URL.revokeObjectURL(carOrigUrl);
      carOrigUrl = u;
      carImg = img;
      sliceCarousel();
    };
    img.onerror = function () { URL.revokeObjectURL(u); showAlert(msg("errFile")); };
    img.src = u;
  }

  function generateSamplePanorama() {
    var count = Number(els.slidesInput.value);
    var r = RATIOS[els.ratioSel.value] || RATIOS["4:5"];
    var w = Math.min(3240, r.w * Math.min(count, 3));
    var h = Math.round(w * (r.h / (r.w * count)));
    var c = document.createElement("canvas");
    c.width = w; c.height = Math.max(400, h);
    var ctx = c.getContext("2d");
    var g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, "#191C22");
    g.addColorStop(0.5, "#282D37");
    g.addColorStop(1, "#191C22");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = "#D4AA65";
    ctx.lineWidth = Math.max(8, c.height * 0.025);
    ctx.beginPath();
    ctx.moveTo(0, c.height * 0.65);
    ctx.bezierCurveTo(c.width * 0.3, c.height * 0.15, c.width * 0.7, c.height * 0.85, c.width, c.height * 0.32);
    ctx.stroke();

    for (var i = 0; i < count; i++) {
      var cx = (i + 0.5) * (c.width / count);
      ctx.fillStyle = "rgba(241, 211, 150, 0.16)";
      ctx.beginPath();
      ctx.arc(cx, c.height * 0.5, Math.min(c.width / (count * 3), c.height * 0.25), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#F6F2E9";
      ctx.font = "bold " + Math.round(c.height * 0.085) + "px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SLIDE " + String(i + 1).padStart(2, "0"), cx, c.height * 0.53);
    }

    c.toBlob(function (blob) {
      if (!blob) return;
      loadCarouselFile(new File([blob], "eyelysis-panorama-sample.png", { type: "image/png" }));
    }, "image/png");
  }

  /* TAB 2: Safe-Zone Overlay Renderer, Transparent PNG & Composite Proof PNG */
  function renderSafeZone() {
    var spec = PLATFORMS[els.platSel.value] || PLATFORMS.reels;
    var safeW = 1080 - spec.left - spec.right;
    var safeH = 1920 - spec.top - spec.bottom;
    els.mTop.textContent = spec.top + " px";
    els.mBot.textContent = spec.bottom + " px";
    els.mRight.textContent = spec.right + " px";
    els.mSafe.textContent = fInt(safeW) + " × " + fInt(safeH) + " px";

    clear(els.overlayWrap);
    if (!els.showOverlay.checked) return;

    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "socsz-overlay-svg");
    svg.setAttribute("viewBox", "0 0 1080 1920");

    function rect(x, y, w, h, fill, stroke, dash) {
      var r = document.createElementNS(ns, "rect");
      r.setAttribute("x", String(x)); r.setAttribute("y", String(y));
      r.setAttribute("width", String(w)); r.setAttribute("height", String(h));
      r.setAttribute("fill", fill);
      if (stroke) { r.setAttribute("stroke", stroke); r.setAttribute("stroke-width", "6"); }
      if (dash) r.setAttribute("stroke-dasharray", dash);
      svg.appendChild(r);
    }

    rect(0, 0, 1080, spec.top, "rgba(220, 38, 38, 0.36)");
    rect(0, 1920 - spec.bottom, 1080, spec.bottom, "rgba(220, 38, 38, 0.36)");
    rect(1080 - spec.right, spec.top, spec.right, safeH, "rgba(220, 38, 38, 0.30)");
    rect(0, spec.top, spec.left, safeH, "rgba(220, 38, 38, 0.22)");
    rect(spec.left, spec.top, safeW, safeH, "rgba(16, 185, 129, 0.08)", "#34D399", "18 12");

    if (spec.right >= 120) {
      [1120, 1245, 1370].forEach(function (cy) {
        var c = document.createElementNS(ns, "circle");
        c.setAttribute("cx", "995"); c.setAttribute("cy", String(cy)); c.setAttribute("r", "34");
        c.setAttribute("fill", "rgba(246,242,233,0.45)");
        svg.appendChild(c);
      });
    }
    els.overlayWrap.appendChild(svg);
  }

  function loadVerticalFile(file) {
    if (!file || file.size <= 0 || file.size > MAX_BYTES || !ALLOWED[file.type]) {
      showAlert(msg("errFile")); return;
    }
    showAlert("");
    var u = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      if (vertOrigUrl) URL.revokeObjectURL(vertOrigUrl);
      vertOrigUrl = u;
      vertImgEl = img;
      els.vertImg.src = u;
    };
    img.onerror = function () { URL.revokeObjectURL(u); showAlert(msg("errFile")); };
    img.src = u;
  }

  function generateSampleVertical() {
    var c = document.createElement("canvas");
    c.width = 540; c.height = 960;
    var ctx = c.getContext("2d");
    var g = ctx.createLinearGradient(0, 0, 540, 960);
    g.addColorStop(0, "#191C22"); g.addColorStop(0.5, "#282D37"); g.addColorStop(1, "#191C22");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 540, 960);
    ctx.strokeStyle = "#D4AA65"; ctx.lineWidth = 3;
    ctx.strokeRect(48, 160, 380, 560);
    ctx.fillStyle = "#D4AA65"; ctx.font = "bold 22px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("EYELYSIS 9:16 PREVIEW", 240, 420);
    ctx.fillStyle = "#F6F2E9"; ctx.font = "bold 34px serif";
    ctx.fillText("Safe Headline Zone", 240, 470);
    c.toBlob(function (b) {
      if (!b) return;
      loadVerticalFile(new File([b], "eyelysis-vertical-sample.png", { type: "image/png" }));
    }, "image/png");
  }

  function drawOverlayOnCanvas(ctx, spec) {
    var safeW = 1080 - spec.left - spec.right;
    var safeH = 1920 - spec.top - spec.bottom;
    ctx.fillStyle = "rgba(220, 38, 38, 0.35)";
    ctx.fillRect(0, 0, 1080, spec.top);
    ctx.fillRect(0, 1920 - spec.bottom, 1080, spec.bottom);
    ctx.fillRect(1080 - spec.right, spec.top, spec.right, safeH);
    ctx.fillRect(0, spec.top, spec.left, safeH);

    ctx.strokeStyle = "#10B981";
    ctx.lineWidth = 6;
    ctx.setLineDash([20, 12]);
    ctx.strokeRect(spec.left, spec.top, safeW, safeH);

    ctx.setLineDash([]);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 34px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(spec.label + " SAFE ZONE (" + safeW + "x" + safeH + ")", 540, spec.top - 40);
  }

  function downloadTransparentOverlayPng() {
    var spec = PLATFORMS[els.platSel.value] || PLATFORMS.reels;
    var c = document.createElement("canvas");
    c.width = 1080; c.height = 1920;
    var ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 1080, 1920);
    drawOverlayOnCanvas(ctx, spec);
    c.toBlob(function (blob) {
      if (!blob) return;
      triggerBlobDownload(blob, "eyelysis-" + els.platSel.value + "-safezone-1080x1920.png");
      showFb(msg("fbOverlayDone"));
    }, "image/png");
  }

  function downloadCompositeProofPng() {
    var spec = PLATFORMS[els.platSel.value] || PLATFORMS.reels;
    var c = document.createElement("canvas");
    c.width = 1080; c.height = 1920;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#191C22";
    ctx.fillRect(0, 0, 1080, 1920);

    if (vertImgEl) {
      var iw = vertImgEl.naturalWidth || vertImgEl.width;
      var ih = vertImgEl.naturalHeight || vertImgEl.height;
      var scale = Math.max(1080 / iw, 1920 / ih);
      var dw = iw * scale, dh = ih * scale;
      ctx.drawImage(vertImgEl, (1080 - dw) / 2, (1920 - dh) / 2, dw, dh);
    }
    if (els.showOverlay.checked) drawOverlayOnCanvas(ctx, spec);

    c.toBlob(function (blob) {
      if (!blob) return;
      triggerBlobDownload(blob, "eyelysis-" + els.platSel.value + "-proof-1080x1920.png");
      showFb(msg("fbCompositeDone"));
    }, "image/png");
  }

  function switchTab(tab) {
    activeTab = tab;
    els.tabs.forEach(function (b) {
      var act = b.getAttribute("data-socsz-tab") === tab;
      b.classList.toggle("is-active", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    Object.keys(els.panels).forEach(function (k) { els.panels[k].hidden = (k !== tab); });
  }

  /* Wiring */
  els.tabs.forEach(function (b, idx) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-socsz-tab")); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        var next = (idx + (e.key === "ArrowRight" ? 1 : -1) + els.tabs.length) % els.tabs.length;
        els.tabs[next].focus();
        switchTab(els.tabs[next].getAttribute("data-socsz-tab"));
      }
    });
  });

  els.carBrowse.addEventListener("click", function (e) { e.stopPropagation(); els.carFile.click(); });
  els.carDrop.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest("button, label, input")) return;
    els.carFile.click();
  });
  els.carDrop.addEventListener("dragover", function (e) { e.preventDefault(); els.carDrop.classList.add("is-dragover"); });
  els.carDrop.addEventListener("dragleave", function () { els.carDrop.classList.remove("is-dragover"); });
  els.carDrop.addEventListener("drop", function (e) {
    e.preventDefault(); els.carDrop.classList.remove("is-dragover");
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadCarouselFile(e.dataTransfer.files[0]);
  });
  els.carFile.addEventListener("change", function () {
    if (els.carFile.files && els.carFile.files[0]) loadCarouselFile(els.carFile.files[0]);
    els.carFile.value = "";
  });

  [els.slidesInput, els.ratioSel, els.fitSel, els.fmtSel, els.qualityInput].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", updateCarouselStatsOnly);
    el.addEventListener("change", sliceCarousel);
  });

  els.btnDlAll.addEventListener("click", function () {
    slidesOut.forEach(function (sl, idx) {
      window.setTimeout(function () { triggerBlobDownload(sl.blob, sl.name); }, idx * 220);
    });
    showFb(msg("fbDownloaded"));
  });

  els.platSel.addEventListener("change", renderSafeZone);
  els.showOverlay.addEventListener("change", renderSafeZone);
  els.vertBrowse.addEventListener("click", function () { els.vertFile.click(); });
  els.vertFile.addEventListener("change", function () {
    var f = els.vertFile.files && els.vertFile.files[0];
    els.vertFile.value = "";
    loadVerticalFile(f);
  });

  if (els.phoneStage) {
    els.phoneStage.addEventListener("dragover", function (e) { e.preventDefault(); els.phoneStage.classList.add("is-dragover"); });
    els.phoneStage.addEventListener("dragleave", function () { els.phoneStage.classList.remove("is-dragover"); });
    els.phoneStage.addEventListener("drop", function (e) {
      e.preventDefault(); els.phoneStage.classList.remove("is-dragover");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadVerticalFile(e.dataTransfer.files[0]);
    });
  }

  els.vertSample.addEventListener("click", generateSampleVertical);
  els.btnDlOverlay.addEventListener("click", downloadTransparentOverlayPng);
  if (els.btnDlComposite) els.btnDlComposite.addEventListener("click", downloadCompositeProofPng);

  els.btnSample.addEventListener("click", function () {
    if (activeTab === "safezone") generateSampleVertical();
    else generateSamplePanorama();
  });
  els.btnClear.addEventListener("click", function () {
    showAlert("");
    if (activeTab === "carousel") {
      if (carOrigUrl) URL.revokeObjectURL(carOrigUrl);
      carOrigUrl = null; carImg = null;
      sliceCarousel();
    } else {
      generateSampleVertical();
    }
  });

  window.addEventListener("pagehide", function () {
    revokeSlides();
    if (carOrigUrl) URL.revokeObjectURL(carOrigUrl);
    if (vertOrigUrl) URL.revokeObjectURL(vertOrigUrl);
  });

  updateCarouselStatsOnly();
  renderSafeZone();
  generateSampleVertical();
})();
