(function () {
  "use strict";

  var THEME_KEY = "eyelysis_theme";
  var BANNER_DISMISS_KEY = "eyelysis_ar_banner_dismissed";

  function applyTheme(theme) {
    var root = document.documentElement;
    var next = theme === "light" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (e) {}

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
      var isOpen = !drawer.hasAttribute("hidden");
      if (isOpen) {
        closeDrawer();
      } else {
        openDrawer();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !drawer.hasAttribute("hidden")) {
        closeDrawer();
        toggle.focus();
      }
    });

    drawer.addEventListener("click", function (e) {
      if (e.target && e.target.closest && e.target.closest("a")) {
        closeDrawer();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 1140 && !drawer.hasAttribute("hidden")) {
        closeDrawer();
      }
    });
  }

  function initArabicSuggestionBanner() {
    var banner = document.getElementById("ar-suggest-banner");
    if (!banner) return;
    var pageLang = document.documentElement.getAttribute("lang") || "en";
    if (pageLang !== "en") return;

    var dismissed = false;
    try {
      dismissed = localStorage.getItem(BANNER_DISMISS_KEY) === "1";
    } catch (e) {}
    if (dismissed) return;

    var userLang = (navigator.language || "").toLowerCase();
    if (userLang.indexOf("ar") === 0) {
      banner.removeAttribute("hidden");
    }

    var closeBtn = document.getElementById("ar-suggest-dismiss");
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        banner.setAttribute("hidden", "");
        try {
          localStorage.setItem(BANNER_DISMISS_KEY, "1");
        } catch (e) {}
      });
    }
  }

  function initToolSearch() {
    var input = document.getElementById("directory-search-input");
    if (!input) return;
    var cards = Array.prototype.slice.call(document.querySelectorAll("[data-tool-card]"));
    var emptyMsg = document.getElementById("directory-search-empty");

    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      if (!cards.length) {
        if (emptyMsg) {
          if (q) {
            emptyMsg.removeAttribute("hidden");
          } else {
            emptyMsg.setAttribute("hidden", "");
          }
        }
        return;
      }

      var visible = 0;
      cards.forEach(function (card) {
        var haystack = (card.getAttribute("data-search") || "").toLowerCase();
        var match = !q || haystack.indexOf(q) !== -1;
        card.style.display = match ? "" : "none";
        if (match) visible += 1;
      });
      if (emptyMsg) {
        if (visible === 0) {
          emptyMsg.removeAttribute("hidden");
        } else {
          emptyMsg.setAttribute("hidden", "");
        }
      }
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
      var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      if (!name || !emailOk || !message) {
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
    initToolSearch();
    initContactForm();
  });
})();
