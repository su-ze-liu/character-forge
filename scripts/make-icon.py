"""生成应用图标：紫色渐变圆角方块 + 四角星。输出 build/icon.png 与 build/icon.ico。"""
import math
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "..", "build")
os.makedirs(OUT, exist_ok=True)
SIZE = 512
SS = 4  # 超采样倍数，边缘更干净

W = SIZE * SS
img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# 背景：圆角方块 + 由紫到粉的对角渐变
radius = int(W * 0.22)
grad = Image.new("RGB", (W, W))
gp = grad.load()
c1 = (150, 108, 255)
c2 = (255, 150, 202)
for y in range(W):
    for x in range(W):
        t = (x / W * 0.65 + y / W * 0.35)
        gp[x, y] = (
            int(c1[0] + (c2[0] - c1[0]) * t),
            int(c1[1] + (c2[1] - c1[1]) * t),
            int(c1[2] + (c2[2] - c1[2]) * t),
        )

mask = Image.new("L", (W, W), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, W - 1, W - 1], radius=radius, fill=255)
img.paste(grad, (0, 0), mask)

# 内层柔光：上半部提亮
glow = Image.new("L", (W, W), 0)
ImageDraw.Draw(glow).ellipse(
    [-int(W * 0.25), -int(W * 0.55), int(W * 1.15), int(W * 0.55)], fill=70
)
white = Image.new("RGBA", (W, W), (255, 255, 255, 255))
img = Image.composite(white, img, glow.point(lambda v: v // 3)) if False else img
img.paste(white, (0, 0), glow.point(lambda v: int(v * 0.28)))
d = ImageDraw.Draw(img)

# 四角星（向内凹的曲线四边）
cx = cy = W / 2
R = W * 0.30
r = W * 0.075
pts = []
for i in range(8):
    ang = math.pi / 4 * i - math.pi / 2
    rad = R if i % 2 == 0 else r
    pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
d.polygon(pts, fill=(255, 255, 255, 240))

# 小副星
sx, sy = W * 0.735, W * 0.735
Rs, rs = W * 0.085, W * 0.022
pts2 = []
for i in range(8):
    ang = math.pi / 4 * i - math.pi / 2
    rad = Rs if i % 2 == 0 else rs
    pts2.append((sx + rad * math.cos(ang), sy + rad * math.sin(ang)))
d.polygon(pts2, fill=(255, 255, 255, 210))

icon = img.resize((SIZE, SIZE), Image.LANCZOS)
png_path = os.path.join(OUT, "icon.png")
icon.save(png_path)
icon.save(
    os.path.join(OUT, "icon.ico"),
    sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)
# 单文件应用里当 favicon 用的小图
icon.resize((64, 64), Image.LANCZOS).save(os.path.join(OUT, "icon-64.png"))
print("wrote", png_path, "+ icon.ico + icon-64.png")
