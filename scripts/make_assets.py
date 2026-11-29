#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""삼둥말씀 PWA 아이콘과 공유 썸네일(og-share.png) 생성."""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
IMG = os.path.join(ROOT, "assets", "images")
SANS = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"
SERIF = "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.otf"


def font(path, size):
    return ImageFont.truetype(path, size)


def vgrad(size, top, bottom):
    w, h = size
    base = Image.new("RGB", (1, h))
    d = ImageDraw.Draw(base)
    for y in range(h):
        t = y / max(1, h - 1)
        d.point((0, y), tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return base.resize((w, h))


def cross(draw, cx, cy, h, color, w=None):
    w = w or max(2, h // 5)
    draw.rounded_rectangle([cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2], radius=max(2, w // 3), fill=color)
    arm = int(h * 0.62)
    draw.rounded_rectangle([cx - arm // 2, cy - h // 2 + int(h * 0.14), cx + arm // 2, cy - h // 2 + int(h * 0.14) + w],
                           radius=max(2, w // 3), fill=color)


def make_icon(px, name, maskable=False):
    img = vgrad((px, px), (255, 249, 238), (240, 214, 168)).convert("RGBA")
    if not maskable:
        mask = Image.new("L", (px, px), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, px - 1, px - 1], radius=int(px * 0.23), fill=255)
        img.putalpha(mask)
    d = ImageDraw.Draw(img)
    if not maskable:
        d.rounded_rectangle([int(px * .035), int(px * .035), px - int(px * .035), px - int(px * .035)],
                            radius=int(px * 0.2), outline=(176, 120, 31, 70), width=max(1, px // 160))
    # 마스커블은 안전 영역(중앙 80%) 안에 내용 배치
    k = 0.74 if maskable else 1.0
    cx = px // 2
    cross(d, cx, int(px * (0.5 - 0.20 * k)), int(px * 0.32 * k), (146, 92, 22, 235), max(3, int(px / 26 * k)))
    by = int(px * (0.5 + 0.08 * k))
    bw, bh = int(px * 0.44 * k), int(px * 0.16 * k)
    x0 = (px - bw) // 2
    # 펼친 책
    d.rounded_rectangle([x0, by, x0 + bw, by + bh], radius=int(bh * 0.20), fill=(255, 252, 244, 245),
                        outline=(150, 104, 40, 170), width=max(1, px // 260))
    d.line([(cx, by + int(bh * 0.10)), (cx, by + bh - int(bh * 0.10))], fill=(170, 120, 52, 170), width=max(1, px // 300))
    lw = max(1, int(px / 150))
    line_col = (176, 138, 88, 150)
    for i in range(2):
        yy = by + bh * (0.36 + i * 0.26)
        d.line([(x0 + bw * 0.10, yy), (x0 + bw * 0.42, yy)], fill=line_col, width=lw)
        d.line([(x0 + bw * 0.58, yy), (x0 + bw * 0.90, yy)], fill=line_col, width=lw)
    d.text((cx, by + bh + int(px * 0.085 * k)), "삼둥말씀", font=font(SANS, int(px * 0.095 * k)),
           fill=(110, 74, 24, 235), anchor="ma")
    img.save(os.path.join(IMG, name))
    print(name, img.size)


def make_og():
    W, H = 1200, 630
    img = vgrad((W, H), (255, 250, 241), (245, 226, 195)).convert("RGBA")
    d = ImageDraw.Draw(img)
    # 장식 원
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W * 0.62, -H * 0.55, W * 1.25, H * 0.75], fill=(255, 255, 255, 150))
    glow = glow.filter(ImageFilter.GaussianBlur(60))
    img.alpha_composite(glow)
    d = ImageDraw.Draw(img)

    # 왼쪽 글
    x = 78
    d.rounded_rectangle([x, 74, x + 52, 126], radius=14, fill=(247, 233, 204, 255), outline=(176, 120, 31, 60), width=2)
    cross(d, x + 26, 99, 34, (140, 91, 18, 235), 6)
    d.text((x + 68, 82), "삼둥말씀", font=font(SERIF, 40), fill=(74, 52, 26, 255))
    d.text((x + 68, 128), "말씀과 기도의 집 · 무료", font=font(SANS, 19), fill=(140, 110, 70, 255))

    d.text((x, 196), "오늘의 말씀과 기도,", font=font(SERIF, 62), fill=(62, 43, 24, 255))
    d.text((x, 274), "가족과 함께 읽는 성경", font=font(SERIF, 52), fill=(120, 82, 28, 255))
    d.text((x, 356), "매일 바뀌는 말씀 · 개역한글 성경과 주석 · 통독 진도", font=font(SANS, 23), fill=(104, 82, 58, 255))
    d.text((x, 392), "기도 제목 · 찬양 · 은혜나눔 · 말씀카드", font=font(SANS, 23), fill=(104, 82, 58, 255))

    # 배지
    bx, by = x, 452
    for label, col in [("개역한글", (247, 235, 213)), ("주석", (233, 240, 224)), ("통독", (246, 228, 219)), ("은혜나눔", (234, 236, 244))]:
        tw = d.textlength(label, font=font(SANS, 21))
        d.rounded_rectangle([bx, by, bx + tw + 36, by + 44], radius=22, fill=col + (255,))
        d.text((bx + 18, by + 10), label, font=font(SANS, 21), fill=(108, 80, 44, 255))
        bx += tw + 48

    # 오른쪽 캐릭터 사진
    fam = Image.open(os.path.join(IMG, "family.jpg")).convert("RGB")
    fw, fh = 420, 470
    ratio = max(fw / fam.width, fh / fam.height)
    fam = fam.resize((int(fam.width * ratio), int(fam.height * ratio)), Image.LANCZOS)
    left = (fam.width - fw) // 2
    top = int((fam.height - fh) * 0.12)
    fam = fam.crop((left, top, left + fw, top + fh))
    mask = Image.new("L", (fw, fh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, fw, fh], radius=34, fill=255)
    px, py = 700, 92
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([px + 6, py + 12, px + fw + 6, py + fh + 12], radius=34, fill=(96, 66, 36, 70))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    img.alpha_composite(shadow)
    img.paste(fam, (px, py), mask)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([px, py, px + fw, py + fh], radius=34, outline=(255, 255, 255, 220), width=4)

    # 하단 브랜드
    d.text((x, H - 86), "g898598-cyber.github.io/samdung-bible", font=font(SANS, 19), fill=(150, 122, 88, 255))
    img.convert("RGB").save(os.path.join(IMG, "og-share.png"), optimize=True)
    print("og-share.png", img.size)


if __name__ == "__main__":
    make_icon(192, "icon-192.png")
    make_icon(512, "icon-512.png")
    make_icon(180, "apple-touch-icon.png")
    make_icon(512, "icon-512-maskable.png", maskable=True)
    make_og()
