// Extra mage combat cards transcribed from Witcher/Маги/Референсы/Карты-для-колоды-чародеев.png.
const illustrate = (id, name, color, cost, fx, extra = {}) => ({
    id, name, color, terrain: 'joker', cost, fx, links: [], mageCard: true, ...extra,
});
const batch = (prefix, n, fn) => Array.from({ length: n }, (_, i) => fn(`${prefix}-${String(i + 1).padStart(2, '0')}`, i));
const illustrated = [
    ...batch('M-PORTAL', 5, (id) => illustrate(id, 'Портал', 'blue', 1, { draw: 2 }, {
        special: 'portal',
        text: 'Путешествие: разыграв карту в фазе I, выполните 3 перемещения; действие можно выполнить только в последней локации.',
    })),
    // Four variants: each Ulma Avalanche has exactly one differently-coloured link, dealing 1 damage.
    ...batch('M-ULMA-AVALANCHE', 4, (id, i) => {
        const color = ['blue', 'yellow', 'purple', 'red'][i];
        return illustrate(id, 'Лавина Ульмы', 'purple', 1, { dmg: 1, draw: -2 }, {
            any: true,
            links: [{ color, fx: { dmg: 1 } }],
            text: 'Эта карта может считаться картой любого цвета.',
        });
    }),
    ...batch('M-ALZUR-LIGHTNING', 5, (id) => illustrate(id, 'Молнии Альзура', 'red', 2, { dmg: 4, draw: 2 }, {
        special: 'energyZero',
        text: 'После розыгрыша этой карты понизьте свой уровень энергии до 0.',
    })),
    ...batch('M-CHAOS-CONTROL', 5, (id) => illustrate(id, 'Контроль хаоса', 'green', 0, { barrier: 2 }, {
        special: 'chaosControl',
        text: 'Бросьте кубик: 1–2 — увеличьте уровень энергии на 2; 3–4 — на 3; 5–6 — на 4.',
    })),
    ...batch('M-COUNTER-ATTACK', 5, (id) => illustrate(id, 'Контратака', 'yellow', 0, { draw: 2, energy: 2 }, {
        onDiscard: { dmg: 2, duelOnly: true },
        text: 'Если эта карта сброшена из руки или колоды из-за атаки противника, противник немедленно получает 2 урона.',
    })),
];
export const MAGE_EXTRA = illustrated;
