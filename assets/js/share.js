/* ─────────────────────────────────────────────────────────────
   공유 카드 공용 모듈 (2026-12-27 · v4 · 66588 공유 시트) — 빛든말씀 · 삼둥3합 · 삼둥올백 '같은 결'
   · 시트 모양: 위 '공유' 제목 · 가로 1줄 원형 아이콘(카카오톡 · 메시지 · X · 페이스북 · WhatsApp · 인스타)
     · 구분선 · 아래 목록(링크 복사 · 사진으로 보내기 · 사진 저장 · extras)
   · [카카오톡] → 이미지 + 문구 + [버튼] 이 있는 카카오톡 피드 카드
     버튼(말씀카드 만들기 · 레시피 보러가기 · 공부하러 가기)을 누르면 앱의 해당 화면이 바로 열립니다.
   · [메시지] → 문자 앱(sms:) · [X] · [페이스북] · [WhatsApp] → 각 SNS 공유 주소 · [인스타] → 휴대폰 공유창
   · [사진으로 보내기] → 휴대폰 OS 공유창(카톡·문자·인스타·메일)에 사진 파일로 보내기
   · [링크 복사] · [이미지 저장]
   카카오디벨로퍼스 앱 '빛든강 3대 앱'(ID 1708826) · JavaScript 키(공개용 클라이언트 키)
   · Web 도메인 https://g898598-cyber.github.io 등록(2026-12-24) — 세 앱이 같은 키 하나를 씁니다.
   사용: BDShare.open({ title, sub, accent, card:{title,description,link,buttonTitle,imageUrl}, getFile, ... })
   ── v3 (2026-12-24) ──
   ① [카카오톡으로 보내기] 버튼을 카카오톡 공식 노란색(#FEE500 · 글자 #191919 · 말풍선 SVG)으로 개편.
   ② Android WebView(Capacitor 앱)에서 카톡 공유를 누르면 카카오톡이 아니라 엉뚱한 앱(제로페이)이 열리던 버그 수정 —
      WebView 안에서는 SDK 의 intent:// 대신 카카오톡이 직접 받는 kakaolink://send?… 스킴으로 보낸다(아래 주석).
   ── v4 (2026-12-27) ──
   ① 66588 스타일 시트: 가로 1줄 원형 SNS 아이콘 + 아래 액션 목록(링크 복사 · 사진으로 보내기 · 저장).
   ② 카톡 지연 대폭 단축 — 시트를 여는 순간 백그라운드에서
      (a) 그림을 최대 800px·JPEG 0.86 으로 줄여(수 MB → 수십 KB) 카카오에 미리 올려 두고(uploadImage),
      (b) Android 는 카카오 템플릿(template_msg)까지 미리 받아 둔다(kapi template/default).
      → [카카오톡] 탭 시 네트워크 대기 없이 바로 카카오톡 공유창을 연다(아직이면 아이콘에 스피너 '여는 중…').
   ───────────────────────────────────────────────────────────── */
(function () {
  var KAKAO_JS_KEY = '5b03585d5c1bb37b7a7ab53d1195fc7f';
  var SDK_URL = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.8/kakao.min.js';
  var sdkPromise = null;
  /* 카카오톡 말풍선(공식 로고 실루엣) */
  var KAKAO_BUBBLE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3.2C6.9 3.2 2.8 6.44 2.8 10.44c0 2.44 1.6 4.59 4.09 5.94-.17.64-.64 2.36-.74 2.73-.12.45.17.44.36.32.15-.1 2.36-1.6 3.32-2.25.69.1 1.4.16 2.17.16 5.1 0 9.2-3.24 9.2-6.9S17.1 3.2 12 3.2z"/></svg>';
  /* 공유하기(점 3개 연결) — 앱의 [공유하기] 버튼이 같이 쓰는 아이콘 */
  var SHARE_ICON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.35 10.7l7.3-4.4M8.35 13.3l7.3 4.4"/></svg>';
  /* v4 · 66588 공유 시트 — 가로 원형 아이콘(브랜드 색은 CSS) */
  var ICON_KAKAO_TALK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#3C1E1E" d="M12 4.3c-4.63 0-8.4 2.96-8.4 6.6 0 2.28 1.5 4.29 3.8 5.55-.16.62-.62 2.29-.71 2.64-.12.43.16.42.35.31.15-.09 2.3-1.56 3.24-2.2.56.08 1.14.12 1.72.12 4.63 0 8.4-2.96 8.4-6.6S16.63 4.3 12 4.3z"/><text x="12" y="12.7" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="5.1" font-weight="800" fill="#FEE500">TALK</text></svg>';
  var ICON_SMS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M12 4.2c-4.5 0-8.2 2.9-8.2 6.5 0 2.1 1.3 3.95 3.3 5.14L6.4 19.4c-.07.3.25.53.52.38l3.35-1.9c.55.07 1.16.1 1.73.1 4.5 0 8.2-2.9 8.2-6.5S16.5 4.2 12 4.2z"/><circle cx="8.4" cy="10.7" r="1.05" fill="#2F7CF6"/><circle cx="12" cy="10.7" r="1.05" fill="#2F7CF6"/><circle cx="15.6" cy="10.7" r="1.05" fill="#2F7CF6"/></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M17.75 3.5h3.07l-6.71 7.67L22 20.5h-6.18l-4.84-6.33L5.44 20.5H2.36l7.18-8.2L2 3.5h6.34l4.37 5.78L17.75 3.5zm-1.08 15.3h1.7L7.4 5.1H5.58l11.09 13.7z"/></svg>';
  var ICON_FB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M16.67 15.47l.53-3.47h-3.33V9.75c0-.95.47-1.87 1.96-1.87h1.51V5.0s-1.37-.24-2.69-.24c-2.74 0-4.53 1.66-4.53 4.67v2.57H7.08v3.47h3.05v8.13a12.1 12.1 0 003.75 0v-8.13h2.79z"/></svg>';
  var ICON_WA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0012.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.22 8.22 0 012.41 5.82c0 4.54-3.7 8.23-8.24 8.23-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.19 8.19 0 01-1.26-4.38c.01-4.54 3.7-8.23 8.25-8.23M8.53 7.33c-.16 0-.43.06-.66.31-.22.25-.87.86-.87 2.07 0 1.22.89 2.39 1 2.56.14.17 1.76 2.67 4.25 3.73.59.27 1.05.42 1.41.53.59.19 1.13.16 1.56.1.48-.07 1.46-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.07-.1-.23-.16-.48-.27-.25-.14-1.47-.74-1.69-.82-.23-.08-.37-.12-.56.12-.16.25-.64.81-.78.97-.15.17-.29.19-.53.07-.26-.13-1.06-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.12-.24-.01-.39.11-.5.11-.11.27-.29.37-.44.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.11-.56-1.35-.77-1.84-.2-.48-.4-.42-.56-.43-.14 0-.3-.01-.47-.01z"/></svg>';
  var ICON_IG = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#fff" stroke-width="1.9"><rect x="4.4" y="4.4" width="15.2" height="15.2" rx="4.5"/><circle cx="12" cy="12" r="3.5"/><circle cx="16.4" cy="7.6" r="1.05" fill="#fff" stroke="none"/></svg>';
  /* 목록 행 아이콘 */
  var ROW_COPY_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><rect x="9" y="8.5" width="10.5" height="12" rx="2.4"/><path d="M15.5 8.5V6.8c0-1.3-1.1-2.3-2.4-2.3H6.4C5.1 4.5 4 5.5 4 6.8v8.4c0 1.3 1.1 2.3 2.4 2.3h2.6"/></svg>';
  var ROW_SEND_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15.2V4.4"/><path d="M8.3 8L12 4.4 15.7 8"/><path d="M5 13.6v4.6c0 1 .8 1.8 1.8 1.8h10.4c1 0 1.8-.8 1.8-1.8v-4.6"/></svg>';
  var ROW_SAVE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.4v10.8"/><path d="M8.3 11.6L12 15.2l3.7-3.6"/><path d="M5 15.6v2.6c0 1 .8 1.8 1.8 1.8h10.4c1 0 1.8-.8 1.8-1.8v-2.6"/></svg>';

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

  /* ── Android WebView(Capacitor)에서 카카오톡 공유가 엉뚱한 앱(제로페이 등)으로 열리던 문제 (2026-12-24)
     · 카카오 JS SDK 2.7.8 은 Android WebView 에서 top.location.href = 'intent://send?…;scheme=kakaolink;…;end;' 를 실행한다.
     · 그런데 Capacitor 6 의 Bridge.launchIntent(Uri) 는 intent:// URI 를 Intent.parseUri 로 해석하지 않고
       new Intent(ACTION_VIEW, Uri.parse("intent://…")) 를 그대로 startActivity 한다.
       → 안드로이드는 이 URI 의 scheme 인 'intent' 를 처리한다고 등록된 다른 앱(대표님 폰에서는 제로페이)을 연다.
     · 그래서 WebView 안에서는 SDK 대신 카카오톡이 직접 받는 'kakaolink://send?…' 스킴으로 보낸다.
       Capacitor 가 scheme=kakaolink 인 ACTION_VIEW 를 그대로 넘기고 → 안드로이드가 카카오톡을 연다.
     · 질의문자열(appkey·appver·linkver·extras·template_json·template_args·template_id)은 SDK 와 같은 값으로 만든다
       (SDK 와 똑같이 kapi.kakao.com/v2/api/kakaolink/talk/template/default 로 검증/변환한 template_msg 를 쓴다).
     · v4(2026-12-27): 같은 템플릿을 시트를 여는 순간 미리 받아 두어, 탭하면 이 스킴으로 바로 연다. */
  function isAndroid() {
    return /Android/i.test(navigator.userAgent || '');
  }
  function isIOS() {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  }
  function isAndroidWebView() {
    var ua = navigator.userAgent || '';
    if (!/Android/i.test(ua)) return false;
    if (/KAKAOTALK/i.test(ua)) return false;      /* 카톡 인앱 브라우저는 SDK 기본 경로 그대로 */
    return /;\s*wv\)/i.test(ua) || !!window.Capacitor || typeof window.SMDNative !== 'undefined' || typeof window.AndroidTTS !== 'undefined';
  }
  /* Android 크롬·카톡 인앱 브라우저 — SDK(2.7.8)가 intent://send?… 를 top.location.href 로 여는 환경.
     v4 부터는 미리 받아 둔 템플릿으로 SDK 와 똑같이 intent://send?… 를 바로 연다(탭 즉시). */
  function canDirectIntent() {
    var ua = navigator.userAgent || '';
    if (!/Android/i.test(ua) || isAndroidWebView()) return false;
    return /Chrome\/\d+/i.test(ua) || /KAKAOTALK/i.test(ua);
  }
  function kaHeader() {
    var n = window.navigator || {};
    var lang = n.userLanguage || n.language || 'ko';
    var dev = String(n.platform || 'Linux aarch64').replace(/ /g, '_');
    return ['sdk/2.7.8', 'os/javascript', 'sdk_type/javascript', 'lang/' + lang, 'device/' + dev,
      'origin/' + encodeURIComponent(location.origin), 'app_key/' + KAKAO_JS_KEY].join(' ');
  }
  function kakaolinkQuery(sdk) {
    var o = {
      appkey: KAKAO_JS_KEY, appver: '1.0', linkver: '4.0',
      extras: { KA: kaHeader() },
      template_json: sdk.template_msg,
      template_args: sdk.template_args,
      template_id: sdk.template_id
    };
    return Object.keys(o).map(function (k) {
      var v = o[k];
      if (v === undefined || v === null) return '';
      var s = (typeof v === 'object') ? JSON.stringify(v) : String(v);
      return encodeURIComponent(k) + '=' + encodeURIComponent(s);
    }).filter(Boolean).join('&');
  }
  /* 2026-12-27 · 카카오 피드 카드 그림 비율 — imageWidth/imageHeight 를 안 넘기면 카카오가 400×400(1:1) 로
     가운데 크롭해서 사진 양옆 글자가 잘린다. 올린 사진의 실제 비율을 그대로 넘겨 '사진 그대로' 다 보이게 한다(최대 800). */
  function fitCardSize(w, h) {
    w = Number(w); h = Number(h);
    if (!(w > 0) || !(h > 0)) return null;
    var m = Math.max(w, h), s = m > 800 ? 800 / m : 1;
    return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
  }
  /* 비율 정보가 없을 때(예: 기본 og-share.png) 그림 주소에서 실제 크기를 잰다. */
  function measureImage(url) {
    return new Promise(function (resolve) {
      if (!url) return resolve(null);
      var im = new Image(), done = false;
      var fin = function (v) { if (!done) { done = true; resolve(v); } };
      im.onload = function () { fin(fitCardSize(im.naturalWidth, im.naturalHeight)); };
      im.onerror = function () { fin(null); };
      setTimeout(function () { fin(null); }, 1800);
      im.src = url;
    });
  }
  /* v4 · 카카오에 올릴 그림을 최대 800px·JPEG(0.86) 로 가볍게 줄인다(원본 비율 그대로).
     2160×1938 PNG(수 MB) → 800×718 JPEG(수십 KB). 흰 바탕을 깔아 투명 PNG 도 까맣게 되지 않게. */
  function shrinkImage(file, maxSide, q) {
    return new Promise(function (resolve) {
      var done = false;
      function fin(v) { if (!done) { done = true; resolve(v); } }
      function draw(src, w, h) {
        try {
          var m = Math.max(w, h), s = m > maxSide ? maxSide / m : 1;
          var cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
          var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
          if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(src, 0, 0, cw, ch);
          if (src && src.close) { try { src.close(); } catch (e) {} }
          var name = String(file.name || 'share').replace(/\.[^.]+$/, '') + '.jpg';
          if (cv.toBlob) cv.toBlob(function (b) { fin(b ? new File([b], name, { type: 'image/jpeg' }) : null); }, 'image/jpeg', q);
          else fin(null);
        } catch (e) { fin(null); }
      }
      function imageFallback() {
        var u = '';
        try { u = URL.createObjectURL(file); } catch (e) {}
        if (!u) return fin(null);
        var im = new Image();
        im.onload = function () { try { URL.revokeObjectURL(u); } catch (e) {} draw(im, im.naturalWidth, im.naturalHeight); };
        im.onerror = function () { try { URL.revokeObjectURL(u); } catch (e) {} fin(null); };
        im.src = u;
      }
      if (window.createImageBitmap) {
        createImageBitmap(file).then(function (bmp) { draw(bmp, bmp.width, bmp.height); }, imageFallback);
      } else imageFallback();
    });
  }
  /* 카카오 피드 카드 템플릿(웹 도메인 https 등록 확인된 링크) */
  function buildKakaoTpl(c, imageUrl, dim) {
    var L = { web_url: c.link, mobile_web_url: c.link };
    var B = { web_url: c.buttonLink || c.link, mobile_web_url: c.buttonLink || c.link };
    var tpl = {
      object_type: 'feed',
      content: {
        title: String(c.title || '').slice(0, 100),
        description: String(c.description || '').slice(0, 200),
        image_url: imageUrl,
        link: L
      },
      buttons: [{ title: String(c.buttonTitle || '앱 열기').slice(0, 14), link: B }]
    };
    if (dim) { tpl.content.image_width = dim.width; tpl.content.image_height = dim.height; }
    return tpl;
  }
  /* kapi 에서 카카오톡이 그대로 받는 template_msg 를 받아 온다(시트 열 때 미리·WebView 예전 그때 호출). */
  function fetchKakaoTemplate(c, imageUrl, dim) {
    var url = 'https://kapi.kakao.com/v2/api/kakaolink/talk/template/default?link_ver=4.0&template_object=' + encodeURIComponent(JSON.stringify(buildKakaoTpl(c, imageUrl, dim)));
    return fetch(url, {
      method: 'GET', cache: 'no-store',
      headers: { 'Authorization': 'KakaoAK ' + KAKAO_JS_KEY, 'KA': kaHeader() }
    }).then(function (r) { return r.json(); });
  }
  /* WebView 전용 — kakaolink://send?… 로 카카오톡 공유 열기(intent:// 우회). 카카오톡을 열면 true */
  function kakaoLinkWebView(c, imageUrl, dim) {
    return fetchKakaoTemplate(c, imageUrl, dim).then(function (v) {
      if (!v || !v.template_msg) return false;
      location.href = 'kakaolink://send?' + kakaolinkQuery(v);
      return true;
    }).catch(function () { return false; });
  }

  /* v4 · 시트를 여는 순간 백그라운드 프리로드 —
     getFile → 800px JPEG 으로 줄여 카카오 업로드 → (Android) 템플릿까지 받아 query 완성.
     결과: pre = { ready, url, dim, query, file, light, ms, error } */
  function makeKakaoPreload(c) {
    var pre = { ready: false, url: null, dim: null, query: null, file: null, light: null, error: null, started: Date.now() };
    pre.promise = initKakao().then(function (K) {
      return Promise.resolve().then(function () {
        return typeof c.getFile === 'function' ? c.getFile() : null;
      }).catch(function () { return null; }).then(function (file) {
        if (file) pre.file = file;
        if (!file || String(file.type || '').indexOf('image/') !== 0) return false;
        return shrinkImage(file, 800, 0.86).then(function (small) {
          if (!small) return false;
          pre.light = small;
          /* 2.7.x SDK: file 은 배열로 넘겨야 실제로 올라간다(단일 File 이면 빈 FormData → kapi 400 'there is nothing to upload') */
          return K.Share.uploadImage({ file: [small] }).then(function (res) {
            var o = res && res.infos && res.infos.original;
            if (o && o.url) { pre.url = o.url; pre.dim = fitCardSize(o.width, o.height); return true; }
            return false;
          });
        }).catch(function () { return false; });
      }).then(function (ok) {
        if (ok && pre.url) return;
        /* 업로드 실패·PDF 등 그림이 아니면 기본 공유 그림(card.imageUrl)으로 */
        pre.url = c.imageUrl || '';
        return measureImage(pre.url).then(function (d) { pre.dim = d || fitCardSize(c.imageWidth, c.imageHeight); });
      }).then(function () {
        if (!isAndroid()) return;   /* iOS·데스크톱은 SDK(sendDefault)가 그때 처리 */
        return fetchKakaoTemplate(c, pre.url, pre.dim).then(function (v) {
          if (v && v.template_msg) { pre.tplMsg = v.template_msg; pre.query = kakaolinkQuery(v); }
        }).catch(function () {});
      }).then(function () {
        pre.ready = true; pre.ms = Date.now() - pre.started; return pre;
      });
    }).catch(function (e) {
      pre.error = e;
      pre.url = pre.url || c.imageUrl || '';
      pre.dim = pre.dim || fitCardSize(c.imageWidth, c.imageHeight);
      pre.ready = true; pre.ms = Date.now() - pre.started; return pre;
    });
    return pre;
  }
  /* [카카오톡] 탭 → 프리로드된 값으로 바로 카카오톡 공유창 열기 (성공적으로 열면 true) */
  function launchKakao(c, pre) {
    var url = (pre && pre.url) || c.imageUrl || '';
    var dim = (pre && pre.dim) || fitCardSize(c.imageWidth, c.imageHeight);
    var q = pre && pre.query;
    if (isAndroidWebView()) {
      /* WebView: 미리 받아 둔 템플릿이 있으면 즉시 kakaolink://, 없으면 지금 받아서 연다 */
      if (q) { location.href = 'kakaolink://send?' + q; return Promise.resolve(true); }
      return kakaoLinkWebView(c, url, dim);
    }
    if (q && canDirectIntent()) {
      /* Android 크롬·카톡 인앱 브라우저: SDK 2.7.8 과 같은 intent://send?… 를 바로 연다(network 대기 0) */
      location.href = 'intent://send?' + q + '#Intent;scheme=kakaolink;launchFlags=0x14008000;package=com.kakao.talk;end;';
      return Promise.resolve(true);
    }
    return initKakao().then(function (K) {
      var L = { mobileWebUrl: c.link, webUrl: c.link };
      var B = { mobileWebUrl: c.buttonLink || c.link, webUrl: c.buttonLink || c.link };
      var content = {
        title: String(c.title || '').slice(0, 100),
        description: String(c.description || '').slice(0, 200),
        imageUrl: url,
        link: L
      };
      if (dim) { content.imageWidth = dim.width; content.imageHeight = dim.height; }
      K.Share.sendDefault({
        objectType: 'feed',
        content: content,
        buttons: [{ title: String(c.buttonTitle || '앱 열기').slice(0, 14), link: B }],
        installTalk: true
      });
      return true;
    }).catch(function () { return false; });
  }
  /* 카카오톡 피드 카드 보내기 — 성공적으로 카카오톡 공유창을 열면 true (프리로드 없이 바로 부르는 예전 경로) */
  function kakaoCard(c) {
    return makeKakaoPreload(c).promise.then(function (pre) { return launchKakao(c, pre); });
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
  function openUrl(url) {
    if (!url) return;
    var native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    var w = null;
    try { w = window.open(url, native ? '_system' : '_blank'); } catch (e) { w = null; }
    if (!w) location.href = url;
  }
  /* SNS 공유 문구 — photoText(없으면 카드 설명) + 앱 주소가 빠지지 않게 */
  function shareCopy(o) {
    var url = o.link || (o.card && o.card.link) || '';
    var text = o.photoText || (o.card && o.card.description) || '';
    text = String(text || '').replace(/\s+$/, '');
    if (url && text.indexOf(url) < 0) text = text ? text + '\n' + url : url;
    if (!text) text = url;
    var noUrl = url ? String(text).split(url).join('').replace(/\n{2,}$/, '').replace(/[\s·\-—]+$/, '') : text;
    if (noUrl.length > 900) noUrl = noUrl.slice(0, 899) + '…';
    if (text.length > 1200) text = text.slice(0, 1150) + '…\n' + url;
    return { url: url, text: text, noUrl: noUrl };
  }

  var CSS = [
    '.bds-ov{position:fixed;inset:0;z-index:99990;display:flex;align-items:flex-end;justify-content:center;font-family:inherit}',
    '.bds-bg{position:absolute;inset:0;background:rgba(20,16,12,.46)}',
    '.bds-sheet{position:relative;width:100%;max-width:520px;max-height:88vh;overflow:auto;background:#fff;border-radius:24px 24px 0 0;padding:10px 0 calc(14px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 34px rgba(0,0,0,.22);box-sizing:border-box;color:#1c1917;text-align:left}',
    '.bds-grab{width:42px;height:5px;border-radius:99px;background:#d9d4cd;margin:2px auto 12px}',
    '.bds-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 16px 0 22px}',
    '.bds-head h2{margin:0;font-size:1.18rem;font-weight:800;letter-spacing:-.02em;color:inherit}',
    '.bds-x{flex:0 0 auto;width:34px;height:34px;border:0;border-radius:50%;background:#f3f0eb;color:#6b645c;font-size:1rem;line-height:1;cursor:pointer}',
    '.bds-sub{margin:4px 22px 0;font-size:.8rem;color:#7a736b;line-height:1.5}',
    '.bds-icons{display:flex;justify-content:center;gap:2px;padding:10px 8px 12px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}',
    '.bds-icons::-webkit-scrollbar{display:none}',
    '.bds-ib{flex:1 1 0;min-width:54px;max-width:78px;display:flex;flex-direction:column;align-items:center;gap:7px;padding:4px 0;border:0;background:transparent;font-family:inherit;color:#1c1917;cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '.bds-c{position:relative;width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 7px rgba(0,0,0,.10);transition:transform .12s}',
    '.bds-ib:active .bds-c{transform:scale(.93)}',
    '.bds-c svg{display:block;width:29px;height:29px;fill:none;stroke:none;stroke-width:0}',
    '.bds-ig svg{stroke:#fff;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}',
    '.bds-lb{font-size:.68rem;font-weight:600;letter-spacing:-.01em;color:#403b35;white-space:nowrap}',
    '.bds-kakao{background:#FEE500}',
    '.bds-sms{background:#2F7CF6}',
    '.bds-x2{background:#0f1419}',
    '.bds-fb{background:#1877F2}',
    '.bds-wa{background:#25D366}',
    '.bds-ig{background:radial-gradient(circle at 30% 107%,#fdf497 0%,#fdf497 5%,#fd5949 45%,#d6249f 60%,#285AEB 90%)}',
    '.bds-ib.is-loading .bds-c svg{opacity:.25}',
    '.bds-ib.is-loading .bds-c::after{content:"";position:absolute;inset:0;border-radius:50%;border:3px solid rgba(25,25,25,.2);border-top-color:#191919;box-sizing:border-box;animation:bds-spin .75s linear infinite}',
    '@keyframes bds-spin{to{transform:rotate(360deg)}}',
    '.bds-sep{height:1px;background:#ece8e2;margin:0}',
    '.bds-list{display:flex;flex-direction:column;padding:6px 8px 0}',
    '.bds-opt{display:flex;align-items:center;gap:14px;width:100%;padding:9px 14px;border:0;border-radius:14px;background:transparent;text-align:left;font-family:inherit;color:#1c1917;cursor:pointer;text-decoration:none;box-sizing:border-box;-webkit-tap-highlight-color:transparent}',
    '.bds-opt:active{background:#f5f2ed}',
    '.bds-opt .bds-ric{flex:0 0 auto;width:42px;height:42px;border-radius:50%;background:#f1ede7;display:flex;align-items:center;justify-content:center;color:#3d3833;font-size:1.05rem}',
    '.bds-opt .bds-ric svg{display:block;width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}',
    '.bds-opt .bds-rtx{min-width:0;flex:1}',
    '.bds-opt b{display:block;font-size:.95rem;font-weight:700;letter-spacing:-.01em}',
    '.bds-opt i{display:block;font-style:normal;font-size:.72rem;color:#8a8279;line-height:1.4;margin-top:2px}',
    '.bds-foot{margin:10px 22px 0;font-size:.7rem;color:#8a8279;line-height:1.55}',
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
  function iconBtn(act, cls, svg, label) {
    return '<button type="button" class="bds-ib" data-bds="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' +
      '<span class="bds-c ' + cls + '" aria-hidden="true">' + svg + '</span>' +
      '<span class="bds-lb">' + esc(label) + '</span></button>';
  }
  function rowBtn(act, ic, label, sub) {
    return '<button type="button" class="bds-opt" data-bds="' + act + '">' +
      '<span class="bds-ric" aria-hidden="true">' + ic + '</span>' +
      '<span class="bds-rtx"><b>' + esc(label) + '</b>' + (sub ? '<i>' + esc(sub) + '</i>' : '') + '</span></button>';
  }

  var cur = null;       /* { o, el, prevOverflow, pushed, card, pre, busy } */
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

  function sharePhoto(o, knownFile) {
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
    var getF = function () {
      if (knownFile) return Promise.resolve(knownFile);
      if (typeof o.getFile !== 'function') return Promise.resolve(null);
      return Promise.resolve().then(o.getFile);
    };
    getF().then(function (file) {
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
      /* 2026-12-27 · smd-v2.7.70 — 이 history.back() 은 공유 시트만 닫는 것이라
         아래 화면(예: 게시글 시트)의 popstate 처리가 같이 움직이지 않도록 표시해 둔다 */
      try { window.__bdsPopping = true; } catch (e) {}
      try { history.back(); } catch (e) { try { window.__bdsPopping = false; } catch (e2) {} }
    }
  }

  /* [카카오톡] 탭 — 프리로드가 끝났으면 즉시, 아직이면 아이콘에 스피너를 켜고 기다렸다가 연다 */
  function tapKakao(ib) {
    if (!cur || cur.busy) return;
    var c = cur;
    var card = c.card;
    if (c.pre && c.pre.ready) {
      c.busy = true;
      close();
      sendKakaoOrToast(card, c.pre);
      return;
    }
    c.busy = true;
    if (ib) {
      ib.classList.add('is-loading');
      var lb = ib.querySelector('.bds-lb');
      if (lb) lb.textContent = '여는 중…';
    }
    var pre = c.pre || (c.pre = makeKakaoPreload(card));
    pre.promise.then(function (p) {
      if (cur !== c) return;       /* 기다리는 사이 시트를 닫았으면 열지 않는다 */
      close();
      sendKakaoOrToast(card, p);
    });
  }
  function sendKakaoOrToast(card, pre) {
    launchKakao(card, pre).then(function (ok) {
      if (!ok) {
        copyText(card.link || '').then(function (copied) {
          appToast(copied ? '카카오톡 공유를 열지 못했어요 · 링크를 복사했어요' : '카카오톡 공유를 열지 못했어요');
        });
      }
    }).catch(function () { appToast('카카오톡 공유를 열지 못했어요'); });
  }

  function open(o) {
    injectCss();
    if (cur) {
      var keep = cur; cur = null;
      try { keep.el.parentNode.removeChild(keep.el); } catch (e) {}
      document.body.style.overflow = keep.prevOverflow || '';
    }
    var btn = (o.card && o.card.buttonTitle) || '앱 열기';
    var hasFile = typeof o.getFile === 'function';
    var photoLabel = o.photoLabel || '사진으로 보내기';
    var photoSub = o.photoSub || '휴대폰 공유창(카톡·문자·인스타)에 사진으로 보내요';
    var saveText = o.saveLabel || (hasFile && o.fileKind === 'pdf' ? '파일 저장' : '이미지 저장');
    var extras = (o.extras || []).map(function (x, i) {
      return '<button type="button" class="bds-opt" data-bds="extra" data-i="' + i + '">' +
        '<span class="bds-ric" aria-hidden="true">' + x.emoji + '</span>' +
        '<span class="bds-rtx"><b>' + esc(x.label) + '</b>' + (x.sub ? '<i>' + esc(x.sub) + '</i>' : '') + '</span></button>';
    }).join('');
    var iconsHtml =
      iconBtn('kakao', 'bds-kakao', ICON_KAKAO_TALK, '카카오톡') +
      iconBtn('sms', 'bds-sms', ICON_SMS, '메시지') +
      iconBtn('x', 'bds-x2', ICON_X, 'X') +
      iconBtn('fb', 'bds-fb', ICON_FB, '페이스북') +
      iconBtn('wa', 'bds-wa', ICON_WA, 'WhatsApp') +
      iconBtn('ig', 'bds-ig', ICON_IG, '인스타');
    var el = document.createElement('div');
    el.className = 'bds-ov';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', o.title || '공유하기');
    el.innerHTML =
      '<div class="bds-bg" data-bds="close"></div>' +
      '<div class="bds-sheet">' +
        '<div class="bds-grab"></div>' +
        '<div class="bds-head"><h2>공유</h2>' +
          '<button type="button" class="bds-x" data-bds="close" aria-label="닫기">✕</button></div>' +
        (o.sub ? '<p class="bds-sub">' + esc(o.sub) + '</p>' : '') +
        '<div class="bds-icons" role="group" aria-label="SNS로 보내기">' + iconsHtml + '</div>' +
        '<div class="bds-sep"></div>' +
        '<div class="bds-list">' +
          rowBtn('link', ROW_COPY_SVG, '링크 복사', '앱 주소를 복사해요') +
          rowBtn('photo', ROW_SEND_SVG, photoLabel, photoSub) +
          (hasFile || o.canSave ? rowBtn('save', ROW_SAVE_SVG, saveText, o.saveSub || '사진첩·다운로드에 저장해요') : '') +
          extras +
        '</div>' +
        '<p class="bds-foot">카톡 카드의 [' + esc(btn) + '] 버튼을 누르면 앱의 해당 화면이 바로 열려요.</p>' +
      '</div>';

    var prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    var card = o.card ? {
      title: o.card.title, description: o.card.description, imageUrl: o.card.imageUrl,
      link: o.card.link || o.link, buttonLink: o.card.buttonLink, buttonTitle: o.card.buttonTitle || btn,
      imageWidth: o.card.imageWidth, imageHeight: o.card.imageHeight, getFile: o.getFile
    } : { title: o.title || '', description: o.sub || '', imageUrl: '', link: o.link || '', buttonTitle: btn, getFile: o.getFile };
    var c = cur = { o: o, el: el, prevOverflow: prevOverflow, pushed: false, card: card, pre: null, busy: false };
    el.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-bds]') : null;
      if (!t) return;
      var act = t.getAttribute('data-bds');
      if (act === 'close') { close(); return; }
      if (act === 'kakao') { tapKakao(t); return; }
      if (act === 'sms') {
        var cp = shareCopy(o); close();
        location.href = 'sms:' + (isIOS() ? '&' : '?') + 'body=' + encodeURIComponent(cp.text);
        return;
      }
      if (act === 'x') {
        var cx = shareCopy(o); close();
        openUrl('https://twitter.com/intent/tweet?text=' + encodeURIComponent(cx.noUrl) + (cx.url ? '&url=' + encodeURIComponent(cx.url) : ''));
        return;
      }
      if (act === 'fb') {
        var cf = shareCopy(o); close();
        openUrl('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(cf.url || cf.text));
        return;
      }
      if (act === 'wa') {
        var cw = shareCopy(o); close();
        openUrl('https://wa.me/?text=' + encodeURIComponent(cw.text));
        return;
      }
      if (act === 'ig') {
        var known = c.pre ? c.pre.file : null;
        close(); sharePhoto(o, known); return;
      }
      if (act === 'photo') { close(); sharePhoto(o, c.pre ? c.pre.file : null); return; }
      if (act === 'link') {
        close();
        copyText(o.card.link || o.link || '').then(function (ok) { appToast(ok ? '링크를 복사했어요' : '복사하지 못했어요'); });
        return;
      }
      if (act === 'save') {
        var knownSave = c.pre ? c.pre.file : null;
        var runSave = knownSave ? Promise.resolve(knownSave)
          : (typeof o.getFile === 'function' ? Promise.resolve().then(o.getFile).then(function (f) { return f; }) : Promise.resolve(null));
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
    /* v4 · 시트를 여는 순간 백그라운드 프리로드 시작 — [카카오톡] 누를 때 기다리지 않게 */
    c.pre = makeKakaoPreload(card);
    if (typeof o.onOpen === 'function') { try { o.onOpen(); } catch (e) {} }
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
    isOpen: function () { return !!cur; },
    isAndroidWebView: isAndroidWebView,
    iconKakao: KAKAO_BUBBLE_SVG,
    iconShare: SHARE_ICON_SVG
  };
})();
