import http.server, socketserver, threading, functools, os, json, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a, **k): pass
httpd.RequestHandlerClass = Quiet
threading.Thread(target=httpd.serve_forever, daemon=True).start()
port = httpd.server_address[1]
BASE = f"http://127.0.0.1:{port}/"

from playwright.sync_api import sync_playwright

SHOT = os.path.join(ROOT, "screenshots")
os.makedirs(SHOT, exist_ok=True)
PROBLEMS = []
LOG = []

def ok(msg):
    LOG.append("PASS " + msg)

def bad(msg):
    PROBLEMS.append(msg)
    LOG.append("FAIL " + msg)

class Checker:
    def __init__(self, page, tag):
        self.page = page
        self.tag = tag
        self.errors = []
        page.on("console", lambda m: (self.errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None))
        page.on("pageerror", lambda e: self.errors.append(f"pageerror: {e}"))
        page.on("requestfailed", lambda r: self.errors.append(f"requestfailed: {r.url} {r.failure}"))

    def flush(self, where):
        if self.errors:
            bad(f"[{self.tag}/{where}] 콘솔 오류 {len(self.errors)}건: " + " | ".join(self.errors[:4]))
            self.errors = []
        else:
            ok(f"[{self.tag}/{where}] 콘솔 오류 0건")

    def overflow(self, where):
        r = self.page.evaluate("""() => {
          const out=[];
          document.querySelectorAll('#view *, .topbar *, .tabbar *').forEach(el=>{
            const s=getComputedStyle(el);
            if(s.position==='fixed') return;
            if(el.scrollWidth > el.clientWidth + 1 && el.clientWidth>0 && s.overflowX!=='auto' && s.overflowX!=='scroll' && s.overflowX!=='hidden'){
              out.push(el.tagName+'.'+String(el.className).slice(0,40)+' '+el.scrollWidth+'>'+el.clientWidth);
            }
          });
          return {doc:document.documentElement.scrollWidth, win:window.innerWidth, clip:out.slice(0,6)};
        }""")
        if r["doc"] > r["win"] + 1:
            bad(f"[{self.tag}/{where}] 가로 넘침 {r['doc']}>{r['win']} {r['clip']}")
        elif r["clip"]:
            bad(f"[{self.tag}/{where}] 요소 넘침 {r['clip']}")
        else:
            ok(f"[{self.tag}/{where}] 가로 넘침 0")

    def shot(self, name, full=False):
        self.page.screenshot(path=os.path.join(SHOT, f"{self.tag}-{name}.png"), full_page=full)
        return f"{self.tag}-{name}.png"

    def click(self, sel):
        el = self.page.locator(sel).first
        el.scroll_into_view_if_needed()
        el.click()
        self.page.wait_for_timeout(220)

def goto(page, hash_, wait=450):
    page.goto(BASE + hash_, wait_until="networkidle")
    page.wait_for_timeout(wait)

def mobile_run(tag, vw, vh):
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": vw, "height": vh}, is_mobile=True, has_touch=True, locale="ko-KR", accept_downloads=True)
        page = ctx.new_page()
        c = Checker(page, tag)

        # ── 홈
        goto(page, "#/home", 800)
        c.flush("홈")
        c.overflow("홈")
        c.shot("01-home")
        # 첫 화면에 오늘의 말씀 카드가 보이는지
        box = page.evaluate("""() => { const el=document.querySelector('.hm-verse'); if(!el) return null;
            const r=el.getBoundingClientRect(); return {top:r.top, bottom:r.bottom, vh:window.innerHeight,
            titleVisible: !!document.querySelector('.hm-verse h2') && document.querySelector('.hm-verse h2').getBoundingClientRect().top < window.innerHeight}; }""")
        if box and box["top"] < vh * 0.5 and box["titleVisible"]:
            ok(f"[{tag}] 첫 화면에 오늘의 말씀 노출 (top={int(box['top'])}px)")
        else:
            bad(f"[{tag}] 첫 화면에 오늘의 말씀 미노출 {box}")
        if page.locator(".hm-verse .verse-body").count() > 0:
            ok(f"[{tag}] 오늘의 본문 렌더링")
        else:
            bad(f"[{tag}] 오늘의 본문 없음")
        if page.locator("[data-act='heroes-all']").count() > 0:
            ok(f"[{tag}] 믿음의 선배 섹션")
        else:
            bad(f"[{tag}] 믿음의 선배 섹션 없음")

        # 믿음의 선배 전체 보기 시트
        c.click("[data-act='heroes-all']")
        page.wait_for_timeout(500)
        if page.locator("#sheet .sub").count() >= 1 and "선배" in page.locator("#sheet h2").inner_text():
            ok(f"[{tag}] 믿음의 선배 시트")
        else:
            bad(f"[{tag}] 믿음의 선배 시트 없음")
        c.flush("믿음의선배")
        c.shot("02-home-heroes")
        page.keyboard.press("Escape")
        page.wait_for_timeout(350)

        # 상황별 말씀 시트
        c.click("[data-act='mood']")
        page.wait_for_timeout(400)
        if page.locator("#sheet .verse-body").count() >= 3:
            ok(f"[{tag}] 묵상 도우미 시트 · 말씀 3개")
        else:
            bad(f"[{tag}] 묵상 도우미 시트 내용 없음")
        c.shot("03-mood-sheet")
        c.overflow("묵상시트")
        page.keyboard.press("Escape")
        page.wait_for_timeout(400)

        # ── 성경 읽기
        goto(page, "#/bible/psa/23", 700)
        c.flush("성경")
        c.overflow("성경")
        c.shot("04-bible")
        cnt = page.locator(".vrow").count()
        if cnt >= 6:
            ok(f"[{tag}] 시편 23편 {cnt}절 렌더")
        else:
            bad(f"[{tag}] 시편 23편 절 수 부족 {cnt}")
        if page.locator(".oneline").count() == 1:
            ok(f"[{tag}] 주석 한 줄 표시")
        else:
            bad(f"[{tag}] 주석 한 줄 없음")

        # 절 시트 → 형광펜/북마크/메모
        c.click(".vrow[data-v='1']")
        page.wait_for_timeout(500)
        if page.locator("#sheet .vsel").count() == 1:
            ok(f"[{tag}] 절 상세 시트")
        else:
            bad(f"[{tag}] 절 상세 시트 없음")
        c.shot("05-verse-sheet")
        c.click("#sheet .hl-dot[data-color='yellow']")
        page.wait_for_timeout(400)
        if page.locator(".vrow[data-v='1'] .hl-yellow").count() == 1:
            ok(f"[{tag}] 형광펜 적용")
        else:
            bad(f"[{tag}] 형광펜 미적용")

        c.click(".vrow[data-v='2']")
        page.wait_for_timeout(400)
        c.click("#sheet [data-act='toggle-bm']")
        page.wait_for_timeout(500)
        if page.locator(".vrow.mark-bm").count() >= 1:
            ok(f"[{tag}] 북마크 적용")
        else:
            bad(f"[{tag}] 북마크 미적용")

        c.click(".vrow[data-v='2']")
        page.wait_for_timeout(400)
        c.click("#sheet [data-act='note-edit']")
        page.wait_for_timeout(300)
        page.fill("#sheet textarea[name='text']", "목자가 되신 주님, 오늘도 인도해 주세요.")
        c.click("#sheet button[type='submit']")
        page.wait_for_timeout(500)
        if page.locator(".vnote").count() >= 1:
            ok(f"[{tag}] 묵상 메모 표시")
        else:
            bad(f"[{tag}] 묵상 메모 미표시")

        # 역본 탭
        for mode, name in [("easy", "06-bible-easy"), ("note", "07-bible-note"), ("niv", "08-bible-niv")]:
            c.click(f"[data-act='trans'][data-mode='{mode}']")
            page.wait_for_timeout(350)
            c.shot(name)
            c.overflow(name)
            c.flush(name)
        c.click("[data-act='trans'][data-mode='kr']")
        page.wait_for_timeout(300)

        # 책/장 선택
        c.click("[data-act='pick-book']")
        page.wait_for_timeout(300)
        if page.locator("#sheet .book-row").count() >= 66:
            ok(f"[{tag}] 책 66권 목록")
        else:
            bad(f"[{tag}] 책 목록 부족")
        c.shot("09-book-picker")
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)
        c.click("[data-act='pick-chapter']")
        page.wait_for_timeout(300)
        if page.locator("#sheet .chapter-grid button").count() == 150:
            ok(f"[{tag}] 시편 150장 그리드")
        else:
            bad(f"[{tag}] 장 그리드 수 오류")
        c.shot("10-chapter-picker")
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        # 다음 장 이동 + 뒤로가기 순서
        c.click("[data-act='go'][data-go='#/bible/psa/24']")
        page.wait_for_timeout(500)
        if "24장" in page.locator(".reader-title").inner_text():
            ok(f"[{tag}] 다음 장 이동")
        else:
            bad(f"[{tag}] 다음 장 이동 실패")
        page.go_back()
        page.wait_for_timeout(500)
        if "23장" in page.locator(".reader-title").inner_text():
            ok(f"[{tag}] 뒤로가기 → 이전 장")
        else:
            bad(f"[{tag}] 뒤로가기 이전 장 실패")

        # 시트 열고 뒤로가기 = 시트만 닫힘
        c.click(".vrow[data-v='3']")
        page.wait_for_timeout(400)
        sheet_open = not page.locator("#sheetLayer").is_hidden()
        page.go_back()
        page.wait_for_timeout(450)
        sheet_closed = page.locator("#sheetLayer").is_hidden()
        if sheet_open and sheet_closed and "23장" in page.locator(".reader-title").inner_text():
            ok(f"[{tag}] 뒤로가기 → 시트 닫힘(화면 유지)")
        else:
            bad(f"[{tag}] 시트 뒤로가기 순서 오류")

        # 긴 장(시편 119) 성능/넘침
        goto(page, "#/bible/psa/119", 900)
        c.flush("시편119")
        c.overflow("시편119")
        if page.locator(".vrow").count() == 176:
            ok(f"[{tag}] 시편 119편 176절")
        else:
            bad(f"[{tag}] 시편 119편 절 수 {page.locator('.vrow').count()}")
        c.shot("11-bible-119")

        # ── 통독·기도
        goto(page, "#/plan", 500)
        c.flush("통독")
        c.overflow("통독")
        c.shot("12-plan")
        c.click(".chk")
        page.wait_for_timeout(300)
        if page.locator(".chk.done").count() >= 1:
            ok(f"[{tag}] 통독 체크")
        else:
            bad(f"[{tag}] 통독 체크 실패")

        c.click("[data-act='go'][data-go='#/prayer']")
        page.wait_for_timeout(500)
        page.fill("#pTitle", "아이들의 신앙을 위해")
        page.fill("#pBody", "세 아이가 말씀 안에서 자라도록 기도합니다.")
        c.click("[data-form='prayer'] button[type='submit']")
        page.wait_for_timeout(400)
        if page.locator(".pitem").count() >= 1:
            ok(f"[{tag}] 기도 제목 저장")
        else:
            bad(f"[{tag}] 기도 제목 저장 실패")
        c.click("[data-act='prayer-answer']")
        page.wait_for_timeout(400)
        if page.locator(".pitem.answered").count() >= 1:
            ok(f"[{tag}] 응답 기록")
        else:
            bad(f"[{tag}] 응답 기록 실패")
        if page.locator(".pcal-cell[data-date]").count() >= 28:
            ok(f"[{tag}] 기도 달력 {page.locator('.pcal-cell[data-date]').count()}칸")
        else:
            bad(f"[{tag}] 기도 달력 없음")
        c.shot("13-plan-prayer")

        goto(page, "#/plan?t=gratitude", 500)
        page.wait_for_timeout(500)
        page.fill("#gText", "아이들이 웃으며 학교에 갔다.")
        c.click("[data-form='gratitude'] button[type='submit']")
        page.wait_for_timeout(400)
        if page.locator(".gitem").count() >= 1:
            ok(f"[{tag}] 감사 일기 저장")
        else:
            bad(f"[{tag}] 감사 일기 저장 실패")
        c.shot("14-plan-gratitude")

        # ── 찬양
        goto(page, "#/praise", 700)
        c.flush("찬양")
        c.overflow("찬양")
        c.shot("15-praise")
        n = page.locator(".hymn").count()
        if n >= 10:
            ok(f"[{tag}] 찬양 카드 {n}개")
        else:
            bad(f"[{tag}] 찬양 카드 부족 {n}")
        c.click("[data-act='praise-tag'][data-tag='성탄']")
        page.wait_for_timeout(300)
        if page.locator(".hymn").count() == 2:
            ok(f"[{tag}] 찬양 태그 필터")
        else:
            bad(f"[{tag}] 찬양 태그 필터 실패")
        c.shot("16-praise-filter")

        # ── 은혜나눔
        goto(page, "#/share", 600)
        c.flush("은혜나눔")
        c.overflow("은혜나눔")
        c.shot("17-share")
        if page.locator(".post").count() >= 10:
            ok(f"[{tag}] 은혜나눔 예시 글 {page.locator('.post').count()}개")
        else:
            bad(f"[{tag}] 은혜나눔 글 부족")
        c.click(".post")
        page.wait_for_timeout(450)
        c.shot("18-share-post")
        c.click("#sheet [data-act='vote'][data-kind='prayer']")
        page.wait_for_timeout(400)
        if "함께 기도해요" in page.locator("#sheet .vote-row").inner_text():
            ok(f"[{tag}] 기도 카운트 버튼")
        else:
            bad(f"[{tag}] 기도 버튼 없음")
        page.fill("#sheet textarea[name='body']", "함께 기도하고 있습니다.")
        c.click("#sheet [data-form='comment'] button[type='submit']")
        page.wait_for_timeout(450)
        if page.locator("#sheet .comment").count() >= 1:
            ok(f"[{tag}] 댓글 작성")
        else:
            bad(f"[{tag}] 댓글 작성 실패")

        # 신앙상담 글쓰기 → 말씀 위로 답글
        page.keyboard.press("Escape")
        page.wait_for_timeout(350)
        c.click("[data-act='post-new']")
        page.wait_for_timeout(350)
        page.fill("#npTitle", "아이 신앙교육이 어렵습니다")
        page.fill("#npBody", "아이들과 매일 말씀을 나누고 싶은데 자꾸 미루게 됩니다. 어떻게 시작하면 좋을까요?")
        c.shot("19-share-write")
        c.click("#sheet button[type='submit']")
        page.wait_for_timeout(700)
        if page.locator("#sheet .ai-reply").count() == 1:
            ok(f"[{tag}] 신앙상담 자동 말씀 답글")
        else:
            bad(f"[{tag}] 신앙상담 답글 없음")
        c.shot("20-share-ai-reply")
        c.overflow("신앙상담")
        c.flush("신앙상담")
        page.keyboard.press("Escape")
        page.wait_for_timeout(400)

        # ── 내 묵상
        goto(page, "#/me", 500)
        c.flush("내묵상")
        c.overflow("내묵상")
        c.shot("21-me")
        c.click("[data-act='go'][data-go='#/me/bookmarks']")
        page.wait_for_timeout(350)
        c.shot("22-me-bookmarks")
        if page.locator(".bm-item").count() >= 1:
            ok(f"[{tag}] 북마크 목록")
        else:
            bad(f"[{tag}] 북마크 목록 비어 있음")
        goto(page, "#/me/notes", 400)
        c.shot("23-me-notes")
        if page.locator(".memo-item").count() >= 1:
            ok(f"[{tag}] 묵상 메모 목록")
        else:
            bad(f"[{tag}] 묵상 메모 목록 비어 있음")
        goto(page, "#/me/highlights", 400)
        c.shot("24-me-highlights")

        # 글씨 크기
        goto(page, "#/me", 400)
        c.click("[data-act='font-up']")
        c.click("[data-act='font-up']")
        page.wait_for_timeout(300)
        fs = page.evaluate("()=>document.documentElement.dataset.fs")
        if fs == "4":
            ok(f"[{tag}] 아주 큰 글씨 모드")
        else:
            bad(f"[{tag}] 글씨 크기 변경 실패 {fs}")
        c.shot("25-me-largefont")
        c.overflow("큰글씨")
        goto(page, "#/bible/psa/23", 700)
        c.overflow("큰글씨-성경")
        c.flush("큰글씨-성경")
        c.shot("26-bible-largefont")
        page.evaluate("()=>{localStorage.setItem('smd.v1', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('smd.v1')),{fs:2})))}")
        goto(page, "#/me", 300)

        # 퀴즈
        goto(page, "#/quiz", 400)
        c.shot("27-quiz-start")
        c.click("[data-act='quiz-start']")
        page.wait_for_timeout(500)
        first_q = page.locator(".quiz-q").inner_text()
        c.click("[data-act='quiz-answer'][data-i='0']")
        page.wait_for_timeout(300)
        if page.locator(".quiz-exp").count() == 1:
            ok(f"[{tag}] 퀴즈 정답 해설")
        else:
            bad(f"[{tag}] 퀴즈 해설 없음")
        c.shot("28-quiz-question")
        for i in range(10):
            if page.locator("[data-act='quiz-next']").count():
                c.click("[data-act='quiz-next']")
                page.wait_for_timeout(200)
                if page.locator("[data-act='quiz-answer']").count():
                    page.locator("[data-act='quiz-answer']").first.click()
                    page.wait_for_timeout(150)
        page.wait_for_timeout(400)
        c.shot("29-quiz-result")
        if page.locator(".quiz-score").count() == 1:
            ok(f"[{tag}] 퀴즈 결과 화면")
        else:
            bad(f"[{tag}] 퀴즈 결과 화면 없음")

        # 말씀카드
        goto(page, "#/card?b=psa&c=23&v=1-3", 900)
        c.flush("말씀카드")
        c.overflow("말씀카드")
        c.shot("30-card")
        nonblank = page.evaluate("""()=>{const c=document.getElementById('cardCanvas');
          const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          let n=0; for(let i=0;i<d.length;i+=4000){ if(d[i]<250||d[i+1]<250||d[i+2]<250) n++; }
          return n; }""")
        if nonblank > 20:
            ok(f"[{tag}] 말씀카드 캔버스 렌더")
        else:
            bad(f"[{tag}] 말씀카드 캔버스 비어 있음")
        c.click("[data-act='card-bg'][data-i='4']")
        page.wait_for_timeout(300)
        c.shot("31-card-night")
        with page.expect_download(timeout=8000) as dl:
            page.click("[data-act='card-save']")
        d = dl.value
        if d and d.suggested_filename.endswith(".png"):
            ok(f"[{tag}] 말씀카드 PNG 저장 ({d.suggested_filename})")
            d.save_as(os.path.join(SHOT, f"{tag}-card-download.png"))
        else:
            bad(f"[{tag}] 카드 다운로드 실패")

        # 백업
        goto(page, "#/me/backup", 400)
        c.shot("32-backup")
        with page.expect_download(timeout=8000) as dl2:
            page.click("[data-act='backup-download']")
        d2 = dl2.value
        ok(f"[{tag}] 백업 파일 {d2.suggested_filename}")

        # 앱 정보 / 개인정보
        goto(page, "#/me/about", 400)
        c.shot("33-about")
        r = page.request.get(BASE + "privacy.html")
        if r.ok:
            ok(f"[{tag}] privacy.html 200")
        else:
            bad(f"[{tag}] privacy.html {r.status}")

        c.flush("마지막")
        b.close()

def desktop_run():
    tag, vw, vh = "pc1280", 1280, 800
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": vw, "height": vh}, locale="ko-KR", accept_downloads=True)
        page = ctx.new_page()
        c = Checker(page, tag)
        for name, h in [("01-home", "#/home"), ("02-bible", "#/bible/psa/23"), ("03-bible-note", "#/bible/rom/8"),
                        ("04-plan", "#/plan"), ("05-praise", "#/praise"), ("06-share", "#/share"),
                        ("07-me", "#/me"), ("08-quiz", "#/quiz"), ("09-card", "#/card?b=jhn&c=3&v=16")]:
            goto(page, h, 700)
            c.overflow(name)
            c.flush(name)
            c.shot(name)
            # 좌측 내비 표시 확인
            if name == "01-home":
                nav = page.evaluate("""()=>{const t=document.querySelector('.tabbar'); const r=t.getBoundingClientRect();
                  const s=getComputedStyle(t); return {left:Math.round(r.left), w:Math.round(r.width), dir:s.flexDirection};}""")
                if nav["left"] == 0 and nav["dir"] == "column":
                    ok(f"[{tag}] 좌측 세로 내비게이션")
                else:
                    bad(f"[{tag}] 내비 레이아웃 이상 {nav}")
        c.flush("마지막")
        b.close()

if __name__ == "__main__":
    try:
        mobile_run("m390x844", 390, 844)
        mobile_run("m390x700", 390, 700)
        desktop_run()
    except Exception as e:
        bad(f"테스트 중단: {type(e).__name__}: {str(e)[:300]}")
    print("\n".join(LOG))
    print("\n==== 문제", len(PROBLEMS), "건 ====")
    for p_ in PROBLEMS:
        print("-", p_)
    sys.exit(1 if PROBLEMS else 0)
