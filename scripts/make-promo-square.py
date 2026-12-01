# -*- coding: utf-8 -*-
from PIL import Image, ImageDraw, ImageFont
import math, random

S = 1440
BG = (239, 231, 215)
GRID = (223, 214, 197)
INK = (43, 43, 40)
SEAL = (168, 56, 44)
CROSS = (176, 166, 148)
HILL1 = (226, 217, 199)
HILL2 = (215, 205, 186)

img = Image.new("RGB", (S, S), BG)
d = ImageDraw.Draw(img)

random.seed(7)
for _ in range(9000):
    x = random.randrange(S); y = random.randrange(S)
    v = random.randint(-6, 6)
    d.point((x, y), fill=(BG[0] + v, BG[1] + v, BG[2] + v))

# 数织网格
step = 180
for i in range(0, S + 1, step):
    d.line([(i, 0), (i, 720)], fill=GRID, width=3)
for j in range(0, 721, step):
    d.line([(0, j), (S, j)], fill=GRID, width=3)

def block(cx, cy, w=132):
    r = 26
    d.rounded_rectangle([cx - w // 2, cy - w // 2, cx + w // 2, cy + w // 2], radius=r, fill=INK)

def cross(cx, cy, w=120):
    h = w // 2
    d.line([(cx - h, cy - h), (cx + h, cy + h)], fill=CROSS, width=9)
    d.line([(cx - h, cy + h), (cx + h, cy - h)], fill=CROSS, width=9)

block(270, 90); block(1170, 90)
block(90, 450); block(1350, 450)
block(270, 810); block(1170, 810)
cross(450, 90); cross(990, 450)

# 山峦
d.polygon([(0, 1240), (300, 1080), (560, 1240), (820, 1060), (1100, 1240), (1440, 1120), (1440, 1440), (0, 1440)], fill=HILL1)
d.polygon([(0, 1330), (260, 1220), (620, 1350), (900, 1210), (1200, 1340), (1440, 1250), (1440, 1440), (0, 1440)], fill=HILL2)

kai = "C:/Windows/Fonts/simkai.ttf"
heiti = "C:/Windows/Fonts/simhei.ttf"

f_big = ImageFont.truetype(kai, 430)
for ch, cy in (("墨", 400), ("织", 830)):
    bb = d.textbbox((0, 0), ch, font=f_big)
    w = bb[2] - bb[0]; h = bb[3] - bb[1]
    d.text((S / 2 - w / 2 - bb[0], cy - h / 2 - bb[1]), ch, font=f_big, fill=INK)

# 只保留游戏标题「墨织」：平台要求宣传图不得出现标题以外的文案

img.save("promo-square-1440.png")
print("saved", img.size)
