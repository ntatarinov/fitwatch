"""voice/manifest.json по готовым папкам с фразами.

Usage: python3 make_manifest.py APP_ROOT PHRASES_TSV
Набор попадает в список, только если в его папке есть все фразы Табаты.
"""
import csv, json, os, sys

SETS = [
    ("female", "Женский", "Тёплый бархатный голос, живой. Создан нейросетью", "voice/female-v1/"),
    ("male", "Мужской", "Низкий бархатный голос. Создан нейросетью", "voice/male-v1/"),
]


def main():
    root, tsv = sys.argv[1:3]
    keys = [r[0] for r in csv.reader(open(tsv, encoding="utf-8"), delimiter="\t") if r]
    out = {"version": 1, "note": "Голос тренера Табаты: фразы заранее озвучены нейросетью Qwen3-TTS (Apache-2.0), голоса придуманы по описанию. Подробнее: docs/audio-licenses.md", "sets": {}}
    for sid, label, desc, d in SETS:
        have = {f[:-4] for f in os.listdir(os.path.join(root, d)) if f.endswith(".mp3")} if os.path.isdir(os.path.join(root, d)) else set()
        missing = [k for k in keys if k not in have]
        if missing:
            print(sid, "пропущен, нет фраз:", missing[:10], len(missing))
            continue
        out["sets"][sid] = {"label": label, "desc": desc, "dir": d, "ext": "mp3", "keys": keys}
        print(sid, "ok", len(keys))
    json.dump(out, open(os.path.join(root, "voice/manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("MANIFEST-DONE")


if __name__ == "__main__":
    main()
