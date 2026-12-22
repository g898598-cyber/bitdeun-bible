"""교계 소식 — 책 광고 0건 · 국내 교계 소식 · 해외 소식 탭 · 『순교자의 소리』 최신호 공식 링크 확인 (2026-12-22 개편)."""
import http.server, socketserver, threading, functools, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

socketserver.TCPServer.allow_reuse_address = True


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a, **k):
        pass


httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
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
    page.on("requestfailed", lambda r: errs.append("reqfail " + r.url))

    # ── 국내 교계 소식 ─────────────────────────────
    page.goto(BASE + "#/news", wait_until="networkidle")
    page.wait_for_timeout(700)
    body = page.locator("#view").inner_text()
    for w in ["빛든강", "리틀리", "검로드", "성경 이야기", "출간", "해외 교계", "세계 교계"]:
        check(w not in body, f"국내 화면 금지어 없음: {w}")
    check(page.locator(".pub-shelf, .pub-book, .news.has-thumb, .news img.n-thumb").count() == 0,
          "책 광고·표지 썸네일 0건")
    tabs = page.locator(".news-seg button").all_inner_texts()
    check(tabs == ["국내 교계 소식", "해외 소식"], f"탭 이름 {tabs}")
    n = page.locator(".news").count()
    check(n >= 12, f"국내 기사 카드 {n}건")
    first = page.locator(".news").first
    check(first.get_attribute("href").startswith("https://www.christiantoday.co.kr/news/379499"),
          "첫 카드는 실제 국내 교계 기사(한교연 사랑의 쌀)")
    check(page.locator(".news[target='_blank']").count() == n, "모든 기사 새 창 + 원문 링크")
    page.screenshot(path=os.path.join(OUT, "news-publish-domestic.png"), full_page=True)
    page.screenshot(path=os.path.join(OUT, "news-publish-top.png"))

    # ── 해외 소식 + 『순교자의 소리』 ────────────────
    page.click('.news-seg button[data-go="#/news/world"]')
    page.wait_for_timeout(700)
    wbody = page.locator("#view").inner_text()
    for w in ["빛든강", "리틀리", "검로드", "성경 이야기", "출간", "해외 교계", "세계 교계"]:
        check(w not in wbody, f"해외 화면 금지어 없음: {w}")
    check("순교자의 소리" in wbody and "The Voice of Martyrs" in wbody, "『순교자의 소리』 제호 표시")
    check("한국순교자의 소리" in wbody, "한국순교자의 소리(VOM Korea) 표기")
    mags = page.locator(".n-mag-card")
    check(mags.count() >= 2, f"소식지 카드 {mags.count()}개")
    hrefs = [mags.nth(i).get_attribute("href") for i in range(mags.count())]
    check(all(h.startswith("https://vomkorea.com/wp-content/uploads/") and h.endswith(".pdf") for h in hrefs),
          "소식지 링크 = vomkorea.com 공식 PDF만 사용")
    check(any("WWW26-11-November" in h for h in hrefs) and any("WWW26-12-December" in h for h in hrefs),
          "2026년 11월호·12월호 링크 포함")
    check("오늘을 신실하게" in wbody and "더 낫고 영원한 소유" in wbody, "11월호·12월호 표지 제목 노출")
    check(page.locator(".n-mag img").count() == 0, "표지 사진 무단 복제 없음(이미지 0)")
    check(page.locator(".n-mag-all").get_attribute("href") == "https://vomkorea.com/en/newsletter/",
          "공식 소식지 목록 링크")
    check(page.locator(".news").count() >= 10, f"해외 기사 카드 {page.locator('.news').count()}건")
    page.screenshot(path=os.path.join(OUT, "news-publish-world.png"), full_page=True)

    # ── 홈 회귀: 출간 소식 배너는 그대로, 홈 교계소식 3건은 실제 기사 ──
    page.goto(BASE + "#/home", wait_until="networkidle")
    page.wait_for_timeout(800)
    check(page.locator(".hx-banner").count() == 1, "홈 출간 소식 배너 유지")
    check(page.locator(".hx-news li").count() == 3, "홈 교계소식 3건 유지")
    check("빛든강" not in page.locator(".hx-news").inner_text(), "홈 교계소식 3건에도 책 광고 없음")
    page.screenshot(path=os.path.join(OUT, "news-publish-home.png"))

    # ── 도서관 어린이도서 회귀 ──
    page.goto(BASE + "#/library/kids", wait_until="networkidle")
    page.wait_for_timeout(700)
    check(page.locator(".kid-card").count() == 12, "도서관 어린이도서 12권 유지")

    check(not errs, "콘솔·요청 오류 없음: " + " | ".join(errs[:3]))
    browser.close()

print("\n문제:", PROBLEMS if PROBLEMS else "없음")
