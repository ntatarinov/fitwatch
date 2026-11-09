"""Озвучить фразы Табаты выбранным синтетическим голосом (Qwen3-TTS Base, Apache-2.0).

Usage: python clone.py REF_WAV PHRASES_TSV OUT_DIR TAKES [key ...]
REF_WAV — дубль из design.py (голос придуман по описанию, это не голос реального человека); его текст — design.REF.
Для каждой фразы делает TAKES дублей с разными seed: лучший потом выбирает проверка распознаванием (asr_pick.py).
"""
import csv, json, os, sys, time

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design import REF  # noqa: E402


def main():
    ref_wav, tsv, out, takes = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
    only = set(sys.argv[5:])
    rows = [r for r in csv.reader(open(tsv, encoding="utf-8"), delimiter="\t") if r and (not only or r[0] in only)]
    if os.environ.get("REVERSE"):
        rows.reverse()  # второй процесс идёт с конца списка, навстречу первому
    os.makedirs(out, exist_ok=True)
    dev = "mps" if torch.backends.mps.is_available() else "cpu"
    dtype = {"fp32": torch.float32, "bf16": torch.bfloat16}[os.environ.get("QDTYPE", "fp32")]
    t0 = time.time()
    m = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-Base", device_map=dev, dtype=dtype)
    prompt = m.create_voice_clone_prompt(ref_audio=ref_wav, ref_text=REF)
    print("loaded on", dev, dtype, round(time.time() - t0, 1), "s;", len(rows), "phrases x", takes, flush=True)
    done = 0
    for key, text in rows:
        for k in range(takes):
            path = os.path.join(out, f"{key}__{k}.wav")
            if os.path.exists(path):
                continue
            torch.manual_seed(100 + k)
            t = time.time()
            wavs, sr = m.generate_voice_clone(text=text, language="Russian", voice_clone_prompt=prompt)
            sf.write(path + ".part.wav", wavs[0], sr)
            os.replace(path + ".part.wav", path)  # файл появляется целиком: проверка не прочитает недописанный
            done += 1
            print(f"{key}__{k}", round(len(wavs[0]) / sr, 1), "s audio,", round(time.time() - t, 1), "s", flush=True)
    print("CLONE-DONE", done, "new takes in", round(time.time() - t0), "s", flush=True)


if __name__ == "__main__":
    main()
