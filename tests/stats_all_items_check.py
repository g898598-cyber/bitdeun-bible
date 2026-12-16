"""MY '나의 통계' 8개 항목이 실제 사용과 함께 오르는지 확인 (2026-12-16)
   기도 제목·응답된 기도·찬양 감상·북마크·형광펜·메모·성경 읽은 장·통독 진도
   를 한 번씩 실제 화면에서 만들어 보고, MY 통계 값이 그대로 따라오는지 본다.
"""
import http.server, socketserver, threading, functools, os, json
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
fails = []
errors = []

def stats(page):
    page.evaluate("() => { document.querySelector('[data-act=\"my\"]').click(); }")
    page.wait_for_selector(".my-stats", timeout=8000)
    vals = page.evaluate("""() => Array.from(document.querySelectorAll('.my-stats .stat')).map(s => ({
        v: s.querySelector('b').textContent.trim(), k: s.querySelector('span').textContent.trim() }))""")
    page.evaluate("() => document.querySelector('[data-sheet-close]').click()")
    page.wait_for_timeout(400)
    return {d["k"]: d["v"] for d in vals}

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "#/home", wait_until="networkidle")
    page.evaluate("() => localStorage.removeItem('smd.v1')")
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(700)
    print("처음:", stats(page))

    # ① 기도 제목 추가
    page.goto(base + "#/prayer", wait_until="networkidle")
    page.wait_for_timeout(900)
    page.evaluate("() => { const b = document.querySelector('[data-act=\"prayer-add-day\"], [data-act=\"prayer-new\"], [data-act=\"prayer-from-mission\"]'); if (b) b.click(); }")
    page.wait_for_selector('form[data-form="prayer"]', timeout=6000)
    page.fill('form[data-form="prayer"] input[name="title"]', "가족 건강을 위해")
    page.evaluate("""() => { const f = document.querySelector('form[data-form="prayer"]'); f.querySelector('button[type="submit"]').click(); }""")
    page.wait_for_timeout(900)

    # ② 응답된 기도 표시
    page.evaluate("""() => { const el = document.querySelector('[data-act="prayer-answer"]'); if (el) el.click(); }""")
    page.wait_for_timeout(800)

    # ③ 성경 읽기(12초) + 북마크 + 형광펜 + 메모
    page.goto(base + "#/bible/psa/23", wait_until="networkidle")
    page.wait_for_function("() => { const el = document.querySelector('.reader-title span'); return el && el.textContent.includes('시편 23장'); }", timeout=8000)
    page.wait_for_timeout(13000)
    page.evaluate("() => { const r = document.querySelector('.vrow[data-v=\"1\"]'); r.click(); }")
    page.wait_for_selector(".sheet", timeout=6000)
    page.evaluate("""() => {
      document.querySelector('[data-act="toggle-bm"]').click();
    }""")
    page.wait_for_timeout(900)
    page.evaluate("() => { document.querySelector('.vrow[data-v=\"1\"]').click(); }")
    page.wait_for_selector(".sheet", timeout=6000)
    page.evaluate("""() => { document.querySelector('[data-act="set-hl"][data-color="yellow"]').click(); }""")
    page.wait_for_timeout(900)
    page.evaluate("() => { document.querySelector('.vrow[data-v=\"2\"]').click(); }")
    page.wait_for_selector(".sheet", timeout=6000)
    page.evaluate("""() => { document.querySelector('[data-act="note-edit"]').click(); }""")
    page.wait_for_selector('form[data-form="note"]', timeout=6000)
    page.fill('form[data-form="note"] textarea', "오늘 이 말씀을 붙들고 살겠습니다")
    page.evaluate("""() => { document.querySelector('form[data-form="note"] button[type="submit"]').click(); }""")
    page.wait_for_timeout(900)

    # ④ 찬양 감상
    page.goto(base + "#/praise", wait_until="networkidle")
    page.wait_for_timeout(1200)
    page.evaluate("""() => { const el = document.querySelector('[data-act="praise-play"], [data-act="video-open"]'); if (el) el.click(); }""")
    page.wait_for_timeout(1200)
    page.keyboard.press("Escape")
    page.wait_for_timeout(600)

    final = stats(page)
    page.screenshot(path=os.path.join(SHOT, "stats-all-8.png"))
    print("최종:", json.dumps(final, ensure_ascii=False))
    print("S:", page.evaluate("() => { const s = JSON.parse(localStorage.getItem('smd.v1')||'{}'); return {read: Object.keys(s.read||{}), prayers: (s.prayers||[]).length, answered: (s.prayers||[]).filter(p=>p.answered).length, bm: (s.bookmarks||[]).length, hl: Object.keys(s.highlight||{}).filter(k=>s.highlight[k]).length, notes: Object.keys(s.notes||{}).length, praise: s.praisePlays||0}; }"))
    ctx.close(); b.close()

if final.get("성경 읽은 장") == "0": fails.append("성경 읽은 장 0")
if final.get("기도 제목") == "0": fails.append("기도 제목 0")
if final.get("응답된 기도") == "0": fails.append("응답된 기도 0")
if final.get("북마크") == "0": fails.append("북마크 0")
if final.get("형광펜·메모") == "0": fails.append("형광펜·메모 0")
if final.get("찬양 감상") == "0": fails.append("찬양 감상 0")
if final.get("통독 진도") == "0%": fails.append("통독 진도 0%")
print("콘솔 오류:", len(errors), errors[:3])
print("실패:", fails if fails else "없음")
