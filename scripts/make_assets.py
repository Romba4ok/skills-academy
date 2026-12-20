"""Вырезает иллюстрации из макетов references/ в public/img (без текста и элементов UI)."""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "references"
OUT = ROOT / "public" / "img"

CROPS = {
    "hero": ("a5bdf52f", (598, 89, 1585, 527)),
    "competitor": ("a5bdf52f", (55, 632, 402, 853)),
    "expert": ("a5bdf52f", (806, 632, 1168, 853)),
    "workshop": ("1c9dc38e", (944, 190, 1561, 531)),
    "books": ("1c9dc38e", (300, 50, 432, 165)),
    "question": ("1c9dc38e", (304, 662, 440, 782)),
}

OUT.mkdir(parents=True, exist_ok=True)
for name, (prefix, box) in CROPS.items():
    source = next(REF.glob(f"{prefix}*.png"))
    Image.open(source).convert("RGB").crop(box).save(OUT / f"{name}.webp", quality=90, method=6)
    print(name, box[2] - box[0], "x", box[3] - box[1])
