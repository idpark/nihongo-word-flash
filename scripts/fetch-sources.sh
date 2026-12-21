#!/bin/sh
# 공개 데이터 원본을 sources/ 로 내려받는다. (sources/ 는 git에 올리지 않는다)
set -eu
cd "$(dirname "$0")/.."
mkdir -p sources/jlpt sources/tubelex sources/kanjium
J=https://raw.githubusercontent.com/jamsinclair/open-anki-jlpt-decks/main
T=https://raw.githubusercontent.com/naist-nlp/tubelex/HEAD
K=https://raw.githubusercontent.com/mifunetoshiro/kanjium/master
for n in n5 n4 n3; do curl -fsSL -o "sources/jlpt/$n.csv" "$J/src/$n.csv"; done
curl -fsSL -o sources/jlpt/LICENSE "$J/LICENSE"
for f in base lemma; do
  curl -fsSL -o "sources/tubelex/tubelex-ja-$f-pos_nfkc.tsv.xz" \
    "$T/frequencies/alternative-normalizations/tubelex-ja-$f-pos_nfkc.tsv.xz"
done
curl -fsSL -o sources/tubelex/LICENSE "$T/LICENSE"
curl -fsSL -o sources/kanjium/accents.txt "$K/data/source_files/raw/accents.txt"
