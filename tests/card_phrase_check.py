"""말씀카드 문장 끊김 검수 — 390×844에서 카드를 열어 큰 글씨(key)/본문(rest)과 캔버스를 계측·캡처"""
import http.server, socketserver, threading, functools, os, sys, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{httpd.server_address[1]}/"

from playwright.sync_api import sync_playwright

SHOT = os.path.join(ROOT, "screenshots")
os.makedirs(SHOT, exist_ok=True)
TARGETS = json.loads(os.environ.get("CARD_TARGETS") or "[]") or [
    {"b": "psa", "c": 1, "v": "1-3"},
    {"b": "psa", "c": 23, "v": "1-3"},
    {"b": "jhn", "c": 3, "v": "16"},
    {"b": "php", "c": 4, "v": "6-7"},
]
tag = os.environ.get("CARD_TAG") or "card"
errors = []

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    out = []
    for i, t in enumerate(TARGETS):
        page.goto(f"{base}#/card?b={t['b']}&c={t['c']}&v={t['v']}", wait_until="networkidle")
        try:
            page.wait_for_function("() => window.__cardMetrics && window.__cardMetrics.key", timeout=15000)
        except Exception as e:
            errors.append(f"{t} wait fail: {e}")
        page.wait_for_timeout(700)
        m = page.evaluate("() => window.__cardMetrics || null")
        lay = page.evaluate("() => window.SMD_cardLayoutInfo ? null : null")
        shot = os.path.join(SHOT, f"{tag}-{i+1}-{t['b']}{t['c']}-{t['v']}.png")
        page.locator("#cardCanvas").screenshot(path=shot)
        page.screenshot(path=shot.replace(".png", "-page.png"))
        out.append({"target": t, "metrics": m, "shot": os.path.relpath(shot, ROOT)})
    b.close()

print(json.dumps({"results": out, "errors": errors}, ensure_ascii=False, indent=1))
