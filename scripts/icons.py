"""Draws the icons: a page of text with a highlighted line under a magnifier. Needs Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw

S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle((0, 0, S - 1, S - 1), 220, fill='#1d4ed8')
d.rounded_rectangle((210, 150, 700, 850), 56, fill='#ffffff')
for y, right in ((270, 610), (390, 560)):
    d.rounded_rectangle((300, y, right, y + 52), 26, fill='#b9c7ee')
d.rounded_rectangle((300, 510, 480, 562), 26, fill='#f59e0b')
d.line((740, 780, 860, 900), fill='#ffffff', width=150)
d.line((740, 780, 860, 900), fill='#10224f', width=96)
d.ellipse((430, 460, 840, 870), fill='#ffffff')
d.ellipse((456, 486, 814, 844), fill='#10224f')
d.ellipse((512, 542, 758, 788), fill='#fff6ea')
d.rounded_rectangle((560, 639, 710, 691), 26, fill='#f59e0b')
out = Path(__file__).parent.parent / 'extension' / 'icons'
for size in (16, 32, 48, 128):
    img.resize((size, size), Image.LANCZOS).save(out / f'icon-{size}.png', optimize=True)
