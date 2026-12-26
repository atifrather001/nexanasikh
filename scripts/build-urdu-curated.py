#!/usr/bin/env python3
"""Regenerate public/language/curated.json.gz from a NexaPage checkout.

NexaPage (github.com/atifrather001/NexaPage) is where the Roman Urdu reader and
its reviewed word lists are developed. This writes those lists out so
src/lib/urduEngine.ts can use them. The other files in public/language are
unchanged copies from NexaPage's nexapage/assets/language folder.

Usage:  python3 scripts/build-urdu-curated.py ../NexaPage
"""
import gzip
import json
import sys
from pathlib import Path

nexapage = Path(sys.argv[1] if len(sys.argv) > 1 else "../NexaPage").resolve()
sys.path.insert(0, str(nexapage))
from nexapage.urdu import CORRECTIONS, curated_vocabulary  # noqa: E402

# Everyday words NexaPage's lists don't have yet.
EXTRA = {"sabar": "صبر", "chutti": "چھٹی", "chuttiyan": "چھٹیاں"}

roman, inflections = curated_vocabulary()
for word, urdu in EXTRA.items():
    roman.setdefault(word, [urdu])
data = json.dumps(
    {"roman": roman, "inflections": inflections, "corrections": CORRECTIONS},
    ensure_ascii=False, separators=(",", ":"))
out = Path(__file__).resolve().parent.parent / "public" / "language" / "curated.json.gz"
out.write_bytes(gzip.compress(data.encode("utf-8"), mtime=0))
print(f"wrote {out} ({len(roman)} spellings, {len(inflections)} inflected forms)")
