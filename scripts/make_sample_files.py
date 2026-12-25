"""Creates sample input files for testing OCR (fictional documents).
Usage: python scripts/make_sample_files.py
"""
import re, pathlib, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "client" / "public" / "samples"
OUT.mkdir(parents=True, exist_ok=True)
src = (ROOT / "client" / "src" / "data" / "samples.js").read_text(encoding="utf-8")

def sample(name):
    return re.search(r"const %s = `(.*?)`;" % name, src, re.S).group(1)

FONT = "C:/Windows/Fonts/times.ttf"
BOLD = "C:/Windows/Fonts/timesbd.ttf"

def wrap(draw, text, font, width):
    lines = []
    for para in text.split("\n"):
        if not para.strip():
            lines.append("")
            continue
        cur = ""
        for w in para.split(" "):
            t = (cur + " " + w).strip()
            if draw.textlength(t, font=font) <= width:
                cur = t
            else:
                lines.append(cur)
                cur = w
        lines.append(cur)
    return lines

def render_page(text, scan=False):
    W, H = 1654, 2339  # A4 @ 200 dpi
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, 30)
    fb = ImageFont.truetype(BOLD, 32)
    y = 120
    for i, line in enumerate(wrap(d, text, f, W - 240)):
        is_head = line.isupper() and len(line) > 3
        d.text((120, y), line, fill=(20, 20, 20), font=fb if is_head else f)
        y += 44 if line else 26
    if scan:  # make it look like a phone photo / scan
        img = img.rotate(0.6, expand=False, fillcolor="white", resample=Image.BICUBIC)
        img = img.filter(ImageFilter.GaussianBlur(0.6))
        px = img.load()
        rnd = random.Random(7)
        for _ in range(9000):
            x, yy = rnd.randrange(W), rnd.randrange(H)
            v = rnd.randrange(170, 235)
            px[x, yy] = (v, v, v)
    return img

bill = sample("billText")
tax = sample("taxText")

# 1) photo of a notice (PNG) - for Tesseract OCR test
render_page(bill, scan=True).save(OUT / "electricity-notice-photo.png")

# 2) digital PDF with a real text layer - for pdf.js test
c = canvas.Canvas(str(OUT / "tax-notice-digital.pdf"), pagesize=A4)
w, h = A4
y = h - 60
for para in tax.split("\n"):
    words, line = para.split(" "), ""
    for word in words + [None]:
        if word is None or c.stringWidth((line + " " + word).strip(), "Times-Roman", 11) > w - 120:
            c.setFont("Times-Bold" if line.isupper() and len(line) > 3 else "Times-Roman", 11)
            c.drawString(60, y, line.strip()); y -= 15
            if y < 60: c.showPage(); y = h - 60
            line = word or ""
        else:
            line = (line + " " + word).strip()
    if not para.strip(): y -= 6
c.save()

# 3) scanned PDF (image only, no text layer) - for pdf.js + OCR fallback test
img = render_page(bill, scan=True)
c = canvas.Canvas(str(OUT / "electricity-notice-scanned.pdf"), pagesize=A4)
c.drawImage(ImageReader(img), 0, 0, width=w, height=h)
c.save()
print("created:", *sorted(p.name for p in OUT.iterdir()))
