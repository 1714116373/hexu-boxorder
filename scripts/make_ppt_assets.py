#!/usr/bin/env python3
"""Generate cover crop and QR image for the defense deck."""
from pathlib import Path
from PIL import Image, ImageDraw
import qrcode

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "docs" / "assets"

# Title-slide art: a clean 2x capture of the actual homepage dieline card (floating notes removed).
raw = ASSETS / "slide-title-dieline-raw.png"
if raw.exists():
    im = Image.open(raw).convert("RGB")
    # tiny inset removes the cream bleed at the anti-aliased outer edge; mask restores rounded corners.
    inset = 2
    crop = im.crop((inset, inset, im.width - inset, im.height - inset)).convert("RGBA")
    mask = Image.new("L", crop.size, 0)
    radius = int(round(32 * (im.width / 582)))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, crop.width - 1, crop.height - 1), radius=radius, fill=255)
    crop.putalpha(mask)
    crop.save(ASSETS / "slide-title-dieline.png")
    print("clean title crop", crop.size)
else:
    raise SystemExit("run capture-title-art.mjs first")

# QR code: dark pine on warm paper with generous quiet zone.
qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=14, border=2)
qr.add_data("https://hexu-boxorder-24121006-24120985.deed.page/")
qr.make(fit=True)
img = qr.make_image(fill_color="#173A31", back_color="#FFFDF7").convert("RGB")
img.save(ASSETS / "online-qr.png")
print("title crop", crop.size, "QR", img.size)
