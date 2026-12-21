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
    page.add_init_script("try{sessionStorage.setItem('smd.welcome.done','1')}catch(e){}")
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
    check("1~9권" in t1, f"첫 번째 카드 = 1~9권 출간: {t1}")
    check("1~5권" in t2 and "18,900" in t2, f"두 번째 카드 = 1~5권 묶음 특가: {t2}")
    for idx, card, want in [(0, first, "https://litt.ly/bitdeungang/sale/6vbrDVi"), (1, second, "https://litt.ly/bitdeungang/sale/haJwrBW")]:
        href = card.get_attribute("href")
        tgt = card.get_attribute("target")
        rel = card.get_attribute("rel")
        check(href == want, f"카드{idx+1} 링크 {href}")
        check(tgt == "_blank" and rel and "noopener" in rel, f"카드{idx+1} 새 창/rel {tgt}/{rel}")
        check("리틀리에서 바로 보기" in card.locator(".n-open").inner_text(), f"카드{idx+1} 안내문")

    # 표지 썸네일 — 출간 카드 2장에만, 신문 기사처럼 작게 오른쪽에
    check(first.locator("img.n-thumb").count() == 1 and second.locator("img.n-thumb").count() == 1,
          "출간 카드 2장에 표지 썸네일 있음")
    check(page.locator(".news img.n-thumb").count() == 2, "썸네일이 붙은 카드는 출간 2장뿐")
    for idx, card in enumerate([first, second]):
        check(card.get_attribute("class").find("has-thumb") >= 0, f"카드{idx+1} has-thumb 클래스")
        im = card.locator("img.n-thumb")
        check(im.get_attribute("src").endswith(f"vol{idx+1}-cover.jpg"), f"카드{idx+1} 표지 경로 {im.get_attribute('src')}")
        check(bool(im.get_attribute("alt")), f"카드{idx+1} 표지 alt 있음")
        box = im.bounding_box()
        cbox = card.bounding_box()
        check(box and 70 <= box["width"] <= 100 and abs(box["width"] - box["height"]) < 2,
              f"카드{idx+1} 썸네일 크기 {box['width']:.0f}x{box['height']:.0f} (정사각·작게)")
        check(box["x"] + box["width"] <= cbox["x"] + cbox["width"], f"카드{idx+1} 썸네일이 카드 안에 들어감")
        # 제목·요약·안내문이 썸네일과 겹치지 않아야 함
        for sel in ["h3", "p", ".n-open"]:
            t = card.locator(sel).first.bounding_box()
            overlap = not (t["x"] + t["width"] <= box["x"] or box["x"] + box["width"] <= t["x"] \
                          or t["y"] + t["height"] <= box["y"] or box["y"] + box["height"] <= t["y"])
            check(not overlap, f"카드{idx+1} {sel} 썸네일과 겹치지 않음")
        check(card.locator(".n-text").bounding_box()["width"] >= 200,
              f"카드{idx+1} 글 영역 폭 {card.locator('.n-text').bounding_box()['width']:.0f}px (390px 화면)")
    # 썸네일이 실제로 그려젔는지(깨진 이미지 0)
    check(page.evaluate("[...document.querySelectorAll('.news img.n-thumb')].every(i => i.complete && i.naturalWidth > 200)"),
          "표지 이미지 실제 로딩됨")
    # 금지 표현 / 필수 문구
    body = page.locator("body").inner_text()
    for w in ["성경 동화", "개역한글", "4~8세", "유치", "초등"]:
        check(w not in body, f"금지 표현 없음: {w}")
    check("정통 성경 이야기" in body, "정통 성경 이야기 문구 있음")
    check("빛든강" in body, "필명 빛든강 있음")

    # 세 번째 카드는 국내 교계 최신 기사여야 함
    third = cards.nth(2).locator("h3").inner_text()
    check("신학·국악" in third, f"세 번째 카드 = 국내 교계 기사: {third}")

    page.screenshot(path=os.path.join(OUT, "news-publish-domestic.png"), full_page=True)
    first.scroll_into_view_if_needed()
    page.screenshot(path=os.path.join(OUT, "news-publish-top.png"))
    first.screenshot(path=os.path.join(OUT, "news-cover-card-vol2-390.png"))
    second.screenshot(path=os.path.join(OUT, "news-cover-card-vol1-390.png"))

    # 세계 교계 탭은 출간 소식 없이 그대로
    page.click('button[data-go="#/news/world"]')
    page.wait_for_timeout(600)
    wbody = page.locator("body").inner_text()
    check("나사렛 동네" not in wbody, "세계 교계에는 출간 소식 없음")
    check(page.locator(".news").count() == 6, f"세계 교계 카드 수 {page.locator('.news').count()}")
    page.screenshot(path=os.path.join(OUT, "news-publish-world.png"))

    # 홈은 그대로 (실제 기사 3건)
    page.goto(BASE + "#/home", wait_until="networkidle")
    page.wait_for_timeout(600)
    hbody = page.locator("body").inner_text()
    check("나사렛 동네" not in hbody, "홈 교계소식 3장은 기존 기사 그대로")
    page.screenshot(path=os.path.join(OUT, "news-publish-home.png"))

    # 데스크톱(1280px)에서도 표지 썸네일이 작게 오른쪽에 붙고 기사 카드는 그대로
    d = browser.new_page(viewport={"width": 1280, "height": 900})
    d.add_init_script("try{sessionStorage.setItem('smd.welcome.done','1')}catch(e){}")
    d.goto(BASE + "#/news", wait_until="networkidle")
    d.wait_for_timeout(700)
    dcard = d.locator(".news").first
    dbox = dcard.locator("img.n-thumb").bounding_box()
    check(dbox and 70 <= dbox["width"] <= 100, f"데스크톱 썸네일 크기 {dbox['width']:.0f}x{dbox['height']:.0f}")
    check(d.locator(".news img.n-thumb").count() == 2, "데스크톱에서도 썸네일은 출간 2장뿐")
    d.screenshot(path=os.path.join(OUT, "news-cover-desktop.png"))
    dcard.screenshot(path=os.path.join(OUT, "news-cover-card-desktop.png"))
    d.locator(".news").nth(2).screenshot(path=os.path.join(OUT, "news-article-card-desktop.png"))
    d.close()

    check(not errs, "콘솔 오류 없음: " + " | ".join(errs[:3]))
    browser.close()

print("\n문제:", PROBLEMS if PROBLEMS else "없음")
