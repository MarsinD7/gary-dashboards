"""Build the published exercise page and its single-file download together.

The curated exercise bank is stored once inside the tracked ZIP. Reuse only its
JSON payload. All markup, styling, controls and storage logic come from source.
"""
import argparse
import io
import json
import re
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
ZIP = ROOT / "offline-training.zip"
MEMBER = "offline-training.html"


def inject(html, marker, contents):
    if html.count(marker) != 1:
        raise ValueError(f"Expected one {marker!r}")
    return html.replace(marker, contents)


def assemble():
    with ZipFile(ZIP) as archive:
        prior = archive.read(MEMBER).decode("utf8")
    payload = re.search(r'<script id="training-data" type="application/json">(.*?)</script>', prior, re.S)
    if not payload:
        raise ValueError("Missing exercise bank")
    bank = json.loads(payload[1])
    keys = [key for section in bank["sections"] for key in section["topics"]]
    if len(keys) != 200 or len(bank["sections"]) != 17 or set(keys) != set(bank["topics"]):
        raise ValueError("Exercise IDs do not match the 200-topic handbook")
    for key, row in bank["topics"].items():
        if key != row["key"] or len(row["steps"]) != 3 or not row["quiz"]:
            raise ValueError(f"Incomplete exercise {key}")
    html = (ROOT / "index.html").read_text(encoding="utf8")
    html = inject(html, "<!-- practice-styles -->",
                  "<style>\n"+(ROOT / "practice.css").read_text(encoding="utf8")+"</style>")
    html = inject(html, "<!-- practice-bank -->",
                  (ROOT / "guide.html").read_text(encoding="utf8")+payload[0])
    html = inject(html, "  /* practice-renderer */",
                  (ROOT / "practice.js").read_text(encoding="utf8"))
    html = inject(html, "<title>财务 Python 工作台 · 代码速查与实战</title>", "<title>财务 Python · 离线练习中心</title>")
    # No external resources on file://. Private sync is web-only and opt-in.
    html = re.sub(r'<script [^>]*src="\.\./shared/[^"]+"[^>]*></script>', '', html)
    return html.encode("utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    rendered = assemble()
    if args.check:
        with ZipFile(ZIP) as archive:
            if archive.namelist() != [MEMBER] or archive.read(MEMBER) != rendered:
                raise SystemExit("Run python3 python-handbook/build-offline.py")
    else:
        data = io.BytesIO()
        with ZipFile(data, mode="w") as archive:
            item = ZipInfo(MEMBER, (2026, 1, 1, 0, 0, 0))
            item.external_attr = 0o100644 << 16
            archive.writestr(item, rendered, compress_type=ZIP_DEFLATED, compresslevel=9)
        tmp = ZIP.with_suffix(".tmp")
        tmp.write_bytes(data.getvalue())
        tmp.replace(ZIP)
    print("Verified 17 sections, 200 exercises and 600 steps.")
