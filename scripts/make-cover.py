from PIL import Image, ImageDraw, ImageFont

W, H = 600, 900
BG = (239, 231, 215)
INK = (43, 43, 40)
SEAL = (168, 56, 44)
MUTED = (150, 141, 124)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

# 淡墨底纹光晕
fog = Image.new("RGB", (W, H), BG)
fd = ImageDraw.Draw(fog)
fd.ellipse([-200, 560, 420, 1080], fill=(230, 222, 205))
fd.ellipse([240, 640, 820, 1120], fill=(233, 226, 210))
img = Image.blend(img, fog, 0.65)
d = ImageDraw.Draw(img)

# 顶部数织网格纹理（代表玩法）
grid = (221, 212, 194)
for x in range(0, W + 1, 75):
    d.line([(x, 0), (x, 430)], fill=grid, width=1)
for y in range(0, 431, 75):
    d.line([(0, y), (W, y)], fill=grid, width=1)
# 少量墨块与叉，暗示推理
for bx, by in [(22, 22), (97, 172), (497, 22), (522, 247), (22, 322), (472, 397)]:
    d.rounded_rectangle([bx + 6, by + 6, bx + 69, by + 69], radius=10, fill=INK)
for bx, by in [(97, 22), (472, 172), (22, 472)]:
    d.line([(bx + 14, by + 14), (bx + 61, by + 61)], fill=(176, 166, 148), width=5)
    d.line([(bx + 61, by + 14), (bx + 14, by + 61)], fill=(176, 166, 148), width=5)

# 底部山峦
d.polygon([(-40, 900), (110, 700), (250, 860), (360, 690), (520, 830), (640, 740), (640, 900)], fill=(226, 217, 199))
d.polygon([(-40, 900), (60, 790), (180, 880), (300, 780), (430, 870), (560, 800), (640, 850), (640, 900)], fill=(215, 205, 186))

# 主 LOGO：竖排 墨织
kai = "C:/Windows/Fonts/simkai.ttf"
f_logo = ImageFont.truetype(kai, 232)
f_sub = ImageFont.truetype(kai, 38)
f_seal = ImageFont.truetype(kai, 56)

for i, ch in enumerate("墨织"):
    bb = d.textbbox((0, 0), ch, font=f_logo)
    w = bb[2] - bb[0]
    d.text(((W - w) / 2 - bb[0] + 4, 120 + i * 250), ch, font=f_logo, fill=INK)

# 只保留游戏标题「墨织」：平台要求封面不得出现标题以外的文案

img.save("cover-600x900.png", "PNG")
print("cover", img.size)
