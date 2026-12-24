/* ─────────────────────────────────────────────────────────────
   공유 카드 공용 모듈 (2026-12-24) — 빛든말씀 · 삼둥3합 · 삼둥올백 '같은 결'
   · [카카오톡으로 보내기] → 이미지 + 문구 + [버튼] 이 있는 카카오톡 피드 카드
     버튼(말씀카드 만들기 · 레시피 보러가기 · 공부하러 가기)을 누르면 앱의 해당 화면이 바로 열립니다.
   · [사진으로 보내기] → 휴대폰 OS 공유창(카톡·문자·인스타·메일)에 사진 파일로 보내기
   · [링크 복사] · [이미지 저장]
   카카오디벨로퍼스 앱 '빛든강 3대 앱'(ID 1708826) · JavaScript 키(공개용 클라이언트 키)
   · Web 도메인 https://g898598-cyber.github.io 등록(2026-12-24) — 세 앱이 같은 키 하나를 씁니다.
   사용: BDShare.open({ title, sub, accent, card:{title,description,link,buttonTitle,imageUrl}, getFile, ... })
   ───────────────────────────────────────────────────────────── */
(function () {
  var KAKAO_JS_KEY = '5b03585d5c1bb37b7a7ab53d1195fc7f';
  var SDK_URL = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.8/kakao.min.js';
  var sdkPromise = null;

  function loadSdk() {
    if (window.Kakao && window.Kakao.Share) return Promise.resolve(window.Kakao);
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = SDK_URL; s.async = true;
      s.onload = function () {
        try {
          if (window.Kakao && !window.Kakao.isInitialized()) window.Kakao.init(KAKAO_JS_KEY);
          resolve(window.Kakao);
        } catch (e) { sdkPromise = null; reject(e); }
      };
      s.onerror = function () { sdkPromise = null; reject(new Error('kakao sdk load')); };
      document.head.appendChild(s);
    });
    return sdkPromise;
  }
  function initKakao() {
    return loadSdk().then(function (K) {
      if (K && !K.isInitialized()) K.init(KAKAO_JS_KEY);
      return K;
    });
  }

  /* 카카오톡 피드 카드 보내기 — 성공적으로 카카오톡 공유창을 열면 true */
  function kakaoCard(c) {
    return initKakao().then(function (K) {
      var link = c.link;
      var L = { mobileWebUrl: link, webUrl: link };
      function send(imageUrl) {
        var tpl = {
          objectType: 'feed',
          content: {
            title: String(c.title || '').slice(0, 100),
            description: String(c.description || '').slice(0, 200),
            imageUrl: imageUrl,
            link: L
          },
          buttons: [{ title: String(c.buttonTitle || '앱 열기').slice(0, 14), link: L }]
        };
        K.Share.sendDefault(tpl);
        return true;
      }
      if (typeof c.getFile === 'function') {
        return Promise.resolve().then(c.getFile).then(function (file) {
          if (!file) return send(c.imageUrl);
          /* 사진만 카카오에 올려 카드 그림으로 쓴다(PDF 등 다른 파일은 기본 공유 이미지로) */
          if (String(file.type || '').indexOf('image/') !== 0) return send(c.imageUrl);
          /* 2.7.x SDK: file 은 배열로 넘겨야 실제로 올라간다(단일 File 이면 빈 FormData → kapi 400 'there is nothing to upload') */
          return K.Share.uploadImage({ file: [file] }).then(function (res) {
            var url = res && res.infos && res.infos.original && res.infos.original.url;
            return send(url || c.imageUrl);
          });
        }).catch(function () { return send(c.imageUrl); });
      }
      return send(c.imageUrl);
    }).catch(function () { return false; });
  }

  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return false; });
    }
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return Promise.resolve(ok);
    } catch (e) { return Promise.resolve(false); }
  }

  var CSS = [
    '.bds-ov{position:fixed;inset:0;z-index:99990;display:flex;align-items:flex-end;justify-content:center;font-family:inherit}',
    '.bds-bg{position:absolute;inset:0;background:rgba(20,16,12,.46)}',
    '.bds-sheet{position:relative;width:100%;max-width:520px;max-height:88vh;overflow:auto;background:#fff;border-radius:22px 22px 0 0;padding:10px 16px calc(16px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 34px rgba(0,0,0,.22);box-sizing:border-box;color:#1c1917;text-align:left}',
    '.bds-grab{width:42px;height:5px;border-radius:99px;background:#d9d4cd;margin:2px auto 10px}',
    '.bds-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 2px 2px}',
    '.bds-head h2{margin:0;font-size:1.06rem;font-weight:800;letter-spacing:-.02em;color:inherit}',
    '.bds-x{flex:0 0 auto;width:34px;height:34px;border:0;border-radius:50%;background:#f3f0eb;color:#6b645c;font-size:1rem;line-height:1;cursor:pointer}',
    '.bds-sub{margin:4px 2px 12px;font-size:.8rem;color:#7a736b;line-height:1.5}',
    '.bds-main{display:flex;align-items:center;gap:12px;width:100%;padding:15px 14px;border:0;border-radius:16px;color:#fff;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 6px 16px rgba(0,0,0,.12)}',
    '.bds-main .bds-ic{flex:0 0 auto;width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.22);display:flex;align-items:center;justify-content:center;font-size:1.25rem}',
    '.bds-tx{display:flex;flex-direction:column;gap:3px;min-width:0}',
    '.bds-tx b{font-size:1rem;font-weight:800;letter-spacing:-.01em}',
    '.bds-tx i{font-style:normal;font-size:.74rem;line-height:1.45;opacity:.92;word-break:keep-all}',
    '.bds-list{display:flex;flex-direction:column;gap:8px;margin-top:12px}',
    '.bds-opt{display:flex;align-items:center;gap:11px;width:100%;padding:12px 13px;border:1px solid #ece8e2;border-radius:14px;background:#fcfbf9;text-align:left;font-family:inherit;color:#1c1917;cursor:pointer;text-decoration:none;box-sizing:border-box;-webkit-tap-highlight-color:transparent}',
    '.bds-opt .bds-ic{flex:0 0 auto;width:36px;height:36px;border-radius:50%;background:#f3efe8;display:flex;align-items:center;justify-content:center;font-size:1.02rem}',
    '.bds-opt b{display:block;font-size:.9rem;font-weight:800;letter-spacing:-.01em}',
    '.bds-opt i{display:block;font-style:normal;font-size:.7rem;color:#8a8279;line-height:1.4}',
    '.bds-foot{margin:12px 2px 0;font-size:.7rem;color:#8a8279;line-height:1.55}',
    '.bds-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:99999;max-width:86vw;padding:10px 16px;border-radius:99px;background:rgba(28,25,23,.92);color:#fff;font-size:.82rem;line-height:1.45;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.25)}'
  ].join('');
  function injectCss() {
    if (document.getElementById('bds-css')) return;
    var st = document.createElement('style');
    st.id = 'bds-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  var cur = null;       /* { o, el, prevOverflow, pushed } */
  var popBound = false;

  function appToast(msg) {
    if (cur && typeof cur.o.toast === 'function') { try { cur.o.toast(msg); return; } catch (e) {} }
    if (typeof window.toast === 'function') { try { window.toast(msg); return; } catch (e) {} }
    if (window.OL && typeof window.OL.toast === 'function') { try { window.OL.toast(msg); return; } catch (e) {} }
    var t = document.getElementById('bds-toast');
    if (!t) { t = document.createElement('div'); t.id = 'bds-toast'; t.className = 'bds-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, 2400);
  }

  function sharePhoto(o) {
    if (typeof o.onPhoto === 'function') { try { if (o.onPhoto() !== false) return; } catch (e) {} }
    var title = o.photoTitle || o.title || document.title;
    var text = o.photoText || '';
    function textShare() {
      if (navigator.share) {
        try { navigator.share({ title: title, text: text, url: o.link || undefined }).catch(function () {}); return; } catch (e) {}
      }
      copyText((text ? text + '\n\n' : '') + (o.link || '')).then(function (ok) {
        appToast(ok ? '링크를 복사했어요 · 붙여넣어 보내 보세요' : '공유를 지원하지 않는 기기예요');
      });
    }
    if (typeof o.getFile !== 'function') { textShare(); return; }
    Promise.resolve().then(o.getFile).then(function (file) {
      if (!file) { textShare(); return; }
      var canFile = false;
      try { canFile = !!(navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))); } catch (e) { canFile = false; }
      if (canFile) {
        try {
          navigator.share({ files: [file], title: title, text: text }).catch(function (err) {
            if (err && err.name === 'AbortError') return;
            textShare();
          });
          return;
        } catch (e) {}
      }
      /* 파일 공유를 지원하지 않으면 저장으로 대체 */
      o._file = file;
      saveFile(o, file);
      textShare();
    }).catch(function () { textShare(); });
  }

  function saveFile(o, file) {
    if (!file) return;
    if (typeof o.onSave === 'function') {
      try { if (o.onSave(file) !== false) return; } catch (e) {}
    }
    try {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name || (o.saveName || '공유-이미지.png');
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      appToast('이미지를 저장했어요');
    } catch (e) { appToast('저장하지 못했어요'); }
  }

  function close() {
    if (!cur) return;
    var c = cur; cur = null;
    try { c.el.parentNode.removeChild(c.el); } catch (e) {}
    document.body.style.overflow = c.prevOverflow || '';
    if (c.pushed) {
      c.skipPop = true;
      try { history.back(); } catch (e) {}
    }
  }

  function open(o) {
    injectCss();
    if (cur) { var keep = cur; cur = null; try { keep.el.parentNode.removeChild(keep.el); } catch (e) {} document.body.style.overflow = keep.prevOverflow || ''; }
    var accent = o.accent || '#2B5CE6';
    var btn = (o.card && o.card.buttonTitle) || '앱 열기';
    var hasFile = typeof o.getFile === 'function';
    var photoLabel = o.photoLabel || '사진으로 보내기';
    var photoSub = o.photoSub || '휴대폰 공유창(카톡·문자·인스타)에 사진으로 보내요';
    var extras = (o.extras || []).map(function (x, i) {
      return '<button type="button" class="bds-opt" data-bds="extra" data-i="' + i + '">' +
        '<span class="bds-ic" aria-hidden="true">' + x.emoji + '</span>' +
        '<span><b>' + esc(x.label) + '</b><i>' + esc(x.sub || '') + '</i></span></button>';
    }).join('');
    var el = document.createElement('div');
    el.className = 'bds-ov';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', o.title || '공유하기');
    el.innerHTML =
      '<div class="bds-bg" data-bds="close"></div>' +
      '<div class="bds-sheet">' +
        '<div class="bds-grab"></div>' +
        '<div class="bds-head"><h2>' + esc(o.title || '공유하기') + '</h2>' +
          '<button type="button" class="bds-x" data-bds="close" aria-label="닫기">✕</button></div>' +
        (o.sub ? '<p class="bds-sub">' + esc(o.sub) + '</p>' : '') +
        '<button type="button" class="bds-main" data-bds="kakao" style="background:' + accent + '">' +
          '<span class="bds-ic" aria-hidden="true">💬</span>' +
          '<span class="bds-tx"><b>카카오톡으로 보내기</b><i>사진·문구와 [' + esc(btn) + '] 버튼이 담긴 카톡 카드로 보내요</i></span>' +
        '</button>' +
        '<div class="bds-list">' +
          '<button type="button" class="bds-opt" data-bds="photo">' +
            '<span class="bds-ic" aria-hidden="true">📤</span>' +
            '<span><b>' + esc(photoLabel) + '</b><i>' + esc(photoSub) + '</i></span></button>' +
          '<button type="button" class="bds-opt" data-bds="link">' +
            '<span class="bds-ic" aria-hidden="true">🔗</span>' +
            '<span><b>링크 복사</b><i>앱 주소를 복사해요</i></span></button>' +
          (hasFile || o.canSave ? '<button type="button" class="bds-opt" data-bds="save">' +
            '<span class="bds-ic" aria-hidden="true">💾</span>' +
            '<span><b>' + esc(o.saveLabel || (hasFile && o.fileKind === 'pdf' ? '파일 저장' : '이미지 저장')) + '</b><i>' + esc(o.saveSub || '사진첩·다운로드에 저장해요') + '</i></span></button>' : '') +
          extras +
        '</div>' +
        '<p class="bds-foot">카톡 카드의 [' + esc(btn) + '] 버튼을 누르면 앱의 해당 화면이 바로 열려요.</p>' +
      '</div>';

    var prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    var c = cur = { o: o, el: el, prevOverflow: prevOverflow, pushed: false };
    el.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-bds]') : null;
      if (!t) return;
      var act = t.getAttribute('data-bds');
      if (act === 'close') { close(); return; }
      if (act === 'kakao') {
        close();
        kakaoCard({
          title: o.card.title, description: o.card.description, imageUrl: o.card.imageUrl,
          link: o.card.link || o.link, buttonTitle: o.card.buttonTitle || btn, getFile: o.getFile
        }).then(function (ok) {
          if (!ok) {
            copyText(o.card.link || o.link || '').then(function (copied) {
              appToast(copied ? '카카오톡 공유를 열지 못했어요 · 링크를 복사했어요' : '카카오톡 공유를 열지 못했어요');
            });
          }
        });
        return;
      }
      if (act === 'photo') { close(); sharePhoto(o); return; }
      if (act === 'link') {
        close();
        copyText(o.card.link || o.link || '').then(function (ok) { appToast(ok ? '링크를 복사했어요' : '복사하지 못했어요'); });
        return;
      }
      if (act === 'save') {
        var runSave = typeof o.getFile === 'function'
          ? Promise.resolve().then(o.getFile).then(function (f) { return f; })
          : Promise.resolve(null);
        runSave.then(function (f) {
          if (f) { o._file = f; close(); saveFile(o, f); }
          else appToast('저장할 이미지가 없어요');
        }).catch(function () { appToast('이미지를 만들지 못했어요'); });
        return;
      }
      if (act === 'extra') {
        var i = Number(t.getAttribute('data-i') || 0);
        var x = (o.extras || [])[i];
        if (x && typeof x.onClick === 'function') {
          if (x.keepOpen !== true) close();
          try { x.onClick(o); } catch (err) {}
        }
        return;
      }
    });
    document.body.appendChild(el);

    /* 뒤로가기: 한 번에 시트만 닫히도록 history 한 칸 + 앱 자체 뒤로가기 함수 감싸기 */
    try {
      history.pushState({ bdsheet: 1 }, '', location.hash);
      c.pushed = true;
      if (!popBound) { popBound = true; window.addEventListener('popstate', onPop); }
    } catch (e) { c.pushed = false; }
    ['SMDBack', 'S3Back', 'OLBack'].forEach(function (fn) {
      if (typeof window[fn] === 'function' && !window[fn].__bdsWrapped) {
        var orig = window[fn];
        var wrapped = function () { if (cur) { close(); return 'handled'; } return orig.apply(this, arguments); };
        wrapped.__bdsWrapped = true;
        window[fn] = wrapped;
      }
    });
    if (typeof o.onOpen === 'function') { try { o.onOpen(); } catch (e) {} }
    /* 카카오 SDK를 미리 받아 둬서 [카카오톡으로 보내기] 누를 때 지연이 없게 */
    try { initKakao(); } catch (e) {}
  }

  function onPop() {
    if (!cur) return;
    if (cur.skipPop) { cur.skipPop = false; return; }
    if (cur.pushed) { cur.pushed = false; }
    var c = cur; cur = null;
    try { c.el.parentNode.removeChild(c.el); } catch (e) {}
    document.body.style.overflow = c.prevOverflow || '';
  }

  window.BDShare = {
    kakaoCard: kakaoCard,
    open: open,
    close: close,
    preload: function () { try { initKakao(); } catch (e) {} },
    isOpen: function () { return !!cur; }
  };
})();
