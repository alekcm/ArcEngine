// original-characters.mjs — the ORIGINAL (2018) Action decks of the twelve base-game characters.
//
// The original game and Redux have entirely different crew decks, so nothing here is shared with
// CHARACTERS in cards.mjs (those are the Redux decks and stay untouched). The engine swaps the deck
// in when `state.rules === 'original'`: `assignCharacter` deals these keys, `cardDef` resolves them.
//
// Sources (all transcribed in docs/texts/CARDS_ORIGINAL_CREW_ACTIONS_RU.md and
// docs/texts/CARDS_ORIGINAL_CREW_ACTIONS_2_RU.md):
//   * Nemesis/Оригинальная игра/Персонажи/Колоды.jpg — Captain, Mechanic, Pilot, Scientist, Scout,
//     Soldier (nine pictures each; the tenth card of every deck is a second Search);
//   * Nemesis/Оригинальная игра/Персонажи/Персонаж - Действие.png (Medic), СЕО.png (CEO, 13 cards),
//     248E4305….png (Android), 86FAB06D….png (Psychologist), E5C04DF4….png (Convict),
//     EE2F8E93….png (Bounty Hunter) — ten cards each, two Searches printed.
//
// `cost` follows the engine convention: the number of cards discarded INCLUDING the card itself, so
// a printed «1» is `cost: 2`. Effects named `orig*` live in engine/original-decks.mjs; the other
// effects reuse the Redux handler whose printed text matches the original card.
// `art` names the illustration file (keys such as `search2` share the art of `search`).

const search = { name: 'Поиск', cost: 1, noCombat: true, effect: 'search', art: 'search',
    text: 'Уменьшите количество предметов в комнате на 1. Вытяните 2 карты предметов из колоды цвета вашей комнаты: 1 возьмите, другую положите под низ колоды.' };
const search2 = { ...search };
const rest = { name: 'Отдых', cost: 1, noCombat: true, effect: 'rest',
    text: 'Просканируйте все карты заражения в руке и удалите все карты без ИНФЕКЦИИ. Если хотя бы 1 карта была с инфекцией — процедура инфицирования.' };
const demolition = { name: 'Разрушение', cost: 1, effect: 'origDemolition',
    text: 'Разрушьте 1 закрытую дверь в любом коридоре, ведущем в вашу комнату. ИЛИ Поместите маркер неисправности в вашу комнату.' };
const belay = { name: 'Отставить', cost: 1, reaction: true, effect: 'interruption', art: 'interruption',
    text: 'Реакция: сбросьте эту карту, чтобы отменить действие другого игрока в вашей комнате (он оплачивает цену отменённого действия). ИЛИ Отмените «Отставить» другого игрока.' };
const computerSkills = { name: 'Владение компьютером', cost: 1, noCombat: true, effect: 'origComputerSkills',
    text: 'Откройте или закройте 1 дверь в любом коридоре, ведущем в вашу комнату. ИЛИ Если вы в комнате с компьютером — выполните действие этой комнаты бесплатно.' };
const repairText = 'Сбросьте маркер неисправности из вашей комнаты. ИЛИ Почините/повредите двигатель в машинном отсеке, в котором вы находитесь.';
const basicRepairs = { name: 'Базовый ремонт', cost: 3, noCombat: true, effect: 'origRepairs', art: 'repairs', text: repairText };
const repairs = { name: 'Ремонт', cost: 2, noCombat: true, effect: 'origRepairs', text: repairText };
const fastRepairs = { name: 'Быстрый ремонт', cost: 1, noCombat: true, effect: 'origRepairs', text: repairText };
const suppressingFire = { name: 'Огонь на подавление', cost: 1, effect: 'origSuppressingFire', art: 'coveringFire',
    text: 'В бою. Сбросьте 1 ед. боезапаса. Переместите себя или другого персонажа в вашей комнате (если он согласен), не вызывая атаки чужих.' };
const aimedShot = { name: 'Прицельный огонь', cost: 1, effect: 'origAimedShot', art: 'forcingFire',
    text: 'В бою. Выполните действие «Стрельба», используя ваше энергооружие. Вы можете один раз перебросить кубик атаки.' };

// `items` is the printed gear of the original character: the Android carries «Встроенное оружие»
// and the two Quest Items that replaced the Redux UPS, and the five characters whose Quest Item
// shirts are transcribed in docs/texts/CARDS_ORIGINAL_CHAR_ITEMS_TRAITS_RU.md carry their own two
// cards. The other characters keep the Redux Quest Item card (no printed transcription for it yet).
export const ORIGINAL_CHARACTERS = {
    // The six crew members take the printed 2018 gear: one weapon each (its own ammo and printed
    // effect) and the two Quest Items printed for them. Redux components — the wheelchair the
    // Scientist's Redux sheet carries, the Redux «Винтовка солдата» with 6 ammo, the single Redux
    // Quest Item per character — are not dealt under the original rules: these lists replace them.
    captain: { items: { startItems: [{ item: 'origRevolver', ammo: 6 }], questItems: ['origLogbook', 'origIntercom'] }, cards: {
        motivation: { name: 'Мотивация', cost: 1, effect: 'origMotivation', art: 'motivation', text: 'Все персонажи в вашей комнате (включая вас) берут по 1 карте действий.' },
        order: { name: 'Приказ', cost: 1, noCombat: true, effect: 'origOrder', art: 'authority', text: 'Выберите персонажа в вашей комнате и переместите его в соседнюю комнату по вашему выбору. Можно без согласия выбранного персонажа.' },
        reload: { name: 'Перезарядка', cost: 1, effect: 'origReload', art: 'reload', text: 'Добавьте 1 ед. боезапаса в ваш револьвер.' },
        suppressingFire, basicRepairs, search, search2, rest, demolition, belay,
    } },
    mechanic: { items: { startItems: [{ item: 'origSawedOff', ammo: 2 }], questItems: ['origFlashlight', 'origPlasmaBurner'] }, cards: {
        technicalCorridors: { name: 'Технические коридоры', cost: 1, noCombat: true, effect: 'techCorridors', art: 'technicalCorridors', text: 'Сбросьте ещё 1 карту. Используйте в комнате, соединённой с техническими коридорами: переместите персонажа в любую другую такую комнату. После этого вы обязаны спасовать.' },
        pyrotechnician: { name: 'Пиротехник', cost: 2, noCombat: true, effect: 'fightFire', art: 'fightFire', text: 'Сбросьте любой предмет, чтобы поместить маркер пожара в вашу комнату. ИЛИ Сбросьте маркер пожара из вашей комнаты.' },
        ingenuity: { name: 'Смекалка', cost: 1, noCombat: true, effect: 'origIngenuity', text: 'Сбросьте маркер неисправности из вашей комнаты. ИЛИ Почините/повредите двигатель в машинном отсеке. ИЛИ Создайте предмет: любой жёлтый предмет можно использовать как инструменты.' },
        fastRepairs, computerSkills, search, search2, rest, demolition, belay,
    } },
    pilot: { items: { startItems: [{ item: 'origPilotShotgun', ammo: 2 }], questItems: ['origEvacKey', 'origOrbitalManeuver'] }, cards: {
        piloting: { name: 'Пилотирование', cost: 1, noCombat: true, effect: 'origPiloting', text: 'Если вы на исправном мостике или в комнате с компьютером — выполните действие этой комнаты бесплатно. ИЛИ В комнате с компьютером: проверьте координаты.' },
        oldFriend: { name: 'Старый друг', cost: 1, noCombat: true, effect: 'origOldFriend', art: 'piloting', text: 'Если вы в исправной комнате и в ней нет чужого — выполните действие этой комнаты бесплатно.' },
        knowledgeOfShip: { name: 'Знание корабля', cost: 1, noCombat: true, effect: 'origKnowledgeOfShip', text: 'Откройте или закройте 1 дверь в любом коридоре, ведущем в вашу комнату. ИЛИ Посмотрите оборот 1 неисследованной комнаты (жетон исследования не смотрите).' },
        repairs, computerSkills, search, search2, rest, demolition, belay,
    } },
    scientist: { items: { startItems: [{ item: 'origScientistPistol', ammo: 3 }], questItems: ['origHoloComputer', 'origLabEquipment'] }, cards: {
        accessDenied: { name: 'Отказ в доступе', cost: 1, noCombat: true, effect: 'origAccessDenied', art: 'computerSkills', text: 'В комнате с компьютером: выполните действие этой комнаты бесплатно. ИЛИ В комнате с компьютером: поместите маркер неисправности в 1 комнату с компьютером.' },
        threatAssessment: { name: 'Оценка угрозы', cost: 1, noCombat: true, effect: 'riskAssessment', art: 'riskAssessment', text: 'В комнате с компьютером: посмотрите верхнюю карту колоды событий. Оставьте её сверху или положите под низ колоды.' },
        intranet: { name: 'Интранет', cost: 2, noCombat: true, effect: 'intranet', text: 'В комнате с компьютером: выполните действие любой исправной комнаты с компьютером бесплатно.' },
        repairs, computerSkills, search, search2, rest, demolition, belay,
    } },
    scout: { items: { startItems: [{ item: 'origScoutRifle', ammo: 4 }], questItems: ['origMotionSensor', 'origSecurityKey'] }, cards: {
        scavenging: { name: 'Мародёрство', cost: 1, noCombat: true, effect: 'scavenging', text: 'Сбросьте ещё 1 карту. Уменьшите количество предметов в комнате на 1 (можно даже если предметов не осталось). Вытяните 2 карты предметов цвета комнаты: 1 возьмите, другую под низ.' },
        reconnaissance: { name: 'Разведка', cost: 2, noCombat: true, effect: 'origReconnaissance', text: 'Переместитесь в любую соседнюю комнату, не бросая кубик шума.' },
        adrenaline: { name: 'Адреналин', cost: 1, effect: 'origAdrenaline', text: 'В бою. Выполните действие «Стрельба» и возьмите карту действия. ИЛИ Выполните действие «Побег» и возьмите карту действия.' },
        suppressingFire, basicRepairs, search, search2, rest, demolition, belay,
    } },
    soldier: { items: { startItems: [{ item: 'origCombatRifle', ammo: 5 }], questItems: ['origBodyArmor', 'origAutoloader'] }, cards: {
        coveringFire: { name: 'Заградительный огонь', cost: 1, effect: 'origSuppressingFire', text: 'В бою. Сбросьте 1 ед. боезапаса. Переместите себя и/или другого персонажа в вашей комнате (если он согласен), не вызывая атаки чужих.' },
        aimedShot,
        nervesOfSteel: { name: 'Стальные нервы', cost: 1, reaction: true, effect: 'preventAttack', text: 'Реакция: сбросьте эту карту во время внезапной атаки, чтобы игнорировать её эффект.' },
        burstFire: { name: 'Стрельба очередью', cost: 1, effect: 'origBurstFire', art: 'myLittleFriend', text: 'В бою. Сбросьте весь боезапас боевой винтовки, чтобы выполнить действие стрельбы. Вы наносите 1 доп. рану за каждые 2 потраченные ед. боезапаса, даже если промахнулись.' },
        basicRepairs, search, search2, rest, demolition, belay,
    } },
    ceo: { items: { questItems: ['evacCodes', 'navCodes'] }, cards: {
        // The CEO's base deck really has 13 cards: 1 Search, 2 Protect, 2 Robot Attack and 8 others.
        search,
        protect: { name: 'Защита', cost: 1, removeAfter: true, effect: 'protect', text: 'Уберите карту из игры: переместитесь в соседнюю комнату, не вызывая атаки чужих.' },
        protect2: { name: 'Защита', cost: 1, removeAfter: true, effect: 'protect', art: 'protect', text: 'Уберите карту из игры: переместитесь в соседнюю комнату, не вызывая атаки чужих.' },
        robotAttack: { name: 'Атака робота', cost: 1, effect: 'origRobotAttack', art: 'roboticPunch', text: 'Выберите чужого в вашей комнате и бросьте кубик атаки. При любом результате, кроме промаха, нанесите не менее 1 раны. Если ранили — +1 рана за каждый сброшенный жетон энергии.' },
        robotAttack2: { name: 'Атака робота', cost: 1, effect: 'origRobotAttack', art: 'roboticPunch', text: 'Выберите чужого в вашей комнате и бросьте кубик атаки. При любом результате, кроме промаха, нанесите не менее 1 раны. Если ранили — +1 рана за каждый сброшенный жетон энергии.' },
        computerSkills,
        justOneMoreThing: { name: 'Ах да, ещё кое-что…', cost: 0, reaction: true, removeAfter: true, effect: 'justOneMoreThing', text: 'Реакция: сыграйте после того, как спасовали вы и пасует другой игрок. Возьмите 1 карту действий и выполните дополнительный ход; затем вы автоматически пасуете.' },
        rest, demolition, belay, fastRepairs,
        stopIt: { name: 'Останови его!', cost: 0, reaction: true, removeAfter: true, effect: 'stopIt', text: 'Реакция: уберите карту из игры, чтобы проигнорировать эффекты атаки чужого.' },
        authority: { name: 'Авторитет', cost: 1, effect: 'origAuthority', art: 'command', text: 'Выберите другого персонажа в вашей комнате: он берёт 1 карту действий и перемещается в соседнюю комнату по вашему выбору.' },
    } },
    android: { items: { startItems: [{ item: 'origArmWeapon', ammo: 3 }, { item: 'synthetic' }], questItems: ['powerSource', 'deactivationModule'] }, cards: {
        search, search2,
        selfRecovery: { name: 'Самовосстановление', cost: 1, noCombat: true, effect: 'origSelfRecovery', art: 'selfRepair', text: 'Сбросьте изоленту или инструменты, чтобы перевязать 1 свою тяжёлую рану или вылечить все лёгкие раны. ИЛИ Сбросьте маркер неисправности из вашей комнаты.' },
        demolition, belay, repairs, computerSkills,
        directAccess: { name: 'Прямой доступ', cost: 1, noCombat: true, effect: 'origDirectAccess', art: 'protocolOverride', text: 'В комнате с компьютером: посмотрите оборот любой неисследованной комнаты и её жетон исследования. ИЛИ В комнате с компьютером: откройте или закройте любую 1 дверь.' },
        builtInTerminal: { name: 'Встроенный терминал', cost: 2, noCombat: true, effect: 'origBuiltInTerminal', art: 'alwaysPrepared', text: 'В комнате с компьютером: проверьте координаты. ИЛИ Проверьте состояние 1 любого двигателя.' },
        efficiency: { name: 'Эффективность', cost: 1, noCombat: true, effect: 'origEfficiency', art: 'powerUp', text: 'Выполните действие комнаты бесплатно. ИЛИ Сбросьте любое число карт действий с руки и возьмите столько же.' },
    } },
    // The Psychologist's printed «Пистолет» is the same card as the Scientist's (energy weapon,
    // ammo 3, two crosshairs count as one), so it is the same key.
    psych: { items: { startItems: [{ item: 'origScientistPistol', ammo: 3 }], questItems: ['spyDrone', 'emotionScanner'] }, cards: {
        search, search2, rest, demolition, belay, basicRepairs, computerSkills,
        wouldYouKindly: { name: 'Будь так любезен…', cost: 1, effect: 'wouldYouKindly', text: 'Выберите другого персонажа в вашей комнате: он немедленно выполняет базовое перемещение или стрельбу (действие и направление/цель выбираете вы) без доплаты картами.' },
        offerHelp: { name: 'Предложить помощь', cost: 1, noCombat: true, effect: 'lendAHand', art: 'lendAHand', text: 'Выберите 1 персонажа в вашей комнате: он берёт 2 карты действий, все остальные в комнате — по 1. Затем все персонажи в комнате сбрасывают по 1 карте.' },
        dontPanic: { name: 'Без паники', cost: 1, reaction: true, effect: 'dontPanic', text: 'Реакция: сбросьте во время внезапной атаки на вас или другого персонажа в вашей комнате, чтобы игнорировать её эффект.' },
    } },
    // The printed key lies on the Convict's sheet at setup and is handed to the Bounty Hunter before
    // the first turn (setup.finish does the hand-over), so the Convict starts holding both cards.
    convict: { items: { startItems: [{ item: 'cuffs' }, { item: 'origCuffKey' }], questItems: ['origPipe', 'cyberProsthetic'] }, cards: {
        search, search2, rest, demolition, repairs,
        iNeedThis: { name: 'Мне это нужно', cost: 1, reaction: true, effect: 'interruption', art: 'interruption', text: 'Реакция: сбросьте, чтобы отменить действие другого игрока в вашей комнате (он платит цену); это нельзя отменить «Отставить». ИЛИ Сбросьте сразу после «Поиска» другого персонажа в вашей комнате, чтобы взять сброшенную им карту предмета.' },
        shortTemper: { name: 'Вспыльчивость', cost: 1, noCombat: true, effect: 'origShortTemper', art: 'shortTemper', text: 'Выполните действие комнаты бесплатно, даже если в ней неисправность. Затем бросьте кубик шума.' },
        catchThis: { name: 'Лови!', cost: 2, effect: 'origCatchThis', art: 'catchThis', text: 'Сбросьте 1 тяжёлый предмет: выполните перемещение, не вызывая атаки чужих.' },
        coldCalculation: { name: 'Холодный расчёт', cost: 2, effect: 'origColdCalculation', art: 'duckAndCover', text: 'Если вы в комнате с другим персонажем — переместитесь в соседнюю комнату, не вызывая атаки чужих. Закройте дверь в коридоре, через который прошли.' },
        bash: { name: 'Бах!', cost: 1, effect: 'origBash', art: 'bash', text: 'Выполните базовое действие ближнего боя. Нанесите +1 рану, даже если промахнулись.' },
    } },
    // «Винтовка 247», ammo 5, no printed extra effect; the Redux carbine is a different card.
    bounty: { items: { startItems: [{ item: 'origBountyRifle', ammo: 5 }, { item: 'laika' }], questItems: ['searchMode', 'attackMode'] }, cards: {
        search, search2, rest, demolition, belay, repairs, aimedShot,
        tacticalRetreat: { name: 'Тактический отход', cost: 1, effect: 'tacticalMove', art: 'tacticalMove', text: 'Уменьшите боезапас любого вашего оружия на 1: переместите себя и 1 любого чужого из вашей комнаты в соседнюю без броска шума; атаки чужих не происходят.' },
        goGirl: { name: 'Вперёд!', cost: 1, effect: 'goGirl', text: 'Переместите Лайку в соседнюю комнату или верните её на планшет персонажа.' },
        protector: { name: 'Защитница', cost: 1, reaction: true, effect: 'sentinel', art: 'sentinel', text: 'Реакция, только если Лайка на планшете: сбросьте во время внезапной атаки, чтобы игнорировать её. ИЛИ Когда атака чужого убила бы вас — сбросьте Лайку (карту и фигурку) и игнорируйте атаку.' },
    } },
    medic: { items: { startItems: [{ item: 'origInjector', ammo: 2 }], questItems: ['origSurgeonKit', 'origStimulants'] }, cards: {
        intervention: { name: 'Вмешательство', cost: 1, reaction: true, effect: 'interruption', art: 'interruption', text: 'Реакция: сбросьте, чтобы отменить действие другого игрока в вашей комнате (он оплачивает цену). ИЛИ Отмените «Отставить» другого игрока.' },
        injection: { name: 'Инъекция', cost: 1, effect: 'origInjection', art: 'neurotoxicGas', text: 'Сбросьте боеприпас инъектора: персонаж в вашей комнате сбрасывает 1 карту с руки и получает 1 заражение ИЛИ берёт 3 карты действий.' },
        healer: { name: 'Лекарь', cost: 1, noCombat: true, effect: 'origHealer', art: 'fieldSurgery', text: 'Вылечите 1 перевязанную тяжёлую рану персонажу в вашей комнате; если комната зелёная — он берёт 1 карту. ИЛИ Перевяжите 1 тяжёлую рану любому в комнате; если комната зелёная — он берёт 1 карту.' },
        rest,
        firstAid: { name: 'Первая помощь', cost: 2, noCombat: true, effect: 'origFirstAid', text: 'Вылечите все лёгкие раны или перевяжите 1 тяжёлую рану любому персонажу в вашей комнате. Если комната зелёная — он берёт 1 карту.' },
        search, search2,
        programming: { name: 'Программирование', cost: 1, noCombat: true, effect: 'origComputerSkills', art: 'computerSkills', text: computerSkills.text },
        demolition, repairs,
    } },
};

/** The original deck of a character (or null when the character exists only in Redux). */
export function originalCards(charId) {
    const ch = ORIGINAL_CHARACTERS[charId];
    return ch ? ch.cards : null;
}
