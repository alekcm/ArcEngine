/**
 * Daily events and Chapter missions for Fall of Avalon.
 */

export const CHAPTER_MISSIONS = {
  1: {
    chapter: 1,
    title: 'Глава 1: Странствие начинается',
    desc: 'Охранный менгир в Куанахте (101) скоро угаснет. Найдите способ пробудить один из древних менгиров: в Кровавой долине (106) или в Бельме (107).',
    targetMenhirs: [106, 107],
    reward: { exp: 2, magic: 1 },
    nextChapter: 2
  },
  2: {
    chapter: 2,
    title: 'Глава 2: По следам первой экспедиции',
    desc: 'Путь ведёт в Тимберуолл (131) или Фаршир (109). Разузнайте судьбу пропавших героев Куанахта.',
    targetLocations: [131, 109],
    reward: { exp: 3, wealth: 2 },
    nextChapter: 3
  }
};

export const RANDOM_EVENTS = [
  {
    id: 'evt_1',
    name: 'Густой туман',
    desc: 'Белёсый туман стелется над холмами, скрывая тропы и ориентиры.',
    effect: 'Перемещение между локациями в этот день требует дополнительно 1 ед. энергии.',
    travelCostMod: 1
  },
  {
    id: 'evt_2',
    name: 'Стая воронья',
    desc: 'Чёрные птицы кружат над опустевшими полями, истошно каркая.',
    effect: 'Каждый персонаж вне поселения получает 1 ужас.',
    horrorOutsideSettlement: 1
  },
  {
    id: 'evt_3',
    name: 'Внезапная оттепель',
    desc: 'Ледяной ветер стихает, давая недолгую передышку измученной земле.',
    effect: 'Все персонажи восстанавливают 1 дополнительную энергию на рассвете.',
    bonusEnergy: 1
  },
  {
    id: 'evt_4',
    name: 'Шёпот искаженья',
    desc: 'Странные голоса звучат из пустоты, шепча забытые имена.',
    effect: 'Каждый персонаж должен потратить 1 еду или получить 1 ужас.',
    foodOrHorror: true
  },
  {
    id: 'evt_5',
    name: 'Следы каравана',
    desc: 'На дороге видны брошенные телеги торговцев, бежавших от наступающей тьмы.',
    effect: 'Персонаж с наибольшей Практичностью находит 1 еду и 1 золото.',
    forageBonus: true
  }
];

/**
 * Draws the daily event at dawn.
 */
export function drawDailyEvent(dayNumber) {
  const index = (dayNumber - 1) % RANDOM_EVENTS.length;
  return RANDOM_EVENTS[index];
}
