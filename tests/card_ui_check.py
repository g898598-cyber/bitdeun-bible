"""말씀카드 화면 검수 — 390×844에서 카드를 열고 '다른 말씀'을 여러 번 눌러
   큰 글씨가 문장 중간에서 끊기지 않는지, 화면이 넘치지 않는지 확인하고 캡처한다."""
import http.server, socketserver, threading, functools, os, json, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
base = os.environ.get("CARD_BASE") or f"http://127.0.0.1:{httpd.server_address[1]}/"
if not base.endswith("/"):
    base += "/"

from playwright.sync_api import sync_playwright

SHOT = os.path.join(ROOT, "screenshots")
tag = os.environ.get("CARD_TAG", "ui")
start = os.environ.get("CARD_START", "psa:1:1-3")
b_, c_, v_ = start.split(":")
clicks = int(os.environ.get("CARD_CLICKS", "5"))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
    page.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    page.goto(f"{base}#/card?b={b_}&c={c_}&v={v_}", wait_until="networkidle")
    page.wait_for_function("() => window.__cardMetrics && window.__cardMetrics.key", timeout=20000)
    page.wait_for_timeout(900)

    rows = []
    def snap(n):
        m = page.evaluate("() => window.__cardMetrics")
        ref = page.eval_on_selector(".page-head p", "el => el.textContent")
        over = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        rows.append({"n": n, "ref": ref, **{k: m[k] for k in ("key", "keySize", "keyLines", "bodySize", "bodyLines")}, "hscroll": over})
        page.screenshot(path=os.path.join(SHOT, f"{tag}-{n}.png"))
        page.locator("#cardCanvas").screenshot(path=os.path.join(SHOT, f"{tag}-{n}-card.png"))

    snap(f"{b_}{c_}")
    for i in range(clicks):
        page.click('[data-act="card-random"]')
        page.wait_for_timeout(1100)
        snap(f"random{i+1}")
    # 배경 바꿔도 같은 글씨인지
    page.click('[data-act="card-bg"][data-i="4"]')
    page.wait_for_timeout(700)
    snap("bg-dark")
    b.close()

print(json.dumps({"rows": rows, "errors": errs}, ensure_ascii=False, indent=1))
