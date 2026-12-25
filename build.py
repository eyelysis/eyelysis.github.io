#!/usr/bin/env python3
"""
EYELYSIS Static Site Builder (Python Standard Library Only)
Compiles src/ into dist/ with full EN/AR URL pairs, hreflang, canonical,
safe JSON-LD schemas, AdSense safe slots, and sitemap.xml for GitHub Pages.
"""

import datetime
import html
import json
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


UK_FLAG_SVG = (
    '<svg class="flag-svg" viewBox="0 0 36 24" aria-hidden="true">'
    '<rect width="36" height="24" fill="#012169"/>'
    '<path d="M0 0L36 24M36 0L0 24" stroke="#FFFFFF" stroke-width="4.8"/>'
    '<path d="M0 0L36 24M36 0L0 24" stroke="#C8102E" stroke-width="2.4"/>'
    '<path d="M18 0V24M0 12H36" stroke="#FFFFFF" stroke-width="7.2"/>'
    '<path d="M18 0V24M0 12H36" stroke="#C8102E" stroke-width="4.2"/>'
    '</svg>'
)

JORDAN_FLAG_SVG = (
    '<svg class="flag-svg" viewBox="0 0 36 24" aria-hidden="true">'
    '<rect width="36" height="8" y="0" fill="#000000"/>'
    '<rect width="36" height="8" y="8" fill="#FFFFFF"/>'
    '<rect width="36" height="8" y="16" fill="#007A3D"/>'
    '<polygon points="0,0 18,12 0,24" fill="#CE1126"/>'
    '<polygon points="6.2,9.7 6.8,11.1 8.3,11.1 7.2,12.0 7.6,13.5 6.2,12.6 4.8,13.5 5.2,12.0 4.1,11.1 5.6,11.1" fill="#FFFFFF"/>'
    '</svg>'
)


def render_flag_switcher(lang: str, en_href: str, ar_href: str, aria_group: str) -> str:
    if lang == "en":
        en_btn = f'<span class="flag-opt is-active" aria-current="page" title="English" aria-label="English">{UK_FLAG_SVG}</span>'
        ar_btn = f'<a class="flag-opt" href="{ar_href}" hreflang="ar" title="العربية" aria-label="العربية">{JORDAN_FLAG_SVG}</a>'
    else:
        en_btn = f'<a class="flag-opt" href="{en_href}" hreflang="en" title="English" aria-label="English">{UK_FLAG_SVG}</a>'
        ar_btn = f'<span class="flag-opt is-active" aria-current="page" title="العربية" aria-label="العربية">{JORDAN_FLAG_SVG}</span>'
    return f'<div class="flag-switcher-pill" role="group" aria-label="{html.escape(aria_group)}">{en_btn}{ar_btn}</div>'


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def read_json(path: Path) -> dict:
    return json.loads(read_text(path))


def safe_json_for_script(obj) -> str:
    """Serialize JSON safely for embedding inside HTML <script> tags."""
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    return (
        raw.replace("<", "\\u003c")
        .replace(">", "\\u003e")
        .replace("&", "\\u0026")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )


def render_template(template_str: str, context: dict) -> str:
    out = template_str
    for key, val in context.items():
        out = out.replace("{{" + key + "}}", str(val))
    return out


def lang_prefix(lang: str) -> str:
    return "/ar" if lang == "ar" else ""


def page_url(lang: str, rel_path: str) -> str:
    rel = rel_path.strip("/")
    prefix = lang_prefix(lang)
    if not rel:
        return f"{prefix}/" if prefix else "/"
    return f"{prefix}/{rel}/" if prefix else f"/{rel}/"


def full_url(base_url: str, path: str) -> str:
    return base_url.rstrip("/") + path


def write_page(rel_out_path: str, content: str) -> None:
    target = DIST / rel_out_path.lstrip("/")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")


def build_json_ld(objects: list) -> str:
    blocks = []
    for obj in objects:
        payload = safe_json_for_script(obj)
        blocks.append(f'<script type="application/ld+json">{payload}</script>')
    return "\n  ".join(blocks)


def build_breadcrumbs(items: list, base_url: str, aria_label: str) -> tuple[str, dict]:
    lis = []
    schema_items = []
    for idx, (label, path) in enumerate(items, start=1):
        esc_label = html.escape(label)
        if idx < len(items) and path:
            lis.append(f'<li><a href="{path}">{esc_label}</a></li>')
        else:
            lis.append(f'<li aria-current="page">{esc_label}</li>')
        entry = {
            "@type": "ListItem",
            "position": idx,
            "name": label,
        }
        if path:
            entry["item"] = full_url(base_url, path)
        schema_items.append(entry)
    nav_html = f'<nav class="breadcrumb" aria-label="{html.escape(aria_label)}"><ol>{"".join(lis)}</ol></nav>'
    schema = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": schema_items,
    }
    return nav_html, schema


def render_ad_slot(site: dict, i18n_lang: dict, slot_key: str) -> str:
    ads = site.get("adsense", {})
    if not ads.get("enabled") or not ads.get("clientId"):
        return ""
    slot_id = ads.get("slots", {}).get(slot_key, "")
    if not slot_id:
        return ""
    return (
        f'<aside class="ad-slot-zone no-print" aria-label="{html.escape(i18n_lang["adLabel"])}">'
        f'<span class="ad-slot-label">{html.escape(i18n_lang["adLabel"])}</span>'
        f'<ins class="adsbygoogle" style="display:block;width:100%;" '
        f'data-ad-client="{html.escape(ads["clientId"])}" '
        f'data-ad-slot="{html.escape(slot_id)}" '
        f'data-ad-format="auto" data-full-width-responsive="true"></ins>'
        f'<script>(adsbygoogle = window.adsbygoogle || []).push({{}});</script>'
        f'</aside>'
    )


def inject_mid_editorial_ad(editorial_html: str, ad_html: str) -> str:
    """Safely inject one mid-article ad slot between major editorial sections."""
    if not ad_html:
        return editorial_html
    section_matches = list(re.finditer(r"</section>", editorial_html, re.IGNORECASE))
    if len(section_matches) >= 2:
        mid_idx = len(section_matches) // 2 - 1
        pos = section_matches[mid_idx].end()
        return editorial_html[:pos] + "\n" + ad_html + "\n" + editorial_html[pos:]
    h2_matches = list(re.finditer(r"<h2\b", editorial_html, re.IGNORECASE))
    if len(h2_matches) >= 3:
        pos = h2_matches[len(h2_matches) // 2].start()
        return editorial_html[:pos] + ad_html + "\n" + editorial_html[pos:]
    return editorial_html


def load_tools(site: dict) -> list:
    tools_dir = SRC / "tools"
    valid_hubs = {h["id"] for h in site["hubs"]}
    tools = []
    if not tools_dir.exists():
        return tools

    required_keys = [
        "slug", "category", "titleEn", "titleAr",
        "descriptionEn", "descriptionAr"
    ]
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
            print(f"[ERROR] Invalid category '{meta['category']}' in {meta_path}", file=sys.stderr)
            sys.exit(1)
        for req_file in ["ui.html", "tool.css", "tool.js", "content.en.html", "content.ar.html"]:
            if not (folder / req_file).exists():
                print(f"[ERROR] Missing '{req_file}' in {folder}", file=sys.stderr)
                sys.exit(1)
        meta["_dir"] = folder
        tools.append(meta)
    return tools


def format_tool_count(count: int, i18n_lang: dict) -> str:
    if count == 1:
        return i18n_lang["toolCountSingular"]
    return i18n_lang["toolCountPlural"].replace("{count}", str(count))


def render_hub_cards(site: dict, i18n_lang: dict, tools: list, lang: str) -> str:
    arrow = "&larr;" if lang == "ar" else "&rarr;"
    cards = []
    for hub in site["hubs"]:
        count = sum(1 for t in tools if t["category"] == hub["id"])
        title = hub["titleAr"] if lang == "ar" else hub["titleEn"]
        desc = hub["descAr"] if lang == "ar" else hub["descEn"]
        href = page_url(lang, hub["id"])
        icon_svg = HUB_ICONS.get(hub.get("icon", "layers"), HUB_ICONS["layers"])
        count_badge = f'<span class="badge-pill">{html.escape(format_tool_count(count, i18n_lang))}</span>' if count > 0 else ""
        cards.append(f"""<a class="hub-card" href="{href}">
  <div class="card-meta-row">
    <span class="card-icon-badge">{icon_svg}</span>
    {count_badge}
  </div>
  <h3>{html.escape(title)}</h3>
  <p>{html.escape(desc)}</p>
  <span class="card-cta">{html.escape(i18n_lang["exploreHubCta"])} {arrow}</span>
</a>""")
    return "\n".join(cards)


def render_tool_cards(site: dict, i18n_lang: dict, tools: list, lang: str) -> str:
    if not tools:
        return f'<div class="empty-state-box">{html.escape(i18n_lang["emptyToolsHub"])}</div>'
    arrow = "&larr;" if lang == "ar" else "&rarr;"
    hub_map = {h["id"]: (h["shortAr"] if lang == "ar" else h["shortEn"]) for h in site["hubs"]}
    cards = []
    for t in tools:
        title = t["h1Ar"] if (lang == "ar" and t.get("h1Ar")) else (t["h1En"] if (lang == "en" and t.get("h1En")) else (t["titleAr"] if lang == "ar" else t["titleEn"]))
        desc = t.get("summaryAr") or t["descriptionAr"] if lang == "ar" else t.get("summaryEn") or t["descriptionEn"]
        href = page_url(lang, f'tools/{t["slug"]}')
        cat_label = hub_map.get(t["category"], t["category"])
        keywords = " ".join(t.get("keywordsAr" if lang == "ar" else "keywordsEn", []))
        haystack = html.escape(f'{title} {desc} {cat_label} {t["slug"]} {keywords}')
        cards.append(f"""<a class="tool-card" href="{href}" data-tool-card data-search="{haystack}">
  <div class="card-meta-row">
    <span class="badge-pill">{html.escape(cat_label)}</span>
  </div>
  <h3>{html.escape(title)}</h3>
  <p>{html.escape(desc)}</p>
  <span class="card-cta">{html.escape(i18n_lang["openToolCta"])} {arrow}</span>
</a>""")
    return '<div class="tools-grid">\n' + "\n".join(cards) + '\n</div>'


def resolve_tool_i18n(ui_html: str, strings: dict) -> str:
    def repl(match):
        key = match.group(1).strip()
        return html.escape(str(strings.get(key, key)))
    return re.sub(r"\{\{\s*i18n\.([a-zA-Z0-9_.-]+)\s*\}\}", repl, ui_html)


def build_base_page(
    site: dict,
    i18n: dict,
    base_tpl: str,
    lang: str,
    rel_path: str,
    page_title: str,
    meta_desc: str,
    main_content: str,
    json_ld_objects: list,
    active_nav: str = "",
    og_type: str = "website",
    og_image_path: str = "",
    extra_head: str = "",
    extra_scripts: str = "",
    noindex: bool = False,
    body_class: str = "",
) -> str:
    t = i18n[lang]
    other_lang = "en" if lang == "ar" else "ar"
    en_path = page_url("en", rel_path)
    ar_path = page_url("ar", rel_path)
    curr_path = ar_path if lang == "ar" else en_path
    base_url = site["baseUrl"].rstrip("/")

    if noindex:
        robots_meta = '<meta name="robots" content="noindex, follow">'
        canonical_and_hreflang = ""
        canonical_url = full_url(base_url, "/404.html")
        counterpart = page_url(other_lang, "")
        en_switch_href = "/"
        ar_switch_href = "/ar/"
    else:
        robots_meta = '<meta name="robots" content="index, follow">'
        canonical_url = full_url(base_url, curr_path)
        counterpart = en_path if lang == "ar" else ar_path
        en_switch_href = en_path
        ar_switch_href = ar_path
        canonical_and_hreflang = "\n  ".join([
            f'<link rel="canonical" href="{canonical_url}">',
            f'<link rel="alternate" hreflang="en" href="{full_url(base_url, en_path)}">',
            f'<link rel="alternate" hreflang="ar" href="{full_url(base_url, ar_path)}">',
            f'<link rel="alternate" hreflang="x-default" href="{full_url(base_url, en_path)}">',
        ])

    og_img = full_url(base_url, og_image_path or site["logo"]["ogDefault"])

    if lang == "ar":
        fonts_href = "https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap"
    else:
        fonts_href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Serif+Display:wght@600;700&display=swap"

    nav_items = [(t["navHome"], page_url(lang, ""), "home")]
    for hub in site["hubs"]:
        nav_items.append((hub["shortAr"] if lang == "ar" else hub["shortEn"], page_url(lang, hub["id"]), hub["id"]))
    nav_items.append((t["navAbout"], page_url(lang, "about"), "about"))
    nav_items.append((t["navContact"], page_url(lang, "contact"), "contact"))

    desktop_links = []
    mobile_links = []
    arrow = "&larr;" if lang == "ar" else "&rarr;"
    for label, href, key in nav_items:
        current_attr = ' aria-current="page"' if key == active_nav else ""
        desktop_links.append(f'<a class="nav-link" href="{href}"{current_attr}>{html.escape(label)}</a>')
        mobile_links.append(f'<li><a class="mobile-drawer-link" href="{href}"{current_attr}><span>{html.escape(label)}</span><span>{arrow}</span></a></li>')

    footer_hub_links = []
    for hub in site["hubs"]:
        label = hub["titleAr"] if lang == "ar" else hub["titleEn"]
        footer_hub_links.append(f'<li><a href="{page_url(lang, hub["id"])}">{html.escape(label)}</a></li>')

    ar_banner_html = ""
    if lang == "en" and not noindex:
        ar_banner_html = f"""<div id="ar-suggest-banner" class="lang-suggest-banner" hidden>
    <div class="container lang-suggest-inner">
      <span dir="rtl">هذه الصفحة متوفرة أيضاً باللغة العربية الاحترافية.</span>
      <div class="lang-suggest-actions">
        <a class="btn-primary btn-sm" href="{ar_path}" hreflang="ar">الانتقال للنسخة العربية</a>
        <button type="button" id="ar-suggest-dismiss" class="btn-outline btn-sm" aria-label="{html.escape(t["arBannerDismiss"])}">&times;</button>
      </div>
    </div>
  </div>"""

    ads_head = ""
    ads_cfg = site.get("adsense", {})
    if ads_cfg.get("enabled") and ads_cfg.get("clientId"):
        ads_head = (
            f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'
            f'?client={html.escape(ads_cfg["clientId"])}" crossorigin="anonymous"></script>'
        )

    return render_template(base_tpl, {
        "lang": lang,
        "dir": t["dir"],
        "page_title": html.escape(page_title),
        "meta_description": html.escape(meta_desc),
        "robots_meta": robots_meta,
        "canonical_and_hreflang": canonical_and_hreflang,
        "site_name": html.escape(site["siteName"]),
        "tagline": html.escape(site["tagline"]),
        "og_type": og_type,
        "canonical_url": canonical_url,
        "og_locale": t["locale"],
        "og_image": og_img,
        "fonts_href": fonts_href,
        "extra_head": extra_head,
        "adsense_head": ads_head,
        "json_ld": build_json_ld(json_ld_objects) if json_ld_objects else "",
        "skip_to_content": html.escape(t["skipToContent"]),
        "ar_suggest_banner": ar_banner_html,
        "home_url": page_url(lang, ""),
        "brand_alt": html.escape(t["brandAlt"]),
        "aria_primary_nav": html.escape(t["ariaPrimaryNav"]),
        "aria_mobile_nav": html.escape(t["ariaMobileNav"]),
        "desktop_nav_links": "\n        ".join(desktop_links),
        "mobile_nav_links": "\n        ".join(mobile_links),
        "counterpart_url": counterpart,
        "counterpart_lang": other_lang,
        "lang_switch_label": html.escape(t["langSwitchLabel"]),
        "lang_switch_title": html.escape(t["langSwitchTitle"]),
        "flag_lang_switcher": render_flag_switcher(lang, en_switch_href, ar_switch_href, t["ariaLangSwitcher"]),
        "body_class": html.escape(body_class),
        "theme_toggle_dark": html.escape(t["themeToggleDark"]),
        "theme_toggle_light": html.escape(t["themeToggleLight"]),
        "menu_open": html.escape(t["menuOpen"]),
        "menu_close": html.escape(t["menuClose"]),
        "main_content": main_content,
        "footer_bio": html.escape(t["footerBio"]),
        "footer_col_domains": html.escape(t["footerColDomains"]),
        "footer_col_company": html.escape(t["footerColCompany"]),
        "footer_col_legal": html.escape(t["footerColLegal"]),
        "footer_hub_links": "\n            ".join(footer_hub_links),
        "about_url": page_url(lang, "about"),
        "contact_url": page_url(lang, "contact"),
        "privacy_url": page_url(lang, "privacy-policy"),
        "terms_url": page_url(lang, "terms"),
        "disclaimer_url": page_url(lang, "disclaimer"),
        "footer_about": html.escape(t["footerAbout"]),
        "footer_contact": html.escape(t["footerContact"]),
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

    shutil.copytree(SRC / "assets", DIST / "assets")
    for item in (SRC / "static").iterdir():
        dest = DIST / item.name
        if item.is_dir():
            shutil.copytree(item, dest)
        else:
            shutil.copy2(item, dest)

    site = read_json(SRC / "config/site.json")
    i18n = read_json(SRC / "config/i18n.json")
    tools = load_tools(site)

    base_tpl = read_text(SRC / "templates/base.html")
    home_tpl = read_text(SRC / "templates/home.html")
    hub_tpl = read_text(SRC / "templates/hub.html")
    tool_tpl = read_text(SRC / "templates/tool.html")
    legal_tpl = read_text(SRC / "templates/legal.html")
    not_found_tpl = read_text(SRC / "templates/404.html")

    base_url = site["baseUrl"].rstrip("/")
    today = datetime.date.today().isoformat()
    sitemap_pairs = []
    pages_built = 0

    org_schema = {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": site["siteName"],
        "url": base_url + "/",
        "logo": full_url(base_url, site["logo"]["icon512"]),
        "email": site["contactEmail"],
    }

    # 1. Homepages (EN & AR)
    sitemap_pairs.append(("", "1.0"))
    for lang in ("en", "ar"):
        t = i18n[lang]
        home_body = render_template(home_tpl, {
            "hero_badge": html.escape(t["heroBadge"]),
            "hero_title_html": t["heroTitleHtml"],
            "hero_subtitle": html.escape(t["heroSubtitle"]),
            "hero_cta_primary": html.escape(t["heroCtaPrimary"]),
            "hero_cta_secondary": html.escape(t["heroCtaSecondary"]),
            "privacy_url": page_url(lang, "privacy-policy"),
            "search_label": html.escape(t["searchLabel"]),
            "search_placeholder": html.escape(t["searchPlaceholder"]),
            "aria_platform_guarantees": html.escape(t["ariaPlatformGuarantees"]),
            "pillar1_title": html.escape(t["pillar1Title"]),
            "pillar1_desc": html.escape(t["pillar1Desc"]),
            "pillar2_title": html.escape(t["pillar2Title"]),
            "pillar2_desc": html.escape(t["pillar2Desc"]),
            "pillar3_title": html.escape(t["pillar3Title"]),
            "pillar3_desc": html.escape(t["pillar3Desc"]),
            "hubs_tag": html.escape(t["hubsSectionTag"]),
            "hubs_title": html.escape(t["hubsSectionTitle"]),
            "hubs_sub": html.escape(t["hubsSectionSub"]),
            "hubs_cards": render_hub_cards(site, t, tools, lang),
            "featured_tag": html.escape(t["featuredTag"]),
            "featured_title": html.escape(t["featuredTitle"]),
            "featured_sub": html.escape(t["featuredSub"]),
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
        out_file = "ar/index.html" if lang == "ar" else "index.html"
        write_page(out_file, out_html)
        pages_built += 1

    # 2. Category Hubs (EN & AR)
    for hub in site["hubs"]:
        sitemap_pairs.append((hub["id"], "0.9"))
        hub_tools = [x for x in tools if x["category"] == hub["id"]]
        for lang in ("en", "ar"):
            t = i18n[lang]
            title = hub["titleAr"] if lang == "ar" else hub["titleEn"]
            desc = hub["descAr"] if lang == "ar" else hub["descEn"]
            meta_desc = hub["metaDescAr"] if lang == "ar" else hub["metaDescEn"]
            bc_html, bc_schema = build_breadcrumbs([
                (t["breadcrumbHome"], page_url(lang, "")),
                (title, page_url(lang, hub["id"])),
            ], base_url, t["ariaBreadcrumb"])
            hub_body = render_template(hub_tpl, {
                "breadcrumb_html": bc_html,
                "hub_title": html.escape(title),
                "hub_desc": html.escape(desc),
                "search_label": html.escape(t["searchLabel"]),
                "search_placeholder": html.escape(t["searchPlaceholder"]),
                "featured_title": html.escape(t["featuredTitle"]),
                "hub_tools_html": render_tool_cards(site, t, hub_tools, lang),
                "search_no_results": html.escape(t["searchNoResults"]),
            })
            out_html = build_base_page(
                site, i18n, base_tpl, lang, hub["id"],
                f'{title} | {site["siteName"]}', meta_desc, hub_body,
                [bc_schema], active_nav=hub["id"]
            )
            out_file = f'{lang_prefix(lang)}/{hub["id"]}/index.html'.lstrip("/")
            write_page(out_file, out_html)
            pages_built += 1

    # 3. Legal & Trust Pages (EN & AR)
    for page_file in sorted((SRC / "pages").glob("*.json")):
        pdata = read_json(page_file)
        slug = pdata["slug"]
        sitemap_pairs.append((slug, "0.5"))
        for lang in ("en", "ar"):
            t = i18n[lang]
            h1 = pdata["h1Ar"] if lang == "ar" else pdata["h1En"]
            page_title = pdata["titleAr"] if lang == "ar" else pdata["titleEn"]
            meta_desc = pdata["descAr"] if lang == "ar" else pdata["descEn"]
            body_html = pdata["bodyAr"] if lang == "ar" else pdata["bodyEn"]
            updated_label = "آخر تحديث" if lang == "ar" else "Last updated"

            contact_block = ""
            if pdata.get("isContact"):
                endpoint = site.get("contactForm", {}).get("actionUrl", "")
                contact_block = f"""<form id="eyelysis-contact-form" class="contact-form" data-endpoint="{html.escape(endpoint)}" data-email="{html.escape(site["contactEmail"])}" data-msg-success="{html.escape(t["contactSuccessMsg"])}" data-msg-fallback="{html.escape(t["contactFallbackMsg"])}" data-msg-error="{html.escape(t["contactErrorMsg"])}" novalidate>
  <div class="form-field">
    <label for="contact-name">{html.escape(t["contactNameLabel"])}</label>
    <input type="text" id="contact-name" name="name" class="form-input" required autocomplete="name">
  </div>
  <div class="form-field">
    <label for="contact-email">{html.escape(t["contactEmailLabel"])}</label>
    <input type="email" id="contact-email" name="email" class="form-input" required autocomplete="email" dir="ltr">
  </div>
  <div class="form-field">
    <label for="contact-topic">{html.escape(t["contactTopicLabel"])}</label>
    <select id="contact-topic" name="topic" class="form-select">
      <option value="bug">{html.escape(t["contactTopicBug"])}</option>
      <option value="suggest">{html.escape(t["contactTopicSuggest"])}</option>
      <option value="general">{html.escape(t["contactTopicGeneral"])}</option>
    </select>
  </div>
  <div class="form-field">
    <label for="contact-message">{html.escape(t["contactMessageLabel"])}</label>
    <textarea id="contact-message" name="message" class="form-textarea" required></textarea>
  </div>
  <div id="contact-form-status" class="form-status" role="status" aria-live="polite" hidden></div>
  <div>
    <button type="submit" class="btn-primary">{html.escape(t["contactSubmitBtn"])}</button>
  </div>
</form>"""

            bc_html, bc_schema = build_breadcrumbs([
                (t["breadcrumbHome"], page_url(lang, "")),
                (h1, page_url(lang, slug)),
            ], base_url, t["ariaBreadcrumb"])
            legal_body = render_template(legal_tpl, {
                "breadcrumb_html": bc_html,
                "legal_h1": html.escape(h1),
                "updated_label": updated_label,
                "updated_date": html.escape(pdata.get("updated", today)),
                "legal_body": body_html,
                "contact_form_block": contact_block,
            })
            out_html = build_base_page(
                site, i18n, base_tpl, lang, slug,
                page_title, meta_desc, legal_body,
                [bc_schema], active_nav=slug
            )
            out_file = f'{lang_prefix(lang)}/{slug}/index.html'.lstrip("/")
            write_page(out_file, out_html)
            pages_built += 1

    # 4. Individual Tool Pages (EN & AR)
    tools_by_slug = {x["slug"]: x for x in tools}
    hub_by_id = {h["id"]: h for h in site["hubs"]}
    for tool in tools:
        slug = tool["slug"]
        folder = tool["_dir"]
        rel_path = f"tools/{slug}"
        sitemap_pairs.append((rel_path, "0.85"))

        asset_dest = DIST / "assets" / "tools" / slug
        asset_dest.mkdir(parents=True, exist_ok=True)
        shutil.copy2(folder / "tool.css", asset_dest / "tool.css")
        shutil.copy2(folder / "tool.js", asset_dest / "tool.js")

        raw_ui = read_text(folder / "ui.html")
        hub = hub_by_id[tool["category"]]

        for lang in ("en", "ar"):
            t = i18n[lang]
            ui_strings = tool.get("uiStrings", {}).get(lang, {})
            localized_ui = resolve_tool_i18n(raw_ui, ui_strings)
            raw_editorial = read_text(folder / f"content.{lang}.html")
            editorial_html = inject_mid_editorial_ad(
                raw_editorial,
                render_ad_slot(site, t, "editorialMid")
            )

            page_title = tool["titleAr"] if lang == "ar" else tool["titleEn"]
            meta_desc = tool["descriptionAr"] if lang == "ar" else tool["descriptionEn"]
            h1 = tool.get("h1Ar" if lang == "ar" else "h1En") or page_title
            summary = tool.get("summaryAr" if lang == "ar" else "summaryEn") or meta_desc
            hub_title = hub["titleAr"] if lang == "ar" else hub["titleEn"]

            bc_html, bc_schema = build_breadcrumbs([
                (t["breadcrumbHome"], page_url(lang, "")),
                (hub_title, page_url(lang, hub["id"])),
                (h1, page_url(lang, rel_path)),
            ], base_url, t["ariaBreadcrumb"])

            related_slugs = [s for s in tool.get("relatedSlugs", []) if s in tools_by_slug and s != slug]
            related_html = ""
            if related_slugs:
                rel_cards = render_tool_cards(site, t, [tools_by_slug[s] for s in related_slugs], lang)
                related_html = f'<section class="section-block"><h2 class="section-title" style="margin-block-end:20px;">{html.escape(t["relatedToolsTitle"])}</h2>{rel_cards}</section>'

            tool_body = render_template(tool_tpl, {
                "breadcrumb_html": bc_html,
                "tool_h1": html.escape(h1),
                "tool_summary": html.escape(summary),
                "tool_ui_html": localized_ui,
                "privacy_badge": html.escape(t["privacyBadge"]),
                "ad_after_tool": render_ad_slot(site, t, "toolAfterResults"),
                "tool_editorial_html": editorial_html,
                "related_tools_section": related_html,
            })

            schemas = [
                bc_schema,
                {
                    "@context": "https://schema.org",
                    "@type": "SoftwareApplication",
                    "name": h1,
                    "applicationCategory": "BusinessApplication" if tool["category"] == "data-analytics" else "DesignApplication",
                    "operatingSystem": "Any",
                    "url": full_url(base_url, page_url(lang, rel_path)),
                    "inLanguage": lang,
                    "isAccessibleForFree": True,
                    "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
                },
            ]
            faq_list = tool.get("faqAr" if lang == "ar" else "faqEn", [])
            if faq_list:
                schemas.append({
                    "@context": "https://schema.org",
                    "@type": "FAQPage",
                    "mainEntity": [
                        {
                            "@type": "Question",
                            "name": item["q"],
                            "acceptedAnswer": {"@type": "Answer", "text": item["a"]},
                        }
                        for item in faq_list if item.get("q") and item.get("a")
                    ],
                })

            extra_head = f'<link rel="stylesheet" href="/assets/tools/{slug}/tool.css">'
            i18n_payload = safe_json_for_script(ui_strings)
            extra_scripts = (
                f'<script>window.EYELYSIS_LANG="{lang}";window.EYELYSIS_TOOL_I18N={i18n_payload};</script>\n  '
                f'<script src="/assets/tools/{slug}/tool.js" defer></script>'
            )

            out_html = build_base_page(
                site, i18n, base_tpl, lang, rel_path,
                page_title, meta_desc, tool_body, schemas,
                active_nav=tool["category"],
                og_image_path=tool.get("ogImage", ""),
                extra_head=extra_head,
                extra_scripts=extra_scripts,
                body_class="is-tool-page",
            )
            out_file = f'{lang_prefix(lang)}/tools/{slug}/index.html'.lstrip("/")
            write_page(out_file, out_html)
            pages_built += 1

    # 5. Root 404.html
    t_en = i18n["en"]
    body_404 = render_template(not_found_tpl, {
        "not_found_heading": html.escape(t_en["notFoundHeading"]),
        "not_found_desc": html.escape(t_en["notFoundDesc"]),
        "not_found_home_btn": html.escape(t_en["notFoundHomeBtn"]),
        "not_found_workspaces_heading": html.escape(t_en["notFoundWorkspacesHeading"]),
        "hubs_cards": render_hub_cards(site, t_en, tools, "en"),
    })
    html_404 = build_base_page(
        site, i18n, base_tpl, "en", "404",
        t_en["notFoundTitle"], t_en["notFoundDesc"], body_404,
        [], noindex=True
    )
    write_page("404.html", html_404)
    pages_built += 1

    # 6. Sitemap.xml
    sitemap_xml = generate_sitemap(base_url, sitemap_pairs, today)
    write_page("sitemap.xml", sitemap_xml)

    print(f"[EYELYSIS BUILD OK] Pages built: {pages_built} | Tools indexed: {len(tools)} | Sitemap URLs: {len(sitemap_pairs) * 2}")


if __name__ == "__main__":
    main()
