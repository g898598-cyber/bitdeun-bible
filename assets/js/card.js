/* 빛든말씀 — 말씀카드 캔버스 렌더 (1080×1350)
   담백한 붓 손글씨 캘리그라피 + 여백 + 붉은 낙관 */
window.SMD_CARD_BGS = [
  { name: '한지 크림', css: 'linear-gradient(160deg,#FFFCF4,#F4EAD5)', tint: '#F6E7C8', tintA: 0.20, ink: '#20201D', sub: '#8A7255', accent: '#B04A38', seal: '#B5342C', decor: 0.55, dark: false },
  { name: '새벽 하늘', css: 'linear-gradient(160deg,#F4FAFF,#DCECF5)', tint: '#CFE4EF', tintA: 0.24, ink: '#202E38', sub: '#5E7484', accent: '#A8504A', decor: 0.45, dark: false },
  { name: '연두 들판', css: 'linear-gradient(160deg,#FAFCEF,#E3EED1)', tint: '#DDE9C6', tintA: 0.24, ink: '#24312A', sub: '#5E6E52', accent: '#A6483C', decor: 0.5, dark: false },
  { name: '분홍 노을', css: 'linear-gradient(160deg,#FFF9F7,#F3DBDF)', tint: '#F3D3D8', tintA: 0.22, ink: '#332A2E', sub: '#7E6068', accent: '#A63E55', decor: 0.45, dark: false },
  { name: '고요한 밤', css: 'linear-gradient(160deg,#2A3A50,#16212F)', tint: '#1B2739', tintA: 0.80, ink: '#F8F2E4', sub: '#C3B99F', accent: '#E8A497', decor: 0.28, dark: true },
  { name: '린넨', css: 'linear-gradient(160deg,#FAF8F2,#E9E4DA)', tint: '#EAE4D8', tintA: 0.18, ink: '#2C2A26', sub: '#7A6E60', accent: '#A5402F', decor: 0.42, dark: false }
];

(() => {
  const F_CALLI = 'BitdeunCalli';   // 동해 독도체(먹물 붓글씨) — 큰 핵심 어구
  const F_BRUSH = 'BitdeunBrush';   // 나눔손글씨 붓 — 본문·제목·출처
  const F_JUA = 'BitdeunJua';       // 주아 — 낙관 글자(도장 대체용)
  const EXACT_SEAL_DATA = 'data:image/webp;base64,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';
  const IMG = {};
  let assetPromise = null;

  /* ── 고정 난수(다시 그려도 글씨가 흔들리지 않게) ── */
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rngOf(seed) {
    let s = seed >>> 0;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }

  function loadImg(src) {
    return new Promise(res => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = src;
    });
  }

  /* ── 폰트 확실히 불러오기 ──
     모바일·인앱 브라우저는 캔버스를 먼저 그리면 웹폰트를 못 쓴 채 명조체로 굳는다.
     FontFace로 직접 받아 document.fonts에 넣고, load·ready·check 세 가지를 모두 통과한 뒤에 그린다. */
  const FONT_FILES = {
    [F_CALLI]: 'assets/fonts/EastSeaDokdo.woff2',
    [F_BRUSH]: 'assets/fonts/NanumBrushScript.woff2',
    [F_JUA]: 'assets/fonts/Jua.woff2'
  };
  const FONT_SAMPLE = '여호와는나의목자시니내가부족함이없으리로다빛든말씀';
  const fontState = {};
  window.__cardFonts = fontState;

  function fontReady(family, size) {
    try { return document.fonts.check(`400 ${size || 40}px "${family}"`, FONT_SAMPLE); } catch (e) { return false; }
  }
  async function ensureFont(family) {
    if (!document.fonts) return false;
    if (fontReady(family)) { fontState[family] = 'cached'; return true; }
    const url = FONT_FILES[family];
    if (url && document.fonts.add && window.FontFace) {
      try {
        const ff = new FontFace(family, `url("${url}") format("woff2")`);
        await ff.load();
        document.fonts.add(ff);
        fontState[family] = 'loaded';
      } catch (e) { fontState[family] = 'fontface-fail'; }
    }
    try { await document.fonts.load(`400 40px "${family}"`, FONT_SAMPLE); } catch (e) {}
    try { await document.fonts.ready; } catch (e) {}
    const ok = fontReady(family);
    if (ok && !fontState[family]) fontState[family] = 'ready';
    if (!ok) fontState[family] = 'missing';
    return ok;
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
      loadImg(base + 'paper.jpg'),
      loadImg(EXACT_SEAL_DATA)
    ]).then(async ([spray, sprig, heart, cross, paper, seal]) => {
      IMG.spray = spray; IMG.sprig = sprig; IMG.heart = heart; IMG.cross = cross; IMG.paper = paper; IMG.seal = seal;
      const res = await Promise.all([ensureFont(F_CALLI), ensureFont(F_BRUSH), ensureFont(F_JUA)]);
      fontState.all = res.join(',');
      if (!res[0] && !res[1]) { assetPromise = null; }   // 다음 시도 때 다시 받아 본다
      return res;
    });
    return assetPromise;
  };
  window.SMD_cardFontsOk = function () { return !!(fontReady(F_CALLI) && fontReady(F_BRUSH)); };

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

  /* ── 붓 손글씨로 한 줄 ──
     손으로 쓴 정도의 아주 작은 흔들림만 준다(과하면 지저분해진다). */
  function brushFont(size, weight, calli) {
    /* 동해독도체에 없는 드문 글자는 나눔손글씨 붓으로 자연스럽게 이어 그린다(명조체로 떨어지지 않게) */
    return `${weight || 400} ${size}px "${calli ? F_CALLI : F_BRUSH}","${F_BRUSH}","${F_JUA}",serif`;
  }

  function charWidth(ctx, ch, size, weight, track, calli) {
    ctx.font = brushFont(size, weight, calli);
    return ctx.measureText(ch).width + track * size;
  }

  function paintBrushLine(ctx, line, size, weight, cx, baseY, color, opt) {
    const o = opt || {};
    const track = o.track == null ? 0 : o.track;
    const rotAmp = o.rot == null ? 0.012 : o.rot;
    const scaleAmp = o.scale == null ? 0.022 : o.scale;
    const bobAmp = o.bob == null ? 0.008 : o.bob;
    const rng = rngOf(o.seed || 7);
    const widths = [];
    let total = 0;
    for (const ch of line) {
      const jit = o.wild ? (rng() - 0.5) * 2 * (size * 0.006) : 0;
      const w = charWidth(ctx, ch, size, weight, track, o.calli) + (ch === ' ' ? 0 : jit);
      widths.push(w); total += w;
    }
    let x = (o.align === 'left' ? cx : cx - total / 2);
    const startX = x;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const w = widths[i];
      if (ch !== ' ') {
        const r1 = rng(), r2 = rng(), r3 = rng(), r4 = rng(), r5 = rng();
        const rot = (r1 - 0.5) * 2 * rotAmp;
        const scX = 1 + (r2 - 0.5) * 2 * scaleAmp;
        const scY = 1 + (r3 - 0.5) * 2 * (scaleAmp * 1.35);
        const bob = (r4 - 0.5) * 2 * bobAmp * size;
        const col = (o.accentFrom != null && i >= o.accentFrom && i < o.accentTo) ? o.accent : color;
        ctx.save();
        ctx.translate(x + w / 2, baseY + bob);
        if (o.slant) ctx.transform(1, 0, o.slant + (r5 - 0.5) * 0.03, 1, 0, 0);
        ctx.rotate(rot);
        ctx.scale(scX, scY);
        ctx.fillStyle = col;
        ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
        ctx.fillText(ch, -w / 2, 0);
        if (o.wild) {
          // 붓이 눌린 자리 — 가로로 살짝 더 그려 세로획을 두껍게(강약 근사)
          ctx.globalAlpha = 0.32 * (o.alpha == null ? 1 : o.alpha);
          ctx.fillText(ch, -w / 2 - size * 0.009, size * 0.002);
          ctx.fillText(ch, -w / 2 + size * 0.011, -size * 0.002);
          // 먹이 종이로 번진 가장자리
          try {
            ctx.filter = 'blur(1.1px)';
            ctx.globalAlpha = 0.16 * (o.alpha == null ? 1 : o.alpha);
            ctx.fillText(ch, -w / 2, 0);
            ctx.filter = 'none';
          } catch (e) { /* filter 미지원 */ }
        }
        ctx.restore();
      }
      x += w;
    }
    ctx.globalAlpha = 1;
    return { width: total, left: startX };
  }

  function wrapWords(ctx, text, size, weight, maxW, track, calli) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    let curW = 0;
    const wOf = s => {
      let t = 0;
      for (const ch of s) t += charWidth(ctx, ch, size, weight, track, calli);
      return t;
    };
    for (const word of words) {
      const spaceW = charWidth(ctx, ' ', size, weight, track, calli);
      const w = wOf(word);
      if (!cur) {
        if (w <= maxW) { cur = word; curW = w; continue; }
        let part = '';
        let partW = 0;
        for (const ch of word) {
          const cw = charWidth(ctx, ch, size, weight, track, calli);
          if (partW + cw > maxW && part) { lines.push(part); part = ''; partW = 0; }
          part += ch; partW += cw;
        }
        cur = part; curW = partW;
        continue;
      }
      if (curW + spaceW + w <= maxW) { cur += ' ' + word; curW += spaceW + w; }
      else { lines.push(cur); cur = word; curW = w; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawTitle(ctx, W, bg) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = bg.dark ? bg.sub : shade(bg.sub, bg.ink, 0.28);
    const size = 40;
    ctx.font = `400 ${size}px "${F_BRUSH}","${F_CALLI}",serif`;
    const label = '오늘의 말씀';
    const track = size * 0.18;
    let total = 0;
    for (const ch of label) total += ctx.measureText(ch).width + track;
    total -= track;
    let x = W / 2 - total / 2;
    ctx.textAlign = 'left';
    for (const ch of label) {
      ctx.fillText(ch, x, 150);
      x += ctx.measureText(ch).width + track;
    }
  }

  /* 표본처럼 작고 소박한 장식: 작은 하트 무리, 올리브색 손그림 선, 세로 직인 */
  function heartPath(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.28);
    ctx.bezierCurveTo(x - s * 0.72, y - s * 0.25, x - s * 0.58, y - s * 0.88, x, y - s * 0.40);
    ctx.bezierCurveTo(x + s * 0.58, y - s * 0.88, x + s * 0.72, y - s * 0.25, x, y + s * 0.28);
    ctx.closePath();
  }

  function drawHeartCluster(ctx, x, y, color, seed) {
    const rng = rngOf(seed || 17);
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.92;
    for (let i = 0; i < 42; i++) {
      const row = Math.floor(i / 7), col = i % 7;
      const px = x + (col - 3) * 17 + (rng() - 0.5) * 8;
      const py = y + row * 16 + (rng() - 0.5) * 8;
      const curve = Math.abs(col - 3) * 5 + Math.max(0, row - 3) * 3;
      heartPath(ctx, px, py + curve, 7 + rng() * 4);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawOliveRibbon(ctx, x1, y, x2) {
    ctx.save();
    ctx.strokeStyle = '#5C7A43';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.bezierCurveTo(x1 + 70, y + 20, x2 - 90, y - 16, x2, y - 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1 + 10, y + 2);
    ctx.bezierCurveTo(x1 - 18, y - 18, x1 - 26, y + 24, x1 + 3, y + 11);
    ctx.stroke();
    ctx.restore();
  }

  function drawSeal(ctx, x, y) {
    if (!IMG.seal) return;
    const w = 27, h = 66;
    const sx = IMG.seal.width * 0.12;
    const sy = IMG.seal.height * 0.07;
    const sw = IMG.seal.width * 0.76;
    const sh = IMG.seal.height * 0.82;
    ctx.save();
    ctx.globalAlpha = 0.96;
    ctx.drawImage(IMG.seal, sx, sy, sw, sh, x, y, w, h);
    ctx.restore();
  }

  /* ── 큰 글씨로 뽑을 핵심 어구 고르기 ──
     글자 수로 기계적으로 자르지 않는다. 절·구가 끝나는 자연스러운 자리에서 멈추고,
     그런 자리가 없을 때만 낱말 단위로 줄인다(낱말 중간은 절대 자르지 않는다). 나머지는 작은 본문이 된다. */
  const LEAD_FILLER = ['이와 같이 ', '그러므로 ', '그런즉 ', '그러나 ', '그 때에 ', '이러므로 '];
  /* 문장이 끝나는 자리 — 여기서 끊으면 그 자체로 한 문장이 된다 */
  const END_SENTENCE = ['하시니라', '하시리라', '하시리이다', '하시니이다', '하나이다', '이니이다', '이니라', '느니라', '니라',
    '하리로다', '하리라', '되리라', '으리로다', '으리라', '리로다', '자로다', '이로다', '하노라', '노라',
    '하였도다', '하셨도다', '하시도다', '도다', '로다', '옵소서', '하소서', '소서', '하리이다', '이라', '지라'];
  /* 절이 이어지는 자리 — 여기서 크게 끊어도 말이 어색하지 않다 */
  const END_CLAUSE = ['아니하며', '아니하고', '아니하니', '아니하매', '아니하되', '아니한즉', '아니하리라', '아니하시고', '아니하시며', '아니하시니',
    '하시고', '하시며', '하시니', '하시매', '하셨으니', '하므로', '으므로', '하였으니', '하였으나', '하였으며', '하였고', '하였더니',
    '하여도', '하여서', '하여', '이어도', '하사', '하시사', '시며', '시고', '시니', '시매', '하되', '시되', '이르시되', '이르되',
    '거든', '하거든', '하지만', '지마는', '으나', '으되', '든지', '도록', '므로', '까지', '부터', '하며', '으며', '하고', '되고', '이고', '하매', '하나', '거나', '는데', '니까', '면서', '다가'];
  /* 낱말 끝에 붙는 조사 — 여기서 끊으면 문장이 토막난다 */
  const END_PARTICLE = ['에서', '에게', '에게서', '께서', '으로', '부터', '까지', '보다', '처럼', '마다', '밖에', '이랑', '라고', '라는', '에는', '에도', '으로는', '으로도', '에서도', '이라도', '입니다',
    '을', '를', '은', '는', '이', '가', '의', '에', '도', '만', '와', '과', '로', '께', '게', '랑', '야'];
  /* 목록에 없는 낱말도 어미 모양으로 끊김 자리를 가린다 */
  const CLAUSE_FINAL_SYL = '니며고매면되어여아어해서사오요까나';

  /* 낱말이 문장 끝(2)·절 끝(1)·아무 데도 아님(0)인지 */
  function endTier(word) {
    const w = String(word || '');
    if (!w) return 0;
    const core = w.replace(/[.,;:!?·…"'”’)\]]+$/, '');
    if (!core) return 0;
    if (core !== w) return 2;                            // 마침표·쉼표로 끝난 말
    if (END_SENTENCE.some(e => core.endsWith(e))) return 2;
    if (END_CLAUSE.some(e => core.endsWith(e))) return 1;
    if (END_PARTICLE.some(e => core.endsWith(e))) return 0;
    const last = core[core.length - 1];
    if (last === '다') return 2;
    if (CLAUSE_FINAL_SYL.indexOf(last) >= 0) return 1;
    return 0;
  }

  function keyPhraseOf(text) {
    let t = String(text || '').trim();
    if (!t) return { key: '', rest: '' };
    for (const f of LEAD_FILLER) {
      if (t.startsWith(f) && t.length > f.length + 8) { t = t.slice(f.length).trim(); break; }
    }
    const words = t.split(/\s+/).filter(Boolean);
    const MIN = 8;         // 이보다 짧으면 큰 글씨가 허전하다
    const SOFT_MAX = 26;   // 첫 끊김 자리를 이 길이 안에서 찾는다
    const HARD_MAX = 60;   // 한 절이 길면 조금 넘어도 자연스러운 끝을 택한다
    let acc = 0, pick = -1, longPick = -1, wordCut = -1;
    for (let i = 0; i < words.length; i++) {
      acc += (i ? 1 : 0) + words[i].length;
      const tier = endTier(words[i]);
      if (tier > 0 && acc >= MIN && acc <= SOFT_MAX) { pick = i; break; }
      if (tier > 0 && acc > SOFT_MAX && acc <= HARD_MAX && longPick < 0) longPick = i;
      if (acc <= SOFT_MAX) wordCut = i;
      if (acc > HARD_MAX) break;
    }
    if (pick < 0) pick = longPick;
    if (pick < 0) pick = wordCut;
    if (pick < 0) {
      const k = t.slice(0, SOFT_MAX).trim();
      return { key: k, rest: t.slice(k.length).replace(/^[\s,·;:]+/, '').trim() };
    }
    let key = words.slice(0, pick + 1).join(' ').replace(/[,·;:]\s*$/, '').trim();
    let rest = words.slice(pick + 1).join(' ').replace(/^[\s,·;:]+/, '').trim();
    return { key, rest };
  }

  /* 말씀 전체에서 그림의 중심이 될 핵심 낱말 하나만 고른다. */
  const KEYWORD_PRIORITY = [
    '예수 그리스도', '임마누엘', '그리스도', '구주', '메시아',
    '목자', '반석', '피난처', '산성', '방패', '분깃', '중심',
    '부활', '십자가', '구원', '생명', '영생', '진리', '빛', '길',
    '사랑', '은혜', '믿음', '소망', '평안', '기쁨', '감사', '위로',
    '성령', '하나님', '여호와'
  ];

  function keywordOf(text) {
    const src = String(text || '');
    for (const word of KEYWORD_PRIORITY) if (src.includes(word)) return word;
    const words = src.split(/\s+/)
      .map(w => w.replace(/[.,;:!?·…"'”’()\[\]]/g, ''))
      .filter(w => w.length >= 2 && w.length <= 6);
    return words.sort((a, b) => b.length - a.length)[0] || src.slice(0, 4);
  }

  function plainFont(size) {
    return `400 ${size}px "${F_JUA}","Noto Sans KR","Malgun Gothic",sans-serif`;
  }

  function wrapPlain(ctx, text, size, maxW) {
    ctx.font = plainFont(size);
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line ? line + ' ' + word : word;
      if (ctx.measureText(next).width <= maxW || !line) line = next;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    return lines;
  }

  function paintPlainLine(ctx, line, size, cx, y, color) {
    ctx.save();
    ctx.font = plainFont(size);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.94;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(line, cx, y);
    ctx.restore();
  }

  function starPath(ctx, x, y, outer, inner) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 ? inner : outer;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /* 성구에 맞춰 바뀌는 작은 스티커. 핵심단어 바로 곁에 붙여 한 덩어리로 보이게 한다. */
  function drawContextSticker(ctx, key, x, y) {
    const k = String(key || '');
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (/목자/.test(k)) {
      ctx.fillStyle = '#F8F4E8';
      [[-24,0,21],[0,-5,25],[24,1,20]].forEach(p => { ctx.beginPath(); ctx.arc(x+p[0],y+p[1],p[2],0,Math.PI*2); ctx.fill(); });
      ctx.fillStyle = '#5A493D';
      ctx.beginPath(); ctx.ellipse(x+34,y+4,14,18,0,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#5A493D'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x-18,y+17); ctx.lineTo(x-18,y+36); ctx.moveTo(x+10,y+17); ctx.lineTo(x+10,y+36); ctx.stroke();
      ctx.strokeStyle = '#6A7E48'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x+56,y-30); ctx.lineTo(x+56,y+38); ctx.arc(x+45,y-30,11,0,Math.PI); ctx.stroke();
    } else if (/반석|피난처|산성|방패/.test(k)) {
      ctx.fillStyle = '#A59A88';
      ctx.beginPath(); ctx.moveTo(x-44,y+24); ctx.lineTo(x-27,y-20); ctx.lineTo(x+4,y-30); ctx.lineTo(x+38,y-8); ctx.lineTo(x+45,y+25); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#C7BDAA';
      ctx.beginPath(); ctx.moveTo(x-30,y+21); ctx.lineTo(x-12,y-10); ctx.lineTo(x+12,y-16); ctx.lineTo(x+29,y+21); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#657A46'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x-42,y+27); ctx.quadraticCurveTo(x-15,y+15,x+18,y+28); ctx.stroke();
    } else if (/예수|그리스도|구주|메시아|임마누엘|빛/.test(k)) {
      ctx.fillStyle = '#D89A32'; starPath(ctx,x,y,38,15); ctx.fill();
      ctx.fillStyle = '#C7432C';
      [[-48,-25],[45,-20],[-42,31],[46,28]].forEach(p=>{ctx.beginPath();ctx.arc(x+p[0],y+p[1],4,0,Math.PI*2);ctx.fill();});
    } else if (/사랑|은혜|감사|기쁨|중심/.test(k)) {
      ctx.fillStyle = '#C7432C';
      [[-28,2,18],[0,-12,14],[25,5,16]].forEach(p=>{heartPath(ctx,x+p[0],y+p[1],p[2]);ctx.fill();});
    } else if (/평안|소망|위로|생명|영생/.test(k)) {
      ctx.strokeStyle = '#657A46'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x-42,y+24); ctx.quadraticCurveTo(x,y-18,x+44,y-26); ctx.stroke();
      ctx.fillStyle = '#78985A';
      [[-20,5,-.6],[4,-10,.5],[27,-20,-.4]].forEach(p=>{ctx.save();ctx.translate(x+p[0],y+p[1]);ctx.rotate(p[2]);ctx.beginPath();ctx.ellipse(0,0,15,7,0,0,Math.PI*2);ctx.fill();ctx.restore();});
    } else if (/십자가|부활|구원/.test(k)) {
      ctx.fillStyle = '#C7432C'; ctx.fillRect(x-7,y-34,14,70); ctx.fillRect(x-28,y-12,56,14);
      ctx.strokeStyle = '#D89A32'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x,y,45,-0.8,0.8); ctx.stroke();
    } else {
      ctx.fillStyle = '#D89A32'; starPath(ctx,x,y,30,12); ctx.fill();
      ctx.fillStyle = '#C7432C'; for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(x-42+i*21,y+34+(i%2)*4,4,0,Math.PI*2);ctx.fill();}
    }
    ctx.restore();
  }

  window.SMD_drawCard = function (canvas, opt) {
    const W = canvas.width, H = canvas.height;
    const ctx = canvas.getContext('2d');
    const bg = opt.bg || window.SMD_CARD_BGS[0];
    ctx.clearRect(0, 0, W, H);

    /* 표본과 같은 질감 있는 흰 종이. 선택 테마색은 이미지에 덧입히지 않는다. */
    ctx.fillStyle = '#FFFDFC';
    ctx.fillRect(0, 0, W, H);
    if (IMG.paper) {
      const iw = IMG.paper.width, ih = IMG.paper.height;
      const sc = Math.max(W / iw, H / ih) * 1.02;
      const dw = iw * sc, dh = ih * sc;
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.drawImage(IMG.paper, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    }
    const paperGlow = ctx.createRadialGradient(W * 0.54, H * 0.42, 80, W * 0.54, H * 0.42, W * 0.78);
    paperGlow.addColorStop(0, 'rgba(255,255,255,0.30)');
    paperGlow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = paperGlow;
    ctx.fillRect(0, 0, W, H);

    /* ── 본문 ── */
    let verses = (opt.verses || []).map(v => cleanVerse(v.t)).filter(Boolean);
    if (!verses.length) verses = (opt.verses || []).map(v => String(v.t || '').trim()).filter(Boolean);
    const full = verses.join(' ');
    const key = keywordOf(full);
    const keyAt = full.indexOf(key);
    const before = keyAt >= 0 ? full.slice(0, keyAt).trim() : full;
    const after = keyAt >= 0 ? full.slice(keyAt + key.length).trim() : '';
    const textCX = W / 2;
    const maxW = W - 190;
    const top = 155;
    const bottom = 1055;
    const seed = hashStr(key || 'a');
    const vermilion = '#C7432C';
    const ink = '#1B1A18';

    let bodySize = 48;
    let beforeLines = [], afterLines = [];
    let keySize = key.length <= 2 ? 190 : (key.length <= 4 ? 164 : 138);
    const keyScaleX = key.length <= 2 ? 1.22 : 1.10;
    let bodyLH = 0, contentH = 0;
    for (; bodySize >= 36; bodySize -= 2) {
      beforeLines = wrapPlain(ctx, before, bodySize, maxW);
      afterLines = wrapPlain(ctx, after, bodySize, maxW);
      bodyLH = bodySize * 1.52;
      contentH = beforeLines.length * bodyLH + 30 + keySize * 1.08 +
        (afterLines.length ? 30 + afterLines.length * bodyLH : 0);
      if (contentH <= bottom - top) break;
      keySize -= 4;
    }

    const contentTop = top + Math.max(0, (bottom - top - contentH) * 0.43);
    let y = contentTop + bodySize;
    beforeLines.forEach(line => { paintPlainLine(ctx, line, bodySize, textCX, y, ink); y += bodyLH; });

    const keyY = y + keySize * 0.76;
    ctx.save();
    ctx.translate(textCX, keyY);
    ctx.scale(keyScaleX, 1);
    paintBrushLine(ctx, key, keySize, 400, 0, 0, vermilion, {
      seed, track: 0.008, rot: 0.012, scale: 0.018,
      bob: 0.004, alpha: 0.99, wild: false, calli: true, slant: 0.008
    });
    ctx.restore();

    const stickerX = textCX - Math.min(250, keySize * key.length * 0.32) - 68;
    drawContextSticker(ctx, key, stickerX, keyY - keySize * 0.20);
    y += keySize * 1.08 + 30;

    afterLines.forEach(line => { paintPlainLine(ctx, line, bodySize, textCX, y, ink); y += bodyLH; });

    const ribbonY = Math.min(1120, y + 24);
    drawOliveRibbon(ctx, W * 0.24, ribbonY, W * 0.76);

    /* 성경 출처와 작은 세로 '빛든강' 직인 */
    const src = opt.ref || '';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#292622';
    const ss = 34;
    ctx.font = `400 ${ss}px "${F_BRUSH}","${F_CALLI}",serif`;
    const sTrack = ss * 0.08;
    let sw2 = 0;
    for (const ch of src) sw2 += ctx.measureText(ch).width + sTrack;
    sw2 = Math.max(0, sw2 - sTrack);
    const srcY = Math.min(1190, ribbonY + 82);
    const sealGap = 14, sealW = 27;
    let sx = textCX - (sw2 + sealGap + sealW) / 2;
    for (const ch of src) {
      ctx.fillText(ch, sx, srcY);
      sx += ctx.measureText(ch).width + sTrack;
    }
    drawSeal(ctx, sx + sealGap, srcY - 38);

    /* 검수용 계측값(화면에는 영향 없음) */
    window.__cardMetrics = {
      key, keySize, keyLines: 1, keyH: keySize,
      bodySize, bodyLines: beforeLines.length + afterLines.length, bodyBottom: y, srcY, contentTop
    };
  };

  window.SMD_cardLayoutInfo = function (opt) {
    const verses = (opt.verses || []).map(v => cleanVerse(v.t)).filter(Boolean);
    const { key, rest } = keyPhraseOf(verses.join(' '));
    return { key, body: rest };
  };
})();
