from PIL import Image, ImageDraw, ImageFont
import random

W, H = 1920, 1080
BG = (239, 231, 215)
INK = (43, 43, 40)
GRID = (223, 214, 197)
CROSS = (176, 166, 148)
CARD = (245, 239, 228)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

random.seed(11)
for _ in range(16000):
    x = random.randrange(W); y = random.randrange(H)
    v = random.randint(-6, 6)
    d.point((x, y), fill=(BG[0] + v, BG[1] + v, BG[2] + v))

# 淡墨山影
fog = Image.new("RGB", (W, H), BG)
fd = ImageDraw.Draw(fog)
fd.ellipse([-500, 640, 1000, 1500], fill=(228, 220, 203))
fd.ellipse([700, 760, 2000, 1520], fill=(232, 224, 208))
img = Image.blend(img, fog, 0.7)
d = ImageDraw.Draw(img)

# 右侧数织棋盘卡片
cx, cy, size = 1330, 470, 760
d.rounded_rectangle([cx - size // 2, cy - size // 2, cx + size // 2, cy + size // 2], radius=18, fill=CARD, outline=(206, 196, 178), width=4)
step = size // 6
x0 = cx - size // 2; y0 = cy - size // 2
for i in range(1, 6):
    d.line([(x0 + i * step, y0), (x0 + i * step, y0 + size)], fill=GRID, width=3)
    d.line([(x0, y0 + i * step), (x0 + size, y0 + i * step)], fill=GRID, width=3)

cells = [(1, 3), (2, 3), (3, 3), (3, 1), (3, 2), (4, 3), (3, 4), (3, 5)]
for gx, gy in cells:
    px = x0 + gx * step; py = y0 + gy * step
    d.rounded_rectangle([px + 8, py + 8, px + step - 8, py + step - 8], radius=14, fill=INK)

for gx, gy in [(0, 0), (5, 0), (0, 5), (5, 5), (1, 1)]:
    px = x0 + gx * step; py = y0 + gy * step
    m = step // 2
    d.line([(px + 20, py + 20), (px + step - 20, py + step - 20)], fill=CROSS, width=8)
    d.line([(px + step - 20, py + 20), (px + 20, py + step - 20)], fill=CROSS, width=8)

# 标题：竖排「墨织」
kai = "C:/Windows/Fonts/simkai.ttf"
f_big = ImageFont.truetype(kai, 360)
for i, ch in enumerate("墨织"):
    bb = d.textbbox((0, 0), ch, font=f_big)
    ch_w = bb[2] - bb[0]
    d.text((190 + (360 - ch_w) / 2 - bb[0], 150 + i * 400), ch, font=f_big, fill=INK)

img.save("banner-1920x1080.png", "PNG")
print("banner", img.size)
