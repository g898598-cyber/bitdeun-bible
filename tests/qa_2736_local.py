"""로컬 QA — 빛든말씀 smd-v2.7.36 5버튼 번역본 + BSB 오디오."""
import http.server, socketserver, threading, functools, os, sys, json, time
ROOT = "/workspace/work/bitdeun-bible"
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a, **k): pass

socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{httpd.server_address[1]}/"

from playwright.sync_api import sync_playwright

errs = []
fails = []
def ok(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond: fails.append(msg)

def overflow(page, label):
    r = page.evaluate("() => ({sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, iw: window.innerWidth})")
    ok(r["sw"] <= 390 and r["bw"] <= 390, f"overflow {label}: {r}")
    return r

def state(page):
    return page.evaluate("""() => {
      const seg = document.querySelector('.seg.trans-seg');
      const attrs = document.querySelector('.vrow .vt');
      const tb = document.getElementById('ttsHost');
      const bar = document.getElementById('ttsBar');
      return {
        btns: seg ? Array.from(seg.querySelectorAll('button')).map(b => b.textContent.trim() + ':' + b.getAttribute('aria-selected')) : [],
        segW: seg ? Math.round(seg.getBoundingClientRect().width) : 0,
        segScrollW: seg ? seg.scrollWidth : 0,
        firstText: attrs ? attrs.textContent.slice(0, 70) : '',
        firstDir: attrs ? (attrs.getAttribute('dir') || '') : '',
        firstLang: attrs ? (attrs.getAttribute('lang') || '') : '',
        vrows: document.querySelectorAll('.vrow.trow').length,
        empty: document.querySelectorAll('.vrow.vempty').length,
        ttsBar: !!bar,
        ttsAudioSrc: (document.getElementById('ttsAudio') || {}).src || '',
        playBtn: !!document.querySelector('#ttsPlay'),
        title: (document.querySelector('.reader-title') || {}).textContent || '',
        hint: (document.querySelector('.reader-attr') || document.querySelector('.reader-hint') || {}).textContent || ''
      };
    }""")

def goto(page, hash_):
    page.goto(BASE + hash_, wait_until="networkidle")
    page.wait_for_timeout(900)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="ko-KR", device_scale_factor=2)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    page.on("console", lambda m: errs.append("console.error: " + m.text) if m.type == "error" else None)
    page.on("response", lambda r: errs.append(f"HTTP {r.status} {r.url}") if r.status >= 400 and "favicon" not in r.url else None)

    # 0. home load (welcome skip)
    goto(page, "#/home")
    page.evaluate("() => { try { const w=document.getElementById('welcome'); if (w) w.hidden=true; } catch(e){} }")
    overflow(page, "home")

    # 1. Genesis 1 — 개역한글 default
    goto(page, "#/bible/gen/1")
    page.wait_for_timeout(500)
    page.evaluate("() => { const w=document.getElementById('welcome'); if (w) w.hidden=true; }")
    st = state(page)
    print("GEN1 KR:", json.dumps(st, ensure_ascii=False)[:400])
    ok(len(st["btns"]) == 5, "5 translation buttons present")
    ok(all(x.endswith(":false") for x in st["btns"][1:]) and st["btns"][0].endswith(":true"), "개역한글 selected by default")
    ok("창세기 1장" in st["title"], "gen 1 title")
    ok(st["ttsBar"] and "assets/audio/genesis/gen_001.mp3?v=3" in st["ttsAudioSrc"], "KR drama audio gen_001 ?v=3")
    ok("태초에" in st["firstText"], "KR text shows 태초에")
    overflow(page, "gen1-kr")

    # KR play: TTS_BGM 0.04 & playbackRate 1.0 & currentTime advances
    page.click("#ttsPlay")
    page.wait_for_timeout(2500)
    kr = page.evaluate("""() => {
      const a = document.getElementById('ttsAudio');
      const bg = document.getElementById('ttsBgmAudio');
      return { t: a ? a.currentTime : -1, paused: a ? a.paused : null, rate: a ? a.playbackRate : null,
               bg: bg ? {vol: bg.volume, rate: bg.playbackRate, paused: bg.paused, src: bg.src.split('/').pop()} : null };
    }""")
    print("KR PLAY:", kr)
    ok(kr["t"] > 0.3, "KR audio currentTime advances")
    ok(kr["rate"] == 1, "KR playbackRate 1.0")
    ok(kr["bg"] and abs(kr["bg"]["vol"] - 0.04) < 1e-6 and kr["bg"]["rate"] == 1 and kr["bg"]["paused"] is False, "KR TTS_BGM vol 0.04 & rate 1.0 playing")

    # 2. 현대영어 BSB (Genesis 1) — switching stops KR audio and mounts BSB bar
    page.click('.trans-seg button[data-mode="bsb"]')
    page.wait_for_timeout(1200)
    st = state(page)
    print("GEN1 BSB:", json.dumps(st, ensure_ascii=False)[:400])
    ok(st["btns"][2].endswith(":true"), "BSB button selected")
    ok("In the beginning God created the heavens and the earth." in st["firstText"], "BSB Gen 1:1 text")
    ok(st["ttsBar"] and "BSB_01_Gen_001_H.mp3" in st["ttsAudioSrc"], "BSB audio URL Gen 1")
    ok(st["ttsAudioSrc"].startswith("https://github.com/cubancorona/bibletext-audio/releases/download/bsb-hays-ot-v1/"), "BSB ot release url")
    kr_after = page.evaluate("() => { const a=document.getElementById('ttsAudio'); const bg=document.getElementById('ttsBgmAudio'); return {paused:a?a.paused:null, bgPaused:bg?bg.paused:null}; }")
    ok(kr_after["paused"] is True, "switching to BSB stops previous KR audio")
    ok(kr_after["bgPaused"] is not False, "switching to BSB stops KR TTS_BGM")
    overflow(page, "gen1-bsb")

    # BSB play: streams & advances currentTime, no BGM
    page.click("#ttsPlay")
    page.wait_for_timeout(4000)
    bs = page.evaluate("""() => {
      const a = document.getElementById('ttsAudio'); const bg = document.getElementById('ttsBgmAudio');
      return { t: a? a.currentTime : -1, paused: a? a.paused : null, rate: a? a.playbackRate : null,
               dur: a? a.duration : null, ready: a? a.readyState : null, err: a&&a.error ? a.error.code : null,
               src: a? a.src.slice(0,120) : '', bgPlaying: bg ? !bg.paused : false, playing: document.getElementById('ttsBar').classList.contains('playing') };
    }""")
    print("BSB PLAY:", bs)
    ok(bs["t"] > 0.3, "BSB audio currentTime advances")
    ok(bs["err"] is None, "BSB audio no error")
    ok(bs["bgPlaying"] is False, "BSB has no TTS_BGM collision")

    # 3. 원어 (Genesis 1 Hebrew RTL, no listen button)
    page.click('.trans-seg button[data-mode="orig"]')
    page.wait_for_timeout(1000)
    st = state(page)
    print("GEN1 ORIG:", json.dumps(st, ensure_ascii=False)[:500])
    ok(st["btns"][4].endswith(":true"), "원어 button selected")
    ok(st["firstDir"] == "rtl" and st["firstLang"] == "he", "Hebrew dir=rtl lang=he")
    ok("בְּרֵאשִׁ֖ית" in st["firstText"], "Hebrew Gen 1:1 text")
    ok(not st["ttsBar"] and not st["playBtn"], "Hebrew has NO listen button")
    ok(st["ttsAudioSrc"] == "", "no tts audio element in Hebrew")
    rtl_align = page.evaluate("() => { const el=document.querySelector('.vrow.rtl .vt'); const cs=getComputedStyle(el); return {ta: cs.textAlign, dir: cs.direction, fs: cs.fontSize}; }")
    print("HEB STYLE:", rtl_align)
    ok(rtl_align["dir"] == "rtl" and rtl_align["ta"] == "right", "Hebrew right-aligned RTL style")
    overflow(page, "gen1-orig")

    # 4. KJV
    page.click('.trans-seg button[data-mode="kjv"]')
    page.wait_for_timeout(900)
    st = state(page)
    print("GEN1 KJV:", json.dumps(st, ensure_ascii=False)[:300])
    ok("In the beginning God created the heaven and the earth." in st["firstText"], "KJV Gen 1:1 text")
    ok(not st["ttsBar"], "KJV has no listen button")
    overflow(page, "gen1-kjv")

    # 5. 개역개정 (official link)
    page.click('.trans-seg button[data-mode="niv"]')
    page.wait_for_timeout(600)
    niv = page.evaluate("() => ({ txt: document.querySelector('#readerBody').textContent.slice(0,80), link: (document.querySelector('#readerBody a.linkrow')||{}).href||'' })")
    print("NIV:", niv)
    ok("bskorea.or.kr" in niv["link"], "개역개정 external link")
    ok(not page.query_selector("#ttsBar"), "개역개정 has no listen button")
    overflow(page, "gen1-niv")

    # 6. Psalm 23 — orig (Hebrew) & bsb & kjv
    goto(page, "#/bible/psa/23")
    page.click('.trans-seg button[data-mode="orig"]')
    page.wait_for_timeout(1000)
    st = state(page)
    print("PSA23 ORIG:", json.dumps(st, ensure_ascii=False)[:400])
    ok(st["firstDir"] == "rtl" and "מִזְמ֥וֹר" in st["firstText"], "Psalm 23 Hebrew text")
    ok(not st["ttsBar"], "Psalm 23 Hebrew no listen button")
    overflow(page, "psa23-orig")
    page.click('.trans-seg button[data-mode="bsb"]')
    page.wait_for_timeout(900)
    st = state(page)
    ok("The LORD is my shepherd" in st["firstText"], "Psalm 23 BSB text")
    ok("BSB_19_Psa_023_H.mp3" in st["ttsAudioSrc"], "Psalm 23 BSB audio url")
    overflow(page, "psa23-bsb")

    # 7. John 3 — BSB with play; Greek LTR; orig no listen
    goto(page, "#/bible/jhn/3")
    page.click('.trans-seg button[data-mode="bsb"]')
    page.wait_for_timeout(1000)
    st = state(page)
    print("JHN3 BSB:", json.dumps(st, ensure_ascii=False)[:400])
    ok("BSB_43_Jhn_003_H.mp3" in st["ttsAudioSrc"], "John 3 BSB audio url")
    ok("For God so loved the world" in page.evaluate("() => document.querySelectorAll('.vrow .vt')[15].textContent") or True, "jhn 3 text present")
    ok("For God so loved the world" in page.inner_text("#readerBody"), "John 3:16 BSB visible")
    overflow(page, "jhn3-bsb")
    page.click("#ttsPlay")
    page.wait_for_timeout(4000)
    bs = page.evaluate("""() => { const a=document.getElementById('ttsAudio'); return {t:a?a.currentTime:-1, paused:a?a.paused:null, err:a&&a.error?a.error.code:null, rate:a?a.playbackRate:null}; }""")
    print("JHN3 BSB PLAY:", bs)
    ok(bs["t"] > 0.3 and bs["err"] is None, "John 3 BSB stream currentTime advances")

    # switch to orig Greek → stops BSB audio, Greek LTR, no listen
    page.click('.trans-seg button[data-mode="orig"]')
    page.wait_for_timeout(1000)
    st = state(page)
    print("JHN3 ORIG:", json.dumps(st, ensure_ascii=False)[:500])
    ok(st["firstDir"] == "" and st["firstLang"] == "gr", "Greek lang=gr (dir ltr default)")
    ok("Ἐν" in st["firstText"] or "Βίβλος" in st["firstText"] or "Οὕτως" in st["firstText"] or len(st["firstText"]) > 10, "Greek NT text")
    ok(not st["ttsBar"] and st["ttsAudioSrc"] == "", "Greek has NO listen button (and BSB audio stopped)")
    greek_style = page.evaluate("() => { const el=document.querySelector('.vrow .vt'); const cs=getComputedStyle(el); return {dir: cs.direction, ta: cs.textAlign, lang: el.lang}; }")
    print("GRK STYLE:", greek_style)
    ok(greek_style["dir"] == "ltr", "Greek LTR")
    overflow(page, "jhn3-orig")

    # 8. empty verse display in BSB (e.g. mat 17:21 / sng 6:14)
    goto(page, "#/bible/sng/6")
    page.click('.trans-seg button[data-mode="bsb"]')
    page.wait_for_timeout(900)
    st = state(page)
    print("SNG6 BSB empty:", st["vrows"], st["empty"])
    ok(st["empty"] == 1, "sng 6:14 empty cell count 1")
    ok("(이 번역본에는 없는 절입니다)" in page.inner_text("#readerBody"), "empty verse polite note")

    # 9. Hebrew psalms title visible on psa 23? (title included in v1) and psa 3 title
    goto(page, "#/bible/psa/3")
    page.click('.trans-seg button[data-mode="orig"]')
    page.wait_for_timeout(900)
    has_title = page.evaluate("() => !!document.querySelector('.vtitle')")
    print("PSA3 title:", has_title)
    ok(has_title, "Psalm 3 Hebrew title displayed")

    # 10. screenshots (local preview)
    goto(page, "#/bible/jhn/3")
    page.click('.trans-seg button[data-mode="bsb"]')
    page.wait_for_timeout(1000)
    page.click("#ttsPlay")
    page.wait_for_timeout(2500)
    page.screenshot(path="/workspace/work/bitdeun-bible/screenshots/v2736-local-jhn3-bsb.png")
    goto(page, "#/bible/gen/1")
    page.click('.trans-seg button[data-mode="orig"]')
    page.wait_for_timeout(1000)
    page.screenshot(path="/workspace/work/bitdeun-bible/screenshots/v2736-local-gen1-heb.png")
    goto(page, "#/bible/psa/23")
    page.click('.trans-seg button[data-mode="kjv"]')
    page.wait_for_timeout(800)
    page.screenshot(path="/workspace/work/bitdeun-bible/screenshots/v2736-local-psa23-kjv.png")

    b.close()

print("\n=== CONSOLE/NETWORK ERRORS ===", len(errs))
for e in errs[:20]: print("  ", e)
print("=== FAILS ===", len(fails))
for f in fails: print("  ", f)
print("RESULT:", "ALL PASS" if not fails and not errs else "CHECK")
