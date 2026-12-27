# witcher/ — карта для агента

Порт «Ведьмак: Старый мир». Источник правды о правилах и компонентах — `Witcher/**/*.md`
(книги правил с якорями `#page-N`, карты, монстры, поле). Ничего не выдумывать: если правило
не покрыто книгой — решение пишется в `docs/witcher/02-decisions.md` и в комментарий у кода.

```
server.mjs              HTTP + WebSocket (свой RFC 6455), комната, лобби, боты, отмена (снимки),
                        сохранения (witcher/saves, не в git), переподключение по токену,
                        /models/<id>.json — OBJ из Witcher/ → прорежённый меш, /art-index.json
witcher.bat             запуск (Windows); корневой ../witcher.bat вызывает его
shared/data/gen-data.mjs   ГЕНЕРИРУЕТСЯ tools/import.mjs из md — руками не править
shared/data/rules-data.mjs таблицы правил (стартовые ресурсы, ряд, школы, локации), режимы и правила стола
shared/data/events-gen.mjs  ГЕНЕРИРУЕТСЯ tools/events-gen.mjs из Witcher/События/*.md — руками не править
shared/data/events-data.mjs карты исследования: язык эффектов (шапка файла), OVERRIDES поверх генерации
shared/engine/          правила (чистые функции над JSON-состоянием, ГСЧ в состоянии):
  core.mjs              apply(state, seat, cmd), options(state, seat) с причинами, actingSeat
  flow.mjs              очередь шагов state.queue {op,...}, ask() → state.prompt
  setup.mjs turn.mjs    подготовка; ход, навыки, перемещение, локации, медитация, фаза III, покер
  fight.mjs effects.mjs битва с монстром, эликсиры, специализации, трофеи, снаряжение/спутники
                        (hasGear, keepOf, GEAR_MOVES, ACTIVE_EFFECTS в effects.mjs)
  explore.mjs           исследование, задания, карты событий (срез: данные в data/events-data.mjs)
  tutorial-rules.mjs    хуки обучения в правилах (без state.tutorial ничего не делают), список шагов
shared/tutorial.mjs     обучающая миссия: подготовка партии, прогресс после команды, сюжетные кнопки
shared/tutorial-lessons.mjs  тексты карточки обучения — чистая функция от вида игрока
shared/view.mjs         вид для места: скрытая информация вырезается на сервере
shared/bots.mjs         боты видят только свой вид и действуют через тот же apply()
client/                 браузер: app.js (связь, события, клавиши), board.js (Babylon: поле,
                        миниатюры, камера), hud.js, prompt.js, fight.js, poker.js, lobby.js,
                        cards.js (лица карт; арт — client/art/<ID>.*, иначе заглушка), icons.js (SVG),
                        sound.js (процедурный звук), store.js (Store — не localStorage напрямую),
                        toon.js (toon-материал без обводки), fonts/ (OFL, LICENSE.md)
client/assets/cards/    рамки, медальоны, глифы, пергамент — вырезаны tools/frames.mjs из сканов
client/assets/continent.jpg  поле (вырезано из Witcher/Прочее/Игровой стол.jpg)
tools/check.mjs         ЕДИНЫЕ ВОРОТА — гонять перед коммитом
tools/rules.test.mjs    аудит правил со ссылками на страницы + партии ботов 1–5 игроков
tools/explore.test.mjs  исследование/задания/снаряжение, уникальность карт, карты битвы
tools/tutorial.test.mjs обучение: ровно 5 ходов при любом выборе, победные бои, поражение чародейки, точная рука для дороги
tools/modes.test.mjs    режимы партии и правила стола
tools/gear.test.mjs     снаряжение, спутники, карты «перед собой», «навык × 2», комбинация из события
tools/events-gen.mjs    md → events-gen.mjs; -v — неподдержанные карты; --check — свежесть (в воротах)
tools/ciri.test.mjs     «Цири и доп. события»: жетоны заданий, тайные события, стоимости, покер-события, Гроббо/Гертруда, боты
tools/ciri-hero.test.mjs Цири: планшет, школа, «Старшая Кровь», боты
tools/bombs.test.mjs    бомбы: получение, лимиты, эффекты, Чёртов гриб, восстановление, боты
tools/art.mjs           арт карт из фото в Witcher/ → client/art/*.webp (нужен sharp: SHARP=путь)
tools/monster-layout.mjs низ иллюстрации каждой карты монстра (замер по скану, без sharp — читает тест)
tools/planshets.mjs     портреты боя из планшетов героев → client/assets/planshets/*.webp (нужен sharp: SHARP=путь)
tools/planshet-layout.mjs геометрия планшетов: окно арта, голова, печать — таблица без sharp (её читает тест)
tools/planshets.test.mjs  кадр каждого героя: голова в центре, печать за кадром, файлы 4:3 на месте
tools/frames.mjs        разовая нарезка лиц карт из сканов (нужен sharp, не зависимость игры)
tools/monster-audit.mjs способности монстров: текст «контролирующий игрок» ↔ автоматика движка (в воротах, --check)
tools/monster-auto.test.mjs способности монстров не ждут игрока, которого нет: соло/бот/away/столы 2–3, Дагон, легендарные
tools/sim.mjs           партии ботов: node witcher/tools/sim.mjs [игр] [игроков] (MODE=mmr — все правила стола)
tools/scenarios.mjs     песочницы (битва, покер, исследование, снаряжение, середина партии) — в лобби как сохранения
tools/import.mjs obj.mjs  импорт md → данные; OBJ → меш с UV для текстур
tools/assets.py       подготовка добавленных текстур, жетонов и иллюстраций (Python + Pillow);
                      жетоны выслеживания — лицо монстра + маленькая монета в углу
tools/token-shot.mjs  снимок живой доски с впрыснутыми жетонами (пресеты haern, kaerMorhen,
                      stigga, vizima, islands) — проверка жетонов глазами
```

Правила кода: комментарии по-английски, строки интерфейса по-русски; без эмодзи (в UI —
только SVG из icons.js); клиент не решает правила — только показывает `options` и шлёт команды;
каждая недоступная кнопка показывает причину (`btn({why})`).
