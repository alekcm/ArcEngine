// Chytrid physical components from the supplied Russian sheets; see the DLC status for adaptations.
export const CHYTRID_LIMITS = Object.freeze({ stinkhorn: 8, deathcap: 3, chyQueen: 1, germinator: 10, spore: 15, mycelium: 8 });
export const CHYTRID_GERMINATOR_ORDER = Object.freeze(Array.from({ length: 10 }, (_, i) => i % 2 ? 'purple' : 'green'));
export const CHYTRID_TOKEN_VALUES = Object.freeze({ stinkhorn: [1,1,2,2,2,3,3,3], deathcap: [2,3,3], chyQueen: [3,4,4] });
const all = ['stinkhorn', 'deathcap', 'chyQueen'], larger = ['deathcap', 'chyQueen'];
const designs = {
    infection: { name: 'Заражение', targets: larger, text: 'Поместите фишку спор на свой планшет. Все персонажи в отсеке получают по карте инфекции.' },
    blow: { name: 'Удар', targets: all, text: 'При двух тяжёлых травмах персонаж погибает; иначе получает тяжёлую травму.' },
    cut: { name: 'Порез', targets: all, text: 'Персонаж получает лёгкую рану и карту инфекции.' },
    charge: { name: 'Бросок', targets: all, text: 'Персонаж получает две лёгкие раны и фишку слизи.' },
    smallGrowth: { name: 'Маленький росток', targets: ['stinkhorn'], text: 'Поместите нарост в отсек. Персонаж получает фишку слизи.' },
    entangle: { name: 'Опутывание', targets: ['chyQueen'], text: 'Поместите мицелий. При тяжёлой травме персонаж погибает; иначе получает лёгкую рану за каждого отростка на планшете королевы.' },
    pseudopod: { name: 'Ложноножка', targets: larger, text: 'Поместите королеву в этот отсек; при атаке бегства — в отсек, который покидают. Она не атакует. Если нароста нет, поместите его.' },
    spikes: { name: 'Шипы', targets: larger, text: 'Персонажи в отсеке с двумя тяжёлыми травмами погибают; остальные получают тяжёлую травму.' },
};
const rows = [ ['infection',3],['infection',5],['blow',2],['cut',2],['cut',3],['cut',3],
    ['blow',3],['blow',4],['blow',5],['charge',4],['charge',5],['smallGrowth',2],
    ['blow',6],['entangle',3],['entangle',5],['smallGrowth',4],['pseudopod',4],['pseudopod',5],['spikes',5],['spikes',6] ];
// The supplied sheet reads row by row in this exact order (verified against the print:
// name, toughness splat and target icons of every one of the 20 cards), so ids follow the sheet.
export const CHYTRID_ATTACK_CARDS = rows.map(([effect, toughness], i) => Object.freeze({ id: 'chyAttack' + (i + 1), effect, toughness, ...designs[effect], sheetIndex: i }));
export const CHYTRID_ATTACK_BY_ID = Object.fromEntries(CHYTRID_ATTACK_CARDS.map(c => [c.id, c]));
export const CHYTRID_WEAKNESSES = Object.freeze({
    chitinDepletion: { name: 'Истощение хитина', text: 'После успешной атаки отростка при проверке урона возьмите 2 карты и выберите ту, что с меньшим номером.' },
    heightenedReadiness: { name: 'Повышенная готовность', text: 'Числовые значения на жетонах хитридов при внезапной атаке уменьшаются на 1 (минимум 1).' },
    slowReaction: { name: 'Медленная реакция', text: 'Можете перебросить кубик шума, если выполняете бросок на шум в отсеке с жетоном мицелия.' },
    parasitism: { name: 'Паразитирование', text: 'В конце игры, во время проверки победы, при проверке заражения берите 3 карты действий вместо 4.' },
    predictableMovements: { name: 'Предсказуемость движений', text: 'На кубике боя против отростков грань без символа считается гранью с символом отростка.' },
    fireVulnerability: { name: 'Уязвимость к огню', text: 'Когда хитрид получает урон от огнемёта или взрывчатки, он получает 1 дополнительный урон. В Redux граната считается взрывчаткой.' },
});

// Physical sheet order; Power Surge (13) is excluded from the original-board adaptation.
const E = [
 ['coolant','Утечка охлаждающей жидкости','growth',[4],['green'],'Если Генератор неисправен — запустите самоуничтожение, иначе поместите туда неисправность. Удалите карту и замешайте сброс.', 'remove'],
 ['lifeSupport','Сбой системы жизнеобеспечения','growth',[3],['purple'],'Поломка в каждом исследованном зелёном отсеке. Удалите карту и замешайте сброс.', 'remove'],
 ['shortCircuit','Короткое замыкание','growth',[2],['green'],'Огонь в каждый исследованный отсек с терминалом на уровне с энергией. По адаптации хитридов для классического корабля весь корабль считается без энергии — огонь не ставится. Удалите карту и замешайте сброс.', 'remove'],
 ['inside','Оно уже внутри нас','growth',[3],['green'],'Персонажи со спорами погибают, персонажи со слизью получают спору, остальные проверяют четыре карты.'],
 ['inside','Оно уже внутри нас','growth',[2],['purple'],'Персонажи со спорами погибают, персонажи со слизью получают спору, остальные проверяют четыре карты.'],
 ['ventilation','Споры в вентиляции','growth',[1],['green'],'Персонажи у техкоридоров получают заражение; споры в этих отсеках превращаются в наросты.'],
 ['server','Сбой работы сервера','growth',[1],['purple'],'Поломка в исследованном отсеке с терминалом с наименьшим номером на уровне с энергией. По адаптации хитридов для классического корабля весь корабль без энергии — поломка не ставится. Удалите карту и замешайте сброс.', 'remove'],
 ['cargoSystem','Сбой СОГ','growth',[4],['purple'],'Поместите огонь в эвакуационные отсеки A и B; персонажи там без карт действий получают тяжёлую рану.'],
 ['fire','Уничтожающий пожар','growth',[3],['purple'],'Огонь распространяется в соседние отсеки через незакрытые двери.'],
 ['through','Пройти насквозь','stinkhorn',[1],[],'Если возможно, поместите королеву, поломку и нарост в отсек с персонажем и отростком.'],
 ['eruption','Выброс спор','stinkhorn',[2],['green'],'Гнездо даёт яйцо или сбрасывает яйцо и распространяет споры в отсеки с техкоридорами.'],
 ['darkGrowth','Растущий во тьме','stinkhorn',[3],['purple'],'Персонажи у наростов получают слизь и заражение. Наросты у персонажей становятся мицелием, остальные растут.'],
 ['powerSurge','Скачок напряжения','growth',[2],['green'],'Переверните жетон времени неактивной стороной вверх. На классическом корабле фишка времени односторонняя — переворачивать нечего.'],
 ['airborne','Воздушно-капельная инфекция','growth',[1],['green'],'Споры в каждый отсек с персонажем со слизью; персонажи там получают слизь и заражение.'],
 ['airborne','Воздушно-капельная инфекция','growth',[4],['green'],'Споры в каждый отсек с персонажем со слизью; персонажи там получают слизь и заражение.'],
 ['creepingDeath','Ползучая смерть','stinkhorn',[4],['green'],'Поместите отросток и споры в каждый отсек с персонажами и входом в техкоридоры.'],
 ['infectedAir','Заражённый воздух','chyQueen',[1,2],['purple','purple'],'Персонажи у нароста или мицелия получают слизь и заражение; поместите споры в отсеки с персонажами.'],
 ['bloom','Цветение','deathcap',[1,2],['purple'],'Переместите королеву в исследованное гнездо, создайте соседние отростки; иначе разместите споры в неисследованных соседних отсеках.'],
 ['mycelium','Мицелий','chyQueen',[3,4],['green','green'],'Поломка в каждом отсеке с мицелием; споры во всех соседних отсеках.'],
 ['regrowth','Отрастание','deathcap',[3,4],['purple'],'Верните погибшего отростка на планшет и жетон в мешок; споры в соседних с отростками отсеках.'],
];
// The event sheet is also printed in this order: names, corridor hexagons, mover symbol and
// the green/purple growth tokens of each card were checked against the print.
export const CHYTRID_EVENT_CARDS = E.map(([effect,name,mover,numbers,growth,text,finish], i) => Object.freeze({ id:'chyEvent'+(i+1), effect,name,mover,numbers,growth,text,finish:finish||'discard',sheetIndex:i, move:{type:'none'}, noise:'all' }));
export const CHYTRID_EVENT_BY_ID = Object.fromEntries(CHYTRID_EVENT_CARDS.map(c => [c.id,c]));
/** «Рост» is printed in colour words on the card, never as the internal key: green/purple. */
const GROWTH_NAMES = { green: 'зелёный', purple: 'фиолетовый' };
function growthText(list) {
    const count = {};
    for (const g of list || []) count[g] = (count[g] || 0) + 1;
    const parts = Object.entries(count).map(([g, n]) => (GROWTH_NAMES[g] || g) + (n > 1 ? ' ×' + n : ''));
    return parts.length ? parts.join(', ') : 'нет';
}
export function chytridEventText(c) {
    // One direction for the whole pack, like Redux. «Рост» cards move spores (they are not figures),
    // every other card moves all Chytrid miniatures through the printed corridors.
    const kind = c.mover === 'growth' ? 'споры' : 'все хитриды';
    return 'Движение: ' + kind + ', коридоры ' + c.numbers.join(' и ') + '. Рост: ' + growthText(c.growth) + '. ' +
        c.text + ' Бросок кубика: каждый персонаж делает бросок шума.';
}
