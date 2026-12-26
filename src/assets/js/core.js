(function () {
  "use strict";

  var THEME_KEY = "eyelysis_theme";
  var BANNER_DISMISS_KEY = "eyelysis_ar_banner_dismissed";
  var RECENT_KEY = "eyelysis_recent_tools_v1";

  function normalizeSearch(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/\s+/g, " ")
      .trim();
  }

  function applyTheme(theme) {
    var root = document.documentElement;
    var next = theme === "light" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}

    var btn = document.getElementById("theme-toggle-btn");
    if (btn) {
      var sunIcon = btn.querySelector("[data-icon='sun']");
      var moonIcon = btn.querySelector("[data-icon='moon']");
      if (sunIcon && moonIcon) {
        sunIcon.style.display = next === "dark" ? "inline-block" : "none";
        moonIcon.style.display = next === "light" ? "inline-block" : "none";
      }
      var labelDark = btn.getAttribute("data-label-dark") || "Switch to dark theme";
      var labelLight = btn.getAttribute("data-label-light") || "Switch to light theme";
      btn.setAttribute("aria-label", next === "dark" ? labelLight : labelDark);
      btn.setAttribute("title", next === "dark" ? labelLight : labelDark);
    }
  }

  function initThemeToggle() {
    var current = document.documentElement.getAttribute("data-theme") || "dark";
    applyTheme(current);
    var btn = document.getElementById("theme-toggle-btn");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var active = document.documentElement.getAttribute("data-theme") || "dark";
      applyTheme(active === "dark" ? "light" : "dark");
    });
  }

  function initMobileMenu() {
    var toggle = document.getElementById("mobile-menu-btn");
    var drawer = document.getElementById("mobile-drawer");
    if (!toggle || !drawer) return;

    var openLabel = toggle.getAttribute("data-label-open") || "Open navigation menu";
    var closeLabel = toggle.getAttribute("data-label-close") || "Close navigation menu";

    function closeDrawer() {
      drawer.setAttribute("hidden", "");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", openLabel);
    }
    function openDrawer() {
      drawer.removeAttribute("hidden");
      toggle.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-label", closeLabel);
    }

    toggle.addEventListener("click", function () {
      if (!drawer.hasAttribute("hidden")) closeDrawer();
      else openDrawer();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !drawer.hasAttribute("hidden")) {
        closeDrawer();
        toggle.focus();
      }
    });
    drawer.addEventListener("click", function (e) {
      if (e.target && e.target.closest && e.target.closest("a")) closeDrawer();
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth >= 1080 && !drawer.hasAttribute("hidden")) closeDrawer();
    });
  }

  function initArabicSuggestionBanner() {
    var banner = document.getElementById("ar-suggest-banner");
    if (!banner) return;
    if ((document.documentElement.getAttribute("lang") || "en") !== "en") return;
    try { if (localStorage.getItem(BANNER_DISMISS_KEY) === "1") return; } catch (e) {}
    if ((navigator.language || "").toLowerCase().indexOf("ar") === 0) {
      banner.removeAttribute("hidden");
    }
    var closeBtn = document.getElementById("ar-suggest-dismiss");
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        banner.setAttribute("hidden", "");
        try { localStorage.setItem(BANNER_DISMISS_KEY, "1"); } catch (e) {}
      });
    }
  }

  function initToolSearchAndFilters() {
    var input = document.getElementById("directory-search-input");
    var clearBtn = document.getElementById("directory-search-clear");
    var countEl = document.getElementById("directory-search-count");
    var filterCountEl = document.getElementById("directory-filter-count");
    var emptyMsg = document.getElementById("directory-search-empty");
    var homeRoot = document.getElementById("home-root");
    var cards = Array.prototype.slice.call(document.querySelectorAll("[data-tool-card]"));
    var filterBtns = Array.prototype.slice.call(document.querySelectorAll("[data-filter-cat]"));
    if (!input && !filterBtns.length) return;

    var activeCat = "all";
    var cardIndex = cards.map(function (card) {
      return {
        el: card,
        cat: card.getAttribute("data-tool-cat") || "",
        haystack: normalizeSearch(card.getAttribute("data-search") || "")
      };
    });

    function applyFilter() {
      var rawQ = input ? input.value : "";
      var q = normalizeSearch(rawQ);
      if (clearBtn) clearBtn.hidden = (rawQ.trim() === "");
      if (homeRoot) homeRoot.classList.toggle("is-searching", q.length > 0);

      var visible = 0;
      cardIndex.forEach(function (item) {
        var catOk = (activeCat === "all" || item.cat === activeCat);
        var qOk = (!q || item.haystack.indexOf(q) !== -1);
        var match = catOk && qOk;
        item.el.style.display = match ? "" : "none";
        if (match) visible += 1;
      });

      if (emptyMsg) {
        if (visible === 0) emptyMsg.removeAttribute("hidden");
        else emptyMsg.setAttribute("hidden", "");
      }

      if (countEl) {
        if (q) {
          var tplS = countEl.getAttribute("data-tpl-filtered") || "%SHOWN%";
          countEl.textContent = tplS.replace("%SHOWN%", String(visible)).replace("%TOTAL%", String(cards.length));
        } else {
          countEl.textContent = "";
        }
      }
      if (filterCountEl) {
        if (q || activeCat !== "all") {
          var tplF = filterCountEl.getAttribute("data-tpl-filtered") || "%SHOWN%";
          filterCountEl.textContent = tplF.replace("%SHOWN%", String(visible)).replace("%TOTAL%", String(cards.length));
        } else {
          filterCountEl.textContent = "";
        }
      }
    }

    if (input) {
      input.addEventListener("input", applyFilter);
    }
    if (clearBtn && input) {
      clearBtn.addEventListener("click", function () {
        input.value = "";
        input.focus();
        applyFilter();
      });
    }
    filterBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeCat = btn.getAttribute("data-filter-cat") || "all";
        filterBtns.forEach(function (b) {
          var act = b === btn;
          b.classList.toggle("is-active", act);
          b.setAttribute("aria-pressed", act ? "true" : "false");
        });
        applyFilter();
      });
    });

    if (input && window.URLSearchParams) {
      try {
        var qp = new URLSearchParams(window.location.search).get("q");
        if (qp && qp.trim()) {
          input.value = qp.trim();
          applyFilter();
        }
      } catch (e) {}
    }
  }

  function initRecentTools() {
    var lang = document.documentElement.getAttribute("lang") || "en";
    var storeKey = RECENT_KEY + "_" + lang;

    // 1. Record visit if on a tool page
    var ws = document.querySelector("[data-track-tool]");
    if (ws) {
      var slug = ws.getAttribute("data-tool-slug");
      var title = ws.getAttribute("data-tool-title");
      var url = ws.getAttribute("data-tool-url");
      if (slug && title && url) {
        try {
          var list = JSON.parse(localStorage.getItem(storeKey) || "[]");
          if (!Array.isArray(list)) list = [];
          list = list.filter(function (it) { return it && it.slug !== slug; });
          list.unshift({ slug: slug, title: title, url: url });
          localStorage.setItem(storeKey, JSON.stringify(list.slice(0, 3)));
        } catch (e) {}
      }
      return;
    }

    // 2. Render strip on homepage
    var bar = document.getElementById("recent-tools-bar");
    var box = document.getElementById("recent-tools-list");
    var clearBtn = document.getElementById("recent-tools-clear");
    if (!bar || !box) return;

    var items = [];
    try {
      items = JSON.parse(localStorage.getItem(storeKey) || "[]");
      if (!Array.isArray(items)) items = [];
    } catch (e) { items = []; }

    if (!items.length) return;

    while (box.firstChild) box.removeChild(box.firstChild);
    items.forEach(function (it) {
      if (!it || !it.url || !it.title) return;
      var a = document.createElement("a");
      a.className = "recent-chip";
      a.href = it.url;
      a.textContent = it.title;
      box.appendChild(a);
    });
    if (box.childNodes.length) bar.removeAttribute("hidden");

    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        try { localStorage.removeItem(storeKey); } catch (e) {}
        bar.setAttribute("hidden", "");
      });
    }
  }

  function initBackToTool() {
    var btn = document.getElementById("back-to-tool-btn");
    var ws = document.getElementById("tool-workspace");
    if (!btn || !ws) return;

    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function onScroll() {
      var rect = ws.getBoundingClientRect();
      if (rect.bottom < -120) btn.removeAttribute("hidden");
      else btn.setAttribute("hidden", "");
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    btn.addEventListener("click", function () {
      ws.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    });
  }

  function initContactForm() {
    var form = document.getElementById("eyelysis-contact-form");
    if (!form) return;
    var statusEl = document.getElementById("contact-form-status");
    var endpoint = (form.getAttribute("data-endpoint") || "").trim();
    var targetEmail = form.getAttribute("data-email") || "contact@eyelysis.com";

    function showStatus(msg, isError) {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = "form-status " + (isError ? "is-error" : "is-success");
      statusEl.removeAttribute("hidden");
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var nameEl = form.querySelector("[name='name']");
      var emailEl = form.querySelector("[name='email']");
      var topicEl = form.querySelector("[name='topic']");
      var messageEl = form.querySelector("[name='message']");
      if (!nameEl || !emailEl || !messageEl) return;

      var name = (nameEl.value || "").trim();
      var email = (emailEl.value || "").trim();
      var topic = topicEl ? (topicEl.value || "").trim() : "general";
      var message = (messageEl.value || "").trim();
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) {
        showStatus(form.getAttribute("data-msg-error") || "Please complete all required fields.", true);
        return;
      }

      if (endpoint) {
        fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify({ name: name, email: email, topic: topic, message: message })
        })
          .then(function (res) {
            if (!res.ok) throw new Error("Network error");
            form.reset();
            showStatus(form.getAttribute("data-msg-success") || "Message sent successfully.", false);
          })
          .catch(function () {
            var subject = encodeURIComponent("[EYELYSIS] " + topic + " — " + name);
            var body = encodeURIComponent("From: " + name + " (" + email + ")\n\n" + message);
            window.location.href = "mailto:" + targetEmail + "?subject=" + subject + "&body=" + body;
            showStatus(form.getAttribute("data-msg-fallback") || "Opening your email client.", false);
          });
      } else {
        var subject = encodeURIComponent("[EYELYSIS] " + topic + " — " + name);
        var body = encodeURIComponent("From: " + name + " (" + email + ")\n\n" + message);
        window.location.href = "mailto:" + targetEmail + "?subject=" + subject + "&body=" + body;
        showStatus(form.getAttribute("data-msg-fallback") || "Opening your email client.", false);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initThemeToggle();
    initMobileMenu();
    initArabicSuggestionBanner();
    initToolSearchAndFilters();
    initRecentTools();
    initBackToTool();
    initContactForm();
  });
})();
