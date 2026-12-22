#!/usr/bin/env python3
"""Regenerate src/lib/urduLexicon.ts from two MIT-licensed data sources.

  * Dragon745/urdu-roman-dictionary — Urdu -> Roman word pairs (MIT)
    https://github.com/Dragon745/urdu-roman-dictionary
  * khazeena/Urdu-ngrams — Urdu unigram frequencies from a news/book corpus (MIT)
    https://github.com/khazeena/Urdu-ngrams

Roman keys are lowercased and stripped to a-z. Candidates sharing a key are
sorted by corpus frequency; the top six are kept. Keys whose candidates never
occur in the corpus go to URDU_RARE_LEXICON (single top entry) and are offered
after the rule-based candidates so they cannot hurt common-word accuracy.

Usage:  python3 scripts/build-urdu-lexicon.py
"""
import collections
import json
import re
import tempfile
import urllib.request
import zipfile
from pathlib import Path

DICT_URL = "https://raw.githubusercontent.com/Dragon745/urdu-roman-dictionary/main/datasets/urdu_roman_dict.json"
FREQ_ZIP_URL = "https://raw.githubusercontent.com/khazeena/Urdu-ngrams/master/eins-s.csv.zip"
OUT = Path(__file__).resolve().parent.parent / "src" / "lib" / "urduLexicon.ts"


def download(url: str, dest: Path) -> None:
    print("fetching", url)
    urllib.request.urlretrieve(url, dest)


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        dict_path = tmp / "urdu_roman_dict.json"
        zip_path = tmp / "eins-s.csv.zip"
        download(DICT_URL, dict_path)
        download(FREQ_ZIP_URL, zip_path)

        with zipfile.ZipFile(zip_path) as zf:
            csv_name = next(n for n in zf.namelist() if n.endswith(".csv"))
            freq_raw = zf.read(csv_name).decode("utf-8", "replace")
        freq: dict[str, int] = {}
        for line in freq_raw.splitlines():
            parts = line.split("\t")
            if len(parts) == 2:
                try:
                    freq[parts[0]] = int(parts[1])
                except ValueError:
                    pass

        pairs = json.loads(dict_path.read_text(encoding="utf-8"))
        inv: dict[str, dict[str, int]] = collections.defaultdict(dict)
        for urdu, roman in pairs.items():
            if "_" in roman or " " in roman:
                continue  # multi-word entries are not single-token lookups
            key = re.sub(r"[^a-z]", "", roman.lower())
            if not key or len(key) > 30:
                continue
            inv[key][urdu] = freq.get(urdu, 0)

    main_lex: dict[str, str] = {}
    rare_lex: dict[str, str] = {}
    for key, cands in inv.items():
        ranked = sorted(cands.items(), key=lambda kv: (-kv[1], kv[0]))
        if ranked[0][1] > 0:
            main_lex[key] = "|".join(u for u, f in ranked[:6] if f > 0)
        else:
            rare_lex[key] = ranked[0][0]

    body = (
        "// AUTO-GENERATED — do not edit by hand.\n"
        "// Sources: Dragon745/urdu-roman-dictionary (MIT),\n"
        "// khazeena/Urdu-ngrams unigram frequencies (MIT).\n"
        "// Regenerate with: python3 scripts/build-urdu-lexicon.py\n"
        "export const URDU_FREQ_LEXICON: Record<string, string> = "
        + json.dumps(main_lex, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
        "export const URDU_RARE_LEXICON: Record<string, string> = "
        + json.dumps(rare_lex, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    OUT.write_text(body, encoding="utf-8")
    print(f"wrote {OUT} ({len(main_lex)} frequent keys, {len(rare_lex)} rare keys)")


if __name__ == "__main__":
    main()
