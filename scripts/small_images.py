"""
Makes the small web copies the site shows on cards and in galleries.

    python scripts/small_images.py          all pictures
    python scripts/small_images.py --new    only pictures without a small copy

Run it after changing a picture in assets/STARMER/_plated, assets/images/gallery
or assets/images/custom-gallery. apply_nameplate.py does it by itself.
"Big.jpg" gets the copy "Big.small.webp" next to it. The big one stays for the product page and the booklets.
"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FOLDERS = {"assets/STARMER/_plated": 720, "assets/images/gallery": 1000, "assets/images/custom-gallery": 1100}


def make(src, width=720):
    src = Path(src)
    out = src.with_name(src.stem + ".small.webp")
    im = Image.open(src).convert("RGB")
    im.thumbnail((width, width), Image.LANCZOS)
    im.save(out, "WEBP", quality=80, method=5)
    return out


if __name__ == "__main__":
    todo = [(p, w) for f, w in FOLDERS.items() for p in (ROOT / f).rglob("*") if p.suffix.lower() in (".jpg", ".jpeg", ".png")]
    if "--new" in sys.argv:
        todo = [(p, w) for p, w in todo if not p.with_name(p.stem + ".small.webp").exists()]
    with ThreadPoolExecutor(6) as pool:
        made = list(pool.map(lambda t: make(*t), todo))
    print(len(made), "small pictures,", round(sum(m.stat().st_size for m in made) / 1e6, 1), "MB, big ones", round(sum(p.stat().st_size for p, _ in todo) / 1e6, 1), "MB")
