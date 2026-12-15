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
      loadImg(base + 'seal-bitdeun.png')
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
    const w = 27, h = 66;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(-1.5 * Math.PI / 180);
    ctx.translate(-w / 2, -h / 2);
    ctx.globalAlpha = 0.93;
    ctx.fillStyle = '#B73527';
    roundRect(ctx, 0, 0, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125,25,18,0.62)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, 1.5, 1.5, w - 3, h - 3, 3);
    ctx.stroke();
    ctx.fillStyle = '#FFF8EE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 16px "${F_JUA}","sans-serif"`;
    ['빛', '든', '강'].forEach((ch, i) => ctx.fillText(ch, w / 2, 13 + i * 20));
    ctx.restore();
    ctx.globalAlpha = 1;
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
