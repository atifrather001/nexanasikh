# Nexanasikh Roman Urdu language data

Nexanasikh's own code is MIT-licensed. The data files in this folder keep the
licenses below. They were prepared for NexaPage and are copied from it
unchanged, apart from `curated.json.gz`. The scripts named below are in NexaPage.
Everything runs on your computer; nothing you type is sent anywhere.

## Reviewed spellings

- `curated.json.gz` holds NexaPage's reviewed Roman spellings, word endings and
  corrections, built by `scripts/build-urdu-curated.py`.
  Copyright (c) 2026 NexaSecure Cloud and AI, MIT License.

## Urdu spellchecking dictionary

- Original: Urdu Dictionary 0.64 by Kashif Aqeel and contributors (CRULP and
  Urdu Mehfil). Source archive: https://github.com/gooselinux/hunspell-ur/blob/master/UrduDictionary.xpi
  (Git blob SHA 6abbb871cb0fc8fef59fa57c5cbc8c31ceca61d5).
- License: GNU LGPL 2.1 or later, as documented by the OpenOffice port
  (https://extensions.openoffice.org/en/project/urdu-spellchecker-dictionary.html)
  and the Fedora package (https://packages.fedoraproject.org/pkgs/hunspell-ur/hunspell-ur/).
- The complete original dictionary data, unchanged except lossless gzip
  compression, is `ur.dic.gz`.
  LGPL 2.1 full text is provided in LGPL-2.1.txt. No Hunspell binary or
  browser add-on code is included or executed.

## Urdu word occurrence frequencies

- `urdu_frequency.txt` is the unmodified FrequencyWords 2018 Urdu full list by
  Hermit Dave, derived from OpenSubtitles 2018:
  https://github.com/hermitdave/FrequencyWords/blob/master/content/2018/ur/ur_full.txt
  (Git blob SHA 2778dab5b47bdadd8c56df1d484d3c5a0946c9d0).
- Content license: Creative Commons Attribution-ShareAlike 4.0 International
  https://creativecommons.org/licenses/by-sa/4.0/
- Used for ranking candidate words; not treated as a validated spelling dictionary.

## Expanded Aksharantar Roman Urdu candidate lexicons

- Upstream: AI4Bharat Aksharantar Urdu archive, train split only.
  https://huggingface.co/datasets/ai4bharat/Aksharantar/blob/main/urd.zip
  https://indicnlp.ai4bharat.org/aksharantar/
  SHA-256: 5d2b06eccefdfa457b27c03120aec2131e1316368d3439631396f7d3defb7e3a
- Madhani, Y., Parthan, S., Bedekar, P., Khapra, R., Kunchukuttan, A.,
  Kumar, P., and Khapra, M. (2022). *Aksharantar: Towards Building Open
  Transliteration Tools for the Next Billion Users*. arXiv:2205.03018.
  https://arxiv.org/abs/2205.03018
- The `dakshina-*.tsv.gz` subset contains 73,603 distinct
  normalized pairs derived from Dakshina, whose original data is licensed
  CC BY-SA 4.0 (preserved for this subset, regardless of the packaging
  license): https://creativecommons.org/licenses/by-sa/4.0/ .
  Source: https://github.com/google-research-datasets/dakshina .
  Roark, B., Wolf-Sonkin, L., Kirov, C., Mielke, S. J., Johny, C.,
  Demirsahin, I., and Hall, K. (2020). *Processing South Asian Languages
  Written in the Latin Script: the Dakshina Dataset*. LREC,
  pp. 2413–2423. https://aclanthology.org/2020.lrec-1.294/
- The `indiccorp-*.tsv.gz` subset contains 11,649 distinct
  filtered mined pairs. AI4Bharat identifies the packaging of its mined
  IndicCorp data as CC0: https://creativecommons.org/publicdomain/zero/1.0/ .
  The upstream source notes it does not own all underlying extracted text.
  We distribute only single-word transliteration pairs, not source passages.
- Changes: extract only two documented sources from the train split,
  normalize Urdu and Roman spelling, filter unsuitable token shapes, filter
  mined pairs against the original Hunspell word list and a score cutoff,
  deduplicate, sort, and losslessly gzip the resulting TSVs. The reproducible
  importer is `scripts/import_aksharantar.py`. No upstream program or model
  is used. Expanded entries are suggestions, independently of spelling proofing,
  and not unconditionally converted or accepted as correct by the app.
- The datasets are separate
  assets under the licenses above. No network access is needed for typing.

## Offline Urdu context ranking statistics (0.2.5)

- Source: Urdu Wikipedia contributors, Wikimedia Wikipedia dataset, snapshot
  20231101.ur, revision cf584d1dc131caa92a5cb910f41a8b7591b12732:
  https://huggingface.co/datasets/wikimedia/wikipedia/tree/cf584d1dc131caa92a5cb910f41a8b7591b12732/20231101.ur
  https://ur.wikipedia.org/
- Source archive SHA-256:
  f711c56af77a88ea8036282c9c49243d0319fe0ddf08ea4e88800d0482d6f8d0.
  The dataset lists CC BY-SA 3.0 and GFDL licenses. The derived aggregate
  context counts (`uni`, `bi` and `tri` files) are distributed separately under CC BY-SA 3.0:
  https://creativecommons.org/licenses/by-sa/3.0/
  https://www.gnu.org/copyleft/fdl.html
- Changes: deterministic article sample, Unicode normalization, tokenization,
  aggregation, filtering and pruning of frequent word sequences, and gzip
  serialization. No source articles or complete example sentences are included.
  The training script is scripts/train_context.py; the sample was 15,706 articles (6,000,356 tokens), 6,054 unigrams, 78,002 bigrams
  and 38,171 trigrams.
- Independent evaluation only: Tatoeba Urdu sentences (Tatoeba contributors,
  CC BY 2.0 France), https://tatoeba.org/en/terms_of_use
  and https://creativecommons.org/licenses/by/2.0/fr/ .
  No Tatoeba sentences are distributed here or used in training.

## Roman Urdu letter statistics (0.3.0)

- `translit.tsv.gz` holds aggregate counts of how each Urdu letter is written in
  Roman, learned by `scripts/train_translit.py` from the Aksharantar/Dakshina
  subsets and the curated vocabulary described above. It contains no words.
- As a derivative of the Dakshina subset it is distributed under CC BY-SA 4.0:
  https://creativecommons.org/licenses/by-sa/4.0/
- The websites write-urdu.com, urduwriting.com and rekhta.org were consulted as
  references for features and spelling conventions only. No code, data or
  service of theirs is included or contacted.
