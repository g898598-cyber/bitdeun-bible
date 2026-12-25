"""로컬 QA — 빛든말씀 smd-v2.7.51 (백그라운드·화면꺼짐 연속 이어듣기)

  A. 낭독(시편, 드라마바이럴 아님·현수 낭독) — 화면을 숨김(다른 앱/화면 꺼짐) 상태에서 장이 끝나면
     · ended 핸들러 안에서 '같은' <audio id="ttsAudio"> 로 다음 장이 곧바로(동기) 재생 시작되는지
       (ended 리스너 시점에 이미 load/play 로그가 psa_002 로 찍혀 있어야 한다)
     · <audio> 요소가 새로 만들어지지 않고(개수 1·동일 객체) pause 없이 이어지는지
     · 라우트/본문/플레이어 바가 시편 2장으로 따라오는지 (#/bible/psa/2, .reader-title, #ttsNow)
     · 다음 장 미리 받기(preload)가 psa_002 → psa_003 으로 갱신되는지
     · Media Session metadata/playbackState 가 시편 2장·playing 으로 갱신되는지
  B. Media Session pause 핸들러 → 재생이 멈추고(playbackState paused) 시간이 지나도 다음 장으로 넘어가지 않음
     play 핸들러 → 이어서 재생. 화면 [❚❚] 버튼 → 정지 후 다음 장 안 넘어감
  C. 일시적 네트워크 오류(다음 장 파일 1회 실패) → 바로 꺼지지 않고 자동 재시도 후 재생 계속
  D. 시편 150장(마지막 장) → 다음 장 없음: 정지 + '마지막 장까지' 안내
  E. 절 단위 음성(룻기 1→2장, 캐시된 다음 장) — 화면 숨김 상태에서 같은 <audio> 로 다음 장 이어 재생
  F. 회귀: 홈 정상 렌더·콘솔/페이지 오류 0 · <audio id="ttsAudio"> 중복 0 · 오디오 파일/음성 변경 없음
"""
import os, json, threading, http.server, time

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

ROOT = "/workspace/work/bitdeun-bible"
SH = os.path.join(ROOT, "screenshots", "v2751")
os.makedirs(SH, exist_ok=True)
FIX = "/workspace/tmp/qa2751"
if not (os.path.exists(FIX + "/tone14.mp3") and os.path.exists(FIX + "/tone03.mp3")):
    import subprocess
    os.makedirs(FIX, exist_ok=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=1.4",
                    "-ar", "44100", "-ac", "1", "-b:a", "64k", FIX + "/tone14.mp3"], check=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=600:duration=0.28",
                    "-ar", "44100", "-ac", "1", "-b:a", "64k", FIX + "/tone03.mp3"], check=True)
MP3 = open(FIX + "/tone14.mp3", "rb").read()   # 1.4초 테스트용 톤(실제 음원 아님)
MP3_SHORT = open(FIX + "/tone03.mp3", "rb").read()   # 0.28초 톤 — 절 단위(룻기) 테스트용

from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a):
        pass

httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:%d/" % httpd.server_address[1]
print("server:", BASE)

fails, errs = [], []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c:
        fails.append(m)

SEED = {
    "v": 1, "fs": 2, "trans": "kr", "nick": "검수테스터", "nickSet": True, "nickOwner": False,
    "highlight": {}, "bookmarks": [], "notes": {}, "read": {}, "prayers": [], "gratitude": [],
    "posts": [], "votes": {}, "comments": {}, "quizBest": 0, "practice": {},
    "plan": {"type": "year", "start": "2026-12-24"}, "lastRead": {"b": "psa", "c": 1}, "did": "dqa2751",
    "ttsRate": 1, "ttsAuto": True,
}
INIT_SEED = "try { localStorage.setItem('smd.v1', JSON.stringify(%s)); } catch(e) {}\n" % json.dumps(SEED, ensure_ascii=False)

# 미디어 호출 로그 + Media Session 핸들러 가로채기 (앱 스크립트보다 먼저)
INIT_INSTRUMENT = r"""
(() => {
  window.__mediaLog = [];
  const P = HTMLMediaElement.prototype;
  for (const m of ['play', 'pause', 'load']) {
    const orig = P[m];
    P[m] = function () {
      if (this.id === 'ttsAudio' || (this.dataset && this.dataset.role === 'tts-preload-next')) {
        window.__mediaLog.push({
          m, id: this.id || this.dataset.role, t: performance.now(),
          src: String(this.currentSrc || this.src || '').split('/').pop(),
          paused: this.paused, ended: this.ended
        });
      }
      return orig.apply(this, arguments);
    };
  }
  window.__msActions = {};
  window.__msPos = [];
  try {
    if (navigator.mediaSession) {
      const ms = navigator.mediaSession;
      const oSet = ms.setActionHandler ? ms.setActionHandler.bind(ms) : null;
      ms.setActionHandler = function (act, fn) {
        window.__msActions[act] = fn;
        try { if (oSet) return oSet(act, fn); } catch (e) {}
      };
      if (ms.setPositionState) {
        const oPos = ms.setPositionState.bind(ms);
        ms.setPositionState = function (s) { window.__msPos.push(s); try { return oPos(s); } catch (e) {} };
      }
    }
  } catch (e) {}
})();
"""

HIDE_PAGE = r"""
(() => {
  try {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  } catch (e) {}
  return document.visibilityState;
})()
"""

AUDIO_STATE = r"""
(() => {
  const a = document.getElementById('ttsAudio');
  const pre = document.querySelector("audio[data-role='tts-preload-next']");
  const meta = (navigator.mediaSession && navigator.mediaSession.metadata) || null;
  return {
    hash: location.hash,
    title: (document.querySelector('.reader-title span') || {}).textContent || '',
    barNow: (document.getElementById('ttsNow') || {}).textContent || '',
    playBtn: (document.getElementById('ttsPlay') || {}).textContent || '',
    barPlaying: !!(document.getElementById('ttsBar') || { classList: { contains: () => false } }).classList.contains('playing'),
    audioCount: document.querySelectorAll('audio#ttsAudio').length,
    hasAudio: !!a,
    src: a ? String(a.currentSrc || a.src || '').split('/').pop() : '',
    paused: a ? a.paused : null,
    ended: a ? a.ended : null,
    ct: a ? +a.currentTime.toFixed(2) : null,
    dur: a && isFinite(a.duration) ? +a.duration.toFixed(2) : 0,
    preSrc: pre ? String(pre.dataset.url || '').split('/').pop() : '',
    preReady: pre ? pre.readyState : -1,
    metaTitle: meta ? meta.title : '',
    msState: navigator.mediaSession ? navigator.mediaSession.playbackState : '',
    toast: (document.getElementById('toast') || {}).textContent || ''
  };
})()
"""

req_log = {}
fail_plan = {}   # url key -> set of request indexes (1-based) to fail with 500

def key_of(url):
    tail = url.split("workers.dev/")[-1].split("?")[0]
    return tail.split("/")[-1]

def make_audio_handler(route, request):
    url = request.url
    k = key_of(url)
    req_log[k] = req_log.get(k, 0) + 1
    n = req_log[k]
    bad = n in fail_plan.get(k, set())
    if bad:
        print(f"  [route] FAIL 500 for {k} (req #{n})")
        route.fulfill(status=500, headers={"access-control-allow-origin": "*"}, body="err")
        return
    route.fulfill(status=200, headers={
        "content-type": "audio/mpeg", "access-control-allow-origin": "*",
        "cache-control": "no-store", "accept-ranges": "bytes",
    }, body=MP3)

def new_page(b, tag):
    kw = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
              locale="ko-KR", timezone_id="Asia/Seoul", device_scale_factor=2)
    kw["user_agent"] = ("Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 "
                        "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36")
    ctx = b.new_context(**kw)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errs.append((tag, "pageerror", str(e))))
    page.on("console", lambda m: errs.append((tag, "console.error", m.text)) if m.type == "error" else None)
    page.add_init_script(INIT_SEED)
    page.add_init_script(INIT_INSTRUMENT)
    page.route("**/bitdeun-audio-proxy.g898598.workers.dev/**", make_audio_handler)
    page.route("**/translate.google.com/translate_tts**", lambda r, q: r.fulfill(
        status=200, headers={"content-type": "audio/mpeg", "access-control-allow-origin": "*",
                             "cache-control": "no-store"}, body=MP3_SHORT))
    page.route("**/*supabase.co/**", lambda r: r.fulfill(status=200, headers={
        "access-control-allow-origin": "*", "content-type": "application/json"}, body="[]"))
    return ctx, page

def hide(page):
    v = page.evaluate(HIDE_PAGE)
    ok(v == "hidden", "화면 숨김(다른 앱/화면 꺼짐) 상태로 전환: visibilityState=%s" % v)

def state(page):
    return page.evaluate(AUDIO_STATE)

with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])

    # ══════════════════ A. 낭독(시편) 백그라운드 장 전환 ══════════════════
    ctx, page = new_page(b, "A")
    page.goto(BASE + "#/bible/psa/1", wait_until="networkidle")
    page.wait_for_timeout(400)
    page.evaluate("() => { const w = document.getElementById('welcome'); if (w) w.hidden = true; }")
    page.wait_for_selector("#ttsPlay", timeout=15000)
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && a.readyState >= 1; }", timeout=15000)
    s0 = state(page)
    ok(s0["audioCount"] == 1 and "psa_001" in s0["src"], "A1 시편 1장 마운트: <audio id=ttsAudio> 1개 · src=%s" % s0["src"])
    ok(s0["metaTitle"] == "시편 1장 · 빛든말씀", "A2 Media Session metadata(시편 1장): %r" % s0["metaTitle"])
    ok("setActionHandler" and page.evaluate("() => Object.keys(window.__msActions).sort()") ==
       ["nexttrack", "pause", "play", "previoustrack", "seekbackward", "seekforward", "seekto", "stop"],
       "A3 Media Session action handlers 연결: play·pause·stop·previoustrack·nexttrack·seek*")

    # 사용자가 재생을 누른 것으로 시작 (첫 사용자 제스처)
    page.click("#ttsPlay")
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.05; }", timeout=10000)
    page.wait_for_function("() => { const p = document.querySelector(\"audio[data-role='tts-preload-next']\"); return p && p.dataset.url && p.dataset.url.indexOf('psa_002') >= 0; }", timeout=8000)
    s1 = state(page)
    ok(s1["barPlaying"] and s1["playBtn"] == "❚❚" and s1["msState"] == "playing",
       "A4 재생 시작: barPlaying=%s ▶=%s playing=%s playbackState=%s" % (s1["barPlaying"], s1["playBtn"], s1["paused"], s1["msState"]))
    ok("psa_002" in s1["preSrc"], "A5 다음 장(시편 2장) 미리 받기(preload) 시작: %s (readyState %s)" % (s1["preSrc"], s1["preReady"]))

    page.evaluate("() => { window.__ttsRef = document.getElementById('ttsAudio'); }")
    hide(page)

    # ended 리스너(앱 onended 뒤에 등록됨) — 앱이 같은 이벤트 안에서 이미 다음 장을 시작했는지 본다
    page.evaluate(r"""() => {
      const a = document.getElementById('ttsAudio');
      window.__endedSeen = [];
      a.addEventListener('ended', () => {
        const log = window.__mediaLog;
        window.__endedSeen.push({
          hash: location.hash,
          tail: log.slice(-4).map(x => x.m + ':' + x.src),
          srcAtEnded: String(a.src || '').split('/').pop()
        });
      });
    }""")
    page.evaluate("() => { window.__pause0 = window.__mediaLog.filter(x => x.m === 'pause' && x.id === 'ttsAudio').length; }")

    # 1장이 끝나갈 때까지 (1.4초 mp3) — 화면은 숨김 상태
    page.wait_for_function("() => location.hash === '#/bible/psa/2'", timeout=15000)
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.05 && String(a.src).indexOf('psa_002') >= 0; }", timeout=10000)
    s2 = state(page)
    ended = page.evaluate("() => window.__endedSeen")
    print("  ended listener seen:", ended[:2])
    ok(len(ended) >= 1 and any(("psa_002" in t) for t in ended[0]["tail"]),
       "A6 ended 핸들러 안에서 동기적으로 다음 장(psa_002) load/play 시작: %s" % (ended[0]["tail"] if ended else None))
    ok(page.evaluate("() => document.getElementById('ttsAudio') === window.__ttsRef"),
       "A7 <audio> 같은 객체 그대로 재사용(새로 만들지 않음)")
    ok(s2["audioCount"] == 1 and s2["src"].startswith("psa_002"),
       "A8 시편 2장 재생 중: src=%s paused=%s ct=%s / audioCount=%s" % (s2["src"], s2["paused"], s2["ct"], s2["audioCount"]))
    pz = page.evaluate("() => window.__mediaLog.filter(x => x.m === 'pause' && x.id === 'ttsAudio').length")
    ok(pz == page.evaluate("() => window.__pause0"), "A9 장 전환 중 ttsAudio.pause() 0회 (오디오 끊지 않음): before/after=%s/%s" % (page.evaluate("() => window.__pause0"), pz))
    ok("시편 2장" in s2["title"] and "시편 2장" in s2["barNow"] and s2["barPlaying"] and s2["playBtn"] == "❚❚",
       "A10 화면도 시편 2장으로 따라옴: title=%r barNow=%r barPlaying=%s" % (s2["title"].strip(), s2["barNow"], s2["barPlaying"]))
    ok(s2["metaTitle"] == "시편 2장 · 빛든말씀" and s2["msState"] == "playing",
       "A11 Media Session 갱신: %r / %s" % (s2["metaTitle"], s2["msState"]))
    page.wait_for_timeout(300)
    s2b = state(page)
    ok("psa_003" in s2b["preSrc"], "A12 미리 받기도 다음 장(시편 3장)으로 넘어감: %s" % s2b["preSrc"])
    page.screenshot(path=os.path.join(SH, "A_psa2_hidden.png"))

    # ══════════════════ B. Media Session pause / 재개 / 화면 버튼 정지 ══════════════════
    # 2장은 1.4초라 지금쯤 3장으로 넘어가 있을 수 있음 → 현재 장을 확인하고 그 장에서 검사
    cur_hash = page.evaluate("() => location.hash")
    print("  current:", cur_hash)
    page.evaluate("() => window.__msActions.pause && window.__msActions.pause()")
    page.wait_for_timeout(200)
    sb = state(page)
    ok(sb["paused"] == True and sb["msState"] == "paused" and not sb["barPlaying"],
       "B1 Media Session pause → 정지: paused=%s playbackState=%s barPlaying=%s" % (sb["paused"], sb["msState"], sb["barPlaying"]))
    hash_p = sb["hash"]
    page.wait_for_timeout(2200)
    sb2 = state(page)
    ok(sb2["hash"] == hash_p and sb2["paused"] == True,
       "B2 정지 후 2.2초 지나도 다음 장으로 넘어가지 않음 (%s)" % sb2["hash"])

    page.evaluate("() => window.__msActions.play && window.__msActions.play()")
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.02; }", timeout=8000)
    sb3 = state(page)
    ok(sb3["msState"] == "playing" and sb3["barPlaying"], "B3 Media Session play → 다시 재생 (playbackState=%s)" % sb3["msState"])
    # 화면 [❚❚] 버튼으로 정지
    page.click("#ttsPlay")
    page.wait_for_timeout(200)
    sbtn = state(page)
    ok(sbtn["paused"] == True and sbtn["playBtn"] == "▶" and sbtn["msState"] == "paused",
       "B4 화면 [❚❚] 버튼 정지 → paused=%s ▶=%s" % (sbtn["paused"], sbtn["playBtn"]))
    ctx.close()

    # ══════════════════ C. 일시적 네트워크 오류 → 자동 재시도 ══════════════════
    req_log.clear()
    # psa_003 의 '재생용' 요청(프리로드 #1 다음인 #2)은 실패시키고 #3(재시도)은 성공시킨다
    fail_plan["psa_003.mp3"] = {2}
    ctx, page = new_page(b, "C")
    page.goto(BASE + "#/bible/psa/2", wait_until="networkidle")
    page.wait_for_timeout(400)
    page.evaluate("() => { const w = document.getElementById('welcome'); if (w) w.hidden = true; }")
    page.wait_for_selector("#ttsPlay", timeout=15000)
    page.click("#ttsPlay")
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.05; }", timeout=10000)
    hide(page)
    # 2장(psa_002)이 끝나면 psa_003 요청: 프리로드(#1, 성공) → 재생(#2, 500 실패) → 자동 재시도(#3, 성공)
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return String(a.src).indexOf('psa_003') >= 0; }", timeout=12000)
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return !a.paused && !a.error && a.readyState >= 1 && a.currentTime >= 0; }", timeout=12000)
    page.wait_for_timeout(400)
    sc = state(page)
    warn_hidden = page.evaluate("() => { const w = document.getElementById('ttsDramaWarn'); return !w || w.hidden; }")
    print("  req_log:", req_log)
    ok(req_log.get("psa_003.mp3", 0) >= 3 and sc["hash"] == "#/bible/psa/3" and sc["paused"] == False and warn_hidden,
       "C 일시 오류(500) 1회 → 자동 재시도 후 시편 3장 재생 계속 (요청 %s회 · hash=%s · paused=%s · 경고숨김=%s)" %
       (req_log.get("psa_003.mp3", 0), sc["hash"], sc["paused"], warn_hidden))
    ctx.close()
    fail_plan.clear()

    # ══════════════════ D. 시편 150장(권 끝) — 다음 권 잠언 1장(낭독 MP3)으로 자동 이어 듣기 (2026-12-25 [#89969] ④) ══════════════════
    ctx, page = new_page(b, "D")
    page.goto(BASE + "#/bible/psa/150", wait_until="networkidle")
    page.wait_for_timeout(400)
    page.evaluate("() => { const w = document.getElementById('welcome'); if (w) w.hidden = true; }")
    page.wait_for_selector("#ttsPlay", timeout=15000)
    page.click("#ttsPlay")
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.05; }", timeout=10000)
    hide(page)
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && String(a.src).indexOf('pro_01') >= 0 && !a.paused; }", timeout=12000)
    page.wait_for_timeout(500)
    sd = state(page)
    ok(sd["hash"] == "#/bible/pro/1" and sd["paused"] == False and "잠언 1장으로 이어서" in sd["toast"],
       "D 시편 150장 끝 → 다음 권 잠언 1장으로 자동 이어 듣기: hash=%s paused=%s toast=%r" %
       (sd["hash"], sd["paused"], sd["toast"][:40]))
    ctx.close()

    # ══════════════════ E. 절 단위 음성(룻기 1→2장) — 캐시된 다음 장으로 동기 이어 읽기 ══════════════════
    ctx, page = new_page(b, "E")
    page.goto(BASE + "#/bible/rut/1", wait_until="networkidle")
    page.wait_for_timeout(400)
    page.evaluate("() => { const w = document.getElementById('welcome'); if (w) w.hidden = true; }")
    page.wait_for_selector("#ttsPlay", timeout=15000)
    page.click("#ttsPlay")
    page.wait_for_function("() => { const a = document.getElementById('ttsAudio'); return a && !a.paused && a.currentTime > 0.02; }", timeout=10000)
    page.evaluate("() => { window.__ttsRefE = document.getElementById('ttsAudio'); }")
    hide(page)
    # 절 단위 음성은 응답을 0.28초 짧은 톤으로 주어 22절이 빨리 끝나게 한다 (앱 코드는 그대로)
    page.wait_for_function("() => location.hash === '#/bible/rut/2' && (() => { const a = document.getElementById('ttsAudio'); return a && !a.paused; })()", timeout=60000)
    page.wait_for_timeout(800)
    se = state(page)
    ok(se["hash"] == "#/bible/rut/2" and se["paused"] == False and se["barPlaying"],
       "E1 룻기 1장 끝 → 룻기 2장 이어 읽기: hash=%s paused=%s barPlaying=%s" % (se["hash"], se["paused"], se["barPlaying"]))
    cur_verse = int(se["barNow"].split("/")[0].strip() or 0) if "/" in se["barNow"] else 0
    ok("룻기 2장" in se["title"] and "/ 23절" in se["barNow"] and cur_verse >= 1,
       "E2 본문·바가 룻기 2장(23절)으로 갱신되고 절도 계속 진행: title=%r barNow=%r" % (se["title"].strip(), se["barNow"]))
    ok(page.evaluate("() => document.getElementById('ttsAudio') === window.__ttsRefE") and se["audioCount"] == 1,
       "E3 절 단위 낭독도 같은 <audio> 재사용")
    ok(se["metaTitle"] == "룻기 2장 · 빛든말씀", "E4 Media Session metadata: %r" % se["metaTitle"])
    ctx.close()

    # ══════════════════ F. 회귀 ══════════════════
    ctx, page = new_page(b, "F")
    page.goto(BASE + "#/home", wait_until="networkidle")
    page.wait_for_timeout(500)
    page.evaluate("() => { const w = document.getElementById('welcome'); if (w) w.hidden = true; }")
    labels = page.evaluate("() => [...document.querySelectorAll('.hx-quick .hx-q-t')].map(x => x.textContent.trim())")
    ok(labels == ["신앙 달력", "말씀 카드", "도서관", "은혜나눔", "선교"], "F1 홈 5버튼 유지: %s" % labels)
    ok(page.evaluate("() => document.querySelectorAll('audio#ttsAudio').length") == 0, "F2 홈에서는 <audio id=ttsAudio> 생성 안 함")
    ctx.close()

    b.close()

print("\nconsole/page errors:")
for e in errs[:20]:
    print("  ", e)
# 라우트에서 의도적으로 500을 준 1건은 브라우저가 리소스 오류를 console.error로 남길 수 있음(C 테스트)
real_errs = [e for e in errs if not (e[0] == "C" and ("500" in e[2] or "Failed to load resource" in e[2] or "CORS" in e[2] or "media" in e[2].lower()))]
ok(len(real_errs) == 0, "콘솔·페이지 오류 0건 (의도된 500 1건 제외) — 전체 %d건 / 제외후 %d건" % (len(errs), len(real_errs)))
print("\nFAILS:", len(fails))
for f in fails:
    print(" -", f)
raise SystemExit(1 if fails else 0)
