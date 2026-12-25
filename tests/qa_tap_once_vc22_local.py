"""로컬 QA — 빛든말씀 smd-v2.7.60 "플레이 버튼 첫 탭에 바로 재생" (실제 헤드리스 Chromium·실제 탭)

  대표님 리포트(#91092) 재현: 첫 탭 → 낭독 MP3 불러오는 중 → 두 번째 탭이 일시정지로 켜지고 → 세 번째 탭에야 소리.
  A. vc21 네이티브 재생 큐 모의(준비 1.2초) — 실제 #ttsPlay 버튼을 3번 빠르게 탭
     · 첫 탭 직후(200ms 안) '낭독 불러오는 중…' 안내 + .tts-loading 표시
     · 2·3번째 탭에서 pauseQueue 0회 · 새 playQueue 0회
     · 준비가 끝나면(1.2초) 자동으로 재생 상태(❚❚·barPlaying·안내 해제)
     · 재생 시작 뒤 탭은 정상 일시정지(pauseQueue 1) · 다시 탭하면 resumeQueue 1
  B. vc20 웹 <audio> 경로(브리지에 playQueue 없음 · MP3 응답 1.2초 지연) — 실제 탭 3번
     · 첫 탭 즉시 '낭독 불러오는 중…' · 2·3번째 탭이 <audio>.pause() 를 부르지 않음
     · 버퍼가 찬 뒤 자동으로 소리 시작(재생)·그 뒤 탭은 정상 일시정지
  C. 콘솔/페이지 오류 0
"""
import os, json, threading, http.server, time

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

ROOT = "/workspace/work/bitdeun-bible"
SH = os.path.join(ROOT, "screenshots", "v2760")
os.makedirs(SH, exist_ok=True)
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


# 느린 오디오 서버 — MP3 응답을 SLOW_DELAY 초 늦게 보내 '첫 탭 시점에 아직 버퍼가 없는' 상황을 만든다
SLOW_DELAY = {"s": 1.6}


class SlowAudio(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        n = int(self.headers.get("content-length") or 0)
        time.sleep(SLOW_DELAY["s"])
        self.send_response(200)
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Content-Length", str(len(MP3)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(MP3)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()

    def log_message(self, *a):
        pass


slow_httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), SlowAudio)
threading.Thread(target=slow_httpd.serve_forever, daemon=True).start()
SLOW_AUDIO = "http://127.0.0.1:%d/slow.mp3" % slow_httpd.server_address[1]

fails, errs = [], []


def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c:
        fails.append(m)


SEED = {
    "v": 1, "fs": 2, "trans": "kr", "nick": "검수테스터", "nickSet": True, "nickOwner": False,
    "highlight": {}, "bookmarks": [], "notes": {}, "read": {}, "prayers": [], "gratitude": [],
    "posts": [], "votes": {}, "comments": {}, "quizBest": 0, "practice": {},
    "plan": {"type": "year", "start": "2026-12-24"}, "lastRead": {"b": "psa", "c": 23}, "did": "dqatap",
    "ttsRate": 1, "ttsAuto": True,
}
INIT_SEED = "try { localStorage.setItem('smd.v1', JSON.stringify(%s)); } catch(e) {}\n" % json.dumps(SEED, ensure_ascii=False)

# vc21 네이티브 재생 큐 모의 — prepare 에 1.2초 걸린다 (실제 서비스의 prepareAsync 대기)
INIT_NATIVE = r"""
(() => {
  const PREP_MS = 1200;
  window.__log = [];
  const n = { active: false, state: 'idle', idx: -1, b: '', c: 0, posMs: 0, durMs: 0, count: 0, rate: 1, autoNext: true };
  let timer = null;
  window.__narr = n;
  window.AndroidMediaService = {
    playQueue(json) {
      const p = JSON.parse(json);
      window.__log.push(['playQueue', Date.now()]);
      n.active = true; n.state = 'preparing'; n.idx = 0; n.b = p.items[0].b; n.c = p.items[0].c; n.count = p.items.length;
      clearTimeout(timer);
      timer = setTimeout(() => { if (!n.active) return; n.state = 'playing'; n.durMs = 120000; window.__log.push(['prepared', Date.now()]); }, PREP_MS);
    },
    pauseQueue() { window.__log.push(['pauseQueue', Date.now()]); if (n.active) n.state = 'paused'; },
    resumeQueue() { window.__log.push(['resumeQueue', Date.now()]); if (n.active) n.state = 'playing'; },
    nextTrack() { window.__log.push(['nextTrack']); },
    prevTrack() { window.__log.push(['prevTrack']); },
    stopQueue() { window.__log.push(['stopQueue', Date.now()]); n.active = false; n.state = 'stopped'; n.idx = -1; },
    seekQueue() {}, setQueueRate(r) { n.rate = r; }, setQueueAutoNext(on) { n.autoNext = !!on; }, setQueueBgm() {},
    queueState() { return JSON.stringify(n); }
  };
})();
"""

# vc20 브리지 (playQueue 없음 → 웹 <audio> 경로) + 미디어 호출 기록
INIT_LEGACY = r"""
(() => {
  window.__log = [];
  window.AndroidMediaService = {
    start() { window.__log.push(['start', Date.now()]); },
    update() { window.__log.push(['update']); },
    pause() { window.__log.push(['pause', Date.now()]); },
    pauseExternal() { window.__log.push(['pauseExternal', Date.now()]); },
    resume() { window.__log.push(['resume', Date.now()]); },
    stop() {}, isRunning() { return true; }
  };
  window.__audioLog = [];
  const P = HTMLMediaElement.prototype;
  for (const m of ['play', 'pause', 'load']) {
    const orig = P[m];
    P[m] = function () {
      if (this.id === 'ttsAudio') window.__audioLog.push(m);
      return orig.apply(this, arguments);
    };
  }
  /* 첫 play() 는 MP3 가 아직 도착하지 않은 것처럼 보류했다가, 검사에서 풀어 줄 때 시작되게 한다 */
  const origPlay = P.play;
  P.play = function () {
    if (this.id === 'ttsAudio' && !window.__released) {
      const el = this;
      return new Promise((res, rej) => { window.__releasePlay = () => { window.__released = true; origPlay.call(el).then(res, rej); }; });
    }
    return origPlay.apply(this, arguments);
  };
})();
"""

STATE_JS = r"""
(() => {
  const a = document.getElementById('ttsAudio');
  const btn = document.getElementById('ttsPlay');
  const bar = document.getElementById('ttsBar');
  return {
    now: (document.getElementById('ttsNow') || {}).textContent || '',
    btn: btn ? btn.textContent : '',
    barPlaying: !!(bar && bar.classList.contains('playing')),
    loading: !!(bar && bar.classList.contains('tts-loading')),
    paused: a ? a.paused : null, ct: a ? +a.currentTime.toFixed(2) : null,
    log: window.__log.map(x => x[0]),
    audioLog: window.__audioLog ? window.__audioLog.slice() : [],
    playPending: !!(window.__releasePlay && !window.__released),
    narr: window.__narr ? { active: window.__narr.active, state: window.__narr.state } : null,
  };
})()
"""


def new_page(b, tag, init_js, slow=True):
    kw = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
              locale="ko-KR", timezone_id="Asia/Seoul", device_scale_factor=2)
    kw["user_agent"] = ("Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 "
                        "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36")
    ctx = b.new_context(**kw)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errs.append((tag, "pageerror", str(e))))
    page.on("console", lambda m: errs.append((tag, "console.error", m.text)) if m.type == "error" else None)
    page.add_init_script(INIT_SEED)
    page.add_init_script(init_js)

    def audio_handler(route, request):
        route.fulfill(status=200, headers={
            "content-type": "audio/mpeg", "access-control-allow-origin": "*",
            "cache-control": "no-store", "accept-ranges": "bytes"}, body=MP3)

    slow_mode = {"s": False}
    page.route("**/bitdeun-audio-proxy.g898598.workers.dev/**", audio_handler)
    page.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, headers={
        "access-control-allow-origin": "*", "content-type": "application/json"}, body="[]"))
    return ctx, page, slow_mode


with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])

    # ══════════════ A. vc21 네이티브 큐 — 탭 3번 빠르게 ══════════════
    ctx, page, _ = new_page(b, "A", INIT_NATIVE, slow=False)
    page.goto(BASE + "#/bible/psa/23", wait_until="networkidle")
    page.wait_for_timeout(400)
    page.evaluate("() => { const w = document.getElementById('welcome'); if (w) w.hidden = true; }")
    page.wait_for_selector("#ttsPlay", timeout=15000)
    page.wait_for_timeout(300)
    s0 = page.evaluate(STATE_JS)
    ok(s0["btn"] == "▶" and not s0["barPlaying"] and s0["log"] == [], "A0 시작 전: ▶ · 재생 아님 · 호출 0")

    page.click("#ttsPlay")
    page.wait_for_timeout(150)
    s1 = page.evaluate(STATE_JS)
    ok(s1["log"] == ["playQueue"], "A1 첫 탭 → playQueue 1회: %s" % s1["log"])
    ok("불러오는 중" in s1["now"] and s1["loading"], "A2 첫 탭 150ms 안에 '불러오는 중' 안내 + .tts-loading: now=%r loading=%s" % (s1["now"], s1["loading"]))
    ok(s1["barPlaying"] and s1["btn"] == "❚❚", "A3 첫 탭에 재생 표시(❚❚·barPlaying)로 바뀜")
    page.screenshot(path=os.path.join(SH, "A_loading_after_first_tap.png"))

    page.wait_for_timeout(250); page.click("#ttsPlay")   # 두 번째 탭 (아직 준비 중)
    page.wait_for_timeout(50)
    s2 = page.evaluate(STATE_JS)
    page.wait_for_timeout(250); page.click("#ttsPlay")   # 세 번째 탭 (아직 준비 중)
    page.wait_for_timeout(50)
    s3 = page.evaluate(STATE_JS)
    ok("pauseQueue" not in s2["log"] and s3["log"].count("pauseQueue") == 0, "A4 준비 중 2·3번째 탭 → pauseQueue 0회: %s" % s3["log"])
    ok(s3["log"].count("playQueue") == 1 and "resumeQueue" not in s3["log"], "A5 새 재생/재개 호출 없음: %s" % s3["log"])
    ok(s3["btn"] == "❚❚" and s3["barPlaying"] and "불러오는 중" in s3["now"], "A6 2·3번째 탭 뒤에도 재생·불러오는 중 유지")

    page.wait_for_function("() => window.__narr.state === 'playing'", timeout=8000)
    page.wait_for_function("() => { const n = document.getElementById('ttsNow'); return n && !/불러오는 중/.test(n.textContent); }", timeout=5000)
    s4 = page.evaluate(STATE_JS)
    ok(s4["log"] == ["playQueue", "prepared"] and s4["narr"]["state"] == "playing", "A7 1.2초 뒤 자동 재생 시작(탭 더 안 눌러도): %s" % s4["log"])
    ok(s4["btn"] == "❚❚" and s4["barPlaying"] and not s4["loading"], "A8 재생 상태 표시: btn=%s bar=%s loading=%s now=%r" % (s4["btn"], s4["barPlaying"], s4["loading"], s4["now"]))
    page.screenshot(path=os.path.join(SH, "A_playing.png"))

    page.click("#ttsPlay"); page.wait_for_timeout(120)
    s5 = page.evaluate(STATE_JS)
    ok("pauseQueue" in s5["log"] and s5["btn"] == "▶" and not s5["barPlaying"], "A9 재생 시작 뒤 탭 → 정상 일시정지: %s" % s5["log"])
    page.click("#ttsPlay"); page.wait_for_timeout(120)
    s6 = page.evaluate(STATE_JS)
    ok(s6["log"].count("resumeQueue") == 1 and s6["btn"] == "❚❚", "A10 다시 탭 → resumeQueue 로 이어 듣기: %s" % s6["log"])
    ctx.close()

    # ══════════════ B. vc20 웹 <audio> 경로 — 첫 재생의 버퍼 대기를 모의 ══════════════
    ctx, page, delay = new_page(b, "B", INIT_LEGACY, slow=False)
    delay["s"] = True
    page.goto(BASE + "#/bible/psa/23", wait_until="networkidle")
    page.wait_for_selector("#ttsPlay", timeout=20000)
    page.wait_for_timeout(300)
    page.evaluate("() => { const w = document.getElementById('welcome'); if (w) w.hidden = true; }")
    page.click("#ttsPlay")            # 첫 탭 — MP3 아직 오는 중(play 보류 상태)
    page.wait_for_timeout(150)
    b1 = page.evaluate(STATE_JS)
    ok(b1["playPending"] is True, "B1 첫 탭 → <audio>.play() 가 불려 버퍼를 기다리는 중(pending): %s" % b1["audioLog"])
    ok(b1["paused"] is True and "불러오는 중" in b1["now"] and b1["loading"], "B2 첫 탭 즉시 '불러오는 중' 안내(아직 소리 전): paused=%s now=%r" % (b1["paused"], b1["now"]))
    pauses1 = b1["audioLog"].count("pause")
    page.wait_for_timeout(200); page.click("#ttsPlay")   # 두 번째 탭
    page.wait_for_timeout(150); page.click("#ttsPlay")   # 세 번째 탭
    page.wait_for_timeout(100)
    b2 = page.evaluate(STATE_JS)
    ok(b2["audioLog"].count("pause") == pauses1, "B3 불러오는 동안 2·3번째 탭 → <audio>.pause() 추가 0회: %s" % b2["audioLog"])
    ok(b2["btn"] == "❚❚" and b2["barPlaying"], "B4 재생 의도 유지(❚❚): %s" % b2["btn"])
    page.evaluate("() => window.__releasePlay && window.__releasePlay()")   # 버퍼 도착
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.05; }", timeout=15000)
    page.wait_for_function("() => { const n = document.getElementById('ttsNow'); return n && !/불러오는 중/.test(n.textContent); }", timeout=5000)
    b3 = page.evaluate(STATE_JS)
    ok(b3["paused"] is False and b3["btn"] == "❚❚" and not b3["loading"], "B5 버퍼 도착 → 추가 탭 없이 소리 시작: paused=%s now=%r" % (b3["paused"], b3["now"]))
    page.screenshot(path=os.path.join(SH, "B_playing_legacy.png"))
    page.click("#ttsPlay"); page.wait_for_timeout(150)
    b4 = page.evaluate(STATE_JS)
    ok(b4["paused"] is True and b4["btn"] == "▶" and "pause" in b4["audioLog"], "B6 소리 시작 뒤 탭 → 정상 일시정지: %s" % b4["audioLog"])
    ctx.close()

    b.close()

print("\n콘솔/페이지 오류:", errs[:6])
ok(len(errs) == 0, "C 콘솔·페이지 오류 0")
print("\nRESULT:", "ALL PASS" if not fails else "FAIL %d" % len(fails))
for f in fails:
    print("  -", f)
raise SystemExit(0 if not fails else 1)
