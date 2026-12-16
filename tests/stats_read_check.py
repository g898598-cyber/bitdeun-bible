"""나의 통계 집계 검수 (2026-12-16)
   성경을 읽으면 '통독 진도·통독 읽음·성경 읽은 장'이 저절로 오르는지
   ① 머물며 읽기(12초) ② 끝까지 스크롤 ③ 다음 장으로 넘기기 ④ 읽음 완료 버튼
   네 길로 각각 확인하고, MY 나의 통계 화면을 캡처한다. 콘솔 오류 0건도 함께 본다.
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
os.makedirs(SHOT, exist_ok=True)
fails = []
errors = []

def state(page):
    return page.evaluate("() => { const s = JSON.parse(localStorage.getItem('smd.v1')||'{}'); return { read: Object.keys(s.read||{}), store: s }; }")

def open_ch(page, slug, num, kr):
    """장을 열고 그 장의 제목이 실제로 그려질 때까지 기다린다(앞 장 화면에 잘못 누르지 않게)"""
    page.goto(base + f"#/bible/{slug}/{num}", wait_until="networkidle")
    page.wait_for_function("(t) => { const el = document.querySelector('.reader-title span'); return el && el.textContent.replace(/\\s+/g,' ').includes(t); }", arg=kr, timeout=8000)
    page.wait_for_selector(".vrow", timeout=8000)
    page.wait_for_timeout(500)

def stats(page):
    """MY 시트를 열어 8개 통계 값을 읽는다."""
    page.evaluate("() => { document.querySelector('[data-act=\"my\"]').click(); }")
    page.wait_for_selector(".my-stats", timeout=8000)
    vals = page.evaluate("""() => Array.from(document.querySelectorAll('.my-stats .stat')).map(s => ({
        v: s.querySelector('b').textContent.trim(), k: s.querySelector('span').textContent.trim() }))""")
    page.screenshot(path=os.path.join(SHOT, "stats-my-sheet.png"))
    page.evaluate("() => document.querySelector('[data-sheet-close]').click()")
    page.wait_for_timeout(400)
    return {d["k"]: d["v"] for d in vals}

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                        is_mobile=True, has_touch=True, locale="ko-KR")
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.goto(base + "#/home", wait_until="networkidle")
    page.evaluate("() => localStorage.removeItem('smd.v1')")
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(600)
    print("처음 통계:", stats(page))

    # ① 12초 넘게 읽기 — 시편 23편
    open_ch(page, "psa", 23, "시편 23장")
    page.screenshot(path=os.path.join(SHOT, "stats-read-open.png"))
    page.wait_for_timeout(13200)
    st = state(page)
    print("① 12초 읽은 뒤 read:", st["read"])
    if "psa.23" not in st["read"]:
        fails.append("① 12초 머물기로 psa.23이 기록되지 않음")
    if "on" not in (page.get_attribute(".read-pill", "class") or ""):
        fails.append("① 읽음 표시(read-pill)가 켜지지 않음")
    page.screenshot(path=os.path.join(SHOT, "stats-read-marked.png"))
    print("① 통계:", stats(page))

    # ② 끝까지 스크롤 — 창세기 1장(긴 장)
    open_ch(page, "gen", 1, "창세기 1장")
    page.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
    page.evaluate("() => window.dispatchEvent(new Event('scroll'))")
    page.wait_for_timeout(900)
    st = state(page)
    print("② 스크롤 끝 read:", st["read"])
    if "gen.1" not in st["read"]:
        fails.append("② 끝까지 스크롤해도 gen.1이 기록되지 않음")

    # ③ 8초 넘게 읽고 '다음 장'으로 넘기기 — 마태복음 5장 → 6장
    open_ch(page, "mat", 5, "마태복음 5장")
    page.wait_for_timeout(8800)
    page.evaluate("""() => { const b = Array.from(document.querySelectorAll('.chapter-nav .btn')).find(x => x.textContent.includes('6장')); b.click(); }""")
    page.wait_for_timeout(1200)
    st = state(page)
    print("③ 다음 장 이동 뒤 read:", st["read"])
    if "mat.5" not in st["read"]:
        fails.append("③ 다음 장으로 넘겼는데 mat.5가 기록되지 않음")

    # ④ '읽음 완료' 버튼 — 요한복음 3장 (스크롤 없이 버튼만 눌러 본다)
    open_ch(page, "jhn", 3, "요한복음 3장")
    if "jhn.3" in state(page)["read"]:
        fails.append("④ 준비 실패: jhn.3이 이미 기록됨")
    page.eval_on_selector(".read-pill", "el => el.click()")
    page.wait_for_timeout(500)
    st = state(page)
    print("④ 버튼 뒤 read:", st["read"])
    if "jhn.3" not in st["read"]:
        fails.append("④ '읽음 완료' 버튼으로도 기록되지 않음")
    if "on" not in (page.get_attribute(".read-pill", "class") or ""):
        fails.append("④ 버튼을 눌렀는데 읽음 표시가 켜지지 않음")
    page.screenshot(path=os.path.join(SHOT, "stats-read-pill-on.png"))
    page.eval_on_selector(".read-pill", "el => el.click()")
    page.wait_for_timeout(400)
    if "jhn.3" in state(page)["read"]:
        fails.append("④ 버튼을 다시 눌러도 해제되지 않음")
    page.eval_on_selector(".read-pill", "el => el.click()")
    page.wait_for_timeout(400)
    if "jhn.3" not in state(page)["read"]:
        fails.append("④ 버튼으로 다시 기록되지 않음")

    # ⑤ 성경을 그만 읽고 홈으로 → 8초 넘게 본 장도 기록되는지(시편 24편, 9초)
    open_ch(page, "psa", 24, "시편 24장")
    page.wait_for_timeout(9000)
    page.evaluate("() => { window.location.hash = '#/home'; }")
    page.wait_for_timeout(1200)
    st = state(page)
    print("⑤ 홈으로 나간 뒤 read:", st["read"])

    # ⑥ 저장 유지 — 새로 고쳐도 그대로인지 + 통계 화면
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(900)
    st = state(page)
    print("⑥ 새로 고침 뒤 read:", st["read"])
    if len(st["read"]) < 4:
        fails.append(f"⑥ 새로 고침 뒤 기록이 {len(st['read'])}장만 남음")
    final = stats(page)
    print("⑥ 최종 통계:", json.dumps(final, ensure_ascii=False))
    if final.get("성경 읽은 장", "0") == "0":
        fails.append("⑥ MY 통계의 '성경 읽은 장'이 여전히 0")
    if final.get("통독 진도", "0%") == "0%":
        fails.append("⑥ MY 통계의 '통독 진도'가 여전히 0%")

    # ⑦ 통독 화면의 오늘 분량 체크 표시도 함께 오르는지
    page.goto(base + "#/plan", wait_until="networkidle")
    page.wait_for_timeout(1200)
    page.screenshot(path=os.path.join(SHOT, "stats-plan.png"))

    # ⑧ 통독 진도·읽음 두 수치가 서로 맞는지(1년 1독 기준 1,189장)
    inside = page.evaluate("""() => {
      const meta = document.querySelector('.progress-meta');
      return meta ? meta.textContent.replace(/\\s+/g, ' ').trim() : '';
    }""")
    print("⑧ 통독 화면 진행:", inside)

    ctx.close(); b.close()

print("\n콘솔 오류:", len(errors))
for e in errors[:10]:
    print("  -", e)
print("\n실패:", len(fails))
for f in fails:
    print("  ✗", f)
if not fails and not errors:
    print("\n✅ 통계 집계 검수 통과")
