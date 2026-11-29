import http.server, socketserver, threading, functools, os, sys, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
class Q(handler.func if hasattr(handler,'func') else object):
    pass
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
port = httpd.server_address[1]
base = f"http://127.0.0.1:{port}/"

from playwright.sync_api import sync_playwright

SHOT = os.path.join(ROOT, "screenshots")
os.makedirs(SHOT, exist_ok=True)
errors = []

def check_overflow(page, label):
    r = page.evaluate("""() => {
      const d=document.documentElement, b=document.body;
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
    return r

def run(viewport, tag):
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport=viewport, device_scale_factor=2, is_mobile=viewport["width"] < 500,
                            has_touch=viewport["width"] < 500, locale="ko-KR")
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(f"[{tag}] console.{m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"[{tag}] pageerror: {e}"))
        page.on("requestfailed", lambda r: errors.append(f"[{tag}] requestfailed: {r.url} {r.failure}"))
        page.goto(base + "#/home", wait_until="networkidle")
        page.wait_for_timeout(900)
        page.screenshot(path=os.path.join(SHOT, f"{tag}-01-home.png"), full_page=False)
        check_overflow(page, tag + " home")
        # 성경
        page.goto(base + "#/bible/psa/23", wait_until="networkidle")
        page.wait_for_timeout(700)
        page.screenshot(path=os.path.join(SHOT, f"{tag}-02-bible.png"))
        check_overflow(page, tag + " bible")
        b.close()

run({"width": 390, "height": 700}, "m390")
run({"width": 1280, "height": 800}, "pc1280")
print(json.dumps(errors, ensure_ascii=False, indent=1))
print("OK" if not errors else "ERRORS")
