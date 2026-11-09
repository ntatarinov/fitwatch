"""Выбрать лучший дубль каждой фразы: распознаём речь (faster-whisper) и сравниваем с исходным текстом.

Usage: python asr_pick.py TAKES_DIR PHRASES_TSV MODEL_ROOT OUT_JSON
Оценка — похожесть распознанного текста на нужный (0..1). Плохие (ниже 0.85) печатаются отдельно: их переозвучиваем.
Уже распознанные дубли берутся из прошлого OUT_JSON (если файл дубля не новее его), поэтому повторный проход проверяет только новые.
"""
import csv, difflib, glob, json, os, re, sys

import numpy as np
import soundfile as sf


NUM = {"1": "один", "2": "два", "3": "три", "4": "четыре", "5": "пять", "6": "шесть", "7": "семь", "8": "восемь", "9": "девять", "10": "десять",
       "15": "пятнадцать", "20": "двадцать", "30": "тридцать", "40": "сорок", "50": "пятьдесят", "60": "шестьдесят"}


def norm(s):
    s = s.lower().replace("ё", "е")
    s = re.sub(r"[^а-яa-z0-9 ]+", " ", s)
    return " ".join(NUM.get(w, w) for w in s.split())  # распознавание пишет числа цифрами, а в тексте они словами


def main():
    tdir, tsv, root, out = sys.argv[1:5]
    texts = {r[0]: r[1] for r in csv.reader(open(tsv, encoding="utf-8"), delimiter="\t") if r}
    cache = {}
    if os.path.exists(out):
        seen = os.path.getmtime(out)
        for k, v in json.load(open(out, encoding="utf-8")).items():
            for t in v.get("takes", []):
                p = os.path.join(tdir, t["take"])
                if os.path.exists(p) and os.path.getmtime(p) <= seen and v.get("text") == texts.get(k):
                    cache[t["take"]] = t
    model = None
    res = {}
    for key, text in texts.items():
        takes = sorted(p for p in glob.glob(os.path.join(tdir, key + "__*.wav")) if not p.endswith(".part.wav"))
        if not takes:
            continue  # эту фразу сейчас не озвучивали
        rows = []
        for p in takes:
            name = os.path.basename(p)
            if name in cache:
                rows.append(cache[name])
                continue
            if model is None:
                from faster_whisper import WhisperModel
                model = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", download_root=root)
            import librosa
            a, sr = sf.read(p, dtype="float32")
            if a.ndim > 1:
                a = a.mean(axis=1)
            sec = len(a) / sr
            y16, _sr = librosa.load(p, sr=16000, mono=True)
            segs, _ = model.transcribe(y16, language="ru", beam_size=5, vad_filter=False, condition_on_previous_text=False)
            hyp = " ".join(s.text.strip() for s in segs)
            score = difflib.SequenceMatcher(None, norm(text), norm(hyp)).ratio()
            # слишком длинный дубль для своего текста — обычно лишние звуки или повтор
            expect = max(0.6, len(text) / 14.0)
            rows.append({"take": name, "score": round(score, 3), "sec": round(sec, 2),
                         "long": sec > expect * 2.2 + 1.0, "peak": round(float(np.abs(a).max()), 3), "hyp": hyp})
        ok = [r for r in rows if not r["long"]] or rows
        best = max(ok, key=lambda r: (r["score"], -abs(r["sec"] - max(0.6, len(text) / 14.0)))) if ok else None
        res[key] = {"text": text, "best": best and best["take"], "takes": rows}
        print(key, "->", best and best["take"], best and best["score"], "|", best and best["hyp"], flush=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)
    bad = [(k, max(t["score"] for t in v["takes"])) for k, v in res.items() if not v["best"] or max(t["score"] for t in v["takes"]) < 0.85]
    print("BAD", len(bad), bad, flush=True)
    print("ASR-DONE", flush=True)


if __name__ == "__main__":
    main()
