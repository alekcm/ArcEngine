// Physical Redux Carnomorph decks, transcribed from `Nemesis/dlc/Redux Карноморфы`.
// The rules not printed on these cards come from the Redux rulebook. Keep IDs stable: they are
// saved in games and used by the client for card art.

export const RX_CARNOMORPH_TYPES = Object.freeze(['metagorger', 'shambler', 'fleshbeast', 'butcher']);

/** Maximum number of tokens of each value, from «Количество карт в колоде.txt». */
export const RX_CARNOMORPH_TOKENS = Object.freeze({
    metagorger: Object.freeze([1, 1, 1, 1, 1, 2, 2, 2]),
    shambler: Object.freeze([2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4]),
    fleshbeast: Object.freeze([3, 3, 3, 4, 4, 4, 4, 4]),
    butcher: Object.freeze([3, 3, 3, 4, 4, 4, 4, 4]),
});

export const RX_CARNOMORPH_LIMIT = Object.freeze({ metagorger: 8, shambler: 8, fleshbeast: 3, butcher: 1 });
export const RX_CARNOMORPH_NEXT = Object.freeze({ metagorger: 'shambler', shambler: 'fleshbeast', fleshbeast: 'butcher' });

// Attack effects are printed per target line. `fx` is the engine interpretation of that line;
// `text` is exactly what the table reads. The metagorger has its own printed attack and never
// draws from this deck.
const attackDesigns = {
    bash: {
        name: 'Удар',
        lines: {
            shambler: { text: 'Потеряйте 2 здоровья.', fx: [{ op: 'rxDmg', n: 2 }] },
            fleshbeast: { text: 'Получите 1 тяжёлую травму и 1 карту заражения.', fx: [{ op: 'wound', n: 1 }, { op: 'contam' }] },
            butcher: { text: 'Получите 1 тяжёлую травму и 1 карту заражения.', fx: [{ op: 'wound', n: 1 }, { op: 'contam' }] },
        },
    },
    bite: {
        name: 'Укус',
        lines: {
            shambler: { text: 'Если вы тяжело ранены — погибните. Иначе получите 1 тяжёлую травму.', fx: [{ op: 'rxBite' }] },
            fleshbeast: { text: 'Если вы тяжело ранены — погибните. Иначе получите 1 тяжёлую травму.', fx: [{ op: 'rxBite' }] },
            butcher: { text: 'Если вы тяжело ранены — погибните. Иначе получите 1 тяжёлую травму.', fx: [{ op: 'rxBite' }] },
        },
    },
    devour: {
        name: 'Пожирание',
        lines: {
            shambler: { text: 'Потеряйте 1 здоровье. Снимите 1 жетон ранений с атакующего падальщика.', fx: [{ op: 'rxDmg', n: 1 }, { op: 'rxHeal', n: 1 }] },
            fleshbeast: { text: 'Потеряйте 2 здоровья. Снимите 1 жетон ранений с атакующего зверя.', fx: [{ op: 'rxDmg', n: 2 }, { op: 'rxHeal', n: 1 }] },
            butcher: { text: 'Если вы ранены или тяжело ранены — погибните. Иначе получите 1 тяжёлую травму. Сбросьте все жетоны попаданий атакующего мясника.', fx: [{ op: 'rxDevourButcher' }, { op: 'rxHeal', all: true }] },
        },
    },
    miss: {
        name: 'Промах',
        lines: {
            shambler: { text: 'Ничего не происходит. Перемешайте колоду атак карноморфов.', fx: [{ op: 'rxMiss' }] },
            fleshbeast: { text: 'Ничего не происходит. Перемешайте колоду атак карноморфов.', fx: [{ op: 'rxMiss' }] },
            butcher: { text: 'Ничего не происходит. Перемешайте колоду атак карноморфов.', fx: [{ op: 'rxMiss' }] },
        },
    },
    regurgitate: {
        name: 'Рвота',
        lines: {
            shambler: { text: 'Получите 1 карту заражения. Положите тушу карноморфа в ваш отсек.', fx: [{ op: 'contam' }, { op: 'carnoCarcass' }] },
            fleshbeast: { text: 'Получите 1 карту заражения. Положите тушу карноморфа в ваш отсек. Снимите 1 жетон ранений с атакующего зверя.', fx: [{ op: 'contam' }, { op: 'carnoCarcass' }, { op: 'rxHeal', n: 1 }] },
            butcher: { text: 'Получите 1 карту заражения. Положите тушу карноморфа в ваш отсек. Снимите 1 жетон ранений с атакующего мясника.', fx: [{ op: 'contam' }, { op: 'carnoCarcass' }, { op: 'rxHeal', n: 1 }] },
        },
    },
    slash: {
        name: 'Порез',
        lines: {
            shambler: { text: 'Потеряйте 1 здоровье и получите 1 карту заражения.', fx: [{ op: 'rxDmg', n: 1 }, { op: 'contam' }] },
            fleshbeast: { text: 'Потеряйте 1 здоровье и получите 1 карту заражения.', fx: [{ op: 'rxDmg', n: 1 }, { op: 'contam' }] },
            butcher: { text: 'Потеряйте 1 здоровье и получите 1 карту заражения.', fx: [{ op: 'rxDmg', n: 1 }, { op: 'contam' }] },
        },
    },
    spawn: {
        name: 'Вылупление',
        lines: {
            shambler: { text: 'Поместите 1 метагоргера в ваш отсек. Получите 1 карту заражения. Это не столкновение и не вызывает внезапную атаку.', fx: [{ op: 'rxSpawn' }, { op: 'contam' }] },
            fleshbeast: { text: 'Поместите 1 метагоргера в ваш отсек. Получите 1 карту заражения. Это не столкновение и не вызывает внезапную атаку.', fx: [{ op: 'rxSpawn' }, { op: 'contam' }] },
            butcher: { text: 'Потеряйте 1 здоровье и получите 1 карту заражения.', fx: [{ op: 'rxDmg', n: 1 }, { op: 'contam' }] },
        },
    },
    whiplash: {
        name: 'Хлёсткий удар',
        lines: {
            shambler: { text: 'Потеряйте 2 здоровья и получите 1 карту заражения.', fx: [{ op: 'rxDmg', n: 2 }, { op: 'contam' }] },
            fleshbeast: { text: 'Потеряйте 2 здоровья и получите 1 карту заражения.', fx: [{ op: 'rxDmg', n: 2 }, { op: 'contam' }] },
            butcher: { text: 'Потеряйте 2 здоровья и получите 1 карту заражения.', fx: [{ op: 'rxDmg', n: 2 }, { op: 'contam' }] },
        },
    },
};
const attackCopies = [
    ['bash', 2], ['bite', 4], ['devour', 2], ['miss', 1], ['regurgitate', 2],
    ['slash', 3], ['spawn', 2], ['whiplash', 4],
];
export const RX_CARNOMORPH_ATTACK_CARDS = Object.freeze(attackCopies.flatMap(([effect, count]) =>
    Array.from({ length: count }, (_, i) => Object.freeze({
        id: 'rxAtk-' + effect + '-' + i, effect, art: effect,
        name: attackDesigns[effect].name,
        targets: Object.keys(attackDesigns[effect].lines),
        lines: attackDesigns[effect].lines,
        text: Object.values(attackDesigns[effect].lines)[0].text,
    }))));
export const RX_CARNOMORPH_ATTACK_BY_ID = Object.fromEntries(RX_CARNOMORPH_ATTACK_CARDS.map(c => [c.id, c]));

// 20 physical events, one copy of each. Movement is read the Redux way: one band for the
// whole pack. `closest` moves every Carnomorph one room toward the nearest character.
const eventRows = [
    ['airlockGlitch', 'Сбой процедуры шлюзования', { type: 'corridor', num: 1 }, 'Запустите процедуру шлюзования в отсеке с тремя жёлтыми значками предметов и неисправностью, имеющем наибольший номер; если подходящего отсека нет — ничего не происходит. Среди отсеков с тушей или яйцом карноморфа, включая переносимые персонажем, где нет карноморфа, поместите 1 глодателя в отсеки с наименьшим и наибольшим номерами, по разу на отсек.', 'discard'],
    ['ammoMeltdown', 'Детонация амуниции', { type: 'corridor', num: 2 }, 'Поместите огонь в отсек с тремя красными значками предметов с наибольшим номером, где ещё нет огня. Если подходящего отсека нет — ничего не происходит. Если мясник на столе и жив, дважды переместите его к ближайшему персонажу (при равенстве — по числу карт действий, затем по порядку хода); иначе каждый персонаж без карт действий в руке разрешает встречу.', 'discard'],
    ['beastOnProwl', 'Зверь на охоте', { type: 'closest' }, 'Если мясник пробуждён и жив, добавьте в мешок до 3 жетонов мясника; иначе добавьте 2 случайных жетона падальщика.', 'discard'],
    ['bulkheadsOpen', 'Открытые переборки', { type: 'closest' }, 'Откройте все двери, кроме разрушенных. Среди отсеков с тушей или яйцом карноморфа, включая переносимые персонажем, где нет карноморфа, поместите 1 глодателя в отсеки с наименьшим и наибольшим номерами, по разу на отсек.', 'discard'],
    ['chemicalFire', 'Химический пожар', { type: 'corridor', num: 2 }, 'Поместите неисправность в отсек с наибольшим номером, где есть огонь. Уберите оттуда огонь, затем поместите огонь в каждый соседний отсек. Огонь не распространяется через закрытые двери и технические коридоры.', 'discard'],
    ['damagingFire', 'Огненная волна', { type: 'closest' }, 'Поместите неисправность в каждый отсек, где есть огонь. Затем поместите огонь в каждый отсек, соседний с отсеком, в котором был огонь до начала эффекта. Огонь не распространяется через закрытые двери и технические коридоры.', 'discard'],
    ['podEjection', 'Выброс спасательной капсулы', { type: 'corridor', num: 3 }, 'Уберите жетон спасательной капсулы №4. Если он уже убран, поместите неисправность в эвакуационные отсеки A и B. Среди отсеков с тушей или яйцом карноморфа, включая переносимые персонажем, где нет карноморфа, поместите 1 глодателя в отсеки с наименьшим и наибольшим номерами, по разу на отсек.', 'discard'],
    ['generatorOverheats', 'Перегрев генератора', { type: 'none' }, 'Если в отсеке генератора есть неисправность — запустите самоуничтожение; иначе поместите туда неисправность. Замешайте колоду событий.', 'shuffle'],
    ['malfunction', 'Неисправность', { type: 'corridor', num: 4 }, 'Поместите неисправность в отсек с наименьшим номером, где её ещё нет.', 'discard'],
    ['markedPrey', 'Отмеченная добыча', { type: 'corridor', num: 1 }, 'Каждый персонаж в отсеке с тяжёлым объектом или несущий тяжёлый объект получает 1 карту заражения. Если мясник на столе и жив, дважды переместите его к ближайшему персонажу (при равенстве — по числу карт действий, затем по порядку хода); иначе каждый персонаж без карт действий в руке разрешает встречу.', 'discard'],
    ['quarantine', 'Карантин', { type: 'closest' }, 'Закройте все двери, ведущие в отсеки, где есть хотя бы 1 персонаж с картой мутации.', 'discard'],
    ['rampantMutation', 'Бушующая мутация', { type: 'none' }, 'Каждый персонаж с картой мутации берёт 4 карты действий; за каждую взятую карту заражения он теряет 1 здоровье, затем сбрасывает все взятые карты. Каждый персонаж без карты мутации берёт 4 карты действий, разрешает процедуру заражения и сбрасывает все взятые карты.', 'discard'],
    ['rampantMutationB', 'Бушующая мутация', { type: 'none' }, 'Каждый персонаж с картой мутации берёт 4 карты действий; за каждую взятую карту заражения он теряет 1 здоровье, затем сбрасывает все взятые карты. Каждый персонаж без карты мутации берёт 4 карты действий, разрешает процедуру заражения и сбрасывает все взятые карты. Замешайте колоду событий.', 'shuffle'],
    ['reawakening', 'Пробуждение', { type: 'corridor', num: 4 }, 'В каждом отсеке с неразобранной тушей карноморфа уберите 1 такую тушу и поместите падальщика; если в отсеке есть персонаж, новый падальщик сразу атакует. Разрешите атаки в порядке хода. Туши, переносимые персонажами, не подходят. Среди отсеков с тушей или яйцом карноморфа, включая переносимые персонажем, где нет карноморфа, поместите 1 глодателя в отсеки с наименьшим и наибольшим номерами, по разу на отсек.', 'discard'],
    ['reawakeningB', 'Пробуждение', { type: 'closest' }, 'В каждом отсеке с неразобранной тушей карноморфа уберите 1 такую тушу и поместите падальщика; если в отсеке есть персонаж, новый падальщик сразу атакует. Разрешите атаки в порядке хода. Туши, переносимые персонажами, не подходят.', 'discard'],
    ['scavengingBiomatter', 'Поиск биомассы', { type: 'closest' }, 'Переместите каждого карноморфа, включая мясника, в соседний отсек с тяжёлым объектом или с персонажем, несущим тяжёлый объект; при равенстве — в отсек с меньшим номером. Это перемещение не вызывает кормление. Среди отсеков с тушей или яйцом карноморфа, включая переносимые персонажем, где нет карноморфа, поместите 1 глодателя в отсеки с наименьшим и наибольшим номерами, по разу на отсек.', 'discard'],
    ['shortCircuit', 'Короткое замыкание', { type: 'closest' }, 'Поместите неисправность в каждый отсек с тремя жёлтыми значками предметов.', 'discard'],
    ['stalking', 'Слежка', { type: 'closestTwice' }, 'Если мясник на столе и жив, дважды переместите его к ближайшему персонажу (при равенстве — по числу карт действий, затем по порядку хода); иначе каждый персонаж без карт действий в руке разрешает встречу.', 'discard'],
    ['structuralWeakness', 'Структурная уязвимость', { type: 'corridor', num: 3 }, 'Поместите неисправность в каждый отсек, где есть хотя бы 1 персонаж. Среди отсеков с тушей или яйцом карноморфа, включая переносимые персонажем, где нет карноморфа, поместите 1 глодателя в отсеки с наименьшим и наибольшим номерами, по разу на отсек.', 'discard'],
    ['systemFailure', 'Сбой системы', { type: 'closest' }, 'Поместите неисправность в каждый отсек с тремя красными значками предметов. Если мясник на столе и жив, дважды переместите его к ближайшему персонажу (при равенстве — по числу карт действий, затем по порядку хода); иначе каждый персонаж без карт действий в руке разрешает встречу.', 'discard'],
];
export const RX_CARNOMORPH_EVENT_CARDS = Object.freeze(eventRows.map(([effect, name, move, text, finish], i) => Object.freeze({
    id: 'rxEvent' + (i + 1), effect, name, text, move, finish, noise: 'all',
})));
export const RX_CARNOMORPH_EVENT_BY_ID = Object.fromEntries(RX_CARNOMORPH_EVENT_CARDS.map(c => [c.id, c]));

export function rxCarnomorphEventText(card) {
    if (!card) return '';
    let movement;
    if (!card.move || card.move.type === 'none') movement = 'Движения нет.';
    // Every printed closest-movement band on this deck ends with «Break ties by fewest [cards] in hand,
    // then Turn order», so the text carries the tie-break instead of dropping it.
    else if (card.move.type === 'closest') movement = 'Движение: все карноморфы — к ближайшему персонажу. При равенстве — персонаж с наименьшим числом карт в руке, затем по порядку хода.';
    else if (card.move.type === 'closestTwice') movement = 'Движение: все карноморфы — к ближайшему персонажу, затем ещё раз. При равенстве — персонаж с наименьшим числом карт в руке, затем по порядку хода.';
    else movement = 'Движение: все карноморфы — коридор ' + card.move.num + '.';
    return movement + ' ' + card.text + ' Бросок кубика: каждый персонаж делает бросок шума.';
}

// Eight adaptation cards from CarnoAdaptDeck.png. Three are dealt face down, one to each of
// падальщик / мясной зверь / мясник, and revealed when that type first appears.
export const RX_CARNOMORPH_ADAPTATIONS = Object.freeze({
    agile: { name: 'Проворство', text: 'При естественном броске 2 или крите на кубике боя считайте результат равным 6.' },
    changeling: { name: 'Переменчивость', text: 'Все карноморфы проходят через закрытые двери, не разрушая их.' },
    fearless: { name: 'Бесстрашие', text: 'Карноморфа нельзя отогнать.' },
    hyperAggression: { name: 'Гиперагрессия', text: 'Когда карноморф входит в отсек с персонажем, он сразу атакует персонажа с меньшим числом карт действий; при равенстве — по порядку хода.' },
    quickening: { name: 'Ускорение', text: 'Увеличьте значения всех жетонов внезапной атаки на 1, включая глодателей.' },
    regenerativeTissue: { name: 'Регенерирующая ткань', text: 'При естественном броске 2, 3, 4, 5 или 6 на кубике боя увеличьте результат на 1.' },
    tentacle: { name: 'Щупальце', text: 'Когда атака карноморфа заставляет цель потерять 1 здоровье или получить тяжёлую травму, цель теряет ещё 1 здоровье. Один раз за атаку.' },
    voracious: { name: 'Прожорливость', text: 'Карноморфы могут кормиться даже в бою.' },
});

// 12 mutation cards from CarnoMutationDeck.png. Passive lines are marked in the card text; the
// active half is what the player actually plays by scanning an Infection card.
/** The picture of each Redux Mutation card: the game's own mutation art in client/art/carnomorph/mutation/,
 *  one file per card. Cards that share a name or effect with an original card use that card's picture;
 *  the rest are the nearest match (contortionist ~ trickster: both pass a neighbouring room without a noise roll). */
export const RX_MUTATION_ART = Object.freeze({
    adaptation: 'adaptation', boilingBlood: 'boilingBlood', claw: 'claw', gastric: 'gastric', mimicry: 'mimicry', scream: 'scream',
    contortionist: 'trickster', escapeMaster: 'escapeArtist', geneticMalfunction: 'genomeError',
    regenerativeTissue: 'regeneration', sharpenedSenses: 'senses', shapeshift: 'shapeChange',
});
export const RX_CARNOMORPH_MUTATIONS = Object.freeze({
    adaptation: { name: 'Адаптация', infected: 'Пассивно: при наборе карт действий берите на 1 карту больше. Активно: возьмите 2 карты действий.' },
    boilingBlood: { name: 'Кипящая кровь', infected: 'Пассивно: когда вы теряете здоровье или получаете тяжёлую травму от атаки, нанесите 1 ранение атакующему карноморфу. Активно: нанесите 2 ранения всем карноморфам в вашем отсеке; каждый другой персонаж в отсеке теряет 1 здоровье.' },
    claw: { name: 'Клешня', infected: 'Пассивно: рукопашная атака не вызывает ответной атаки карноморфа. Активно: совершите рукопашную атаку с 2 дополнительными ранениями, не получая карту заражения.' },
    contortionist: { name: 'Гибкость', infected: 'Пассивно: вы проходите через закрытые двери. Активно: переместитесь в соседний отсек без броска шума.' },
    escapeMaster: { name: 'Мастер побега', infected: 'Пассивно: когда вас атакуют при перемещении, возьмите 2 карты действий, выберите 1 и сбросьте обе. Активно: покиньте отсек с карноморфом, предотвратив атаку.' },
    gastric: { name: 'Гастрономическая революция', infected: 'Пассивно: вы можете нести 1 тушу или яйцо без слота руки. Активно: сбросьте тушу или яйцо в своём отсеке или переносимое вами, чтобы сбросить 1 тяжёлую травму и/или восстановить 3 здоровья.' },
    geneticMalfunction: { name: 'Генетическая неисправность', infected: 'Пассивно: когда вы получаете карту заражения от атаки, возьмите 1 карту действий. Активно: замените падальщика или мясного зверя в своём отсеке на карноморфа одного уровня ниже, сохранив его жетоны ранений.' },
    mimicry: { name: 'Мимикрия', infected: 'Пассивно: при атаке в фазу событий вы выбираете цель атаки в своём отсеке. Реакция: предотвратите атаку по себе.' },
    regenerativeTissue: { name: 'Регенерирующая ткань', infected: 'Пассивно: после паса восстановите 1 здоровье. Активно: восстановите 2 здоровья.' },
    scream: { name: 'Крик', infected: 'Пассивно: результаты «Опасность» на кубике шума не заставляют карноморфов двигаться в ваш отсек. Активно: отгоните карноморфа.' },
    shapeshift: { name: 'Смена формы', infected: 'Пассивно: при проверке внезапной атаки считайте, что в руке на 2 карты больше. Активно: переместитесь через технический коридор в любой отсек без броска шума, затем спасуйте.' },
    sharpenedSenses: { name: 'Обострённые чувства', infected: 'Пассивно: при броске шума от перемещения перебросьте кубик и выберите результат. Активно: сбросьте все символы «Опасность» в коридорах, связанных с вашим отсеком.' },
});

// Butcher Health deck: 12 cards, drawn exactly like the Redux Queen's health cards.
const butcherFaces = [
    ['mutationMarkers', 0, true, 'Если карту вытянул персонаж: каждый персонаж в комнате с мясником может сбросить 1 фишку мутации.', 1],
    ['draw2', 0, true, 'Если карту вытянул персонаж: каждый персонаж в комнате с мясником берёт 2 карты действий.', 1],
    ['repel', 0, true, 'Если карту вытянул персонаж: отгоните мясника.', 1],
    ['repel', 1, true, 'Если карту вытянул персонаж: отгоните мясника.', 2],
    ['contam', 1, true, 'Если карту вытянул персонаж: каждый персонаж в комнате с мясником получает 1 карту заражения.', 1],
    ['malf', 2, true, 'Если карту вытянул персонаж: положите неисправность в комнату мясника.', 1],
    ['contam', 2, true, 'Если карту вытянул персонаж: каждый персонаж в комнате с мясником получает 1 карту заражения.', 2],
    ['spawn', 3, true, 'Если карту вытянул персонаж: поместите 2 метагоргеров в комнату мясника. Это не столкновение и не вызывает внезапную атаку.', 2],
    ['bag', 3, true, 'Если карту вытянул персонаж: добавьте в мешок до 3 жетонов мясника.', 1],
];
export const RX_CARNOMORPH_BUTCHER_CARDS = Object.freeze(butcherFaces.flatMap(([effect, extra, byChar, text, copies]) =>
    Array.from({ length: copies }, (_, i) => Object.freeze({
        id: 'rxButcher-' + effect + '-' + extra + '-' + i, effect, extra, byChar, text,
        name: 'Дополнительный сброс: ' + extra, art: effect,
    }))));
export const RX_CARNOMORPH_BUTCHER_BY_ID = Object.fromEntries(RX_CARNOMORPH_BUTCHER_CARDS.map(c => [c.id, c]));
