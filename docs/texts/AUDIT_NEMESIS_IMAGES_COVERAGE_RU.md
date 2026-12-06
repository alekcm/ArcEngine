# Сверка содержимого изображений `Nemesis/` с текстовыми документами

Дата: 06.12.2026. Проверялось **содержимое** картинок (чтение глазами по уменьшенным копиям/обрезкам), а не только упоминание имени файла в документах. Критерий «покрыто»: для текста на картинке есть ручная транскрипция (не только OCR-дамп `SHEETS_*.md` / `*_OCR.md`).

| Группа файлов | Файлов | Ручная транскрипция | Статус |
|---|---|---|---|
| `Оригинальная игра/Персонажи/*Deck*` (6 колод действий) | 6 | CARDS_ORIGINAL_CREW_ACTIONS_2_RU.md | ✅ |
| `Персонажи/*StarterItems*`, `*QuestItems*`, `*Traits*`, `*CrewItemsFront*`, `sheet1/2`, карты Медика | 9 | **новый** CARDS_ORIGINAL_CHAR_ITEMS_TRAITS_RU.md | ✅ (было: только OCR-дамп → пробел закрыт) |
| `Оригинальная игра/sheet.png` (Боевой дрон, Защитный костюм, Лазерный прицел) | 1 | CARDS_ORIGINAL_CHAR_ITEMS_TRAITS_RU.md §5 | ✅ (было: только OCR) |
| `Оригинальная игра/Колоды.jpg`, `Квесты.jpg` | 2 | CARDS_ORIGINAL_CREW_ACTIONS_RU.md, CARDS_ORIGINAL_CREW_ITEMS_RU.md | ✅ |
| `Оригинальная игра/*RoomSheetFixed.jpg` | 1 | RULES_ORIGINAL_ROOMS_RU.md, TILES_ORIGINAL_ROOMS_RU.md (все 11 «1», 10 «2», особые) | ✅ |
| `Оригинальная игра/*Dice_Combat*`, `*Nemesis_Injuries*` | 2 | RULES_ORIGINAL_CONTACT_COMBAT_RU.md, CARDS_ORIGINAL_WOUNDS_RU.md | ✅ |
| `Оригинальная игра/Правила 3-5.jpg`, `*FixedBookPages*`, `*Manual*` | 20 | RULES_ORIGINAL_*_RU.md (тематические) + RULES_ORIGINAL_RU_OCR.md | ✅; в OCR 5 колонок с уверенностью 0/100 (FixedBookPages 13 кол. 4–5, Правила 5 кол. 2, Manual06 кол. 6, FIxedBookPages 1 кол. 3) — это иллюстрации/подписи, текст правил продублирован в тематических файлах |
| `Оригинальная игра/Последствия - Книга Правил 03–06` | 4 | RULES_ORIGINAL_RU_OCR.md («Последствия — страница N», OCR 91–95) | ⚠️ только OCR, но сверен выборочно со стр. 03 — совпадает дословно |
| `Оригинальная игра/Тайлы/*`, `Комнаты/*` | ~40 | TILES_ORIGINAL_ROOMS_RU.md | ✅ |
| `Оригинальная игра/Модельки/*` | ~20 | SHEETS_MODELS.md | ✅ (текста на картинках нет — только миниатюры) |
| `Nemesis/Колоды/*` (Redux: Action/Item/Quest/Starter/Objective/Feat/Computer/Queen/FieldData/Dashboard/Coordinates/Атака) | ~100 | docs/NEMESIS_CARD_AUDIT.md (поимённо, все варианты), docs/NEMESIS_CARD_TEXTS.md (генерируется из данных движка) | ✅ |
| `Nemesis/Правила игры/*_Page-N.png` | 20 | RULEBOOK_REDUX_EN.md | ✅ |
| `dlc/Хитриды/*` (правила Lockdown SG 2–9, карты, планшет Королевы) | ~20 | RULES_CHYTRIDS_RU_OCR.md, CHYTRIDS_*_RU.md | ✅; планшет Королевы — только шкала 0–8, текста нет |
| `dlc/Кошмары/*` (Сеятели Бездны, жетон паники) | ~15 | RULES_VOIDSEEDERS_RU.md, CARDS_EXPANSION_ATTACKS_RU.md | ✅; жетон 82×82 без текста |
| `dlc/Carno*` | ~15 | RULES_CARNOMORPHS_ORIGINAL_RU.md, CARDS_CARNOMORPHS_*_RU.md | ✅ |

## Итог

- Единственный содержательный пробел — листы предметов/квестов/особенностей оригинальных персонажей и карта «Альтруист» Медика: тексты существовали только как непроверенный OCR, названия карт («Коды эвакуации», «Дрон-шпион», «Труба», «Натиск», «Собиратель» и т. д.) не встречались ни в одном ручном документе. Закрыт файлом `CARDS_ORIGINAL_CHAR_ITEMS_TRAITS_RU.md`.
- «Последствия» стр. 03–06 остаются в формате OCR (высокая уверенность, выборочно подтверждено).
- Реализация в движке: особенности и квестовые предметы 5 новых персонажей не реализованы — см. ORIGINAL_BASE_STATUS_RU.md.
