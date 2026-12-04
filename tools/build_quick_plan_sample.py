"""Makes the quick pool plan sample pictures in images/samples/ from the four sheet PDFs plotted by BricsCAD.

Usage (from the repository root; the PDFs are not kept in this repository):
  python3 -I tools/build_quick_plan_sample.py /path/to/P-1.pdf /path/to/P-2.pdf /path/to/P-3.pdf /path/to/P-4.pdf

The sheets are vector PDFs, one sheet per file, in the order listed in tools/data/quick-plan-sample.json.
Needs poppler's `pdftoppm` and Pillow with WebP support. Writes the same files as tools/build_sample_sheets.py:
  quick-plan-<nn>.webp (3200 px), quick-plan-<nn>-1600.webp, quick-plan-lead-720/1200.webp, quick-plan-detail-<n>.webp
The set is a made-up demonstration: no client, address or engineer appears on it. Check every sheet before it is published.
"""
import json, re, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'images/samples'
SHEET_W = 3200
CROP_RATIO = 1.6          # width / height of every close-up, as on the other sample sets


def webp(im, path, quality):
    im.save(path, 'WEBP', quality=quality, method=6)
    return path.stat().st_size


def crop(page, box, width):
    x0, y0, wf = box
    w, h = page.size
    cw = round(wf*w)
    ch = round(cw/CROP_RATIO)
    x, y = round(x0*w), round(y0*h)
    if x+cw > w or y+ch > h:
        raise SystemExit(f'crop {box} runs off the sheet')
    return page.crop((x, y, x+cw, y+ch)).resize((width, round(width/CROP_RATIO)), Image.LANCZOS)


def main():
    s = json.loads((ROOT/'tools/data/quick-plan-sample.json').read_text())
    key, pdfs = s['key'], sys.argv[1:]
    if len(pdfs) != len(s['sheets']):
        raise SystemExit(f'{len(pdfs)} PDFs given, {len(s["sheets"])} sheets listed')
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.iterdir():
        if re.fullmatch(re.escape(key)+r'-(\d\d|\d\d-1600|lead-\d+|detail-\d+)\.webp', old.name):
            old.unlink()
    total, pages = 0, []
    with tempfile.TemporaryDirectory() as tmp:
        for n, pdf in enumerate(pdfs, 1):
            # Rendered straight from the vector plot at twice the published width, then reduced: sharper lines and text.
            subprocess.run(['pdftoppm', '-png', '-singlefile', '-scale-to-x', str(SHEET_W*2), '-scale-to-y', '-1', pdf, str(Path(tmp)/f'p{n}')], check=True)
            pages.append(Image.open(Path(tmp)/f'p{n}.png').convert('RGB'))
    for n, page in enumerate(pages, 1):
        h = round(page.height*SHEET_W/page.width)
        if abs(h-s['sheet_px'][1]) > 1:
            raise SystemExit(f'sheet {n}: {SHEET_W}x{h}, quick-plan-sample.json says {s["sheet_px"]}')
        total += webp(page.resize((SHEET_W, s['sheet_px'][1]), Image.LANCZOS), OUT/f'{key}-{n:02d}.webp', 72)
        total += webp(page.resize((1600, int(s['sheet_px'][1]*1600/SHEET_W + 0.5)), Image.LANCZOS), OUT/f'{key}-{n:02d}-1600.webp', 82)
    lead = pages[s['lead']['sheet']-1]
    total += webp(crop(lead, s['lead']['box'], 1200), OUT/f'{key}-lead-1200.webp', 76)
    total += webp(crop(lead, s['lead']['box'], 720), OUT/f'{key}-lead-720.webp', 78)
    for i, d in enumerate(s['details'], 1):
        total += webp(crop(pages[d['sheet']-1], d['box'], 440), OUT/f'{key}-detail-{i}.webp', 78)
    print(key, len(pages), 'sheets,', round(total/1024/1024, 2), 'MB')


if __name__ == '__main__':
    main()
