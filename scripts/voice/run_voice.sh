#!/bin/zsh
# Озвучить фразы Табаты одним голосом: дубли -> проверка распознаванием -> переозвучка плохих -> mp3 в voice/<набор>-v1/.
# Usage: scripts/voice/run_voice.sh SET_ID REF_WAV [ключи...]
#   SET_ID  — female или male; REF_WAV — образец голоса (scripts/voice/ref_female.wav или ref_male.wav).
#   ключи   — только эти фразы (например, новые); без них — все фразы из tabata.js.
# Рабочая папка с дублями — $VOICE_WORK (по умолчанию ~/fitwatch-voice-work), модели — в $HF_HOME (по умолчанию кэш Hugging Face).
set -e
HERE=${0:A:h}; APP=${HERE:h:h}
SET=${1:?SET_ID}; REF=${2:?REF_WAV}; shift 2
WORK=${VOICE_WORK:-$HOME/fitwatch-voice-work}; T=$WORK/takes/$SET; PY=${VOICE_PY:-$WORK/.venv/bin/python}
export HF_HUB_DISABLE_TELEMETRY=1 PYTORCH_ENABLE_MPS_FALLBACK=1 QDTYPE=${QDTYPE:-bf16}
mkdir -p $T
node -e 'const P=require(process.argv[1]).PHRASES;process.stdout.write(Object.keys(P).map(k=>k+"\t"+P[k]).join("\n")+"\n")' $APP/tabata.js > $WORK/phrases.tsv
$PY $HERE/clone.py $REF $WORK/phrases.tsv $T 2 "$@"
$PY $HERE/asr_pick.py $T $WORK/phrases.tsv $WORK/whisper $T/pick.json
BAD=$(python3 -c "import json;d=json.load(open('$T/pick.json'));print(' '.join(k for k,v in d.items() if not v['best'] or max(t['score'] for t in v['takes'])<0.85))")
if [ -n "$BAD" ]; then
  echo "переозвучка: $BAD"
  $PY $HERE/clone.py $REF $WORK/phrases.tsv $T 5 ${=BAD}
  $PY $HERE/asr_pick.py $T $WORK/phrases.tsv $WORK/whisper $T/pick.json
fi
$PY $HERE/export.py $T/pick.json $T $APP/voice/$SET-v1
python3 $HERE/make_manifest.py $APP $WORK/phrases.tsv
echo "Готово: $SET. Послушайте новые файлы в voice/$SET-v1/ и поднимите версию в package.json и sw.js."
