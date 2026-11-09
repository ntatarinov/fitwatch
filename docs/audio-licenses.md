# Звук Табаты: откуда музыка и голос и почему их можно использовать

Проверено 10.11.2026. Всё ниже можно использовать в коммерческом приложении.

## Музыка

Все шесть треков без слов и под лицензией CC0 1.0, то есть переданы в общественное достояние. Указывать авторов не обязательно, но приложение всё равно показывает название и автора под переключателем «Музыка». Лицензия видна на странице каждого трека (ссылка в столбце «Страница»).

| Файл | Программа | Трек | Автор | Темп | Страница с лицензией |
|---|---|---|---|---|---|
| music/v1/electro.mp3 | Всё тело | High Technologic Beat Explosion | Loyalty Freak Music | ~140 | https://freemusicarchive.org/music/Loyalty_Freak_Music/ROBOT_DANCE_/Loyalty_Freak_Music_-_ROBOT_DANCE__-_02_High_Technologic_Beat_Explosion/ |
| music/v1/metal.mp3 | Ноги и ягодицы | GIGA METAL | Loyalty Freak Music | ~140 | https://freemusicarchive.org/music/Loyalty_Freak_Music/HYPER_METAL_/Loyalty_Freak_Music_-_HYPER_METAL__-_07_GIGA_METAL/ |
| music/v1/trance.mp3 | Пресс и кор | Ascend | Tricks & Traps | 130 | https://opengameart.org/content/free-rhythm-game-music-pack-1 |
| music/v1/disco.mp3 | Тихое кардио | Last Energy For The Day | Loyalty Freak Music | ~168 | https://freemusicarchive.org/music/Loyalty_Freak_Music/ROLLER_DISCO_DANCE_DANCE/Loyalty_Freak_Music_-_ROLLER_DISCO_DANCE_DANCE_-_08_Last_Energy_For_The_Day/ |
| music/v1/industrial.mp3 | Верх тела | Lost On The Freeway | HoliznaCC0 | ~144 | https://freemusicarchive.org/music/holiznacc0/lost/lost-on-the-freeway/ |
| music/v1/dnb.mp3 | Просто таймер | Final Hour | isaiah658 | ~169 | https://opengameart.org/content/final-hour |

Исходные файлы скачаны без входа в аккаунт (ответ HTTP 200). SHA-256 исходников:

- High Technologic Beat Explosion (mp3): `f1adda54b8ed9564781d5cb93bca93e10cfadc4cab2bc71a49200c7bff557f32`
- GIGA METAL (mp3): `60246f343ae974c85bc89d731846248d5ff2876c35022ea731c6ecc4c5a44315`
- Ascend (wav): `99b7a35e32d760cb3b7d5b1b66801be25a0650b35ad5ff43654b73d086b8a012`
- Last Energy For The Day (mp3): `06b3cd55c2ec31416a840258a35bd1c6be3d4f1622c804d8b1349139ecc32789`
- Lost On The Freeway (mp3): `608310ec29a51cd661eacf698e5b36a0a788bf61b6a2b7d69f09d5f42b376ccf`
- Final Hour (mp3): `f461db3518cd8e06901f962622101a1ead3088146f075c433a797686533f27d9`

Как обработаны файлы:

- Тихое вступление обрезано: у High Technologic с 10-й секунды, у Ascend с 20-й. Ещё 10 секунд тихой части приходятся на подготовку, и к первой работе трек уже звучит в полную силу.
- Громкость выровнена до −14 LUFS, пики не выше −1 dBTP (ffmpeg loudnorm в два прохода).
- Плавный вход 0,3 с и уход 1,5 с, чтобы повтор трека шёл без щелчка.
- Формат mp3, 128 kbps, стерео; около 17 МБ на все шесть треков.
- Трек скачивается при первом открытии Табаты, дальше играет из кэша, в том числе без сети.

Что не взяли:

- Kevin MacLeod (CC BY 4.0): лицензия требует указывать автора на видном месте. Взяли треки, где этого не нужно.
- Альбом HoliznaCC0 «PHONK — AURA FARMING»: распознавание речи нашло в вокальной дорожке вставки голоса, похожие на чужие семплы из фильмов.
- Mixkit: запрещает использование в играх, лицензию могут отозвать. Pixabay: файлы не скачать проверяемо, часть треков зарегистрирована в Content ID.
- «No copyright» загрузки на YouTube: лицензия не подтверждена.

## Голос тренера

Голоса созданы нейросетью Qwen3-TTS 1.7B от Alibaba Qwen; у кода и весов лицензия Apache-2.0, коммерческое использование записанного звука разрешено. Голос придуман по текстовому описанию в режиме VoiceDesign, поэтому это не голос и не клон реального человека. Затем модель Base озвучивает все фразы этим голосом, чтобы он был одинаковым во всех подсказках.

- **Женский** (`voice/female-v1/`): описание «тёплое бархатное меццо, плавное, как у вечерней радиоведущей, спокойная уверенность», дубль 6; средняя высота голоса 185 Гц, самый низкий из 14 женских дублей.
- **Мужской** (`voice/male-v1/`): описание «очень низкий глубокий бас, бархатный, спокойный и уверенный тренер», дубль 1; средняя высота 134 Гц, самый тёмный тембр из 16 мужских дублей.
- Модели: Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign и Qwen/Qwen3-TTS-12Hz-1.7B-Base, пакет qwen-tts 0.1.1, Mac M4 (Apple GPU).
- Проверка: каждую фразу озвучивали 2 раза, распознаватель речи (faster-whisper large-v3-turbo) сравнивал услышанное с текстом и выбирал лучший дубль; если сходство было ниже 85%, делали ещё 3 дубля. Ударения распознавание не проверяет, их нужно послушать.
- Обработка: тишина по краям обрезана, громкость речи выровнена (−18 dBFS, пики не выше −1 dBFS), mp3 48 kbps, моно.
- Образцы голосов, точные описания и номера дублей лежат в `scripts/voice/`. Там же сказано, как озвучить новые фразы теми же голосами.

Голос телефона, например «Милена» на iPhone, приложение не записывает и не распространяет: он звучит только на устройстве человека через синтез речи браузера.
