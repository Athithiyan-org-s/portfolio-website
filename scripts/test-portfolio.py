"""Browser regression checks for the built portfolio; never targets production."""
import json
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PAGES = ["/", *["/case-studies/" + slug + ".html" for slug in
    ("sliver-banking", "weather", "smart-home", "ecommerce", "hireflow", "interviewmate", "resolveops")]]
WIDTHS = [320, 375, 390, 768, 1024, 1440]
NEW_PROJECT_ASSETS = {
    "hireflow": [("hireflow-dashboard.png", 2048, 1456), ("hireflow-pipeline.png", 2048, 1456), ("hireflow-candidate-profile.png", 2048, 1456), ("hireflow-analytics.png", 2048, 1456)],
    "interviewmate": [("interviewmate-home.png", 780, 1688), ("interviewmate-setup.png", 780, 1688), ("interviewmate-practice.png", 780, 1688), ("interviewmate-feedback.png", 780, 1688)],
    "resolveops": [("resolveops-overview.png", 2048, 1365), ("resolveops-dependencies.png", 2048, 1365), ("resolveops-response-room.png", 2048, 1365), ("resolveops-mobile.png", 780, 1688)],
}
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.endswith("?motion-test-delay=1"):
            time.sleep(2.0)
        if self.path.split("?")[0] == "/":
            self.path = "/athithiyan_portfolio.html"
        return super().do_GET()
    def end_headers(self):
        config = json.loads((ROOT / "vercel.json").read_text())
        for header in next(entry["headers"] for entry in config["headers"] if entry["source"] == "/(.*)"):
            self.send_header(header["key"], header["value"])
        super().end_headers()
    def log_message(self, *args):
        pass

def check(condition, detail):
    if not condition:
        raise AssertionError(detail)

def browser_checks(engine, base):
    browser = engine.launch()
    results = []
    errors = []
    def run(name, fn):
        try:
            fn()
            results.append(name)
        except Exception as exc:
            errors.append(name + ": " + str(exc))
        finally:
            for context in list(browser.contexts):
                context.close()
    def newpage(width=390, dark=False, js=True, motion="reduce"):
        c = browser.new_context(viewport={"width": width, "height": 844},
                                reduced_motion=motion, java_script_enabled=js)
        if dark:
            c.add_init_script("localStorage.setItem('athithiyan-theme','dark')")
        p = c.new_page()
        p.set_default_timeout(8000)
        return p
    def visit(p, path="/"):
        response = p.goto(base + path, wait_until="domcontentloaded")
        check(response and response.status == 200, "page HTTP status")
        check(p.locator("h1").count() == 1, "one main heading")
    def layout(path, width, dark):
        p = newpage(width, dark)
        page_errors = []
        p.on("pageerror", lambda error: page_errors.append(str(error)))
        visit(p,path)
        p.locator("h1").wait_for()
        p.wait_for_function("document.documentElement.scrollWidth <= innerWidth + 2")
        check(p.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"), "horizontal overflow")
        check(not page_errors, "JavaScript errors: " + str(page_errors))
        check(p.locator("main").count() == 1, "main landmark")
        check(p.locator("img[src]:not([alt])").count() == 0, "image alt missing")
        check(p.evaluate("new Set([...document.querySelectorAll('[id]')].map(x=>x.id)).size === document.querySelectorAll('[id]').length"), "duplicate id")
        check(p.evaluate("getComputedStyle(document.body).marginTop === '0px'"), "stylesheet not applied")
        check(p.evaluate("document.documentElement.dataset.theme") == ("dark" if dark else "light"), "theme mismatch")
    for path in PAGES:
        for width in WIDTHS:
            for dark in [False, True]:
                run(f"layout {path} {width}px {'dark' if dark else 'light'}",
                    lambda path=path,width=width,dark=dark: layout(path,width,dark))
    def project_collection():
        p = newpage()
        visit(p)
        expected = ["/case-studies/" + slug + ".html" for slug in
                    ("resolveops", "hireflow", "interviewmate", "sliver-banking",
                     "weather", "smart-home", "ecommerce")]
        actual = p.locator(".project-grid .project-open").evaluate_all(
            "(links) => links.map(link => new URL(link.href).pathname)")
        check(actual == expected, "all seven project cards in order")
        sitemap = p.request.get(base + "/sitemap.xml")
        check(sitemap.ok, "sitemap available")
        for path in expected:
            check(path in sitemap.text(), "missing sitemap path " + path)
        for i, path in enumerate(expected):
            visit(p, path)
            prev = p.locator(".case-project-prev").evaluate("(a) => new URL(a.href).pathname")
            nxt = p.locator(".case-project-next").evaluate("(a) => new URL(a.href).pathname")
            check(prev == expected[(i-1) % len(expected)], "previous project " + path)
            check(nxt == expected[(i+1) % len(expected)], "next project " + path)
    run("seven project cards, sitemap and circular navigation", project_collection)

    def recruiter_copy_consistency():
        p = newpage()
        visit(p)
        background = p.locator('#main-navigation a[href="#career"]')
        check(background.inner_text().strip() == "Background",
              "navigation label describes the education background destination")
        check(p.locator("#career .eyebrow").inner_text().strip().casefold() == "04 / background",
              "background section label matches navigation")
        card = p.locator('.project-open[href="./case-studies/sliver-banking.html"]').locator("xpath=..")
        check(card.locator("h3").inner_text().strip() == "Silver Banking App",
              "homepage uses the Silver Banking brand spelling")
        for path in PAGES:
            visit(p, path)
            check("Sliver" not in p.locator("body").inner_text(),
                  "no visible Sliver typo on " + path)
        visit(p, "/case-studies/sliver-banking.html")
        check(p.locator(".case-hero h1").inner_text().strip() == "Silver Banking App",
              "case study heading matches SilverBank logo")
        check(p.title() == "Silver Banking App | Athithiyan — UI/UX Portfolio",
              "document title uses corrected brand spelling")
        check(p.locator('meta[property="og:title"]').get_attribute("content") ==
              "Silver Banking App | Athithiyan — UI/UX Portfolio",
              "social preview title uses corrected brand spelling")
    run("recruiter-facing navigation and SilverBank naming consistency", recruiter_copy_consistency)

    def clean_image_fallbacks():
        fallback_selector = (
            ".asset-fallback:visible, .asset-unavailable:visible, "
            ".weather-artwork-fallback:visible, .smart-home-artwork-fallback:visible, "
            ".ecommerce-fallback:visible, .portrait-fallback:visible"
        )
        for path in PAGES:
            p = newpage(390)
            p.route("**/*", lambda route: route.abort()
                    if route.request.resource_type == "image" else route.continue_())
            visit(p, path)
            images = p.locator("img[src]")
            total = images.count()
            check(total > 0, "page contains source images " + path)
            for i in range(total):
                images.nth(i).evaluate(
                    "el => el.scrollIntoView({block:'center', behavior:'instant'})")
                p.wait_for_function(
                    "(i) => document.querySelectorAll('img[src]')[i].dataset.assetState === 'unavailable'",
                    arg=i)
            fallbacks = p.locator(fallback_selector)
            check(fallbacks.count() == total,
                  "each failed image has one visible branded fallback " + path)
            details = fallbacks.evaluate_all("""els => els.map(el => ({
                text: (el.innerText || el.textContent || '').toLowerCase(),
                role: el.getAttribute('role'),
                label: el.getAttribute('aria-label'),
                display: getComputedStyle(el).display
            }))""")
            check(all(not any(term in item["text"] for term in
                              ("temporarily unavailable", "artwork unavailable", "image unavailable"))
                      for item in details),
                  "no raw unavailable error copy is shown " + path)
            check(all(item["role"] in ("img", "group") and item["label"]
                      for item in details),
                  "fallbacks retain accessible image descriptions " + path)
            check(all(item["display"] != "none" for item in details),
                  "fallback placeholders remain visible " + path)
            check(p.locator("h1").is_visible(), "page content remains visible " + path)
            check(p.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"),
                  "fallback layout has no horizontal overflow " + path)
            p.close()
    run("branded accessible image fallbacks across every page", clean_image_fallbacks)

    def recruiter_content_and_evidence():
        p = newpage()
        visit(p)
        cards = p.locator(".project-grid > article.project")
        check(cards.count() == 7, "all seven project cards remain")
        expected = [
            ("ResolveOps", "4 weeks", "128 reachable frames"),
            ("HireFlow", "2 weeks", "200 prototype actions"),
            ("InterviewMate", "3 weeks", "51/51 modeled checks"),
        ]
        for i, (name, duration, evidence) in enumerate(expected):
            card = cards.nth(i)
            check(card.locator("h3").inner_text().strip() == name, "featured project order " + name)
            meta = card.locator(".project-meta").inner_text()
            check("Role:" in meta and "Platform:" in meta and duration in meta,
                  "role, platform and documented duration on " + name)
            check(evidence in card.locator(".project-evidence").inner_text(),
                  "documented prototype evidence on " + name)
            check(card.locator(".project-visual .visual-id, .project-visual .visual-caption").count() == 0,
                  "featured card has no repeated image labels " + name)
        descriptions = [cards.nth(i).locator(".project-description").inner_text() for i in range(3)]
        check("service alerts" in descriptions[0].lower() and "response ownership" in descriptions[0].lower(),
              "ResolveOps description states the incident coordination problem and response")
        check("candidate progress" in descriptions[1].lower() and "hiring pipeline" in descriptions[1].lower(),
              "HireFlow description states the recruitment tracking problem and solution")
        check("at their own pace" in descriptions[2].lower() and "structured feedback" in descriptions[2].lower(),
              "InterviewMate description states the practice problem and solution")
        for i in range(3, 7):
            check(cards.nth(i).locator(".project-meta").count() == 1,
                  "role and scope metadata on earlier project " + str(i + 1))
        note = p.locator(".project-note").inner_text()
        check("case study" in note.lower() and "Figma" in note,
              "project note explains on-site case studies and Figma links")
        check(all(term in note for term in ("128 reachable frames", "200 prototype actions", "51/51 modeled checks")),
              "project note summarizes recorded prototype evidence")
        check("no measured business outcomes are claimed" not in note.lower(),
              "work section no longer leads with an apologetic disclaimer")
    run("recruiter project storytelling, metadata and evidence", recruiter_content_and_evidence)

    def recruiter_about_and_certification():
        p = newpage()
        visit(p)
        check(p.locator("#about img").count() == 0, "about section does not repeat the hero portrait")
        check(p.locator("#about .about-stamp").count() == 1, "about section keeps a typographic identity mark")
        about = p.locator("#about").inner_text().lower()
        check(not any(term in about for term in
                      ("leadership", "time management", "self-motivation", "adaptability")),
              "generic unsupported soft-skill list removed")
        tools = p.locator("#about .skill-group").nth(1).inner_text()
        check(tools.index("Figma") < tools.index("Adobe XD") < tools.index("Google Stitch"),
              "Figma leads and Google Stitch is clearly identified")
        check("AI-assisted UI design" in tools, "Stitch purpose is explained")
        certificate = p.locator("#career .certificate-copy").inner_text().lower()
        check("applied the coursework" in certificate and "independent" in certificate,
              "certification describes practical application")
        check(not any(term in certificate for term in
                      ("user research", "wireframing", "prototyping", "usability principles")),
              "certification no longer repeats the About methods list")
        mca = p.locator("#career .entry").first
        check(mca.locator(".entry-type").inner_text().strip() == "2024–2026",
              "MCA study dates remain accurate")
        check("Nandha Engineering College, Erode" in mca.locator("p").inner_text()
              and "Graduated 2026" in mca.locator("p").inner_text(),
              "MCA entry clearly confirms graduation and institution")
    run("about section, tool clarity and practical certification takeaway", recruiter_about_and_certification)

    def recruiter_link_semantics_and_visual_copy():
        for path in PAGES:
            p = newpage()
            visit(p, path)
            links = p.locator("a").evaluate_all("""els => els.map(a => ({
                href: a.getAttribute('href') || '',
                target: a.getAttribute('target') || '',
                text: a.textContent || '',
                label: a.getAttribute('aria-label') || ''
            }))""")
            for link in links:
                if "↗" in link["text"] or "↗" in link["label"]:
                    check(link["target"] == "_blank",
                          "external/new-tab arrow semantics on " + path + " " + link["href"])
            images = p.locator("img[alt]").evaluate_all(
                "els => els.map(el => el.getAttribute('alt').toLowerCase())")
            check(not any("artwork showing" in alt or "original ui screenshot" in alt
                          or "supplied project visuals" in alt for alt in images),
                  "natural descriptive image alternatives on " + path)
            captions = p.locator(".visual-caption").all_inner_texts()
            check(not any(label.strip().lower() in
                          ("original ui screenshot", "original project artwork", "original branding",
                           "supplied project visuals") for label in captions),
                  "no generic image caption copy on " + path)
        p = newpage()
        visit(p)
        check("↗" not in p.locator(".nav-contact").inner_text(),
              "same-page Let's talk link does not use external-link arrow")
        for href in ("https://www.linkedin.com/in/b-s-athithiyan-a22630201",
                     "https://github.com/Athithiyan-org-s/portfolio-website"):
            link = p.locator('a[href="' + href + '"]')
            check(link.get_attribute("target") == "_blank" and
                  link.get_attribute("rel") and "noopener" in link.get_attribute("rel"),
                  "social link opens safely in a new tab")
        check(p.locator('meta[property="og:image"]').count() == 1 and
              p.locator('meta[property="og:title"]').count() == 1 and
              p.locator('meta[property="og:description"]').count() == 1,
              "homepage Open Graph preview metadata is present")
        check(p.locator('meta[name="twitter:card"]').get_attribute("content") == "summary_large_image",
              "large social preview card is configured")
    run("external-link arrow semantics, descriptive image copy and social metadata", recruiter_link_semantics_and_visual_copy)

    def mobile_menu_closes_after_every_section_link():
        p = newpage(390, motion="no-preference")
        visit(p)
        for href in ("#work", "#process", "#about", "#career", "#contact"):
            menu = p.locator("#menu-toggle")
            if menu.get_attribute("aria-expanded") != "true":
                menu.click()
            link = p.locator('#main-navigation a[href="' + href + '"]')
            link.click()
            p.wait_for_function("(expected) => location.hash === expected", arg=href)
            check(menu.get_attribute("aria-expanded") == "false",
                  "mobile drawer closes after " + href)
    run("mobile navigation closes after every section selection", mobile_menu_closes_after_every_section_link)

    def case_study_links_and_depth():
        p = newpage()
        visit(p)
        cards = p.locator(".project-grid .project-open")
        check(cards.count() == 7, "all seven case study links are present")
        for i in range(cards.count()):
            href = cards.nth(i).get_attribute("href")
            check(href and href.startswith("./case-studies/"),
                  "project card opens an on-site case study")
            detail = newpage()
            visit(detail, "/" + href.removeprefix("./"))
            check(detail.locator("#challenge").count() == 1 and
                  detail.locator("#decisions").count() == 1,
                  "case study presents problem and design decisions " + href)
            check(detail.locator('a[href*="figma.com"]').count() >= 1,
                  "Figma design or prototype remains inside case study " + href)
    run("on-site case study routes and Figma links", case_study_links_and_depth)

    def featured_case_study_evidence_notices():
        expected = {
            "resolveops": ("128/128 reachable frames", "224/224 modeled checks passed", "36 scenario endpoints"),
            "hireflow": ("15 high-fidelity desktop screens", "24 component configurations",
                         "200 recorded prototype actions"),
            "interviewmate": ("20 primary mobile screens", "92 connected frames",
                              "358 prototype actions", "51/51 modeled checks"),
        }
        for slug, evidence in expected.items():
            p = newpage()
            visit(p, "/case-studies/" + slug + ".html")
            notice = p.locator(".case-notice").inner_text().lower()
            check("prototype evidence" in notice,
                  "featured case study leads with prototype evidence: " + slug)
            check("no measured business outcomes are claimed" not in notice,
                  "apologetic disclaimer removed from case notice: " + slug)
            check(all(item in notice for item in evidence),
                  "case notice highlights documented evidence: " + slug)
    run("featured case studies lead with verifiable prototype evidence", featured_case_study_evidence_notices)

    def featured_project_hierarchy():
        for width in (390, 768, 1440):
            p = newpage(width)
            visit(p)
            cards = p.locator('.project-grid > article.project')
            check(cards.count() == 7, "all seven original projects retained")
            check(cards.first.locator('h3').inner_text() == 'ResolveOps', "flagship comes first")
            check(cards.nth(1).locator('h3').inner_text() == 'HireFlow' and
                  cards.nth(2).locator('h3').inner_text() == 'InterviewMate',
                  "supporting featured projects follow")
            check(p.locator('.project--flagship').count() == 1, "one flagship")
            heading = p.locator('.project-collection-heading')
            check(heading.is_visible() and heading.inner_text().strip().casefold() == 'more design explorations',
                  "earlier work has a clear, visible group label")
            check(cards.first.locator('.project-index').inner_text().strip().casefold().startswith('01 · flagship'),
                  "flagship numbering and label")
            check(cards.nth(1).locator('.project-index').inner_text().strip().casefold().startswith('02 · featured') and
                  cards.nth(2).locator('.project-index').inner_text().strip().casefold().startswith('03 · featured'),
                  "featured numbering and labels")
            grid = p.locator('.project-grid').bounding_box()
            lead = cards.first.bounding_box()
            other = cards.nth(1).bounding_box()
            check(abs(grid['width'] - lead['width']) < 3, "flagship fills collection width")
            check(lead['y'] < other['y'], "flagship appears above other cards")
            if width >= 761:
                check(other['width'] < lead['width'] * .6, "desktop hierarchy has two supporting columns")
                check(cards.first.evaluate("el => getComputedStyle(el).display") == 'grid',
                      "desktop flagship uses a balanced image/text layout")
            else:
                check(abs(other['width'] - lead['width']) < 3, "mobile cards use full width")
            check(p.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"),
                  "featured layout does not overflow")
        p = newpage()
        visit(p)
        for i in range(7):
            card = p.locator('.project-grid > article.project').nth(i)
            label = card.locator('.project-index').inner_text()
            check(label.startswith(str(i+1).zfill(2)), "ordered project numbering")
            href = card.locator('.project-open').get_attribute('href')
            detail = newpage()
            visit(detail, '/' + href.removeprefix('./'))
            check(detail.locator('.case-hero .eyebrow').first.inner_text().startswith(str(i+1).zfill(2) + ' /'),
                  "case study numbering agrees with homepage")
    run("featured project hierarchy across mobile tablet and desktop", featured_project_hierarchy)

    def new_project_gallery(slug, assets):
        p = newpage()
        visit(p, "/case-studies/" + slug + ".html")
        links = p.locator(".gallery-link[data-gallery]")
        check(links.count() == 4, "four original screenshots")
        check(p.locator(".case-hero a[href*='figma.com']").count() == 3,
              "three Figma links")
        for i, (name, width, height) in enumerate(assets):
            link = links.nth(i)
            img = link.locator("img")
            link.scroll_into_view_if_needed()
            check(link.get_attribute("href").endswith("/assets/" + name), "original PNG link")
            p.wait_for_function(
                """(args) => { const im = document.querySelectorAll('.gallery-link img')[args[0]];
                    return im.complete && im.naturalWidth === args[1] && im.naturalHeight === args[2]
                        && im.dataset.assetState === 'loaded'; }""", arg=[i, width, height])
            check(img.get_attribute("width") == str(width) and img.get_attribute("height") == str(height),
                  "intrinsic dimensions")
            check(p.request.get(base + "/assets/" + name).ok, "original PNG is served")
        first = links.first
        first.focus()
        p.keyboard.press("Enter")
        d = p.locator("dialog[open]")
        d.wait_for()
        p.wait_for_function("document.querySelector('#viewer-image').naturalWidth > 0")
        check("1 of 4" in p.locator("#viewer-count").inner_text(), "first gallery image")
        p.keyboard.press("ArrowRight")
        check("2 of 4" in p.locator("#viewer-count").inner_text(), "next gallery image")
        p.keyboard.press("Escape")
        d.wait_for(state="hidden")
        check(p.evaluate("document.activeElement.matches('.gallery-link')"), "gallery focus returns")
    for slug, assets in NEW_PROJECT_ASSETS.items():
        run("original gallery images and keyboard controls " + slug,
            lambda slug=slug, assets=assets: new_project_gallery(slug, assets))

    def new_project_fallback():
        p = newpage()
        p.route("**/*hireflow-dashboard.webp", lambda route: route.abort())
        visit(p, "/case-studies/hireflow.html")
        p.wait_for_function("document.querySelector('.case-hero img').dataset.assetState === 'loaded'")
        check(p.locator(".case-hero img").get_attribute("src").endswith(".png"),
              "original PNG fallback for new project")
    run("new project WebP fallback", new_project_fallback)
    def watch_section_feedback(p):
        p.evaluate("""() => {
            window.sectionFeedback = [];
            document.addEventListener('click', event => {
                const link = event.target.closest('a[href]');
                if (!link) return;
                const bars = document.querySelectorAll('.section-transition');
                const bar = bars[0];
                const rect = bar?.getBoundingClientRect();
                const spinner = bar?.querySelector('.section-transition-spinner');
                window.sectionFeedback.push({
                    dx: rect ? rect.x + rect.width / 2 - innerWidth / 2 : null,
                    dy: rect ? rect.y + rect.height / 2 - innerHeight / 2 : null,
                    width: rect?.width,
                    height: rect?.height,
                    radius: bar ? getComputedStyle(bar).borderRadius : null,
                    color: bar ? getComputedStyle(bar).color : null,
                    themeColor: getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(),
                    spokes: spinner?.querySelectorAll('line').length,
                    spinnerAnimation: spinner ? getComputedStyle(spinner).animationName : null,
                    count: bars.length,
                    hidden: bar?.getAttribute('aria-hidden'),
                    pointer: bar ? getComputedStyle(bar).pointerEvents : null,
                    animation: bar ? getComputedStyle(bar).animationName : null,
                    prevented: event.defaultPrevented
                });
            });
        }""")
    def check_section_feedback(p, hash_value):
        p.wait_for_function("(hash) => location.hash === hash", arg=hash_value)
        result = p.evaluate("window.sectionFeedback.slice(-1)[0]")
        check(result and result["count"] == 1, "one decorative section indicator")
        check(result["hidden"] == "true" and result["pointer"] == "none",
              "feedback does not block interaction or assistive technology")
        check(abs(result["dx"]) < 2 and abs(result["dy"]) < 2,
              "loader is centered in the viewport")
        check(50 <= result["width"] <= 80 and 50 <= result["height"] <= 80,
              "compact loader does not cover the screen")
        check(result["radius"] == "22px", "rounded loader panel")
        check(result["spokes"] == 12 and result["spinnerAnimation"] == "section-spinner-turn",
              "segmented activity spinner")
        check(result["animation"] == "section-pop", "brief panel fade and scale")
        check(not result["prevented"], "native navigation not intercepted")
        p.locator(".section-transition").wait_for(state="detached", timeout=2500)
        check(p.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"),
              "feedback does not cause overflow")
    def section_click_desktop():
        p = newpage(1440, motion="no-preference")
        visit(p)
        watch_section_feedback(p)
        p.locator('.nav-links a[href="#work"]').click()
        check_section_feedback(p, "#work")
        p.locator('.nav-links a[href="#process"]').click()
        check_section_feedback(p, "#process")
    run("desktop centered section feedback", section_click_desktop)

    def section_click_dark():
        p = newpage(390, dark=True, motion="no-preference")
        visit(p)
        watch_section_feedback(p)
        p.locator("#menu-toggle").click()
        p.locator('.nav-links a[href="#about"]').click()
        check_section_feedback(p, "#about")
        result = p.evaluate("window.sectionFeedback.slice(-1)[0]")
        check(result["color"] == "rgb(243, 238, 229)" and
              result["themeColor"] == "#f3eee5", "spinner follows the dark theme")
    run("centered section feedback in dark mode", section_click_dark)

    def section_motion_change():
        p = newpage(1440, motion="no-preference")
        visit(p)
        p.evaluate("document.querySelector('.nav-links a[href=\\\"#work\\\"]').click()")
        p.locator(".section-transition").wait_for(state="attached")
        p.emulate_media(reduced_motion="reduce")
        p.locator(".section-transition").wait_for(state="detached", timeout=1500)
        check(p.evaluate("location.hash") == "#work", "motion change preserves navigation")
    run("active section feedback clears when reduced motion is enabled", section_motion_change)

    def section_click_mobile():
        p = newpage(390, motion="no-preference")
        visit(p)
        watch_section_feedback(p)
        p.locator("#menu-toggle").click()
        p.locator('.nav-links a[href="#about"]').click()
        check_section_feedback(p, "#about")
        check(p.locator("#menu-toggle").get_attribute("aria-expanded") == "false",
              "mobile menu still closes")
        check(p.evaluate("document.activeElement.id") == "about",
              "mobile section focus preserved")
    run("mobile section click feedback and focus", section_click_mobile)

    def section_click_case():
        p = newpage(motion="no-preference")
        visit(p, "/case-studies/hireflow.html")
        watch_section_feedback(p)
        p.locator('.case-toc a[href="#gallery"]').focus()
        p.keyboard.press("Enter")
        check_section_feedback(p, "#gallery")
        p.evaluate("""() => {
            document.querySelector('.case-toc a[href="#decisions"]').click();
            document.querySelector('.case-toc a[href="#gallery"]').click();
            document.querySelector('.case-toc a[href="#gallery"]').click();
        }""")
        check_section_feedback(p, "#gallery")
        check(p.evaluate("window.sectionFeedback.slice(-3).every(event => event.count === 1)"),
              "rapid and repeated clicks replace the indicator")
    run("case study keyboard and repeated section feedback", section_click_case)

    def section_click_reduced_motion():
        p = newpage(1440)
        visit(p)
        p.locator('.nav-links a[href="#work"]').click()
        p.wait_for_function("location.hash === '#work'")
        check(p.locator(".section-transition").count() == 0, "no animation for reduced motion")
    run("section navigation respects reduced motion", section_click_reduced_motion)

    def section_click_no_js():
        p = newpage(1440, js=False)
        visit(p)
        p.locator('.nav-links a[href="#work"]').click()
        p.wait_for_url("**/#work")
        check(p.locator(".section-transition").count() == 0, "native link works without JS")
    run("section navigation works without JavaScript", section_click_no_js)

    def wait_observed(p, expression, timeout=8):
        # Poll through Playwright's direct evaluation instead of injecting a string
        # evaluator into the page. Keep the production Content Security Policy.
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if p.evaluate(expression):
                return
            p.wait_for_timeout(40)
        raise AssertionError("Timed out observing browser state: " + expression)

    def motion_navigation():
        p = newpage(1440, motion="no-preference")
        visit(p)
        p.locator('.nav-links a[href="#about"]').click()
        wait_observed(p, "location.hash === '#about' && document.querySelector('.nav-links a[href=\"#about\"]').getAttribute('aria-current') === 'location'")
        check(p.locator('#main-navigation [aria-current="location"]').count() == 1,
              "only the visible section is marked current")
        wait_observed(p, """() => {
            const bar = document.querySelector('.nav-section-indicator');
            const link = document.querySelector('#main-navigation [aria-current="location"]');
            if (!bar || !link) return false;
            const a = bar.getBoundingClientRect(), b = link.getBoundingClientRect();
            return Math.abs(a.left - b.left) < 2 && Math.abs(a.width - b.width) < 2;
        }""")
        p.evaluate("document.getElementById('process').scrollIntoView()")
        wait_observed(p, "document.querySelector('.nav-links a[href=\"#process\"]').getAttribute('aria-current') === 'location'")
        p.locator('#process h2.motion-reveal').wait_for()
    run("sliding navigation follows actual scroll and section headings reveal", motion_navigation)

    def motion_mobile_menu():
        p = newpage(390, motion="no-preference")
        visit(p)
        menu = p.locator('#menu-toggle')
        menu.click()
        check(menu.get_attribute('aria-expanded') == 'true', "mobile menu opens")
        wait_observed(p, "getComputedStyle(document.querySelector('.menu-line-middle')).opacity === '0'")
        check(p.locator('.menu-line-top').evaluate("el => getComputedStyle(el).transform !== 'none'"), "hamburger morph")
        p.keyboard.press('Escape')
        check(menu.get_attribute('aria-expanded') == 'false', "Escape closes the menu")
        check(p.evaluate("document.activeElement.id") == 'menu-toggle', "menu focus returns")
        menu.click()
        p.locator('.nav-links a[href="#about"]').click()
        wait_observed(p, "document.querySelector('.nav-links a[href=\"#about\"]').getAttribute('aria-current') === 'location'")
        check(menu.get_attribute('aria-expanded') == 'false', "section click closes menu")
        check(p.evaluate("document.activeElement.id") == 'about', "section focus preserved")
        check(not p.locator('.nav-section-indicator').is_visible(), "desktop underline not over mobile menu")
    run("animated mobile menu and accessible navigation", motion_mobile_menu)

    def motion_image_loading():
        p = newpage(1440, motion="no-preference")
        p.route('**/*hireflow-dashboard.webp', lambda route: route.continue_(url=route.request.url + '?motion-test-delay=1'))
        visit(p, '/case-studies/hireflow.html')
        wait_observed(p, """() => {
            const panel = document.querySelector('.case-hero .project-visual');
            const img = panel.querySelector('img');
            return !img.complete && img.dataset.assetState === 'loading' &&
                getComputedStyle(panel, '::after').animationName === 'motion-shimmer';
        }""")
        wait_observed(p, "document.querySelector('.case-hero img').dataset.assetState === 'loaded'")
        check(p.locator('.case-hero .project-visual').evaluate("el => getComputedStyle(el, '::after').animationName") == 'none',
              "shimmer stops when image is loaded")
    run("genuine pending screenshot shimmers and stops on load", motion_image_loading)

    def motion_gallery():
        p = newpage(motion="no-preference")
        visit(p, '/case-studies/hireflow.html')
        p.locator('.gallery-link').first.focus()
        p.keyboard.press('Enter')
        d = p.locator('dialog[open]')
        d.wait_for()
        check(d.evaluate("el => getComputedStyle(el).animationName") == 'motion-gallery-open', "gallery entrance motion")
        wait_observed(p, "document.querySelector('#viewer-image').naturalWidth > 0 && !document.querySelector('#viewer-image').hidden")
        check(p.locator('#viewer-image').evaluate("el => getComputedStyle(el).animationName") == 'motion-gallery-image', "image reveal motion")
        p.keyboard.press('Escape')
        d.wait_for(state='hidden')
        check(p.evaluate("document.activeElement.matches('.gallery-link')"), "native close and focus restore")
    run("gallery open and image reveal with native keyboard close", motion_gallery)

    def motion_theme():
        p = newpage(1440, motion="no-preference")
        visit(p)
        result = p.evaluate("""() => {
            document.querySelector('.theme-toggle').click();
            return [document.documentElement.dataset.theme, document.documentElement.classList.contains('motion-theme-switch')];
        }""")
        check(result == ['dark', True], "theme changes immediately with motion")
        wait_observed(p, "!document.documentElement.classList.contains('motion-theme-switch')")
        p.reload(wait_until='load')
        check(p.evaluate("document.documentElement.dataset.theme") == 'dark', "theme persists")
        check(not p.evaluate("document.documentElement.classList.contains('motion-theme-switch')"), "no theme animation on reload")
    run("theme switch motion and persistence", motion_theme)

    def motion_copy():
        p = newpage(1440, motion="no-preference")
        p.add_init_script("""Object.defineProperty(navigator, 'clipboard', {configurable:true,
            value:{writeText:async () => { if (window.motionCopyFails) throw Error('denied'); }}});
            document.execCommand = () => false;""")
        visit(p)
        button = p.locator('#copy-email')
        button.click()
        wait_observed(p, "document.querySelector('#copy-email').dataset.copyState === 'success'")
        check(button.locator('span[aria-hidden="true"]').inner_text() == chr(10003), "successful copy displays checkmark")
        check(button.locator('span[aria-hidden="true"]').evaluate("el => getComputedStyle(el).animationName") == 'motion-check', "checkmark motion")
        p.evaluate("window.motionCopyFails = true")
        button.click()
        wait_observed(p, "document.querySelector('#copy-email').dataset.copyState === 'failure'")
        check(p.locator('#copy-label').inner_text() == 'Copy email', "failed copy does not claim success")
        check(button.locator('span[aria-hidden="true"]').evaluate("el => getComputedStyle(el).animationName") == 'none', "no false success animation")
    run("copy email animates only after actual success", motion_copy)

    def motion_shared_projects():
        p = newpage(1440, motion="no-preference")
        visit(p)
        slugs = ["sliver-banking", "weather", "smart-home", "ecommerce", "hireflow", "interviewmate", "resolveops"]
        check(p.locator('.project-visual[data-motion-project]').count() == len(slugs), "all seven cards have matching transition identities")
        supported = p.evaluate("CSS.supports('view-transition-name', 'project-hireflow')")
        for slug in slugs:
            panel = p.locator('[data-motion-project="' + slug + '"]')
            check(panel.count() == 1, "unique home project identity " + slug)
            if supported:
                check(panel.evaluate("el => getComputedStyle(el).viewTransitionName") == 'project-' + slug, "home transition name " + slug)
        p.locator('.project-open[href*="hireflow.html"]').click()
        p.wait_for_url('**/case-studies/hireflow.html')
        check(p.locator('.case-hero [data-motion-project="hireflow"]').count() == 1, "matching destination identity")
        for slug in slugs:
            visit(p, '/case-studies/' + slug + '.html')
            panel = p.locator('.case-hero [data-motion-project="' + slug + '"]')
            check(panel.count() == 1, "case hero identity " + slug)
            if supported:
                check(panel.evaluate("el => getComputedStyle(el).viewTransitionName") == 'project-' + slug, "case transition name " + slug)
    run("all seven shared-element pairs and native project navigation", motion_shared_projects)

    def motion_reduced():
        p = newpage(1440, motion="reduce")
        visit(p)
        p.locator('.nav-links a[href="#work"]').click()
        wait_observed(p, "document.querySelector('.nav-links a[href=\"#work\"]').getAttribute('aria-current') === 'location'")
        check(p.locator('.nav-section-indicator').evaluate("el => getComputedStyle(el).transitionDuration") == '0s', "static scroll indicator")
        check(p.locator('#work h2').evaluate("el => getComputedStyle(el).animationName") == 'none', "no text reveal motion")
        check(p.locator('.project-visual[data-motion-project]').first.evaluate("el => !getComputedStyle(el).viewTransitionName || getComputedStyle(el).viewTransitionName === 'none'"), "shared transition disabled")
        p.locator('.theme-toggle').click()
        check(not p.evaluate("document.documentElement.classList.contains('motion-theme-switch')"), "no theme motion")
        visit(p, '/case-studies/hireflow.html')
        p.locator('.gallery-link').first.click()
        check(p.locator('dialog[open]').evaluate("el => getComputedStyle(el).animationName") == 'none', "no gallery entrance motion")
        p.keyboard.press('Escape')
    run("motion system honors reduced-motion preference", motion_reduced)

    def keyboard():
        p=newpage()
        visit(p)
        p.keyboard.press("Tab")
        check(p.evaluate("document.activeElement.classList.contains('skip')"), "skip link first")
        check(p.evaluate("getComputedStyle(document.activeElement).outlineStyle !== 'none'"), "focus indicator")
        p.keyboard.press("Enter")
        check(p.evaluate("document.activeElement.id") == "main", "skip link target focus")
        menu=p.locator("#menu-toggle")
        menu.focus()
        p.keyboard.press("Enter")
        check(menu.get_attribute("aria-expanded")=="true", "keyboard opens mobile menu")
        p.keyboard.press("Escape")
        check(menu.get_attribute("aria-expanded")=="false" and p.evaluate("document.activeElement.id")=="menu-toggle","escape restores focus")
        theme=p.get_by_role("button",name="Dark mode")
        theme.focus()
        p.keyboard.press("Space")
        check(theme.get_attribute("aria-pressed")=="true", "theme keyboard state")
        p.reload(wait_until="load")
        check(p.evaluate("document.documentElement.dataset.theme")=="dark","theme survives reload")
    run("keyboard navigation and theme persistence",keyboard)
    def gallery():
        p=newpage()
        visit(p,PAGES[1])
        link=p.locator(".gallery-link").first
        link.focus()
        p.keyboard.press("Enter")
        d=p.locator("dialog[open]")
        d.wait_for()
        check(p.evaluate("document.activeElement.hasAttribute('data-viewer-close')"), "modal initial focus")
        p.keyboard.press("ArrowRight")
        check("2 of" in p.locator("#viewer-count").inner_text(),"gallery keyboard next")
        p.keyboard.press("Escape")
        d.wait_for(state="hidden")
        check(p.evaluate("document.activeElement.matches('.gallery-link')"), "gallery focus return")
    run("gallery keyboard and focus return",gallery)
    def personal_brand():
        # Verify the same accessible identity on every published portfolio page.
        for i, path in enumerate(PAGES):
            p = newpage(390 if i % 2 else 1440, dark=bool(i % 2))
            visit(p, path)
            brand = p.get_by_role("link", name="Athithiyan, home", exact=True)
            check(brand.count() == 1 and brand.is_visible(), "accessible brand home link " + path)
            mark = brand.locator(".brand-mark")
            check(mark.get_attribute("aria-hidden") == "true", "decorative monogram hidden from assistive technology")
            glyph = mark.locator("svg path").get_attribute("d")
            favicon = p.request.get(base + "/favicon.svg")
            check(favicon.ok and glyph and glyph in favicon.text(), "consistent header and browser-tab monogram " + path)
            check(mark.locator("svg .brand-accent").count() == 1, "accent dot")
            check("Clarity through design." in p.locator("footer.contact, footer.case-footer").inner_text(), "consistent footer signature")
            check(p.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"), "no branding overflow")
        p = newpage(320, js=False)
        visit(p)
        check(p.locator(".brand-mark svg").is_visible(), "monogram works without JavaScript")
        check(p.locator("#hero-title em").inner_text() == "Clarity through design.", "new positioning statement")
        intro = p.locator(".hero .intro").inner_text()
        check(all(word in intro for word in ("mobile apps", "SaaS", "enterprise tools")), "clear project focus")
        check(p.locator(".hero-actions a[href='#work']").is_visible(), "work CTA preserved")
        check(p.locator(".hero-actions a[download]").is_visible(), "CV download preserved")
        check(p.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"), "small-screen brand layout")
    run("consistent personal brand and focused homepage introduction", personal_brand)

    def no_js():
        p=newpage(js=False)
        visit(p)
        check(p.locator("#main-navigation").is_visible(), "no-JS links visible")
        check(not p.locator("#copy-email").is_visible(), "no-JS copy control hidden")
        check(p.locator("h1").is_visible(),"no-JS content visible")
        visit(p,PAGES[1])
        check(p.locator(".gallery-link").first.is_visible(),"native gallery link visible")
    run("no JavaScript progressive enhancement",no_js)
    def consistent_project_thumbnails():
        originals = {
            "sliver-banking": ("sliver-bank-brand.webp", 710, 471),
            "weather": ("weather-app-artwork.webp", 1024, 1024),
            "smart-home": ("smart-home-artwork.webp", 1170, 725),
            "ecommerce": ("ecommerce-luxe-screen.webp", 312, 705),
            "hireflow": ("hireflow-dashboard.webp", 2048, 1456),
            "interviewmate": ("interviewmate-home.webp", 780, 1688),
            "resolveops": ("resolveops-overview.webp", 2048, 1365),
        }
        for width, dark in ((320, False), (390, True), (768, False), (1440, True)):
            p = newpage(width, dark)
            visit(p)
            check(p.locator("#work .project-visual[data-motion-project]").count() == 7,
                  "all seven original project visuals retained")
            for slug, (filename, iw, ih) in originals.items():
                stage = p.locator('#work .project-visual[data-motion-project="' + slug + '"]')
                stage.evaluate("el => el.scrollIntoView({block:'center',behavior:'instant'})")
                img = stage.locator('img[data-asset-state="loaded"]')
                img.wait_for()
                check(img.get_attribute("data-original-src") == "/assets/" + filename,
                      "original image source retained: " + slug)
                geometry = stage.evaluate("""el => {
                    const i=el.querySelector('img'), r=el.getBoundingClientRect(), a=i.getBoundingClientRect();
                    const s=getComputedStyle(i);
                    return {width:i.naturalWidth,height:i.naturalHeight,fit:s.objectFit,
                        ratio:r.width/r.height,top:a.top-r.top,bottom:r.bottom-a.bottom,
                        left:a.left-r.left,right:r.right-a.right,
                        flagship:el.parentElement.classList.contains('project--flagship'),
                        labels:[...el.querySelectorAll('.visual-id,.visual-caption')].every(label=>{
                            const b=label.getBoundingClientRect();
                            return label.classList.contains('visual-id')?b.bottom<=a.top+1:b.top>=a.bottom-1;
                        })};
                }""")
                check((geometry["width"],geometry["height"]) == (iw,ih),
                      "original intrinsic image dimensions: " + slug)
                check(geometry["fit"] == "contain", "no cropping: " + slug)
                check(min(geometry["top"], geometry["bottom"]) >= 29 and
                      min(geometry["left"], geometry["right"]) >= 11,
                      "consistent thumbnail safe area: " + slug)
                if not (geometry["flagship"] and width > 760):
                    check(abs(geometry["ratio"] - (1.35 if width <= 420 else 1.55)) < .03,
                          "consistent responsive thumbnail aspect ratio: " + slug)
                check(geometry["labels"], "labels do not overlap the image safe area: " + slug)
            check(p.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"),
                  "no thumbnail layout overflow")
    run("consistent original project thumbnails across responsive widths", consistent_project_thumbnails)

    def slow_images():
        p=newpage()
        def slow(route):
            if route.request.resource_type == "image":
                time.sleep(0.35)
            route.continue_()
        p.route("**/*",slow)
        visit(p)
        check(p.locator("h1").is_visible(),"heading while artwork delayed")
        check(p.evaluate("getComputedStyle(document.body).marginTop === '0px'"),"styles while assets delayed")
        p.locator(".hero-profile-image").wait_for()
        p.wait_for_function("document.querySelector('.hero-profile-image').naturalWidth > 0")
    run("delayed image responses",slow_images)
    def primary_failure():
        p=newpage()
        p.route("**/assets/cache/**/athithiyan-profile.webp",lambda route:route.abort())
        visit(p)
        p.wait_for_function("document.querySelector('.hero-profile-image').dataset.assetState === 'loaded'")
        check("/assets/athithiyan-profile.webp" in p.locator(".hero-profile-image").get_attribute("src"),"original retry")
    run("primary CDN image failure recovers via original",primary_failure)
    def all_failure(path, expected):
        p=newpage()
        p.route("**/*", lambda route: route.abort() if route.request.resource_type=="image" else route.continue_())
        visit(p,path)
        imgs=p.locator("img[src]")
        for i in range(imgs.count()):
            img=imgs.nth(i)
            # A rejected image can become hidden between is_visible() and
            # Playwright's actionability wait. Scroll synchronously if pending;
            # the actual unavailable state and visible fallbacks remain required.
            img.evaluate("el => { if (!el.hidden) el.scrollIntoView({block:'center', behavior:'instant'}); }")
            p.wait_for_function("(i)=>document.querySelectorAll('img[src]')[i].dataset.assetState==='unavailable'",arg=i)
        check(p.locator(".asset-unavailable:visible, .asset-fallback:visible").count()>=expected,"missing failure placeholders")
        check(p.locator("h1").is_visible(),"page text still visible")
        check(p.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"),"failure layout overflow")
    run("all homepage images fail",lambda:all_failure("/",2))
    run("all case study images fail",lambda:all_failure(PAGES[1],3))
    def alternate_failure():
        p=newpage()
        p.route("**/*sliver-bank-brand.webp",lambda route:route.abort())
        visit(p,PAGES[1])
        img=p.locator(".case-hero img").first
        p.wait_for_function("document.querySelector('.case-hero img').dataset.assetState==='loaded'")
        check(img.get_attribute("src").endswith(".png"),"PNG alternate not used")
    run("WebP failure recovers via original PNG",alternate_failure)
    def reduced_motion():
        p=newpage()
        visit(p)
        check(p.evaluate("getComputedStyle(document.querySelector('.hero h1')).animationName === 'none'"),"hero reduced motion")
    run("reduced motion",reduced_motion)
    def reload():
        def settled(p):
            p.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))))")
        def check_contact(p):
            p.wait_for_function("""location.hash === '#contact' && scrollY > 100 &&
                document.getElementById('contact').getBoundingClientRect().top < innerHeight &&
                document.getElementById('contact').getBoundingClientRect().bottom > 0""")
            check(p.locator("#contact").is_visible(), "contact section is visible")

        p=newpage()
        visit(p)
        p.evaluate("scrollTo(0,document.body.scrollHeight)")
        p.wait_for_function("scrollY > 100")
        response = p.reload(wait_until="load")
        check(response is not None and response.status == 200, "homepage reload HTTP status")
        settled(p)
        p.wait_for_function("scrollY <= 2")
        check(p.evaluate("scrollY")<=2,"homepage refresh must reset")

        # A same-document fragment navigation has no new HTTP response.
        response = p.goto(base + "/#contact", wait_until="domcontentloaded")
        check(response is None or response.status == 200, "same-document anchor navigation")
        check_contact(p)
        response = p.reload(wait_until="load")
        check(response is not None and response.status == 200, "anchored reload HTTP status")
        settled(p)
        check_contact(p)

        # A fresh deep link must still return an actual successful HTTP response.
        fresh = newpage()
        visit(fresh,"/#contact")
        check_contact(fresh)
    run("homepage refresh and anchor navigation",reload)
    browser.close()
    print(json.dumps({"engine":engine.name,"passed":len(results),"failed":len(errors),"errors":errors}),flush=True)
    return len(errors)

if __name__ == "__main__":
    server=ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=str(ROOT/"dist")))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base="http://127.0.0.1:"+str(server.server_port)
    failures=0
    try:
        with sync_playwright() as p:
            for engine in [p.chromium,p.firefox,p.webkit]:
                failures+=browser_checks(engine,base)
    finally:
        server.shutdown()
    raise SystemExit(bool(failures))
