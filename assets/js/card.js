/* 빛든말씀 — 말씀카드 캔버스 렌더 (1080×1350)
   붓글씨 캘리그라피 + POP 포인트 컬러 + 한지·수채화 + 붉은 낙관 */
window.SMD_CARD_BGS = [
  { name: '한지 크림', css: 'linear-gradient(160deg,#FFFCF4,#F4EAD5)', a: '#FFFCF4', b: '#F4EAD5', ink: '#23221F', sub: '#8A7255', accent: '#C92735', accent2: '#397D43', seal: '#B5342C', sealInk: '#FBF1DF', decor: 0.42, dark: false },
  { name: '새벽 하늘', css: 'linear-gradient(160deg,#F4FAFF,#DCECF5)', a: '#F4FAFF', b: '#DCECF5', ink: '#253746', sub: '#5E7484', accent: '#C3444D', accent2: '#347A8D', seal: '#B54A44', sealInk: '#FBF6EC', decor: 0.34, dark: false },
  { name: '연두 들판', css: 'linear-gradient(160deg,#FAFCEF,#E3EED1)', a: '#FAFCEF', b: '#E3EED1', ink: '#28382B', sub: '#5E6E52', accent: '#B63835', accent2: '#427C38', seal: '#AF4638', sealInk: '#FAF4E4', decor: 0.38, dark: false },
  { name: '분홍 노을', css: 'linear-gradient(160deg,#FFF9F7,#F3DBDF)', a: '#FFF9F7', b: '#F3DBDF', ink: '#382B30', sub: '#7E6068', accent: '#B82F50', accent2: '#527B5B', seal: '#B03350', sealInk: '#FDF3F0', decor: 0.36, dark: false },
  { name: '고요한 밤', css: 'linear-gradient(160deg,#233247,#111B2B)', a: '#233247', b: '#111B2B', ink: '#F8F3E7', sub: '#C3B99F', accent: '#FF9C8C', accent2: '#D9C584', seal: '#C0483C', sealInk: '#FBEFDC', decor: 0.24, dark: true },
  { name: '린넨', css: 'linear-gradient(160deg,#FAF8F2,#E9E4DA)', a: '#FAF8F2', b: '#E9E4DA', ink: '#302D29', sub: '#7A6E60', accent: '#B83232', accent2: '#647B48', seal: '#A93B34', sealInk: '#FBF6EC', decor: 0.30, dark: false }
];

(() => {
  const F_BRUSH = 'BitdeunBrush';
  const F_PEN = 'BitdeunPen';
  const F_JUA = 'BitdeunJua';
  const IMG = {};
  let assetPromise = null;

  // 강조 단어 — 긴 어구를 먼저 본다(짧은 말이 그 안에서 먼저 잡히지 않게)
  const KEYWORDS = [
    '하나님의 사랑', '주님의 사랑', '영원한 생명', '평안을 주', '기쁨과 평안',
    '사랑', '은혜', '소망', '평안', '믿음', '구원', '목자', '기쁨', '감사',
    '위로', '치유', '생명', '빛', '영생', '축복', '자비', '은총', '진리',
    '자유', '쉼', '능력', '주의 사랑', '하나님', '예수'
  ];

  function loadImg(src) {
    return new Promise(res => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = src;
    });
  }

  /* 폰트·그림이 준비되면 resolve — app.js가 이걸 기다렸다 그린다 */
  window.SMD_cardAssets = function () {
    if (assetPromise) return assetPromise;
    const base = 'assets/images/card/';
    assetPromise = Promise.all([
      loadImg(base + 'deco-spray.png'),
      loadImg(base + 'deco-sprig.png'),
      loadImg(base + 'deco-heart.png'),
      loadImg(base + 'deco-cross.png'),
      loadImg(base + 'paper.jpg')
    ]).then(([spray, sprig, heart, cross, paper]) => {
      IMG.spray = spray; IMG.sprig = sprig; IMG.heart = heart; IMG.cross = cross; IMG.paper = paper;
      if (document.fonts && document.fonts.load) {
        const jobs = [];
        try {
          jobs.push(document.fonts.load(`64px "${F_BRUSH}"`, '사랑'));
          jobs.push(document.fonts.load(`64px "${F_BRUSH}"`, '하나님'));
          jobs.push(document.fonts.load(`40px "${F_PEN}"`, '오늘의 말씀'));
          jobs.push(document.fonts.load(`32px "${F_JUA}"`, '빛든말씀'));
        } catch (e) { /* 구형 브라우저 */ }
        return Promise.all(jobs).catch(() => undefined);
      }
      return undefined;
    });
    return assetPromise;
  };

  function shade(c1, c2, t) {
    const p = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const a = p(c1), b = p(c2);
    const m = a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return '#' + m.map(v => v.toString(16).padStart(2, '0')).join('');
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* 본문에서 절 번호·각주 같은 작은 숫자를 완전히 걷어낸다 */
  function cleanVerse(t) {
    return String(t || '')
      .replace(/[\u00B9\u00B2\u00B3\u2070-\u209F\u02D8-\u02DD\u0300-\u036F]/g, '')
      .replace(/\[[^\]]{0,4}\]/g, '')
      .replace(/\([0-9]{1,3}[:：][0-9]{1,3}(?:-[0-9]{1,3})?\)/g, '')
      .replace(/\(?[0-9]{1,3}절에 포함되어 있음\)?/g, '')
      .replace(/^\s*[0-9]{1,3}[.)]?\s+/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /* 강조 구간 표시(최대 2곳, 서로 떨어지게) */
  function markEmphasis(text) {
    const spans = [];
    for (const kw of KEYWORDS) {
      if (spans.length >= 2) break;
      let idx = text.indexOf(kw);
      while (idx >= 0) {
        const clash = spans.some(s => idx < s.end && idx + kw.length > s.start);
        const near = spans.some(s => Math.abs(s.start - idx) < 9);
        if (!clash && !near) {
          spans.push({ start: idx, end: idx + kw.length, which: spans.length ? 2 : 1 });
          break;
        }
        idx = text.indexOf(kw, idx + 1);
      }
    }
    return spans;
  }

  function runs(text, spans) {
    const out = [];
    for (let i = 0; i < text.length; i++) {
      let em = 0;
      for (const s of spans) if (i >= s.start && i < s.end) em = s.which;
      out.push({ ch: text[i], em });
    }
    return out;
  }

  function makeMeasure(ctx, size, emScale, track) {
    return function (r) {
      const s = r.em ? size * emScale : size;
      ctx.font = `${s}px "${F_BRUSH}","Nanum Pen Script",serif`;
      return ctx.measureText(r.ch).width + track * size;
    };
  }

  function wrap(ctx, rs, size, maxW, emScale, track) {
    const meas = makeMeasure(ctx, size, emScale, track);
    const lines = [];
    let cur = [];
    let curW = 0;
    let lastSpace = -1;
    const push = () => { lines.push(cur); cur = []; curW = 0; lastSpace = -1; };
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      const w = meas(r);
      if (curW + w > maxW && cur.length) {
        if (lastSpace >= 0) {
          const rest = cur.slice(lastSpace + 1);
          lines.push(cur.slice(0, lastSpace));
          cur = rest;
          curW = rest.reduce((a, x) => a + meas(x), 0);
          lastSpace = -1;
        } else {
          push();
        }
        if (r.ch === ' ') continue;
      }
      cur.push(r);
      curW += w;
      if (r.ch === ' ') lastSpace = cur.length - 1;
    }
    if (cur.length) lines.push(cur);
    // 줄 끝 공백 제거
    return lines.map(l => {
      while (l.length && l[l.length - 1].ch === ' ') l.pop();
      return l;
    });
  }

  function drawLine(ctx, line, size, emScale, track, cx, baseY, bg) {
    const meas = makeMeasure(ctx, size, emScale, track);
    const widths = line.map(meas);
    const total = widths.reduce((a, b) => a + b, 0);
    let x = cx - total / 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (let i = 0; i < line.length; i++) {
      const r = line[i];
      const s = r.em ? size * emScale : size;
      ctx.font = `${s}px "${F_BRUSH}","Nanum Pen Script",serif`;
      const col = r.em === 1 ? bg.accent : r.em === 2 ? bg.accent2 : bg.ink;
      ctx.fillStyle = col;
      ctx.fillText(r.ch, x, baseY);
      if (r.em) {
        // POP 강조는 붓으로 한 번 더 눌러 쓴 듯 조금 두껍게
        ctx.strokeStyle = col;
        ctx.lineWidth = size * 0.022;
        ctx.lineJoin = 'round';
        ctx.strokeText(r.ch, x, baseY);
      }
      x += widths[i];
    }
  }

  function drawTitle(ctx, W, bg) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = bg.dark ? bg.sub : shade(bg.sub, bg.ink, 0.35);
    const size = 50;
    ctx.font = `${size}px "${F_PEN}","BitdeunBrush",serif`;
    const label = '오늘의 말씀';
    const track = size * 0.14;
    let total = 0;
    for (const ch of label) total += ctx.measureText(ch).width + track;
    total -= track;
    let x = W / 2 - total / 2;
    ctx.textAlign = 'left';
    for (const ch of label) {
      ctx.fillText(ch, x, 160);
      x += ctx.measureText(ch).width + track;
    }
    // 붓으로 스친 듯한 짧은 선
    ctx.strokeStyle = bg.sub;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 34, 188);
    ctx.quadraticCurveTo(W / 2, 192, W / 2 + 34, 186);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawSeal(ctx, x, y, s, bg, seed) {
    ctx.save();
    ctx.translate(x + s / 2, y + s / 2);
    ctx.rotate(-4 * Math.PI / 180);
    ctx.translate(-s / 2, -s / 2);
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = bg.seal;
    roundRect(ctx, 0, 0, s, s, s * 0.07);
    ctx.fill();
    // 인주가 덜 찍힌 느낌
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = bg.sealInk;
    let r = seed;
    const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 14; i++) {
      const rr = rnd() * s * 0.05 + 1;
      ctx.beginPath();
      ctx.arc(rnd() * s, rnd() * s, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    // 테두리
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = bg.sealInk;
    ctx.lineWidth = s * 0.035;
    roundRect(ctx, s * 0.1, s * 0.1, s * 0.8, s * 0.8, s * 0.03);
    ctx.stroke();
    // 낙관 글씨 2×2
    ctx.globalAlpha = 0.97;
    ctx.fillStyle = bg.sealInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fs = s * 0.30;
    ctx.font = `${fs}px "${F_JUA}","${F_BRUSH}",serif`;
    const chars = ['빛', '든', '말', '씀'];
    for (let i = 0; i < 4; i++) {
      const cx = s * (0.29 + (i % 2) * 0.42);
      const cy = s * (0.30 + Math.floor(i / 2) * 0.40);
      ctx.fillText(chars[i], cx, cy);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  window.SMD_drawCard = function (canvas, opt) {
    const W = canvas.width, H = canvas.height;
    const ctx = canvas.getContext('2d');
    const bg = opt.bg || window.SMD_CARD_BGS[0];
    ctx.clearRect(0, 0, W, H);

    /* 배경 — 한지의 색 번짐 */
    const g = ctx.createLinearGradient(W * 0.1, 0, W * 0.86, H);
    g.addColorStop(0, bg.a);
    g.addColorStop(0.42, bg.a);
    g.addColorStop(0.78, bg.b);
    g.addColorStop(1, bg.b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    /* 위쪽 따뜻한 빛 */
    const rg = ctx.createRadialGradient(W * 0.22, H * 0.02, 10, W * 0.22, H * 0.02, W * 0.85);
    rg.addColorStop(0, bg.dark ? 'rgba(255,236,196,0.14)' : 'rgba(255,248,228,0.85)');
    rg.addColorStop(1, bg.dark ? 'rgba(255,236,196,0)' : 'rgba(255,248,228,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);

    /* 한지 질감 */
    if (IMG.paper) {
      ctx.save();
      ctx.globalCompositeOperation = bg.dark ? 'soft-light' : 'multiply';
      ctx.globalAlpha = bg.dark ? 0.42 : 0.4;
      ctx.drawImage(IMG.paper, 0, 0, W, H);
      ctx.restore();
    }

    /* 수채화 장식 */
    const A = bg.decor;
    if (IMG.spray) {
      const sw = 470, sh = sw * IMG.spray.height / IMG.spray.width;
      ctx.save();
      ctx.globalAlpha = A * (bg.dark ? 0.75 : 1);
      ctx.drawImage(IMG.spray, -86, H - sh + 34, sw, sh);
      ctx.restore();
    }
    if (IMG.sprig) {
      const sw = 300, sh = sw * IMG.sprig.height / IMG.sprig.width;
      ctx.save();
      ctx.globalAlpha = A * (bg.dark ? 0.8 : 0.95);
      ctx.drawImage(IMG.sprig, W - sw + 44, -46, sw, sh);
      ctx.restore();
    }
    if (IMG.cross) {
      const cw = 62, chh = cw * IMG.cross.height / IMG.cross.width;
      ctx.save();
      ctx.globalAlpha = A * 1.35;
      ctx.drawImage(IMG.cross, W - 128, 1018, cw, chh);
      ctx.restore();
    }
    if (IMG.heart) {
      const hw = 46, hh = hw * IMG.heart.height / IMG.heart.width;
      ctx.save();
      ctx.globalAlpha = A * 1.15;
      ctx.drawImage(IMG.heart, 96, 236, hw, hh);
      ctx.restore();
    }

    drawTitle(ctx, W, bg);

    /* 본문 */
    let verses = (opt.verses || []).map(v => cleanVerse(v.t)).filter(Boolean);
    if (!verses.length) verses = (opt.verses || []).map(v => String(v.t || '').trim()).filter(Boolean);
    const text = verses.join(' ');
    const spans = markEmphasis(text);
    const rs = runs(text, spans);
    const maxW = W - 200;
    const top = 252, bottom = 1058;
    const regionH = bottom - top;
    const emScale = 1.14;
    const track = -0.012;

    let size = 108, lines = [];
    for (; size >= 52; size -= 2) {
      lines = wrap(ctx, rs, size, maxW, emScale, track);
      const lh = size * 1.4;
      if (lines.length * lh <= regionH && lines.every(l => l.length > 0)) break;
    }
    const lh = size * 1.4;
    const totalH = lines.length * lh;
    let y = top + Math.max(0, (regionH - totalH) / 2) + size * 0.86;
    const jitter = [0, 4, -5, 3, -3, 5, -2];
    lines.forEach((line, i) => {
      drawLine(ctx, line, size, emScale, track, W / 2 + jitter[i % jitter.length] * (size / 108), y, bg);
      y += lh;
    });

    /* 출처 */
    const src = opt.ref || '';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = bg.sub;
    const ss = 40;
    ctx.font = `${ss}px "${F_PEN}","${F_BRUSH}",serif`;
    const sTrack = ss * 0.06;
    let sw2 = 0;
    for (const ch of src) sw2 += ctx.measureText(ch).width + sTrack;
    sw2 -= sTrack;
    let sx = W / 2 - sw2 / 2;
    for (const ch of src) {
      ctx.fillText(ch, sx, 1150);
      sx += ctx.measureText(ch).width + sTrack;
    }
    // 좌우 짧은 획
    ctx.strokeStyle = bg.sub;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - sw2 / 2 - 30, 1140); ctx.lineTo(W / 2 - sw2 / 2 - 12, 1140);
    ctx.moveTo(W / 2 + sw2 / 2 + 12, 1140); ctx.lineTo(W / 2 + sw2 / 2 + 30, 1140);
    ctx.stroke();
    ctx.globalAlpha = 1;

    /* 브랜드 */
    ctx.textAlign = 'center';
    ctx.fillStyle = bg.sub;
    ctx.globalAlpha = 0.9;
    ctx.font = `27px "${F_PEN}","${F_BRUSH}",serif`;
    ctx.fillText('빛든말씀 · 말씀과 기도의 집', W / 2, 1288);
    ctx.globalAlpha = 1;

    /* 붉은 낙관 */
    drawSeal(ctx, W - 170, H - 226, 116, bg, 17);

    /* 가장자리 여백 정리(사방 살짝 어둡게) */
    const vg = ctx.createRadialGradient(W / 2, H / 2, W * 0.34, W / 2, H / 2, W * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, bg.dark ? 'rgba(0,0,0,0.3)' : 'rgba(120,90,50,0.03)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  };
})();
