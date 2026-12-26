#!/usr/bin/env python3
"""EYELYSIS Static Site Builder v1.5 — 100% Python Standard Library."""

import datetime
import html
import json
import math
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DIST = ROOT / "dist"

HUB_ICONS = {
    "bar-chart": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    "pen-tool": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="m12 19 7-7 3 3-7 7-3-3z"/><path d="m18 13-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="m2 2 7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>',
    "layers": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
}

CHEVRON_SVG = '<svg class="faq-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>'


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def write_file(rel_path: str, content: str) -> None:
    out = DIST / rel_path
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(content, encoding="utf-8")


def fill_template(tpl: str, mapping: dict) -> str:
    out = tpl
    for k, v in mapping.items():
        out = out.replace("{{" + k + "}}", str(v))
    return out


def page_url(lang: str, rel_path: str) -> str:
    clean = rel_path.strip("/")
    if lang == "ar":
        return f"/ar/{clean}/" if clean else "/ar/"
    return f"/{clean}/" if clean else "/"


def full_url(base_url: str, path: str) -> str:
    return base_url.rstrip("/") + path


def format_tool_count(count: int, t: dict) -> str:
    if count == 1:
        return t["toolCountSingular"].replace("{n}", "1")
    return t["toolCountPlural"].replace("{n}", str(count))


def word_count(html_str: str) -> int:
    txt = re.sub(r"<[^>]+>", " ", html_str)
    txt = re.sub(r"&[a-zA-Z0-9#]+;", " ", txt)
    return len([w for w in re.split(r"\s+", txt.strip()) if w])


def load_tools(site: dict) -> list:
    tools_dir = SRC / "tools"
    valid_hubs = {h["id"] for h in site["hubs"]}
    tools = []
    if not tools_dir.exists():
        return tools

    required_keys = ["slug", "category", "titleEn", "titleAr", "descriptionEn", "descriptionAr"]
    for folder in sorted(tools_dir.iterdir()):
        if not folder.is_dir() or folder.name.startswith("."):
            continue
        meta_path = folder / "meta.json"
        if not meta_path.exists():
            print(f"[ERROR] Missing meta.json in {folder}", file=sys.stderr)
            sys.exit(1)
        meta = read_json(meta_path)
        for k in required_keys:
            if not meta.get(k):
                print(f"[ERROR] Missing required key '{k}' in {meta_path}", file=sys.stderr)
                sys.exit(1)
        if meta["category"] not in valid_hubs:
            print(f"[ERROR] Unknown category '{meta['category']}' in {meta_path}", file=sys.stderr)
            sys.exit(1)
        meta["_dir"] = folder
        tools.append(meta)

    featured_order = site.get("featuredOrder", [])
    order_map = {slug: idx for idx, slug in enumerate(featured_order)}
    tools.sort(key=lambda t: (order_map.get(t["slug"], 9999), t["slug"]))
    return tools


def render_breadcrumb(items: list, aria_label: str) -> str:
    parts = []
    for idx, (label, href) in enumerate(items):
        if idx > 0:
            parts.append('<span aria-hidden="true">/</span>')
        if href and idx < len(items) - 1:
            parts.append(f'<a href="{href}">{html.escape(label)}</a>')
        else:
            parts.append(f'<span aria-current="page">{html.escape(label)}</span>')
    return f'<nav class="breadcrumb" aria-label="{html.escape(aria_label)}">' + " ".join(parts) + "</nav>"


def build_breadcrumb_schema(base_url: str, items: list) -> dict:
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {
                "@type": "ListItem",
                "position": idx + 1,
                "name": label,
                "item": full_url(base_url, href),
            }
            for idx, (label, href) in enumerate(items)
        ],
    }


def render_hub_cards(site: dict, t: dict, tools: list, lang: str) -> str:
    arrow = "&larr;" if lang == "ar" else "&rarr;"
    cards = []
    for hub in site["hubs"]:
        count = sum(1 for item in tools if item["category"] == hub["id"])
        title = hub["titleAr"] if lang == "ar" else hub["titleEn"]
        desc = hub["descAr"] if lang == "ar" else hub["descEn"]
        href = page_url(lang, hub["id"])
        icon_svg = HUB_ICONS.get(hub.get("icon", "layers"), HUB_ICONS["layers"])
        count_badge = f'<span class="badge-pill">{html.escape(format_tool_count(count, t))}</span>' if count > 0 else ""
        cards.append(f"""<a class="hub-card" href="{href}">
  <div class="card-meta-row">
    <span class="card-icon-badge">{icon_svg}</span>
    {count_badge}
  </div>
  <h3>{html.escape(title)}</h3>
  <p>{html.escape(desc)}</p>
  <span class="card-cta">{html.escape(t["exploreHubCta"])} {arrow}</span>
</a>""")
    return "\n".join(cards)


def render_filter_pills(site: dict, t: dict, tools: list, lang: str) -> str:
    pills = [
        f'<button type="button" class="filter-pill is-active" data-filter-cat="all" aria-pressed="true">'
        f'<span>{html.escape(t["filterAll"])}</span>'
        f'<span class="filter-pill-count">({len(tools)})</span></button>'
    ]
    for hub in site["hubs"]:
        cnt = sum(1 for item in tools if item["category"] == hub["id"])
        label = hub["shortAr"] if lang == "ar" else hub["shortEn"]
        pills.append(
            f'<button type="button" class="filter-pill" data-filter-cat="{hub["id"]}" aria-pressed="false">'
            f'<span>{html.escape(label)}</span>'
            f'<span class="filter-pill-count">({cnt})</span></button>'
        )
    return "\n".join(pills)


def render_tool_cards(site: dict, t: dict, tools: list, lang: str) -> str:
    if not tools:
        return f'<div class="empty-state-box">{html.escape(t["emptyToolsHub"])}</div>'
    arrow = "&larr;" if lang == "ar" else "&rarr;"
    hub_map = {h["id"]: (h["shortAr"] if lang == "ar" else h["shortEn"]) for h in site["hubs"]}
    cards = []
    for item in tools:
        title = item["h1Ar"] if (lang == "ar" and item.get("h1Ar")) else (
            item["h1En"] if (lang == "en" and item.get("h1En")) else (
                item["titleAr"] if lang == "ar" else item["titleEn"]
            )
        )
        desc = (item.get("summaryAr") or item["descriptionAr"]) if lang == "ar" else (item.get("summaryEn") or item["descriptionEn"])
        href = page_url(lang, f'tools/{item["slug"]}')
        cat_label = hub_map.get(item["category"], item["category"])
        keywords = " ".join(item.get("keywordsAr" if lang == "ar" else "keywordsEn", []))
        haystack = html.escape(f'{title} {desc} {cat_label} {item["slug"]} {keywords}')
        thumb_path = item.get("thumbnail") or f'/assets/img/tools/{item["slug"]}.webp'
        media_html = (
            f'<div class="tool-card-media">'
            f'<img src="{thumb_path}" alt="{html.escape(title)}" width="1200" height="675" loading="lazy" class="tool-card-thumb">'
            f'</div>'
        )
        cards.append(f"""<a class="tool-card" href="{href}" data-tool-card data-tool-cat="{item["category"]}" data-search="{haystack}">
  {media_html}
  <div class="tool-card-body">
    <div class="card-meta-row">
      <span class="badge-pill">{html.escape(cat_label)}</span>
    </div>
    <h3>{html.escape(title)}</h3>
    <p>{html.escape(desc)}</p>
    <span class="card-cta">{html.escape(t["openToolCta"])} {arrow}</span>
  </div>
</a>""")
    return '<div class="tools-grid">\n' + "\n".join(cards) + "\n</div>"


def render_ad_slot(site: dict, t: dict, slot_key: str) -> str:
    ads = site.get("adsense", {})
    if not ads.get("enabled") or not ads.get("clientId"):
        return ""
    slot_id = ads.get("slots", {}).get(slot_key, "")
    if not slot_id:
        return ""
    return (
        f'<aside class="ad-slot-shell" aria-label="{html.escape(t["adLabel"])}">'
        f'<span class="ad-slot-label">{html.escape(t["adLabel"])}</span>'
        f'<ins class="adsbygoogle" style="display:block" data-ad-client="{ads["clientId"]}" '
        f'data-ad-slot="{slot_id}" data-ad-format="auto" data-full-width-responsive="true"></ins>'
        f'<script>(adsbygoogle = window.adsbygoogle || []).push({{}});</script>'
        f'</aside>'
    )


def convert_faq_section_to_accordion(editorial_html: str) -> str:
    """Upgrade the FAQ section's <h3>/<p> pairs into accessible native <details>/<summary> accordions."""
    pattern = re.compile(
        r'(<section>\s*<h2[^>]*>(?:Frequently Asked Questions|الأسئلة الشائعة)</h2>)([\s\S]*?)(</section>)',
        re.IGNORECASE,
    )
    m = pattern.search(editorial_html)
    if not m:
        return editorial_html
    head, body, tail = m.group(1), m.group(2), m.group(3)
    pairs = re.findall(r'<h3>([\s\S]*?)</h3>\s*<p>([\s\S]*?)</p>', body)
    if not pairs:
        return editorial_html
    items = []
    for idx, (q, a) in enumerate(pairs):
        open_attr = " open" if idx == 0 else ""
        items.append(
            f'  <details class="faq-item"{open_attr}>\n'
            f'    <summary class="faq-summary"><span>{q.strip()}</span>{CHEVRON_SVG}</summary>\n'
            f'    <div class="faq-answer"><p>{a.strip()}</p></div>\n'
            f'  </details>'
        )
    new_sec = head + '\n  <div class="faq-accordion">\n' + "\n".join(items) + "\n  </div>\n" + tail
    return editorial_html[:m.start()] + new_sec + editorial_html[m.end():]


def enhance_editorial_html(editorial_html: str, site: dict, t: dict) -> tuple:
    """Add section H2 IDs, build Quick-Jump Mini TOC, upgrade FAQ accordion, and inject mid-article ad."""
    toc_items = []
    sec_idx = [0]

    def add_h2_id(match):
        sec_idx[0] += 1
        sid = f"sec-{sec_idx[0]}"
        inner = match.group(1).strip()
        plain = re.sub(r"<[^>]+>", "", inner)
        toc_items.append((sid, plain))
        return f'<h2 id="{sid}">{inner}</h2>'

    html_out = re.sub(r"<h2>([\s\S]*?)</h2>", add_h2_id, editorial_html)
    html_out = convert_faq_section_to_accordion(html_out)

    # Inject mid-article AdSense slot cleanly after section 2 when enabled
    mid_ad = render_ad_slot(site, t, "editorialMid")
    if mid_ad:
        sec_ends = [m.end() for m in re.finditer(r"</section>", html_out)]
        if len(sec_ends) >= 3:
            pos = sec_ends[1]
            html_out = html_out[:pos] + "\n" + mid_ad + "\n" + html_out[pos:]

    toc_html = ""
    if len(toc_items) >= 3:
        links = "".join(f'<li><a href="#{sid}">{label}</a></li>' for sid, label in toc_items)
        toc_html = (
            f'<nav class="editorial-toc" aria-label="{html.escape(t["tocTitle"])}">'
            f'<span class="editorial-toc-title">{html.escape(t["tocTitle"])}</span>'
            f'<ul class="editorial-toc-list">{links}</ul>'
            f'</nav>'
        )
    mins = max(2, round(word_count(editorial_html) / 200))
    return html_out, toc_html, mins


def resolve_tool_i18n(ui_html: str, ui_strings: dict) -> str:
    def repl(m):
        key = m.group(1).strip()
        return html.escape(str(ui_strings.get(key, "")))
    return re.sub(r"\{\{\s*i18n\.([a-zA-Z0-9_.-]+)\s*\}\}", repl, ui_html)


def render_contact_form(site: dict, t: dict) -> str:
    endpoint = html.escape(site.get("contactForm", {}).get("actionUrl", ""))
    email = html.escape(site.get("contactEmail", "contact@eyelysis.com"))
    return f"""<form id="eyelysis-contact-form" class="contact-form" data-endpoint="{endpoint}" data-email="{email}" data-msg-error="{html.escape(t['contactErr'])}" data-msg-success="{html.escape(t['contactOk'])}" data-msg-fallback="{html.escape(t['contactFallback'])}" novalidate>
  <h2>{html.escape(t['contactFormTitle'])}</h2>
  <div class="contact-field">
    <label for="contact-name">{html.escape(t['contactName'])}</label>
    <input id="contact-name" name="name" type="text" required class="contact-input">
  </div>
  <div class="contact-field">
    <label for="contact-email">{html.escape(t['contactEmail'])}</label>
    <input id="contact-email" name="email" type="email" required class="contact-input" dir="ltr">
  </div>
  <div class="contact-field">
    <label for="contact-topic">{html.escape(t['contactTopic'])}</label>
    <select id="contact-topic" name="topic" class="contact-input">
      <option value="general">{html.escape(t['topicGeneral'])}</option>
      <option value="bug">{html.escape(t['topicBug'])}</option>
      <option value="suggestion">{html.escape(t['topicSuggestion'])}</option>
    </select>
  </div>
  <div class="contact-field">
    <label for="contact-message">{html.escape(t['contactMessage'])}</label>
    <textarea id="contact-message" name="message" rows="5" required class="contact-input"></textarea>
  </div>
  <div>
    <button type="submit" class="btn-primary">{html.escape(t['contactSubmit'])}</button>
  </div>
  <p id="contact-form-status" class="form-status" role="status" aria-live="polite" hidden></p>
</form>"""


def build_base_page(
    site: dict, i18n: dict, base_tpl: str, lang: str, rel_path: str,
    title: str, meta_desc: str, main_content: str, schemas: list,
    active_nav: str = "", og_image: str = "", og_type: str = "website",
    extra_styles: str = "", extra_scripts: str = "", is_404: bool = False
) -> str:
    t = i18n[lang]
    base_url = site["baseUrl"]
    other_lang = "ar" if lang == "en" else "en"
    cur_path = "/404.html" if is_404 else page_url(lang, rel_path)
    other_path = page_url(other_lang, rel_path) if not is_404 else "/ar/"
    en_full = full_url(base_url, page_url("en", rel_path))
    ar_full = full_url(base_url, page_url("ar", rel_path))

    nav_items = [
        ("home", t["navHome"], page_url(lang, "")),
    ]
    for hub in site["hubs"]:
        nav_items.append((hub["id"], hub["shortAr"] if lang == "ar" else hub["shortEn"], page_url(lang, hub["id"])))
    nav_items.extend([
        ("about", t["navAbout"], page_url(lang, "about")),
        ("contact", t["navContact"], page_url(lang, "contact")),
    ])

    nav_links = "\n        ".join(
        f'<a class="nav-link{" is-active" if key == active_nav else ""}" href="{href}">{html.escape(lbl)}</a>'
        for key, lbl, href in nav_items
    )
    footer_hub_links = "\n            ".join(
        f'<li><a href="{page_url(lang, h["id"])}">{html.escape(h["titleAr"] if lang == "ar" else h["titleEn"])}</a></li>'
        for h in site["hubs"]
    )

    ar_banner = ""
    if lang == "en" and not is_404:
        ar_banner = (
            f'<div id="ar-suggest-banner" class="lang-suggest-banner" hidden>\n'
            f'    <div class="container lang-suggest-inner">\n'
            f'      <span dir="rtl">هذه الصفحة متوفرة أيضاً باللغة العربية الاحترافية.</span>\n'
            f'      <div class="lang-suggest-actions">\n'
            f'        <a class="btn-primary btn-sm" href="{other_path}" hreflang="ar">الانتقال للنسخة العربية</a>\n'
            f'        <button type="button" id="ar-suggest-dismiss" class="btn-outline btn-sm" aria-label="Dismiss language suggestion">&times;</button>\n'
            f'      </div>\n'
            f'    </div>\n'
            f'  </div>'
        )

    ads_head = ""
    ads = site.get("adsense", {})
    if ads.get("enabled") and ads.get("clientId"):
        ads_head = f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={ads["clientId"]}" crossorigin="anonymous"></script>'

    json_ld_html = "\n  ".join(
        f'<script type="application/ld+json">{json.dumps(s, ensure_ascii=False)}</script>'
        for s in schemas
    )

    fonts_href = (
        "https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap"
        if lang == "ar"
        else "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Serif+Display:wght@600;700&display=swap"
    )

    og_img_full = full_url(base_url, og_image or site["logo"]["ogDefault"])
    canonical_link = "" if is_404 else f'<link rel="canonical" href="{full_url(base_url, cur_path)}">'
    hreflang_links = "" if is_404 else (
        f'<link rel="alternate" hreflang="en" href="{en_full}">\n  '
        f'<link rel="alternate" hreflang="ar" href="{ar_full}">\n  '
        f'<link rel="alternate" hreflang="x-default" href="{en_full}">'
    )

    return fill_template(base_tpl, {
        "lang": lang,
        "dir": "rtl" if lang == "ar" else "ltr",
        "page_title": html.escape(title),
        "meta_desc": html.escape(meta_desc),
        "robots_meta": '<meta name="robots" content="noindex, follow">' if is_404 else '<meta name="robots" content="index, follow">',
        "canonical_link": canonical_link,
        "hreflang_links": hreflang_links,
        "site_name": html.escape(site["siteName"]),
        "tagline": html.escape(site["tagline"]),
        "og_type": og_type,
        "page_url": full_url(base_url, cur_path),
        "og_locale": "ar_AR" if lang == "ar" else "en_US",
        "og_image": og_img_full,
        "fonts_href": fonts_href,
        "extra_styles": extra_styles,
        "adsense_head": ads_head,
        "json_ld_blocks": json_ld_html,
        "skip_to_content": html.escape(t["skipToContent"]),
        "ar_suggest_banner": ar_banner,
        "home_url": page_url(lang, ""),
        "brand_alt": html.escape(t["brandAlt"]),
        "nav_main_aria": html.escape(t["navMainAria"]),
        "nav_mobile_aria": html.escape(t["navMobileAria"]),
        "nav_links": nav_links,
        "mobile_nav_links": nav_links,
        "counterpart_url": other_path,
        "counterpart_lang": other_lang,
        "lang_switch_aria": html.escape(t["langSwitchAria"]),
        "lang_switch_label": html.escape(t["langSwitchLabel"]),
        "switch_light": html.escape(t["switchLight"]),
        "switch_dark": html.escape(t["switchDark"]),
        "open_menu_label": html.escape(t["openMenuLabel"]),
        "close_menu_label": html.escape(t["closeMenuLabel"]),
        "main_content": main_content,
        "footer_bio": html.escape(t["footerBio"]),
        "footer_col_domains": html.escape(t["footerColDomains"]),
        "footer_hub_links": footer_hub_links,
        "footer_col_company": html.escape(t["footerColCompany"]),
        "about_url": page_url(lang, "about"),
        "contact_url": page_url(lang, "contact"),
        "privacy_url": page_url(lang, "privacy-policy"),
        "terms_url": page_url(lang, "terms"),
        "disclaimer_url": page_url(lang, "disclaimer"),
        "footer_about": html.escape(t["footerAbout"]),
        "footer_contact": html.escape(t["footerContact"]),
        "footer_col_legal": html.escape(t["footerColLegal"]),
        "footer_privacy": html.escape(t["footerPrivacy"]),
        "footer_terms": html.escape(t["footerTerms"]),
        "footer_disclaimer": html.escape(t["footerDisclaimer"]),
        "year": str(datetime.date.today().year),
        "footer_rights": html.escape(t["footerRights"]),
        "footer_local_note": html.escape(t["footerLocalNote"]),
        "extra_scripts": extra_scripts,
    })


def generate_sitemap(base_url: str, url_pairs: list, lastmod: str) -> str:
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ]
    for rel_path, priority in url_pairs:
        en_loc = full_url(base_url, page_url("en", rel_path))
        ar_loc = full_url(base_url, page_url("ar", rel_path))
        for loc in (en_loc, ar_loc):
            lines.append("  <url>")
            lines.append(f"    <loc>{loc}</loc>")
            lines.append(f"    <lastmod>{lastmod}</lastmod>")
            lines.append(f'    <xhtml:link rel="alternate" hreflang="en" href="{en_loc}"/>')
            lines.append(f'    <xhtml:link rel="alternate" hreflang="ar" href="{ar_loc}"/>')
            lines.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{en_loc}"/>')
            lines.append(f"    <priority>{priority}</priority>")
            lines.append("  </url>")
    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


def main() -> None:
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir(parents=True)

    # Copy static assets & root files
    shutil.copytree(SRC / "assets", DIST / "assets")
    if (SRC / "static").exists():
        for item in (SRC / "static").iterdir():
            dest = DIST / item.name
            if item.is_dir():
                shutil.copytree(item, dest)
            else:
                shutil.copy2(item, dest)

    site = read_json(SRC / "config/site.json")
    i18n = read_json(SRC / "config/i18n.json")
    base_tpl = (SRC / "templates/base.html").read_text(encoding="utf-8")
    home_tpl = (SRC / "templates/home.html").read_text(encoding="utf-8")
    hub_tpl = (SRC / "templates/hub.html").read_text(encoding="utf-8")
    tool_tpl = (SRC / "templates/tool.html").read_text(encoding="utf-8")
    legal_tpl = (SRC / "templates/legal.html").read_text(encoding="utf-8")
    nf_tpl = (SRC / "templates/404.html").read_text(encoding="utf-8")

    tools = load_tools(site)
    tools_by_slug = {item["slug"]: item for item in tools}
    base_url = site["baseUrl"]
    today = datetime.date.today().isoformat()

    org_schema = {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": site["siteName"],
        "url": base_url,
        "logo": full_url(base_url, site["logo"]["icon512"]),
        "email": site["contactEmail"],
    }

    url_pairs = []
    pages_built = 0

    # 1. Homepages (EN + AR)
    url_pairs.append(("", "1.0"))
    for lang in ("en", "ar"):
        t = i18n[lang]
        home_body = fill_template(home_tpl, {
            "hero_badge": html.escape(t["heroBadge"]),
            "hero_title_html": t["heroTitleHtml"],
            "hero_subtitle": html.escape(t["heroSubtitle"]),
            "hero_cta_primary": html.escape(t["heroCtaPrimary"]),
            "hero_cta_secondary": html.escape(t["heroCtaSecondary"]),
            "privacy_url": page_url(lang, "privacy-policy"),
            "search_label": html.escape(t["searchLabel"]),
            "search_placeholder": html.escape(t["searchPlaceholder"]),
            "search_clear_label": html.escape(t["searchClearLabel"]),
            "search_count_all": html.escape(t["searchCountAll"]),
            "search_count_filtered": html.escape(t["searchCountFiltered"]),
            "recent_title": html.escape(t["recentTitle"]),
            "recent_clear": html.escape(t["recentClear"]),
            "aria_platform_guarantees": html.escape(t["ariaPlatformGuarantees"]),
            "pillar1_title": html.escape(t["pillar1Title"]),
            "pillar1_desc": html.escape(t["pillar1Desc"]),
            "pillar2_title": html.escape(t["pillar2Title"]),
            "pillar2_desc": html.escape(t["pillar2Desc"]),
            "pillar3_title": html.escape(t["pillar3Title"]),
            "pillar3_desc": html.escape(t["pillar3Desc"]),
            "hubs_tag": html.escape(t["hubsTag"]),
            "hubs_title": html.escape(t["hubsTitle"]),
            "hubs_sub": html.escape(t["hubsSub"]),
            "hubs_cards": render_hub_cards(site, t, tools, lang),
            "featured_tag": html.escape(t["featuredTag"]),
            "featured_title": html.escape(t["featuredTitle"]),
            "featured_sub": html.escape(t["featuredSub"]),
            "filter_aria": html.escape(t["filterAria"]),
            "category_filter_pills": render_filter_pills(site, t, tools, lang),
            "tools_directory_html": render_tool_cards(site, t, tools, lang),
            "search_no_results": html.escape(t["searchNoResults"]),
        })
        website_schema = {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": site["siteName"],
            "url": full_url(base_url, page_url(lang, "")),
            "inLanguage": lang,
        }
        out_html = build_base_page(
            site, i18n, base_tpl, lang, "",
            t["homeTitle"], t["homeMetaDesc"], home_body,
            [org_schema, website_schema], active_nav="home"
        )
        write_file("ar/index.html" if lang == "ar" else "index.html", out_html)
        pages_built += 1

    # 2. Category Hubs (EN + AR) with CollectionPage + ItemList Schema
    for hub in site["hubs"]:
        hid = hub["id"]
        url_pairs.append((hid, "0.9"))
        hub_tools = [item for item in tools if item["category"] == hid]
        for lang in ("en", "ar"):
            t = i18n[lang]
            h_title = hub["titleAr"] if lang == "ar" else hub["titleEn"]
            h_desc = hub["descAr"] if lang == "ar" else hub["descEn"]
            h_meta = hub["metaDescAr"] if lang == "ar" else hub["metaDescEn"]
            crumbs = [(t["navHome"], page_url(lang, "")), (h_title, page_url(lang, hid))]
            hub_body = fill_template(hub_tpl, {
                "breadcrumb_html": render_breadcrumb(crumbs, t["breadcrumbAria"]),
                "hub_title": html.escape(h_title),
                "hub_desc": html.escape(h_desc),
                "search_label": html.escape(t["searchLabel"]),
                "search_placeholder": html.escape(t["searchPlaceholder"]),
                "search_clear_label": html.escape(t["searchClearLabel"]),
                "search_count_all": html.escape(t["searchCountAll"]),
                "search_count_filtered": html.escape(t["searchCountFiltered"]),
                "featured_title": html.escape(t["featuredTitle"]),
                "hub_tools_html": render_tool_cards(site, t, hub_tools, lang),
                "search_no_results": html.escape(t["searchNoResults"]),
            })
            coll_schema = {
                "@context": "https://schema.org",
                "@type": "CollectionPage",
                "name": h_title,
                "description": h_meta,
                "url": full_url(base_url, page_url(lang, hid)),
                "inLanguage": lang,
                "mainEntity": {
                    "@type": "ItemList",
                    "itemListElement": [
                        {
                            "@type": "ListItem",
                            "position": idx + 1,
                            "name": (item.get("h1Ar") or item["titleAr"]) if lang == "ar" else (item.get("h1En") or item["titleEn"]),
                            "url": full_url(base_url, page_url(lang, f'tools/{item["slug"]}')),
                        }
                        for idx, item in enumerate(hub_tools)
                    ],
                },
            }
            out_html = build_base_page(
                site, i18n, base_tpl, lang, hid,
                f"{h_title} | {site['siteName']}", h_meta, hub_body,
                [build_breadcrumb_schema(base_url, crumbs), coll_schema], active_nav=hid
            )
            write_file(f"ar/{hid}/index.html" if lang == "ar" else f"{hid}/index.html", out_html)
            pages_built += 1

    # 3. Legal & Trust Pages (EN + AR) with AboutPage / ContactPage Schema
    for pfile in sorted((SRC / "pages").glob("*.json")):
        pdata = read_json(pfile)
        slug = pdata["slug"]
        url_pairs.append((slug, "0.5"))
        for lang in ("en", "ar"):
            t = i18n[lang]
            p_title = pdata["titleAr"] if lang == "ar" else pdata["titleEn"]
            p_desc = pdata.get("descAr" if lang == "ar" else "descEn", p_title)
            p_h1 = pdata["h1Ar"] if lang == "ar" else pdata["h1En"]
            p_body = pdata["bodyAr"] if lang == "ar" else pdata["bodyEn"]
            crumbs = [(t["navHome"], page_url(lang, "")), (p_h1, page_url(lang, slug))]
            contact_block = render_contact_form(site, t) if pdata.get("isContact") else ""
            legal_body = fill_template(legal_tpl, {
                "breadcrumb_html": render_breadcrumb(crumbs, t["breadcrumbAria"]),
                "legal_h1": html.escape(p_h1),
                "updated_label": html.escape(t["updatedLabel"]),
                "updated_date": html.escape(pdata.get("updated", today)),
                "legal_body": p_body,
                "contact_form_block": contact_block,
            })
            schemas = [build_breadcrumb_schema(base_url, crumbs)]
            if slug == "about":
                schemas.append({
                    "@context": "https://schema.org",
                    "@type": "AboutPage",
                    "name": p_h1,
                    "description": p_desc,
                    "url": full_url(base_url, page_url(lang, slug)),
                    "inLanguage": lang,
                })
            elif slug == "contact":
                schemas.append({
                    "@context": "https://schema.org",
                    "@type": "ContactPage",
                    "name": p_h1,
                    "description": p_desc,
                    "url": full_url(base_url, page_url(lang, slug)),
                    "inLanguage": lang,
                })
            out_html = build_base_page(
                site, i18n, base_tpl, lang, slug,
                p_title, p_desc, legal_body, schemas, active_nav=slug
            )
            write_file(f"ar/{slug}/index.html" if lang == "ar" else f"{slug}/index.html", out_html)
            pages_built += 1

    # 4. Individual Interactive Tools (EN + AR)
    hub_lookup = {h["id"]: h for h in site["hubs"]}
    for item in tools:
        slug = item["slug"]
        tdir = item["_dir"]
        url_pairs.append((f"tools/{slug}", "0.85"))

        # Copy tool CSS & JS into dist/assets/tools/<slug>/
        asset_out = DIST / "assets/tools" / slug
        asset_out.mkdir(parents=True, exist_ok=True)
        shutil.copy2(tdir / "tool.css", asset_out / "tool.css")
        shutil.copy2(tdir / "tool.js", asset_out / "tool.js")

        raw_ui = (tdir / "ui.html").read_text(encoding="utf-8")
        hub = hub_lookup[item["category"]]
        rel_tools = [tools_by_slug[s] for s in item.get("relatedSlugs", []) if s in tools_by_slug and s != slug]

        for lang in ("en", "ar"):
            t = i18n[lang]
            ui_strings = item.get("uiStrings", {}).get(lang, {})
            resolved_ui = resolve_tool_i18n(raw_ui, ui_strings)
            raw_editorial = (tdir / f"content.{lang}.html").read_text(encoding="utf-8")
            enhanced_editorial, toc_html, read_mins = enhance_editorial_html(raw_editorial, site, t)

            t_title = item["titleAr"] if lang == "ar" else item["titleEn"]
            t_desc = item["descriptionAr"] if lang == "ar" else item["descriptionEn"]
            t_h1 = (item.get("h1Ar") or t_title) if lang == "ar" else (item.get("h1En") or t_title)
            t_sum = (item.get("summaryAr") or t_desc) if lang == "ar" else (item.get("summaryEn") or t_desc)
            hub_title = hub["titleAr"] if lang == "ar" else hub["titleEn"]
            hub_short = hub["shortAr"] if lang == "ar" else hub["shortEn"]
            rel_url = page_url(lang, f"tools/{slug}")

            crumbs = [
                (t["navHome"], page_url(lang, "")),
                (hub_title, page_url(lang, hub["id"])),
                (t_h1, rel_url),
            ]
            related_html = ""
            if rel_tools:
                related_html = (
                    f'<section class="related-section" aria-labelledby="related-tools-heading">\n'
                    f'  <h2 id="related-tools-heading">{html.escape(t["relatedTitle"])}</h2>\n'
                    f'  {render_tool_cards(site, t, rel_tools[:4], lang)}\n'
                    f'</section>'
                )

            tool_body = fill_template(tool_tpl, {
                "breadcrumb_html": render_breadcrumb(crumbs, t["breadcrumbAria"]),
                "tool_h1": html.escape(t_h1),
                "tool_summary": html.escape(t_sum),
                "tool_slug": html.escape(slug),
                "tool_cat_label": html.escape(hub_short),
                "tool_rel_url": rel_url,
                "tool_ui_html": resolved_ui,
                "privacy_badge": html.escape(t["privacyBadge"]),
                "ad_after_tool": render_ad_slot(site, t, "toolAfterResults"),
                "reading_time_text": html.escape(t["readingTime"].replace("{n}", str(read_mins))),
                "reviewed_by": html.escape(t["reviewedBy"]),
                "updated_label": html.escape(t["updatedLabel"]),
                "updated_date": today,
                "editorial_toc_html": toc_html,
                "tool_editorial_html": enhanced_editorial,
                "related_tools_section": related_html,
                "back_to_tool": html.escape(t["backToTool"]),
            })

            app_schema = {
                "@context": "https://schema.org",
                "@type": "SoftwareApplication",
                "name": t_h1,
                "description": t_desc,
                "url": full_url(base_url, rel_url),
                "applicationCategory": "BusinessApplication" if item["category"] == "data-analytics" else "DesignApplication",
                "operatingSystem": "Web Browser",
                "inLanguage": lang,
                "softwareVersion": item.get("version", "1.0.0"),
                "dateModified": today,
                "author": {"@type": "Organization", "name": site["siteName"], "url": base_url},
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
            }
            schemas = [build_breadcrumb_schema(base_url, crumbs), app_schema]
            faq_list = item.get("faqAr" if lang == "ar" else "faqEn", [])
            if faq_list:
                schemas.append({
                    "@context": "https://schema.org",
                    "@type": "FAQPage",
                    "mainEntity": [
                        {
                            "@type": "Question",
                            "name": f["q"],
                            "acceptedAnswer": {"@type": "Answer", "text": f["a"]},
                        }
                        for f in faq_list
                    ],
                })

            extra_styles = f'<link rel="stylesheet" href="/assets/tools/{slug}/tool.css">'
            extra_scripts = (
                f'<script>window.EYELYSIS_LANG={json.dumps(lang)};'
                f'window.EYELYSIS_TOOL_I18N={json.dumps(ui_strings, ensure_ascii=False)};</script>\n  '
                f'<script src="/assets/tools/{slug}/tool.js" defer></script>'
            )

            out_html = build_base_page(
                site, i18n, base_tpl, lang, f"tools/{slug}",
                t_title, t_desc, tool_body, schemas,
                active_nav=item["category"],
                og_image=item.get("ogImage", ""),
                og_type="article",
                extra_styles=extra_styles,
                extra_scripts=extra_scripts,
            )
            write_file(f"ar/tools/{slug}/index.html" if lang == "ar" else f"tools/{slug}/index.html", out_html)
            pages_built += 1

    # 5. Custom 404.html
    t_en = i18n["en"]
    nf_body = fill_template(nf_tpl, {
        "not_found_heading": html.escape(t_en["notFoundHeading"]),
        "not_found_desc": html.escape(t_en["notFoundDesc"]),
        "not_found_home_btn": html.escape(t_en["notFoundHomeBtn"]),
        "not_found_workspaces_heading": html.escape(t_en["notFoundWorkspaces"]),
        "hubs_cards": render_hub_cards(site, t_en, tools, "en"),
    })
    nf_html = build_base_page(
        site, i18n, base_tpl, "en", "",
        t_en["notFoundTitle"], t_en["notFoundDesc"], nf_body, [], is_404=True
    )
    write_file("404.html", nf_html)
    pages_built += 1

    # 6. Auto-generate sitemap.xml
    sitemap_xml = generate_sitemap(base_url, url_pairs, today)
    write_file("sitemap.xml", sitemap_xml)

    print(f"[EYELYSIS BUILD OK] Pages built: {pages_built} | Tools indexed: {len(tools)} | Sitemap URLs: {len(url_pairs) * 2}")


if __name__ == "__main__":
    main()
