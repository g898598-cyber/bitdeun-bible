#!/usr/bin/env python3
"""빛든말씀 뒤로가기 전수 점검 — '<' 버튼 및 폰 뒤로가기(page.go_back)
   사용: python3 back_audit.py [URL|local]"""
import os, sys
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
d = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(d): os.environ["LD_LIBRARY_PATH"] = d + ":" + os.environ.get("LD_LIBRARY_PATH", "")
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "https://g898598-cyber.github.io/bitdeun-bible/"
if URL == "local":
    import http.server, socketserver, threading, functools
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Q, directory=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    URL = "http://127.0.0.1:%d/" % srv.server_address[1]

def st(pg):
    return pg.evaluate("()=>({hash:decodeURIComponent(location.hash), h1:[...document.querySelectorAll('#view h1')].map(e=>e.innerText.trim())[0]||'', sheet:!!document.querySelector('#sheetLayer:not([hidden])')})")

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    def goto(h):
        pg.goto("about:blank"); pg.wait_for_timeout(100)
        pg.goto(URL + h, wait_until="load", timeout=60000); pg.wait_for_timeout(1400)
        try:
            if pg.evaluate("()=>!!document.querySelector('.welcome:not([hidden]), #welcome:not([hidden])')"):
                pg.locator('[data-act=\"welcome-skip\"]').first.click(force=True); pg.wait_for_timeout(300)
        except Exception:
            pass

    print("=== A. 홈 → 성경 탭 → 독서 → 다음 장 → '<'/go_back ===")
    pg.goto(URL, wait_until="load", timeout=60000); pg.wait_for_timeout(2200)
    try:
        if pg.evaluate("()=>!!document.querySelector('.welcome:not([hidden]), #welcome:not([hidden])')"):
            pg.locator('[data-act=\"welcome-skip\"]').first.click(force=True); pg.wait_for_timeout(400)
            print("  (welcome skip)")
    except Exception as ex:
        print("  welcome skip err:", ex)
    pg.wait_for_timeout(300)
    pg.locator('.tab[data-tab="bible"]').first.click(); pg.wait_for_timeout(1200); print("  bible tab:", st(pg))
    pg.locator('[data-go^="#/bible/"]').first.click(); pg.wait_for_timeout(1000); print("  next chapter:", st(pg))
    pg.go_back(); pg.wait_for_timeout(800); print("  go_back:", st(pg))
    pg.go_back(); pg.wait_for_timeout(800); print("  go_back2:", st(pg))

    print("=== B. #/me → 말씀카드 만들기 → #/card → '<' → 왔던 길(#/me)? ===")
    goto("#/me")
    pg.locator('[data-go="#/card"]').first.click(); pg.wait_for_timeout(1400); print("  card:", st(pg))
    pg.locator('[aria-label="뒤로"]').first.click(); pg.wait_for_timeout(1000); print("  after <:", st(pg))

    print("=== C. #/me → 성경 퀴즈 시작 → #/quiz → '<' → #/me? / 퀴즈 시작 후 그만두기 ===")
    goto("#/me")
    pg.locator('[data-go="#/quiz"]').first.click(); pg.wait_for_timeout(1000); print("  quiz intro:", st(pg))
    pg.locator('[aria-label="뒤로"]').first.click(); pg.wait_for_timeout(900); print("  after <:", st(pg))
    pg.locator('[data-go="#/quiz"]').first.click(); pg.wait_for_timeout(900)
    pg.locator('[data-act="quiz-start"]').click(); pg.wait_for_timeout(700); print("  quiz running:", pg.evaluate("()=>document.querySelector('#view h1').innerText"))
    pg.locator('[aria-label="퀴즈 그만두기"]').click(); pg.wait_for_timeout(900); print("  after quit <:", pg.evaluate("()=>({h1:document.querySelector('#view h1').innerText, hash:location.hash, intro:!!document.querySelector('[data-act=\"quiz-start\"]'), opt:!!document.querySelector('.opt')})"))
    pg.go_back(); pg.wait_for_timeout(800); print("  go_back after quit:", st(pg))

    print("=== D. #/me → 북마크/형광펜/메모 → '<' → #/me ===")
    for sub in ["bookmarks", "highlights", "notes", "backup", "about"]:
        goto("#/me"); pg.locator('[data-go="#/me/%s"]' % sub).first.click(); pg.wait_for_timeout(900)
        a = st(pg); pg.locator('[aria-label="뒤로"]').first.click(); pg.wait_for_timeout(800)
        print("  %-11s %s → < → %s" % (sub, a["hash"], st(pg)["hash"]))

    print("=== E. #/study → 성경 퀴즈 시작 → #/quiz → '<' → #/study? ===")
    goto("#/study")
    pg.locator('[data-go="#/quiz"]').first.click(); pg.wait_for_timeout(900); print("  quiz from study:", st(pg))
    pg.locator('[aria-label="뒤로"]').first.click(); pg.wait_for_timeout(900); print("  after <:", st(pg))

    print("=== F. 독서: 절 누르기 → 시트 → go_back → 시트만 닫힘 ===")
    goto("#/bible/gen/1")
    pg.locator('.vrow').first.click(); pg.wait_for_timeout(700); print("  verse sheet:", st(pg))
    pg.go_back(); pg.wait_for_timeout(700); print("  after go_back:", st(pg))

    print("=== G. 독서: 장 선택 시트 → go_back → 시트만 닫힘 ===")
    pg.locator('[aria-label="장 선택"]').first.click(); pg.wait_for_timeout(700); print("  chapter sheet:", st(pg))
    pg.go_back(); pg.wait_for_timeout(700); print("  after go_back:", st(pg))

    print("=== H. 독서 시트 → 말씀카드로 (data-close) → #/card → go_back → ? ===")
    pg.locator('.vrow').first.click(); pg.wait_for_timeout(700)
    cbtn = pg.locator('#sheetLayer [data-act="card"]')
    print("  card button in sheet:", cbtn.count())
    if cbtn.count():
        cbtn.first.click(); pg.wait_for_timeout(1400); print("  after card:", st(pg))
        pg.go_back(); pg.wait_for_timeout(1000); print("  go_back:", st(pg))

    print("=== I. 홈 → 뉴스 → 기사 열기 → go_back ===")
    goto("#/news")
    items = pg.evaluate("()=>[...document.querySelectorAll('#view [data-go], #view [data-act]')].filter(e=>e.dataset.go && e.dataset.go.startsWith('#/news/')).slice(0,3).map(e=>e.dataset.go)")
    print("  news go links:", items)
    nact = pg.evaluate("()=>[...document.querySelectorAll('#view [data-act]')].map(e=>e.dataset.act).filter(a=>/news|article|open/.test(a)).slice(0,8)")
    print("  news acts:", nact)

    print("=== J. 홈 → 말씀카드 → '<' → 홈? ===")
    pg.goto(URL, wait_until="load"); pg.wait_for_timeout(2000)
    pg.locator('[data-go="#/card"]').first.click(); pg.wait_for_timeout(1300); print("  card:", st(pg))
    pg.locator('[aria-label="뒤로"]').first.click(); pg.wait_for_timeout(900); print("  after <:", st(pg))

    print("=== K. 검색 ===")
    goto("#/search"); print("  search:", st(pg), "| back btn:", pg.locator('[aria-label="뒤로"]').count())
    print("errors:", errs[:8])
    b.close()
