# EYELYSIS — Free Creative Intelligence Browser Tools

Static bilingual (`EN` at `/` + `AR` at `/ar/`) browser tools platform hosted on **GitHub Pages**, engineered with a zero-dependency Python Static Builder (`build.py`) and automated GitHub Actions deployment.

## Repository Structure

```text
.github/workflows/deploy.yml   # Auto-builds & deploys dist/ to GitHub Pages on push to main
build.py                       # Zero-dependency Python 3 static builder
src/
  config/site.json             # Domain, AdSense toggle, Contact form endpoint, 3 Hubs
  config/i18n.json             # Bilingual UI dictionary (EN / AR)
  templates/                   # base.html, home.html, hub.html, tool.html, legal.html, 404.html
  assets/css/core.css          # Obsidian-and-Gold design system (Dark/Light, RTL/LTR)
  assets/js/core.js            # Theme toggle, mobile drawer, AR banner, directory search, contact form
  assets/img/                  # Optimized logo.png, logo.webp, favicons, og-default.png
  pages/                       # AdSense trust pages (about, privacy-policy, terms, disclaimer, contact)
  tools/<slug>/                # Drop-in bilingual tools (meta.json, ui.html, tool.css, tool.js, content.en/ar.html)
  static/                      # CNAME, robots.txt, ads.txt, favicon.ico, .nojekyll
```

## Local Build & Preview

```bash
python3 build.py
python3 -m http.server --directory dist 8080
```

## GitHub Pages Setup (One-Time)

1. Push this repository to the `main` branch on GitHub.
2. Open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Ensure Custom Domain is set to `eyelysis.com` with **Enforce HTTPS** checked.
4. Once AdSense approves the site, update `src/static/ads.txt` and set `adsense.enabled = true` + your `clientId` and slot IDs inside `src/config/site.json`.
