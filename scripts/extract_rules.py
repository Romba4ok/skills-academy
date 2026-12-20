"""PDF правил -> src/data/rules.json (оригинальный текст без изменений).

Запуск: python scripts/extract_rules.py
Разметка документа: абзац начинается с красной строки (x >= 60), продолжение идёт
от левого поля, заголовки набраны жирным.
"""
import json
import re
from collections import Counter
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
PDF = ROOT / "public" / "worldskills-kazakhstan-rules.pdf"
OUT = ROOT / "src" / "data" / "rules.json"

BULLET = re.compile(r"^[\u25cf\u2022\uf0b7\uf02d\uf0a7]\s*")
POINT = re.compile(r"^(\d{1,2}(?:\.\d{1,2})+)\.?\s*")
SECTION = re.compile(r"^(\d{1,2})\s*\.?\s*([А-ЯЁ][А-ЯЁ ,]+)$")


def clean(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


# разрывы слов внутри узких ячеек таблиц
CELL_FIXES = {
    "ПРЕДВАРИТЕЛЬНА Я": "ПРЕДВАРИТЕЛЬНАЯ",
    "СОРЕВНОВАН ИЯ": "СОРЕВНОВАНИЯ",
    "Презентационна я": "Презентационная",
}


def fix_cell(c: str) -> str:
    c = clean(c)
    for a, b in CELL_FIXES.items():
        c = c.replace(a, b)
    return c


def merge_tables(sections):
    """Склеивает шапку из нескольких строк и таблицу, перенесённую на новую страницу."""
    for s in sections:
        out = []
        for b in s["blocks"]:
            if b["type"] == "table" and out and out[-1]["type"] == "table" \
                    and len(out[-1]["rows"][0]) == len(b["rows"][0]):
                out[-1]["rows"] += b["rows"]
            else:
                out.append(b)
        for b in out:
            if b["type"] != "table":
                continue
            first = next(i for i, r in enumerate(b["rows"]) if r[0].startswith(("Официальн", "Демонстр")))
            header = [clean(" ".join(col)) for col in zip(*b["rows"][:first])]
            b["rows"] = [header] + b["rows"][first:]
        s["blocks"] = out


def page_items(page):
    tables = page.find_tables().tables
    boxes = [pymupdf.Rect(t.bbox) for t in tables]
    spans = []
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            for s in line["spans"]:
                if not s["text"].strip() or s["origin"][1] > 810:
                    continue
                center = pymupdf.Rect(s["bbox"]).tl + (1, 3)
                if any(center in b for b in boxes):
                    continue
                spans.append(s)
    spans.sort(key=lambda s: s["origin"][1])
    rows = []
    for s in spans:
        if rows and abs(rows[-1][0] - s["origin"][1]) <= 3:
            rows[-1][1].append(s)
        else:
            rows.append((s["origin"][1], [s]))
    items = []
    for y, row in rows:
        row.sort(key=lambda s: s["origin"][0])
        text, end = "", None
        for s in row:
            if end is not None and s["bbox"][0] - end > 1.2 and not text.endswith(" "):
                text += " "
            text += s["text"]
            end = s["bbox"][2]
        items.append({
            "y": y,
            "x": row[0]["origin"][0],
            "bold": all("Bold" in s["font"] for s in row if s["text"].strip()),
            "text": clean(text),
        })
    for t in tables:
        cells = [[fix_cell(c or "") for c in r] for r in t.extract()]
        items.append({"y": t.bbox[1], "table": cells})
    return sorted(items, key=lambda i: i["y"])


def main():
    doc = pymupdf.open(PDF)
    sections, block = [], None
    point = ""

    def push(b):
        nonlocal block
        block = b
        sections[-1]["blocks"].append(b)

    for page in doc:
        for item in page_items(page):
            if "table" in item:
                push({"type": "table", "point": point, "rows": item["table"]})
                block = None
                continue
            text, x, bold = item["text"], item["x"], item["bold"]
            if not text:
                continue
            m = SECTION.match(text) if bold else None
            if m and int(m.group(1)) == len(sections) + 1:
                sections.append({"num": int(m.group(1)), "title": clean(m.group(2)), "blocks": []})
                point, block = m.group(1), None
                continue
            # перенос названия раздела на вторую строку
            if bold and sections and not sections[-1]["blocks"] and re.fullmatch(r"[А-ЯЁ ,]+", text):
                sections[-1]["title"] += " " + text
                continue
            numbered = POINT.match(text)
            is_point = bool(numbered) and x >= 60 and int(numbered.group(1).split(".")[0]) == len(sections)
            if is_point:
                point = numbered.group(1)
                body = text[numbered.end():]
                push({"type": "heading" if bold else "p", "point": point, "num": point, "text": body})
            elif BULLET.match(text):
                push({"type": "li", "point": point, "text": BULLET.sub("", text)})
            elif re.match(r"^\d\)", text) and x >= 60:
                push({"type": "li", "point": point, "text": text})
            elif block is None or x >= 60 or (bold and block["type"] != "heading") or (
                not bold and block["type"] == "heading"
            ):
                push({"type": "heading" if bold else "p", "point": point, "text": text})
            else:
                block["text"] = clean(block["text"] + " " + text)

    merge_tables(sections)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(sections, ensure_ascii=False, indent=1), encoding="utf-8")
    verify(doc, sections)


def verify(doc, sections):
    """Все буквенные слова PDF должны попасть в JSON."""
    word = re.compile(r"[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]+")
    src = Counter(w for p in doc for w in word.findall(p.get_text()))
    parts = []
    for s in sections:
        parts.append(s["title"])
        for b in s["blocks"]:
            parts.append(b.get("text", ""))
            parts += [c for r in b.get("rows", []) for c in r]
    got = Counter(word.findall(" ".join(parts)))
    missing = src - got
    print(f"sections={len(sections)} blocks={sum(len(s['blocks']) for s in sections)} "
          f"words={sum(src.values())} missing={sum(missing.values())}")
    if missing:
        print("missing:", dict(missing.most_common(40)))


if __name__ == "__main__":
    main()
