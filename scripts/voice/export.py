"""Готовые фразы в приложение: лучший дубль -> обрезка тишины -> одинаковая громкость -> mp3 в voice/<папка>/.

Usage: python export.py PICK_JSON TAKES_DIR DEST_DIR
Громкость: средняя громкость речи (RMS по звучащим кадрам) приводится к -18 dBFS, пики не выше -1 dBFS.
"""
import json, os, subprocess, sys

import numpy as np
import soundfile as sf

TARGET_RMS_DB, PEAK_DB, GATE_DB, PAD = -18.0, -1.0, -45.0, 0.04


def db(x):
    return 20 * np.log10(max(x, 1e-9))


def main():
    pick, tdir, dest = sys.argv[1:4]
    os.makedirs(dest, exist_ok=True)
    res = json.load(open(pick, encoding="utf-8"))
    for key, v in res.items():
        if not v.get("best"):
            continue
        a, sr = sf.read(os.path.join(tdir, v["best"]), dtype="float32")
        if a.ndim > 1:
            a = a.mean(axis=1)
        fr = int(sr * 0.02)
        n = len(a) // fr
        rms = np.array([np.sqrt(np.mean(a[i * fr:(i + 1) * fr] ** 2)) for i in range(n)])
        loud = [i for i in range(n) if db(rms[i]) > GATE_DB]
        if loud:
            s = max(0, loud[0] * fr - int(PAD * sr))
            e = min(len(a), (loud[-1] + 1) * fr + int(PAD * 2 * sr))
            a = a[s:e]
            voiced = rms[loud[0]:loud[-1] + 1]
            voiced = voiced[[db(x) > GATE_DB for x in voiced]]
            cur = db(float(np.sqrt(np.mean(voiced ** 2))))
        else:
            cur = db(float(np.sqrt(np.mean(a ** 2))))
        g = 10 ** ((TARGET_RMS_DB - cur) / 20)
        a = a * g
        peak = float(np.abs(a).max())
        lim = 10 ** (PEAK_DB / 20)
        if peak > lim:
            a = np.tanh(a / lim) * lim  # мягкое ограничение редких пиков
        fade = int(sr * 0.01)
        a[:fade] *= np.linspace(0, 1, fade)
        a[-fade:] *= np.linspace(1, 0, fade)
        tmp = os.path.join(dest, key + ".tmp.wav")
        sf.write(tmp, a, sr)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", tmp, "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "48k",
                        os.path.join(dest, key + ".mp3")], check=True)
        os.remove(tmp)
    print("EXPORT-DONE", len(res), "files in", dest, flush=True)


if __name__ == "__main__":
    main()
