(function () {
  "use strict";

  var T = window.EYELYSIS_TOOL_I18N || {};
  function msg(k, fb) { return Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fb || k); }

  var MAX_FILES = 10;
  var MAX_BYTES = 25 * 1024 * 1024;
  var ALLOWED = { "image/png": 1, "image/jpeg": 1, "image/webp": 1, "image/gif": 1, "image/bmp": 1 };
  var EXT_MAP = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

  var queue = [];
  var activeCompareItem = null;
  var fbTimer = null;

  var app = document.getElementById("imgc-app");
  if (!app) return;

  var els = {
    dropzone: document.getElementById("imgc-dropzone"),
    browseBtn: document.getElementById("imgc-browse-btn"),
    fileInput: document.getElementById("imgc-file-input"),
    format: document.getElementById("imgc-format"),
    quality: document.getElementById("imgc-quality"),
    qualityVal: document.getElementById("imgc-quality-val"),
    maxWidth: document.getElementById("imgc-max-width"),
    matteWrap: document.getElementById("imgc-matte-wrap"),
    matte: document.getElementById("imgc-matte"),
    pngHint: document.getElementById("imgc-png-hint"),
    alert: document.getElementById("imgc-alert"),
    stFiles: document.getElementById("imgc-st-files"),
    stOrig: document.getElementById("imgc-st-orig"),
    stOut: document.getElementById("imgc-st-out"),
    stSaved: document.getElementById("imgc-st-saved"),
    queueBox: document.getElementById("imgc-queue"),
    empty: document.getElementById("imgc-empty"),
    btnSample: document.getElementById("imgc-load-sample"),
    btnClear: document.getElementById("imgc-clear"),
    btnDownloadAll: document.getElementById("imgc-download-all"),
    btnReprocess: document.getElementById("imgc-reprocess"),
    feedback: document.getElementById("imgc-feedback"),
    sampleBtns: Array.prototype.slice.call(document.querySelectorAll("[data-imgc-sample]")),
    cmpModal: document.getElementById("imgc-compare-modal"),
    cmpClose: document.getElementById("imgc-cmp-close"),
    cmpBefore: document.getElementById("imgc-cmp-before"),
    cmpAfter: document.getElementById("imgc-cmp-after"),
    cmpBeforeWrap: document.getElementById("imgc-cmp-before-wrap"),
    cmpSlider: document.getElementById("imgc-cmp-slider"),
    cmpMeta: document.getElementById("imgc-cmp-meta"),
    cmpDownload: document.getElementById("imgc-cmp-download")
  };

  function fmtBytes(b) {
    if (!Number.isFinite(b) || b <= 0) return "0 KB";
    if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(2) + " MB";
    return (b / 1024).toFixed(1) + " KB";
  }

  function showFb(text) {
    if (!els.feedback) return;
    els.feedback.textContent = text;
    if (fbTimer) window.clearTimeout(fbTimer);
    fbTimer = window.setTimeout(function () { els.feedback.textContent = ""; }, 3500);
  }

  function showAlert(text) {
    if (!els.alert) return;
    if (!text) { els.alert.hidden = true; els.alert.textContent = ""; return; }
    els.alert.hidden = false;
    els.alert.textContent = text;
  }

  function getSettings() {
    var mw = parseInt(els.maxWidth.value, 10);
    return {
      mime: els.format.value || "image/webp",
      quality: Math.max(0.1, Math.min(1, Number(els.quality.value) / 100)),
      maxWidth: (Number.isFinite(mw) && mw >= 64) ? mw : 0,
      matte: els.matte ? els.matte.value : "#FFFFFF"
    };
  }

  function updateControlHints() {
    var mime = els.format.value;
    if (els.qualityVal) els.qualityVal.textContent = els.quality.value + "%";
    if (els.matteWrap) els.matteWrap.hidden = (mime !== "image/jpeg");
    if (els.pngHint) els.pngHint.hidden = (mime !== "image/png");
    if (els.quality) els.quality.disabled = (mime === "image/png");
  }

  function compressImageObject(img, origName, settings) {
    return new Promise(function (resolve) {
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      if (!w || !h) { resolve(null); return; }
      if (settings.maxWidth > 0 && w > settings.maxWidth) {
        h = Math.max(1, Math.round(h * (settings.maxWidth / w)));
        w = settings.maxWidth;
      }
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext("2d");
      if (!ctx) { resolve(null); return; }
      if (settings.mime === "image/jpeg") {
        ctx.fillStyle = settings.matte || "#FFFFFF";
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(function (blob) {
        if (!blob) { resolve(null); return; }
        var actualMime = blob.type || settings.mime;
        var fellBack = (settings.mime === "image/webp" && actualMime !== "image/webp");
        var baseName = origName.replace(/\.[^.]+$/, "") || "image";
        var ext = EXT_MAP[actualMime] || EXT_MAP[settings.mime] || "png";
        resolve({
          blob: blob,
          outUrl: URL.createObjectURL(blob),
          outName: baseName + "-eyelysis." + ext,
          outSize: blob.size,
          width: w,
          height: h,
          fellBackWebp: fellBack
        });
      }, settings.mime, settings.quality);
    });
  }

  function revokeItemUrls(item, keepOrig) {
    if (!item) return;
    if (item.outUrl) URL.revokeObjectURL(item.outUrl);
    if (!keepOrig && item.origUrl) URL.revokeObjectURL(item.origUrl);
  }

  function closeCompareModal() {
    activeCompareItem = null;
    if (els.cmpModal) els.cmpModal.hidden = true;
  }

  function openCompareModal(item) {
    if (!item || !els.cmpModal) return;
    activeCompareItem = item;
    els.cmpBefore.src = item.origUrl;
    els.cmpAfter.src = item.outUrl;
    els.cmpSlider.value = "50";
    els.cmpBeforeWrap.style.clipPath = "inset(0 50% 0 0)";
    var pct = item.origSize > 0 ? ((1 - item.outSize / item.origSize) * 100) : 0;
    els.cmpMeta.textContent = item.width + "x" + item.height + " · " + fmtBytes(item.origSize) + " -> " + fmtBytes(item.outSize) + " (" + (pct >= 0 ? "-" : "+") + Math.abs(pct).toFixed(1) + "%)";
    els.cmpModal.hidden = false;
    if (els.cmpClose) els.cmpClose.focus();
  }

  function clearQueue() {
    closeCompareModal();
    queue.forEach(function (it) { revokeItemUrls(it, false); });
    queue = [];
    showAlert("");
    renderQueue();
  }

  function renderQueue() {
    while (els.queueBox.firstChild) els.queueBox.removeChild(els.queueBox.firstChild);
    if (!queue.length) {
      els.queueBox.appendChild(els.empty);
      els.stFiles.textContent = "0";
      els.stOrig.textContent = "0 KB";
      els.stOut.textContent = "0 KB";
      els.stSaved.textContent = "0%";
      els.btnDownloadAll.disabled = true;
      els.btnReprocess.disabled = true;
      return;
    }

    var totalOrig = 0, totalOut = 0;
    queue.forEach(function (item, idx) {
      totalOrig += item.origSize;
      totalOut += item.outSize;

      var card = document.createElement("div");
      card.className = "imgc-item";

      var thumb = document.createElement("img");
      thumb.className = "imgc-thumb";
      thumb.src = item.outUrl;
      thumb.alt = item.outName;
      thumb.width = 76;
      thumb.height = 58;

      var info = document.createElement("div");
      info.className = "imgc-item-info";

      var nameEl = document.createElement("div");
      nameEl.className = "imgc-item-name";
      nameEl.setAttribute("dir", "ltr");
      nameEl.textContent = item.outName;

      var meta = document.createElement("div");
      meta.className = "imgc-item-meta";
      meta.setAttribute("dir", "ltr");

      var dims = document.createElement("span");
      dims.textContent = item.width + "x" + item.height;

      var sizes = document.createElement("span");
      sizes.textContent = fmtBytes(item.origSize) + " -> " + fmtBytes(item.outSize);

      var pct = item.origSize > 0 ? ((1 - item.outSize / item.origSize) * 100) : 0;
      var badge = document.createElement("span");
      badge.className = "imgc-badge-save";
      badge.textContent = (pct >= 0 ? "-" : "+") + Math.abs(pct).toFixed(1) + "%";

      meta.appendChild(dims);
      meta.appendChild(sizes);
      meta.appendChild(badge);
      info.appendChild(nameEl);
      info.appendChild(meta);

      var acts = document.createElement("div");
      acts.className = "imgc-item-actions";

      var cmp = document.createElement("button");
      cmp.type = "button";
      cmp.className = "imgc-btn-secondary";
      cmp.textContent = msg("btnCompare");
      cmp.addEventListener("click", function () { openCompareModal(item); });

      var dl = document.createElement("button");
      dl.type = "button";
      dl.className = "imgc-btn-primary";
      dl.textContent = msg("btnDownload");
      dl.addEventListener("click", function () { triggerDownload(item); });

      var rm = document.createElement("button");
      rm.type = "button";
      rm.className = "imgc-btn-secondary";
      rm.textContent = msg("btnRemove");
      rm.addEventListener("click", function () {
        if (activeCompareItem === queue[idx]) closeCompareModal();
        revokeItemUrls(queue[idx], false);
        queue.splice(idx, 1);
        renderQueue();
      });

      acts.appendChild(cmp);
      acts.appendChild(dl);
      acts.appendChild(rm);
      card.appendChild(thumb);
      card.appendChild(info);
      card.appendChild(acts);
      els.queueBox.appendChild(card);
    });

    var totalPct = totalOrig > 0 ? ((1 - totalOut / totalOrig) * 100) : 0;
    els.stFiles.textContent = String(queue.length);
    els.stOrig.textContent = fmtBytes(totalOrig);
    els.stOut.textContent = fmtBytes(totalOut);
    els.stSaved.textContent = (totalPct >= 0 ? "-" : "+") + Math.abs(totalPct).toFixed(1) + "%";
    els.btnDownloadAll.disabled = false;
    els.btnReprocess.disabled = false;
  }

  function triggerDownload(item) {
    if (!item || !item.blob) return;
    var url = URL.createObjectURL(item.blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = item.outName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showFb(msg("fbDownloaded"));
  }

  function reprocessAll() {
    if (!queue.length) return;
    var settings = getSettings();
    var anyFallback = false;
    Promise.all(queue.map(function (item) {
      return compressImageObject(item.imgEl, item.origName, settings).then(function (res) {
        if (!res) return item;
        if (res.fellBackWebp) anyFallback = true;
        revokeItemUrls(item, true);
        item.blob = res.blob;
        item.outUrl = res.outUrl;
        item.outName = res.outName;
        item.outSize = res.outSize;
        item.width = res.width;
        item.height = res.height;
        return item;
      });
    })).then(function () {
      renderQueue();
      if (anyFallback) showAlert(msg("warnWebpFallback"));
      showFb(msg("fbReady").replace("{count}", String(queue.length)));
    });
  }

  function ingestFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var badNames = [];
    var bigNames = [];
    var failedNames = [];
    var capped = false;
    var valid = [];

    files.forEach(function (f) {
      if (!f || f.size <= 0 || !ALLOWED[f.type]) {
        badNames.push(f ? f.name : "file");
        return;
      }
      if (f.size > MAX_BYTES) {
        bigNames.push(f.name);
        return;
      }
      if (queue.length + valid.length >= MAX_FILES) {
        capped = true;
        return;
      }
      valid.push(f);
    });

    var alerts = [];
    if (badNames.length) alerts.push(msg("errUnsupported").replace("{names}", badNames.join(", ")));
    if (bigNames.length) alerts.push(msg("errTooLarge").replace("{names}", bigNames.join(", ")));
    if (capped) alerts.push(msg("errMaxFiles"));
    showAlert(alerts.join(" "));

    if (!valid.length) return;
    var settings = getSettings();
    var anyFallback = false;

    Promise.all(valid.map(function (file) {
      return new Promise(function (resolve) {
        var origUrl = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
          compressImageObject(img, file.name, settings).then(function (res) {
            if (!res) {
              URL.revokeObjectURL(origUrl);
              failedNames.push(file.name);
              resolve(null);
              return;
            }
            if (res.fellBackWebp) anyFallback = true;
            resolve({
              imgEl: img,
              origUrl: origUrl,
              origName: file.name,
              origSize: file.size,
              blob: res.blob,
              outUrl: res.outUrl,
              outName: res.outName,
              outSize: res.outSize,
              width: res.width,
              height: res.height
            });
          });
        };
        img.onerror = function () {
          URL.revokeObjectURL(origUrl);
          failedNames.push(file.name);
          resolve(null);
        };
        img.src = origUrl;
      });
    })).then(function (items) {
      var added = items.filter(Boolean);
      queue = queue.concat(added);
      renderQueue();
      if (failedNames.length) {
        alerts.push(msg("errDecodeFailed").replace("{names}", failedNames.join(", ")));
      }
      if (anyFallback) alerts.push(msg("warnWebpFallback"));
      if (alerts.length) showAlert(alerts.join(" "));
      if (added.length) showFb(msg("fbReady").replace("{count}", String(queue.length)));
    });
  }

  function generateProceduralSample(kind) {
    var isHero = kind !== "product";
    var w = isHero ? 1600 : 1200;
    var h = isHero ? 900 : 1200;
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    var ctx = c.getContext("2d");
    if (!ctx) return;

    var grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#191C22");
    grad.addColorStop(0.55, "#282D37");
    grad.addColorStop(1, "#383D46");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (var i = 0; i < 180; i++) {
      ctx.fillStyle = i % 3 === 0 ? "rgba(212,170,101,0.16)" : (i % 3 === 1 ? "rgba(241,211,150,0.10)" : "rgba(246,242,233,0.06)");
      ctx.beginPath();
      ctx.arc((i * 97) % w, (i * 61) % h, 18 + (i % 70), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "#D4AA65";
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, w - 96, h - 96);

    c.toBlob(function (pngBlob) {
      if (!pngBlob) return;
      var file = new File([pngBlob], isHero ? "eyelysis-hero-sample.png" : "eyelysis-product-sample.png", { type: "image/png" });
      ingestFiles([file]);
    }, "image/png");
  }

  /* Event Wiring */
  updateControlHints();
  els.format.addEventListener("change", function () { updateControlHints(); reprocessAll(); });
  els.quality.addEventListener("input", updateControlHints);
  els.quality.addEventListener("change", reprocessAll);
  els.maxWidth.addEventListener("change", reprocessAll);
  if (els.matte) els.matte.addEventListener("change", reprocessAll);

  els.fileInput.addEventListener("change", function () {
    ingestFiles(els.fileInput.files);
    els.fileInput.value = "";
  });

  if (els.browseBtn) {
    els.browseBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      els.fileInput.click();
    });
  }

  els.dropzone.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest("button, label, input")) return;
    els.fileInput.click();
  });

  els.dropzone.addEventListener("dragover", function (e) { e.preventDefault(); els.dropzone.classList.add("is-dragover"); });
  els.dropzone.addEventListener("dragleave", function () { els.dropzone.classList.remove("is-dragover"); });
  els.dropzone.addEventListener("drop", function (e) {
    e.preventDefault();
    els.dropzone.classList.remove("is-dragover");
    if (e.dataTransfer && e.dataTransfer.files) ingestFiles(e.dataTransfer.files);
  });

  els.sampleBtns.forEach(function (b) {
    b.addEventListener("click", function () { generateProceduralSample(b.getAttribute("data-imgc-sample")); });
  });
  if (els.btnSample) els.btnSample.addEventListener("click", function () { generateProceduralSample("hero"); });
  if (els.btnClear) els.btnClear.addEventListener("click", clearQueue);
  if (els.btnReprocess) els.btnReprocess.addEventListener("click", reprocessAll);
  if (els.btnDownloadAll) els.btnDownloadAll.addEventListener("click", function () {
    queue.forEach(function (item, idx) {
      window.setTimeout(function () { triggerDownload(item); }, idx * 220);
    });
  });

  /* Comparison Modal Controls */
  if (els.cmpSlider) {
    els.cmpSlider.addEventListener("input", function () {
      var rightPct = 100 - Number(els.cmpSlider.value);
      els.cmpBeforeWrap.style.clipPath = "inset(0 " + rightPct + "% 0 0)";
    });
  }
  if (els.cmpClose) els.cmpClose.addEventListener("click", closeCompareModal);
  if (els.cmpModal) {
    els.cmpModal.addEventListener("click", function (e) {
      if (e.target === els.cmpModal) closeCompareModal();
    });
  }
  if (els.cmpDownload) {
    els.cmpDownload.addEventListener("click", function () {
      if (activeCompareItem) triggerDownload(activeCompareItem);
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && els.cmpModal && !els.cmpModal.hidden) closeCompareModal();
  });

  /* Clean memory on navigation away */
  window.addEventListener("pagehide", function () {
    queue.forEach(function (it) { revokeItemUrls(it, false); });
  });
})();
