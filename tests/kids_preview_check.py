# -*- coding: utf-8 -*-
"""빛든말씀 도서관 어린이도서(성경 이야기 1~12권) 맛보기 화면 자동 점검 (2026-12-22).

- #/library?cat=kids 카드 12장이 앱 안의 맛보기 화면(#/library/kids/<vol>)으로 열리는지
- 맛보기 화면에 표지·제목·성경 구절·줄거리·한 줄 메시지·등장인물이 있는지
- 맨 아래 버튼 1개가 각 권의 리틀리 URL(news.js의 url)로 새 창 연결되는지
- 판매 압박 문구(특가·할인·지금 사세요·구매)가 없는지
- 콘솔 오류 0건 · 가로 넘침 0건
"""
import http.server, socketserver, threading, functools, os, sys, json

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

SHOT = os.environ.get("KIDS_SHOT_DIR", os.path.join(ROOT, "screenshots"))
os.makedirs(SHOT, exist_ok=True)

errors = []
checks = []

BANNED = ["특가", "할인", "지금 사세요", "구매", "세일", "할인가", "한정"]

def check_overflow(page, label):
    r = page.evaluate("""() => {
      const d=document.documentElement;
      const over=[];
      document.querySelectorAll('body *').forEach(el=>{
        const r=el.getBoundingClientRect();
        if(r.width>0 && (r.right > window.innerWidth+1.5 || r.left < -1.5)) {
          const s=getComputedStyle(el);
          if(s.position==='fixed') return;
          over.push(el.tagName+'.'+(el.className||'')+' ['+Math.round(r.left)+','+Math.round(r.right)+']');
        }
      });
      return {docW:d.scrollWidth, winW:window.innerWidth, over:over.slice(0,8)};
    }""")
    if r["docW"] > r["winW"] + 1:
        errors.append(f"[{label}] 가로 넘침 docW={r['docW']} winW={r['winW']} {r['over']}")

def run(viewport, tag):
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport=viewport, device_scale_factor=2, is_mobile=viewport["width"] < 500,
                            has_touch=viewport["width"] < 500, locale="ko-KR")
        page = ctx.new_page()
        page.add_init_script("try{sessionStorage.setItem('smd.welcome.done','1')}catch(e){}")
        page.on("console", lambda m: errors.append(f"[{tag}] console.{m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"[{tag}] pageerror: {e}"))
        page.on("requestfailed", lambda r: errors.append(f"[{tag}] requestfailed: {r.url} {r.failure.get('errorText') if r.failure else ''}"))

        page.goto(base + "#/library?cat=kids", wait_until="networkidle")
        page.wait_for_timeout(800)
        cards = page.locator(".kid-card")
        if cards.count() != 12:
            errors.append(f"[{tag}] 아이 카드 {cards.count()}장 (기대 12장)")
        else:
            checks.append(f"[{tag}] 어린이도서 카드 12장 확인")
        # 카드가 앱 안 링크/버튼인지 (외부로 바로 나가는 a 태그가 아님)
        externals = page.evaluate("() => Array.from(document.querySelectorAll('.kids-shelf a[href]')).length")
        if externals:
            errors.append(f"[{tag}] kids-shelf 안에 외부로 바로 나가는 a 태그 {externals}개")
        page.screenshot(path=os.path.join(SHOT, f"kids-shelf-{tag}.png"))
        check_overflow(page, tag + " shelf")

        books = page.evaluate("() => (window.SMD_PUBLISH_BOOKS||[]).map(b=>({vol:b.vol,title:b.title,url:b.url}))")
        if len(books) != 12:
            errors.append(f"[{tag}] SMD_PUBLISH_BOOKS {len(books)}권")
        for bk in sorted(books, key=lambda x: x["vol"]):
            vol = bk["vol"]
            page.goto(base + "#/library?cat=kids", wait_until="networkidle")
            page.wait_for_timeout(200)
            page.locator(f'.kid-card[data-go="#/library/kids/{vol}"]').first.click()
            page.wait_for_timeout(350)
            if not page.url.endswith(f"#/library/kids/{vol}"):
                errors.append(f"[{tag}] {vol}권 클릭 후 hash={page.url!r} (기대 #/library/kids/{vol})")
                continue
            info = page.evaluate("""() => {
              const v = document.querySelector('#view');
              const cta = document.querySelectorAll('.kid-pv-cta a, .kid-pv-cta button');
              const a = document.querySelector('.kid-pv-btn');
              return {
                h1: (document.querySelector('.kid-pv-info h1')||{}).textContent||'',
                ref: (document.querySelector('.kid-pv-ref')||{}).textContent||'',
                syn: (document.querySelector('.kid-pv-syn p')||{}).textContent||'',
                msg: (document.querySelector('.kid-pv-msg p')||{}).textContent||'',
                chars: (document.querySelector('.kid-pv-chars p')||{}).textContent||'',
                cover: (document.querySelector('.kid-pv-cv img')||{}).getAttribute ? document.querySelector('.kid-pv-cv img').getAttribute('src') : '',
                coverOk: (()=>{const i=document.querySelector('.kid-pv-cv img'); return !!(i && i.complete && i.naturalWidth>0);})(),
                ctaCount: cta.length,
                aHref: a ? a.getAttribute('href') : null,
                aTarget: a ? a.getAttribute('target') : null,
                aRel: a ? a.getAttribute('rel') : null,
                aText: a ? a.textContent.trim() : '',
                aTag: a ? a.tagName : '',
                text: v ? v.innerText : ''
              };
            }""")
            if info["h1"].strip() != bk["title"]:
                errors.append(f"[{tag}] {vol}권 제목 {info['h1']!r} != {bk['title']!r}")
            if not info["ref"].strip():
                errors.append(f"[{tag}] {vol}권 성경 구절 표기 없음")
            sentences = [s for s in info["syn"].replace("!", "!|").replace(".", ".|").replace("!", "!|").split("|") if s.strip()]
            # 마침표·느낌표 기준 문장 수 대략 확인
            import re as _re
            n_sent = len(_re.findall(r"[.!?](?=\s|$)", info["syn"]))
            if n_sent < 4 or n_sent > 7:
                errors.append(f"[{tag}] {vol}권 줄거리 문장 수 {n_sent} (기대 4~6)")
            if len(info["syn"]) < 180:
                errors.append(f"[{tag}] {vol}권 줄거리 분량 {len(info['syn'])}자 (너무 짧음)")
            if not info["msg"].strip() or not info["chars"].strip():
                errors.append(f"[{tag}] {vol}권 메시지/등장인물 비어 있음")
            if not info["coverOk"]:
                errors.append(f"[{tag}] {vol}권 표지 이미지 로드 실패")
            if info["ctaCount"] != 1:
                errors.append(f"[{tag}] {vol}권 맨 아래 버튼 {info['ctaCount']}개 (기대 1개)")
            if info["aTag"] != "A" or info["aHref"] != bk["url"]:
                errors.append(f"[{tag}] {vol}권 버튼 href {info['aHref']!r} != {bk['url']!r}")
            if info["aTarget"] != "_blank" or "noopener" not in (info["aRel"] or ""):
                errors.append(f"[{tag}] {vol}권 버튼 새 창 설정 {info['aTarget']!r} rel={info['aRel']!r}")
            if "전체 그림책 · 오디오북 만나보기" not in info["aText"]:
                errors.append(f"[{tag}] {vol}권 버튼 문구 {info['aText']!r}")
            for w in BANNED:
                if w in info["text"]:
                    errors.append(f"[{tag}] {vol}권 판매 압박 문구 '{w}' 발견")
            checks.append(f"[{tag}] {vol}권 OK — {info['h1'].strip()} · 문장 {n_sent} · {len(info['syn'])}자 · {info['aHref']}")
            if vol in (1, 10, 12) and tag == "m390":
                page.screenshot(path=os.path.join(SHOT, f"kids-preview-vol{vol}-{tag}.png"), full_page=True)
            if vol == 1:
                check_overflow(page, f"{tag} kids vol1")
                # 뒤로가기 → 도서관 어린이도서로 돌아오는지
                page.locator('.lib-dtopbar [data-act="back"]').first.click()
                page.wait_for_timeout(350)
                if "cat=kids" not in page.url:
                    errors.append(f"[{tag}] 뒤로가기 후 url={page.url!r}")
                else:
                    checks.append(f"[{tag}] 뒤로가기 → 도서관 어린이도서 복귀 OK")
        # 없는 권은 도서관 어린이도서로
        page.goto(base + "#/library/kids/99", wait_until="networkidle")
        page.wait_for_timeout(300)
        if "cat=kids" not in page.url:
            errors.append(f"[{tag}] 없는 권 이동 url={page.url!r}")
        b.close()

run({"width": 390, "height": 844}, "m390")
run({"width": 1280, "height": 800}, "pc1280")
print("\n".join(checks))
print(json.dumps(errors, ensure_ascii=False, indent=1))
print("OK" if not errors else "ERRORS")
sys.exit(0 if not errors else 1)
