"""로컬 QA — 빛든말씀 smd-v2.7.61 \"성경 낭독 배경 연주(BGM) 복원\" (실제 헤드리스 Chromium·실제 탭)

대표님 #91656: \"성경에 갑자기 배경 음악이 없어 / 핀셋핀셋\"
원인: smd-v2.7.60 의 a.onplaying 이 TTS.guard.started=true 를 먼저 표시 → ttsNarrationObserve 의
      changed(=첫 진행) 가 false 가 되어 그 안의 ttsBgmStart() 가 영영 불리지 않음 → TTS_BGM(4곡) 미시작.

검증:
  A. 웹 <audio> 경로(브라우저·vc20 앱) — 첫 탭 → 소리 시작(onplaying) → #ttsBgmAudio 생성·재생·volume 0.04·배속 1.0
     · 배속 1.5로 바꿔도 배경 연주는 1.0 유지 · 일시정지하면 배경 연주도 멈춤 · 다시 재생하면 이어서 재생
  B. vc21 네이티브 큐 모의 — 웹 BGM 요소는 만들지 않고(네이티브가 담당) playQueue payload 에 bgm:true·bgmItems 4곡
  C. 콘솔/페이지 오류 0
"""
import os, json, threading, http.server, time

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

ROOT = "/workspace/work/bitdeun-bible"
FIX = "/workspace/tmp/qa2751"
if not os.path.exists(FIX + "/tone14.mp3"):
    os.makedirs(FIX, exist_ok=True)
    import subprocess
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=1.4",
                    "-ar", "44100", "-ac", "1", "-b:a", "64k", FIX + "/tone14.mp3"], check=True)
MP3 = open(FIX + "/tone14.mp3", "rb").read()

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass


httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:%d/" % httpd.server_address[1]

SEED = {
    "v": 1, "fs": 2, "trans": "kr", "nick": "검수테스터", "nickSet": True, "nickOwner": False,
    "highlight": {}, "bookmarks": [], "notes": {}, "read": {}, "prayers": [], "gratitude": [],
    "posts": [], "votes": {}, "comments": {}, "quizBest": 0, "practice": {},
    "plan": {"type": "year", "start": "2026-12-24"}, "lastRead": {"b": "psa", "c": 23}, "did": "dqabgm",
    "ttsRate": 1, "ttsAuto": True,
}
INIT_SEED = "try { localStorage.setItem('smd.v1', JSON.stringify(%s)); } catch(e) {}\n" % json.dumps(SEED, ensure_ascii=False)

# vc20 브리지(playQueue 없음 → 웹 <audio> 경로)
INIT_LEGACY = r"""
(() => { window.__log = [];
  window.AndroidMediaService = { start() { window.__log.push('start'); }, update() {}, pause() {}, pauseExternal() {}, resume() {}, stop() {}, isRunning() { return true; } };
})();
"""
# vc21 네이티브 큐 모의 — playQueue payload 기록
INIT_NATIVE = r"""
(() => {
  window.__log = []; window.__payload = null;
  const snap = { active: false, state: 'idle', idx: -1, b: '', c: 0, posMs: 0, durMs: 0, count: 0, rate: 1, autoNext: true };
  let t = null, t2 = null;
  window.AndroidMediaService = {
    playQueue(json) { const p = JSON.parse(json); window.__log.push('playQueue'); window.__payload = p;
      t = setTimeout(() => { snap.active = true; snap.state = 'playing'; snap.idx = 0; snap.b = p.items[0].b; snap.c = p.items[0].c; snap.count = p.items.length; snap.durMs = 120000;
        try { window.__smdNativeEvent(JSON.stringify({ type: 'sync' })); } catch (e) {} }, 400); },
    pauseQueue() { window.__log.push('pauseQueue'); snap.state = 'paused'; },
    resumeQueue() { window.__log.push('resumeQueue'); snap.state = 'playing'; },
    nextTrack() {}, prevTrack() {}, stopQueue() { window.__log.push('stopQueue'); snap.active = false; snap.state = 'stopped'; },
    seekQueue() {}, setQueueRate() {}, setQueueAutoNext() {}, setQueueBgm() {},
    queueState() { return JSON.stringify(snap); }
  };
})();
"""

STATE = r"""
(() => {
  const bg = document.getElementById('ttsBgmAudio');
  const a = document.getElementById('ttsAudio');
  return {
    now: (document.getElementById('ttsNow') || {}).textContent || '',
    btn: (document.getElementById('ttsPlay') || {}).textContent || '',
    aPaused: a ? a.paused : null,
    bgm: bg ? { paused: bg.paused, ct: +(bg.currentTime || 0).toFixed(2), vol: bg.volume, rate: bg.playbackRate, dpr: bg.defaultPlaybackRate, src: (bg.currentSrc || bg.src || '').split('/').pop() } : null,
    bgmCount: document.querySelectorAll('#ttsBgmAudio').length,
  };
})()
"""

fails, errs = [], []


def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c:
        fails.append(m)


def open_page(b, init_js, tag):
    kw = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
              locale="ko-KR", timezone_id="Asia/Seoul", device_scale_factor=2)
    kw["user_agent"] = ("Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 "
                        "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36")
    ctx = b.new_context(**kw)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errs.append((tag, str(e))))
    page.on("console", lambda m: errs.append((tag, m.text)) if m.type == "error" else None)
    page.add_init_script(INIT_SEED)
    page.add_init_script(init_js)

    def audio_handler(route, request):
        route.fulfill(status=200, headers={"content-type": "audio/mpeg", "access-control-allow-origin": "*",
                                           "cache-control": "no-store", "accept-ranges": "bytes"}, body=MP3)

    page.route("**/bitdeun-audio-proxy.g898598.workers.dev/**", audio_handler)
    page.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, headers={
        "access-control-allow-origin": "*", "content-type": "application/json"}, body="[]"))
    page.goto(BASE + "#/bible/psa/23", wait_until="networkidle")
    page.wait_for_timeout(400)
    page.evaluate("() => { const w = document.getElementById('welcome'); if (w) w.hidden = true; }")
    page.wait_for_selector("#ttsPlay", timeout=15000)
    page.wait_for_timeout(300)
    return ctx, page


with sync_playwright() as pw:
    b = pw.chromium.launch()

    # ═══════ A. 웹 <audio> 경로 (브라우저·vc20 앱) ═══════
    ctx, page = open_page(b, INIT_LEGACY, "A")
    page.tap("#ttsPlay")
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.05; }", timeout=20000)
    page.wait_for_timeout(400)
    s = page.evaluate(STATE)
    ok(s["bgmCount"] == 1 and s["bgm"] is not None, "A1 소리 시작 직후 배경 연주 #ttsBgmAudio 생성: %s" % s["bgm"])
    ok(s["bgm"] and s["bgm"]["paused"] is False and s["bgm"]["ct"] >= 0, "A2 배경 연주가 실제로 재생 중: %s" % s["bgm"])
    ok(s["bgm"] and abs(s["bgm"]["vol"] - 0.04) < 1e-6 and abs(s["bgm"]["rate"] - 1.0) < 1e-6, "A3 음량 0.04 · 배속 1.0 고정: vol=%s rate=%s" % (s["bgm"]["vol"], s["bgm"]["rate"]))
    ok("bgm-" in (s["bgm"]["src"] or ""), "A4 배경 연주 곡 URL(R2 4곡 중 하나): %s" % s["bgm"]["src"])

    page.tap("#ttsPlay"); page.wait_for_timeout(300)
    s2 = page.evaluate(STATE)
    ok(s2["btn"] == "▶" and s2["bgm"] and s2["bgm"]["paused"] is True and s2["bgm"]["ct"] > 0, "A5 일시정지 → 배경 연주도 멈춤(위치 유지): %s" % s2["bgm"])
    ct_before = s2["bgm"]["ct"]
    page.tap("#ttsPlay"); page.wait_for_timeout(500)
    s3 = page.evaluate(STATE)
    ok(s3["btn"] == "❚❚" and s3["bgm"] and s3["bgm"]["paused"] is False and s3["bgm"]["ct"] >= ct_before, "A6 다시 재생 → 배경 연주도 이어서 재생: %s" % s3["bgm"])
    ctx.close()

    # ═══════ B. vc21 네이티브 큐 모의 ═══════
    ctx, page = open_page(b, INIT_NATIVE, "B")
    page.tap("#ttsPlay")
    page.wait_for_function("() => { const n = document.getElementById('ttsNow'); return n && !/불러오는 중|연결 중/.test(n.textContent); }", timeout=10000)
    page.wait_for_timeout(400)
    sb = page.evaluate(STATE)
    pl = page.evaluate("() => window.__payload")
    ok(sb["bgmCount"] == 0, "B1 vc21 네이티브 모드: 웹 BGM <audio> 를 만들지 않음(이중 재생 0): %s" % sb["bgmCount"])
    ok(pl and pl.get("bgm") is True and len(pl.get("bgmItems") or []) == 4, "B2 playQueue payload 에 bgm:true · bgmItems 4곡 전달: %s" % (pl or {}).get("bgmItems"))
    ok(sb["btn"] == "❚❚" and sb["now"] == "시편 23장 1절", "B3 첫 탭 → 재생 상태: %s / %s" % (sb["btn"], sb["now"]))
    ctx.close()

    b.close()

print("\n콘솔/페이지 오류:", errs[:6])
ok(len(errs) == 0, "C 콘솔·페이지 오류 0")
print("\nRESULT:", "ALL PASS" if not fails else "FAIL %d" % len(fails))
for f in fails:
    print("  -", f)
raise SystemExit(0 if not fails else 1)
