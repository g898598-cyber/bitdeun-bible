/* 삼둥말씀 — 말씀카드 캔버스 렌더 (1080×1350) */
window.SMD_CARD_BGS = [
  { name: '따뜻한 종이', css: 'linear-gradient(160deg,#FDF4E2,#F3DDBB)', a: '#FDF4E2', b: '#F2DBB7', ink: '#4A3418', sub: '#8A6A3C', dark: false },
  { name: '아침 하늘', css: 'linear-gradient(160deg,#EDF5F8,#CFE2EA)', a: '#EFF7FA', b: '#CCE0E9', ink: '#2E4750', sub: '#5C7F8C', dark: false },
  { name: '연두 들판', css: 'linear-gradient(160deg,#F2F6E9,#D8E4C6)', a: '#F3F7EB', b: '#D5E3C1', ink: '#3B4A2C', sub: '#61765A', dark: false },
  { name: '분홍 노을', css: 'linear-gradient(160deg,#FDF0F1,#F2D3D7)', a: '#FDF1F2', b: '#F0CFD4', ink: '#4E3034', sub: '#9C6A70', dark: false },
  { name: '고요한 밤', css: 'linear-gradient(160deg,#3C3D52,#222331)', a: '#3C3D52', b: '#20212E', ink: '#F7EFE0', sub: '#C9B79A', dark: true },
  { name: '린넨', css: 'linear-gradient(160deg,#FFFDF8,#EDE3D2)', a: '#FFFDF8', b: '#EBE0CE', ink: '#3B2C21', sub: '#7C6A55', dark: false }
];

(() => {
  const IMG = { family: null, couple: null };
  let loaded = false;
  function loadImages() {
    if (loaded) return;
    loaded = true;
    const f = new Image();
    f.src = 'assets/images/family.jpg';
    f.onload = () => { IMG.family = f; if (window.__smdCardRedraw) window.__smdCardRedraw(); };
    const c = new Image();
    c.src = 'assets/images/couple.jpg';
    c.onload = () => { IMG.couple = c; if (window.__smdCardRedraw) window.__smdCardRedraw(); };
  }

  function wrap(ctx, text, maxW) {
    const lines = [];
    let line = '';
    for (const ch of String(text)) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = ch; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;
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

  window.SMD_drawCard = function (canvas, opt) {
    loadImages();
    const W = canvas.width, H = canvas.height;
    const ctx = canvas.getContext('2d');
    const bg = opt.bg || window.SMD_CARD_BGS[0];
    const pad = 92;

    // 배경
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, bg.a); g.addColorStop(1, bg.b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 은은한 원형 빛
    const rg = ctx.createRadialGradient(W * 0.78, H * 0.12, 40, W * 0.78, H * 0.12, W * 0.75);
    rg.addColorStop(0, bg.dark ? 'rgba(255,246,224,0.16)' : 'rgba(255,255,255,0.95)');
    rg.addColorStop(1, bg.dark ? 'rgba(255,246,224,0)' : 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);

    // 테두리
    ctx.strokeStyle = bg.dark ? 'rgba(240,226,200,0.28)' : 'rgba(160,120,60,0.22)';
    ctx.lineWidth = 2;
    roundRect(ctx, 30, 30, W - 60, H - 60, 22);
    ctx.stroke();

    const hasChar = opt.char && IMG.family;
    const verseBottom = hasChar ? H * 0.585 : H * 0.80;

    // 상단 작은 표제
    ctx.textAlign = 'center';
    ctx.fillStyle = bg.sub;
    ctx.font = '600 26px "Noto Sans KR","Apple SD Gothic Neo",sans-serif';
    ctx.fillText('오늘의 말씀 · 삼둥말씀', W / 2, 132);

    ctx.strokeStyle = bg.dark ? 'rgba(240,226,200,0.35)' : 'rgba(160,120,60,0.30)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2 - 34, 160); ctx.lineTo(W / 2 + 34, 160); ctx.stroke();

    // 본문
    const verses = (opt.verses || []).slice(0, 4);
    let size = verses.length <= 2 ? 58 : 50;
    const maxW = W - pad * 2;
    let lines = [];
    for (;;) {
      ctx.font = `600 ${size}px "Noto Serif KR","Nanum Myeongjo","Batang",serif`;
      lines = [];
      verses.forEach(v => {
        wrap(ctx, v.t, maxW).forEach(l => lines.push({ l, v: v.v }));
      });
      const lineH = size * 1.62;
      const totalH = lines.length * lineH;
      if (totalH < (verseBottom - 240) || size <= 30) break;
      size -= 2;
    }
    const lineH = size * 1.62;
    const totalH = lines.length * lineH;
    let y = 210 + Math.max(0, (verseBottom - 240 - totalH) / 2) + size;
    ctx.fillStyle = bg.ink;
    ctx.textAlign = 'center';
    lines.forEach((ln, i) => {
      ctx.font = `600 ${size}px "Noto Serif KR","Nanum Myeongjo","Batang",serif`;
      ctx.fillText(ln.l, W / 2, y);
      if (i === 0) {
        // 첫 줄 절 번호
        ctx.font = '600 22px "Noto Sans KR",sans-serif';
        ctx.fillStyle = bg.sub;
        const w = ctx.measureText(ln.l).width;
        ctx.fillText(String(ln.v), W / 2 - w / 2 - 16, y - size * 0.72);
        ctx.fillStyle = bg.ink;
      }
      y += lineH;
    });

    // 출처
    ctx.textAlign = 'center';
    ctx.fillStyle = bg.sub;
    ctx.font = '600 28px "Noto Sans KR","Apple SD Gothic Neo",sans-serif';
    ctx.fillText(opt.ref || '', W / 2, verseBottom + 22);

    // 캐릭터 이미지
    if (hasChar) {
      const imgH = H * 0.33;
      const imgW = W * 0.84;
      const ix = (W - imgW) / 2;
      const iy = H - imgH - 118;
      ctx.save();
      roundRect(ctx, ix, iy, imgW, imgH, 34);
      ctx.clip();
      // cover 계산
      const iw = IMG.family.naturalWidth, ih = IMG.family.naturalHeight;
      const scale = Math.max(imgW / iw, imgH / ih);
      const sw = imgW / scale, sh = imgH / scale;
      const sx = (iw - sw) / 2, sy = Math.max(0, (ih - sh) * 0.16);
      ctx.drawImage(IMG.family, sx, sy, sw, sh, ix, iy, imgW, imgH);
      // 위쪽 페이드
      const fade = ctx.createLinearGradient(0, iy, 0, iy + imgH * 0.42);
      fade.addColorStop(0, bg.b + 'ee');
      fade.addColorStop(1, bg.b + '00');
      ctx.fillStyle = fade;
      ctx.fillRect(ix, iy, imgW, imgH * 0.42);
      ctx.restore();
      ctx.strokeStyle = bg.dark ? 'rgba(240,226,200,0.3)' : 'rgba(160,120,60,0.24)';
      ctx.lineWidth = 2;
      roundRect(ctx, ix, iy, imgW, imgH, 34);
      ctx.stroke();
    }

    // 하단 브랜드
    ctx.textAlign = 'center';
    ctx.fillStyle = bg.sub;
    ctx.font = '700 26px "Noto Sans KR","Apple SD Gothic Neo",sans-serif';
    ctx.fillText('삼둥말씀 · 말씀과 기도의 집', W / 2, H - 58);
  };
})();
