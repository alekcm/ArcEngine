// Lesson card of the tutorial: one task at a time, derived from the progress of the mission and
// from what is on the screen (a prompt, a battle, the map). A pure function of the player's view.
import { CARDS, LOC, MONSTER } from './engine/util.mjs';
import { linkIndex } from './engine/fight.mjs';
import { ARMOR } from './data/legend-data.mjs';
import { TERRAIN_NAME } from './data/rules-data.mjs';
import { HENGFORS, KAER_SEREN, NOVIGRAD, TUTORIAL_TURNS, tutorialStep } from './engine/tutorial-rules.mjs';
import { TUTORIAL_VAMPIRE } from './data/tutorial-data.mjs';

const symbol = (loc) => `«${TERRAIN_NAME[LOC[loc].terrain].toLowerCase()}»`;
const go = (loc) => `Иди в ${LOC[loc].name}: нажми локацию на карте и оплати вход картой с символом ${symbol(loc)}. Она у тебя в руке.`;
const EXACT = 'Один шаг — одна карта, и на этот ход их ровно столько, сколько шагов.';

/** Phase III and other decisions explained at the moment they are asked. */
function promptLesson(view) {
    const pr = view.prompt;
    if (!pr || pr.foreign || pr.seat !== view.you) return null;
    const t = pr.title || '';
    if (t === 'Фаза III: сброс') return { title: 'Фаза III · Сброс', task: 'Сбрось ненужные карты или нажми «Пропустить».', note: 'Затем рука доберётся до 3 карт.' };
    if (t === 'Фаза III: новая карта') return { title: 'Фаза III · Новая карта', task: 'Возьми 1 карту из ряда. Число на карте — сколько карт из руки придётся сбросить: лучше бери с нулём.', note: 'Это обязательно в каждом ходу. Каждая новая карта — ещё и +1 к твоему здоровью в битве. В обучении она уйдёт в колоду, а в руке к новому ходу останутся только карты для дороги.' };
    if (t.startsWith('Оплата')) return { title: 'Фаза III · Оплата', task: 'Выбери карты, которые сбросишь за новую. Карту с символом нужной дороги лучше оставить.' };
    if (t === 'Истощение') return { title: 'Трофей и истощение', task: 'Убери из игры самую слабую карту — например, стартовую без цветных связей.', note: 'За монстра ты получаешь трофей. Чем больше трофеев, тем больше карт истощается, зато броня легендарного монстра ниже.' };
    if (t.startsWith('Покер')) return { title: 'Покер на костях', task: 'Выбери кубики для переброса и подтверди. Одинаковые оставь, остальные перебрось. Перебросить можно один раз.', note: 'В одиночной игре золото дают за комбинацию: две пары — 1, тройка — 2, стрит — 3, фул-хаус — 4, каре — 5, покер — 6. Пара не платит.' };
    if (t.startsWith('Бросок кубика') || t.startsWith('Скеллиге')) return { title: 'Плавание', task: 'Прочитай карту и продолжай.', note: 'По пути на остров бросают кубик: спокойно — верхняя половина карты, опасно — нижняя.' };
    if (pr.card === 'CITY1-16') return { title: 'Исследование города', task: pr.stage === 'choose' ? 'Прочитай карту и выбери вариант Б — он даёт задание в деревне.' : 'Прочитай последствия и продолжай.', note: 'Обычно ты выбираешь А или Б, не зная последствий.' };
    if (pr.card) return { title: 'Событие', task: 'Прочитай карту и продолжай: жирный текст — это её эффект.' };
    if (/урон|сброс/i.test(t + ' ' + (pr.text || '')) && view.fight && (pr.ids || []).some(id => view.players[view.you].hand.includes(id))) return { title: 'Битва · Урон', task: 'Выбери, какие карты потерять. Карты со связями береги для комбинаций.', note: 'Удар монстра снимает сначала щит, затем карты колоды, затем руку.' };
    if (view.fight?.over) return { title: 'После битвы', task: pr.text || 'Выбери карту.', note: 'Монстр побеждён или прогнан — бой окончен.' };
    return { title: 'Твоё решение', task: pr.text || 'Выбери один из вариантов на экране.' };
}

function fightLesson(view, p, step) {
    const f = view.fight, done = view.tutorial.practice, mon = MONSTER[f.mon];
    const life = p.hand.length + (p.deckCount ?? 0);
    if (f.memory) return { title: 'Воспоминание · Последний бой', story: f.mTurns ? null : 'Площадь, ночь. Ты — чародейка, и ты одна.', task: f.stage === 'witcher' ? 'Разыграй любые карты и нажми «Разыграть». Этот бой ей не выиграть — смотри, как заканчиваются карты.' : 'Ходит монстр. Каждая единица урона — потерянная карта.', note: `Карты в руке и колоде — это жизнь: осталось ${life}. У монстра — ${f.lifeCount}. Закончатся карты — поражение.` };
    const health = `Твоё здоровье — карты руки и колоды: ${life}. Здоровье монстра — ${f.lifeCount}.`;
    if (f.stage !== 'witcher') return { title: `Битва · ${mon.name}`, task: 'Ходит монстр. Посмотри, сколько карт он снимет.', note: health };
    if (step === 'monster') {
        if (!done.elixir && p.elixirs.length) return { title: 'Битва · Эликсир', task: 'Нажми эликсир «Ласточка» в списке кнопок: щит вырастет на 1.', note: 'Эликсиры и бомбы применяют до комбинации. Сколько всего за битву — решает навык алхимии (у тебя уже 2).' };
        if (!done.bomb && p.bombs.length) return { title: 'Битва · Бомба', task: 'Теперь нажми кнопку бомбы — она ранит монстра ещё до комбинации.', note: 'Бомбы и эликсиры делят один лимит алхимии.' };
        if (!done.mutagen) return { title: 'Битва · Мутаген', task: 'Разыграй комбинацию ровно из 2 карт — мутаген сработает сам и даст +1 щит.', note: pairHint(p) };
    }
    if (f.legend) return { title: 'Битва · Высший вампир', task: 'Собирай длинные комбинации: броня снимает часть урона каждого твоего хода.', note: `Броня сейчас ${ARMOR[view.legend.side][Math.min(4, p.track)]}. ${health} ${pairHint(p)}` };
    if (!done.linkedCombo) return { title: 'Битва · Комбинация', task: 'Нажми карту, затем вторую и кнопку «Разыграть». Цветной прямоугольник слева на первой карте должен совпасть с цветом второй.', note: `${pairHint(p)} Меч — урон, щит — защита. ${health}` };
    return { title: `Битва · ${mon.name}`, task: 'Продолжай: разыгрывай комбинации, пока у монстра не кончатся карты.', note: `${health} Атаку монстра решает кубик: 1–3 — удар, 4–6 — укус. Щит держит урон первым.` };
}
/** A concrete example from the player's own hand. */
function pairHint(p) {
    for (const a of p.hand) for (const b of p.hand) if (a !== b && linkIndex(CARDS[a], CARDS[b]) >= 0) return `Например: «${CARDS[a].name}» → «${CARDS[b].name}».`;
    return 'Сейчас связанных карт в руке нет — разыграй одну, в конце хода доберёшь ещё.';
}

function mapLesson(view, p, step) {
    const at = (n) => p.loc === n, village = view.tutorial.villageLoc;
    switch (step) {
        case 'go': return { title: 'Первый ход', story: 'Ты возвращаешься в Каэр Морхен с охоты. По дороге — слухи о погибшей деревне. С тобой едет Ламберт.', task: 'Нажми Хенгфорс на карте и заплати картой «Рубящий удар» с символом гор — она у тебя в руке.', note: 'Ход состоит из трёх фаз. Фаза I: движение и действия локаций. Фаза II: битва, исследование или медитация. Фаза III: добор карт. Вся миссия — 5 ходов.' };
        case 'hunt': return { title: 'Действие локации', task: 'Нажми «Выследить: Главоглаз (горы)».', note: 'Ты получишь 1 золото и жетон на острове Ард Скеллиг. Дойдёшь до него — получишь след: в битве с этим монстром ты ударишь первым.' };
        case 'firstFight': return { title: 'Фаза II · Первая битва', story: 'У дороги лежит раненый утопец.', task: 'Нажми «Битва: Раненый утопец».', note: 'Перед боем ты возьмёшь в руку боевые карты. В обычной партии в битву идут с тем, что осталось в руке после дороги.' };
        case 'training': return at(KAER_SEREN) ? { title: 'Тренировка', task: 'Нажми любой доступный навык. Для начала хорошо подходит «Сражение»: в битве ты добираешь больше карт.', note: 'Навык 1 → 2 стоит 2 золота. Специализацию повышают только в своей школе.' } : { title: 'Дорога в школу', story: 'Бой позади. Ламберт зовёт в Каэр Серен.', task: go(KAER_SEREN), note: `${EXACT} В обычной партии вместо нужной карты можно отдать 2 любые или 1 карту и 1 золото.` };
        case 'island': return { title: 'Корабль', task: 'В порту стоит корабль. Нажми Ард Скеллиг на карте и заплати картой с символом гор.', note: 'На остров можно плыть раз за ход.' };
        case 'islandSkill': return { title: 'Ард Скеллиг', task: 'Нажми «Увеличьте любой свой навык на 1» и выбери навык.', note: 'Здесь повышение бесплатное. А жетон охоты, который лежал на острове, уже стал следом Главоглаза.' };
        case 'novigrad': return { title: 'Обратно на материк', task: 'Плыви прямо в Новиград: это порт. Заплати последней картой — с символом леса.', note: 'Дорога этого хода закончена: карт в руке не останется, и это нормально — они вернутся перед битвой или в фазе III.' };
        case 'endTurn': return { title: 'Конец хода', task: 'Нажми «Нет действий фазы II → фаза III».', note: 'После плавания исследовать в тот же ход нельзя: ты уже прочитал карту Скеллиге. Монстра здесь тоже нет.' };
        case 'poker': return { title: 'Фаза I · Покер', story: 'В корчме Новиграда шумно: здесь знают все слухи.', task: 'Нажми «Новиград: покер с горожанами». Игра стоит 1 золото.', note: 'Весь этот ход ты проводишь в городе, поэтому карт на дорогу в руке нет. В обычной партии действие локации доступно, только если ты переместился в этом ходу.' };
        case 'villageTask': return { title: 'Фаза II · Исследование', task: 'Нажми «Исследовать город». Двигаться для этого не нужно.', note: 'В фазе II ты выбираешь одно: битву, исследование или медитацию. Медитация пригодится в обычной партии — ей нужен навык 5.' };
        case 'villageFound': return at(village) ? { title: 'Деревня', story: 'Ворота распахнуты, на улицах никого.', task: 'Нажми кнопку «Задание» и осмотри дом кмета.', note: 'Задание выполняют в фазе I.' } : { title: 'Дорога в деревню', story: 'Кмет не знает, что его деревни больше нет.', task: `Цель — ${LOC[village].name}. Из Новиграда путь идёт через Вызиму: нажимай подсвеченные локации.`, note: EXACT };
        case 'monster': { const s = view.slots.find(x => x.mon && x.token === village), name = s ? MONSTER[s.mon].name : 'монстр'; return { title: 'Погибшая деревня', story: `Фледер с чердака сбежал. Но на площади — ${name}, и среди мёртвых ты видишь чародейку.`, task: `Нажми «Битва: ${name}».`, note: 'Ламберт дал тебе эликсир, бомбу, мутаген и пять сильных карт — применишь их в этом бою.' }; }
        case 'spirit': return { title: 'Дух чародейки', story: 'Ламберт вызывает дух чародейки. «Мой барьер снёс не зверь, — шепчет она. — Он говорил. Он улыбался. Смотри сам».', task: 'Последний ход миссии. Посмотри её глазами, как она погибла.', note: 'Это воспоминание: ты сыграешь за чародейку и проиграешь. Твои карты и вещи не пострадают.', action: 'continue', button: 'Увидеть её последний бой' };
        case 'defeat': return { title: 'Цена поражения', story: 'Карты кончились — и монстр убил чародейку. Так погибла и вся деревня.', task: 'Запомни: в руке и колоде не осталось карт — битва проиграна.', note: 'Ведьмак после поражения выживает. Монстр остаётся на месте и залечивает раны, награды нет, а в фазе III ты берёшь на 1 карту меньше. Взамен ты получаешь жетон следа — в следующем бою с этим монстром ударишь первым — и карту стоимостью 0. Затем все твои карты возвращаются в колоду.', action: 'continue', button: 'Вернуться к расследованию' };
        case 'falseLead': return { title: 'Ложный след', story: 'Ламберт уверен: виноват фледер. Но фледер — низший вампир, говорить он не умеет. Он лишь пришёл на запах крови. Все следы ведут к высшему вампиру.', task: 'Он и убил чародейку. Назови виновника.', action: 'reveal', button: 'Раскрыть виновника' };
        case 'finale': { const L = view.legend, armor = ARMOR[L.side][Math.min(4, p.track)];
            const note = `Броня ${armor}: столько урона пропадает в каждом твоём ходу. Каждый трофей её снижает. В обычной охоте монстр ходит после твоего хода, оставляет руины с бонусами, а через 9 переходов ты проигрываешь.`;
            return at(L.loc) ? { title: 'Высший вампир', story: 'Он ждал тебя.', task: 'Нажми «Битва: Высший вампир».', note, attacks: TUTORIAL_VAMPIRE.attacks } : { title: 'Высший вампир', task: `Он рядом — ${LOC[L.loc].name}. Догони его: нажми локацию и оплати путь.`, note, attacks: TUTORIAL_VAMPIRE.attacks }; }
    }
    return { title: 'Миссия завершена', story: 'Высший вампир побеждён, деревня отомщена.', task: 'Теперь ты знаешь ход, битву, навыки, исследования, алхимию и охоту. Посмотри итог и начни обычную партию.' };
}

/** `turn` of `turns` — the fixed plan of the mission; `n` of `total` — the task within the turn. */
export function tutorialLesson(view) {
    const p = view.players?.[view.you];
    if (!view.tutorial || !p) return null;
    const step = tutorialStep(view), turns = TUTORIAL_TURNS.length, last = step === 'complete';
    const lesson = last ? mapLesson(view, p, step) : promptLesson(view) || (view.fight ? fightLesson(view, p, step) : null) || mapLesson(view, p, step);
    // Phase III still belongs to the turn whose tasks are done.
    const turn = last ? turns : Math.min(turns, Math.max(1, p.turns)), tasks = TUTORIAL_TURNS[turn - 1];
    const i = tasks.indexOf(step);
    return { step, turn, turns, n: i < 0 ? tasks.length : i + 1, total: tasks.length, ...lesson };
}
