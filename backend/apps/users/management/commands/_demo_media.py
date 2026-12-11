"""Local images and files for `seed_demo_data`, all stored under MEDIA_ROOT/demo/.

Everything is drawn with Pillow (covers, initials fallback) or downloaded once (DiceBear
"notionists" avatars, CC0) and then reused: files are named deterministically and only made when
missing, so the hourly reset needs no network and copies nothing.
"""

import hashlib
import io
import textwrap
import urllib.parse
import urllib.request
from pathlib import Path

from django.conf import settings

DEMO_DIR = "demo"
PNG_SIGNATURE = bytes([0x89]) + b"PNG"
AVATAR_URL = (
    "https://api.dicebear.com/9.x/notionists/png?size=256&backgroundType=solid"
    "&backgroundColor={bg}&seed={seed}"
)
AVATAR_BACKGROUNDS = ["b6e3f4", "c0aede", "d1d4f9", "ffd5dc", "ffdfbf", "d9f2e6", "c7ede4", "f6e7c1"]

# Accent per specialty, on the brand's deep-teal base.
ACCENTS = {
    "scraping": "#2A9D8F", "pricing": "#E9C46A", "shopify": "#95BF47", "django": "#44B78B",
    "apis": "#4F8EF7", "automation": "#F4A261", "pipelines": "#7C83FD", "analytics": "#E76F51",
    "fullstack": "#38BDF8", "ml": "#C084FC",
}
BASE_DARK = (8, 32, 30)      # #08201E
BASE_MID = (14, 74, 68)      # #0E4A44, the brand's deep teal band
# 1.6:1 with a safe area (x 130–1070, y 70–680): cards crop anywhere from 1.6:1 to 16:9.
W, H = 1200, 750
LEFT = 130


def _abs(rel):
    return Path(settings.MEDIA_ROOT) / rel


def _font(size):
    from PIL import ImageFont

    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # Pillow < 10.1
        return ImageFont.load_default()


def _hex(color):
    color = color.lstrip("#")
    return tuple(int(color[i:i + 2], 16) for i in (0, 2, 4))


def _write(rel, data, force=False):
    path = _abs(rel)
    if path.exists() and not force:
        return rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return rel


# ── avatars ────────────────────────────────────────────────────────────────────────────────

def _initials_png(first, last, color):
    from PIL import Image, ImageDraw

    img = Image.new("RGB", (256, 256), f"#{color}")
    draw = ImageDraw.Draw(img)
    font = _font(110)
    text = f"{first[:1]}{last[:1]}".upper()
    box = draw.textbbox((0, 0), text, font=font)
    draw.text(((256 - box[2] - box[0]) / 2, (256 - box[3] - box[1]) / 2), text, fill="#0f172a", font=font)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def avatar(username, first, last, force=False, log=None):
    """demo/avatars/<username>.png: DiceBear illustration, or initials when offline."""
    rel = f"{DEMO_DIR}/avatars/{username}.png"
    if _abs(rel).exists() and not force:
        return rel
    digest = int(hashlib.sha1(username.encode()).hexdigest(), 16)
    color = AVATAR_BACKGROUNDS[digest % len(AVATAR_BACKGROUNDS)]
    url = AVATAR_URL.format(bg=color, seed=urllib.parse.quote(f"{first} {last}"))
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "seed-demo-data"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = resp.read()
        if not data.startswith(PNG_SIGNATURE):
            raise ValueError("not a PNG")
    except Exception as exc:  # offline or blocked: draw one locally
        if log:
            log(f"Avatar download failed for {username} ({exc}); using initials.")
        data = _initials_png(first, last, color)
    return _write(rel, data, force=True)


# ── covers ─────────────────────────────────────────────────────────────────────────────────

def _motif(draw, kind, accent, seed):
    """A simple shape on the right that tells services, case studies and posts apart."""
    a = accent + (255,)
    soft = (255, 255, 255, 46)
    x0, y0 = 710, 200
    if kind == "service":  # rising bars
        for i in range(6):
            h = 60 + ((seed >> (i * 3)) % 7) * 28 + i * 14
            draw.rounded_rectangle([x0 + i * 58, y0 + 330 - h, x0 + i * 58 + 38, y0 + 330], radius=8,
                                   fill=a if i == 5 else soft)
    elif kind == "case":  # before/after line chart
        pts = []
        for i in range(8):
            y = y0 + 300 - i * 34 - ((seed >> i) % 5) * 8
            pts.append((x0 + i * 48, y))
        draw.line(pts, fill=a, width=7, joint="curve")
        for p in pts:
            draw.ellipse([p[0] - 7, p[1] - 7, p[0] + 7, p[1] + 7], fill=a)
        draw.line([(x0, y0 + 330), (x0 + 340, y0 + 330)], fill=soft, width=3)
    else:  # post: editor window with code lines
        draw.rounded_rectangle([x0 - 10, y0, x0 + 360, y0 + 330], radius=18, outline=soft, width=3)
        for i, c in enumerate(((255, 95, 86), (255, 189, 46), (39, 201, 63))):
            draw.ellipse([x0 + 12 + i * 24, y0 + 16, x0 + 26 + i * 24, y0 + 30], fill=c + (220,))
        for i in range(7):
            w = 120 + ((seed >> (i * 2)) % 6) * 32
            indent = 24 if i in (2, 3, 5) else 0
            draw.rounded_rectangle([x0 + 20 + indent, y0 + 60 + i * 36, x0 + 20 + indent + w, y0 + 74 + i * 36],
                                   radius=7, fill=a if i % 3 == 0 else soft)


def cover(kind, key, title, label, specialty, force=False):
    """demo/covers/<kind>/<key>.png, 1200x750, in the brand's deep teal with a specialty accent."""
    from PIL import Image, ImageDraw

    rel = f"{DEMO_DIR}/covers/{kind}/{key}.png"
    if _abs(rel).exists() and not force:
        return rel
    accent = _hex(ACCENTS.get(specialty, "#2A9D8F"))
    seed = int(hashlib.sha1(f"{kind}:{key}".encode()).hexdigest(), 16)

    # Diagonal gradient, dark → deep teal: blend a left-right and a top-bottom ramp as the mask.
    vertical = Image.linear_gradient("L").resize((W, H))
    horizontal = Image.linear_gradient("L").rotate(90, expand=True).resize((W, H))
    mask = Image.blend(horizontal, vertical, 0.45)
    img = Image.composite(Image.new("RGB", (W, H), BASE_MID), Image.new("RGB", (W, H), BASE_DARK), mask)
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for gx in range(0, W, 40):
        draw.line([(gx, 0), (gx, H)], fill=(255, 255, 255, 12))
    for gy in range(0, H, 40):
        draw.line([(0, gy), (W, gy)], fill=(255, 255, 255, 12))
    draw.ellipse([780, -200, 1380, 400], fill=(255, 255, 255, 10))
    _motif(draw, kind, accent, seed)

    chip_font, title_font, foot_font = _font(26), _font(54), _font(24)
    chip = label.upper()
    cb = draw.textbbox((0, 0), chip, font=chip_font)
    draw.rounded_rectangle([LEFT, 96, LEFT + cb[2] + 36, 96 + cb[3] + 24], radius=22, fill=accent + (235,))
    draw.text((LEFT + 18, 106), chip, font=chip_font, fill=BASE_DARK + (255,))

    lines = textwrap.wrap(title, width=20)[:4]
    if len(textwrap.wrap(title, width=20)) > 4:
        lines[-1] = lines[-1].rstrip(" ,.:") + "…"
    y = 200
    for line in lines:
        draw.text((LEFT, y), line, font=title_font, fill=(255, 255, 255, 255))
        y += 68
    draw.rectangle([LEFT, H - 128, LEFT + 60, H - 124], fill=accent + (255,))
    draw.text((LEFT, H - 112), "Dr Python Solutions", font=foot_font, fill=(255, 255, 255, 190))

    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return _write(rel, buf.getvalue(), force=True)


# ── project files ──────────────────────────────────────────────────────────────────────────

def text_file(name, body, force=False):
    """demo/files/<name>: small text deliverables attached to seeded projects."""
    return _write(f"{DEMO_DIR}/files/{name}", body.encode("utf-8"), force=force)


def size_label(rel):
    size = _abs(rel).stat().st_size
    return f"{size / 1024:.1f} KB" if size >= 1024 else f"{size} B"
