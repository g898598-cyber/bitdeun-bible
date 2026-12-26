"""라이브 QA — 빛든말씀 smd-v2.7.68 (시편 150편 Charon 낭독+BGM 내장 교체)
① 라이브 index.html(app.js?v=92) · sw.js(smd-v2.7.68) == 로컬 커밋본
② 시편 1장: #ttsPlay → 실제 재생 · src psa_001.mp3?v=5 · duration≈44.20s · #ttsBgmAudio 없음
③ 시편 23장: psa_023.mp3?v=5 · duration≈52.82s · #ttsBgmAudio 없음
④ 회귀: 잠언 1장(pro_01?v=3, TTS_BGM 없음 유지) · 창세기 1장(gen_001?v=4 + TTS_BGM 4곡 재생 유지)
"""
import os, json, time, hashlib, urllib.request

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

ROOT = "/workspace/work/bitdeun-bible"
BASE = "https://g898598-cyber.github.io/bitdeun-bible/"

from playwright.sync_api import sync_playwright

fails, errs = [], []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c:
        fails.append(m)

def fetch(url):
    req = urllib.request.Request(url, headers={"Cache-Control": "no-cache", "User-Agent": "qa"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()

h = lambda b: hashlib.sha256(b).hexdigest()
live_idx = live_sw = live_js = None
for attempt in range(12):
    try:
        live_idx = fetch(BASE + "?v=2768")
        live_sw = fetch(BASE + "sw.js")
        live_js = fetch(BASE + "assets/js/app.js?v=92")
        if b"app.js?v=92" in live_idx and b"smd-v2.7.68" in live_sw and b"mp3?v=5" in live_js:
            break
    except Exception as e:
        print("  wait live:", str(e)[:80])
    print("  라이브 배포 대기...", attempt + 1)
    time.sleep(8)
local_idx = open(os.path.join(ROOT, "index.html"), "rb").read()
local_sw = open(os.path.join(ROOT, "sw.js"), "rb").read()
local_js = open(os.path.join(ROOT, "assets/js/app.js"), "rb").read()
ok(h(live_idx) == h(local_idx) and b"app.js?v=92" in live_idx, "① 라이브 index.html == 커밋본 · app.js?v=92")
ok(h(live_sw) == h(local_sw) and b"smd-v2.7.68" in live_sw, "① 라이브 sw.js == 커밋본 · smd-v2.7.68")
ok(h(live_js) == h(local_js) and b"mp3?v=5" in live_js and b"TTS.b === 'pro' || TTS.b === 'psa'" in live_js, "① 라이브 app.js == 커밋본 · 시편 ?v=5 · ttsBgmBaked pro|psa")

SEED = {
    "v": 1, "fs": 2, "trans": "kr", "nick": "검수테스터", "nickSet": True, "nickOwner": False,
    "highlight": {}, "bookmarks": [], "notes": {}, "read": {}, "prayers": [], "gratitude": [],
    "posts": [], "votes": {}, "comments": {}, "quizBest": 0, "practice": {},
    "plan": {"type": "year", "start": "2026-12-26"}, "lastRead": {"b": "psa", "c": 23}, "did": "dqapsa68",
    "ttsRate": 1, "ttsAuto": True,
}
INIT_SEED = "try { localStorage.setItem('smd.v1', JSON.stringify(%s)); } catch(e) {}\n" % json.dumps(SEED, ensure_ascii=False)
INIT_LEGACY = r"""
(() => { window.__log = [];
  window.AndroidMediaService = { start() { window.__log.push('start'); }, update() {}, pause() {}, pauseExternal() {}, resume() {}, stop() {}, isRunning() { return true; } };
})();
"""
STATE = r"""
(() => {
  const bg = document.getElementById('ttsBgmAudio');
  const a = document.getElementById('ttsAudio');
  return {
    now: (document.getElementById('ttsNow') || {}).textContent || '',
    aPaused: a ? a.paused : null,
    aSrc: a ? (a.currentSrc || a.src || '') : '',
    aDur: a && isFinite(a.duration) ? +a.duration.toFixed(2) : null,
    aCt: a ? +(a.currentTime || 0).toFixed(2) : null,
    bgm: bg ? { paused: bg.paused, ct: +(bg.currentTime || 0).toFixed(2), vol: bg.volume, src: (bg.currentSrc || bg.src || '').split('/').pop() } : null,
    bgmCount: document.querySelectorAll('#ttsBgmAudio').length,
  };
})()
"""

def open_page(b, route, tag, net):
    kw = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
              locale="ko-KR", timezone_id="Asia/Seoul", device_scale_factor=2)
    kw["user_agent"] = ("Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 "
                        "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36")
    ctx = b.new_context(**kw)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errs.append((tag, str(e))))
    page.on("console", lambda m: errs.append((tag, m.text)) if m.type == "error" else None)
    page.on("response", lambda r: net.append((r.status, r.url.split("/")[-1])) if ("workers.dev" in r.url or r.url.endswith(".mp3")) else None)
    page.add_init_script(INIT_SEED)
    page.add_init_script(INIT_LEGACY)
    page.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, headers={
        "access-control-allow-origin": "*", "content-type": "application/json"}, body="[]"))
    page.goto(BASE + "#/" + route, wait_until="networkidle")
    page.wait_for_timeout(500)
    page.evaluate("() => { const w = document.getElementById('welcome'); if (w) w.hidden = true; }")
    page.wait_for_selector("#ttsPlay", timeout=20000)
    page.wait_for_timeout(300)
    return ctx, page

with sync_playwright() as pw:
    b = pw.chromium.launch()

    for route, src, dur, nowtxt in [("bible/psa/1", "assets/audio/psalms/psa_001.mp3?v=5", 44.20, "시편 1장"),
                                     ("bible/psa/23", "assets/audio/psalms/psa_023.mp3?v=5", 52.82, "시편 23장")]:
        net = []
        ctx, page = open_page(b, route, route, net)
        page.tap("#ttsPlay")
        page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.05; }", timeout=25000)
        page.wait_for_timeout(500)
        s = page.evaluate(STATE)
        ok(src in s["aSrc"], "②③ %s src: %s" % (route, s["aSrc"].split("/")[-1]))
        ok(s["aDur"] and abs(s["aDur"] - dur) < 0.3, "②③ %s 길이 %.2fs (≈%.2fs)" % (route, s["aDur"] or -1, dur))
        ok(s["aPaused"] is False and s["aCt"] > 0.05, "②③ %s 실제 재생 중: currentTime=%.2fs" % (route, s["aCt"] or -1))
        ok(s["bgmCount"] == 0 and s["bgm"] is None, "②③ %s #ttsBgmAudio 없음 — count=%s" % (route, s["bgmCount"]))
        ok(nowtxt in s["now"], "②③ %s 상태 문구: %s" % (route, s["now"]))
        ok(any(st in (200, 206) for st, u in net), "②③ %s Worker 응답: %s" % (route, net[:3]))
        page.tap("#ttsPlay"); page.wait_for_timeout(300)
        ctx.close()

    # 회귀 1: 잠언
    net = []
    ctx, page = open_page(b, "bible/pro/1", "pro", net)
    page.tap("#ttsPlay")
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.05; }", timeout=25000)
    page.wait_for_timeout(500)
    s = page.evaluate(STATE)
    ok("assets/audio/proverbs/pro_01.mp3?v=3" in s["aSrc"] and s["bgmCount"] == 0, "④ 잠언 1장 유지: %s · bgmCount=%s" % (s["aSrc"].split("/")[-1], s["bgmCount"]))
    page.tap("#ttsPlay"); page.wait_for_timeout(300)
    ctx.close()

    # 회귀 2: 창세기 (기존 TTS_BGM 유지)
    net = []
    ctx, page = open_page(b, "bible/gen/1", "gen", net)
    page.tap("#ttsPlay")
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.05; }", timeout=25000)
    page.wait_for_timeout(800)
    s = page.evaluate(STATE)
    ok("assets/audio/genesis/gen_001.mp3?v=4" in s["aSrc"], "④ 창세기 1장 src 유지: %s" % s["aSrc"].split("/")[-1])
    ok(s["bgmCount"] == 1 and s["bgm"] and s["bgm"]["paused"] is False, "④ 창세기는 TTS_BGM 4곡 플레이어 유지: %s" % s["bgm"])
    ctx.close()

    b.close()

ok(not errs, "콘솔·페이지 오류 0건: %s" % errs[:3])
print("\nRESULT:", "ALL PASS" if not fails else ("FAIL %d: %s" % (len(fails), fails)))
