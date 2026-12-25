"""Crops app screenshots into readable slide images (docs/slides/assets)."""
import pathlib
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]
S = ROOT / "docs" / "screenshots"
OUT = ROOT / "docs" / "slides" / "assets"
OUT.mkdir(parents=True, exist_ok=True)
CROPS = {  # name: (source, (left, top, right, bottom)) in screenshot pixels
    "home": ("01-home.png", (80, 0, 1360, 730)),
    "summary-en": ("02-summary-en.png", (90, 110, 1350, 900)),
    "summary-ur": ("03-summary-ur.png", (625, 185, 1345, 900)),
    "keyinfo": ("04-key-info.png", (625, 250, 1345, 1130)),
    "chat": ("05-chat.png", (625, 185, 1345, 900)),
    "export": ("07-export.png", (625, 185, 1345, 900)),
    "ocr": ("09-ocr-image.png", (95, 110, 1345, 900)),
    "ai": ("13-ai-summary.png", (90, 110, 1350, 900)),
    "fallback": ("16-rate-limit.png", (90, 110, 1350, 640)),
    "mobile": ("18-mobile.png", (0, 0, 780, 1500)),
    # real Gemini results on test documents (fictional roll slip and gas bill)
    "slip-glance": ("21-live-roll-slip.png", (642, 392, 1328, 1108)),
    "slip-workspace": ("21-live-roll-slip.png", (95, 120, 1345, 790)),
    "bill-glance": ("22-live-gas-bill.png", (642, 392, 1328, 722)),
    "bill-workspace": ("22-live-gas-bill.png", (95, 120, 1345, 1045)),
}
for name, (src, box) in CROPS.items():
    im = Image.open(S / src).convert("RGB")
    l, t, r, b = box
    im.crop((l, t, min(r, im.width), min(b, im.height))).save(OUT / f"{name}.png", optimize=True)
    print(name, im.size)
