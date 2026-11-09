"""Придумать голоса тренера для Табаты (Qwen3-TTS VoiceDesign, Apache-2.0): голос создаётся по описанию, никого не клонируем.

Usage: python design.py OUT_DIR [ids...]   (ids — ключи VOICES, по умолчанию все)
Для каждого описания делает несколько дублей одной и той же фразы (разные seed), чтобы владелец выбрал на слух.
"""
import json, os, sys, time

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

REF = "Привет! Я твой тренер. Сейчас разомнёмся, а потом поработаем в полную силу. Дыши ровно, держи темп, у тебя всё получится!"
VOICES = {
    "f1": "Female, about 30, native Russian speaker, standard Moscow pronunciation, no foreign accent. Warm velvety alto, soft slightly breathy texture, rich low-mid resonance. Lively, smiling, encouraging fitness coach; natural and human, clear diction, medium pace.",
    "f2": "Female, about 35, native Russian speaker, no foreign accent. Deep velvety mezzo-soprano, smooth and intimate like an evening radio host, calm confidence with a warm smile in the voice; natural and human, clear diction, unhurried pace.",
    "m1": "Male, about 40, native Russian speaker, standard Moscow pronunciation, no foreign accent. Deep low bass-baritone, velvety warm slightly husky timbre, strong chest resonance. Calm, confident, motivating fitness coach; natural and human, clear diction, unhurried pace.",
    "m2": "Male, about 35, native Russian speaker, no foreign accent. Low velvety baritone, smooth and rich like a radio host, warm and friendly, energetic but relaxed motivating coach; natural and human, clear diction, medium pace.",
    "f3": "Female, about 35, native Russian speaker, no foreign accent. Low-pitched velvety contralto voice, warm and smooth, soft breathy texture, relaxed and confident; speaks with a gentle smile, natural and human, clear diction, medium pace.",
    "m3": "Male, about 45, native Russian speaker, no foreign accent. Very low-pitched deep bass voice, velvety and smooth, warm chest resonance, calm and reassuring, confident fitness coach; natural and human, clear diction, slow pace.",
}
SEEDS = [int(x) for x in os.environ.get("SEEDS", "1,2").split(",")]


def main():
    out = sys.argv[1]
    ids = sys.argv[2:] or list(VOICES)
    os.makedirs(out, exist_ok=True)
    dev = "mps" if torch.backends.mps.is_available() else "cpu"
    t0 = time.time()
    m = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign", device_map=dev,
                                      dtype=torch.float16 if dev == "mps" else torch.float32)
    print("loaded on", dev, round(time.time() - t0, 1), "s", flush=True)
    mp = os.path.join(out, "design.json")
    meta = json.load(open(mp, encoding="utf-8")) if os.path.exists(mp) else {"ref_text": REF, "takes": {}}
    meta["voices"] = VOICES
    for vid in ids:
        for seed in SEEDS:
            name = f"{vid}_s{seed}"
            if name in meta["takes"]:
                continue
            torch.manual_seed(seed)
            t = time.time()
            wavs, sr = m.generate_voice_design(text=REF, language="Russian", instruct=VOICES[vid])
            sf.write(os.path.join(out, name + ".wav"), wavs[0], sr)
            dur = len(wavs[0]) / sr
            meta["takes"][name] = {"voice": vid, "seed": seed, "sr": sr, "sec": round(dur, 2)}
            print(name, "audio", round(dur, 1), "s, took", round(time.time() - t, 1), "s", flush=True)
            with open(mp, "w", encoding="utf-8") as f:
                json.dump(meta, f, ensure_ascii=False, indent=1)
    print("DESIGN-DONE", flush=True)


if __name__ == "__main__":
    main()
