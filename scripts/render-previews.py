"""Превью одностраничных учебных счетов.

python -m pip install pypdfium2==5.13.0 Pillow==13.0.0
python scripts/render-previews.py
python scripts/render-previews.py --check
"""

import argparse
from pathlib import Path

import pypdfium2 as pdfium
from PIL import Image


PUBLIC = Path(__file__).resolve().parents[1] / "public"


def render(source: Path) -> Image.Image:
    with pdfium.PdfDocument(source) as document:
        if len(document) != 1:
            raise ValueError(f"{source.name} должен содержать одну страницу")
        # 216 точек на дюйм. Масштабируем при рендеринге векторного документа.
        return document[0].render(scale=3).to_pil().convert("RGB")


def main() -> None:
    parser = argparse.ArgumentParser(description="Собрать превью счетов в WebP без потерь.")
    parser.add_argument("--check", action="store_true", help="Сверить с PDF без записи файлов.")
    args = parser.parse_args()
    sources = sorted((PUBLIC / "materials").glob("invoice-*.pdf"))
    if not sources:
        parser.error("В public/materials нет счетов")
    folder = PUBLIC / "previews"
    if not args.check:
        folder.mkdir(exist_ok=True)
    if {p.stem for p in folder.glob("*.webp")} - {p.stem for p in sources}:
        parser.error("В public/previews есть изображения без соответствующего PDF")

    for source in sources:
        path = folder / (source.stem + ".webp")
        pixels = render(source)
        if not args.check:
            pixels.save(path, format="WEBP", lossless=True, method=6)
        if not path.is_file():
            parser.error(f"Отсутствует {path.name}")
        with Image.open(path, formats=["WEBP"]) as preview:
            if (
                preview.size != pixels.size
                or preview.mode != pixels.mode
                or preview.tobytes() != pixels.tobytes()
            ):
                parser.error(f"{path.name} отличается от страницы {source.name}")
        print(f"{path.name}  {pixels.width}x{pixels.height}  OK")


if __name__ == "__main__":
    main()
