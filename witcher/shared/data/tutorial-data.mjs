// Authored campaign-only antagonist. This is not a printed monster or event card.
export const TUTORIAL_VAMPIRE_ID = 'TUT-VAMPIRE';
export const TUTORIAL_VAMPIRE = {
    id: TUTORIAL_VAMPIRE_ID,
    key: 'tutorial-vampire',
    name: 'Высший вампир',
    cell: 'r1c1',
    start: 6,
    model: 'Брукса.obj',
    level: 3,
    life: 20,
    legend: true,
    ability: 'Сценарный легендарный противник: используйте особые атаки этой карты; уязвимостей нет.',
    trophy: 'Победа над высшим вампиром завершает обучающую миссию.',
    attacks: [
        { name: 'Удар из сумрака', text: 'Нанесите 3 урона. В следующий ход ведьмака его комбинация наносит на 2 урона меньше.' },
        { name: 'Кровавый голод', text: 'Сбросьте 1 случайную карту из руки (если её нет — с верха колоды), затем нанесите 2 урона.' },
        { name: 'Ночной натиск', text: 'Нанесите 4 урона. В следующий ход ведьмака нельзя разыгрывать жёлтые карты.' },
        { name: 'Когти древнего', text: 'Нанесите 5 урона.' },
    ],
};
