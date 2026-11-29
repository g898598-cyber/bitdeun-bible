"""PWA 검사 — 매니페스트, 서비스워커 등록/제어, 오프라인 재방문."""
import http.server, socketserver, threading, functools, os, json, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a, **k):
        pass

socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{httpd.server_address[1]}/"

from playwright.sync_api import sync_playwright

problems = []
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="ko-KR")
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.goto(BASE + "#/home", wait_until="networkidle")

    mf = page.evaluate("""async () => {
      const r = await fetch('manifest.json');
      return { ok: r.ok, data: await r.json() };
    }""")
    d = mf["data"]
    for key in ("name", "short_name", "start_url", "display", "background_color", "theme_color", "icons"):
        if key not in d:
            problems.append(f"manifest 필드 누락: {key}")
    if not mf["ok"]:
        problems.append("manifest.json 로드 실패")
    if not any(i.get("sizes") == "512x512" for i in d.get("icons", [])):
        problems.append("512 아이콘 없음")
    print("manifest:", d.get("name"), "| icons", len(d.get("icons", [])))

    for icon in d.get("icons", []):
        r = page.request.get(BASE + icon["src"])
        if not r.ok:
            problems.append(f"아이콘 {icon['src']} → {r.status}")

    ok_sw = page.evaluate("""async () => {
      if (!('serviceWorker' in navigator)) return 'no-sw';
      const reg = await navigator.serviceWorker.ready;
      return reg.active ? 'active' : 'no-active';
    }""")
    print("serviceWorker:", ok_sw)
    if ok_sw != "active":
        problems.append(f"서비스워커 상태 {ok_sw}")

    page.wait_for_timeout(1200)
    page.reload(wait_until="networkidle")
    controlled = page.evaluate("() => !!navigator.serviceWorker.controller")
    print("제어됨:", controlled)

    ctx.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    body = page.inner_text("body")
    if "삼둥말씀" in body and "오늘의 말씀" in body:
        print("오프라인 재방문: OK")
    else:
        problems.append("오프라인 재방문 실패")
    page.screenshot(path=os.path.join(ROOT, "screenshots", "m390x844-offline.png"))
    ctx.set_offline(False)
    if errs:
        problems.append("콘솔 오류: " + " | ".join(errs[:3]))
    b.close()

print("문제", len(problems), "건")
for x in problems:
    print("-", x)
sys.exit(1 if problems else 0)
