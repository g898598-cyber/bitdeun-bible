"""교계 소식 — 출간 소식이 맨 첫 번째에 고정으로 보이고 리틀리 새 창으로 연결되는지 확인."""
import http.server, socketserver, threading, functools, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a, **k):
        pass


httpd.RequestHandlerClass = Quiet
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{httpd.server_address[1]}/"

from playwright.sync_api import sync_playwright

OUT = os.path.join(ROOT, "screenshots")
PROBLEMS = []


def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        PROBLEMS.append(msg)


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)

    page.goto(BASE + "#/news", wait_until="networkidle")
    page.wait_for_timeout(700)

    cards = page.locator(".news")
    n = cards.count()
    check(n >= 7, f"카드 수 {n} (출간 2 + 국내 5)")
    first = cards.nth(0)
    second = cards.nth(1)
    t1 = first.locator("h3").inner_text()
    t2 = second.locator("h3").inner_text()
    check("우리도 가보자, 나사렛 동네" in t1 and "2권" in t1, f"첫 번째 카드 = 2권: {t1}")
    check("왕이신 예수 오신 밤" in t2 and "1권" in t2, f"두 번째 카드 = 1권: {t2}")
    for idx, card in enumerate([first, second]):
        href = card.get_attribute("href")
        tgt = card.get_attribute("target")
        rel = card.get_attribute("rel")
        check(href == "https://litt.ly/bitdeungang/sale/6vbrDVi", f"카드{idx+1} 링크 {href}")
        check(tgt == "_blank" and rel and "noopener" in rel, f"카드{idx+1} 새 창/rel {tgt}/{rel}")
        check("리틀리에서 바로 보기" in card.locator(".n-open").inner_text(), f"카드{idx+1} 안내문")
    # 금지 표현 / 필수 문구
    body = page.locator("body").inner_text()
    for w in ["성경 동화", "개역한글", "4~8세", "유치", "초등"]:
        check(w not in body, f"금지 표현 없음: {w}")
    check("정통 성경 이야기" in body, "정통 성경 이야기 문구 있음")
    check("빛든강" in body, "필명 빛든강 있음")

    # 세 번째 카드는 기존 실제 기사 그대로여야 함
    third = cards.nth(2).locator("h3").inner_text()
    check("개신교 인구" in third, f"세 번째 카드 = 기존 기사: {third}")

    page.screenshot(path=os.path.join(OUT, "news-publish-domestic.png"), full_page=True)
    first.scroll_into_view_if_needed()
    page.screenshot(path=os.path.join(OUT, "news-publish-top.png"))

    # 세계 교계 탭은 출간 소식 없이 그대로
    page.click('button[data-go="#/news/world"]')
    page.wait_for_timeout(600)
    wbody = page.locator("body").inner_text()
    check("나사렛 동네" not in wbody, "세계 교계에는 출간 소식 없음")
    check(page.locator(".news").count() == 5, f"세계 교계 카드 수 {page.locator('.news').count()}")
    page.screenshot(path=os.path.join(OUT, "news-publish-world.png"))

    # 홈은 그대로 (실제 기사 3건)
    page.goto(BASE + "#/home", wait_until="networkidle")
    page.wait_for_timeout(600)
    hbody = page.locator("body").inner_text()
    check("나사렛 동네" not in hbody, "홈 교계소식 3장은 기존 기사 그대로")
    page.screenshot(path=os.path.join(OUT, "news-publish-home.png"))

    check(not errs, "콘솔 오류 없음: " + " | ".join(errs[:3]))
    browser.close()

print("\n문제:", PROBLEMS if PROBLEMS else "없음")
