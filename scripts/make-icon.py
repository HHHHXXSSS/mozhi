from PIL import Image, ImageDraw, ImageFont

# 《墨织》应用图标：朱砂印框 + 竖排楷体「墨织」。
# 图标上的字必须与游戏名「墨织」一致（此前写的是「墨」+「数织」，容易和游戏名对不上）。
W = H = 512
BG = (239, 231, 215)
INK = (43, 43, 40)
SEAL = (168, 56, 44)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

# 印章式外框：加粗一点，缩到 48px 时仍能看见红框
margin = 40
d.rectangle([margin, margin, W - margin, H - margin], outline=SEAL, width=12)

font_path = "C:/Windows/Fonts/simkai.ttf"
font = ImageFont.truetype(font_path, 190)

chars = ["墨", "织"]
gap = 34
# 先量出两字的总高，再整体居中
boxes = [d.textbbox((0, 0), ch, font=font) for ch in chars]
heights = [b[3] - b[1] for b in boxes]
widths = [b[2] - b[0] for b in boxes]
total_h = sum(heights) + gap
top = (H - total_h) / 2

y = top
for ch, box, h, w in zip(chars, boxes, heights, widths):
    x = (W - w) / 2 - box[0]
    d.text((x, y - box[1]), ch, font=font, fill=INK)
    y += h + gap

img.save("icon-512.png", "PNG")
print("icon-512.png", Image.open("icon-512.png").size)
