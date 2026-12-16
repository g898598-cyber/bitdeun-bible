"""배경 1~5번 픽셀 회귀 확인 — 저장소의 HEAD 사본과 작업 트리를 각각 렌더해
   배경 0~4번 캔버스 픽셀이 완전히 같은지 지문(FNV 해시)으로 비교한다."""
import http.server, socketserver, threading, functools, os, json, sys, subprocess, tempfile, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")
from playwright.sync_api import sync_playwright

socketserver.TCPServer.allow_reuse_address = True

def serve(d):
    httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=d))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd.server_address[1]

HEAD = tempfile.mkdtemp(prefix="head-")
subprocess.run(f"git -C {ROOT} archive HEAD | tar -x -C {HEAD}", shell=True, check=True)

FP = """() => {
  const cv = document.getElementById('cardCanvas');
  const d = cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;
  let h = 2166136261;
  for (let i=0;i<d.length;i+=4) { h = Math.imul(h ^ d[i], 16777619); h = Math.imul(h ^ d[i+1], 16777619); h = Math.imul(h ^ d[i+2], 16777619); }
  return h >>> 0;
}"""

def render(port, bgs, start="psa:91:1-2"):
    b_, c_, v_ = start.split(":")
    out = {}
    with sync_playwright() as p:
        br = p.chromium.launch()
        ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True)
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(f"http://127.0.0.1:{port}/#/card?b={b_}&c={c_}&v={v_}", wait_until="networkidle")
        page.wait_for_function("() => window.__cardMetrics && window.__cardMetrics.key", timeout=25000)
        page.wait_for_timeout(1000)
        for i in bgs:
            page.click(f'[data-act="card-bg"][data-i="{i}"]')
            page.wait_for_timeout(700)
            out[i] = page.evaluate(FP)
        br.close()
    return out, errs

a, ea = render(serve(HEAD), [0, 1, 2, 3, 4])
b, eb = render(serve(ROOT), [0, 1, 2, 3, 4])
print(json.dumps({"head": a, "work": b, "same": [k for k in a if a[k] == b.get(k)],
                  "diff": [k for k in a if a[k] != b.get(k)], "errs_head": ea, "errs_work": eb}, ensure_ascii=False, indent=1))
shutil.rmtree(HEAD, ignore_errors=True)
