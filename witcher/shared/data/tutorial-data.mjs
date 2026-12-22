// Authored campaign-only opponents. These are not printed monster or event cards.
export const TUTORIAL_VAMPIRE_ID = 'TUT-VAMPIRE';
export const TUTORIAL_DROWNER_ID = 'TUT-DROWNER';
export const TUTORIAL_SHADOW_ID = 'TUT-SHADOW';
export const TUTORIAL_VAMPIRE = {
    id: TUTORIAL_VAMPIRE_ID,
    key: 'tutorial-vampire',
    name: 'Высший вампир',
    cell: 'r1c1',
    start: 6,
    model: 'Брукса.obj',
    art: 'MON-14',
    level: 3,
    life: 2,
    legend: true,
    ability: 'Бьёт особыми атаками. Броня снимает часть урона каждого вашего хода. Уязвимостей нет.',
    trophy: 'Победа над высшим вампиром завершает обучающую миссию.',
    attacks: [
        { name: 'Удар из сумрака', text: 'Нанесите 3 урона. В следующий ход ведьмака его комбинация наносит на 2 урона меньше.' },
        { name: 'Кровавый голод', text: 'Сбросьте 1 случайную карту из руки (если её нет — с верха колоды), затем нанесите 2 урона.' },
        { name: 'Ночной натиск', text: 'Нанесите 3 урона. В следующий ход ведьмака нельзя разыгрывать жёлтые карты.' },
        { name: 'Когти древнего', text: 'Нанесите 4 урона.' },
    ],
};
/** The first battle: a small life pool, no ability, no trophy and no trophy-track movement. */
export const TUTORIAL_MONSTERS = [
    { id: TUTORIAL_DROWNER_ID, name: 'Раненый утопец', cell: '', practice: true, level: 1, life: 3, model: 'Утопленники.obj', art: 'MON-16', ability: 'Учебный противник: особых способностей нет.', trophy: 'Учебный бой не приносит трофей.' },
    { id: TUTORIAL_SHADOW_ID, name: 'Тень с площади', cell: '', memory: true, level: 3, life: 20, model: 'Брукса.obj', art: '', ability: 'Чародейка не успела его разглядеть. Он говорил и улыбался.', trophy: 'Это воспоминание: победить здесь нельзя.' },
];
/** Stacked battles: the starting hand, the top of the deck, the monster's attacks in order. Every
 *  plan is won with any choices of the pupil (tools/tutorial.test.mjs plays the worst ones). */
export const TUTORIAL_BATTLES = {
    [TUTORIAL_DROWNER_ID]: {
        hand: ['W-START-01', 'W-START-03', 'W-START-08', 'W-START-05'],
        deck: ['W-START-07', 'W-START-04', 'W-START-02', 'W-START-10'],
        life: ['MON-ATK-01', 'MON-ATK-02', 'MON-ATK-04'],
    },
    // Ламберт lends five strong cards together with the bag; they stay in the deck for good.
    'MON-01': {
        gift: ['W-A-15', 'W-A-17', 'W-A-12', 'W-A-18', 'W-A-16'],
        hand: ['W-A-15', 'W-A-17', 'W-START-03', 'W-START-05', 'W-START-07'],
        deck: ['W-START-04', 'W-A-18', 'W-START-06', 'W-A-16', 'W-START-08', 'W-A-12', 'W-START-10', 'W-START-01'],
        life: ['MON-ATK-01', 'MON-ATK-02', 'MON-ATK-04', 'MON-ATK-03'],
    },
    [TUTORIAL_VAMPIRE_ID]: {
        hand: ['W-A-15', 'W-A-12', 'W-START-03', 'W-START-05', 'W-START-07'],
        deck: ['W-START-04', 'W-A-17', 'W-A-18', 'W-START-06', 'W-A-16', 'W-START-08', 'W-START-01'],
        life: ['LM-ATK-01', 'LM-ATK-07'],
    },
};
/** The last battle of the sorceress: her own starting cards against an opponent out of her league. */
export const TUTORIAL_SORCERESS = {
    name: 'Чародейка', school: 'philippa', mage: true, barrier: 0, shield: 1, level: 1,
    skills: { combat: 1, defense: 1, alchemy: 1, spec: 1 },
    hand: ['M-START-12', 'M-START-13', 'M-START-19', 'M-START-18'],
    deck: ['M-START-16', 'M-START-14', 'M-START-17', 'M-START-20', 'M-START-15', 'M-START-11'],
    discard: [], removed: [], elixirs: [], bombs: [], mutagens: [], gear: [], keeps: [], trophies: [], ruins: [],
};
export const TUTORIAL_SHADOW_LIFE = ['LM-ATK-20', 'LM-ATK-19', 'MON-ATK-05', 'MON-ATK-06', 'MON-ATK-07', 'MON-ATK-12', 'MON-ATK-13', 'MON-ATK-08', 'MON-ATK-17', 'MON-ATK-18', 'MON-ATK-19', 'MON-ATK-20', 'MON-ATK-02', 'MON-ATK-03', 'MON-ATK-04', 'MON-ATK-14', 'MON-ATK-15', 'MON-ATK-16', 'MON-ATK-10', 'MON-ATK-11'];
