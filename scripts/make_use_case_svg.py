"""Generates docs/diagrams/use-case.svg (coordinates computed so lines never cross ellipses)."""
import pathlib
OUT = pathlib.Path(__file__).resolve().parents[1] / "docs" / "diagrams" / "use-case.svg"

core = [  # (title, subtitle, uses_ai, extension or None)
    ("Upload PDF / image", "", False, ("Extract text (OCR)", "pdf.js / Tesseract.js", "include")),
    ("Paste document text", "", False, ("Correct text & re-analyse", "", "extend")),
    ("View simple summary", "English / اردو", True, ("Listen to summary (voice)", "", "extend")),
    ("View key information", "dates, amounts, parties, duties", True, ("Add deadline reminder (.ics)", "", "extend")),
    ("Ask questions (chat)", "Urdu / Roman Urdu / English", True, ("Ask by voice (mic)", "", "extend")),
    ("Export summary as PDF", "English + Urdu", False, ("Download .txt / Print", "", "extend")),
    ("Open sample document", "", False, None),
    ("View / delete history", "", False, None),
    ("Turn Demo mode on / off", "saved outputs, works offline", False, None),
]
W, H = 1240, 900
LX, RX, RXR, RY = 410, 800, 150, 31   # left/right column centres, ellipse radii
top, step = 150, 82
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="Inter, Segoe UI, Arial, sans-serif">',
       '<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#475569"/></marker></defs>',
       f'<rect width="{W}" height="{H}" fill="#fff"/>',
       f'<text x="{W/2}" y="36" font-size="22" font-weight="800" text-anchor="middle" fill="#0f172a">KaghazAsaan – Use Case Diagram</text>',
       f'<rect x="235" y="62" width="740" height="{H-80}" rx="18" fill="#fff" stroke="#047857" stroke-width="2.5"/>',
       '<text x="605" y="92" font-size="17" font-weight="700" text-anchor="middle" fill="#047857">KaghazAsaan System</text>']

def ellipse(cx, cy, title, sub, primary):
    fill, stroke = ("#ecfdf5", "#047857") if primary else ("#f8fafc", "#64748b")
    s = [f'<ellipse cx="{cx}" cy="{cy}" rx="{RXR}" ry="{RY}" fill="{fill}" stroke="{stroke}" stroke-width="2"/>']
    title = title.replace("&", "&amp;")
    if sub:
        s.append(f'<text x="{cx}" y="{cy-7}" font-size="15" text-anchor="middle" dominant-baseline="middle" fill="#0f172a">{title}</text>')
        s.append(f'<text x="{cx}" y="{cy+13}" font-size="12.5" text-anchor="middle" dominant-baseline="middle" fill="#475569">{sub}</text>')
    else:
        s.append(f'<text x="{cx}" y="{cy}" font-size="15" text-anchor="middle" dominant-baseline="middle" fill="#0f172a">{title}</text>')
    return s

# actor (left)
ax, ay = 110, 470
svg += [f'<g stroke="#0f172a" stroke-width="2.5" fill="none"><circle cx="{ax}" cy="{ay-70}" r="20"/><line x1="{ax}" y1="{ay-50}" x2="{ax}" y2="{ay+10}"/>'
        f'<line x1="{ax-32}" y1="{ay-28}" x2="{ax+32}" y2="{ay-28}"/><line x1="{ax}" y1="{ay+10}" x2="{ax-26}" y2="{ay+55}"/><line x1="{ax}" y1="{ay+10}" x2="{ax+26}" y2="{ay+55}"/></g>',
        f'<text x="{ax}" y="{ay+82}" font-size="15" font-weight="700" text-anchor="middle" fill="#0f172a">Citizen / User</text>',
        f'<text x="{ax}" y="{ay+102}" font-size="12.5" text-anchor="middle" fill="#475569">(student, tenant,</text>',
        f'<text x="{ax}" y="{ay+118}" font-size="12.5" text-anchor="middle" fill="#475569">consumer, taxpayer)</text>']

# system actors (right)
def sysactor(cy, line1, line2, fill, stroke):
    return [f'<rect x="1050" y="{cy-42}" width="170" height="84" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="2"/>',
            f'<text x="1135" y="{cy-14}" font-size="15" font-weight="700" text-anchor="middle" fill="#0f172a">«system»</text>',
            f'<text x="1135" y="{cy+8}" font-size="13" text-anchor="middle" fill="#334155">{line1}</text>',
            f'<text x="1135" y="{cy+26}" font-size="13" text-anchor="middle" fill="#334155">{line2}</text>']
ai_y, ocr_y = 420, 150
svg += sysactor(ai_y, "Gemini / Groq", "free AI API", "#eff6ff", "#1d4ed8")
svg += sysactor(ocr_y + 10, "Tesseract.js / pdf.js", "(OCR in browser)", "#fef3c7", "#b45309")

lines = []
for i, (title, sub, ai, ext) in enumerate(core):
    cy = top + i * step
    svg += ellipse(LX, cy, title, sub, True)
    # actor association -> left edge of ellipse
    lines.append(f'<line x1="{ax+34}" y1="{ay-30 + (i-4)*6}" x2="{LX-RXR+2}" y2="{cy}" stroke="#334155" stroke-width="1.5"/>')
    if ext:
        etitle, esub, kind = ext
        svg += ellipse(RX, cy, etitle, esub, False)
        if kind == "include":   # base -> included
            lines.append(f'<line x1="{LX+RXR}" y1="{cy}" x2="{RX-RXR-2}" y2="{cy}" stroke="#475569" stroke-width="1.4" stroke-dasharray="6 5" marker-end="url(#arr)"/>')
        else:                   # extension -> base
            lines.append(f'<line x1="{RX-RXR}" y1="{cy}" x2="{LX+RXR+2}" y2="{cy}" stroke="#475569" stroke-width="1.4" stroke-dasharray="6 5" marker-end="url(#arr)"/>')
        lines.append(f'<text x="{(LX+RX)/2}" y="{cy+17}" font-size="12" font-style="italic" text-anchor="middle" fill="#475569">«{kind}»</text>')
    if ai:  # route: AI actor -> trunk x=1010 -> gap above row -> down onto ellipse top
        gy = cy - step / 2
        tx = 1000 + i * 8
        lines.append(f'<polyline points="1050,{ai_y-20+(i-2)*14} {tx},{ai_y-20+(i-2)*14} {tx},{gy} {LX+60},{gy} {LX+60},{cy-RY+1}" fill="none" stroke="#1d4ed8" stroke-width="1.5"/>')
# OCR system actor -> "Extract text" ellipse right edge
lines.append(f'<polyline points="1050,{ocr_y} {RX+RXR},{ocr_y}" fill="none" stroke="#b45309" stroke-width="1.5"/>')
svg += lines
svg.append('</svg>')
OUT.write_text("\n".join(svg), encoding="utf-8")
print("wrote", OUT)
