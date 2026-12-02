/* 빛든말씀 — 말씀카드 캔버스 렌더 (1080×1350)
   굵은 먹물 붓펜 캘리그라피 + 강약 대비 + 긴 붓획 + 수채화 한지 + 붉은 낙관 */
window.SMD_CARD_BGS = [
  { name: '한지 크림', css: 'linear-gradient(160deg,#FFFCF4,#F4EAD5)', a: '#FFFCF4', b: '#F4EAD5', ink: '#1E1C19', sub: '#8A7255', accent: '#C92735', accent2: '#397D43', seal: '#B5342C', sealInk: '#FBF1DF', decor: 0.40, dark: false },
  { name: '새벽 하늘', css: 'linear-gradient(160deg,#F4FAFF,#DCECF5)', a: '#F4FAFF', b: '#DCECF5', ink: '#20303C', sub: '#5E7484', accent: '#C3444D', accent2: '#347A8D', seal: '#B54A44', sealInk: '#FBF6EC', decor: 0.32, dark: false },
  { name: '연두 들판', css: 'linear-gradient(160deg,#FAFCEF,#E3EED1)', a: '#FAFCEF', b: '#E3EED1', ink: '#243227', sub: '#5E6E52', accent: '#B63835', accent2: '#427C38', seal: '#AF4638', sealInk: '#FAF4E4', decor: 0.36, dark: false },
  { name: '분홍 노을', css: 'linear-gradient(160deg,#FFF9F7,#F3DBDF)', a: '#FFF9F7', b: '#F3DBDF', ink: '#33262B', sub: '#7E6068', accent: '#B82F50', accent2: '#527B5B', seal: '#B03350', sealInk: '#FDF3F0', decor: 0.34, dark: false },
  { name: '고요한 밤', css: 'linear-gradient(160deg,#233247,#111B2B)', a: '#233247', b: '#111B2B', ink: '#FAF4E6', sub: '#C3B99F', accent: '#FF9C8C', accent2: '#D9C584', seal: '#C0483C', sealInk: '#FBEFDC', decor: 0.22, dark: true },
  { name: '린넨', css: 'linear-gradient(160deg,#FAF8F2,#E9E4DA)', a: '#FAF8F2', b: '#E9E4DA', ink: '#2B2824', sub: '#7A6E60', accent: '#B83232', accent2: '#647B48', seal: '#A93B34', sealInk: '#FBF6EC', decor: 0.28, dark: false }
];

(() => {
  const F_CALLI = 'BitdeunCalli';   // 가평한석봉 큰붓B — 큰 핵심 어구
  const F_BRUSH = 'BitdeunBrush';   // 학교안심 붓펜 (Bold 700 / Medium 500)
  const F_PEN = F_BRUSH;            // 제목·출처·브랜드는 같은 붓펜(Medium)으로 — 나눔손글씨 펜은 글자 겹침이 있어 뺌
  const F_JUA = 'BitdeunJua';       // 주아 — 낙관 글자(이미지 실패 시)
  const IMG = {};
  let assetPromise = null;
  let noiseLayer = null;

  /* ── 고정 난수(다시 그려도 글씨 위치가 흔들리지 않게) ── */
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
      loadImg(base + 'stamp-bitdeun.png')
    ]).then(([spray, sprig, heart, cross, paper, stamp]) => {
      IMG.spray = spray; IMG.sprig = sprig; IMG.heart = heart; IMG.cross = cross; IMG.paper = paper; IMG.stamp = stamp;
      if (document.fonts && document.fonts.load) {
        const jobs = [];
        try {
          jobs.push(document.fonts.load(`700 120px "${F_CALLI}"`, '여호와는나의목자시니'));
          jobs.push(document.fonts.load(`700 120px "${F_BRUSH}"`, '여호와는나의목자시니'));
          jobs.push(document.fonts.load(`500 44px "${F_BRUSH}"`, '내영혼을소생시키고'));
          jobs.push(document.fonts.load(`500 44px "${F_BRUSH}"`, '오늘의 말씀'));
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

  /* ── 아주 굵은 붓글씨로 '한 글자씩' 눌러 쓰기 ──
     글자마다 살짝 돌리고·키우고·내려서 손으로 쓴 리듬을 만든다. */
  function brushFont(size, weight, calli) {
    return `${weight || 700} ${size}px "${calli ? F_CALLI : F_BRUSH}","${F_BRUSH}",serif`;
  }

  function charWidth(ctx, ch, size, weight, track, calli) {
    ctx.font = brushFont(size, weight, calli);
    return ctx.measureText(ch).width + track * size;
  }

  /* 한 줄을 붓으로 쓴다 — 글자마다 눌리고 기울고 흔들리게, 먹은 여러 번 겹쳐 */
  function paintBrushLine(ctx, line, size, weight, cx, baseY, color, opt) {
    const o = opt || {};
    const track = o.track == null ? -0.018 : o.track;
    const rotAmp = o.rot == null ? 0.06 : o.rot;          // ±3.4°
    const scaleAmp = o.scale == null ? 0.10 : o.scale;    // ±10%
    const bobAmp = o.bob == null ? 0.035 : o.bob;         // ±3.5% 세로 흔들림
    const rng = rngOf(o.seed || 7);
    const widths = [];
    let total = 0;
    for (const ch of line) {
      const j = (rng() - 0.5) * 2 * 0.012 * size;         // 자간 흔들림
      const w = charWidth(ctx, ch, size, weight, track, o.calli) + (ch === ' ' ? 0 : j);
      widths.push(w); total += w;
    }
    let x = (o.align === 'left' ? cx : cx - total / 2);
    const startX = x;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    // 먹물은 한 번에 찍히지 않는다 — 살짝 어긋난 여러 겹으로 두께와 진함을 만든다
    const layers = o.thin
      ? [[0, 0, 1]]
      : [[0, 0, 1], [size * 0.010, size * 0.005, 0.55], [-size * 0.008, size * 0.006, 0.38]];
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const w = widths[i];
      if (ch !== ' ') {
        const r1 = rng(), r2 = rng(), r3 = rng(), r4 = rng(), r5 = rng();
        const rot = (r1 - 0.5) * 2 * rotAmp;
        const scX = 1 + (r2 - 0.5) * 2 * scaleAmp;
        const scY = 1 + (r3 - 0.5) * 2 * (scaleAmp * 1.15);
        const bob = (r4 - 0.5) * 2 * bobAmp * size;
        const nudge = (r5 - 0.5) * 2 * (o.calli ? 0.012 : 0.006) * size;
        ctx.save();
        ctx.translate(x + w / 2 + nudge, baseY + bob);
        if (o.slant) ctx.transform(1, 0, o.slant, 1, 0, 0);
        ctx.rotate(rot);
        ctx.scale(scX, scY);
        for (const [dx, dy, alpha] of layers) {
          ctx.globalAlpha = alpha * (o.alpha == null ? 1 : o.alpha);
          ctx.fillText(ch, -w / 2 + dx, dy);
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
        // 한 단어가 한 줄보다 길면 글자 단위로 쪼갠다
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

  /* ── 긴 붓획(스워시) : 시작은 얇게, 25%에서 가장 두껍게, 끝은 뾰족하게 ── */
  function brushSweep(ctx, x0, y0, x1, y1, opt) {
    const o = opt || {};
    const bend = o.bend == null ? 10 : o.bend;
    const wMax = o.w == null ? 30 : o.w;
    const rng = rngOf(o.seed || 11);
    const N = 56;
    const top = [];
    const bot = [];
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2 + bend;
    const jAt = [];
    let drift = 0;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
      const py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
      // 압력 곡선: 0% 얇게 → 25% 최대 → 50%부터 테이퍼 → 끝은 점
      let prof;
      if (t < 0.25) prof = 0.22 + 0.78 * Math.pow(t / 0.25, 0.75);
      else if (t < 0.5) prof = 1 - 0.28 * ((t - 0.25) / 0.25);
      else prof = 0.72 * Math.pow(1 - (t - 0.5) / 0.5, 1.95);
      const w = Math.max(0.35, wMax * prof * (0.94 + rng() * 0.12));
      drift += (rng() - 0.5) * 0.9;                    // 중심선 떨림
      const jy = drift + Math.sin(t * 9.1) * 0.8;
      top.push([px, py + jy - w / 2]);
      bot.push([px, py + jy + w / 2]);
    }
    ctx.save();
    ctx.fillStyle = o.color;
    ctx.globalAlpha = o.alpha == null ? 0.95 : o.alpha;
    ctx.beginPath();
    ctx.moveTo(top[0][0], top[0][1]);
    for (let i = 1; i < top.length; i++) ctx.lineTo(top[i][0], top[i][1]);
    for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
    ctx.closePath();
    ctx.fill();
    // 끝의 마른 붓 터치 — 가는 결 몇 가닥
    for (let i = 0; i < 3; i++) {
      const bx = x1 - 10 - rng() * 34;
      const by = y1 - rng() * 10;
      ctx.globalAlpha = 0.3 + rng() * 0.35;
      ctx.beginPath();
      ctx.ellipse(bx, by, 3 + rng() * 8, 0.6 + rng() * 1.2, (rng() - 0.5) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* 먹물 질감 — 글자 레이어에만 구멍을 내 '마른 붓' 느낌 (캐시) */
  function noisePattern(ctx) {
    if (!noiseLayer) {
      const n = document.createElement('canvas');
      n.width = n.height = 220;
      const nc = n.getContext('2d');
      const rng = rngOf(20261202);
      // 마른 붓 결 — 제각각 방향의 가는 섬유(전체 면적의 5% 안쪽)
      for (let i = 0; i < 520; i++) {
        const x = rng() * 220, y = rng() * 220;
        const len = 5 + rng() * 24;
        const ang = rng() * Math.PI;
        nc.save();
        nc.translate(x, y);
        nc.rotate(ang);
        nc.fillStyle = `rgba(0,0,0,${0.45 + rng() * 0.5})`;
        nc.fillRect(0, 0, 0.5 + rng() * 1.9, len);
        nc.restore();
      }
      noiseLayer = n;
    }
    return ctx.createPattern(noiseLayer, 'repeat');
  }

  /* 큰 글씨 레이어에만 질감·번짐을 준다 */
  function inkLayerText(W, H, draw) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const cx2 = c.getContext('2d');
    draw(cx2);
    // 마른 붓 구멍
    cx2.save();
    cx2.globalCompositeOperation = 'destination-out';
    cx2.globalAlpha = 0.20;
    cx2.fillStyle = noisePattern(cx2);
    cx2.fillRect(0, 0, W, H);
    cx2.restore();
    return c;
  }

  function drawTitle(ctx, W, bg) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = bg.dark ? bg.sub : shade(bg.sub, bg.ink, 0.30);
    const size = 46;
    ctx.font = `500 ${size}px "${F_BRUSH}",serif`;
    const label = '오늘의 말씀';
    const track = size * 0.16;
    let total = 0;
    for (const ch of label) total += ctx.measureText(ch).width + track;
    total -= track;
    let x = W / 2 - total / 2;
    ctx.textAlign = 'left';
    for (const ch of label) {
      ctx.fillText(ch, x, 150);
      x += ctx.measureText(ch).width + track;
    }
    // 붓으로 스친 듯한 짧은 선
    ctx.strokeStyle = bg.sub;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 40, 178);
    ctx.quadraticCurveTo(W / 2, 183, W / 2 + 40, 176);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* 붉은 직인 — 사용자가 준 실제 인주 도장(가로형)을 그대로 찍는다 */
  function drawSeal(ctx, W, H, bg) {
    if (IMG.stamp) {
      const w = Math.min(320, W * 0.30);
      const h = w * IMG.stamp.height / IMG.stamp.width;
      const x = W - w - 74;
      const y = H - h - 148;
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(-4.5 * Math.PI / 180);
      ctx.drawImage(IMG.stamp, -w / 2, -h / 2, w, h);
      ctx.restore();
      return;
    }
    const s = 116, x = W - 170, y = H - 226;
    ctx.save();
    ctx.translate(x + s / 2, y + s / 2);
    ctx.rotate(-4 * Math.PI / 180);
    ctx.translate(-s / 2, -s / 2);
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = bg.seal;
    roundRect(ctx, 0, 0, s, s, s * 0.07);
    ctx.fill();
    ctx.globalAlpha = 0.97;
    ctx.fillStyle = bg.sealInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fs = s * 0.30;
    ctx.font = `${fs}px "${F_JUA}","${F_BRUSH}",serif`;
    const chars = ['빛', '든', '말', '씀'];
    for (let i = 0; i < 4; i++) {
      ctx.fillText(chars[i], s * (0.29 + (i % 2) * 0.42), s * (0.30 + Math.floor(i / 2) * 0.40));
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* ── 큰 글씨로 뽑을 핵심 어구 고르기 ──
     '말이 끊기는 자리'에서 8~16자로 자른다. 나머지는 작은 본문이 된다. */
  const GOOD_END = ['하시고', '하시니', '하시며', '하셨으니', '하사', '시니', '이니라', '니라', '도다',
    '하며', '으며', '하고', '없고', '않고', '쫓나니', '하나니', '말고', '자들아', '하리라', '되리라', '오라'];

  function isGoodEnd(w) {
    if (GOOD_END.some(e => w.endsWith(e))) return true;
    return /[고며라니]$/.test(w);
  }

  const LEAD_FILLER = ['이와 같이 ', '그러므로 ', '그런즉 ', '그러나 ', '그 때에 ', '이러므로 '];

  function keyPhraseOf(text) {
    let t = String(text || '').trim();
    if (!t) return { key: '', rest: '' };
    // '이와 같이' 같은 군더더기로 시작하면 핵심부터
    for (const f of LEAD_FILLER) {
      if (t.startsWith(f) && t.length > f.length + 8) { t = t.slice(f.length).trim(); break; }
    }
    let key = '';

    // 1) 쉼표 앞 어구가 알맞은 길이면 그대로
    let cut = -1;
    for (let i = 0; i < t.length; i++) if (t[i] === ',' || t[i] === '·' || t[i] === ';') { cut = i; break; }
    if (cut > 0) {
      const clause = t.slice(0, cut).trim();
      if (clause.length >= 5 && clause.length <= 16) key = clause;
    }

    // 2) 낱말 경계를 따라가며 말이 끊기는 자리 찾기
    if (!key) {
      const words = t.split(/\s+/).filter(Boolean);
      let acc = '';
      let lastOk = '';
      for (const w0 of words) {
        const next = acc ? acc + ' ' + w0 : w0;
        if (next.length > 20) break;
        acc = next;
        if (next.length >= 8 && isGoodEnd(w0)) { key = next; break; }
        if (next.length >= 5) lastOk = next;
      }
      if (!key) key = lastOk || words.slice(0, 3).join(' ').slice(0, 20);
      if (key.length < 4) key = t.slice(0, 12).trim();
    }

    key = key.replace(/[,·;]\s*$/, '').trim();
    let rest = t.slice(t.indexOf(key) + key.length);
    rest = rest.replace(/^[\s,·;]+/, '').trim();
    return { key, rest };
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
      ctx.globalAlpha = bg.dark ? 0.42 : 0.34;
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
      const cw = 58, chh = cw * IMG.cross.height / IMG.cross.width;
      ctx.save();
      ctx.globalAlpha = A * 1.25;
      ctx.drawImage(IMG.cross, W - 130, 1032, cw, chh);
      ctx.restore();
    }
    if (IMG.heart) {
      const hw = 42, hh = hw * IMG.heart.height / IMG.heart.width;
      ctx.save();
      ctx.globalAlpha = A * 1.05;
      ctx.drawImage(IMG.heart, 92, 232, hw, hh);
      ctx.restore();
    }

    drawTitle(ctx, W, bg);

    /* ── 본문 ── */
    let verses = (opt.verses || []).map(v => cleanVerse(v.t)).filter(Boolean);
    if (!verses.length) verses = (opt.verses || []).map(v => String(v.t || '').trim()).filter(Boolean);
    const full = verses.join(' ');
    const { key, rest } = keyPhraseOf(full);
    const body = rest || '';
    const maxW = W - 152;
    const top = 222;
    const bottom = 1042;

    /* 큰 핵심 어구 — 크기는 줄 수에 맞춰 자동 */
    const trackKey = -0.022;
    let keySize = 186;
    let keyLines = [];
    for (; keySize >= 88; keySize -= 2) {
      keyLines = wrapWords(ctx, key, keySize, 700, maxW, trackKey, true);
      if (keyLines.length <= 2) break;
    }
    if (keyLines.length > 2) {
      // 3줄까지는 허용하되 조금 작게
      for (; keySize >= 76; keySize -= 2) {
        keyLines = wrapWords(ctx, key, keySize, 700, maxW, trackKey, true);
        if (keyLines.length <= 3) break;
      }
    }
    const keyLH = keySize * 1.02;
    const keyH = keyLines.length * keyLH;

    /* 작은 본문 — 남는 높이에 맞춰 자동 축소 */
    let bodySize = 46;
    let bodyLines = [];
    const bodyTopBase = top + keyH + (keyLines.length ? 62 : 0);
    for (; bodySize >= 28; bodySize -= 2) {
      bodyLines = body ? wrapWords(ctx, body, bodySize, 500, maxW - 30, -0.006) : [];
      const lh = bodySize * 1.58;
      if (bodyTopBase + bodyLines.length * lh <= bottom - 18) break;
    }
    if (body && bodyTopBase + bodyLines.length * bodySize * 1.62 > bottom) {
      // 그래도 넘치면 마지막 줄을 줄임표로 자른다
      const lh = bodySize * 1.58;
      const maxLines = Math.max(1, Math.floor((bottom - 18 - bodyTopBase) / lh));
      bodyLines = bodyLines.slice(0, maxLines);
      const last = bodyLines[maxLines - 1] || '';
      bodyLines[maxLines - 1] = last.replace(/.{0,2}$/, ' …');
    }
    const bodyLH = bodySize * 1.58;
    const bodyH = bodyLines.length * bodyLH;

    /* 세로 배치 — 글 전체를 본문 영역 가운데에 */
    const contentH = keyH + (bodyH ? 62 + bodyH : 96);
    let contentTop = Math.max(top, top + ((bottom - top) - contentH) / 2 * 0.94);
    // 다 그린 뒤 마지막 줄이 아래로 넘치면 통째로 위로 당긴다
    const estBottom = contentTop + keyH + (bodyH ? 62 + bodySize * 0.92 + bodyH : 96);
    if (estBottom > bottom) contentTop = Math.max(150, contentTop - (estBottom - bottom));

    const keySeed = hashStr(key || 'a');
    const ink = ctx;

    /* 큰 글씨는 레이어에 그린 뒤 먹물 질감을 얹어 합성한다 */
    const keyCanvas = inkLayerText(W, H, layer => {
      let y = contentTop + keySize * 0.86;
      keyLines.forEach((line, i) => {
        const rng = rngOf(keySeed + i * 97);
        const tilt = (rng() - 0.5) * 0.05;           // 줄마다 살짝 기울임
        const dx = (rng() - 0.5) * 26;                // 줄마다 좌우로 흘림
        layer.save();
        layer.translate(W / 2 + dx, y);
        layer.rotate(tilt);
        paintBrushLine(layer, line, keySize, 700, 0, 0, bg.ink, {
          seed: keySeed + i * 31,
          track: trackKey,
          rot: 0.065,
          scale: 0.11,
          bob: 0.045,
          slant: -0.085,
          calli: true
        });
        layer.restore();
        y += keyLH;
      });
    });
    // 먹이 종이로 번진 느낌 — 살짝 번진 층을 먼저 깔고 그 위에 또렷한 층
    try {
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.filter = 'blur(1.4px)';
      ctx.drawImage(keyCanvas, 0, 0);
      ctx.restore();
    } catch (e) { /* filter 미지원 브라우저 */ }
    ctx.drawImage(keyCanvas, 0, 0);

    /* 마지막 줄에서 길게 뻗는 붓획 */
    const lastLine = keyLines[keyLines.length - 1] || '';
    let lastW = 0;
    for (const ch of lastLine) lastW += charWidth(ctx, ch, keySize, 700, trackKey, true);
    const sweepY = contentTop + keySize * 0.86 + (keyLines.length - 1) * keyLH + keySize * 0.38;
    const sweepHalf = Math.min(maxW / 2 + 30, lastW / 2 + keySize * 1.15);
    brushSweep(ctx, W / 2 - sweepHalf, sweepY + 3, W / 2 + sweepHalf, sweepY - keySize * 0.10, {
      w: Math.max(13, keySize * 0.17),
      bend: keySize * 0.20,
      color: bg.ink,
      alpha: 0.92,
      seed: keySeed + 5
    });

    /* 작은 본문 */
    let by = contentTop + keyH + 62 + bodySize * 0.92;
    bodyLines.forEach((line, i) => {
      paintBrushLine(ctx, line, bodySize, 500, W / 2 + ((i % 2) ? 6 : -4), by, bg.dark ? bg.ink : shade(bg.ink, bg.b, 0.12), {
        seed: keySeed + 200 + i * 13,
        track: -0.008,
        rot: 0.02,
        scale: 0.02,
        bob: 0.012,
        thin: true
      });
      by += bodyLH;
    });

    /* 출처 */
    const src = opt.ref || '';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = bg.sub;
    const ss = 40;
    ctx.font = `500 ${ss}px "${F_BRUSH}",serif`;
    const sTrack = ss * 0.06;
    let sw2 = 0;
    for (const ch of src) sw2 += ctx.measureText(ch).width + sTrack;
    sw2 -= sTrack;
    const srcY = bodyLines.length ? Math.min(1152, by + 44) : Math.min(1152, sweepY + 96);
    let sx = W / 2 - sw2 / 2;
    for (const ch of src) {
      ctx.fillText(ch, sx, srcY);
      sx += ctx.measureText(ch).width + sTrack;
    }
    ctx.strokeStyle = bg.sub;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - sw2 / 2 - 30, srcY - 10); ctx.lineTo(W / 2 - sw2 / 2 - 12, srcY - 10);
    ctx.moveTo(W / 2 + sw2 / 2 + 12, srcY - 10); ctx.lineTo(W / 2 + sw2 / 2 + 30, srcY - 10);
    ctx.stroke();
    ctx.globalAlpha = 1;

    /* 브랜드 */
    ctx.textAlign = 'center';
    ctx.fillStyle = bg.sub;
    ctx.globalAlpha = 0.9;
    ctx.font = `500 30px "${F_BRUSH}",serif`;
    ctx.fillText('빛든말씀 · 말씀과 기도의 집', W / 2, 1292);
    ctx.globalAlpha = 1;

    /* 붉은 낙관 */
    drawSeal(ctx, W, H, bg);

    /* 가장자리 여백 정리 */
    const vg = ctx.createRadialGradient(W / 2, H / 2, W * 0.34, W / 2, H / 2, W * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, bg.dark ? 'rgba(0,0,0,0.3)' : 'rgba(120,90,50,0.03)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    /* 검수용 계측값(화면에는 영향 없음) */
    window.__cardMetrics = {
      key: key, keySize, keyLines: keyLines.length, keyH,
      bodySize, bodyLines: bodyLines.length, bodyBottom: by, sweepY, srcY, contentTop
    };
  };

  /* 검사용: 카드의 최대 글자 크기/줄 배치를 돌려준다 */
  window.SMD_cardLayoutInfo = function (opt) {
    let verses = (opt.verses || []).map(v => cleanVerse(v.t)).filter(Boolean);
    const full = verses.join(' ');
    const { key, rest } = keyPhraseOf(full);
    return { key, body: rest };
  };
})();
