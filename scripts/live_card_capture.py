import os, json, sys
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")
from playwright.sync_api import sync_playwright
OUT = "/workspace/downloads"
SHOT = "/workspace/downloads"
os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, accept_downloads=True)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto("https://g898598-cyber.github.io/bitdeun-bible/#/card?b=psa&c=91&v=1-2", wait_until="networkidle")
    page.wait_for_function("() => window.__cardMetrics && window.__cardMetrics.key", timeout=30000)
    page.wait_for_timeout(1500)
    page.click('[data-act="card-bg"][data-i="5"]')
    page.wait_for_timeout(1200)
    page.locator("#cardCanvas").screenshot(path=os.path.join(SHOT, "빛든말씀-순백-카드-화면.png"))
    page.screenshot(path=os.path.join(SHOT, "빛든말씀-순백-앱화면.png"))
    page.locator(".bg-row").screenshot(path=os.path.join(SHOT, "빛든말씀-순백-배경선택.png"))
    page.click('[data-act="card-bg"][data-i="0"]')
    page.wait_for_timeout(900)
    page.locator("#cardCanvas").screenshot(path=os.path.join(SHOT, "빛든말씀-한지크림-비교.png"))
    page.click('[data-act="card-bg"][data-i="5"]')
    page.wait_for_timeout(900)
    with page.expect_download(timeout=20000) as d:
        page.click('[data-act="card-save"]')
    path = os.path.join(OUT, "빛든말씀-순백-종이질감-시편91-1-2.png")
    d.value.save_as(path)
    print(json.dumps({"saved": path, "errors": errs}, ensure_ascii=False))
    br.close()
