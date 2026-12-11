/* Dune setup data and deterministic state helpers for the tabletop. */
const DuneModel = {
  DUKE_VIDAL: { id: 'duke-vidal', name: 'Дюк Прад Видаль', strength: 6, special: 'duke-vidal' },
  LEADERS: {
    atreides: [
      { id: 'atreides-duncan', name: 'Дункан Айдахо', strength: 3 }, { id: 'atreides-gurney', name: 'Гурни Халлек', strength: 4 },
      { id: 'atreides-thufir', name: 'Туфир Хават', strength: 5 }, { id: 'atreides-yueh', name: 'доктор Юэ', strength: 1 },
      { id: 'atreides-jessica', name: 'леди Джессика', strength: 5 },
    ],
    'bene-gesserit': [
      { id: 'bg-irulan', name: 'принцесса Ирулан', strength: 5 }, { id: 'bg-wanna', name: 'Ванна Маркус', strength: 5 },
      { id: 'bg-ramallo', name: 'мать Рамалло', strength: 5 }, { id: 'bg-margot', name: 'Марго Фенринг', strength: 5 },
    ],
    emperor: [
      { id: 'emperor-fenring', name: 'Хасимир Фенринг', strength: 6 }, { id: 'emperor-kolona', name: 'полковник Колона', strength: 3 },
      { id: 'emperor-aramsham', name: 'капитан Арамшам', strength: 5 }, { id: 'emperor-wensicia', name: 'Венсиция Коррино', strength: 2 },
      { id: 'emperor-garon', name: 'башар Гарон', strength: 3 },
    ],
    fremen: [
      { id: 'fremen-stilgar', name: 'Стилгар', strength: 7 }, { id: 'fremen-chani', name: 'Чани', strength: 6 },
      { id: 'fremen-otheym', name: 'Отейм', strength: 5 }, { id: 'fremen-jamis', name: 'Джеймис', strength: 2 },
      { id: 'fremen-mapes', name: 'Шаддаут Мейпс', strength: 3 },
    ],
    harkonnen: [
      { id: 'harkonnen-feyd', name: 'Фейд-Раута', strength: 6 }, { id: 'harkonnen-piter', name: 'Питер де Врис', strength: 3 },
      { id: 'harkonnen-rabban', name: 'Зверь Раббан', strength: 4 }, { id: 'harkonnen-nefud', name: 'капитан Нефуд', strength: 2 },
      { id: 'harkonnen-umman', name: 'Умман Куду', strength: 1 },
    ],
    guild: [
      { id: 'guild-ertun', name: 'Эртун', strength: 4 }, { id: 'guild-loyxo', name: 'Лойксо', strength: 1 },
      { id: 'guild-crozeed', name: 'Крозид', strength: 2 }, { id: 'guild-serello', name: 'звездочёт Серелло', strength: 5 },
      { id: 'guild-olar', name: 'Олар', strength: 3 },
    ],
    choam: [
      { id: 'choam-duke-verdun', name: 'герцог Вердюн', strength: 3 }, { id: 'choam-rajiv-londine', name: 'Раджив Лондин', strength: 3 },
      { id: 'choam-frankos-aru', name: 'Франкос Ару', strength: 4 }, { id: 'choam-lady-jalma', name: 'леди Джалма', strength: 4 },
      { id: 'choam-auditor', name: 'Аудитор', strength: 2 }, { id: 'choam-viscount-tull', name: 'виконт Тулл', strength: 2 },
    ],
    ixians: [
      { id: 'ixian-dominic-vernius', name: 'Доминик Верниус', strength: 4 }, { id: 'ixian-ctair-pilru', name: 'К’Тэйр Пилру', strength: 5 },
      { id: 'ixian-cammar-pilru', name: 'Каммар Пилру', strength: 1 }, { id: 'ixian-kailea-vernius', name: 'Кайлеа Верниус', strength: 2 },
      { id: 'ixian-tessia-vernius', name: 'Тессия Верниус', strength: 5 },
    ],
    tleilaxu: [
      { id: 'tleilaxu-hidar-fen-ajidica', name: 'Хидар Фен Аджидика', strength: 4 }, { id: 'tleilaxu-zoal', name: 'Зоал', strength: 0, special: 'zoal' },
      { id: 'tleilaxu-master-zaaf', name: 'Мастер Зааф', strength: 3 }, { id: 'tleilaxu-blin', name: 'Блин', strength: 1 },
      { id: 'tleilaxu-wykk', name: 'Викк', strength: 2 },
    ],
    richese: [
      { id: 'richese-haloa-rund', name: 'Халоа Ранд', strength: 2 }, { id: 'richese-ein-calima', name: 'Эйн Калимар', strength: 5 },
      { id: 'richese-flinto-kinnis', name: 'Флинто Киннис', strength: 3 }, { id: 'richese-talis-balt', name: 'Талис Балт', strength: 2 },
    ],
    ecaz: [
      { id: 'ecaz-bindikk-narvi', name: 'Биндикк Нарви', strength: 2 }, { id: 'ecaz-ilesa', name: 'Илеса Эказ', strength: 3 },
      { id: 'ecaz-rivvy-dinari', name: 'Ривви Динари', strength: 3 }, { id: 'ecaz-sanya', name: 'Санья Эказ', strength: 4 },
      { id: 'ecaz-whitmore-bludd', name: 'Уитмор Бладд', strength: 4 },
    ],
    moritani: [
      { id: 'moritani-lupino-ord', name: 'Лупино Орд', strength: 5 }, { id: 'moritani-grieu-kronos', name: 'Гриеу Кронос', strength: 4 },
      { id: 'moritani-kiih-resser', name: 'Киих Рессер', strength: 4 }, { id: 'moritani-trin-kronos', name: 'Трин Кронос', strength: 2 },
      { id: 'moritani-vando-terboli', name: 'Вандо Терболи', strength: 1 },
    ],
  },
  TREACHERY_CARDS: [
    { id: 'baliset', name: 'Балисет', type: 'worthless', copies: 2 },
    { id: 'chaumas', name: 'Чаумас', type: 'weapon', weapon: 'poison', copies: 2 },
    { id: 'chaumurky', name: 'Чаумурки', type: 'weapon', weapon: 'poison', copies: 2 },
    { id: 'cheap-hero', name: 'Дешёвый герой', type: 'cheap-hero', copies: 2 },
    { id: 'crysknife', name: 'Крис-нож', type: 'weapon', weapon: 'kinetic', copies: 2 },
    { id: 'elacca-drug', name: 'Элакка', type: 'weapon', weapon: 'poison', copies: 1 },
    { id: 'family-atomics', name: 'Атомика дома', type: 'action', copies: 1 },
    { id: 'gom-jabbar', name: 'Гом-Джаббар', type: 'weapon', weapon: 'poison', copies: 1 },
    { id: 'harj', name: 'Харж', type: 'action', copies: 1 },
    { id: 'jubba-cloak', name: 'Плащ Джубба', type: 'worthless', copies: 1 },
    { id: 'karama', name: 'Карама', type: 'action', copies: 1 },
    { id: 'kull-wahad', name: 'Кулл-Вахад', type: 'worthless', copies: 1 },
    { id: 'kulon', name: 'Кулон', type: 'worthless', copies: 1 },
    { id: 'la-la-la', name: 'Ла-ла-ла', type: 'worthless', copies: 2 },
    { id: 'lasgun', name: 'Лазган', type: 'weapon', weapon: 'lasgun', copies: 1 },
    { id: 'maula-pistol', name: 'Пистолет Маулы', type: 'weapon', weapon: 'kinetic', copies: 1 },
    { id: 'shield', name: 'Щит', type: 'defense', defense: 'kinetic', copies: 2 },
    { id: 'slip-tip', name: 'Слип-тип', type: 'weapon', weapon: 'kinetic', copies: 2 },
    { id: 'snooper', name: 'Сниффер', type: 'defense', defense: 'poison', copies: 2 },
    { id: 'solaris', name: 'Солярис', type: 'action', copies: 1 },
    { id: 'stunner', name: 'Оглушитель', type: 'weapon', weapon: 'kinetic', copies: 1 },
    { id: 'tleilaxu-ghola', name: 'Гхола Тлейлаксу', type: 'action', copies: 1 },
    { id: 'trip-to-gamont', name: 'Путешествие на Гамонт', type: 'worthless', copies: 1 },
    { id: 'truthtrance', name: 'Истинное внушение', type: 'action', copies: 1 },
    { id: 'weather-control', name: 'Контроль погоды', type: 'action', copies: 1 },
  ],
  // Treachery deck — expansion cards (DECK TREACHERY EXPANSION + EXPANSION 3,
  // transcribed from the card faces). Effects are resolved in resolveBattle:
  // `special` marks the combat tricks, `weapon`/`defense` keep the printed type.
  TREACHERY_EXPANSION_CARDS: [
    { id: 'shield-snooper', name: 'Щит-Сниффер', type: 'defense', defense: 'kinetic', alsoDefense: 'poison', keepOnWin: true,
      note: 'Считается и Щитом (защита от снаряда), и Сниффером (защита от яда).' },
    { id: 'chemistry', name: 'Химия', type: 'defense', defense: 'poison', countsAsWeaponWithDefense: true, keepOnWin: true,
      note: 'Защита от яда; если сыграна вместе с другой защитой — становится ядовитым оружием.' },
    { id: 'poison-tooth', name: 'Ядовитый зуб', type: 'weapon', weapon: 'poison', killsBothLeaders: true, ignoresSnooper: true,
      optional: true, discardAlways: true, note: 'Убивает обоих лидеров, Сниффер не спасает; можно отказаться после результата.' },
    { id: 'basilia-weapon', name: 'Оружие Базилии', type: 'weapon', weapon: 'poison', killsBeforeResolve: true,
      keepOnWin: true, note: 'Убивает лидера соперника до подсчёта; спасает только Сниффер.' },
    { id: 'poison-blade', name: 'Ядовитый клинок', type: 'weapon', weapon: 'poison', bothTypes: true, keepOnWin: true,
      note: 'Считается и снарядным, и ядовитым оружием.' },
    { id: 'hunter-seeker', name: 'Охотник-искатель', type: 'weapon', weapon: 'kinetic', killsBeforeResolve: true, shieldSaves: true, keepOnWin: true,
      note: "Убивает лидера соперника до подсчёта; спасает только Щит." },
    { id: 'weirding-way', name: 'Путь Вейрдинга', type: 'weapon', weapon: 'kinetic', countsAsDefenseWithWeapon: true, keepOnWin: true,
      note: 'Снарядное оружие; если сыграно вместе с другим оружием — становится защитой от снаряда.' },
    { id: 'artillery-strike', name: 'Артиллерийский удар', type: 'weapon', weapon: 'special', killsBothLeaders: true,
      shieldSaves: true, leadersDoNotCount: true, discardAlways: true,
      note: 'Убивает обоих лидеров; Щит спасает, но выживший лидер не идёт в счёт. Побеждает тот, кто больше набрал на колесе.' },
    { id: 'thumper', name: 'Трампетер', type: 'action', phase: 'spice-blow', note: 'Вместо открытия карты пряности вызывает Шай-Хулуда.' },
    { id: 'harvester', name: 'Комбайн', type: 'action', phase: 'spice-blow', note: 'Удваивает только что открытую вспышку пряности.' },
    { id: 'harass-and-withdraw', name: 'Измотать и отступить', type: 'action', phase: 'battle', keepOnWin: false,
      note: 'Недиланные силы уходят в резерв, лидер гибнет как обычно; отменяется предателем.' },
    { id: 'recruits', name: 'Новобранцы', type: 'action', phase: 'revival', note: 'Удваивает бесплатное возрождение всех фракций, лимит 7.' },
    { id: 'reinforcements', name: 'Подкрепления', type: 'action', phase: 'battle', dialBonus: 2, reservesToTanks: 3,
      note: '+2 к колесу, затем 3 силы из резерва в Баки (нужно хотя бы 3 в резерве).' },
    { id: 'amal', name: 'Амаль', type: 'action', phase: 'any',
      note: 'В начале любой фазы: все сбрасывают половину пряности (вверх) в банк.' },
  ],
  // Richese cache of Liquidation Treachery cards (faction sheet: "a separate cache
  // of 10 Richese Treachery Cards ... not part of your hand").
  RICHESE_LIQUIDATION_CARDS: [
    { id: 'juice-of-sapho', name: 'Сок сафо', type: 'action', liquidation: true },
    { id: 'distrans', name: 'Дистранс', type: 'action', liquidation: true },
    { id: 'nullentropy-box', name: 'Ящик нуль-энтропии', type: 'action', liquidation: true },
    { id: 'portable-snooper', name: 'Портативный сниффер', type: 'defense', defense: 'poison', liquidation: true },
    { id: 'richese-lasgun', name: 'Лазган Ричез', type: 'weapon', weapon: 'lasgun', liquidation: true },
    { id: 'holtzmann-shield', name: 'Щит Гольцмана', type: 'defense', defense: 'kinetic', liquidation: true },
    { id: 'sapho-still', name: 'Сафо-дистиллятор', type: 'worthless', liquidation: true },
    { id: 'metallurgical-suite', name: 'Металлургический комплект', type: 'worthless', liquidation: true },
    { id: 'trade-contract', name: 'Торговый контракт', type: 'worthless', liquidation: true },
    { id: 'heighliner-patent', name: 'Патент хайлайнера', type: 'worthless', liquidation: true },
  ],
  NO_FIELD_VALUES: [0, 3, 5],
  // Stronghold deck (DECK STRONGHOLDS): one card per stronghold, dealt face up at
  // setup. Each card repeats or replaces the printed stronghold advantage.
  STRONGHOLD_CARDS: [
    // Arrakeen's card is the Bank subsidy: when paying spice for forces in a battle
    // here, 2 spice are paid automatically by the Spice Bank (printed map advantage
    // still adds its +1 strength).
    { siteId: 'arrakeen', advantage: 'bank-subsidy', name: 'Арракин', text: 'При оплате пряности за силы в бою здесь 2 пряности автоматически платит банк.' },
    { siteId: 'carthag', advantage: 'carthag', name: 'Кархаг', text: 'Если вы не играете ядовитое оружие, любая неядовитая защита считается Сниффером.' },
    { siteId: 'habbanya-erg', advantage: 'habbanya-erg', name: 'Ситч Хаббанья', text: 'Победа при равенстве, несмотря на порядок бури или Сок сафо.' },
    { siteId: 'sietch-tabr', advantage: 'sietch-tabr', name: 'Ситч Табр', text: 'При победе получайте из банка половину силы, выставленной противником на колесе.' },
    { siteId: 'tueks-sietch', advantage: 'tueks-sietch', name: 'Ситч Туэка', text: '2 пряности из банка за каждую Worthless-карту в бою здесь.' },
    { siteId: 'hidden-mobile-stronghold', advantage: 'copy', name: 'Скрытая мобильная крепость Иксиан', text: 'Копирует преимущество любой другой контролируемой крепости (объявить до планов боя).' },
  ],
  // The deck holds exactly one card per stronghold; the card carries the advantage text
  // that would otherwise be printed on the map.
  buildStrongholdDeck() {
    return this.STRONGHOLD_CARDS.map((card) => ({ ...card }));
  },
  dealStrongholdCards(state) {
    if (!state) return {};
    const cards = {};
    for (const card of this.STRONGHOLD_CARDS) cards[card.siteId] = card.advantage;
    state.strongholdCards = cards;
    return cards;
  },
  nexusCardLabel(card, faction) {
    const mode = card.faction === faction ? 'Хитрость' : 'Предательство';
    const text = card.faction === faction ? card.cunning : card.betrayal;
    return `${card.faction} · ${mode}: ${text}`;
  },
  strongholdCardName(advantage) {
    const card = this.STRONGHOLD_CARDS.find((entry) => entry.advantage === advantage);
    return card ? card.name : advantage;
  },
  REVIVAL_LIMIT_WITH_RECRUITS: 7,
  // Storm deck (DECK STORM transcription): movement in sectors counter-clockwise,
  // "pause" = the storm does not move, "marker" = reposition to the next faction marker.
  STORM_CARDS: [
    { id: 'storm-0', name: 'Буря стоит', move: 0, pause: true, note: 'Буря не движется; станция экологического контроля может сдвинуть её на 1 сектор.' },
    { id: 'storm-1', name: 'Буря · 1 сектор', move: 1 },
    { id: 'storm-2', name: 'Буря · 2 сектора', move: 2 },
    { id: 'storm-3', name: 'Буря · 3 сектора', move: 3 },
    { id: 'storm-5', name: 'Буря · 5 секторов', move: 5 },
    { id: 'storm-6', name: 'Буря · 6 секторов', move: 6 },
    { id: 'storm-7', name: 'Буря · фронт', move: 7 },
    { id: 'storm-wheel', name: 'Колесо бури', move: 0, wheel: true, note: 'Две последние фракции в порядке бури скрыто выбирают 1–3; сумма задаёт ход бури.' },
    { id: 'storm-marker', name: 'Метка бури', move: 0, marker: true, note: 'Буря переходит к маркеру следующей фракции и меняет первого игрока; силы в песках под ней погибают.' },
  ],
  // Nexus deck (DECK NEXUS transcription / Ecaz & Moritani rulebook p. 11): one card
  // per faction with three effects — Betrayal (cancel that faction's advantage),
  // Cunning (its own faction only) and Secret Ally (that faction absent from the game).
  NEXUS_CARDS: [
    { id: 'nexus-atreides', faction: 'atreides', betrayal: 'отменить обзор плана сражения Атрейдесов', cunning: 'заставить противника открыть ещё один элемент плана', secretAlly: 'узнать один элемент чужого плана в сражении' },
    { id: 'nexus-harkonnen', faction: 'harkonnen', betrayal: 'отменить открытого предателя Харконненов', cunning: 'взять карту предателя и сдать одну обратно', secretAlly: 'взять две карты предателя в паузе ментата' },
    { id: 'nexus-bene-gesserit', faction: 'bene-gesserit', betrayal: 'запретить Голос Бене Гессерит', cunning: 'перевернуть советников в бойцов', secretAlly: 'использовать Голос в сражении' },
    { id: 'nexus-ixians', faction: 'ixians', betrayal: 'отменить торговую или технологическую способность Иксиан', cunning: 'считать всех субоидов полной силой в этом ходу', secretAlly: 'сбросить только что купленную карту и взять новую' },
    { id: 'nexus-choam', faction: 'choam', betrayal: 'заставить CHOAM сбросить случайную карту без компенсации', cunning: 'сбросить любую карту ради эффекта бесполезной карты', secretAlly: 'сбросить бесполезную карту за 2 пряности или посмотреть карту противника' },
    { id: 'nexus-moritani', faction: 'moritani', betrayal: 'убрать жетон террора с поля', cunning: 'ставить жетон террора в любую территорию', secretAlly: 'сохранить одну карту из проигранного сражения' },
    { id: 'nexus-ecaz', faction: 'ecaz', betrayal: 'вернуть силы союзника Эказ в резерв', cunning: 'получить Дюка Видаля на этот ход', secretAlly: 'узнать, есть ли у игрока ваши лидеры в предателях' },
    { id: 'nexus-richese', faction: 'richese', betrayal: 'сбросить карту Ричез или забрать их оплату', cunning: 'использовать два жетона No-Field за одну переброску', secretAlly: 'сбросить купленную карту и взять новую' },
    { id: 'nexus-emperor', faction: 'emperor', betrayal: 'заставить Императора платить за карту союзника либо отменить сардаукаров', cunning: 'считать 5 сил сардаукарами, если их нет в сражении', secretAlly: 'сохранить пряность при покупке карты или возродить 3 силы' },
    { id: 'nexus-guild', faction: 'guild', betrayal: 'забрать любую оплату перевозки себе', cunning: 'сделать вторую перевозку сразу после первой', secretAlly: 'перевозка по тарифу Гильдии и межпланетный переход' },
    { id: 'nexus-fremen', faction: 'fremen', betrayal: 'запретить Фрименам езду на черве или двойной ход', cunning: 'проехать на черве из пустыни без сил', secretAlly: 'избежать потерь от червя или бесплатно возродить 3 силы' },
    { id: 'nexus-tleilaxu', faction: 'tleilaxu', betrayal: 'отменить открытого Танцора лиц', cunning: 'заменить открытых Танцоров лиц', secretAlly: 'бесплатно возродить лидера и 5 сил по 1 пряности' },
  ],
  buildNexusDeck(seed = 1) {
    return this.shuffle(this.NEXUS_CARDS.map((card) => ({ ...card })), seed);
  },
  drawNexusCard(state) {
    if (!Array.isArray(state.nexusDeck) || !state.nexusDeck.length) {
      if (Array.isArray(state.nexusDeck) && state.nexusDeck.length === 0 && !state.nexusDeckEmpty) state.nexusDeckEmpty = true;
      state.nexusDeck = this.buildNexusDeck((Number(state.rngSeed) || 1) + (Number(state.round) || 0));
    }
    if (!state.nexusDeck.length) state.nexusDeck = this.buildNexusDeck((Number(state.rngSeed) || 1) + (Number(state.round) || 0));
    return state.nexusDeck.shift() || null;
  },
  // Rulebook: "If at the end of the Spice Blow and Nexus phase a Nexus occurred and
  // at least one alliance exists, any player not in an alliance may draw one Nexus
  // Card and keep it secret, or discard one they hold and draw a new one."
  drawNexusCardsAtNexus(state) {
    const awarded = [];
    // Nexus cards go to every faction that ends the Nexus without an alliance — even
    // when nobody formed one (the cards are the incentive to stay unaligned).
    const nexusHappened = state.nexusRound === state.round && state.nexusWindowOpen !== true;
    if (!nexusHappened) return { ok: false, awarded };
    if (state.nexusRoundDrawn === state.round) return { ok: false, awarded, already: true };
    state.nexusRoundDrawn = state.round;
    for (const player of state.players) {
      if ((state.alliances || []).some((alliance) => (Array.isArray(alliance) ? alliance : alliance.members || []).includes(player.faction))) continue;
      const card = this.drawNexusCard(state);
      if (!card) continue;
      if (player.faction === card.faction) {
        // Own faction card may be discarded at once for a replacement.
        const replacement = this.drawNexusCard(state);
        if (replacement) { player.nexusCards = [...(player.nexusCards || []), replacement]; awarded.push({ faction: player.faction, card: replacement }); }
        continue;
      }
      player.nexusCards = [...(player.nexusCards || []), card];
      awarded.push({ faction: player.faction, card });
    }
    return { ok: true, awarded };
  },
  playNexusCard(state, faction, index = 0) {
    const player = state?.players?.find((entry) => entry.faction === faction);
    const card = player?.nexusCards?.[index];
    if (!player || !card) return { ok: false, reason: 'card' };
    player.nexusCards.splice(index, 1);
    (state.nexusDiscard || (state.nexusDiscard = [])).push(card);
    const isOwn = card.faction === faction;
    const mode = isOwn ? 'cunning' : 'betrayal';
    // The few Nexus cards whose effect the engine can carry out on its own are applied
    // here; the rest are announcements the table resolves by hand.
    const effects = this.applyNexusCardEffect(state, faction, card, mode);
    state.nexusPlayed = { faction, card, mode, round: state.round, effects };
    return {
      ok: true, faction, mode, card: card.name || `${card.faction} · ${mode}`,
      effect: isOwn ? card.cunning : card.betrayal, effects,
    };
  },
  // Mechanical Nexus effects: they only touch engine state where the rule is unambiguous.
  applyNexusCardEffect(state, faction, card, mode) {
    const effects = [];
    const player = state?.players?.find((entry) => entry.faction === faction);
    if (!player || !card) return effects;
    const own = card.faction === faction;
    if (own && card.id === 'nexus-harkonnen') {
      // Cunning: take one Traitor card from the deck, then shuffle one back.
      const deck = state.traitorDeck || [];
      const drawn = deck.length ? deck.shift() : null;
      if (drawn) {
        player.traitorLeaderIds = [...(player.traitorLeaderIds || []), drawn.id];
        const extra = (player.traitorLeaderIds || []).find((id) => id !== drawn.id && !(player.leaders || []).some((leader) => leader.id === id));
        if (extra && (player.traitorLeaderIds || []).length > 4) {
          player.traitorLeaderIds = player.traitorLeaderIds.filter((id) => id !== extra);
          deck.push({ id: extra, faction: 'unknown', name: extra });
          effects.push(`предатель ${drawn.name} добавлен, ${extra} возвращён в колоду`);
        } else effects.push(`предатель ${drawn.name} добавлен в руку`);
      }
    }
    if (!own && card.id === 'nexus-emperor' && mode === 'betrayal') {
      state.nexusSardaukarCancelled = true;
      effects.push('сардаукары Императора не считаются двойной силой до конца раунда');
    }
    if (own && card.id === 'nexus-ixians') {
      state.battleState ? (state.battleState.ixianCunningActive = true) : (state.ixianCunningNextRound = true);
      effects.push('субоиды Иксиан считаются полной силой');
    }
    if (own && card.id === 'nexus-fremen') {
      state.nexusFremenWormFree = true;
      effects.push('Фримены могут проехать на черве без сил');
    }
    if (own && card.id === 'nexus-bene-gesserit') {
      state.nexusAdvisorFlip = true;
      effects.push('советники Бене Гессерит могут перевернуться в бойцов');
    }
    if (own && card.id === 'nexus-guild') {
      state.guildExtraShipment = true;
      effects.push('Гильдия может сделать вторую перевозку сразу после первой');
    }
    if (own && card.id === 'nexus-choam') {
      player.nexusWorthlessDiscount = true;
      effects.push('CHOAM может сбросить любую карту ради эффекта бесполезной');
    }
    if (own && card.id === 'nexus-richese') {
      state.richeseDoubleNoField = true;
      effects.push('Ричез могут использовать два жетона No-Field за одну переброску');
    }
    return effects;
  },
  // Discovery tokens (Ecaz & Moritani rulebook p. 12–13): six Discovery Spice Cards
  // are shuffled into the Spice Deck; each drops 6 spice on a territory and a face
  // down token. Five tokens are locations, three are one-shot rewards.
  DISCOVERY_CARDS: [
    { id: 'discovery-funeral-plain', site: 'funeral-plain', spice: 6, token: 'hiereg' },
    { id: 'discovery-old-gap', site: 'old-gap', spice: 6, token: 'smuggler' },
    { id: 'discovery-hagga-basin', site: 'hagga-basin', spice: 6, token: 'hiereg' },
    { id: 'discovery-rock-outcroppings', site: 'rock-outcroppings', spice: 6, token: 'smuggler' },
    { id: 'discovery-sihaya-ridge', site: 'sihaya-ridge', spice: 6, token: 'hiereg' },
    { id: 'discovery-wind-pass-north', site: 'wind-pass-north', spice: 6, token: 'hiereg' },
  ],
  DISCOVERY_TOKENS: [
    { id: 'discovery-stronghold', kind: 'location', type: 'hiereg', name: 'Крепость Хиерег', text: 'Считается обычной крепостью; при победе в ней — 1 пряность за каждую недиланную силу противника.' },
    { id: 'discovery-charity', kind: 'location', type: 'hiereg', name: 'Сбор пряности', text: 'При сборе пряности в этой территории владелец получает 2 пряности из банка.' },
    { id: 'discovery-weather', kind: 'location', type: 'hiereg', name: 'Ветровой проход', text: 'В фазе бури владелец может сдвинуть бурю на 1 сектор (не влияет на Контроль погоды).' },
    { id: 'discovery-truthsayer', kind: 'location', type: 'hiereg', name: 'Правдивая пещера', text: 'Истинное внушение можно играть как Караму и наоборот.' },
    { id: 'discovery-steal', kind: 'location', type: 'hiereg', name: 'Таможня контрабандистов', text: 'При сборе пряности владелец забирает 1 пряность из каждой добычи.' },
    { id: 'discovery-movement', kind: 'reward', type: 'smuggler', name: 'Тайник с транспортом', text: 'Даёт 3 движения вместо обычного в один из следующих ходов.' },
    { id: 'discovery-treachery', kind: 'reward', type: 'smuggler', name: 'Архив карт', text: 'Даёт карту предательства; если рука полна — взять и сбросить любую.' },
    { id: 'discovery-spice', kind: 'reward', type: 'smuggler', name: 'Тайник пряности', text: 'Даёт 7 пряности из банка.' },
  ],
  // Spice Deck with Discovery cards mixed in (rulebook: "add these to the Spice Deck
  // when using Discovery tokens").
  buildSpiceDeck(state) {
    const base = state.spiceDeckBase || this.SPICE_BLOW_DECK.map((card) => ({ ...card }));
    const cards = state.discoveryEnabled === false ? base
      : [...base, ...this.DISCOVERY_CARDS.map((card) => ({ ...card, discovery: true }))];
    return this.shuffle(cards, state.rngSeed);
  },
  // Place a face-down Discovery token on the board for a Discovery Spice Card.
  placeDiscoveryToken(state, card) {
    if (!card || !(card.discovery || String(card.id || '').startsWith('discovery-'))) return null;
    if (!Array.isArray(state.discoveryTokens) || !state.discoveryTokens.length) {
      state.discoveryTokens = this.shuffle(this.DISCOVERY_TOKENS.map((token) => ({ ...token })), (Number(state.rngSeed) || 1) + 11);
    }
    const type = card.token === 'smuggler' ? 'smuggler' : 'hiereg';
    const index = state.discoveryTokens.findIndex((token) => token.type === type);
    const token = index >= 0 ? state.discoveryTokens.splice(index, 1)[0] : state.discoveryTokens.shift();
    if (!token) return null;
    const placed = { siteId: card.site, type, token: { ...token }, revealed: false, justRevealed: false };
    state.discoveryOnMap = [...(state.discoveryOnMap || []).filter((entry) => entry.siteId !== card.site), placed];
    return placed;
  },
  // Fremen may inspect Hiereg tokens, the Guild Smuggler tokens, without revealing.
  peekDiscoveryToken(state, faction, siteId) {
    const entry = (state?.discoveryOnMap || []).find((item) => item.siteId === siteId);
    if (!entry) return { ok: false, reason: 'token' };
    const allowed = entry.type === 'hiereg' ? 'fremen' : 'guild';
    if (faction !== allowed && !state.players?.some((player) => player.faction === faction && player.discoveryInspector)) return { ok: false, reason: 'faction' };
    return { ok: true, siteId, revealing: false, token: { ...entry.token } };
  },
  // Reveal a token during the Spice Collection phase from a territory with forces.
  revealDiscoveryToken(state, faction, siteId, sites = []) {
    const entry = (state?.discoveryOnMap || []).find((item) => item.siteId === siteId);
    const player = state?.players?.find((item) => item.faction === faction);
    if (!entry || !player) return { ok: false, reason: 'token' };
    if (entry.revealed) return { ok: false, reason: 'revealed' };
    const hasForces = (state.armies[siteId] || []).some((army) => army.faction === faction && army.count > 0);
    if (!hasForces) return { ok: false, reason: 'forces' };
    if (state.phase !== 7) return { ok: false, reason: 'phase' };
    entry.revealed = true;
    entry.justRevealed = true;
    entry.owner = faction;
    const token = entry.token;
    if (token.kind === 'reward') {
      if (token.id === 'discovery-spice') {
        const paid = Math.min(7, Math.max(0, Number(state.spiceBank) || 0));
        player.spice = (Number(player.spice) || 0) + paid;
        state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) - paid);
      } else if (token.id === 'discovery-movement') {
        player.discoveryMovementTokens = (Number(player.discoveryMovementTokens) || 0) + 1;
      } else if (token.id === 'discovery-treachery') {
        const card = this.drawTreacheryCard(state);
        if (card) {
          if (player.hand.length >= this.handLimitFor(state, player)) state.treacheryDiscard.push(card);
          else player.hand.push(card);
        }
      }
      state.discoveryOnMap = state.discoveryOnMap.filter((item) => item !== entry);
    }
    return { ok: true, siteId, token: { ...token }, kind: token.kind };
  },
  // Passive location effects used by other phases.
  discoveryLocationAt(state, siteId, ids = []) {
    const entry = (state?.discoveryOnMap || []).find((item) => item.siteId === siteId && item.revealed);
    return entry && ids.includes(entry.token.id) ? entry : null;
  },
  clearJustRevealedDiscovery(state) {
    for (const entry of state.discoveryOnMap || []) entry.justRevealed = false;
  },
  // Leadered by a faction occupying a weather location: shift the storm by one.
  setDiscoveryStormAdjust(state, faction, adjust) {
    const value = Math.trunc(Number(adjust));
    if (![-1, 0, 1].includes(value)) return { ok: false, reason: 'value' };
    const holder = (state?.discoveryOnMap || []).find((entry) => entry.revealed && entry.token.id === 'discovery-weather'
      && (state.armies[entry.siteId] || []).some((army) => army.faction === faction && army.count > 0));
    if (value !== 0 && !holder) return { ok: false, reason: 'location' };
    state.discoveryStormAdjust = value;
    return { ok: true, adjust: value };
  },
  // Leader Skills (DECK LEADER SKILLS): each skill has a passive effect and a bonus
  // applied to the leader disc in battle. Skills are dealt face down and attached to
  // a leader; `skill` lives on the leader object.
  LEADER_SKILLS: [
    { id: 'bureaucrat', name: 'Бюрократ', battle: 'противник уменьшает итог на 1 за каждую свою крепость', disc: 0 },
    { id: 'diplomat', name: 'Дипломат', battle: 'недиланные силы отступают в пустую соседнюю территорию', disc: 0 },
    { id: 'killer-medic', name: 'Медик-убийца', battle: '+3 к диску с ядом в защите', disc: 3 },
    { id: 'swordmaster-ginaz', name: 'Мастер меча Гинаца', battle: '+3 к диску с крис-ножом', disc: 3 },
    { id: 'master-of-assassins', name: 'Мастер убийц', battle: '+3 к диску с ядовитым оружием', disc: 3 },
    { id: 'mentat', name: 'Ментат', battle: '+3 к диску при бесполезной карте', disc: 3 },
    { id: 'planetologist', name: 'Планетолог', battle: '+2 к диску с зелёной картой', disc: 2 },
    { id: 'prana-bindu', name: 'Прана-бинду', battle: '+3 к диску с кинетической защитой', disc: 3 },
    { id: 'rihani-decipherer', name: 'Риханская дешифровщица', battle: 'после победы можно взять карты предателей', disc: 0 },
    { id: 'spice-broker', name: 'Торговец пряностью', battle: 'пряность при движении и после победы', disc: 0 },
    { id: 'truthsayer', name: 'Правдивая', battle: '+2 к диску', disc: 2 },
  ],
  // ------------------------------------------------- Homeworld runtime state --
  // Most factions own a single homeworld. In the advanced game the Emperor owns
  // two at once: Kaitain keeps the regular reserves, Salusa Secundus keeps the
  // Sardaukar, and each card has its own threshold, dial bonus, explosion cap and
  // occupier (Homeworlds rulebook, "Emperor's Homeworlds"). `HOMEWORLDS` stays the
  // primary card per faction so every faction-wide lookup keeps working; extra
  // cards live in `EXTRA_HOMEWORLDS`.
  //
  // Runtime state is keyed per card: the primary card under the faction id
  // (`emperor` → Kaitain, unchanged from earlier saves) and any extra card under
  // its world id (`salusa-secundus`).
  // The Homeworlds module is one switch for the whole variant: factions' cards,
  // their thresholds and the second Emperor world (Salusa Secundus) all arrive and
  // disappear together. `state.homeworldsEnabled === false` turns it off — that is
  // the basic game. Without a state the cards exist, so pure-data lookups work.
  homeworldsEnabled(state) {
    return state?.homeworldsEnabled !== false;
  },
  homeworldFor(factionId, state = null) {
    if (!this.homeworldsEnabled(state)) return null;
    return this.HOMEWORLDS?.[factionId] || null;
  },
  // Every Homeworld card a faction owns, primary one first.
  homeworldsFor(factionId, state = null) {
    if (!this.homeworldsEnabled(state)) return [];
    return [...(this.homeworldFor(factionId) ? [this.homeworldFor(factionId)] : []), ...(this.EXTRA_HOMEWORLDS?.[factionId] || [])];
  },
  // Card lookup by world id ("caladan", "salusa-secundus").
  homeworldById(worldId, state = null) {
    const key = String(worldId || '');
    if (!key || !this.homeworldsEnabled(state)) return null;
    for (const factionId of Object.keys(this.HOMEWORLDS || {})) {
      const world = this.homeworldsFor(factionId, state).find((entry) => entry.id === key);
      if (world) return world;
    }
    return null;
  },
  // Faction that owns a world id.
  homeworldOwner(worldId, state = null) {
    const world = this.homeworldById(worldId, state);
    if (!world) return null;
    return Object.keys(this.HOMEWORLDS || {}).find((factionId) => this.homeworldsFor(factionId, state).includes(world)) || null;
  },
  // Worlds that can be occupied at all under the current module setting: with the
  // module off there are none, because the cards are not used in the basic game.
  homeworldIds(state = null) {
    if (!this.homeworldsEnabled(state)) return [];
    return Object.keys(this.HOMEWORLDS || {}).flatMap((factionId) => this.homeworldsFor(factionId, state).map((world) => world.id));
  },
  // State key of one card: the faction id for a faction's primary card, else the
  // world id.
  homeworldStateKey(worldId, factionId = null) {
    const world = this.homeworldById(worldId);
    const faction = factionId || (world ? this.homeworldOwner(world.id) : null);
    if (!world || !faction) return String(worldId || factionId || '');
    const primary = this.homeworldFor(faction);
    return primary && primary.id === world.id ? faction : world.id;
  },
  // Forces parked on one card, plus the legacy faction-keyed pile when the extra
  // card has none (older saves kept everything under `emperor`).
  homeworldGroups(state, worldId, factionId = null) {
    const world = this.homeworldById(worldId, state);
    if (!world) return [];
    const faction = factionId || this.homeworldOwner(world.id, state);
    const key = this.homeworldStateKey(world.id, faction);
    const own = state?.homeworldForces?.[key];
    if (Array.isArray(own) && own.length) return own;
    const primaryKey = faction ? this.homeworldFor(faction)?.id === world.id ? faction : null : null;
    if (primaryKey && Array.isArray(own)) return own;
    return Array.isArray(own) ? own : [];
  },
  // Every force parked on every card of a faction, tagged with its world.
  homeworldGroupsFor(state, factionId) {
    const groups = [];
    for (const world of this.homeworldsFor(factionId, state)) {
      const key = this.homeworldStateKey(world.id, factionId);
      for (const entry of state?.homeworldForces?.[key] || []) groups.push({ ...entry, worldId: world.id });
    }
    return groups;
  },
  // Reserves a card's threshold counts: Salusa Secundus counts Sardaukar only,
  // every other card counts the faction's whole reserve pile.
  // Sardaukar forces still in the off-planet reserve. They are part of the
  // Emperor's reserve pile, so the count can never exceed it; revivals put
  // Sardaukar back into this pool and shipments from Salusa take them out.
  sardaukarReserveOf(player) {
    if (!player || player.faction !== 'emperor') return 0;
    return Math.max(0, Math.min(
      Math.max(0, Number(player.reserve) || 0),
      Math.max(0, Number(player.sardaukarReserve) || 0),
    ));
  },
  // Salusa Secundus Low Threshold: "Your Sardaukar forces may not be revived for
  // free." Without the game state the count decides (below 2 Sardaukar is low);
  // with it the recorded card side settles the overlapping count of exactly 2.
  sardaukarFreeRevivalBanned(state, player) {
    const owner = player || state?.players?.find((entry) => entry.faction === 'emperor');
    if (!owner) return false;
    if (state && state.players?.some((entry) => entry.faction === 'emperor')) {
      return this.homeworldThreshold(state, 'emperor', 'salusa-secundus') === 'low';
    }
    return this.sardaukarReserveOf(owner) < 2;
  },
  // A Sardaukar force that goes to the Tanks is remembered there, so a revival can
  // tell a Sardaukar from a standard force and Salusa Secundus can count them while
  // they are dead (its threshold reads the reserve plus the Tanks).
  // A force leaving the off-planet reserve for the map also leaves the Sardaukar
  // pile, because every Emperor force is a Sardaukar.
  spendSardaukarReserve(player, count = 0) {
    if (!player || player.faction !== 'emperor' || count <= 0) return 0;
    player.sardaukarReserve = Math.max(0, Math.min(
      Math.max(0, Number(player.reserve) || 0),
      (Number(player.sardaukarReserve) || 0) - Math.trunc(count),
    ));
    return player.sardaukarReserve;
  },
  markSardaukarTanks(player, count = 1) {
    if (!player || player.faction !== 'emperor' || count <= 0) return 0;
    player.sardaukarTanks = Math.max(0, Number(player.sardaukarTanks) || 0) + Math.trunc(count);
    return player.sardaukarTanks;
  },
  // Reserves a card's threshold counts. Salusa Secundus counts the Sardaukar
  // reserves; when a faction owns such a card its other homeworld counts the
  // remaining (regular) reserves, because the Sardaukar are kept on Salusa.
  homeworldReserveCount(state, worldId, factionId = null) {
    const world = this.homeworldById(worldId, state);
    const faction = factionId || (world ? this.homeworldOwner(world.id, state) : null);
    const player = state?.players?.find((entry) => entry.faction === faction);
    if (!world || !player) return 0;
    // A partial player object (rules probes, tutorials) has no reserve pile; the
    // card then simply shows its High Threshold, as it always did.
    const reserve = Number(player.reserve);
    if (!Number.isFinite(reserve)) return NaN;
    const sardaukar = this.sardaukarReserveOf(player);
    // The card counts the Sardaukar *reserves*, so Sardaukar in the Tanks do not
    // hold the threshold up: losing them can drop Salusa to its Low side.
    if (world.reserveType === 'sardaukar') return sardaukar;
    if (this.homeworldsFor(faction, state).some((entry) => entry.reserveType === 'sardaukar')) {
      // Kaitain counts the regular reserves only: the Sardaukar pile (alive and in
      // the Tanks) belongs to the other card.
      return Math.max(0, Math.min(reserve, reserve - this.sardaukarReserveOf(player)));
    }
    return Math.max(0, reserve);
  },
  // Card side. `lowMax` is the printed low band for the normal cards; Salusa
  // Secundus prints overlapping bands (high 2-5, low 0-2), so it also carries
  // `highMin` and remembers which side it showed at exactly that count: the
  // designer's ruling is to flip to low below 2 and back to high above 2.
  homeworldThreshold(state, factionId, worldId = null) {
    const world = worldId ? this.homeworldById(worldId, state) : this.homeworldFor(factionId, state);
    const faction = factionId || (world ? this.homeworldOwner(world.id, state) : null);
    const player = state?.players?.find((entry) => entry.faction === faction);
    if (!world || !player) return 'high';
    const count = this.homeworldReserveCount(state, world.id, faction);
    if (!Number.isFinite(count)) return 'high';
    const highMin = Number(world.highMin);
    if (Number.isFinite(highMin)) {
      // Only the ambiguous printed count is sticky; every other count also writes
      // the side down, so the card follows the last unambiguous state it was in.
      const side = count > highMin ? 'high' : count < highMin ? 'low' : null;
      if (side) {
        if (state.homeworldSides?.[world.id] !== side) {
          state.homeworldSides = { ...(state.homeworldSides || {}), [world.id]: side };
        }
        return side;
      }
      return state.homeworldSides?.[world.id] === 'low' ? 'low' : 'high';
    }
    return count > world.lowMax ? 'high' : 'low';
  },
  // Pins the side of an overlapping-band card before the count changes, so the
  // flip mirrors the table (below 2 → low, above 2 → high, exactly 2 keeps it).
  rememberHomeworldSides(state, factionId = null) {
    if (!state) return;
    const factions = factionId ? [factionId] : Object.keys(this.HOMEWORLDS || {});
    const next = { ...(state.homeworldSides || {}) };
    for (const id of factions) for (const world of this.homeworldsFor(id, state)) {
      if (!Number.isFinite(Number(world.highMin))) continue;
      next[world.id] = this.homeworldThreshold(state, id, world.id);
    }
    state.homeworldSides = next;
  },
  // Low Threshold of the primary card. Faction-wide effects (Free Revival, CHOAM
  // Charity, Kaitain's bidding split) read this, so the second card of the
  // Emperor — Salusa Secundus — must not switch them on.
  lowThresholdActive(state, factionId) {
    return this.homeworldThreshold(state, factionId) === 'low';
  },
  // Low threshold of one named card (per-world effects).
  lowThresholdActiveOn(state, worldId, factionId = null) {
    return this.homeworldThreshold(state, factionId, worldId) === 'low';
  },
  // Occupier: a rival faction with forces standing on the homeworld. Allies may
  // not ship to or occupy each other's homeworlds.
  homeworldDisplayName(factionId, state = null) {
    return this.homeworldFor(factionId, state)?.name || factionId;
  },
  // Occupier of a card. Without `worldId` the primary card is meant, which is what
  // every faction-wide effect (Kaitain, Junction, Tupile…) asks for.
  homeworldOccupier(state, factionId, worldId = null) {
    const world = worldId ? this.homeworldById(worldId, state) : this.homeworldFor(factionId, state);
    if (!world) return null;
    const owner = factionId || this.homeworldOwner(world.id, state);
    const key = this.homeworldStateKey(world.id, owner);
    const occupier = state?.homeworldOccupiers?.[key];
    if (!occupier || occupier === owner) return null;
    if (!state.players?.some((entry) => entry.faction === occupier)) return null;
    return occupier;
  },
  // The occupier of Salusa Secundus cancels the Sardaukar advantage itself.
  sardaukarAdvantageCancelledByOccupier(state) {
    return !!this.homeworldOccupier(state, 'emperor', 'salusa-secundus');
  },
  // Recomputes occupiers from the forces parked on each card. Called after
  // shipping, battles and at the Mentat pause.
  // Ecaz Occupied: "Occupier or their ally gains Duke Vidal (and may revive him
  // from the Tanks), overriding the Ecaz and Moritani advantage."
  applyEcazHomeworldOccupied(state) {
    const occupier = this.homeworldOccupier(state, 'ecaz');
    if (!occupier || !state.players?.some((entry) => entry.faction === 'ecaz')) return { ok: false, reason: 'occupier' };
    const tanksEntry = (state.leadersInTanks || []).find((entry) => entry.leaderId === this.DUKE_VIDAL.id);
    // The occupier may revive Duke Vidal from the Tanks as part of taking him, so a
    // Tanks copy does not block the transfer; a captured or ghola copy does.
    const elsewhere = (state.capturedLeaders || []).some((entry) => entry.leaderId === this.DUKE_VIDAL.id)
      || (state.gholaLeaders || []).some((entry) => entry.leaderId === this.DUKE_VIDAL.id);
    if (elsewhere) return { ok: false, reason: 'vidal' };
    if (state.dukeVidalOwner === occupier && !tanksEntry) return { ok: false, reason: 'owned' };
    state.dukeVidalOwner = occupier;
    state.dukeVidalTemporary = false;
    if (tanksEntry) {
      state.leadersInTanks = state.leadersInTanks.filter((entry) => entry !== tanksEntry);
      const owner = state.players.find((entry) => entry.faction === occupier);
      if (owner) owner.leaders = [...(owner.leaders || []).filter((leader) => leader.id !== this.DUKE_VIDAL.id), { ...this.DUKE_VIDAL }];
    }
    return { ok: true, occupier, revived: !!tanksEntry };
  },
  updateHomeworldOccupiers(state) {
    if (!state) return {};
    const next = {};
    for (const factionId of Object.keys(this.HOMEWORLDS || {})) {
      for (const world of this.homeworldsFor(factionId, state)) {
        const key = this.homeworldStateKey(world.id, factionId);
        const groups = (state.homeworldForces?.[key] || [])
          .filter((entry) => Number(entry.count) > 0 && entry.faction !== factionId);
        const factions = [...new Set(groups.map((entry) => entry.faction))];
        if (factions.length === 1) next[key] = factions[0];
      }
    }
    state.homeworldOccupiers = next;
    // Tupile is CHOAM's homeworld: keep the legacy Tupile occupant field in step.
    if (state.players?.some((entry) => entry.faction === 'choam')) state.tupileOccupantFaction = next.choam || null;
    return next;
  },
  // Places/clears an occupier marker on one card (`worldId` defaults to the
  // faction's primary homeworld).
  setHomeworldOccupier(state, factionId, occupant = null, worldId = null) {
    const world = worldId ? this.homeworldById(worldId, state) : this.homeworldFor(factionId, state);
    if (!world) return { ok: false, reason: 'faction' };
    const key = this.homeworldStateKey(world.id, factionId);
    if (occupant !== null) {
      if (occupant === factionId) return { ok: false, reason: 'self' };
      if (!state.players.some((entry) => entry.faction === occupant)) return { ok: false, reason: 'faction' };
      if (this.allied(factionId, occupant, state.alliances)) return { ok: false, reason: 'ally' };
      const list = state.homeworldForces?.[key] || (state.homeworldForces[key] = []);
      if (!list.some((entry) => entry.faction === occupant && entry.count > 0)) list.push({ faction: occupant, count: 1 });
      state.homeworldOccupiers = { ...(state.homeworldOccupiers || {}), [key]: occupant };
      return { ok: true, occupant, worldId: world.id };
    }
    state.homeworldForces = { ...(state.homeworldForces || {}) };
    delete state.homeworldForces[key];
    state.homeworldOccupiers = { ...(state.homeworldOccupiers || {}) };
    delete state.homeworldOccupiers[key];
    return { ok: true, occupant: null, worldId: world.id };
  },
  // Full card state for the UI: threshold side, dial bonus, explosion cap, the
  // currently active advantage/penalty text and the occupier. `worldId` selects
  // the second card of a two-world faction (Salusa Secundus).
  homeworldStatus(state, factionId, worldId = null) {
    const world = worldId ? this.homeworldById(worldId, state) : this.homeworldFor(factionId, state);
    if (!world || !state?.players?.some((entry) => entry.faction === factionId)) return null;
    const threshold = this.homeworldThreshold(state, factionId, world.id);
    const occupier = this.homeworldOccupier(state, factionId, world.id);
    const forces = this.homeworldGroups(state, world.id, factionId).filter((entry) => entry.count > 0);
    const reserve = Math.max(0, Number(this.homeworldReserveCount(state, world.id, factionId)) || 0);
    return {
      faction: factionId, id: world.id, name: world.name, threshold,
      dial: world.dial, explosionLoss: world.explosionLoss,
      advantage: threshold === 'high' ? world.high : null,
      penalty: threshold === 'low' ? world.low : null,
      occupied: world.occupied, occupier, forces, reserve,
      reserveType: world.reserveType || null,
      lowMax: world.lowMax, highMin: Number.isFinite(Number(world.highMin)) ? Number(world.highMin) : null,
      bandLow: `0–${world.lowMax}`,
      bandHigh: Number.isFinite(Number(world.highMin)) ? `${Number(world.highMin)}–5` : `${world.lowMax + 1}–20`,
      activeText: threshold === 'high' ? world.high : world.low,
      // Salusa Secundus Low Threshold: Sardaukar may not be revived for free.
      blocksFreeSardaukar: world.id === 'salusa-secundus' && threshold === 'low',
    };
  },
  // Homeworlds are drawn around Arrakis as an orbit ring: each faction in play gets
  // its own field on the map, so forces parked there and the Occupier are visible
  // without opening the side panel. The ring starts at the top and is split evenly
  // between the factions that are actually seated.
  // Homeworld fields sit in the dark band between the printed disc of Arrakis and
  // the edge of the board image. The map surface is a square box holding the image,
  // so a share of the width and a share of the height are the same number of pixels:
  // the ring is a plain circle. Slots are chosen at runtime so every field clears
  // the printed territory labels (`sites`) and stays inside the board.
  // The printed disc of Arrakis has a radius of ~29% of the map, the board image is
  // letterboxed inside the square surface (its top edge sits at ~4.3% and its bottom
  // at ~95.7%), and the four faction emblems are printed at a radius of ~43%. So the
  // free band for homeworld fields is radius 44–48 that must also clear the printed
  // territory labels — the slots are found per seating rather than hard-coded.
  HOME_WORLD_ORBIT: {
    minRadius: 43.5, maxRadius: 47.5, edgeMargin: 5.5, labelGap: 6.5,
    // Printed faction emblems on the black ring: top, right, bottom, left.
    obstacles: [{ x: 49.5, y: 7.1 }, { x: 86.8, y: 28.4 }, { x: 49.5, y: 93 }, { x: 11.8, y: 27.1 }],
  },
  // The slots only depend on the seating size and on the printed map, so they are
  // solved once per table and memoised (a click on the map redraws the ring).
  _homeworldSlotCache: {},
  // Solver: every slot sits somewhere on the ring, so both the angle and the
  // radius are free. A dynamic program over the 360 one-degree angles maximises the
  // smallest clearance of the whole ring, keeping a minimum angular gap so the
  // fields stay side by side. The Emperor's second homeworld pushes a six-faction
  // table to seven fields, where an even split alone would land on a territory
  // label; the free angles dodge it.
  homeworldOrbitSlots(count, sites = []) {
    const { minRadius, maxRadius, edgeMargin, labelGap, obstacles } = this.HOME_WORLD_ORBIT;
    if (!count) return [];
    const signature = `${count}:${(sites || []).length}:${(sites || []).map((site) => `${site.x},${site.y}`).join(';')}`;
    if (this._homeworldSlotCache[signature]) return this._homeworldSlotCache[signature].map((slot) => ({ ...slot }));
    const labels = (sites || []).filter((site) => Number.isFinite(site.x) && Number.isFinite(site.y));
    // Clearance to the nearest printed label or emblem.
    const clearanceAt = (x, y) => {
      let clearance = labels.length ? Infinity : 100;
      for (const site of labels) clearance = Math.min(clearance, Math.hypot(x - site.x, y - site.y));
      for (const obstacle of obstacles) clearance = Math.min(clearance, Math.hypot(x - obstacle.x, y - obstacle.y));
      return clearance;
    };
    // Best radius for each whole degree of the ring.
    const perDegree = new Array(360).fill(null);
    for (let degree = 0; degree < 360; degree += 1) {
      const angle = (degree * Math.PI) / 180;
      let picked = null;
      for (let radius = minRadius; radius <= maxRadius + 1e-6; radius += 0.25) {
        const x = 50 + radius * Math.cos(angle);
        const y = 50 + radius * Math.sin(angle);
        if (x < edgeMargin || x > 100 - edgeMargin || y < edgeMargin + 1 || y > 100 - edgeMargin - 1) continue;
        const clearance = clearanceAt(x, y);
        if (!picked || clearance > picked.clearance) picked = { x, y, clearance };
      }
      perDegree[degree] = picked;
    }
    const gap = Math.max(6, Math.floor((360 / count) * 0.85));
    let best = null;
    for (let first = 0; first < 360; first += 1) {
      if (!perDegree[first]) continue;
      // Positions of slots 2..count, unrolled per layer so the gap is enforced
      // against the previous slot only.
      const low = first + gap;
      const high = first + 360 - gap;
      let angles = [];
      let scores = [];
      for (let angle = low; angle <= high; angle += 1) {
        const slot = perDegree[angle % 360];
        if (!slot) continue;
        angles.push(angle);
        // The first slot counts towards the ring score too, so the whole ring is
        // judged by its worst field.
        scores.push(Math.min(perDegree[first].clearance, slot.clearance));
      }
      if (angles.length < count - 1) continue;
      const layers = [{ angles, scores, back: null }];
      let layerAngles = angles;
      let layerScores = scores;
      for (let placed = 2; placed < count; placed += 1) {
        const nextAngles = [];
        const nextScores = [];
        const back = [];
        let runningBest = -Infinity;
        let runningIndex = -1;
        let cursor = 0;
        for (let index = 0; index < layerAngles.length; index += 1) {
          const angle = layerAngles[index];
          while (cursor < layerAngles.length && layerAngles[cursor] <= angle - gap) {
            if (layerScores[cursor] > runningBest) { runningBest = layerScores[cursor]; runningIndex = cursor; }
            cursor += 1;
          }
          if (runningIndex < 0) continue;
          const slot = perDegree[angle % 360];
          if (!slot) continue;
          nextAngles.push(angle);
          nextScores.push(Math.min(runningBest, slot.clearance));
          back.push(runningIndex);
        }
        layers.push({ angles: nextAngles, scores: nextScores, back });
        layerAngles = nextAngles;
        layerScores = nextScores;
        if (!layerAngles.length) break;
      }
      const lastLayer = layers[layers.length - 1];
      if (lastLayer.angles.length === 0) continue;
      let bestIndex = -1;
      let bestScore = -Infinity;
      for (let index = 0; index < lastLayer.scores.length; index += 1) {
        if (lastLayer.scores[index] > bestScore) { bestScore = lastLayer.scores[index]; bestIndex = index; }
      }
      if (bestIndex < 0 || !Number.isFinite(bestScore)) continue;
      if (best && bestScore <= best.score) continue;
      const degrees = [];
      let cursor = bestIndex;
      for (let layer = layers.length - 1; layer >= 1; layer -= 1) {
        degrees.unshift(layers[layer].angles[cursor]);
        cursor = layers[layer].back[cursor];
      }
      degrees.unshift(layers[0].angles[cursor]);
      best = { score: bestScore, degrees: [first, ...degrees] };
    }
    const chosen = best
      ? best.degrees.map((degree) => perDegree[((degree % 360) + 360) % 360]).filter(Boolean)
      : Array.from({ length: count }, (_, index) => {
        const angle = ((-90 + (360 / count) * index) * Math.PI) / 180;
        return { x: 50 + 44 * Math.cos(angle), y: 50 + 42 * Math.sin(angle) };
      });
    // A ring that clears less than `labelGap` still beats fields that all collapse
    // onto the printed labels, so the best solution is kept either way.
    const slots = chosen.map((slot) => ({ x: Math.round(slot.x * 100) / 100, y: Math.round(slot.y * 100) / 100 }));
    this._homeworldSlotCache[signature] = slots;
    return slots.map((slot) => ({ ...slot }));
  },
  // One field per Homeworld card in play: the Emperor's two cards (Kaitain and
  // Salusa Secundus) both get a field, so a six-faction table can show seven.
  homeworldMapFields(state, sites = []) {
    const cards = [];
    if (!this.homeworldsEnabled(state)) return [];
    for (const entry of state?.players || []) {
      for (const world of this.homeworldsFor(entry.faction, state)) cards.push({ faction: entry.faction, world });
    }
    if (!cards.length) return [];
    const slots = this.homeworldOrbitSlots(cards.length, sites);
    return cards.map(({ faction: factionId, world }, index) => ({
      key: `homeworld:${world.id}`,
      faction: factionId,
      id: world.id,
      name: world.name,
      x: slots[index].x,
      y: slots[index].y,
      threshold: this.homeworldThreshold(state, factionId, world.id),
      occupier: this.homeworldOccupier(state, factionId, world.id),
      forces: this.homeworldGroups(state, world.id, factionId).filter((entry) => Number(entry.count) > 0),
      reserve: this.homeworldReserveCount(state, world.id, factionId),
      reserveType: world.reserveType || null,
    }));
  },
  // The printed battle numbers of a card can differ between its two sides
  // (Kaitain 2/2 at high and 3/3 at low, Wallach IX the other way round); every
  // other card prints the same pair on both sides.
  homeworldCombat(world, threshold = 'high') {
    if (!world) return { dial: 0, explosionLoss: 0 };
    const high = threshold !== 'low';
    return {
      dial: Number(high ? world.highDial ?? world.dial : world.dial) || 0,
      explosionLoss: Number(high ? world.highExplosionLoss ?? world.explosionLoss : world.explosionLoss) || 0,
    };
  },
  // Shipping to a homeworld costs 1 spice per force (half, rounded up, for the
  // Guild). No faction but the Guild may ship its own forces from Arrakis to its
  // own homeworld; shipping between two homeworlds is always allowed. The target
  // and the source both accept a world id ("salusa-secundus") or a faction id,
  // which means that faction's primary card.
  shipToHomeworld(state, factionId, targetRef, count, options = {}) {
    const player = state?.players?.find((entry) => entry.faction === factionId);
    const world = this.homeworldById(targetRef, state) || this.homeworldFor(targetRef, state);
    const targetFaction = world ? this.homeworldOwner(world.id, state) : null;
    const target = state?.players?.find((entry) => entry.faction === targetFaction);
    const amount = Math.trunc(Number(count));
    if (!this.homeworldsEnabled(state)) return { ok: false, reason: 'module' };
    if (!state || state.phase !== 5 || !player || !target || !world) return { ok: false, reason: 'timing' };
    if (!Number.isFinite(amount) || amount < 1) return { ok: false, reason: 'count' };
    const ownWorld = this.homeworldsFor(factionId, state).some((entry) => entry.id === world.id);
    if (ownWorld && factionId !== 'guild') return { ok: false, reason: 'own-homeworld' };
    if (this.allied(factionId, targetFaction, state.alliances) && factionId !== targetFaction) return { ok: false, reason: 'ally' };
    if (player.shipmentUsed) return { ok: false, reason: 'used' };
    const fromRef = options.fromHomeworld ? String(options.fromHomeworld) : null;
    // `fromHomeworld` accepts a world id (junction, salusa-secundus) or a faction
    // id (guild, emperor → that faction's primary card).
    const sourceWorld = !fromRef ? null : (this.homeworldById(fromRef, state) || this.homeworldFor(fromRef, state));
    if (fromRef && !sourceWorld) return { ok: false, reason: 'source' };
    // Only a world whose owner is the shipping faction can be a source, unless the
    // Guild is cross-shipping other factions' forces between homeworlds.
    if (sourceWorld && this.homeworldOwner(sourceWorld.id, state) !== factionId && factionId !== 'guild') return { ok: false, reason: 'source' };
    const sourceKey = sourceWorld ? this.homeworldStateKey(sourceWorld.id, factionId) : null;
    const sourceList = sourceWorld ? (state.homeworldForces?.[sourceKey] || []) : [];
    const fromArrakis = !fromRef;
    if (fromArrakis) {
      const available = Math.max(0, Number(player.reserve) || 0);
      if (amount > available) return { ok: false, reason: 'reserve', available };
    } else {
      const group = sourceList.find((entry) => entry.faction === factionId);
      if (!group || amount > group.count) return { ok: false, reason: 'reserve', available: group?.count || 0 };
    }
    const cost = factionId === 'guild' ? Math.ceil(amount / 2) : amount;
    if ((Number(player.spice) || 0) < cost) return { ok: false, reason: 'spice', cost };
    player.spice -= cost;
    const guild = state.players.find((entry) => entry.faction === 'guild');
    const junctionOccupier = this.homeworldOccupier(state, 'guild');
    if (cost && guild && factionId !== 'guild') {
      // Low threshold on Junction: the Guild keeps half (rounded up) and the
      // occupier collects the other half (rounded down).
      if (this.lowThresholdActive(state, 'guild') || junctionOccupier) {
        const half = Math.ceil(cost / 2);
        guild.spice += half;
        const rest = cost - half;
        if (rest) {
          if (junctionOccupier) {
            const occupier = state.players.find((entry) => entry.faction === junctionOccupier);
            if (occupier) occupier.spice += rest;
            else state.spiceBank = (Number(state.spiceBank) || 0) + rest;
          } else state.spiceBank = (Number(state.spiceBank) || 0) + rest;
        }
      } else guild.spice += cost;
    } else if (cost) state.spiceBank = (Number(state.spiceBank) || 0) + cost;
    if (sourceWorld) {
      // A card left without forces drops off the list, so an emptied homeworld no
      // longer shows a marker on the map.
      const group = sourceList.find((entry) => entry.faction === factionId);
      if (group) group.count -= amount;
      if (group && group.count <= 0) {
        state.homeworldForces[sourceKey] = sourceList.filter((entry) => entry !== group);
        if (!state.homeworldForces[sourceKey].length) delete state.homeworldForces[sourceKey];
      }
    } else {
      player.reserve = Math.max(0, (Number(player.reserve) || 0) - amount);
    }
    const targetKey = this.homeworldStateKey(world.id, targetFaction);
    const list = state.homeworldForces?.[targetKey]
      || (state.homeworldForces = { ...(state.homeworldForces || {}), [targetKey]: [] })[targetKey];
    const group = list.find((entry) => entry.faction === factionId);
    if (group) group.count += amount;
    else list.push({ faction: factionId, count: amount });
    player.shipmentUsed = true;
    this.updateHomeworldOccupiers(state);
    return {
      ok: true, count: amount, cost, target: world.id, homeworld: targetFaction,
      world: world.id, occupier: this.homeworldOccupier(state, targetFaction, world.id),
    };
  },
  // The Emperor's second homeworld also needs a way to move forces between his two
  // cards: the Movement phase does it for free, in either direction (Homeworlds
  // rulebook, "Emperor's Homeworlds"). Each card keeps its own on-card forces, so
  // this only relocates them and spends the movement action.
  moveBetweenHomeworlds(state, factionId, fromRef, toRef, count) {
    const player = state?.players?.find((entry) => entry.faction === factionId);
    const from = this.homeworldById(fromRef, state) || this.homeworldFor(fromRef, state);
    const to = this.homeworldById(toRef, state) || this.homeworldFor(toRef, state);
    const amount = Math.trunc(Number(count));
    if (!state || state.phase !== 5 || !player || !from || !to) return { ok: false, reason: 'timing' };
    if (from.id === to.id) return { ok: false, reason: 'same-world' };
    if (this.homeworldOwner(from.id, state) !== factionId || this.homeworldOwner(to.id, state) !== factionId) return { ok: false, reason: 'world' };
    if (!Number.isFinite(amount) || amount < 1) return { ok: false, reason: 'count' };
    if (player.movementUsed && !player.harjMovementReady) return { ok: false, reason: 'used' };
    const fromKey = this.homeworldStateKey(from.id, factionId);
    const group = (state.homeworldForces?.[fromKey] || []).find((entry) => entry.faction === factionId && entry.count > 0);
    if (!group || amount > group.count) return { ok: false, reason: 'reserve', available: group?.count || 0 };
    group.count -= amount;
    const toKey = this.homeworldStateKey(to.id, factionId);
    const list = state.homeworldForces?.[toKey]
      || (state.homeworldForces = { ...(state.homeworldForces || {}), [toKey]: [] })[toKey];
    const target = list.find((entry) => entry.faction === factionId);
    if (target) target.count += amount;
    else list.push({ faction: factionId, count: amount });
    // The Movement action is spent even when the Emperor keeps a Harj move in hand.
    if (player.harjMovementReady) player.harjMovementReady = false;
    else player.movementUsed = true;
    player.movementExecutedThisTurn = true;
    this.updateHomeworldOccupiers(state);
    return { ok: true, count: amount, from: from.id, to: to.id };
  },
  // A battle on a homeworld: the native side dials with the card's bonus, the
  // intruder with its own dial. Lasgun/shield explosions only remove the printed
  // number of native forces, as on the Homeworld card. `targetRef` is a world id
  // or a faction id (primary card).
  resolveHomeworldBattle(state, targetRef, plans = {}) {
    const world = this.homeworldById(targetRef, state) || this.homeworldFor(targetRef, state);
    const targetFactionId = world ? this.homeworldOwner(world.id, state) : null;
    const native = state?.players?.find((entry) => entry.faction === targetFactionId);
    const key = world ? this.homeworldStateKey(world.id, targetFactionId) : null;
    const groups = (key ? state?.homeworldForces?.[key] || [] : [])
      .filter((entry) => entry.count > 0 && entry.faction !== targetFactionId);
    if (!state || !world || !native || groups.length !== 1) return { ok: false, reason: 'occupier' };
    const intruder = state.players.find((entry) => entry.faction === groups[0].faction);
    if (!intruder) return { ok: false, reason: 'occupier' };
    if (this.allied(targetFactionId, intruder.faction, state.alliances)) return { ok: false, reason: 'ally' };
    const combat = this.homeworldCombat(world, this.homeworldThreshold(state, targetFactionId, world.id));
    const nativeDial = Math.max(0, Math.trunc(Number(plans[targetFactionId]?.dial) || 0));
    const intruderDial = Math.max(0, Math.trunc(Number(plans[intruder.faction]?.dial) || 0));
    const nativePool = Math.max(0, Number(native.reserve) || 0);
    if (nativeDial > nativePool) return { ok: false, reason: 'dial', faction: targetFactionId };
    if (intruderDial > groups[0].count) return { ok: false, reason: 'dial', faction: intruder.faction };
    const nativeScore = nativeDial + combat.dial;
    const intruderScore = intruderDial;
    const explosion = !!(plans[targetFactionId]?.lasgun && plans[intruder.faction]?.shield)
      || !!(plans[intruder.faction]?.lasgun && plans[targetFactionId]?.shield);
    const scores = { [targetFactionId]: nativeScore, [intruder.faction]: intruderScore };
    if (explosion) {
      const nativeLoss = Math.min(nativePool, combat.explosionLoss);
      native.reserve = Math.max(0, nativePool - nativeLoss);
      native.tanks = (Number(native.tanks) || 0) + nativeLoss;
      state.homeworldForces[key] = [];
      this.updateHomeworldOccupiers(state);
      return { ok: true, explosion: true, winner: null, nativeLoss, intruderLoss: intruderDial, homeworld: targetFactionId, world: world.id, scores };
    }
    const winner = nativeScore >= intruderScore ? targetFactionId : intruder.faction;
    const nativeLoss = winner === targetFactionId ? Math.min(nativePool, intruderDial) : Math.min(nativePool, nativeDial);
    native.reserve = Math.max(0, nativePool - nativeLoss);
    native.tanks = (Number(native.tanks) || 0) + nativeLoss;
    const intruderLoss = winner === intruder.faction ? Math.min(groups[0].count, nativeDial) : groups[0].count;
    groups[0].count -= intruderLoss;
    if (groups[0].count <= 0) state.homeworldForces[key] = [];
    this.updateHomeworldOccupiers(state);
    return {
      ok: true, explosion: false, winner, homeworld: targetFactionId, world: world.id,
      nativeLoss, intruderLoss, survivorCount: Math.max(0, groups[0].count),
      dial: combat.dial, explosionLoss: combat.explosionLoss, scores,
    };
  },
  // Deterministic skill assignment used at table creation (Leader Skills expansion).
  leaderSkillFor(leader, seed = 0) {
    const pool = this.LEADER_SKILLS || [];
    if (!pool.length) return {};
    const pick = pool[Math.abs(Math.trunc(Number(seed) || 0)) % pool.length];
    return { skill: pick.id, skillName: pick.name };
  },
  assignLeaderSkill(leader, seed = 1) {
    if (!leader) return null;
    const pool = this.LEADER_SKILLS;
    const index = Math.abs(Math.trunc(Number(seed) || 0)) % pool.length;
    leader.skill = pool[index].id;
    leader.skillName = pool[index].name;
    return leader.skill;
  },
  TECH_TOKEN_IDS: ['axlotlTanks', 'heighliners', 'spiceProduction'],
  // ------------------------------------------------------------- Homeworlds --
  // Ecaz & Moritani variant (rulebook pp. 9-10): every faction keeps its reserves
  // on a Homeworld card that is not a territory on the Arrakis map. A faction at
  // or above the printed interval keeps its High Threshold advantage; below it the
  // Low Threshold penalty applies (plus +1 Free Revival and +1 CHOAM Charity).
  // Another faction standing on the homeworld is the Occupier and gains the card's
  // Occupied effect. Homeworlds never match a storm sector and cannot be attacked
  // by Traitor/Face Dancer calls or by the Voice.
  HOMEWORLDS: {
    atreides: {
      id: 'caladan', name: 'Каландан', lowMax: 5, dial: 2, explosionLoss: 2,
      high: 'После победы в бою можно добавить 1 силу из резерва в территорию или родной мир боя, если там уже есть хотя бы одна своя сила.',
      low: 'Нельзя использовать Spice Vision (просмотр верхней карты пряности).',
      occupied: 'Оккупант делит преимущество торгов Атрейдесов (подглядывание карты перед торгами).',
      income: null,
    },
    'bene-gesserit': {
      id: 'wallach-ix', name: 'Валлах IX', lowMax: 10, dial: 3, highDial: 3, explosionLoss: 3, highExplosionLoss: 3,
      high: 'Отправляя духовных советников в Полярную впадину вместе с чужой высадкой, можно отправить двоих.',
      low: 'Нельзя отправлять духовных советников.',
      occupied: 'Оккупант и его союзник невосприимчивы к Голосу.',
      income: null,
    },
    guild: {
      id: 'junction', name: 'Джанкшн', lowMax: 4, dial: 2, explosionLoss: 2,
      high: 'Можно предложить другим фракциям межпланетную перевозку (полцены или полный тариф) в рамках их высадки, в том числе на родные миры.',
      low: 'Гильдия получает только половину (округление вверх) платы за перевозку.',
      occupied: 'Оккупант получает вторую половину (округление вниз) платы за перевозку, сделанной другими игроками.',
      income: null,
    },
    ixians: {
      id: 'ix', name: 'IX', lowMax: 4, dial: 2, explosionLoss: 2,
      high: 'Оплачивая возрождение киборга, Иксиане бесплатно получают 2 субоида.',
      low: 'Нельзя перемещать скрытую мобильную крепость.',
      occupied: 'Оккупант получает контроль над преимуществом Иксиан в торгах.',
      income: null,
    },
    emperor: {
      // Kaitain prints 2 at High Threshold and 3 at Low Threshold (the card back
      // flips the battle numbers along with the advantage).
      id: 'kaitain', name: 'Кайтайн', lowMax: 4, dial: 3, highDial: 2, explosionLoss: 3, highExplosionLoss: 2,
      high: 'В конце торгов можно платить 2 пряности за карту, чтобы сбросить карты предательства из руки.',
      low: 'Император получает только половину (округление вверх) платы за карты предательства.',
      occupied: 'Оккупант получает вторую половину (округление вниз) платы за карты предательства.',
      income: null,
    },
    choam: {
      id: 'tupile', name: 'Тупиле', lowMax: 10, dial: 2, explosionLoss: 2,
      high: 'Нельзя сбрасывать бесполезные карты за пряность (кроме продвинутой Karama).',
      low: 'Раз за фракцию, находясь на другом родном мире или если чужая фракция на Тупиле, CHOAM может заставить фракцию раскрыть количество пряности и число оружий/защит в руке.',
      occupied: 'Лимит руки оккупанта и его союзника +1; CHOAM теряет преимущество низкого порога.',
      income: null,
    },
    moritani: {
      id: 'grumman', name: 'Грумман', lowMax: 7, dial: 2, explosionLoss: 2,
      high: 'Во время сбора пряности можно добавить жетон террора в крепость, где он уже есть, или убрать жетон с карты, а затем получить 4 пряности из банка.',
      low: 'Нельзя раскрывать жетон террора, пока в территорию не вошли хотя бы 3 силы.',
      occupied: 'Нельзя раскрывать жетон террора, когда оккупант или его союзник входит в территорию с жетоном.',
      income: null,
    },
    richese: {
      id: 'richese-home', name: 'Ричез', lowMax: 9, dial: 2, explosionLoss: 2,
      high: 'Можно высаживать силы из резерва вместе с жетоном No-Field.',
      low: 'Нельзя перемещать жетон No-Field.',
      occupied: 'Оккупант выбирает, какая карта предательства Ричез продаётся на торгах, и получает половину (округление вниз) платы Ричез.',
      income: null,
    },
    tleilaxu: {
      id: 'tleilax', name: 'Тлейлакс', lowMax: 8, dial: 2, explosionLoss: 2,
      high: 'Беря бесплатное возрождение, можно бесплатно отправить эти силы из резерва в любую территорию или родной мир с учётом бури и занятия.',
      low: 'Если фаза возрождения начинается на низком пороге, Тлейлаксу не получают пряность за бесплатные возрождения других фракций.',
      occupied: 'Нельзя раскрывать Face Dancers против оккупанта и его союзника.',
      income: null,
    },
    fremen: {
      id: 'southern-hemisphere', name: 'Южное полушарие', lowMax: 2, dial: 2, explosionLoss: 2,
      high: 'Возрождённые силы со звёздочкой («Федайкины») можно сразу размещать в любой территории, где у Фрименов есть силы.',
      low: 'Нет штрафа.',
      occupied: 'Половина (округление вниз) всей пряности, собранной Фрименами во время сбора, отдаётся оккупанту.',
      income: null,
    },
    harkonnen: {
      id: 'giedi-prime', name: 'Гиеди Прайм', lowMax: 6, dial: 2, explosionLoss: 2,
      high: 'Если во время сбора пряности Харконнены получают пряность из пустынных территорий или родных миров, они получают 2 пряности из банка.',
      low: 'Нет штрафа.',
      occupied: 'Оккупант или его союзник получает дополнительную бесплатную карту предательства Харконненов (если рука не заполнена).',
      income: null,
    },
    ecaz: {
      id: 'ecaz-home', name: 'Эказ', lowMax: 6, dial: 2, explosionLoss: 2,
      high: 'Эказ получают 3 пряности из банка каждый раз, когда сбрасывается ядовитое оружие. Союз Эказ может победить, совместно занимая крепость и занимая два родных мира других фракций.',
      low: 'Когда Эказ и их союзник оба в бою против другой фракции, противник выбирает, кто из них сражается.',
      occupied: 'Оккупант или его союзник получает Дюка Видаля (и может возрождать его из Баков), отменяя преимущество Дюка Видаля у Эказ и Моретани.',
      income: null,
    },
  },
  // Second Homeworld cards. The advanced game gives the Emperor both Kaitain
  // (above) and Salusa Secundus at the same time: the Sardaukar live on Salusa and
  // the regular reserves on Kaitain, each card is occupied and flipped on its own.
  // The printed bands overlap at exactly 2 Sardaukar reserves, hence `highMin` +
  // `homeworldSides`: below 2 the card is low, above 2 it is high, at 2 it keeps
  // the side it showed (ruling by the designer, Jack Reda).
  EXTRA_HOMEWORLDS: {
    emperor: [{
      id: 'salusa-secundus', name: 'Салуса Секундус', lowMax: 2, highMin: 2,
      dial: 2, explosionLoss: 2, highDial: 3, highExplosionLoss: 3,
      reserveType: 'sardaukar', sardaukarHome: true, freeRevival: 0, charity: 0,
      high: 'Сардаукары не нуждаются в пряности, чтобы считаться силами полной силы.',
      low: 'Сардаукары не могут возрождаться бесплатно.',
      occupied: 'Сардаукары теряют своё преимущество (двойная сила в бою и при потерях).',
      income: null,
    }],
  },
  PLAYER_MARKER_SECTORS: [6, 9, 12, 15, 0, 3],
  AMBASSADOR_FACTIONS: ['atreides', 'bene-gesserit', 'choam', 'emperor', 'fremen', 'harkonnen', 'ixians', 'richese', 'guild', 'tleilaxu'],
  STARTS: {
    atreides: { spice: 10, reserve: 20, freeRevival: 2, placements: { arrakeen: 10 } },
    harkonnen: { spice: 10, reserve: 20, freeRevival: 2, placements: { carthag: 10 } },
    emperor: { spice: 10, reserve: 20, freeRevival: 1, placements: {} },
    fremen: { spice: 3, reserve: 20, freeRevival: 3, placements: { 'sietch-tabr': 4, 'false-wall-south': 3, 'false-wall-west': 3 } },
    'bene-gesserit': { spice: 5, reserve: 20, freeRevival: 1, placements: { 'polar-sink': 1 } },
    guild: { spice: 5, reserve: 20, freeRevival: 1, placements: { 'tueks-sietch': 5 } },
    choam: { spice: 2, reserve: 20, freeRevival: 0, placements: {} },
    ixians: { spice: 10, reserve: 20, freeRevival: 1, placements: { 'hidden-mobile-stronghold': 6 } },
    tleilaxu: { spice: 5, reserve: 20, freeRevival: 2, placements: {} },
    richese: { spice: 5, reserve: 20, freeRevival: 2, placements: {} },
    ecaz: { spice: 12, reserve: 20, freeRevival: 2, placements: { 'imperial-basin': 6 } },
    moritani: { spice: 12, reserve: 20, freeRevival: 2, placements: {} },
  },
  ADJACENCY: {
    'arrakeen': ['old-gap', 'imperial-basin', 'rim-wall-west', 'hole-in-the-rock'],
    'carthag': ['tsimpo', 'arsunt', 'hagga-basin', 'imperial-basin'],
    'sietch-tabr': ['rock-outcroppings', 'plastic-basin', 'blight-of-the-cliff', 'funeral-plain'],
    'tueks-sietch': ['pasty-mesa', 'south-mesa', 'false-wall-south', 'cielago-east'],
    'cave-birds': ['habbanya-ridge-flat', 'habbanya-erg', 'cielago-west'],
    'great-flat': ['funeral-plain', 'greater-flat', 'wind-pass'],
    'imperial-basin': ['arrakeen', 'carthag', 'arsunt', 'hagga-basin', 'rim-wall-west', 'shield-wall'],
    'cielago-north': ['cielago-west', 'cielago-depression', 'false-wall-south', 'harg-pass'],
    'polar-sink': ['wind-pass', 'wind-pass-north', 'false-wall-west', 'false-wall-east', 'harg-pass', 'minor-erg'],
    'false-wall-south': ['cielago-north', 'cielago-east', 'tueks-sietch', 'south-mesa'],
    'false-wall-west': ['wind-pass-north', 'cielago-west', 'polar-sink', 'habbanya-erg'],
    'shield-wall': ['imperial-basin', 'hole-in-the-rock', 'pasty-mesa', 'minor-erg'],
    'red-chasm': ['pasty-mesa', 'gara-kulon'],
    'broken-land': ['tsimpo', 'old-gap', 'rock-outcroppings'],
    'funeral-plain': ['sietch-tabr', 'great-flat', 'plastic-basin', 'habbanya-erg'],
    'habbanya-erg': ['funeral-plain', 'greater-flat', 'habbanya-ridge-flat', 'false-wall-west'],
    'hagga-basin': ['carthag', 'arsunt', 'plastic-basin', 'imperial-basin'],
    'old-gap': ['broken-land', 'arrakeen', 'basin', 'tsimpo'],
    'sihaya-ridge': ['basin', 'gara-kulon', 'rim-wall-west'],
    'minor-erg': ['shield-wall', 'harg-pass', 'polar-sink', 'pasty-mesa'],
    'cielago-depression': ['cielago-north', 'cielago-south', 'meridian'],
    'habbanya-ridge-flat': ['habbanya-erg', 'cave-birds', 'cielago-west'],
    'rock-outcroppings': ['broken-land', 'sietch-tabr', 'plastic-basin'],
    'greater-flat': ['great-flat', 'habbanya-erg', 'wind-pass'],
    'wind-pass-north': ['false-wall-west', 'wind-pass', 'polar-sink'],
    'south-mesa': ['tueks-sietch', 'false-wall-south', 'cielago-east', 'cielago-south'],
    'cielago-south': ['cielago-depression', 'meridian', 'cielago-east', 'south-mesa'],
    'cielago-east': ['cielago-north', 'south-mesa', 'tueks-sietch', 'false-wall-south'],
    'tsimpo': ['broken-land', 'old-gap', 'carthag'], 'arsunt': ['carthag', 'hagga-basin', 'imperial-basin'],
    'plastic-basin': ['rock-outcroppings', 'sietch-tabr', 'funeral-plain', 'hagga-basin'],
    'blight-of-the-cliff': ['sietch-tabr', 'rock-outcroppings'], 'wind-pass': ['great-flat', 'greater-flat', 'wind-pass-north', 'polar-sink'],
    'cielago-west': ['cave-birds', 'habbanya-ridge-flat', 'false-wall-west', 'cielago-north'],
    'harg-pass': ['polar-sink', 'minor-erg', 'cielago-north', 'false-wall-south'],
    'false-wall-east': ['polar-sink', 'minor-erg', 'cielago-north'], 'rim-wall-west': ['arrakeen', 'imperial-basin', 'shield-wall', 'sihaya-ridge'],
    'hole-in-the-rock': ['arrakeen', 'shield-wall', 'pasty-mesa'], 'basin': ['old-gap', 'sihaya-ridge'],
    'gara-kulon': ['sihaya-ridge', 'red-chasm', 'pasty-mesa'], 'pasty-mesa': ['red-chasm', 'gara-kulon', 'shield-wall', 'minor-erg', 'tueks-sietch'],
    'meridian': ['cielago-depression', 'cielago-south'],
  },
  SPICE_BLOW_DECK: [
    { site: 'broken-land', spice: 6 }, { site: 'funeral-plain', spice: 6 }, { site: 'habbanya-erg', spice: 8 },
    { site: 'hagga-basin', spice: 6 }, { site: 'old-gap', spice: 6 }, { site: 'cielago-north', spice: 8 },
    { site: 'sihaya-ridge', spice: 6 }, { site: 'minor-erg', spice: 8 }, { site: 'cielago-depression', spice: 8 },
    { site: 'habbanya-ridge-flat', spice: 9 }, { site: 'rock-outcroppings', spice: 6 }, { site: 'great-flat', spice: 6 },
    { site: 'greater-flat', spice: 7 }, { site: 'wind-pass-north', spice: 6 }, { site: 'south-mesa', spice: 9 },
    { site: 'cielago-south', spice: 12 }, { site: 'red-chasm', spice: 8 }, { site: 'cielago-east', spice: 8 },
    { worm: true }, { worm: true }, { littleMaker: true }, { greatMaker: true },
  ],
  buildTreacheryDeck(seed = 1, options = {}) {
    // `options.expansion` swaps the base deck for the Treachery expansion cards
    // (`TREACHERY_EXPANSION_CARDS`); `options.includeExpansion` mixes both pools.
    const pool = options.expansion
      ? this.TREACHERY_EXPANSION_CARDS
      : options.includeExpansion ? [...this.TREACHERY_CARDS, ...this.TREACHERY_EXPANSION_CARDS] : this.TREACHERY_CARDS;
    const cards = pool.flatMap((template) => Array.from({ length: template.copies || 1 }, (_, index) => {
      const { copies, ...card } = template;
      return { ...card, id: (template.copies || 1) > 1 ? `${template.id}-${index + 1}` : template.id };
    }));
    return this.shuffle(cards, seed);
  },
  buildTraitorDeck(roster, seed = 1) {
    const cards = roster.flatMap((faction) => (this.LEADERS[faction] || []).map((leader) => ({ ...leader, faction })));
    return this.shuffle(cards, seed);
  },
  assignTraitors(players, seed = 1) {
    const deck = this.buildTraitorDeck(players.map((player) => player.faction), seed);
    const randomState = { rngSeed: seed >>> 0 };
    const ecaz = players.find((player) => player.faction === 'ecaz');
    const ecazLoyaltyTraitor = ecaz && deck.length ? deck.splice(this.random(randomState, deck.length), 1)[0] : null;
    if (ecaz) ecaz.ecazLoyaltyTraitor = ecazLoyaltyTraitor ? { ...ecazLoyaltyTraitor } : null;
    const hands = players.map((player) => player.faction === 'tleilaxu' ? [] : deck.splice(0, Math.min(4, deck.length)));
    const returned = [];
    for (let index = 0; index < players.length; index++) {
      const player = players[index];
      const drawn = hands[index];
      const opponents = drawn.filter((leader) => leader.faction !== player.faction);
      const retained = player.faction === 'harkonnen'
        ? drawn
        : opponents.length ? [opponents[this.random(randomState, opponents.length)]] : [];
      player.traitorLeaderIds = [...(player.faction === 'ecaz' && ecazLoyaltyTraitor ? [ecazLoyaltyTraitor.id] : []), ...retained.map((leader) => leader.id)];
      player.traitorLeaderId = player.traitorLeaderIds[0] || null;
      const ownLeaders = drawn.filter((leader) => leader.faction === player.faction);
      const protectedLeader = player.faction !== 'harkonnen' && !opponents.length && ownLeaders.length
        ? ownLeaders[this.random(randomState, ownLeaders.length)] : null;
      player.traitorProtectedLeaderId = protectedLeader?.id || null;
      returned.push(...drawn.filter((leader) => !retained.some((entry) => entry.id === leader.id) && leader.id !== protectedLeader?.id));
    }
    return this.shuffle([...deck, ...returned], this.random(randomState, 0x7fffffff));
  },

  choamTupileLowThreshold(state) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    const reserve = Number(choam?.reserve);
    return Number.isFinite(reserve) && reserve >= 0 && reserve <= 10 && !state.tupileOccupantFaction;
  },
  // Tupile Low Threshold: once per faction, while CHOAM is on another homeworld
  // or another faction sits on Tupile, CHOAM may force that faction to reveal its
  // spice total and the number of weapons/defenses it holds.
  choamTupileSpy(state, targetFaction) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    const target = state?.players?.find((entry) => entry.faction === targetFaction);
    if (!state || !choam || !target || target === choam) return { ok: false, reason: 'target' };
    if (!this.lowThresholdActive(state, 'choam')) return { ok: false, reason: 'threshold' };
    const onAnotherHomeworld = Object.keys(this.HOMEWORLDS).some((factionId) => factionId !== 'choam'
      && this.homeworldsFor(factionId, state).some((world) => (state.homeworldForces?.[this.homeworldStateKey(world.id, factionId)] || [])
        .some((group) => group.faction === 'choam' && group.count > 0)));
    const tupileOccupied = !!this.homeworldOccupier(state, 'choam');
    if (!onAnotherHomeworld && !tupileOccupied) return { ok: false, reason: 'location' };
    const used = state.choamTupileSpiedFactions || (state.choamTupileSpiedFactions = []);
    if (used.includes(targetFaction)) return { ok: false, reason: 'used' };
    used.push(targetFaction);
    const hand = Array.isArray(target.hand) ? target.hand : [];
    return {
      ok: true, faction: targetFaction,
      spice: Math.max(0, Number(target.spice) || 0),
      weapons: hand.filter((card) => card.type === 'weapon').length,
      defenses: hand.filter((card) => card.type === 'defense').length,
    };
  },
  // Tleilax High Threshold: "When you take Free Revival, you may send those forces
  // for free from your reserves to any one territory or homeworld, subject to storm
  // and occupancy rules."
  placeTleilaxuRevivedForces(state, siteId, count, sites = []) {
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    const amount = Math.trunc(Number(count));
    if (!state || state.phase !== 4 || !tleilaxu) return { ok: false, reason: 'timing' };
    if (this.lowThresholdActive(state, 'tleilaxu')) return { ok: false, reason: 'threshold' };
    if (tleilaxu.revivalsPlacedThisRound >= 1) return { ok: false, reason: 'used' };
    if (!Number.isFinite(amount) || amount < 1 || amount > (Number(tleilaxu.reserve) || 0)) return { ok: false, reason: 'reserve' };
    const site = sites.find((entry) => entry.id === siteId);
    if (!site) return { ok: false, reason: 'site' };
    if (site.sector === state.stormSector) return { ok: false, reason: 'storm' };
    if (!this.canEnter(state, 'tleilaxu', siteId, sites)) return { ok: false, reason: 'blocked' };
    tleilaxu.reserve -= amount;
    tleilaxu.troops = (Number(tleilaxu.troops) || 0) + amount;
    const list = state.armies[siteId] || (state.armies[siteId] = []);
    const army = list.find((entry) => entry.faction === 'tleilaxu');
    if (army) army.count += amount;
    else list.push({ faction: 'tleilaxu', count: amount, fedaykinCount: 0 });
    tleilaxu.revivalsPlacedThisRound = 1;
    return { ok: true, count: amount, siteId, cost: 0 };
  },
  // Ecaz High Threshold: "Gain 3 spice (from Spice Bank) each time a poison weapon
  // is discarded." Called wherever a Treachery Card leaves a hand for the discard.
  awardEcazPoisonDiscard(state, cards = []) {
    const ecaz = state?.players?.find((entry) => entry.faction === 'ecaz');
    if (!ecaz || this.lowThresholdActive(state, 'ecaz')) return 0;
    const poison = cards.filter((card) => card && card.type === 'weapon' && card.weapon === 'poison').length;
    if (!poison) return 0;
    const total = Math.min(poison * 3, Math.max(0, Number(state.spiceBank) || 0));
    if (!total) return 0;
    ecaz.spice = (Number(ecaz.spice) || 0) + total;
    state.spiceBank -= total;
    return total;
  },
  // Tleilax Occupied: no Face Dancer may be revealed against the occupier or
  // their ally. Moritani keeps its own flag for the aftermath token.
  faceDancerBlockedAgainst(state, factionId) {
    const occupier = this.homeworldOccupier(state, 'tleilaxu');
    if (!occupier || !factionId) return false;
    return factionId === occupier || this.allied(factionId, occupier, state.alliances);
  },
  handLimitFor(state, player) {
    const normal = Math.max(1, Number(player?.handLimit) || 4);
    const hasMoritaniAtomics = (state?.moritaniAftermathSites || []).length > 0;
    const MoritaniLimit = hasMoritaniAtomics && (player?.faction === 'moritani' || this.allied(player?.faction, 'moritani', state?.alliances))
      ? Math.max(1, normal - 1) : normal;
    if (!state?.tupileOccupantFaction) return MoritaniLimit;
    const occupant = state.players?.find((entry) => entry.faction === state.tupileOccupantFaction);
    if (!occupant) return MoritaniLimit;
    return player?.faction === occupant.faction || this.allied(player?.faction, occupant.faction, state.alliances) ? MoritaniLimit + 1 : MoritaniLimit;
  },
  // "Recruits" (Treachery expansion): during the round it is played every faction
  // doubles its free revival rate before any other effect adjusts it.
  recruitsRevivalBonus(rate, state) {
    return state && state.recruitsRound === state.round ? Math.max(0, Math.trunc(Number(rate) || 0)) : 0;
  },
  revivalForceLimitFor(state) {
    return state && state.recruitsRound === state.round ? this.REVIVAL_LIMIT_WITH_RECRUITS : 3;
  },
  freeRevivalLimitFor(state, player) {
    // Low Threshold on the Homeworld card (Grumman 0-7, Tupile 0-10, ...) grants
    // "+1 Free Revival". Tupile is occupancy-aware and covered by CHOAM's own
    // low-threshold rule, so it is counted once.
    const homeworldLow = this.lowThresholdActive(state, player?.faction) ? 1 : 0;
    const base = Math.max(this.fremenFreeRevivalLimit(player, state?.alliances), player?.faction === 'choam' && this.choamTupileLowThreshold(state) ? 1 : 0)
      + homeworldLow;
    return base + this.recruitsRevivalBonus(base, state);
  },
  setTupileOccupant(state, faction = null) {
    if (!state || (faction !== null && !state.players?.some((entry) => entry.faction === faction))) return { ok: false, reason: 'faction' };
    state.tupileOccupantFaction = faction;
    return { ok: true, occupant: faction };
  },
  // ---------------------------------------------------------------- Richese --
  // Faction sheet: three No-Field tokens (0, 3, 5). One face-down token may be
  // on the planet; it counts as one force for all effects and is revealed at the
  // Battle Phase or when caught by a storm or a worm.
  richeseNoFieldAvailable(state) {
    const richese = state?.players?.find((entry) => entry.faction === 'richese');
    if (!richese) return null;
    const onBoard = (state.noFieldTokens || []).filter((token) => token.faction === 'richese');
    if (onBoard.length) return null;
    const used = new Set((state.noFieldUsedLast || []).filter(Boolean));
    const values = this.NO_FIELD_VALUES.filter((value) => !used.has(value));
    return values.length ? values : null;
  },
  // A No-Field token on the board stands for exactly one force until revealed.
  noFieldTokenAt(state, siteId) {
    return (state?.noFieldTokens || []).find((token) => token.siteId === siteId) || null;
  },
  // Shipment with No-Field: pays one force's freight, lands a face-down token
  // that counts as a single force until it is revealed.
  shipWithNoField(state, factionId, siteId, sites, { value = 0, alliedFaction = null } = {}) {
    const richese = state?.players?.find((entry) => entry.faction === factionId);
    const site = sites?.find((entry) => entry.id === siteId);
    if (!state || state.phase !== 5 || factionId !== 'richese' || !richese || !site) return { ok: false, reason: 'timing' };
    if (richese.shipmentUsed) return { ok: false, reason: 'used' };
    if (state.richeseNoFieldBlockedRound === state.round) return { ok: false, reason: 'karama' };
    if (!(state.noFieldTokens || []).length && !this.richeseNoFieldAvailable(state)) return { ok: false, reason: 'no-token' };
    if (!this.NO_FIELD_VALUES.includes(Number(value))) return { ok: false, reason: 'value' };
    const ally = alliedFaction ? state.players.find((entry) => entry.faction === alliedFaction) : null;
    if (alliedFaction && (!ally || !this.allied('richese', alliedFaction, state.alliances))) return { ok: false, reason: 'ally' };
    if (ally?.shipmentUsed) return { ok: false, reason: 'ally-shipped' };
    const stormsSafe = site.sector !== state.stormSector && !(site.terrain === 'sand' && site.sector === state.stormSector);
    if (!stormsSafe || site.id === 'polar-sink') return { ok: false, reason: 'storm' };
    if (!this.canEnter(state, 'richese', siteId, sites)) return { ok: false, reason: 'blocked' };
    const cost = site.city ? 1 : 2;
    const payer = ally || richese;
    if (cost > (Number(payer.spice) || 0)) return { ok: false, reason: 'spice', cost };
    payer.spice -= cost;
    const guild = state.players.find((entry) => entry.faction === 'guild');
    if (guild && !this.allied('richese', 'guild', state.alliances)) guild.spice += cost;
    else state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) + cost);
    const token = { faction: 'richese', siteId, value: Number(value), revealed: false, facesAlly: alliedFaction || null };
    state.noFieldTokens = [...(state.noFieldTokens || []).filter((entry) => entry.faction !== 'richese' && entry.siteId !== siteId), token];
    state.noFieldUsedLast = [Number(value)];
    richese.shipmentUsed = true;
    richese.movementUsed = true;
    if (ally) ally.shipmentUsed = true;
    state.techTokenShipmentTriggered = true;
    return { ok: true, value: Number(value), cost, siteId, alliedFaction: alliedFaction || null };
  },
  // Reveal a No-Field token: place the printed number of forces from the reserves
  // (or as many as are left). Used before the Battle Phase and by storms/worms.
  revealNoField(state, siteId, sites = []) {
    const token = this.noFieldTokenAt(state, siteId);
    const richese = state?.players?.find((entry) => entry.faction === 'richese');
    if (!state || !token || !richese) return { ok: false, reason: 'token' };
    const placed = Math.min(token.value, Math.max(0, Number(richese.reserve) || 0));
    const armies = state.armies[siteId] || (state.armies[siteId] = []);
    const group = armies.find((entry) => entry.faction === 'richese');
    if (group) group.count += placed;
    else armies.push({ faction: 'richese', count: placed, fedaykinCount: 0 });
    richese.reserve = Math.max(0, Number(richese.reserve) - placed);
    richese.troops = (Number(richese.troops) || 0) + placed;
    state.noFieldTokens = (state.noFieldTokens || []).filter((entry) => entry !== token);
    state.noFieldRevealed = [...(state.noFieldRevealed || []), { value: token.value, siteId }];
    return { ok: true, value: token.value, placed, siteId };
  },
  // No-Field tokens add their value to the force count of the territory once
  // revealed; a face-down token counts as a single force for every effect.
  noFieldForcesAt(state, siteId) {
    return (state?.noFieldTokens || []).filter((token) => token.siteId === siteId).length;
  },
  // Karama: prevent the use of No-Field tokens for the current shipment window.
  blockRicheseNoField(state, faction = 'richese') {
    if (!state) return { ok: false, reason: 'state' };
    state.richeseNoFieldBlockedRound = state.round;
    return { ok: true, faction };
  },
  // Faction sheet "LIQUIDATE": the first bid of the round opens with a face-up
  // Liquidation card from the Richese cache. Richese gain the payment when
  // somebody else wins that bid; discarded cards go to the normal discard pile.
  richeseBeginLiquidation(state) {
    const auction = state?.auction;
    const richese = state?.players?.find((entry) => entry.faction === 'richese');
    if (!state || state.phase !== 3 || !auction || !richese) return { ok: false, reason: 'timing' };
    if (auction.richeseLiquidation || auction.richeseLiquidationDone) return { ok: false, reason: 'used' };
    (richese.liquidationCache ||= this.RICHESE_LIQUIDATION_CARDS.map((card) => ({ ...card })));
    if (!richese.liquidationCache.length) return { ok: false, reason: 'cache' };
    const card = richese.liquidationCache.shift();
    auction.richeseLiquidation = card;
    auction.offers = [card, ...auction.offers];
    auction.cardIndex = 0;
    auction.richeseLiquidationDone = true;
    auction.auctionMethod = state.players.some((entry) => entry.faction === 'richese') ? (state.auctionMethod || null) : null;
    if (auction.completed) auction.completed = false;
    if (auction.card === null || auction.card === undefined || auction.currentPlayer === null) {
      if (!auction.marketManipulationPending && !auction.karamaWindow) this.startAuctionCard(state);
    } else {
      auction.card = auction.offers[auction.cardIndex];
    }
    return { ok: true, card: { id: card.id, name: card.name }, remaining: richese.liquidationCache.length };
  },
  // Faction sheet "BLACK MARKET": once per round, before bidding on any card after
  // the first, Richese may add a hidden card from hand to the bid. Any winner gets
  // both cards; Richese take half of the payment (rounded up) when somebody else wins.
  richeseOfferBlackMarket(state, cardId) {
    const auction = state?.auction;
    const richese = state?.players?.find((entry) => entry.faction === 'richese');
    if (!state || state.phase !== 3 || !auction || !richese) return { ok: false, reason: 'timing' };
    if (state.phase === 3 && auction.cardIndex === 0) return { ok: false, reason: 'first-card' };
    if (auction.richeseBlackMarketRound === state.round) return { ok: false, reason: 'used' };
    if (state.richeseBlackMarketBlockedRound === state.round) return { ok: false, reason: 'karama' };
    const index = (richese.hand || []).findIndex((card) => card.id === cardId);
    if (index < 0) return { ok: false, reason: 'card' };
    if (auction.highestBidder !== null) return { ok: false, reason: 'bidding' };
    const [card] = richese.hand.splice(index, 1);
    auction.richeseBlackMarketCard = card;
    auction.richeseBlackMarketRound = state.round;
    auction.richeseBlackMarketRevealBlocked = true;
    return { ok: true, card: { id: card.id, name: card.name }, hidden: true };
  },
  // Alternative auctions: Once Around and Silent (faction sheet).
  setAuctionMethod(state, method, direction = 'counter-clockwise') {
    const auction = state?.auction;
    if (!state || state.phase !== 3 || !auction || !['once-around', 'silent', null].includes(method)) return { ok: false, reason: 'method' };
    if (!['counter-clockwise', 'clockwise'].includes(direction)) return { ok: false, reason: 'direction' };
    auction.auctionMethod = method;
    auction.auctionDirection = method === 'once-around' ? direction : null;
    // Silent auctions collect hidden bids, so no faction is "on turn"; switching
    // back to normal bidding restores the opener.
    if (method === 'silent') auction.currentPlayer = null;
    else if (auction.currentPlayer === null && auction.order?.length) {
      auction.currentPlayer = auction.highestBidder ?? auction.order[0];
    }
    return { ok: true, method, direction: auction.auctionDirection, currentPlayer: auction.currentPlayer };
  },
  // Silent auction: every able faction commits spice in secret; highest total
  // wins (ties by storm order). The spice actually paid is the winning amount.
  resolveSilentAuction(state, bids = {}) {
    const auction = state?.auction;
    if (!state || state.phase !== 3 || !auction?.card || auction.auctionMethod !== 'silent') return { ok: false, reason: 'mode' };
    const order = this.stormOrderIndices(state);
    const eligible = state.players
      .filter((player) => player.hand.length < this.handLimitFor(state, player))
      .map((player) => state.players.indexOf(player));
    const commits = [];
    for (const index of order) {
      if (!eligible.includes(index)) continue;
      const player = state.players[index];
      const value = Math.max(0, Math.trunc(Number(bids[player.faction]) || 0));
      if (value > (Number(player.spice) || 0)) return { ok: false, reason: 'spice', faction: player.faction };
      commits.push({ index, faction: player.faction, value });
    }
    if (!commits.length) return { ok: false, reason: 'bids' };
    const highest = Math.max(...commits.map((entry) => entry.value));
    if (highest <= 0) {
      const rich = state.players.find((entry) => entry.faction === 'richese');
      const card = auction.card;
      if (rich && auction.richeseLiquidation === card) {
        auction.richeseLiquidationDone = true;
      }
      auction.highestBid = 0;
      auction.highestBidder = null;
      auction.passed = eligible;
      const settled = this.settleAuctionCard(state);
      return { ...settled, silent: true, commits, freeCard: !!settled.noSale };
    }
    const winner = commits.filter((entry) => entry.value === highest)
      .sort((x, y) => order.indexOf(x.index) - order.indexOf(y.index))[0];
    auction.highestBid = highest;
    auction.highestBidder = winner.index;
    auction.passed = eligible.filter((index) => index !== winner.index);
    const settled = this.settleAuctionCard(state);
    return { ...settled, silent: true, commits };
  },
  // Karama counters to Richese advantages (CHOAM rulebook "how does Karama stop these").
  blockRicheseAdvantage(state, advantage) {
    if (!state) return { ok: false, reason: 'state' };
    if (advantage === 'bidding') state.richeseLiquidationBlockedRound = state.round;
    else if (advantage === 'black-market') state.richeseBlackMarketBlockedRound = state.round;
    else if (advantage === 'no-field') state.richeseNoFieldBlockedRound = state.round;
    else return { ok: false, reason: 'advantage' };
    return { ok: true, advantage };
  },
  // Spiritual Advisors: advisors never fight, never collect spice and never hold a
  // stronghold, so they live outside `armies` in `bgAdvisors[siteId]`.
  deployBeneGesseritAdvisor(state, siteId, { flipFighters = false } = {}) {
    const bene = state?.players?.find((entry) => entry.faction === 'bene-gesserit');
    if (!bene) return { ok: false, reason: 'faction' };
    if (state.phase !== 5) return { ok: false, reason: 'phase' };
    const opportunity = (state.bgAdvisorOpportunities || []).some((entry) => entry.round === state.round && entry.siteId === siteId);
    if (!opportunity && siteId !== 'polar-sink') return { ok: false, reason: 'opportunity' };
    const army = (state.armies[siteId] || []).find((entry) => entry.faction === 'bene-gesserit' && entry.count > 0);
    let fromReserve = false;
    if (flipFighters) {
      if (!army) return { ok: false, reason: 'fighters' };
      army.count -= 1;
      if (army.count <= 0) state.armies[siteId] = (state.armies[siteId] || []).filter((entry) => entry !== army);
    } else {
      if ((Number(bene.reserve) || 0) < 1) return { ok: false, reason: 'reserve' };
      bene.reserve -= 1;
      fromReserve = true;
    }
    state.bgAdvisors ||= {};
    state.bgAdvisors[siteId] = (Number(state.bgAdvisors[siteId]) || 0) + 1;
    bene.troops = Math.max(0, (Number(bene.troops) || 0) + (flipFighters ? 0 : 1));
    return { ok: true, siteId, fromReserve, advisors: state.bgAdvisors[siteId] };
  },
  // "Any time before the Shipping and Movement phase begins" advisors may become fighters.
  flipBeneGesseritAdvisors(state, siteId) {
    const bene = state?.players?.find((entry) => entry.faction === 'bene-gesserit');
    const count = Math.max(0, Number(state?.bgAdvisors?.[siteId]) || 0);
    if (!bene || !count) return { ok: false, reason: 'advisors' };
    if (state.phase >= 5) return { ok: false, reason: 'phase' };
    state.bgAdvisors[siteId] = 0;
    const list = state.armies[siteId] || (state.armies[siteId] = []);
    const army = list.find((entry) => entry.faction === 'bene-gesserit');
    if (army) army.count += count;
    else list.push({ faction: 'bene-gesserit', count, fedaykinCount: 0 });
    return { ok: true, siteId, count };
  },
  beneGesseritAdvisorCount(state, siteId = null) {
    if (!state?.bgAdvisors) return 0;
    return siteId === null
      ? Object.values(state.bgAdvisors).reduce((sum, value) => sum + (Number(value) || 0), 0)
      : Math.max(0, Number(state.bgAdvisors[siteId]) || 0);
  },
  // Rihani Decipherer: after a win the faction may take Traitor cards from the Traitor
  // deck instead of revealing them.
  useRihaniDecipherer(state, faction, count = 1) {
    const player = state?.players?.find((entry) => entry.faction === faction);
    if (!player) return { ok: false, reason: 'faction' };
    if (state.rihaniDeciphererFaction !== faction) return { ok: false, reason: 'battle' };
    const amount = Math.max(1, Math.trunc(Number(count) || 1));
    const taken = (state.traitorDeck || []).splice(0, amount);
    if (!taken.length) return { ok: false, reason: 'deck' };
    player.traitorLeaderIds = [...(player.traitorLeaderIds || []), ...taken.map((card) => card.id)];
    player.traitorLeaderId = player.traitorLeaderIds[0] || null;
    state.rihaniDeciphererFaction = null;
    return { ok: true, cards: taken.map((card) => ({ id: card.id, name: card.name })) };
  },
  // Guild Troop Carrier, two extra shipment shapes: fly forces from a territory back to
  // the reserves, and cross-ship from one territory to another. Both cost the Guild
  // tariff (half price, rounded up) and use up the Guild's shipment action.
  troopCarrier(state, factionId, { fromSiteId = null, toSiteId = null, count = 0, toReserves = false, sites = [] } = {}) {
    const player = state?.players?.find((entry) => entry.faction === factionId);
    const amount = Math.trunc(Number(count));
    if (!player || factionId !== 'guild') return { ok: false, reason: 'faction' };
    if (state.phase !== 5) return { ok: false, reason: 'phase' };
    if (player.shipmentUsed) return { ok: false, reason: 'used' };
    const army = (state.armies[fromSiteId] || []).find((entry) => entry.faction === factionId);
    if (!army || !Number.isFinite(amount) || amount < 1 || amount > army.count) return { ok: false, reason: 'count' };
    // Cross-shipping: the destination must be enterable and must not be the storm sector.
    if (!toReserves) {
      const target = sites.find((site) => site.id === toSiteId);
      if (!target || fromSiteId === toSiteId) return { ok: false, reason: 'site' };
      if (!this.canEnter(state, factionId, toSiteId, sites)) return { ok: false, reason: 'blocked' };
    }
    const cost = Math.ceil(amount / 2);
    if ((Number(player.spice) || 0) < cost) return { ok: false, reason: 'spice', cost };
    player.spice -= cost;
    state.spiceBank = (Number(state.spiceBank) || 0) + cost;
    army.count -= amount;
    if (army.count <= 0) state.armies[fromSiteId] = (state.armies[fromSiteId] || []).filter((entry) => entry !== army);
    if (toReserves) {
      player.reserve = (Number(player.reserve) || 0) + amount;
    } else {
      const list = state.armies[toSiteId] || (state.armies[toSiteId] = []);
      const target = list.find((entry) => entry.faction === factionId);
      if (target) target.count += amount;
      else list.push({ faction: factionId, count: amount, fedaykinCount: 0 });
    }
    player.shipmentUsed = true;
    return { ok: true, count: amount, cost, toReserves, fromSiteId, toSiteId };
  },
  // Fold Space: the Guild takes its Shipping-and-Movement turn out of order.
  takeGuildFoldSpace(state) {
    const guild = state?.players?.find((entry) => entry.faction === 'guild');
    if (!guild) return { ok: false, reason: 'faction' };
    if (state.phase !== 5) return { ok: false, reason: 'phase' };
    if (guild.movementDone) return { ok: false, reason: 'used' };
    if (state.guildFoldSpaceBlockedRound === state.round) return { ok: false, reason: 'karama' };
    state.guildFoldSpaceTakenRound = state.round;
    return { ok: true, active: state.active };
  },
  // Ixian start of game: keep the last card looked at, shuffle the rest back and deal
  // the normal opening hands to everybody else.
  resolveIxianCardPeek(state, keepCardId) {
    const ixians = state?.players?.find((player) => player.faction === 'ixians');
    if (!ixians || !ixians.ixianCardPeekPending) return { ok: false, reason: 'pending' };
    const choices = ixians.ixianCardChoices || [];
    const kept = choices.find((card) => card.id === keepCardId) || choices[choices.length - 1];
    if (!kept) return { ok: false, reason: 'cards' };
    const rest = choices.filter((card) => card.id !== kept.id);
    state.treacheryDeck = this.shuffle([...rest, ...(state.treacheryDeck || [])], (Number(state.rngSeed) >>> 0) || 1);
    ixians.hand.push(kept);
    for (const player of state.players) {
      if (player.faction === 'ixians') continue;
      const openingCards = player.faction === 'harkonnen' ? 2 : 1;
      for (let i = 0; i < openingCards; i++) if (state.treacheryDeck.length) player.hand.push(state.treacheryDeck.shift());
    }
    ixians.ixianCardPeekPending = false;
    ixians.ixianCardChoices = [];
    return { ok: true, kept: { ...kept }, returned: rest.length };
  },
  // Emperor alliance: "You may give any amount of your spice to your ally at the end of
  // any phase." Also covers the general "table deal" transfer, which the engine keeps
  // out of the way — it only moves the spice between the two screens.
  transferSpice(state, fromFaction, toFaction, amount) {
    const from = state?.players?.find((entry) => entry.faction === fromFaction);
    const to = state?.players?.find((entry) => entry.faction === toFaction);
    const value = Math.trunc(Number(amount));
    if (!from || !to || fromFaction === toFaction) return { ok: false, reason: 'faction' };
    if (!Number.isFinite(value) || value < 1) return { ok: false, reason: 'amount' };
    if ((Number(from.spice) || 0) < value) return { ok: false, reason: 'spice' };
    const emperorAlly = fromFaction === 'emperor' && this.allied('emperor', toFaction, state.alliances);
    from.spice -= value;
    to.spice = (Number(to.spice) || 0) + value;
    return { ok: true, from: fromFaction, to: toFaction, amount: value, emperorAlly };
  },
  // Richese once-per-game Karama: pay 2 spice to take any Liquidation card from the
  // cache into the hand.
  playRicheseKaramaLiquidation(state, faction = 'richese', cardId, sites = []) {
    const player = state?.players?.find((entry) => entry.faction === faction);
    if (!player || !['richese'].includes(faction)) return { ok: false, reason: 'faction' };
    if (player.richeseKaramaUsed) return { ok: false, reason: 'used' };
    const cache = player.liquidationCache || [];
    const card = cardId ? cache.find((entry) => entry.id === cardId) : cache[0];
    if (!card) return { ok: false, reason: 'cache' };
    if ((Number(player.spice) || 0) < 2) return { ok: false, reason: 'spice' };
    if (player.hand.length >= this.handLimitFor(state, player)) return { ok: false, reason: 'hand' };
    player.spice -= 2;
    state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) + 2);
    player.liquidationCache = cache.filter((entry) => entry.id !== card.id);
    player.hand.push(card);
    player.richeseKaramaUsed = true;
    return { ok: true, card: card.name, cardId: card.id };
  },
  transferTechToken(state, fromFaction, toFaction, requestedToken = null) {
    if (!state?.techTokens || !fromFaction || !toFaction || fromFaction === toFaction) return null;
    const held = this.TECH_TOKEN_IDS.filter((token) => state.techTokens[token] === fromFaction);
    if (!held.length) return null;
    const token = held.includes(requestedToken) ? requestedToken : held[0];
    state.techTokens[token] = toFaction;
    return { token, from: fromFaction, to: toFaction };
  },
  collectTechTokenIncome(state, tokenType, triggerFactions) {
    const token = ({ axlotlTanks: 'axlotlTanks', heighliners: 'heighliners', spiceProduction: 'spiceProduction' })[tokenType];
    const excluded = ({ axlotlTanks: 'tleilaxu', heighliners: 'guild', spiceProduction: 'bene-gesserit' })[tokenType];
    if (!token || !Array.isArray(triggerFactions) || !triggerFactions.some((faction) => faction !== excluded)) return [];
    const faction = state?.techTokens?.[token];
    if (!faction) return [];
    const phaseKey = `${state.round}:${state.phase}`;
    state.techTokenIncomeCollected ||= {};
    if (state.techTokenIncomeCollected[token] === phaseKey) return [];
    const count = this.TECH_TOKEN_IDS.filter((id) => state.techTokens[id] === faction).length;
    const player = state.players?.find((entry) => entry.faction === faction);
    const amount = Math.min(count, Math.max(0, Number(state.spiceBank) || 0));
    if (!player || !amount) return [];
    player.spice = (Number(player.spice) || 0) + amount;
    state.spiceBank -= amount;
    state.techTokenIncomeCollected[token] = phaseKey;
    return [`${faction}: техжетоны принесли ${amount} пряности из банка.`];
  },
  resolveTechTokenShipmentIncome(state) {
    if (!state?.techTokenShipmentTriggered) return [];
    state.techTokenShipmentTriggered = false;
    return this.collectTechTokenIncome(state, 'heighliners', ['non-guild-shipment']);
  },
  MORITANI_TERROR_TYPES: ['ambush', 'assassination', 'atomics', 'extortion', 'robbery', 'sabotage', 'sneak-attack'],
  MORITANI_TERROR_TOKEN_LIMIT: 6,
  dukeVidalUnavailable(state, faction = null) {
    return (state?.leadersInTanks || []).some((entry) => entry.leaderId === this.DUKE_VIDAL.id)
      || (faction !== 'moritani' && (state?.capturedLeaders || []).some((entry) => entry.leaderId === this.DUKE_VIDAL.id))
      || (state?.gholaLeaders || []).some((entry) => entry.leaderId === this.DUKE_VIDAL.id);
  },
  transferDukeVidal(state, faction) {
    if (!state || (faction !== null && !state.players.some((player) => player.faction === faction))) return { ok: false, reason: 'faction' };
    if (faction && this.dukeVidalUnavailable(state, faction)) return { ok: false, reason: 'unavailable' };
    for (const player of state.players || []) player.leaders = (player.leaders || []).filter((leader) => leader.id !== this.DUKE_VIDAL.id);
    if (faction === 'moritani') state.capturedLeaders = (state.capturedLeaders || []).filter((entry) => entry.leaderId !== this.DUKE_VIDAL.id);
    if (faction) {
      const player = state.players.find((entry) => entry.faction === faction);
      player.leaders.push({ ...this.DUKE_VIDAL });
    }
    state.dukeVidalOwner = faction;
    state.dukeVidalTemporary = false;
    state.moritaniDukeVidal = faction === 'moritani';
    if (!faction) state.dukeVidalUsedRound = null;
    return { ok: true, owner: faction };
  },
  claimDukeVidalForEcaz(state) {
    if (!state?.players?.some((player) => player.faction === 'ecaz')) return { ok: false, reason: 'faction' };
    return this.transferDukeVidal(state, 'ecaz');
  },
  settleDukeVidalBattle(state, plans, result) {
    const owner = state?.dukeVidalOwner;
    const plan = owner && plans?.[owner];
    if (!plan || plan.leaderId !== this.DUKE_VIDAL.id) return null;
    const killed = (result?.killedLeaders || []).some((entry) => entry.id === this.DUKE_VIDAL.id);
    if (killed || owner === 'ecaz' || state.dukeVidalTemporary) return this.transferDukeVidal(state, null);
    state.dukeVidalUsedRound = state.round;
    return { ok: true, owner, used: true };
  },
  clearMoritaniDukeVidalAtMentat(state) {
    if (!state?.dukeVidalOwner || (state.dukeVidalOwner !== 'moritani' && !state.dukeVidalTemporary)) return false;
    const captured = (state.capturedLeaders || []).some((entry) => entry.leaderId === this.DUKE_VIDAL.id);
    if (captured) {
      for (const player of state.players || []) player.leaders = (player.leaders || []).filter((leader) => leader.id !== this.DUKE_VIDAL.id);
      state.dukeVidalOwner = null;
      state.dukeVidalTemporary = false;
      state.moritaniDukeVidal = false;
      return true;
    }
    this.transferDukeVidal(state, null);
    return true;
  },
  placeMoritaniTerror(state, siteId, tokenType, sites, moveFromSiteId = null) {
    const moritani = state?.players?.find((player) => player.faction === 'moritani');
    const site = sites?.find((entry) => entry.id === siteId);
    if (!state || state.phase !== 8 || !moritani || !this.MORITANI_TERROR_TYPES.includes(tokenType)) return { ok: false, reason: 'phase-or-token' };
    if (state.moritaniTerrorUsedRound === state.round) return { ok: false, reason: 'used' };
    if (!site || !site.city || site.id === 'hidden-mobile-stronghold' || state.moritaniAftermathSites?.includes(siteId)) return { ok: false, reason: 'site' };
    if (state.moritaniTerrorTokens.some((token) => token.siteId === siteId)) return { ok: false, reason: 'occupied' };
    if (moveFromSiteId) {
      const token = state.moritaniTerrorTokens.find((entry) => entry.siteId === moveFromSiteId);
      if (!token || moveFromSiteId === siteId) return { ok: false, reason: 'source' };
      token.siteId = siteId;
      state.moritaniTerrorUsedRound = state.round;
      return { ok: true, moved: token.type, siteId };
    }
    if (state.moritaniTerrorTokens.some((token) => token.type === tokenType) || state.moritaniSpentTerrorTypes?.includes(tokenType)) return { ok: false, reason: 'unavailable' };
    if (state.moritaniTerrorTokens.length >= this.MORITANI_TERROR_TOKEN_LIMIT) return { ok: false, reason: 'supply' };
    state.moritaniTerrorTokens.push({ siteId, type: tokenType, revealed: false });
    state.moritaniTerrorUsedRound = state.round;
    return { ok: true, placed: tokenType, siteId };
  },
  checkMoritaniTerrorEntry(state, faction, siteId, enteredCount, sites) {
    const token = state?.moritaniTerrorTokens?.find((entry) => entry.siteId === siteId && !entry.revealed);
    const site = sites?.find((entry) => entry.id === siteId);
    const moritani = state?.players?.find((player) => player.faction === 'moritani');
    const intruder = state?.players?.find((player) => player.faction === faction);
    if (!token || !site || !moritani || !intruder || Number(enteredCount) < 1 || faction === 'moritani' || this.allied('moritani', faction, state.alliances)) return { ok: false, reason: 'no-trigger' };
    const homeworldOccupier = this.homeworldOccupier(state, 'moritani');
    const grummanOccupied = siteId === 'grumman' && (state.moritaniGrummanOccupiedFaction === faction
      || homeworldOccupier === faction || (homeworldOccupier && this.allied(faction, homeworldOccupier, state.alliances)));
    if (grummanOccupied) return { ok: false, reason: 'occupied' };
    if (siteId === 'grumman' && this.lowThresholdActive(state, 'moritani') && Number(enteredCount) < 3) return { ok: false, reason: 'low-threshold' };
    state.pendingMoritaniTerror = { siteId, faction, enteredCount: Math.max(0, Math.trunc(Number(enteredCount) || 0)), type: token.type, stage: 'offer', round: state.round };
    return { ok: true, pending: { ...state.pendingMoritaniTerror } };
  },
  resolveMoritaniTerrorKarama(state, cardId) {
    const pending = state?.pendingMoritaniTerror;
    if (!pending || pending.stage !== 'offer') return { ok: false, reason: 'pending' };
    const player = state.players.find((entry) => entry.faction === pending.faction);
    const card = player?.hand?.find((entry) => entry.id === cardId && entry.type === 'action' && entry.id.startsWith('karama'));
    if (!card) return { ok: false, reason: 'card' };
    if (this.interceptChoamKullWahad(state, pending.faction, cardId)) return { ok: false, reason: 'kull-blocked' };
    player.hand = player.hand.filter((entry) => entry.id !== cardId);
    state.treacheryDiscard.push(card);
    state.pendingMoritaniTerror = null;
    return { ok: true, prevented: pending.type, faction: pending.faction, siteId: pending.siteId };
  },
  resolveMoritaniTerrorOffer(state, accept) {
    const pending = state?.pendingMoritaniTerror;
    if (!pending || pending.stage !== 'offer') return { ok: false, reason: 'pending' };
    if (accept) {
      state.alliances ||= [];
      state.alliances = state.alliances.filter((alliance) => {
        const members = Array.isArray(alliance) ? alliance : alliance.members;
        return !Array.isArray(members) || (!members.includes('moritani') && !members.includes(pending.faction));
      });
      state.alliances.push(['moritani', pending.faction]);
      state.moritaniTerrorTokens = state.moritaniTerrorTokens.filter((entry) => entry.siteId !== pending.siteId);
      state.pendingMoritaniTerror = null;
      return { ok: true, allied: true, faction: pending.faction, returnedToken: pending.type };
    }
    pending.stage = 'reveal';
    return { ok: true, revealed: pending.type };
  },
  resolveMoritaniTerror(state, options = {}) {
    const pending = state?.pendingMoritaniTerror;
    if (!pending || pending.stage !== 'reveal') return { ok: false, reason: 'pending' };
    const { type, siteId, faction } = pending;
    const intruder = state.players.find((player) => player.faction === faction);
    const moritani = state.players.find((player) => player.faction === 'moritani');
    const armies = state.armies[siteId] || [];
    const army = armies.find((entry) => entry.faction === faction);
    const events = [];
    let result = {};
    const killForces = (targetArmy, count) => {
      if (!targetArmy || count <= 0) return 0;
      const lost = Math.min(targetArmy.count, count);
      const regular = Math.min(lost, Math.max(0, targetArmy.count - (Number(targetArmy.fedaykinCount) || 0)));
      const fedaykin = lost - regular;
      if (targetArmy.faction === 'ixians') this.transferIxianTypesToTanks(state, targetArmy, lost);
      targetArmy.count -= lost;
      targetArmy.fedaykinCount = Math.max(0, (Number(targetArmy.fedaykinCount) || 0) - fedaykin);
      const player = state.players.find((entry) => entry.faction === targetArmy.faction);
      if (player) {
        player.troops = Math.max(0, (Number(player.troops) || 0) - lost);
        player.tanks = (Number(player.tanks) || 0) + lost;
        if (fedaykin) player.fedaykinTanks = (Number(player.fedaykinTanks) || 0) + fedaykin;
      }
      return lost;
    };
    if (type === 'ambush') {
      const lost = killForces(army, Math.ceil(Math.min(pending.enteredCount, army?.count || 0) / 2));
      events.push(`Засада Моретани: ${lost} войск ${faction} отправлены в Баки.`);
      result.lostForces = lost;
    } else if (type === 'assassination') {
      const deadIds = new Set((state.leadersInTanks || []).map((entry) => entry.leaderId));
      const candidates = (intruder.leaders || []).filter((leader) => !deadIds.has(leader.id) && !this.leaderUsedElsewhere(state, leader.id, siteId));
      if (candidates.length) {
        const leader = candidates[this.random(state, candidates.length)];
        state.leadersInTanks.push({ faction, leaderId: leader.id, name: leader.name, strength: leader.strength });
        const reward = leader.id.endsWith('zoal') ? 3 : Math.max(0, Number(leader.strength) || 0);
        const paid = Math.min(reward, Math.max(0, Number(state.spiceBank) || 0));
        state.spiceBank -= paid;
        moritani.spice += paid;
        events.push(`Убийство Моретани: лидер ${leader.name} отправлен в Баки; Моретани получают ${paid} пряности.`);
        result.leader = leader.id;
      }
    } else if (type === 'atomics') {
      const destroyedAmbassadors = this.removeEcazAmbassadorsFromSite(state, siteId);
      if (destroyedAmbassadors.length) events.push(...destroyedAmbassadors.map((marker) => `Взрыв смёл жетон посла «${marker.tokenFaction}»; он возвращён в запас Эказ.`));
      let lost = 0;
      for (const target of [...armies]) lost += killForces(target, target.count);
      state.moritaniAftermathSites ||= [];
      if (!state.moritaniAftermathSites.includes(siteId)) state.moritaniAftermathSites.push(siteId);
      for (const player of state.players) {
        if (player.faction === 'moritani' || this.allied(player.faction, 'moritani', state.alliances)) {
          while ((player.hand || []).length > this.handLimitFor(state, player)) {
            const discarded = player.hand.splice(this.random(state, player.hand.length), 1)[0];
            state.treacheryDiscard.push(discarded);
            events.push(`${player.faction}: случайно сброшена карта ${discarded.name} из-за снижения лимита руки.`);
          }
        }
      }
      events.push(`Атомика Моретани: ${lost} войск уничтожены; ${siteId} закрыта для высадки навсегда, но крепость сохраняет статус.`);
      result.lostForces = lost;
    } else if (type === 'extortion') {
      const amount = Math.min(5, Math.max(0, Number(state.spiceBank) || 0));
      state.spiceBank -= amount;
      state.moritaniExtortion = (Number(state.moritaniExtortion) || 0) + amount;
      events.push(`Вымогательство Моретани: ${amount} пряности отложены до Паузы Ментата.`);
      result.amount = amount;
    } else if (type === 'robbery') {
      const mode = options.mode === 'card' ? 'card' : 'spice';
      if (mode === 'card' && state.treacheryDeck?.length) {
        const card = state.treacheryDeck.shift();
        moritani.hand.push(card);
        if (moritani.hand.length > this.handLimitFor(state, moritani)) {
          const discardIndex = moritani.hand.findIndex((entry) => entry.id === options.discardCardId);
          const [discarded] = moritani.hand.splice(discardIndex >= 0 ? discardIndex : moritani.hand.length - 1, 1);
          state.treacheryDiscard.push(discarded);
        }
        events.push(`Ограбление Моретани: Моретани забрали карту предательства ${card.name}.`);
        result.card = card.name;
      } else {
        const stolen = Math.min(Math.ceil((Number(intruder.spice) || 0) / 2), Math.max(0, Number(intruder.spice) || 0));
        intruder.spice -= stolen;
        moritani.spice += stolen;
        events.push(`Ограбление Моретани: похищено ${stolen} пряности.`);
        result.stolenSpice = stolen;
      }
    } else if (type === 'sabotage') {
      if (intruder.hand?.length) {
        const cardIndex = this.random(state, intruder.hand.length);
        const [discarded] = intruder.hand.splice(cardIndex, 1);
        state.treacheryDiscard.push(discarded);
        let given = null;
        const giftIndex = moritani.hand.findIndex((card) => card.id === options.giveCardId);
        if (giftIndex >= 0 && intruder.hand.length < this.handLimitFor(state, intruder)) {
          [given] = moritani.hand.splice(giftIndex, 1);
          intruder.hand.push(given);
        }
        events.push(`Саботаж Моретани: случайная карта ${intruder.faction} сброшена${given ? `; передана карта ${given.name}` : ''}.`);
        result.discarded = discarded.name;
      }
    } else if (type === 'sneak-attack') {
      const amount = Math.min(5, Math.max(0, Number(moritani.reserve) || 0));
      const site = options.sites?.find((entry) => entry.id === siteId);
      if (amount && this.canEnter(state, 'moritani', siteId, options.sites || [], site?.sector === state.stormSector)) {
        const moritaniArmy = armies.find((entry) => entry.faction === 'moritani');
        if (moritaniArmy) moritaniArmy.count += amount;
        else armies.push({ faction: 'moritani', count: amount, fedaykinCount: 0 });
        moritani.reserve -= amount;
        moritani.troops = (Number(moritani.troops) || 0) + amount;
        events.push(`Скрытая атака Моретани: ${amount} резервных войск высажены бесплатно.`);
        result.deployed = amount;
      }
    }
    state.moritaniTerrorTokens = state.moritaniTerrorTokens.filter((entry) => !(entry.siteId === siteId && entry.type === type));
    state.moritaniSpentTerrorTypes ||= [];
    if (!state.moritaniSpentTerrorTypes.includes(type)) state.moritaniSpentTerrorTypes.push(type);
    state.pendingMoritaniTerror = null;
    return { ok: true, type, events, ...result };
  },
  useMoritaniGrummanHighThreshold(state, action, siteId, tokenType, sites) {
    const player = state?.players?.find((entry) => entry.faction === 'moritani');
    if (!state || state.phase !== 7 || !player || Number(player.reserve) < 8 || Number(player.reserve) > 20 || state.moritaniGrummanUsedRound === state.round) return { ok: false, reason: 'threshold' };
    if (action === 'add') {
      const site = sites?.find((entry) => entry.id === siteId);
      if (!site?.city || !state.moritaniTerrorTokens.some((token) => token.siteId === siteId)) return { ok: false, reason: 'site' };
      if (state.moritaniTerrorTokens.length >= this.MORITANI_TERROR_TOKEN_LIMIT) return { ok: false, reason: 'token-limit' };
      if (!this.MORITANI_TERROR_TYPES.includes(tokenType) || state.moritaniTerrorTokens.some((token) => token.type === tokenType) || state.moritaniSpentTerrorTypes?.includes(tokenType)) return { ok: false, reason: 'token' };
      state.moritaniTerrorTokens.push({ siteId, type: tokenType, revealed: false });
    } else if (action === 'remove') {
      const index = state.moritaniTerrorTokens.findIndex((token) => token.siteId === siteId);
      if (index < 0) return { ok: false, reason: 'site' };
      state.moritaniTerrorTokens.splice(index, 1);
    } else return { ok: false, reason: 'action' };
    const gained = Math.min(4, Math.max(0, Number(state.spiceBank) || 0));
    player.spice += gained;
    state.spiceBank -= gained;
    state.moritaniGrummanUsedRound = state.round;
    return { ok: true, action, gained, siteId, tokenType };
  },
  collectMoritaniExtortion(state) {
    const amount = Math.max(0, Number(state?.moritaniExtortion) || 0);
    if (!amount) return [];
    const moritani = state.players?.find((player) => player.faction === 'moritani');
    if (!moritani) return [];
    moritani.spice += amount;
    state.moritaniExtortion = 0;
    const order = (state.stormOrder || state.players?.map((player) => player.faction) || []).filter((faction) => faction !== 'moritani' && state.players.some((player) => player.faction === faction));
    if (!order.length) {
      state.moritaniSpentTerrorTypes = (state.moritaniSpentTerrorTypes || []).filter((type) => type !== 'extortion');
      return [`Моретани забирают отложенные ${amount} пряности; никто не может заплатить 3, жетон Вымогательства возвращён в запас.`];
    }
    state.pendingMoritaniExtortion = { order, index: 0, round: state.round, returnActive: Number.isInteger(state.active) ? state.active : 0 };
    state.active = Math.max(0, state.players.findIndex((player) => player.faction === order[0]));
    return [`Моретани забирают отложенные ${amount} пряности. Игроки по очереди могут заплатить 3 пряности, чтобы жетон Вымогательства не вернулся в запас.`];
  },
  respondMoritaniExtortion(state, faction, pay = false) {
    const pending = state?.pendingMoritaniExtortion;
    const expected = pending?.order?.[pending.index];
    const payer = state?.players?.find((player) => player.faction === faction);
    const moritani = state?.players?.find((player) => player.faction === 'moritani');
    if (!pending || pending.round !== state.round || expected !== faction || !payer || !moritani) return { ok: false, reason: 'turn' };
    if (pay) {
      if (payer.spice < 3) return { ok: false, reason: 'spice' };
      payer.spice -= 3;
      moritani.spice += 3;
      state.pendingMoritaniExtortion = null;
      state.active = Math.max(0, Math.min(state.players.length - 1, pending.returnActive));
      return { ok: true, paid: true, faction, tokenReturned: false };
    }
    pending.index++;
    if (pending.index >= pending.order.length) {
      state.moritaniSpentTerrorTypes = (state.moritaniSpentTerrorTypes || []).filter((type) => type !== 'extortion');
      state.pendingMoritaniExtortion = null;
      state.active = Math.max(0, Math.min(state.players.length - 1, pending.returnActive));
      return { ok: true, paid: false, tokenReturned: true, complete: true };
    }
    state.active = Math.max(0, state.players.findIndex((player) => player.faction === pending.order[pending.index]));
    return { ok: true, paid: false, nextFaction: pending.order[pending.index] };
  },

  drawEcazAmbassadorSupply(state) {
    const pool = state.ecazAmbassadorPool || (state.ecazAmbassadorPool = []);
    for (const faction of state.ecazAmbassadorTriggered || []) if (faction !== 'bene-gesserit' && !pool.includes(faction)) pool.push(faction);
    const eligiblePool = pool.filter((faction) => faction !== 'bene-gesserit' || !(state.ecazAmbassadorTriggered || []).includes('bene-gesserit'));
    const drawn = [];
    while (drawn.length < 5 && eligiblePool.length) {
      const faction = eligiblePool.splice(this.random(state, eligiblePool.length), 1)[0];
      drawn.push(faction);
      pool.splice(pool.indexOf(faction), 1);
    }
    state.ecazAmbassadorPool = pool;
    const ecazAvailable = !(state.ecazAmbassadors || []).some((marker) => marker.tokenFaction === 'ecaz');
    state.ecazAmbassadorSupply = [...(ecazAvailable ? ['ecaz'] : []), ...drawn];
    state.ecazAmbassadorTriggered = [];
    return state.ecazAmbassadorSupply.slice();
  },
  placeEcazAmbassador(state, siteId, tokenFaction, sites) {
    const ecaz = state?.players?.find((player) => player.faction === 'ecaz');
    const site = sites?.find((entry) => entry.id === siteId);
    if (!state || state.phase !== 4 || !state.pendingEcazAmbassadorPlacement || !ecaz || state.players[state.active]?.faction !== 'ecaz' || state.players.some((player) => !player.revivalDone) || !site || !site.city || site.sector === state.stormSector) return { ok: false, reason: 'timing' };
    if ((state.ecazAmbassadors || []).some((entry) => entry.siteId === siteId)) return { ok: false, reason: 'occupied' };
    if (!state.ecazAmbassadorSupply?.includes(tokenFaction)) return { ok: false, reason: 'token' };
    const alreadyPlaced = Number(state.ecazAmbassadorsPlacedThisRound) || 0;
    const cost = alreadyPlaced + 1;
    if (ecaz.spice < cost) return { ok: false, reason: 'spice', cost };
    ecaz.spice -= cost;
    state.spiceBank = (Number(state.spiceBank) || 0) + cost;
    (state.ecazAmbassadors || (state.ecazAmbassadors = [])).push({ siteId, tokenFaction });
    state.ecazAmbassadorSupply = state.ecazAmbassadorSupply.filter((id) => id !== tokenFaction);
    state.ecazAmbassadorsPlacedThisRound = alreadyPlaced + 1;
    return { ok: true, siteId, tokenFaction, cost };
  },
  finishEcazAmbassadorPlacement(state) {
    const pending = state?.pendingEcazAmbassadorPlacement;
    if (!pending || state.phase !== 4 || state.players[state.active]?.faction !== 'ecaz' || state.players.some((player) => !player.revivalDone) || Number(pending.round) !== state.round) return { ok: false, reason: 'timing' };
    state.ecazAmbassadorPlacementRound = state.round;
    state.pendingEcazAmbassadorPlacement = null;
    state.active = Math.max(0, Math.min(state.players.length - 1, Number(pending.returnActive) || 0));
    return { ok: true, round: state.round };
  },
  checkEcazAmbassadorEntry(state, faction, siteId, sites) {
    const marker = state?.ecazAmbassadors?.find((entry) => entry.siteId === siteId);
    if (!marker || state.pendingEcazAmbassador || state.pendingEcazAmbassadorEffect || marker.tokenFaction === faction || faction === 'ecaz'
      || this.allied('ecaz', faction, state.alliances)) return { ok: false, reason: 'no-trigger' };
    const site = sites?.find((entry) => entry.id === siteId);
    if (!site?.city) return { ok: false, reason: 'site' };
    const returnActive = Number.isInteger(state.active) ? state.active : 0;
    state.pendingEcazAmbassador = { siteId, tokenFaction: marker.tokenFaction, enteringFaction: faction, stage: 'offer', returnActive };
    const ecazIndex = state.players.findIndex((player) => player.faction === 'ecaz');
    if (ecazIndex >= 0) state.active = ecazIndex;
    return { ok: true, ...state.pendingEcazAmbassador };
  },
  resolveEcazAmbassadorTrigger(state, trigger, options = {}) {
    const pending = state?.pendingEcazAmbassador;
    if (!pending || pending.stage !== 'offer') return { ok: false, reason: 'pending' };
    const markerIndex = (state.ecazAmbassadors || []).findIndex((entry) => entry.siteId === pending.siteId && entry.tokenFaction === pending.tokenFaction);
    if (markerIndex < 0) { state.pendingEcazAmbassador = null; return { ok: false, reason: 'marker' }; }
    if (!trigger) {
      state.pendingEcazAmbassador = null;
      state.active = Math.max(0, Math.min(state.players.length - 1, Number(pending.returnActive) || 0));
      return { ok: true, triggered: false };
    }
    const ecaz = state.players.find((player) => player.faction === 'ecaz');
    const entering = state.players.find((player) => player.faction === pending.enteringFaction);
    if (!ecaz || !entering) return { ok: false, reason: 'faction' };
    if (pending.tokenFaction === 'ecaz') {
      if (!['claim', 'ally'].includes(options.ecazMode)) return { ok: false, reason: 'choice', choices: ['claim', 'ally'] };
      if (options.ecazMode === 'claim' && this.dukeVidalUnavailable(state, 'ecaz')) return { ok: false, reason: 'unavailable' };
      if (options.ecazMode === 'ally' && state.alliances.some((alliance) => (Array.isArray(alliance) ? alliance : alliance.members || []).some((id) => id === 'ecaz' || id === pending.enteringFaction))) return { ok: false, reason: 'alliance' };
    }
    state.ecazAmbassadors.splice(markerIndex, 1);
    state.pendingEcazAmbassador = null;
    let effectFaction = pending.tokenFaction;
    if (effectFaction === 'bene-gesserit') {
      const choices = this.AMBASSADOR_FACTIONS.filter((id) => id !== 'bene-gesserit' && !state.ecazAmbassadorSupply.includes(id));
      effectFaction = options.effectFaction;
      if (!choices.includes(effectFaction)) {
        state.ecazAmbassadors.push({ siteId: pending.siteId, tokenFaction: pending.tokenFaction });
        state.pendingEcazAmbassador = pending;
        return { ok: false, reason: 'effect', choices };
      }
      state.ecazAmbassadorSupply = state.ecazAmbassadorSupply.filter((id) => id !== 'bene-gesserit');
      state.ecazAmbassadorPool = state.ecazAmbassadorPool.filter((id) => id !== 'bene-gesserit');
    }
    if (pending.tokenFaction === 'ecaz') {
      const mode = options.ecazMode;
      if (mode === 'claim') {
        const result = this.claimDukeVidalForEcaz(state);
        if (!result.ok) return { ok: false, reason: result.reason };
        state.ecazAmbassadorSupply.push('ecaz');
        state.active = Math.max(0, Math.min(state.players.length - 1, Number(pending.returnActive) || 0));
        return { ok: true, triggered: true, effectFaction: 'ecaz', mode };
      }
      state.ecazAmbassadorSupply.push('ecaz');
      state.pendingEcazAllianceOffer = {
        stage: 'response', targetFaction: pending.enteringFaction,
        siteId: pending.siteId, returnActive: Number(pending.returnActive) || 0,
      };
      state.active = state.players.findIndex((player) => player.faction === pending.enteringFaction);
      return { ok: true, triggered: true, effectFaction: 'ecaz', mode, allianceOffer: true, targetFaction: pending.enteringFaction };
    }
    state.ecazAmbassadorTriggered.push(pending.tokenFaction);
    const effect = { tokenFaction: pending.tokenFaction, effectFaction, enteringFaction: pending.enteringFaction, siteId: pending.siteId, returnActive: pending.returnActive };
    if (pending.tokenFaction === 'bene-gesserit') effect.beneGesseritRemoved = true;
    if (state.ecazAmbassadorTriggered.length >= 5) this.drawEcazAmbassadorSupply(state);
    state.pendingEcazAmbassadorEffect = effect;
    return { ok: true, triggered: true, ...effect };
  },
  resolveEcazAllianceOffer(state, accept, lendVidal = false) {
    const pending = state?.pendingEcazAllianceOffer;
    if (!pending) return { ok: false, reason: 'pending' };
    const ecaz = state.players.find((player) => player.faction === 'ecaz');
    const target = state.players.find((player) => player.faction === pending.targetFaction);
    if (!ecaz || !target) return { ok: false, reason: 'faction' };
    if (pending.stage === 'response') {
      if (state.active !== state.players.indexOf(target)) return { ok: false, reason: 'turn' };
      if (!accept) {
        state.pendingEcazAllianceOffer = null;
        state.active = Math.max(0, Math.min(state.players.length - 1, pending.returnActive));
        return { ok: true, accepted: false };
      }
      if (state.alliances.some((alliance) => (Array.isArray(alliance) ? alliance : alliance.members || []).some((id) => id === 'ecaz' || id === target.faction))) return { ok: false, reason: 'alliance' };
      state.alliances.push(['ecaz', target.faction]);
      if (!this.dukeVidalUnavailable(state, 'ecaz')) {
        pending.stage = 'lend';
        state.active = state.players.indexOf(ecaz);
        return { ok: true, accepted: true, pendingLend: true };
      }
      state.pendingEcazAllianceOffer = null;
      state.active = Math.max(0, Math.min(state.players.length - 1, pending.returnActive));
      return { ok: true, accepted: true, lent: false };
    }
    if (pending.stage !== 'lend' || state.active !== state.players.indexOf(ecaz)) return { ok: false, reason: 'turn' };
    let lent = false;
    if (lendVidal) {
      const result = this.transferDukeVidal(state, target.faction);
      if (!result.ok) return { ok: false, reason: result.reason };
      state.dukeVidalTemporary = true;
      lent = true;
    }
    state.pendingEcazAllianceOffer = null;
    state.active = Math.max(0, Math.min(state.players.length - 1, pending.returnActive));
    return { ok: true, accepted: true, lent };
  },
  resolveEcazAmbassadorEffect(state, options = {}) {
    const pending = state?.pendingEcazAmbassadorEffect;
    if (!pending) return { ok: false, reason: 'pending' };
    const beneficiaryFaction = options.beneficiaryFaction || pending.enteringFaction;
    const beneficiary = state.players.find((player) => player.faction === beneficiaryFaction);
    const ecazAlly = state.alliances?.some((alliance) => {
      const members = Array.isArray(alliance) ? alliance : alliance.members || [];
      return members.includes('ecaz') && members.includes(beneficiaryFaction);
    });
    const isEligibleBeneficiary = beneficiaryFaction === pending.enteringFaction || ecazAlly;
    if (!beneficiary || !isEligibleBeneficiary) return { ok: false, reason: 'beneficiary' };
    const faction = pending.effectFaction;
    const cardIndex = (cardId) => (beneficiary.hand || []).findIndex((card) => card.id === cardId);
    let result = { ok: true, effectFaction: faction, beneficiaryFaction };
    if (faction === 'atreides') result.hand = (beneficiary.hand || []).map(({ id, name, type }) => ({ id, name, type }));
    else if (faction === 'choam') {
      const ids = [...new Set(options.cardIds || [])];
      if (ids.some((id) => cardIndex(id) < 0)) return { ok: false, reason: 'card' };
      const discarded = ids.map((id) => beneficiary.hand.splice(cardIndex(id), 1)[0]);
      state.treacheryDiscard.push(...discarded);
      const gained = Math.min(discarded.length * 3, Math.max(0, Number(state.spiceBank) || 0));
      state.spiceBank -= gained;
      beneficiary.spice = (Number(beneficiary.spice) || 0) + gained;
      result = { ...result, discarded: discarded.length, gained };
    } else if (faction === 'emperor') {
      const gained = Math.min(5, Math.max(0, Number(state.spiceBank) || 0));
      state.spiceBank -= gained;
      beneficiary.spice = (Number(beneficiary.spice) || 0) + gained;
      result.gained = gained;
    } else if (faction === 'harkonnen') {
      const ids = beneficiary.traitorLeaderIds || (beneficiary.traitorLeaderId ? [beneficiary.traitorLeaderId] : []);
      if (!ids.length) return { ok: false, reason: 'traitor' };
      const leaderId = ids[this.random(state, ids.length)];
      const leader = state.traitorDeck.find((entry) => entry.id === leaderId) || this.playersLeader(state, leaderId);
      result.traitor = leader ? { ...leader } : { id: leaderId };
    } else if (faction === 'ixians') {
      const index = cardIndex(options.cardId);
      if (index < 0) return { ok: false, reason: 'card' };
      state.treacheryDiscard.push(beneficiary.hand.splice(index, 1)[0]);
      const card = this.drawTreacheryCard(state);
      if (card) beneficiary.hand.push(card);
      result.drawn = card;
    } else if (faction === 'richese') {
      if (beneficiary.hand.length >= this.handLimitFor(state, beneficiary)) return { ok: false, reason: 'hand-full' };
      if (beneficiary.spice < 3) return { ok: false, reason: 'spice' };
      beneficiary.spice -= 3;
      state.spiceBank += 3;
      const card = this.drawTreacheryCard(state);
      if (card) beneficiary.hand.push(card);
      result.drawn = card;
    } else if (faction === 'fremen') {
      const from = String(options.from || '');
      const to = String(options.to || '');
      const count = Math.trunc(Number(options.count));
      const source = (state.armies[from] || []).find((army) => army.faction === beneficiaryFaction);
      const site = options.sites?.find((entry) => entry.id === to);
      const fedaykin = beneficiaryFaction === 'fremen' ? Math.trunc(Number(options.fedaykinCount) || 0) : 0;
      if (!source || from === to || !site || !Number.isInteger(count) || count < 1 || count > source.count || fedaykin < 0 || fedaykin > count || fedaykin > (Number(source.fedaykinCount) || 0) || !this.canEnter(state, beneficiaryFaction, to, options.sites, beneficiaryFaction === 'fremen')) return { ok: false, reason: 'move' };
      source.count -= count;
      source.fedaykinCount = Math.max(0, (Number(source.fedaykinCount) || 0) - fedaykin);
      const armies = state.armies[to] || (state.armies[to] = []);
      const target = armies.find((army) => army.faction === beneficiaryFaction);
      if (target) { target.count += count; target.fedaykinCount = (Number(target.fedaykinCount) || 0) + fedaykin; }
      else armies.push({ faction: beneficiaryFaction, count, fedaykinCount: fedaykin });
      if (!source.count) state.armies[from] = state.armies[from].filter((army) => army !== source);
      result = { ...result, count, from, to };
    } else if (faction === 'guild') {
      const count = Math.trunc(Number(options.count));
      const siteId = String(options.siteId || '');
      const site = options.sites?.find((entry) => entry.id === siteId);
      if (!Number.isInteger(count) || count < 0 || count > 4 || count > beneficiary.reserve || !site || site.sector === state.stormSector || !this.canEnter(state, beneficiaryFaction, siteId, options.sites)) return { ok: false, reason: 'shipment' };
      if (count) {
        beneficiary.reserve -= count;
        beneficiary.troops += count;
        const armies = state.armies[siteId] || (state.armies[siteId] = []);
        const group = armies.find((army) => army.faction === beneficiaryFaction);
        if (group) group.count += count;
        else armies.push({ faction: beneficiaryFaction, count, fedaykinCount: 0 });
      }
      result = { ...result, count, siteId };
    } else if (faction === 'tleilaxu') {
      if (options.kind === 'leader') {
        const leaderId = options.leaderId;
        const tankIndex = state.leadersInTanks.findIndex((leader) => leader.leaderId === leaderId && leader.faction === beneficiaryFaction);
        if (tankIndex < 0 || beneficiary.leaderRevivedThisTurn) return { ok: false, reason: 'leader' };
        const [leader] = state.leadersInTanks.splice(tankIndex, 1);
        beneficiary.leaders.push({ id: leader.leaderId, name: leader.name, strength: leader.strength });
        beneficiary.leaderRevivedThisTurn = true;
        result.leader = leader.name;
      } else {
        const count = Math.trunc(Number(options.count));
        if (!Number.isInteger(count) || count < 1 || count > 4 || count > beneficiary.tanks || count > beneficiary.reserve) return { ok: false, reason: 'forces' };
        beneficiary.tanks -= count;
        beneficiary.reserve -= count;
        beneficiary.troops += count;
        result.count = count;
      }
    } else return { ok: false, reason: 'effect' };
    state.pendingEcazAmbassadorEffect = null;
    state.active = Math.max(0, Math.min(state.players.length - 1, Number(pending.returnActive) || 0));
    return result;
  },
  playersLeader(state, leaderId) {
    for (const player of state.players || []) {
      const leader = (this.LEADERS[player.faction] || []).find((entry) => entry.id === leaderId);
      if (leader) return { ...leader, faction: player.faction };
    }
    return null;
  },
  removeEcazAmbassadorsFromSite(state, siteId) {
    const removed = (state.ecazAmbassadors || []).filter((marker) => marker.siteId === siteId);
    state.ecazAmbassadors = (state.ecazAmbassadors || []).filter((marker) => marker.siteId !== siteId);
    state.ecazAmbassadorSupply ||= [];
    for (const marker of removed) if (!state.ecazAmbassadorSupply.includes(marker.tokenFaction)) state.ecazAmbassadorSupply.push(marker.tokenFaction);
    return removed;
  },
  createGame(roster, options = {}) {
    const requestedRounds = Number(options?.maxRounds);
    const maxRounds = Number.isInteger(requestedRounds) && requestedRounds >= 1 && requestedRounds <= 10 ? requestedRounds : 10;
    const seed = (Date.now() >>> 0) || 1;
    const players = [];
    const armies = {};
    for (const faction of roster) {
      const start = this.STARTS[faction] || { spice: 0, reserve: 20, freeRevival: 0, placements: {} };
      const player = {
        faction,
        markerSector: this.PLAYER_MARKER_SECTORS[players.length % this.PLAYER_MARKER_SECTORS.length],
        spice: start.spice,
        troops: 0,
        hand: [],
        leaders: (this.LEADERS[faction] || []).map((leader, index) => (options?.leaderSkills
          ? { ...leader, ...this.leaderSkillFor(leader, seed + index) }
          : { ...leader })),
        traitorLeaderIds: [],
        nexusCards: [],
        traitorLeaderId: null,
        traitorProtectedLeaderId: null,
        moritaniKaramaUsed: false,
        richeseKaramaUsed: false,
        ecazDiscKaramaUsed: false,
        faceDancers: [],
        revealedFaceDancers: [],
        revealedFaceDancerFactions: [],
        faceDancerRedrawUsedThisRound: false,
        handLimit: faction === 'harkonnen' ? 8 : faction === 'choam' ? 5 : 4,
        reserve: start.reserve,
        // Sardaukar are part of the Emperor's reserve pile but are tracked apart:
        // they live on Salusa Secundus and that card counts them, not the pile.
        sardaukarReserve: faction === 'emperor' ? 5 : 0,
        sardaukarTanks: 0,
        sardaukarRevivedThisTurn: 0,
        tanks: 0,
        freeRevival: start.freeRevival,
        revivedThisTurn: 0,
        leaderRevivedThisTurn: false,
        fedaykinReserve: 0,
        fedaykinTanks: 0,
        cyborgReserve: faction === 'ixians' ? 4 : 0,
        suboidReserve: faction === 'ixians' ? 10 : 0,
        cyborgTanks: 0,
        suboidTanks: 0,
        fedaykinRevivedThisTurn: false,
        battleForcesLost: 0,
        kwisatzHaderachActive: false,
        kwisatzHaderachAlive: faction === 'atreides',
        kwisatzHaderachRevivedBefore: false,
        kwisatzHaderachUsedThisTurn: false,
        charityClaimed: false,
        shipmentUsed: false,
        shipmentBlockedThisRound: false,
        movementUsed: false,
        movementExecutedThisTurn: false,
        harjUsedThisTurn: false,
        harjMovementReady: false,
        choamKulonBonus: 0,
        movementDone: false,
        revivalDone: false,
        prediction: null,
        goldenPathUsed: false,
        blessMakerUsed: false,
        guildBlockadeUsed: false,
        vendettaUsed: false,
        warMachineUsed: false,
        choamKaramaUsed: false,
        tleilaxuRevivalBlockUsed: false,
        revivalBlockedThisRound: false,
        freeRevivalIncomeClaimedThisRound: false,
        technologyUsedThisRound: false,
        technologyBlockedThisRound: false,
      };
      players.push(player);
      for (const [siteId, count] of Object.entries(start.placements)) {
        const list = armies[siteId] || (armies[siteId] = []);
        list.push({
          faction, count, fedaykinCount: faction === 'fremen' ? 1 : 0,
          ...(faction === 'ixians' && siteId === 'hidden-mobile-stronghold' ? { cyborgCount: 3, suboidCount: 3 } : {}),
        });
        player.troops += count;
        player.reserve -= count;
      }
    }
    const traitorDeck = this.assignTraitors(players, seed);
    const tleilaxu = players.find((player) => player.faction === 'tleilaxu');
    if (tleilaxu) tleilaxu.faceDancers = traitorDeck.splice(0, 3);
    const treacheryDeck = this.buildTreacheryDeck(seed, { expansion: options?.treacheryExpansion === true, includeExpansion: options?.treacheryExpansion === 'mixed' });
    
    // Ixian start-of-game advantage: look at as many cards as the factions' opening hands
    // together, keep the last one looked at, then deal the rest normally.
    const ixians = players.find((player) => player.faction === 'ixians');
    const ixianPeek = [];
    if (ixians && options?.ixianCardPeek !== false) {
      const totalOpening = players.reduce((sum, player) => sum + (player.faction === 'harkonnen' ? 2 : 1), 0);
      for (let i = 0; i < totalOpening && treacheryDeck.length; i++) ixianPeek.push(treacheryDeck.shift());
      ixians.ixianCardChoices = ixianPeek.map((card) => ({ ...card }));
      ixians.ixianCardPeekPending = true;
    }
    if (!ixians || !ixians.ixianCardPeekPending) {
      for (const player of players) {
        const openingCards = player.faction === 'harkonnen' ? 2 : 1;
        for (let i = 0; i < openingCards; i++) if (treacheryDeck.length) player.hand.push(treacheryDeck.shift());
      }
    }
    const startingSpice = players.reduce((sum, player) => sum + player.spice, 0);
    const moritaniIndex = players.findIndex((player) => player.faction === 'moritani');
    const techTokens = {
      axlotlTanks: players.some((player) => player.faction === 'tleilaxu') ? 'tleilaxu' : null,
      heighliners: players.some((player) => player.faction === 'ixians') ? 'ixians' : null,
      spiceProduction: players.some((player) => player.faction === 'fremen') ? 'fremen' : null,
    };
    for (const token of this.TECH_TOKEN_IDS) {
      if (techTokens[token]) continue;
      const eligible = players.find((player) => !Object.values(techTokens).includes(player.faction));
      if (eligible) techTokens[token] = eligible.faction;
    }
    const game = {
      players,
      maxRounds,
      advancedCollection: false,
      advancedSpiceBlows: false,
      advancedSpiceBlowCount: 0,
      spiceWormsThisPhase: 0,
      stormOrder: players.map((player) => player.faction),
      firstPlayer: 0,
      active: moritaniIndex >= 0 ? moritaniIndex : 0,
      moritaniSetupPending: moritaniIndex >= 0 ? { returnActive: 0 } : null,
      hiddenMobileStrongholdSiteId: null,
      hiddenMobileStrongholdSetupPending: false,
      hiddenMobileStrongholdAdvisors: 0,
      pendingIxianStrongholdAdvisor: null,
      ixianStrongholdMovedRound: null,
      ixianStrongholdKaramaUsed: false,
      techTokens,
      techTokenShipmentTriggered: false,
      techTokenIncomeCollected: {},
      moritaniTerrorTokens: [],
      moritaniSpentTerrorTypes: [],
      moritaniAftermathSites: [],
      pendingMoritaniTerror: null,
      moritaniExtortion: 0,
      pendingMoritaniExtortion: null,
      moritaniMentatResolvedRound: null,
      moritaniExecutedFactions: [],
      moritaniDukeVidal: false,
      ecazAmbassadorPool: this.AMBASSADOR_FACTIONS.slice(),
      ecazLoyaltyTraitor: players.find((player) => player.faction === 'ecaz')?.ecazLoyaltyTraitor || null,
      ecazAmbassadorSupply: [],
      ecazAmbassadorTriggered: [],
      ecazAmbassadors: [],
      ecazAmbassadorsPlacedThisRound: 0,
      ecazAmbassadorPlacementRound: null,
      pendingEcazAmbassadorPlacement: null,
      pendingEcazAmbassador: null,
      pendingEcazAmbassadorEffect: null,
      pendingEcazAllianceOffer: null,
      dukeVidalOwner: null,
      dukeVidalTemporary: false,
      dukeVidalUsedRound: null,
      moritaniTerrorUsedRound: null,
      moritaniRevealedTraitors: [],
      moritaniExecutionReplacementPending: false,
      pendingMoritaniExecution: null,
      pendingMoritaniAllyKeep: null,
      moritaniGrummanUsedRound: null,
      armies,
      traitorDeck,
      spiceOnMap: {},
      spiceBank: Math.max(0, 564 - startingSpice),
      treacheryDeck,
      treacheryDiscard: [],
      revivalIncomeBlockedThisRound: false,
      revivalKaramaWindowInitialized: false,
      revivalKaramaWindow: false,
      revivalKaramaResponders: [],
      revivalKaramaResponseIndex: 0,
      revivalForceLimitBoostFactions: [],
      tleilaxuRevivalBoostSetThisRound: false,
      choamInflation: null,
      choamInflationUsed: false,
      pendingChoamDuplicateSale: null,
      choamDuplicatePromptSeen: null,
      choamBlockedFreeRevivalFactions: [],
      pendingChoamWorthlessCancellation: null,
      choamMovementBlock: null,
      pendingChoamAllianceTrade: null,
      choamAllianceTradeUsedRound: null,
      choamAllianceTradePromptSeen: null,
      choamKullArmed: null,
      choamKullBlocked: null,
      tupileOccupantFaction: null,
      auction: null,
      tanks: {},
      stormSector: 0,
      stormForecast: null,
      stormOverride: null,
      stormMovementPreview: null,
      shieldWallDestroyed: false,
      // Discovery tokens (Ecaz & Moritani) are opt-in; the deck includes the six
      // Discovery Spice Cards by default and can be narrowed by `options.discovery`.
      discoveryEnabled: options?.discovery !== false,
      // Homeworlds module (Homeworlds cards, thresholds, Emperor's Salusa Secundus).
      // One switch covers the whole variant; the basic game turns it off.
      homeworldsEnabled: options?.homeworlds !== false,
      spiceDeckBase: this.SPICE_BLOW_DECK.map((card) => ({ ...card })),
      discoveryTokens: this.shuffle(this.DISCOVERY_TOKENS.map((token) => ({ ...token })), seed + 11),
      discoveryOnMap: [],
      discoveryStormAdjust: 0,
      recruitsRound: null,
      harvesterPlayedRound: null,
      spiceDeck: this.shuffle([
        ...this.SPICE_BLOW_DECK.map((card) => ({ ...card })),
        ...(options?.discovery === false ? [] : this.DISCOVERY_CARDS.map((card) => ({ ...card, discovery: true }))),
      ], seed),
      spiceDiscard: [],
      spiceDiscardA: [],
      spiceDiscardB: [],
      lastSpiceSiteA: null,
      lastSpiceSiteB: null,
      lastSpiceSite: null,
      nexusRound: null,
      nexusWindowOpen: false,
      spiceBlowResolved: false,
      pendingGreatMakerVote: null,
      pendingFremenBlessMaker: null,
      pendingCalledWorms: [],
      greatMakerWormRideRound: null,
      wormRideSites: [],
      wormRideForces: {},
      fremenWormTarget: null,
      winner: null,
      alliances: [],
      lastBattleRolls: [1, 1],
      leadersInTanks: [],
      capturedLeaders: [],
      revivedLeaders: {},
      usedLeaders: [],
      battleState: null,
      // Homeworlds (Ecaz & Moritani variant): reserves live on the faction's
      // Homeworld card, which is not a territory of Arrakis.
      homeworldForces: {},
      homeworldOccupiers: {},
      // Last side shown by a card whose printed bands overlap (Salusa Secundus).
      homeworldSides: {},
      harkonnenThresholdBonusThisRound: false,
      // Richese (CHOAM & Richese expansion)
      noFieldTokens: [],
      noFieldUsedLast: [],
      noFieldRevealed: [],
      richeseLiquidationBlockedRound: null,
      richeseBlackMarketBlockedRound: null,
      richeseNoFieldBlockedRound: null,
      auctionMethod: null,
      // Sardaukar (Emperor): five elite forces worth two standard forces.
      sardaukar: { total: 0, reserve: 0 },
      // Storm deck: the storm moves by the printed number of sectors.
      stormDeck: [],
      stormDiscard: [],
      stormCard: null,
      // Advanced Stronghold Cards: claimed at the end of a game turn.
      strongholdCards: {},
      // Nexus deck (Ecaz & Moritani expansion): secret incentives for players
      // without an alliance.
      nexusDeck: this.shuffle(this.NEXUS_CARDS.map((card) => ({ ...card })), seed + 7),
      nexusDiscard: [],
      nexusPlayed: null,
      nexusRoundDrawn: null,
      bgAdvisors: {},
      bgAdvisorOpportunities: [],
      rngSeed: seed,
    };
    // Stronghold deck: one face-up card per stronghold, dealt during setup.
    this.dealStrongholdCards(game);
    const richese = players.find((player) => player.faction === 'richese');
    if (richese) richese.liquidationCache = this.RICHESE_LIQUIDATION_CARDS.map((card) => ({ ...card }));
    const emperor = players.find((player) => player.faction === 'emperor');
    if (emperor) {
      // Start: 20 forces in reserves, five of them Sardaukar. The Sardaukar are
      // kept on Salusa Secundus and count as part of the reserve pile, but they
      // are tracked apart: Salusa's threshold, its free-revival ban and the
      // Sardaukar revival limit all read `sardaukarReserve`.
      emperor.sardaukarReserve = 5;
      game.sardaukar = { total: 5, reserve: 5 };
      // Kaitain starts at High Threshold; Salusa opens with all five Sardaukar.
      game.homeworldSides = { ...(game.homeworldSides || {}), 'salusa-secundus': 'high' };
    }
    if (players.some((player) => player.faction === 'ecaz')) this.drawEcazAmbassadorSupply(game);
    return game;
  },
  placeMoritaniStartingForces(state, siteId, sites) {
    const pending = state?.moritaniSetupPending;
    const player = state?.players?.find((entry) => entry.faction === 'moritani');
    const site = sites?.find((entry) => entry.id === siteId);
    if (!pending || !player) return { ok: false, reason: 'not-pending' };
    if (!site || siteId === 'polar-sink' || siteId === 'hidden-mobile-stronghold') return { ok: false, reason: 'site' };
    if ((state.armies[siteId] || []).some((army) => army.count > 0)) return { ok: false, reason: 'occupied' };
    const count = 6;
    if (player.reserve < count) return { ok: false, reason: 'reserve' };
    state.armies[siteId] ||= [];
    state.armies[siteId].push({ faction: 'moritani', count, fedaykinCount: 0 });
    player.reserve -= count;
    player.troops = (Number(player.troops) || 0) + count;
    state.active = Math.max(0, Math.min(state.players.length - 1, Number(pending.returnActive) || 0));
    state.moritaniSetupPending = null;
    return { ok: true, siteId, count, reserve: player.reserve };
  },
  placeIxianHiddenStronghold(state, siteId, sites) {
    const ixians = state?.players?.find((player) => player.faction === 'ixians');
    const site = sites?.find((entry) => entry.id === siteId);
    if (!state || state.phase !== 0 || state.round !== 1 || !state.stormStarted) return { ok: false, reason: 'timing' };
    if (!ixians) return { ok: false, reason: 'faction' };
    if (state.hiddenMobileStrongholdSiteId) return { ok: false, reason: 'placed' };
    if (!site || site.id === 'hidden-mobile-stronghold' || site.city) return { ok: false, reason: 'site' };
    if (!(state.armies['hidden-mobile-stronghold'] || []).some((army) => army.faction === 'ixians' && army.count > 0)) return { ok: false, reason: 'forces' };
    state.hiddenMobileStrongholdSiteId = siteId;
    state.hiddenMobileStrongholdSetupPending = false;
    return { ok: true, siteId };
  },
  moveIxianHiddenStronghold(state, path, sites, { karamaCardId = null } = {}) {
    const ixians = state?.players?.find((player) => player.faction === 'ixians');
    const marker = sites?.find((site) => site.id === 'hidden-mobile-stronghold');
    const strongholdForces = (state?.armies?.['hidden-mobile-stronghold'] || []).find((army) => army.faction === 'ixians' && army.count > 0);
    if (!state || !ixians || !marker || !strongholdForces || !state.hiddenMobileStrongholdSiteId) return { ok: false, reason: 'forces' };
    const karama = !!karamaCardId;
    const maxSteps = karama ? 2 : 3;
    if (karama) {
      const cardIndex = ixians.hand?.findIndex((card) => card.id === karamaCardId && card.id.startsWith('karama') && card.type === 'action') ?? -1;
      if (state.phase !== 5 || state.players[state.active]?.faction !== 'ixians') return { ok: false, reason: 'timing' };
      if (state.ixianStrongholdKaramaUsed) return { ok: false, reason: 'used' };
      if (cardIndex < 0) return { ok: false, reason: 'card' };
    } else if (state.phase !== 0 || state.round < 2 || state.ixianStrongholdMovedRound === state.round) {
      return { ok: false, reason: state.ixianStrongholdMovedRound === state.round ? 'used' : 'timing' };
    } else if (!karama && this.lowThresholdActive(state, 'ixians')) {
      // Ix Low Threshold: "You may not move the Hidden Mobile Stronghold."
      return { ok: false, reason: 'threshold' };
    }
    if (!Array.isArray(path) || path.length < 1 || path.length > maxSteps) return { ok: false, reason: 'path' };
    const sitesById = new Map((sites || []).map((site) => [site.id, site]));
    const visited = new Set([state.hiddenMobileStrongholdSiteId]);
    let previous = state.hiddenMobileStrongholdSiteId;
    for (const siteId of path) {
      const site = sitesById.get(siteId);
      if (!site || siteId === 'hidden-mobile-stronghold' || visited.has(siteId) || this.distance(previous, siteId) !== 1) return { ok: false, reason: 'path' };
      visited.add(siteId);
      previous = siteId;
    }
    if (sitesById.get(path.at(-1))?.city) return { ok: false, reason: 'path' };
    let spiceCollected = 0;
    for (const siteId of [state.hiddenMobileStrongholdSiteId, ...path]) {
      const site = sitesById.get(siteId);
      const available = Math.max(0, Math.trunc(Number(state.spiceOnMap?.[siteId]) || 0));
      const collected = Math.min(available, strongholdForces.count * 2);
      if (collected) {
        state.spiceOnMap[siteId] = available - collected;
        ixians.spice = (Number(ixians.spice) || 0) + collected;
        spiceCollected += collected;
      }
    }
    state.hiddenMobileStrongholdSiteId = path.at(-1);
    if (karama) {
      const cardIndex = ixians.hand.findIndex((card) => card.id === karamaCardId);
      const [card] = ixians.hand.splice(cardIndex, 1);
      (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
      state.ixianStrongholdKaramaUsed = true;
    } else state.ixianStrongholdMovedRound = state.round;
    return { ok: true, siteId: state.hiddenMobileStrongholdSiteId, path: path.slice(), spiceCollected, steps: path.length, karama };
  },
  resolveIxianStrongholdAdvisor(state, deploy) {
    const pending = state?.pendingIxianStrongholdAdvisor;
    const bene = state?.players?.find((player) => player.faction === 'bene-gesserit');
    const ixians = state?.players?.find((player) => player.faction === 'ixians');
    if (!pending || state.phase !== 5 || state.players[state.active]?.faction !== 'bene-gesserit' || !bene || !ixians
      || !ixians.shipmentUsed || !(state.armies['hidden-mobile-stronghold'] || []).some((army) => army.faction === 'ixians' && army.count > 0)
      || pending.round !== state.round || pending.siteId !== 'hidden-mobile-stronghold'
      || !state.hiddenMobileStrongholdSiteId || state.players[pending.returnActive]?.faction !== 'ixians') return { ok: false, reason: 'timing' };
    if (deploy && bene.reserve < 1) return { ok: false, reason: 'reserve' };
    if (deploy) {
      bene.reserve -= 1;
      bene.troops += 1;
      state.hiddenMobileStrongholdAdvisors = Math.max(0, Number(state.hiddenMobileStrongholdAdvisors) || 0) + 1;
    }
    state.pendingIxianStrongholdAdvisor = null;
    state.active = Math.max(0, Math.min(state.players.length - 1, Number(pending.returnActive) || 0));
    return { ok: true, deployed: !!deploy, advisors: state.hiddenMobileStrongholdAdvisors };
  },
  convertIxianStrongholdAdvisorsToFighters(state) {
    const bene = state?.players?.find((player) => player.faction === 'bene-gesserit');
    const count = Math.max(0, Math.trunc(Number(state?.hiddenMobileStrongholdAdvisors) || 0));
    if (!state || state.phase >= 5 || !bene || state.players[state.active]?.faction !== 'bene-gesserit'
      || !state.hiddenMobileStrongholdSiteId || !count) return { ok: false, reason: 'timing' };
    state.hiddenMobileStrongholdAdvisors = 0;
    const armies = state.armies['hidden-mobile-stronghold'] || (state.armies['hidden-mobile-stronghold'] = []);
    const fighters = armies.find((army) => army.faction === 'bene-gesserit');
    if (fighters) fighters.count += count;
    else armies.push({ faction: 'bene-gesserit', count, fedaykinCount: 0 });
    return { ok: true, count };
  },
  sectorFromPoint(x, y) {
    const angle = (Math.atan2(Number(y) - 50, Number(x) - 50) * 180 / Math.PI + 450) % 360;
    return Math.floor((angle + 1e-9) / 20) % 18;
  },
  stormOrderIndices(state) {
    const players = state?.players || [];
    const factions = Array.isArray(state?.stormOrder) ? state.stormOrder : [];
    const indices = factions.map((faction) => players.findIndex((player) => player.faction === faction)).filter((index) => index >= 0);
    for (let index = 0; index < players.length; index++) if (!indices.includes(index)) indices.push(index);
    return indices;
  },
  nextStormOrderIndex(state, currentIndex) {
    const order = this.stormOrderIndices(state);
    if (!order.length) return 0;
    const position = order.indexOf(currentIndex);
    return order[(position < 0 ? 0 : position + 1) % order.length];
  },
  updateStormOrder(state) {
    if (!state?.players?.length) return [];
    const seats = this.PLAYER_MARKER_SECTORS;
    const storm = ((Math.trunc(Number(state.stormSector) || 0) % 18) + 18) % 18;
    const order = state.players.map((player, index) => {
      const markerSector = Number.isInteger(player.markerSector) && player.markerSector >= 0 && player.markerSector < 18
        ? player.markerSector : seats[index % seats.length];
      return {
        faction: player.faction,
        index,
        markerSector,
        distance: (storm - markerSector + 18) % 18 || 18,
      };
    }).sort((a, b) => a.distance - b.distance || a.index - b.index);
    state.stormOrder = order.map((entry) => entry.faction);
    state.firstPlayer = order[0].index;
    return state.stormOrder.slice();
  },
  random(state, max) {
    state.rngSeed = (Math.imul(1664525, state.rngSeed >>> 0) + 1013904223) >>> 0;
    return max > 0 ? state.rngSeed % max : 0;
  },
  shuffle(cards, seed = 1) {
    let value = seed >>> 0;
    const rand = (max) => { value = (Math.imul(1664525, value) + 1013904223) >>> 0; return value % max; };
    for (let i = cards.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  },
  drawTreacheryCard(state) {
    if (!state.treacheryDeck.length && state.treacheryDiscard.length) {
      state.treacheryDeck = this.shuffle(state.treacheryDiscard.splice(0), state.rngSeed);
    }
    return state.treacheryDeck.shift() || null;
  },
  peekAuctionCard(state, faction) {
    if (state?.phase !== 3 || faction !== 'atreides' || !state.players?.some((player) => player.faction === 'atreides')) return { ok: false, reason: 'unavailable' };
    const card = state.auction?.card || null;
    return card ? { ok: true, card: { id: card.id, name: card.name, type: card.type } } : { ok: false, reason: 'empty' };
  },
  peekSpiceBlow(state, faction) {
    if (state?.phase !== 5 || faction !== 'atreides' || !state.players?.some((player) => player.faction === 'atreides')) return { ok: false, reason: 'unavailable' };
    // Caladan Low Threshold: "You may not use your Movement advantage to peek at
    // the next Spice blow."
    if (this.lowThresholdActive(state, 'atreides')) return { ok: false, reason: 'threshold' };
    const card = state.spiceDeck?.[0] || null;
    return card ? { ok: true, card: { ...card } } : { ok: false, reason: 'empty' };
  },
  beginAuction(state) {
    const eligible = state.players.map((player, index) => player.hand.length < this.handLimitFor(state, player) ? index : -1).filter((index) => index >= 0);
    const hasIxians = state.players.some((player) => player.faction === 'ixians');
    // Richese (CHOAM & Richese): "At the start of each Bidding Round, one fewer card
    // is put up for auction. You must reveal and auction one Richese Treachery Card
    // from your cache" — the cache card replaces it.
    const richese = state.players.find((player) => player.faction === 'richese');
    const liquidationDeal = !!richese && (richese.liquidationCache || []).length > 0
      && state.richeseLiquidationBlockedRound !== state.round;
    const desiredOffers = Math.max(0, eligible.length - (liquidationDeal ? 1 : 0)) + (hasIxians && eligible.length ? 1 : 0);
    const offers = [];
    if (liquidationDeal) {
      offers.push(richese.liquidationCache.shift());
    }
    for (let i = offers.length; i < desiredOffers; i++) {
      const card = this.drawTreacheryCard(state);
      if (!card) break;
      offers.push(card);
    }
    const marketManipulationPending = hasIxians && offers.length > eligible.length;
    const karamaResponders = hasIxians ? this.stormOrderIndices(state).filter((index) => {
      const player = state.players[index];
      return player.faction !== 'ixians' && (player.hand || []).some((card) =>
        (card.type === 'action' && card.id.startsWith('karama'))
        || (player.faction === 'bene-gesserit' && card.type === 'worthless'));
    }) : [];
    state.auction = {
      offers, cardIndex: 0, card: null, order: [], opener: null, currentPlayer: null,
      highestBid: 0, highestBidder: null, passed: [], completed: offers.length === 0,
      marketManipulationPending, playersToBid: eligible.length, technologyWindow: false,
      karamaResponders, karamaResponseIndex: 0, karamaWindow: karamaResponders.length > 0 && eligible.length > 0 && offers.length > 0,
      richeseLiquidation: liquidationDeal ? offers[0] : null,
      richeseLiquidationDone: liquidationDeal,
      auctionMethod: liquidationDeal ? (state.auctionMethod || null) : null,
    };
    if (!state.auction.completed && !marketManipulationPending && !state.auction.karamaWindow) this.startAuctionCard(state);
    return state.auction;
  },
  resolveIxianKaramaWindow(state, playerIndex, cardId = null) {
    const auction = state?.auction;
    if (!state || state.phase !== 3 || !auction?.karamaWindow || auction.karamaResponders?.[auction.karamaResponseIndex] !== playerIndex) return { ok: false, reason: 'turn' };
    const player = state.players[playerIndex];
    const ixians = state.players.find((entry) => entry.faction === 'ixians');
    if (!player || !ixians) return { ok: false, reason: 'faction' };
    if (cardId) {
      const index = player.hand?.findIndex((card) => card.id === cardId && (
        (card.type === 'action' && card.id.startsWith('karama'))
        || (player.faction === 'bene-gesserit' && card.type === 'worthless')
      )) ?? -1;
      if (index < 0) return { ok: false, reason: 'card' };
      if (this.interceptChoamKullWahad(state, player.faction, cardId)) return { ok: false, reason: 'kull-blocked' };
      const [card] = player.hand.splice(index, 1);
      (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
      ixians.technologyBlockedThisRound = true;
      auction.marketManipulationPending = false;
      if (auction.offers.length > auction.playersToBid) {
        const [returned] = auction.offers.splice(auction.playersToBid);
        state.treacheryDeck.push(returned);
        state.treacheryDeck = this.shuffle(state.treacheryDeck, (state.rngSeed + state.round + auction.offers.length) >>> 0);
      }
      auction.karamaWindow = false;
      auction.karamaCancelledIxianAdvantages = true;
      if (auction.offers.length) this.startAuctionCard(state);
      else auction.completed = true;
      return { ok: true, cancelled: true, player: player.faction };
    }
    auction.karamaResponseIndex += 1;
    if (auction.karamaResponseIndex >= auction.karamaResponders.length) {
      auction.karamaWindow = false;
      if (auction.offers.length && !auction.marketManipulationPending) this.startAuctionCard(state);
      else if (!auction.offers.length) auction.completed = true;
      return { ok: true, windowClosed: true };
    }
    return { ok: true, nextPlayer: state.players[auction.karamaResponders[auction.karamaResponseIndex]].faction };
  },
  chooseIxianMarketCard(state, returnCardId) {
    const auction = state?.auction;
    const ixians = state?.players?.find((player) => player.faction === 'ixians');
    if (!state || state.phase !== 3 || !auction?.marketManipulationPending || !ixians) return { ok: false, reason: 'timing' };
    const index = auction.offers.findIndex((card) => card.id === returnCardId);
    if (index < 0 || auction.offers.length <= auction.playersToBid) return { ok: false, reason: 'card' };
    const [returned] = auction.offers.splice(index, 1);
    state.treacheryDeck.push(returned);
    state.treacheryDeck = this.shuffle(state.treacheryDeck, (state.rngSeed + state.round + auction.offers.length) >>> 0);
    auction.offers = this.shuffle(auction.offers, (state.rngSeed + state.round + 1) >>> 0);
    auction.marketManipulationPending = false;
    this.startAuctionCard(state);
    return { ok: true, returned: returned.name, firstCard: auction.card?.name || null };
  },
  useIxianTechnology(state, cardId = null) {
    const auction = state?.auction;
    const ixians = state?.players?.find((player) => player.faction === 'ixians');
    if (!state || state.phase !== 3 || !auction || auction.completed || auction.highestBidder !== null || !ixians) return { ok: false, reason: 'timing' };
    if (ixians.technologyUsedThisRound) return { ok: false, reason: 'used' };
    if (auction.technologyWindow !== true) return { ok: false, reason: 'timing' };
    if (!cardId) {
      auction.technologyWindow = false;
      return { ok: true, skipped: true };
    }
    const index = ixians.hand?.findIndex((card) => card.id === cardId) ?? -1;
    if (index < 0) return { ok: false, reason: 'card' };
    const [replacement] = ixians.hand.splice(index, 1);
    ixians.hand.push(auction.card);
    auction.card = replacement;
    auction.offers[auction.cardIndex] = replacement;
    ixians.technologyUsedThisRound = true;
    auction.technologyWindow = false;
    return { ok: true, card: replacement.name, received: ixians.hand.at(-1)?.name };
  },
  startAuctionCard(state) {
    const auction = state.auction;
    if (!auction || auction.cardIndex >= auction.offers.length) {
      if (auction) { auction.completed = true; auction.currentPlayer = null; auction.card = null; }
      return;
    }
    const eligible = state.players.map((player, index) => player.hand.length < this.handLimitFor(state, player) ? index : -1).filter((index) => index >= 0);
    if (!eligible.length) { auction.completed = true; auction.currentPlayer = null; return; }
    const stormOrder = this.stormOrderIndices(state);
    const start = Math.max(0, Math.min(state.players.length - 1, auction.nextStarter ?? state.firstPlayer ?? stormOrder[0] ?? 0));
    const startPosition = Math.max(0, stormOrder.indexOf(start));
    const orderedPlayers = stormOrder.slice(startPosition).concat(stormOrder.slice(0, startPosition));
    const order = orderedPlayers.filter((index) => eligible.includes(index));
    // Richese deal to CHOAM: the round may be played as a Once Around or Silent
    // auction instead of the normal ascending bidding.
    const method = ['once-around', 'silent'].includes(auction.auctionMethod) ? auction.auctionMethod : null;
    if (method === 'once-around' && auction.auctionDirection === 'clockwise') order.reverse();
    auction.order = order;
    auction.opener = order[0];
    auction.currentPlayer = method === 'silent' ? null : order[0];
    auction.card = auction.offers[auction.cardIndex];
    auction.highestBid = 0;
    auction.highestBidder = null;
    auction.passed = [];
    auction.atreidesLookedAtCurrentCard = false;
    auction.technologyWindow = !!state.players.find((player) => player.faction === 'ixians' && player.hand?.length && !player.technologyUsedThisRound && !player.technologyBlockedThisRound);
  },
  auctionNext(state, fromIndex) {
    const auction = state.auction;
    const candidates = auction.order.filter((index) => !auction.passed.includes(index) && index !== auction.highestBidder);
    if (!candidates.length) return this.settleAuctionCard(state);
    const position = auction.order.indexOf(fromIndex);
    auction.currentPlayer = candidates.find((index) => auction.order.indexOf(index) > position) ?? candidates[0];
    return { ok: true, currentPlayer: auction.currentPlayer };
  },
  bidAuction(state, playerIndex, bid) {
    const auction = state.auction;
    const player = state.players[playerIndex];
    const amount = Math.trunc(Number(bid));
    if (!auction || auction.completed || !auction.card || auction.currentPlayer !== playerIndex || !player) return { ok: false, reason: 'turn' };
    if (auction.auctionMethod === 'silent') return { ok: false, reason: 'silent' };
    if (!Number.isFinite(amount) || amount < 1 || amount <= auction.highestBid) return { ok: false, reason: 'raise' };
    if (amount > player.spice) return { ok: false, reason: 'spice' };
    auction.highestBid = amount;
    auction.highestBidder = playerIndex;
    return this.auctionNext(state, playerIndex);
  },
  passAuction(state, playerIndex) {
    const auction = state.auction;
    if (!auction || auction.completed || !auction.card || auction.currentPlayer !== playerIndex) return { ok: false, reason: 'turn' };
    if (auction.auctionMethod === 'silent') return { ok: false, reason: 'silent' };
    if (!auction.passed.includes(playerIndex)) auction.passed.push(playerIndex);
    return this.auctionNext(state, playerIndex);
  },
  settleAuctionCard(state) {
    const auction = state.auction;
    if (auction.highestBidder === null) {
      // Unsold cards return to the bottom of the deck; a Liquidation card returns
      // to the Richese cache and a Black Market card to the Richese hand.
      const unsold = auction.offers.slice(auction.cardIndex);
      const retour = [];
      for (const card of unsold) {
        if (auction.richeseLiquidation && card.id === auction.richeseLiquidation.id) {
          const richese = state.players.find((player) => player.faction === 'richese');
          if (richese) (richese.liquidationCache ||= []).push(card);
          else retour.push(card);
          auction.richeseLiquidation = null;
        } else if (auction.richeseBlackMarketCard && card.id === auction.richeseBlackMarketCard.id) {
          const richese = state.players.find((player) => player.faction === 'richese');
          if (richese) richese.hand.push(card);
          else retour.push(card);
          auction.richeseBlackMarketCard = null;
          auction.richeseBlackMarketRevealBlocked = false;
        } else retour.push(card);
      }
      state.treacheryDeck.unshift(...retour);
      auction.completed = true;
      auction.currentPlayer = null;
      auction.card = null;
      return { ok: true, ended: true, noSale: true };
    }
    const bidder = state.players[auction.highestBidder];
    const card = auction.card;
    const bid = auction.highestBid;
    const handBefore = bidder.hand.length;
    bidder.spice -= bid;
    const emperor = state.players.find((player) => player.faction === 'emperor');
    const richese = state.players.find((player) => player.faction === 'richese');
    const isLiquidation = !!(auction.richeseLiquidation && card.id === auction.richeseLiquidation.id);
    const isBlackMarket = !!(auction.richeseBlackMarketCard && card.id === auction.richeseBlackMarketCard.id);
    // CHOAM & Richese: Liquidation — "Richese gain the payment for the card when
    // somebody else wins the bid." Black Market — Richese take half of the payment,
    // rounded up, when somebody else wins. Otherwise the Emperor's Majority Share
    // collects the whole payment (in addition to the Black Market cut).
    let richeseShare = 0;
    if (richese && richese !== bidder && isLiquidation) richeseShare = bid;
    else if (richese && richese !== bidder && isBlackMarket) richeseShare = Math.ceil(bid / 2);
    if (richeseShare) richese.spice += richeseShare;
    // Kaitain Low Threshold / Occupied: the Emperor keeps half of Treachery Card
    // payments, rounded up, and the occupier collects the rest, rounded down.
    const remainder = bid - richeseShare;
    const kaitainOccupier = this.homeworldOccupier(state, 'emperor');
    const kaitainSplit = kaitainOccupier || this.lowThresholdActive(state, 'emperor');
    if (emperor && emperor !== bidder && emperor !== richese) {
      if (remainder && kaitainSplit) {
        const emperorPart = Math.ceil(remainder / 2);
        const rest = remainder - emperorPart;
        emperor.spice += emperorPart;
        const occupier = kaitainOccupier ? state.players.find((entry) => entry.faction === kaitainOccupier) : null;
        if (rest && occupier) occupier.spice += rest;
        else state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) + rest);
      } else emperor.spice += remainder;
    } else state.spiceBank = Math.max(0, (state.spiceBank || 0) + remainder);
    bidder.hand.push(card);
    if (isLiquidation) {
      auction.richeseLiquidation = null;
      auction.richeseLiquidationDone = true;
    }
    if (isBlackMarket) {
      // The winner of a Black Market offer receives both cards.
      const hidden = auction.richeseBlackMarketCard;
      auction.richeseBlackMarketCard = null;
      auction.richeseBlackMarketRevealBlocked = false;
      if (hidden && hidden.id !== card.id) bidder.hand.push(hidden);
    }
    // Harkonnen High Threshold / Giedi Prime Occupied: the extra free Treachery
    // Card (if the hand is not full) may go to the occupier or their ally instead.
    const harkonnenOccupier = bidder.faction === 'harkonnen' ? this.homeworldOccupier(state, 'harkonnen') : null;
    const bonusRecipient = harkonnenOccupier
      ? state.players.find((entry) => entry.faction === harkonnenOccupier || (entry.faction !== 'harkonnen' && this.allied(entry.faction, harkonnenOccupier, state.alliances)))
      : null;
    const recipientHand = bonusRecipient && bonusRecipient.hand.length < this.handLimitFor(state, bonusRecipient) ? bonusRecipient : null;
    if (bidder.faction === 'harkonnen' && handBefore < 7 && bidder.hand.length < this.handLimitFor(state, bidder)) {
      const bonus = this.drawTreacheryCard(state);
      const holder = recipientHand || bidder;
      if (bonus) holder.hand.push(bonus);
    }
    const result = {
      ok: true, ended: false, winner: bidder.faction, card: card.name, bid,
      handSize: bidder.hand.length, liquidation: isLiquidation, blackMarket: isBlackMarket,
      richeseShare, emperorShare: emperor && emperor !== bidder && emperor !== richese ? remainder : 0,
    };
    auction.cardIndex += 1;
    auction.nextStarter = this.nextStormOrderIndex(state, auction.opener);
    this.startAuctionCard(state);
    return result;
  },
  battleEncounters(state, sites) {
    const encounters = [];
    for (const site of sites) {
      if (site.id === 'polar-sink' || site.terrain === 'polar' || site.sector === state.stormSector) continue;
      let factions = [...new Set((state.armies[site.id] || []).filter((army) => army.count > 0).map((army) => army.faction))];
      // A lone face-down No-Field token still counts as one force in the territory.
      if (this.noFieldTokenAt(state, site.id) && !factions.includes('richese')) factions.push('richese');
      const ecazAlliance = (state.alliances || []).find((alliance) => {
        const members = Array.isArray(alliance) ? alliance : alliance.members || [];
        return members.includes('ecaz');
      });
      const ecazMembers = Array.isArray(ecazAlliance) ? ecazAlliance : ecazAlliance?.members || [];
      const ecazAlly = ecazMembers.find((id) => id !== 'ecaz');
      const ecazSupport = factions.includes('ecaz') && ecazAlly && factions.includes(ecazAlly)
        ? { ecazSupportFaction: 'ecaz', ecazSideFaction: ecazAlly } : {};
      if (ecazSupport.ecazSideFaction) factions = factions.filter((id) => id !== 'ecaz');
      const hasOpponents = factions.some((faction, index) => factions.slice(index + 1).some((other) => !this.allied(faction, other, state.alliances)));
      if (hasOpponents) encounters.push({ siteId: site.id, factions, ...ecazSupport });
    }
    return encounters;
  },
  startBattlePhase(state, sites, firstPlayer = 0) {
    state.usedLeaders = [];
    const stormOrder = this.stormOrderIndices(state);
    const pivot = Math.max(0, Math.min(state.players.length - 1, Math.trunc(firstPlayer) || 0));
    const pivotPosition = Math.max(0, stormOrder.indexOf(pivot));
    const turnOrder = stormOrder.slice(pivotPosition).concat(stormOrder.slice(0, pivotPosition))
      .map((index) => state.players[index]?.faction).filter(Boolean);
    const encounters = this.battleEncounters(state, sites).map((encounter) => ({
      siteId: encounter.siteId,
      remaining: encounter.factions.slice().sort((a, b) => turnOrder.indexOf(a) - turnOrder.indexOf(b)),
      champion: null,
      plans: {},
      ...(encounter.ecazSupportFaction ? { ecazSupportFaction: encounter.ecazSupportFaction, ecazSideFaction: encounter.ecazSideFaction } : {}),
    }));
      const rank = (faction) => turnOrder.indexOf(faction);
      for (const encounter of encounters) {
        if (encounter.siteId === 'hidden-mobile-stronghold' && encounter.remaining.includes('ixians')) {
          encounter.ixianStrongholdAdvantage = null;
        }
      }
      encounters.sort((a, b) => rank(a.remaining[0]) - rank(b.remaining[0]));
    state.battleState = { encounters, index: 0, completed: encounters.length === 0, lastResult: null, pendingCapture: null, pendingAudit: null, pendingFaceDancer: null, pendingMoritaniKarama: null, ixianCunningChosen: false, ixianCunningActive: false };
    const moritaniStrongholdBattles = encounters.filter((encounter) => {
      const site = sites.find((entry) => entry.id === encounter.siteId);
      return site?.city && encounter.remaining.includes('moritani') && !encounter.remaining.includes('ecaz') && encounter.ecazSupportFaction !== 'ecaz';
    }).length;
    if (moritaniStrongholdBattles >= 2 && !this.dukeVidalUnavailable(state, 'moritani') && state.dukeVidalOwner !== 'moritani') {
      this.transferDukeVidal(state, 'moritani');
    }
    return this.currentBattle(state);
  },
  currentBattle(state) {
    const battles = state.battleState?.encounters || [];
    while (state.battleState && state.battleState.index < battles.length) {
      const battle = battles[state.battleState.index];
      if (battle.remaining.length < 2) { state.battleState.index++; continue; }
      let aggressor = battle.champion && battle.remaining.includes(battle.champion)
        && battle.remaining.some((faction) => faction !== battle.champion && !this.allied(battle.champion, faction, state.alliances))
        ? battle.champion : null;
      if (!aggressor) aggressor = battle.remaining.find((faction, index) => battle.remaining.slice(index + 1).some((other) => !this.allied(faction, other, state.alliances)));
      const defenderChoices = aggressor
        ? battle.remaining.filter((faction) => faction !== aggressor && !this.allied(aggressor, faction, state.alliances)) : [];
      const savedDefender = aggressor ? battle.defenderChoices?.[aggressor] : null;
      const defender = savedDefender && defenderChoices.includes(savedDefender) ? savedDefender : defenderChoices[0];
      if (aggressor && defender) {
        const encounter = state.battleState.encounters[state.battleState.index];
        const planned = Object.keys(battle.plans || {});
        const hasIxianAdvantageSource = ['arrakeen', 'carthag', 'habbanya-erg', 'sietch-tabr', 'tueks-sietch']
          .some((siteId) => this.ixianControlsStronghold(state, siteId));
        const needsIxianCunningChoice = encounter.remaining.includes('ixians')
          && !planned.includes('ixians')
          && !state.battleState.ixianCunningChosen
          && battles.some((battleEntry) => (battleEntry.remaining || []).includes('ixians')
            && (Number((state.armies[battleEntry.siteId] || []).find((army) => army.faction === 'ixians')?.suboidCount) || 0) > 0);
        const needsIxianAdvantageChoice = encounter.siteId === 'hidden-mobile-stronghold'
          && encounter.remaining.includes('ixians') && hasIxianAdvantageSource && !encounter.ixianStrongholdAdvantage;
        const needsDefenderChoice = defenderChoices.length > 1 && !savedDefender;
        const pair = [aggressor, defender];
        const beneGesseritAllyCanVoice = pair.some((participant) => this.allied('bene-gesserit', participant, state.alliances));
        const pendingResponse = battle.pendingAdvantageResponse;
        const pendingFaction = pendingResponse && !pendingResponse.resolved ? pendingResponse.faction
          : needsIxianCunningChoice ? 'ixians'
          : needsIxianAdvantageChoice ? 'ixians'
          : needsDefenderChoice ? aggressor
          : planned.includes(aggressor) ? defender
          : planned.includes(defender) ? aggressor
          : pair.includes('bene-gesserit') ? 'bene-gesserit'
          : beneGesseritAllyCanVoice && !battle.voiceDirective ? 'bene-gesserit'
          : aggressor === 'atreides' ? defender : aggressor;
        return { siteId: battle.siteId, aggressor, defender, pendingFaction,
          ...(battle.ecazSupportFaction ? { ecazSupportFaction: battle.ecazSupportFaction, ecazSideFaction: battle.ecazSideFaction } : {}),
          ...(needsDefenderChoice ? { needsDefenderChoice: true, defenderChoices } : {}),
          ...(needsIxianCunningChoice ? { needsIxianCunningChoice: true } : {}),
          ...(needsIxianAdvantageChoice ? { needsIxianAdvantageChoice: true } : {}),
          ...(encounter.ixianStrongholdAdvantage ? { ixianStrongholdAdvantage: encounter.ixianStrongholdAdvantage } : {}) };
      }
      state.battleState.index++;
    }
    if (state.battleState) state.battleState.completed = true;
    return null;
  },
  chooseIxianCunning(state, useCunning) {
    const current = this.currentBattle(state);
    if (!current?.needsIxianCunningChoice || current.pendingFaction !== 'ixians' || typeof useCunning !== 'boolean') return { ok: false, reason: 'turn' };
    state.battleState.ixianCunningChosen = true;
    state.battleState.ixianCunningActive = useCunning;
    return { ok: true, active: useCunning };
  },
  chooseBattleOpponent(state, faction, opponentFaction) {
    const current = this.currentBattle(state);
    if (!current?.needsDefenderChoice || current.aggressor !== faction) return { ok: false, reason: 'turn' };
    if (!current.defenderChoices.includes(opponentFaction)) return { ok: false, reason: 'opponent' };
    const encounter = state.battleState.encounters[state.battleState.index];
    encounter.defenderChoices ||= {};
    encounter.defenderChoices[faction] = opponentFaction;
    return { ok: true, aggressor: faction, defender: opponentFaction };
  },
  ixianControlsStronghold(state, siteId) {
    const occupants = (state?.armies?.[siteId] || []).filter((army) => Number(army.count) > 0);
    const alliedOccupant = (army) => army.faction === 'ixians' || this.allied('ixians', army.faction, state.alliances);
    return occupants.some(alliedOccupant) && occupants.every(alliedOccupant);
  },
  chooseIxianStrongholdAdvantage(state, siteId, sites) {
    const current = this.currentBattle(state);
    if (!current?.needsIxianAdvantageChoice || current.pendingFaction !== 'ixians') return { ok: false, reason: 'turn' };
    const source = sites?.find((site) => site.id === siteId && site.city && site.id !== 'hidden-mobile-stronghold');
    if (!source || !['arrakeen', 'carthag', 'habbanya-erg', 'sietch-tabr', 'tueks-sietch'].includes(siteId)) return { ok: false, reason: 'site' };
    if (!this.ixianControlsStronghold(state, siteId)) return { ok: false, reason: 'control' };
    state.battleState.encounters[state.battleState.index].ixianStrongholdAdvantage = siteId;
    return { ok: true, siteId };
  },
  leaderUsedElsewhere(state, leaderId, siteId) {
    return (state.usedLeaders || []).some((entry) => typeof entry === 'string'
      ? entry === leaderId
      : entry.leaderId === leaderId && entry.siteId !== siteId);
  },
  useBeneGesseritVoice(state, faction, element, mode, targetFaction = null) {
    if (faction !== 'bene-gesserit' || !['weapon', 'defense', 'cheap-hero'].includes(element) || !['play', 'avoid'].includes(mode)) return { ok: false, reason: 'invalid' };
    const current = this.currentBattle(state);
    if (!current) return { ok: false, reason: 'turn' };
    const pair = [current.aggressor, current.defender];
    const isCombatant = pair.includes(faction);
    const allyFaction = targetFaction || (!isCombatant ? pair.find((participant) => this.allied(faction, participant, state.alliances)) : null);
    if (!isCombatant && (!allyFaction || !pair.includes(allyFaction) || !this.allied(faction, allyFaction, state.alliances))) return { ok: false, reason: 'ally' };
    const opponent = isCombatant ? pair.find((participant) => participant !== faction) : pair.find((participant) => participant !== allyFaction);
    const encounter = state.battleState.encounters[state.battleState.index];
    if (encounter.voiceDirective) return { ok: false, reason: 'used' };
    if (encounter.plans?.[opponent]) return { ok: false, reason: 'plan' };
    const opponentPlayer = state.players.find((player) => player.faction === opponent);
    const cardType = element === 'cheap-hero' ? 'cheap-hero' : element;
    const enforce = (opponentPlayer?.hand || []).some((card) => card.type === cardType);
    encounter.voiceDirective = { faction, allyFaction, opponent, element, mode, enforce };
    if (enforce) encounter.pendingAdvantageResponse = { kind: 'voice', faction: opponent, usedBy: faction, resolved: false };
    return { ok: true, ...encounter.voiceDirective };
  },
  skipBeneGesseritVoice(state, faction) {
    if (faction !== 'bene-gesserit') return { ok: false, reason: 'invalid' };
    const current = this.currentBattle(state);
    if (!current) return { ok: false, reason: 'turn' };
    const pair = [current.aggressor, current.defender];
    const isCombatant = pair.includes(faction);
    const allyFaction = !isCombatant ? pair.find((participant) => this.allied(faction, participant, state.alliances)) : null;
    if (!isCombatant && !allyFaction) return { ok: false, reason: 'ally' };
    const opponent = isCombatant ? pair.find((participant) => participant !== faction) : pair.find((participant) => participant !== allyFaction);
    const encounter = state.battleState.encounters[state.battleState.index];
    if (encounter.voiceDirective) return { ok: false, reason: 'used' };
    if (encounter.plans?.[opponent]) return { ok: false, reason: 'plan' };
    encounter.voiceDirective = { faction, allyFaction, opponent, skipped: true, enforce: false };
    return { ok: true, skipped: true };
  },
  useAtreidesPrescience(state, faction, element) {
    if (faction !== 'atreides' || !['leader', 'weapon', 'defense', 'dial'].includes(element)) return { ok: false, reason: 'invalid' };
    const current = this.currentBattle(state);
    if (!current || ![current.aggressor, current.defender].includes(faction)) return { ok: false, reason: 'turn' };
    const encounter = state.battleState.encounters[state.battleState.index];
    if (encounter.prescienceUsedBy) return { ok: false, reason: 'used' };
    const opponent = faction === current.aggressor ? current.defender : current.aggressor;
    const plan = encounter.plans?.[opponent];
    if (!plan) return { ok: false, reason: 'plan' };
    // Richese No-Field hides the wheel and the spice strength even from Prescience.
    if (element === 'dial' && this.noFieldTokenAt(state, current.siteId)) {
      return { ok: false, reason: 'no-field' };
    }
    let value = null;
    if (element === 'dial') value = Number(plan.dial) || 0;
    const opponentSpiceRate = opponent !== 'emperor' && this.allied(opponent, 'emperor', state.alliances) ? 1 : 2;
    const revealedSpiceStrength = element === 'dial'
      ? opponent === 'fremen'
        ? Math.floor(((Number(plan.dial) || 0) + (Number(plan.fedaykinDial) || 0) * 2) / 2)
        : Number(plan.spiceStrength) || 0
      : undefined;
    const revealedSpicePaid = element === 'dial'
      ? (Number(plan.spicePaid) || (Number(plan.spiceStrength) || 0) * opponentSpiceRate) : undefined;
    if (element === 'leader') {
      if (plan.leaderId) {
        const leader = state.players.find((player) => player.faction === opponent)?.leaders?.find((entry) => entry.id === plan.leaderId);
        value = leader ? { kind: 'leader', id: leader.id, name: leader.name } : null;
      } else if (plan.cheapHeroCardId) {
        const hero = state.players.find((player) => player.faction === opponent)?.hand?.find((card) => card.id === plan.cheapHeroCardId);
        value = hero ? { kind: 'hero', id: hero.id, name: hero.name } : null;
      }
    }
    if (element === 'weapon' || element === 'defense') {
      const cardId = element === 'weapon' ? plan.weaponCardId : plan.defenseCardId;
      const card = state.players.find((player) => player.faction === opponent)?.hand?.find((entry) => entry.id === cardId);
      value = card ? { kind: 'card', id: card.id, name: card.name } : null;
    }
    encounter.prescienceUsedBy = faction;
    encounter.prescienceReveal = { faction, opponent, element, value, ...(element === 'dial' ? { spicePaid: revealedSpicePaid, spiceStrength: revealedSpiceStrength } : {}) };
    encounter.pendingAdvantageResponse = { kind: 'prescience', faction: opponent, usedBy: faction, resolved: false };
    return { ok: true, ...encounter.prescienceReveal };
  },
  // Atreides alliance: Prescience may be used for an ally's battle as well.
  useAtreidesAllyPrescience(state, allyFaction, element) {
    if (!['leader', 'weapon', 'defense', 'dial'].includes(element)) return { ok: false, reason: 'invalid' };
    const atreides = state?.players?.find((entry) => entry.faction === 'atreides');
    if (!atreides || !allyFaction || allyFaction === 'atreides') return { ok: false, reason: 'faction' };
    if (!this.allied('atreides', allyFaction, state.alliances)) return { ok: false, reason: 'alliance' };
    const current = this.currentBattle(state);
    if (!current || ![current.aggressor, current.defender].includes(allyFaction)) return { ok: false, reason: 'turn' };
    const encounter = state.battleState.encounters[state.battleState.index];
    if (encounter.allyPrescienceUsedBy) return { ok: false, reason: 'used' };
    const opponent = allyFaction === current.aggressor ? current.defender : current.aggressor;
    const plan = encounter.plans?.[opponent];
    if (!plan) return { ok: false, reason: 'plan' };
    if (element === 'dial' && this.noFieldTokenAt(state, current.siteId)) return { ok: false, reason: 'no-field' };
    let value = null;
    if (element === 'dial') value = Number(plan.dial) || 0;
    if (element === 'leader') {
      if (plan.leaderId) {
        const leader = state.players.find((player) => player.faction === opponent)?.leaders?.find((entry) => entry.id === plan.leaderId);
        value = leader ? { kind: 'leader', id: leader.id, name: leader.name } : null;
      } else if (plan.cheapHeroCardId) {
        const hero = state.players.find((player) => player.faction === opponent)?.hand?.find((card) => card.id === plan.cheapHeroCardId);
        value = hero ? { kind: 'hero', id: hero.id, name: hero.name } : null;
      }
    }
    if (element === 'weapon' || element === 'defense') {
      const cardId = element === 'weapon' ? plan.weaponCardId : plan.defenseCardId;
      const card = state.players.find((player) => player.faction === opponent)?.hand?.find((entry) => entry.id === cardId);
      value = card ? { kind: 'card', id: card.id, name: card.name } : null;
    }
    encounter.allyPrescienceUsedBy = 'atreides';
    encounter.allyPrescienceReveal = { faction: 'atreides', forAlly: allyFaction, opponent, element, value };
    encounter.pendingAdvantageResponse = { kind: 'prescience', faction: opponent, usedBy: 'atreides', resolved: false, forAlly: allyFaction };
    return { ok: true, ...encounter.allyPrescienceReveal };
  },
  skipAtreidesPrescience(state, faction) {
    if (faction !== 'atreides') return { ok: false, reason: 'invalid' };
    const current = this.currentBattle(state);
    if (!current || ![current.aggressor, current.defender].includes(faction)) return { ok: false, reason: 'turn' };
    const encounter = state.battleState.encounters[state.battleState.index];
    if (encounter.prescienceUsedBy) return { ok: false, reason: 'used' };
    const opponent = faction === current.aggressor ? current.defender : current.aggressor;
    if (!encounter.plans?.[opponent]) return { ok: false, reason: 'plan' };
    encounter.prescienceUsedBy = faction;
    encounter.prescienceReveal = null;
    return { ok: true, skipped: true };
  },
  // Ecaz once-per-game Karama: add the leader-disc difference to the battle total after
  // the plans are revealed, even if either leader is killed.
  playEcazKaramaDiscDifference(state, faction = 'ecaz') {
    const current = this.currentBattle(state);
    if (!current) return { ok: false, reason: 'battle' };
    const encounter = state.battleState.encounters[state.battleState.index];
    if (!encounter?.plans?.[current.aggressor] || !encounter?.plans?.[current.defender]) return { ok: false, reason: 'plans' };
    const player = state.players.find((entry) => entry.faction === faction);
    if (!player || player.ecazDiscKaramaUsed) return { ok: false, reason: player ? 'used' : 'faction' };
    const opponentFaction = current.aggressor === faction ? current.defender : current.aggressor;
    const planOf = (id) => {
      const entry = encounter.plans[id];
      const owner = state.players.find((item) => item.faction === id);
      const leader = entry?.leaderId ? owner?.leaders?.find((item) => item.id === entry.leaderId) : null;
      return { dial: Number(entry?.dial) || 0, leader: leader ? Number(leader.strength) || 0 : 0 };
    };
    const mine = planOf(faction);
    const theirs = planOf(opponentFaction);
    const diff = (mine.leader - theirs.leader) + (mine.dial - theirs.dial);
    encounter.ecazKaramaBonus = { faction, opponent: opponentFaction, diff };
    player.ecazDiscKaramaUsed = true;
    return { ok: true, faction, opponent: opponentFaction, diff };
  },
  // Karama: cancel the Fremen Battle Edge for the current battle.
  cancelFremenBattleEdge(state, faction = 'fremen') {
    if (!state || !state.players?.some((player) => player.faction === faction)) return { ok: false, reason: 'faction' };
    const current = this.currentBattle(state);
    if (!current) return { ok: false, reason: 'battle' };
    state.battleState.fremenEdgeCancelledFactions = [...new Set([...(state.battleState.fremenEdgeCancelledFactions || []), faction])];
    return { ok: true, faction, siteId: current.siteId };
  },
  playAtreidesGoldenPath(state, cardId, targetFaction) {
    if (!state || state.phase !== 6) return { ok: false, reason: 'phase' };
    const atreides = state.players?.find((entry) => entry.faction === 'atreides');
    if (!atreides || atreides.goldenPathUsed) return { ok: false, reason: atreides ? 'used' : 'faction' };
    const cardIndex = atreides.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('karama') && card.type === 'action') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const current = this.currentBattle(state);
    if (!current) return { ok: false, reason: 'battle' };
    const encounter = state.battleState.encounters[state.battleState.index];
    const plan = encounter.plans?.[targetFaction];
    if (!plan) return { ok: false, reason: 'plan' };
    if (this.interceptChoamKullWahad(state, 'atreides', cardId)) return { ok: false, reason: 'kull-blocked' };
    const player = state.players.find((entry) => entry.faction === targetFaction);
    const getCard = (id) => id ? player?.hand?.find((card) => card.id === id)?.name || id : null;
    const revealed = {
      faction: targetFaction,
      leader: plan.leaderId ? player?.leaders?.find((leader) => leader.id === plan.leaderId)?.name || plan.leaderId : plan.cheapHeroCardId ? getCard(plan.cheapHeroCardId) : null,
      dial: Number(plan.dial) || 0,
      spiceStrength: Number(plan.spiceStrength) || 0,
      weapon: getCard(plan.weaponCardId),
      defense: getCard(plan.defenseCardId),
    };
    const [card] = atreides.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    atreides.goldenPathUsed = true;
    return { ok: true, revealed };
  },
  playKaramaCancelBattle(state, faction, cardId) {
    const current = this.currentBattle(state);
    if (!current) return { ok: false, reason: 'battle' };
    const encounter = state.battleState.encounters[state.battleState.index];
    const response = encounter.pendingAdvantageResponse;
    if (!response || response.resolved || response.faction !== faction) return { ok: false, reason: 'no-advantage' };
    const prescience = response.kind === 'prescience' && encounter.prescienceReveal?.opponent === faction;
    const voice = response.kind === 'voice' && encounter.voiceDirective?.opponent === faction && encounter.voiceDirective.enforce;
    if (!prescience && !voice) return { ok: false, reason: 'no-advantage' };
    const player = state.players?.find((entry) => entry.faction === faction);
    const cardIndex = player?.hand?.findIndex((card) => card.id === cardId && (
      (card.type === 'action' && card.id.startsWith('karama'))
      || (faction === 'bene-gesserit' && card.type === 'worthless')
    )) ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    if (this.interceptChoamKullWahad(state, faction, cardId)) return { ok: false, reason: 'kull-blocked' };
    const [card] = player.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    const canceled = [];
    if (prescience) { encounter.prescienceReveal = null; canceled.push('prescience'); }
    if (voice) { encounter.voiceDirective = { ...encounter.voiceDirective, skipped: true, enforce: false, canceled: true }; canceled.push('voice'); }
    encounter.pendingAdvantageResponse = null;
    return { ok: true, canceled, card: card.name };
  },
  passBattleAdvantageResponse(state, faction) {
    const current = this.currentBattle(state);
    const encounter = current && state.battleState.encounters[state.battleState.index];
    const response = encounter?.pendingAdvantageResponse;
    if (!response || response.resolved || response.faction !== faction) return { ok: false, reason: 'turn' };
    response.resolved = true;
    return { ok: true, kind: response.kind, usedBy: response.usedBy };
  },
  submitBattlePlan(state, faction, plan, sites) {
    if (state.pendingMoritaniExecution) return { ok: false, reason: 'moritani-execution' };
    if (state.pendingMoritaniAllyKeep) return { ok: false, reason: 'moritani-ally-keep' };
    if (state.battleState?.pendingMoritaniKarama) return { ok: false, reason: 'moritani-karama' };
    if (state.battleState?.pendingCapture) return { ok: false, reason: 'capture-choice' };
    if (state.battleState?.pendingFaceDancer) return { ok: false, reason: 'face-dancer-choice' };
    if (state.battleState?.pendingAudit) return { ok: false, reason: 'audit-choice' };
    const current = this.currentBattle(state);
    if (!current || current.needsDefenderChoice || ![current.aggressor, current.defender].includes(faction) || current.pendingFaction !== faction) return { ok: false, reason: current?.needsDefenderChoice ? 'opponent-choice' : 'turn' };
    const encounter = state.battleState.encounters[state.battleState.index];
    if (encounter.plans[faction]) return { ok: false, reason: 'submitted' };
    const voice = encounter.voiceDirective;
    if (voice?.enforce && voice.opponent === faction) {
      const usesElement = voice.element === 'weapon' ? !!plan.weaponCardId
        : voice.element === 'defense' ? !!plan.defenseCardId
        : !!plan.cheapHeroCardId;
      if (voice.mode === 'play' && !usesElement) return { ok: false, reason: 'voice-play', element: voice.element };
      if (voice.mode === 'avoid' && usesElement) return { ok: false, reason: 'voice-avoid', element: voice.element };
    }
    const opponent = faction === current.aggressor ? current.defender : current.aggressor;
    const trial = JSON.parse(JSON.stringify(state));
    const trialBattle = trial.battleState.encounters[trial.battleState.index];
    const trialPlayer = trial.players.find((entry) => entry.faction === opponent);
    const trialLeader = [...(trialPlayer.leaders || []), ...(trial.capturedLeaders || []).filter((entry) => entry.ownerFaction === opponent)]
      .find((entry) => !this.leaderUsedElsewhere(trial, entry.id, current.siteId) && !(trial.leadersInTanks || []).some((dead) => dead.leaderId === entry.id));
    const trialPlan = encounter.plans[opponent] || { dial: 0, ...(trialLeader ? { leaderId: trialLeader.id } : {}) };
    const validationPlans = { ...encounter.plans, [faction]: plan, [opponent]: trialPlan };
    const ecazSupportOptions = current.ecazSupportFaction && [current.aggressor, current.defender].includes(current.ecazSideFaction)
      ? { ecazSupportFaction: current.ecazSupportFaction, ecazSideFaction: current.ecazSideFaction } : {};
    const validation = this.resolveBattle(trial, current.siteId, current.aggressor, current.defender, validationPlans, {
      sites, ...ecazSupportOptions, ixianStrongholdAdvantage: encounter.ixianStrongholdAdvantage,
    });
    if (!validation.ok) return validation;
    encounter.plans[faction] = plan;
    if (!encounter.plans[opponent]) return { ok: true, waiting: true, nextFaction: opponent, siteId: current.siteId };
    const moritani = state.players.find((entry) => entry.faction === 'moritani');
    const moritaniCard = moritani?.hand?.find((card) => card.type === 'action' && card.id.startsWith('karama'));
    if ([current.aggressor, current.defender].includes('moritani') && moritani && !moritani.moritaniKaramaUsed && moritaniCard) {
      state.battleState.pendingMoritaniKarama = { cardId: moritaniCard.id, opponent: current.aggressor === 'moritani' ? current.defender : current.aggressor, returnActive: Number.isInteger(state.active) ? state.active : 0 };
      state.active = Math.max(0, state.players.findIndex((entry) => entry.faction === 'moritani'));
      return { ok: true, waiting: true, moritaniKarama: true, siteId: current.siteId };
    }
    return this.finishSubmittedBattle(state, current, sites);
  },
  finishSubmittedBattle(state, current, sites, options = {}) {
    const encounter = state.battleState.encounters[state.battleState.index];
    const ecazSupportOptions = encounter.ecazSupportFaction && [current.aggressor, current.defender].includes(encounter.ecazSideFaction)
      ? { ecazSupportFaction: encounter.ecazSupportFaction, ecazSideFaction: encounter.ecazSideFaction } : {};
    const result = this.resolveBattle(state, current.siteId, current.aggressor, current.defender, encounter.plans, {
      sites, ...options, ...ecazSupportOptions, ixianStrongholdAdvantage: encounter.ixianStrongholdAdvantage,
    });
    if (!result.ok) return result;
    state.battleState.lastResult = result;
    this.settleDukeVidalBattle(state, encounter.plans, result);
    this.prepareMoritaniExecution(state, result, encounter.plans, current.siteId);
    this.prepareMoritaniAllyKeep(state, result);
    this.prepareChoamAudit(state, result, encounter.plans, current.siteId);
    this.prepareHarkonnenCapture(state, current.siteId, result);
    this.prepareTleilaxuFaceDancer(state, current.siteId, result);
    encounter.plans = {};
    encounter.defenderChoices = {};
    encounter.prescienceUsedBy = null;
    encounter.prescienceReveal = null;
    encounter.voiceDirective = null;
    encounter.pendingAdvantageResponse = null;
    if (result.explosion) {
      const destroyedAmbassadors = this.removeEcazAmbassadorsFromSite(state, current.siteId);
      if (destroyedAmbassadors.length) result.destroyedAmbassadors = destroyedAmbassadors;
      encounter.remaining = [];
      encounter.champion = null;
    } else if (result.doubleTraitor) {
      encounter.remaining = encounter.remaining.filter((entry) => entry !== current.aggressor && entry !== current.defender);
      encounter.champion = null;
    } else {
      encounter.remaining = encounter.remaining.filter((entry) => entry !== result.loser);
      const winnerArmy = (state.armies[current.siteId] || []).find((army) => army.faction === result.winner);
      if (winnerArmy?.count > 0) encounter.champion = result.winner;
      else {
        encounter.remaining = encounter.remaining.filter((entry) => entry !== result.winner);
        encounter.champion = null;
      }
    }
    if (encounter.remaining.length < 2 || !encounter.remaining.some((faction, index) => encounter.remaining.slice(index + 1).some((other) => !this.allied(faction, other, state.alliances)))) state.battleState.index++;
    const next = this.currentBattle(state);
    return { ok: true, waiting: false, result, next };
  },
  resolveMoritaniKaramaBattle(state, { cardId, opponentKeep = [], opponentDiscard = [], ownKeep = [], sites = [] } = {}) {
    const pending = state?.battleState?.pendingMoritaniKarama;
    const current = this.currentBattle(state);
    const encounter = current && state.battleState.encounters[state.battleState.index];
    const moritani = state?.players?.find((entry) => entry.faction === 'moritani');
    if (!pending || !current || !encounter || !moritani || pending.cardId !== cardId || moritani.moritaniKaramaUsed) return { ok: false, reason: 'timing' };
    const cardIndex = moritani.hand.findIndex((card) => card.id === cardId && card.type === 'action' && card.id.startsWith('karama'));
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const opponent = pending.opponent;
    const opponentPlan = encounter.plans[opponent];
    const ownPlan = encounter.plans.moritani;
    const validIds = (plan) => new Set([plan?.cheapHeroCardId, plan?.weaponCardId, plan?.defenseCardId, ...(Array.isArray(plan?.worthlessCardIds) ? plan.worthlessCardIds : [])].filter(Boolean));
    const opponentIds = validIds(opponentPlan);
    const ownIds = validIds(ownPlan);
    const keepIds = [...new Set(opponentKeep)];
    const discardIds = [...new Set(opponentDiscard)];
    const ownKeepIds = [...new Set(ownKeep)];
    if (keepIds.some((id) => !opponentIds.has(id)) || discardIds.some((id) => !opponentIds.has(id)) || ownKeepIds.some((id) => !ownIds.has(id)) || keepIds.some((id) => discardIds.includes(id))) return { ok: false, reason: 'cards' };
    if (this.interceptChoamKullWahad(state, 'moritani', cardId)) return { ok: false, reason: 'kull-blocked' };
    const [card] = moritani.hand.splice(cardIndex, 1);
    state.treacheryDiscard.push(card);
    moritani.moritaniKaramaUsed = true;
    const result = this.finishSubmittedBattle(state, current, sites, { cardDirectives: {
      [opponent]: { keep: keepIds, discard: discardIds },
      moritani: { keep: ownKeepIds },
    } });
    state.battleState.pendingMoritaniKarama = null;
    if (!state.pendingMoritaniExecution) state.active = Math.max(0, Math.min(state.players.length - 1, pending.returnActive));
    return result.ok ? { ok: true, result: result.result, next: result.next, kept: { [opponent]: keepIds, moritani: ownKeepIds }, discarded: { [opponent]: discardIds } } : result;
  },
  skipMoritaniKaramaBattle(state, sites = []) {
    const pending = state?.battleState?.pendingMoritaniKarama;
    const current = this.currentBattle(state);
    if (!pending || !current) return { ok: false, reason: 'timing' };
    state.battleState.pendingMoritaniKarama = null;
    const result = this.finishSubmittedBattle(state, current, sites);
    if (!state.pendingMoritaniExecution) state.active = Math.max(0, Math.min(state.players.length - 1, pending.returnActive));
    return result;
  },
  prepareMoritaniAllyKeep(state, result) {
    if (!state || !result?.winner || !result.loser || result.loser === 'moritani' || !this.allied('moritani', result.loser, state.alliances)) return null;
    const cardIds = result.cardsDiscarded?.[result.loser] || [];
    if (!cardIds.length) return null;
    const returnActive = Number.isInteger(state.active) ? state.active : 0;
    state.pendingMoritaniAllyKeep = { faction: result.loser, cardIds: cardIds.slice(), returnActive };
    state.active = Math.max(0, state.players.findIndex((player) => player.faction === result.loser));
    return state.pendingMoritaniAllyKeep;
  },
  resolveMoritaniAllyKeep(state, cardId) {
    const pending = state?.pendingMoritaniAllyKeep;
    const player = state?.players?.find((entry) => entry.faction === pending?.faction);
    const cardIndex = state?.treacheryDiscard?.findIndex((card) => card.id === cardId) ?? -1;
    if (!pending || !pending.cardIds.includes(cardId) || !player || cardIndex < 0) return { ok: false, reason: 'card' };
    const [card] = state.treacheryDiscard.splice(cardIndex, 1);
    player.hand.push(card);
    state.active = Math.max(0, Math.min(state.players.length - 1, Number(pending.returnActive) || 0));
    state.pendingMoritaniAllyKeep = null;
    return { ok: true, faction: player.faction, card };
  },
  declineMoritaniAllyKeep(state) {
    const pending = state?.pendingMoritaniAllyKeep;
    if (!pending) return { ok: false, reason: 'pending' };
    state.active = Math.max(0, Math.min(state.players.length - 1, Number(pending.returnActive) || 0));
    state.pendingMoritaniAllyKeep = null;
    return { ok: true, faction: pending.faction };
  },
  prepareMoritaniExecution(state, result, plans, siteId) {
    if (!state || result?.loser !== 'moritani' || !result.winner || result.traitor || result.doubleTraitor) return null;
    const moritani = state.players.find((player) => player.faction === 'moritani');
    const winningPlan = plans?.[result.winner];
    const opposedLeaderId = winningPlan?.leaderId;
    if (!moritani || !opposedLeaderId || (result.killedLeaders || []).some((leader) => leader.id === opposedLeaderId)) return null;
    if ((state.moritaniExecutedFactions || []).includes(result.winner)) return null;
    const leaderMap = new Map(state.players.flatMap((player) => (player.leaders || []).map((leader) => [leader.id, { ...leader, faction: player.faction }])));
    for (const captured of state.capturedLeaders || []) if (!leaderMap.has(captured.leaderId)) leaderMap.set(captured.leaderId, { id: captured.leaderId, name: captured.name, strength: captured.strength, faction: captured.faction });
    const tanks = new Set((state.leadersInTanks || []).map((leader) => leader.leaderId));
    const eligible = (moritani.traitorLeaderIds || []).map((id) => leaderMap.get(id)).filter((leader) => leader && leader.faction === result.winner && leader.id !== opposedLeaderId && !tanks.has(leader.id));
    if (!eligible.length) return null;
    const returnActive = Number.isInteger(state.active) ? state.active : 0;
    state.pendingMoritaniExecution = { siteId, targetFaction: result.winner, opposedLeaderId, eligible: eligible.map((leader) => leader.id), returnActive };
    state.active = Math.max(0, state.players.findIndex((player) => player.faction === 'moritani'));
    return state.pendingMoritaniExecution;
  },
  resolveMoritaniExecution(state, traitorLeaderId) {
    const pending = state?.pendingMoritaniExecution;
    if (!pending || !pending.eligible.includes(traitorLeaderId)) return { ok: false, reason: 'choice' };
    const moritani = state.players.find((player) => player.faction === 'moritani');
    const targetPlayer = state.players.find((player) => player.faction === pending.targetFaction);
    const leader = targetPlayer?.leaders?.find((entry) => entry.id === traitorLeaderId) || (state.capturedLeaders || []).find((entry) => entry.faction === pending.targetFaction && entry.leaderId === traitorLeaderId);
    if (!moritani || !targetPlayer || !leader || (state.leadersInTanks || []).some((entry) => entry.leaderId === traitorLeaderId)) return { ok: false, reason: 'leader' };
    state.leadersInTanks ||= [];
    state.leadersInTanks.push({ faction: pending.targetFaction, leaderId: leader.id, name: leader.name, strength: leader.strength });
    state.capturedLeaders = (state.capturedLeaders || []).filter((entry) => entry.leaderId !== traitorLeaderId);
    const reward = leader.id.endsWith('zoal') ? 3 : Math.max(0, Number(leader.strength) || 0);
    const paid = Math.min(reward, Math.max(0, Number(state.spiceBank) || 0));
    moritani.spice += paid;
    state.spiceBank -= paid;
    moritani.traitorLeaderIds = (moritani.traitorLeaderIds || []).filter((id) => id !== traitorLeaderId);
    moritani.traitorLeaderId = moritani.traitorLeaderIds[0] || null;
    state.moritaniRevealedTraitors ||= [];
    state.moritaniRevealedTraitors.push({ faction: pending.targetFaction, leaderId: traitorLeaderId, name: leader.name, strength: leader.strength });
    state.moritaniExecutedFactions ||= [];
    if (!state.moritaniExecutedFactions.includes(pending.targetFaction)) state.moritaniExecutedFactions.push(pending.targetFaction);
    state.moritaniExecutionReplacementPending = true;
    state.active = Math.max(0, Math.min(state.players.length - 1, Number(pending.returnActive) || 0));
    state.pendingMoritaniExecution = null;
    return { ok: true, leader: { ...leader }, paid, targetFaction: pending.targetFaction };
  },
  refreshMoritaniTraitorAtMentat(state) {
    if (!state?.moritaniExecutionReplacementPending) return null;
    const moritani = state.players.find((player) => player.faction === 'moritani');
    if (!moritani || !state.traitorDeck?.length) return null;
    const card = state.traitorDeck.splice(this.random(state, state.traitorDeck.length), 1)[0];
    moritani.traitorLeaderIds ||= [];
    moritani.traitorLeaderIds.push(card.id);
    moritani.traitorLeaderId = moritani.traitorLeaderIds[0] || null;
    state.moritaniExecutionReplacementPending = false;
    return card;
  },
  prepareChoamAudit(state, result, plans, siteId) {
    const choamPlan = plans?.choam;
    if (!choamPlan || choamPlan.leaderId !== 'choam-auditor' || !state.battleState) return null;
    const targetFaction = Object.keys(plans).find((faction) => faction !== 'choam');
    const target = state.players.find((entry) => entry.faction === targetFaction);
    if (!target) return null;
    const targetPlan = plans[targetFaction] || {};
    const excludedCardIds = [targetPlan.cheapHeroCardId, targetPlan.weaponCardId, targetPlan.defenseCardId].filter(Boolean);
    const auditorKilled = (result.killedLeaders || []).some((entry) => entry.id === 'choam-auditor');
    const availableCount = Math.min(auditorKilled ? 1 : 2, (target.hand || []).filter((card) => !excludedCardIds.includes(card.id)).length);
    if (!availableCount) return null;
    state.battleState.pendingAudit = { stage: 'target', auditorFaction: 'choam', targetFaction, siteId, count: availableCount, auditorKilled, excludedCardIds };
    return state.battleState.pendingAudit;
  },
  resolveChoamAudit(state, targetFaction, payToCancel = false) {
    const pending = state?.battleState?.pendingAudit;
    const target = state?.players?.find((entry) => entry.faction === targetFaction);
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    if (!pending || pending.stage !== 'target' || pending.targetFaction !== targetFaction || !target || !choam) return { ok: false, reason: 'turn' };
    if (payToCancel) {
      if ((Number(target.spice) || 0) < pending.count) return { ok: false, reason: 'spice', cost: pending.count };
      target.spice -= pending.count;
      choam.spice = (Number(choam.spice) || 0) + pending.count;
      state.battleState.pendingAudit = null;
      return { ok: true, canceled: true, paid: pending.count };
    }
    const excluded = new Set(pending.excludedCardIds || []);
    const candidates = (target.hand || []).filter((card) => !excluded.has(card.id));
    const revealed = [];
    while (revealed.length < pending.count && candidates.length) revealed.push(candidates.splice(this.random(state, candidates.length), 1)[0]);
    pending.stage = 'reveal';
    pending.revealedCards = revealed.map((card) => ({ id: card.id, name: card.name, type: card.type }));
    return { ok: true, canceled: false, count: revealed.length, cards: pending.revealedCards };
  },
  dismissChoamAudit(state, faction) {
    const pending = state?.battleState?.pendingAudit;
    if (!pending || pending.stage !== 'reveal' || pending.auditorFaction !== faction) return { ok: false, reason: 'turn' };
    state.battleState.pendingAudit = null;
    return { ok: true };
  },
  prepareHarkonnenCapture(state, siteId, result) {
    if (result.winner !== 'harkonnen' || !result.loser) return null;
    const allianceIncludesHarkonnen = (state.alliances || []).some((alliance) => {
      const members = Array.isArray(alliance) ? alliance : alliance.members;
      return Array.isArray(members) && members.includes('harkonnen');
    });
    if (!allianceIncludesHarkonnen) return null;
    const loser = state.players.find((player) => player.faction === result.loser);
    if (!loser) return null;
    const killedIds = new Set((result.killedLeaders || []).map((leader) => leader.id));
    const alreadyCaptured = new Set((state.capturedLeaders || []).map((entry) => entry.leaderId));
    const eligible = (loser.leaders || []).filter((leader) => leader.id !== 'choam-auditor'
      && !killedIds.has(leader.id)
      && !alreadyCaptured.has(leader.id)
      && !(state.leadersInTanks || []).some((entry) => entry.leaderId === leader.id)
      && !this.leaderUsedElsewhere(state, leader.id, siteId));
    if (!eligible.length) return null;
    const selected = eligible[this.random(state, eligible.length)];
    state.battleState.pendingCapture = {
      ownerFaction: 'harkonnen', loserFaction: result.loser, siteId,
      leader: { ...selected },
    };
    return state.battleState.pendingCapture;
  },
  resolveHarkonnenCapture(state, choice) {
    const pending = state.battleState?.pendingCapture;
    if (!pending || !['bank', 'borrow'].includes(choice)) return { ok: false, reason: 'choice' };
    let paid = 0;
    let returned = [];
    if (choice === 'bank') {
      state.leadersInTanks ||= [];
      state.leadersInTanks.push({ faction: pending.loserFaction, leaderId: pending.leader.id, name: pending.leader.name, strength: pending.leader.strength });
      const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
      paid = Math.min(2, Math.max(0, Number(state.spiceBank) || 0));
      harkonnen.spice += paid;
      state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) - paid);
    } else {
      state.capturedLeaders ||= [];
      state.capturedLeaders.push({ ownerFaction: 'harkonnen', faction: pending.loserFaction, leaderId: pending.leader.id, name: pending.leader.name, strength: pending.leader.strength });
      const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
      const deadIds = new Set((state.leadersInTanks || []).filter((entry) => entry.faction === 'harkonnen').map((entry) => entry.leaderId));
      if (harkonnen && harkonnen.leaders.every((leader) => deadIds.has(leader.id))) {
        returned = state.capturedLeaders.filter((entry) => entry.ownerFaction === 'harkonnen').map((entry) => ({ faction: entry.faction, leaderId: entry.leaderId, name: entry.name }));
        state.capturedLeaders = state.capturedLeaders.filter((entry) => entry.ownerFaction !== 'harkonnen');
      }
    }
    state.battleState.pendingCapture = null;
    return { ok: true, choice, leader: pending.leader, paid, returned };
  },
  settleCapturedLeaders(state, plans, killedLeaders) {
    state.capturedLeaders ||= [];
    const returned = [];
    for (const plan of Object.values(plans)) {
      const captured = plan.capturedLeader;
      if (!captured) continue;
      state.capturedLeaders = state.capturedLeaders.filter((entry) => !(entry.ownerFaction === captured.ownerFaction && entry.leaderId === captured.leaderId));
      if (!killedLeaders.some((entry) => entry.leader.id === captured.leaderId)) returned.push({ faction: captured.faction, leaderId: captured.leaderId, name: captured.name });
    }
    const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
    const deadIds = new Set((state.leadersInTanks || []).filter((entry) => entry.faction === 'harkonnen').map((entry) => entry.leaderId));
    if (harkonnen && harkonnen.leaders.every((leader) => deadIds.has(leader.id))) {
      const toReturn = state.capturedLeaders.filter((entry) => entry.ownerFaction === 'harkonnen');
      returned.push(...toReturn.map((entry) => ({ faction: entry.faction, leaderId: entry.leaderId, name: entry.name })));
      state.capturedLeaders = state.capturedLeaders.filter((entry) => entry.ownerFaction !== 'harkonnen');
    }
    return returned;
  },
  // Stronghold deck: "paying spice for forces in battles here, 2 spice is paid
  // automatically by the Spice Bank" and the Ixian copy ability of the Hidden
  // Mobile Stronghold. The card in play for a site is chosen once per round.
  strongholdCardFor(state, siteId) {
    const cards = state?.strongholdCards || {};
    return cards[siteId] || null;
  },
  setStrongholdCard(state, siteId, advantage) {
    if (!state) return { ok: false, reason: 'state' };
    const allowed = [...this.STRONGHOLD_CARDS.map((card) => card.advantage), 'bank-subsidy', null];
    if (!allowed.includes(advantage)) return { ok: false, reason: 'advantage' };
    state.strongholdCards ||= {};
    if (advantage === null) delete state.strongholdCards[siteId];
    else state.strongholdCards[siteId] = advantage;
    return { ok: true, siteId, advantage };
  },
  resolveBattle(state, siteId, aggressorFaction, defenderFaction, plans, options = {}) {
    const site = options.sites?.find((entry) => entry.id === siteId);
    // Stronghold deck cards repeat the printed stronghold advantage (the Bank subsidy
    // card adds an extra effect on top, see the spice payment below), so the printed
    // advantage stays authoritative here.
    const siteAdvantage = siteId === 'arrakeen' ? 'arrakeen'
      : siteId === 'carthag' ? 'carthag'
      : siteId === 'habbanya-erg' ? 'habbanya-erg'
      : siteId === 'sietch-tabr' ? 'sietch-tabr'
      : siteId === 'tueks-sietch' ? 'tueks-sietch' : null;
    const battleAdvantage = siteId === 'hidden-mobile-stronghold' ? options.ixianStrongholdAdvantage : siteAdvantage;
    if (!site || siteId === 'polar-sink' || site.terrain === 'polar' || site.sector === state.stormSector) return { ok: false, reason: 'location' };
    if (!aggressorFaction || !defenderFaction || aggressorFaction === defenderFaction || this.allied(aggressorFaction, defenderFaction, state.alliances)) return { ok: false, reason: 'opponents' };
    const armies = state.armies[siteId] || [];
    const armyFor = (faction) => armies.find((army) => army.faction === faction) || null;
    const forceCount = (faction) => armyFor(faction)?.count || 0;
    const fedaykinCount = (faction) => Math.min(forceCount(faction), Math.max(0, Number(armyFor(faction)?.fedaykinCount) || 0));
    const regularCount = (faction) => Math.max(0, forceCount(faction) - fedaykinCount(faction));
    // A face-down Richese No-Field token counts as one force for every effect; it is
    // revealed as soon as battle plans are formed (CHOAM & Richese rulebook).
    const noFieldSide = (faction) => faction === 'richese' && !!this.noFieldTokenAt(state, siteId);
    const totalForces = (faction) => forceCount(faction) + (noFieldSide(faction) ? 1 : 0);
    const removeAllForces = (faction) => this.removeArmyForBattle(state, siteId, faction, regularCount(faction), fedaykinCount(faction));
    if (!totalForces(aggressorFaction) || !totalForces(defenderFaction)) return { ok: false, reason: 'forces' };
    if (noFieldSide(aggressorFaction) || noFieldSide(defenderFaction)) {
      this.revealNoField(state, siteId, options.sites || []);
    }
    const ecazSupportSide = options.ecazSupportFaction === 'ecaz' ? options.ecazSideFaction : null;
    const ecazSupportInitialCount = forceCount('ecaz');
    if (options.ecazSupportFaction && (options.ecazSupportFaction !== 'ecaz' || ![aggressorFaction, defenderFaction].includes(ecazSupportSide) || !this.allied('ecaz', ecazSupportSide, state.alliances) || !forceCount('ecaz'))) return { ok: false, reason: 'ecaz-support' };
    const usedLeaders = state.usedLeaders || (state.usedLeaders = []);
    const leadersInTanks = state.leadersInTanks || (state.leadersInTanks = []);
    const prepared = {};
    // Treachery expansion: special cards may count as a second type ("Shield Snooper",
    // "Chemistry", "Weirding Way", "Harass and Withdraw").
    const weaponTypeOf = (plan) => {
      const card = plan?.weapon;
      if (!card) return [];
      // Poison Blade counts as both projectile and poison; Chemistry in the weapon
      // slot is a poison weapon ("played with another defense").
      if (card.bothTypes) return ['kinetic', 'poison'];
      if (card.countsAsWeaponWithDefense) return ['poison'];
      if (card.countsAsDefenseWithWeapon) return ['kinetic'];
      return card.weapon ? [card.weapon] : [];
    };
    const defenseTypeOf = (plan) => {
      const card = plan?.defense;
      if (!card) return [];
      // Shield Snooper defends both projectile and poison; Weirding Way in the
      // defense slot is a projectile defense ("played with another weapon").
      if (card.alsoDefense) return [card.defense, card.alsoDefense].filter(Boolean);
      if (card.countsAsDefenseWithWeapon) return ['kinetic'];
      if (card.countsAsWeaponWithDefense) return ['poison'];
      return card.defense ? [card.defense] : [];
    };
    // Sardaukar (Emperor faction sheet): "worth two standard forces in battle for
    // dialing, and taking losses, though against the Fremen they are worth just one
    // force each." Karama may cancel the advantage while Battle Plans are formed.
    const sardaukarValueFor = (opponent) => (opponent === 'fremen' ? 1 : 2);
    const enemyArmyFor = (faction) => armyFor(faction === aggressorFaction ? defenderFaction : aggressorFaction);
    for (const faction of [aggressorFaction, defenderFaction]) {
      const player = state.players.find((entry) => entry.faction === faction);
      const source = plans?.[faction];
      if (!player || !source) return { ok: false, reason: 'plan' };
      let dial = Number(source.dial);
      const fedaykinDial = source.fedaykinDial === undefined ? 0 : Number(source.fedaykinDial);
      const requestedSpiceStrength = source.spiceStrength === undefined ? null : Number(source.spiceStrength);
      const legacySpicePaid = source.spicePaid === undefined ? null : Number(source.spicePaid);
      const army = armyFor(faction);
      const hasTypedIxianForces = faction === 'ixians' && army
        && Number.isFinite(Number(army.cyborgCount)) && Number.isFinite(Number(army.suboidCount))
        && (source.ixianCyborgDial !== undefined || source.ixianSuboidDial !== undefined);
      const ixianCyborgDial = hasTypedIxianForces ? Number(source.ixianCyborgDial ?? 0) : 0;
      const ixianSuboidDial = hasTypedIxianForces ? Number(source.ixianSuboidDial ?? 0) : 0;
      if (hasTypedIxianForces) {
        const ixianCunningActive = state.battleState?.ixianCunningActive === true;
        if (!Number.isInteger(ixianCyborgDial) || ixianCyborgDial < 0 || ixianCyborgDial > army.cyborgCount
          || !Number.isInteger(ixianSuboidDial) || ixianSuboidDial < 0 || ixianSuboidDial > army.suboidCount
          || !ixianCunningActive && ixianSuboidDial % 2 !== 0) return { ok: false, reason: 'ixian-dial', faction };
        dial = ixianCyborgDial * 2 + (ixianCunningActive ? ixianSuboidDial : ixianSuboidDial / 2);
      }
      if (!Number.isInteger(dial) || dial < 0 || !hasTypedIxianForces && dial > regularCount(faction)) return { ok: false, reason: 'dial', faction };
      if (!Number.isInteger(fedaykinDial) || fedaykinDial < 0 || fedaykinDial > fedaykinCount(faction) || (fedaykinDial > 0 && faction !== 'fremen')) return { ok: false, reason: 'fedaykin', faction };
      // Sardaukar: every Emperor force is Sardaukar. They are dialed one per token but
      // count double — unless Karama cancels the advantage while Battle Plans are
      // formed, or when the opponent is the Fremen (Sardaukar are worth 1 there).
      // Salusa Secundus Occupied: a rival standing on the Sardaukar homeworld takes
      // the doubling away for the whole battle, like Karama does.
      const sardaukarAdvantage = faction === 'emperor' && !source.sardaukarCancelled
        && !(state.battleState?.sardaukarCancelledFactions || []).includes(faction)
        && !this.sardaukarAdvantageCancelledByOccupier(state);
      const sardaukarBonus = sardaukarAdvantage
        ? dial * (sardaukarValueFor(faction === aggressorFaction ? defenderFaction : aggressorFaction) - 1) : 0;
      const alliedEmperor = faction !== 'emperor' && this.allied(faction, 'emperor', state.alliances);
      let spicePaid = 0;
      let spiceStrength = 0;
      if (faction === 'fremen') {
        if ((requestedSpiceStrength !== null && requestedSpiceStrength !== 0) || (legacySpicePaid !== null && legacySpicePaid !== 0)) return { ok: false, reason: 'spice-dial', faction };
        // Battle Edge: Fremen get free spice strength. A Karama card cancels it, just like
        // it cancels the Sardaukar doubling.
        const edgeCancelled = !!(source.fremenBattleEdgeCancelled
          || (state.battleState?.fremenEdgeCancelledFactions || []).includes(faction));
        spiceStrength = edgeCancelled ? 0 : Math.floor((dial + fedaykinDial * 2) / 2);
      } else {
        const costPerStrength = alliedEmperor ? 1 : 2;
        if (requestedSpiceStrength !== null) {
          if (!Number.isInteger(requestedSpiceStrength) || requestedSpiceStrength < 0 || (requestedSpiceStrength > 0 && dial === 0)) return { ok: false, reason: 'spice-dial', faction };
          spiceStrength = requestedSpiceStrength;
          spicePaid = spiceStrength * costPerStrength;
        } else if (legacySpicePaid !== null) {
          if (!Number.isInteger(legacySpicePaid) || legacySpicePaid < 0 || legacySpicePaid % costPerStrength !== 0 || (legacySpicePaid > 0 && dial === 0)) return { ok: false, reason: 'spice-dial', faction };
          spicePaid = legacySpicePaid;
          spiceStrength = spicePaid / costPerStrength;
        }
      }
      if (spicePaid > (Number(player.spice) || 0)) return { ok: false, reason: 'spice', faction, cost: spicePaid };
      const capturedLeader = source.leaderId ? (state.capturedLeaders || []).find((entry) => entry.ownerFaction === faction && entry.leaderId === source.leaderId) : null;
      const leader = source.leaderId ? (player.leaders?.find((entry) => entry.id === source.leaderId) || capturedLeader) : null;
      if (source.leaderId && (!leader || this.leaderUsedElsewhere(state, leader.id, siteId) || leadersInTanks.some((entry) => entry.leaderId === leader.id))) return { ok: false, reason: 'leader', faction };
      if (leader?.id === this.DUKE_VIDAL.id && (state.dukeVidalOwner !== faction || (faction === 'moritani' && state.dukeVidalUsedRound === state.round))) return { ok: false, reason: 'duke-vidal', faction };
      const heldCards = new Map((player.hand || []).map((card) => [card.id, card]));
      const hero = source.cheapHeroCardId ? heldCards.get(source.cheapHeroCardId) : null;
      if (source.cheapHeroCardId && (!hero || hero.type !== 'cheap-hero')) return { ok: false, reason: 'hero', faction };
      const useKwisatzHaderach = !!source.kwisatzHaderach;
      if (useKwisatzHaderach && (faction !== 'atreides' || !player.kwisatzHaderachActive || !player.kwisatzHaderachAlive || player.kwisatzHaderachUsedThisTurn)) return { ok: false, reason: 'kwisatz', faction };
      if (useKwisatzHaderach && !leader && !hero) return { ok: false, reason: 'kwisatz-fighter', faction };
      const availableLeader = [...(player.leaders || []), ...(state.capturedLeaders || []).filter((entry) => entry.ownerFaction === faction)]
        .some((entry) => !this.leaderUsedElsewhere(state, entry.id, siteId) && !leadersInTanks.some((dead) => dead.leaderId === entry.id));
      if (!leader && !hero && availableLeader) return { ok: false, reason: 'leader-required', faction };
      if (leader && hero) return { ok: false, reason: 'leader-and-hero', faction };
      const weapon = source.weaponCardId ? heldCards.get(source.weaponCardId) : null;
      const rawDefense = source.defenseCardId ? heldCards.get(source.defenseCardId) : null;
      const defense = rawDefense && battleAdvantage === 'carthag'
        && weapon?.weapon !== 'poison' && rawDefense.defense !== 'poison'
        ? { ...rawDefense, defense: 'poison', countsAsSnooper: true } : rawDefense;
      const battleCard = source.battleCardId ? heldCards.get(source.battleCardId) : null;
      if (source.battleCardId && (!battleCard || battleCard.type !== 'action' || !['battle', 'any'].includes(battleCard.phase))) return { ok: false, reason: 'battle-card', faction };
      if (battleCard && battleCard.reservesToTanks && Math.max(0, Number(player.reserve) || 0) < battleCard.reservesToTanks) return { ok: false, reason: 'battle-card-reserve', faction };
      if ((weapon || defense || battleCard) && !leader && !hero) return { ok: false, reason: 'cards-require-fighter', faction };
      const worthlessCardIds = source.worthlessCardIds === undefined ? [] : source.worthlessCardIds;
      if (!Array.isArray(worthlessCardIds) || worthlessCardIds.some((id) => typeof id !== 'string')) return { ok: false, reason: 'worthless', faction };
      if (worthlessCardIds.length && battleAdvantage !== 'tueks-sietch') return { ok: false, reason: 'worthless-site', faction };
      if (worthlessCardIds.some((id) => heldCards.get(id)?.type !== 'worthless')) return { ok: false, reason: 'worthless', faction };
      const usedCardIds = [source.cheapHeroCardId, source.weaponCardId, source.defenseCardId, source.battleCardId, ...worthlessCardIds].filter(Boolean);
      if (new Set(usedCardIds).size !== usedCardIds.length) return { ok: false, reason: 'duplicate-card', faction };
      const ecazSupportFaction = options.ecazSupportFaction === 'ecaz' && options.ecazSideFaction === faction ? 'ecaz' : null;
      const battleSpiceBonus = battleAdvantage === 'arrakeen' && spiceStrength > 0 ? 1 : 0;
      prepared[faction] = { player, faction, dial, fedaykinDial, spicePaid, sardaukarBonus, spiceStrength: spiceStrength + battleSpiceBonus, spiceStrengthDeclared: spiceStrength, battleSpiceBonus, leader, leaderOwnerFaction: leader?.id === this.DUKE_VIDAL.id ? 'ecaz' : capturedLeader?.faction || faction, capturedLeader, hero, weapon, defense, battleCard, worthlessCardIds, ixianCyborgDial, ixianSuboidDial, hasTypedIxianForces, cardIds: usedCardIds, kwisatzHaderach: useKwisatzHaderach, ecazSupportFaction, traitorBy: source.traitorBy || null };
    }
    const a = prepared[aggressorFaction];
    const b = prepared[defenderFaction];
    const ecazSupportPlan = [a, b].find((plan) => plan.ecazSupportFaction === 'ecaz') || null;
    const settleEcazSupport = (winnerFaction) => {
      if (!ecazSupportPlan) return 0;
      const supportArmy = armyFor('ecaz');
      const supportCount = Math.max(0, Number(supportArmy?.count) || 0);
      const lost = winnerFaction === ecazSupportPlan.faction ? Math.ceil(supportCount / 2) : supportCount;
      if (lost) this.removeArmyForBattle(state, siteId, 'ecaz', lost, 0);
      return lost;
    };
    // Leader Skills deck (DECK LEADER SKILLS): a handful of skills modify the leader
    // disc itself while a matching weapon/defense type is in the plan.
    const leaderSkillBonus = (plan, own) => {
      const skill = plan?.leader?.skill || null;
      if (!skill) return 0;
      const weapon = own.weapon?.weapon || null;
      const defense = own.defense?.defense || null;
      if (skill === 'killer-medic') return defense === 'poison' ? 3 : 0;
      if (skill === 'swordmaster-ginaz') return weapon === 'kinetic' && own.weapon?.id === 'crysknife' ? 3 : 0;
      if (skill === 'master-of-assassins') return weapon === 'poison' ? 3 : 0;
      if (skill === 'prana-bindu') return defense === 'kinetic' ? 3 : 0;
      if (skill === 'mentat') return own.worthlessCardIds.length ? 3 : 0;
      if (skill === 'planetologist') return own.planetologistCard ? 2 : 0;
      if (skill === 'truthsayer') return 2;
      return 0;
    };
    const effectiveLeaderStrength = (plan, opponent) => (plan?.leader?.special === 'zoal'
      ? Math.max(0, Number(opponent?.leader?.strength) || 0)
      : Math.max(0, Number(plan?.leader?.strength) || 0)) + leaderSkillBonus(plan, plan);
    const holdsTraitor = (player, leaderId) => Array.isArray(player.traitorLeaderIds)
      ? player.traitorLeaderIds.includes(leaderId)
      : player.traitorLeaderId === leaderId;
    // Harkonnen alliance: a Harkonnen ally may call the Traitor for the faction it backs.
    // The ally's card must have been announced during Battle Plans (`traitorBy`).
    const kHarkonnen = state.players.find((entry) => entry.faction === 'harkonnen');
    const alliedCaller = (side, targetLeader) => {
      if (!kHarkonnen || !targetLeader) return false;
      const targetFaction = side.player.faction;
      const sideAlliedWithHarkonnen = this.allied(targetFaction, 'harkonnen', state.alliances);
      if (!sideAlliedWithHarkonnen) return false;
      const declaredBy = side.traitorBy || targetLeader.traitorBy;
      if (declaredBy && declaredBy === 'harkonnen') return holdsTraitor(kHarkonnen, targetLeader.id);
      return false;
    };
    const aggressorReveals = !!((b.leader && !b.kwisatzHaderach && holdsTraitor(a.player, b.leader.id)) || alliedCaller(a, b.leader));
    const defenderReveals = !!((a.leader && !a.kwisatzHaderach && holdsTraitor(b.player, a.leader.id)) || alliedCaller(b, a.leader));
    const traitorRevealed = aggressorReveals || defenderReveals;
    const choam = state.players.find((entry) => entry.faction === 'choam');
    for (const plan of [a, b]) {
      if (plan.spicePaid) {
        plan.player.spice = Math.max(0, (Number(plan.player.spice) || 0) - plan.spicePaid);
        // Stronghold deck: up to 2 spice of the battle payment comes from the Bank.
        const subsidy = (battleAdvantage === 'bank-subsidy' || this.strongholdCardFor(state, siteId) === 'bank-subsidy')
          ? Math.min(2, plan.spicePaid, Math.max(0, Number(state.spiceBank) || 0)) : 0;
        if (subsidy) {
          // Refund the subsidised part to the payer; the Bank covers it.
          plan.player.spice += subsidy;
          state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) - subsidy);
          plan.bankSubsidy = subsidy;
        }
        const choamShare = !traitorRevealed && choam && plan.player.faction !== 'choam' ? Math.floor(plan.spicePaid / 2) : 0;
        if (choamShare) choam.spice += choamShare;
        state.spiceBank = (Number(state.spiceBank) || 0) + plan.spicePaid - choamShare;
      }
    }
    const battleSpicePaid = { [aggressorFaction]: a.spicePaid, [defenderFaction]: b.spicePaid };
    const battleSpiceStrength = { [aggressorFaction]: a.spiceStrength, [defenderFaction]: b.spiceStrength };
    const worthlessSpiceAwarded = {};
    for (const plan of [a, b]) {
      // Stronghold deck (Tuek's Sietch): "collect 2 spice from the Spice Bank for each
      // Worthless card you play in battles here."
      const requested = plan.worthlessCardIds.length * 2;
      const paid = Math.min(requested, Math.max(0, Number(state.spiceBank) || 0));
      if (paid) {
        plan.player.spice += paid;
        state.spiceBank -= paid;
      }
      worthlessSpiceAwarded[plan.faction] = paid;
    }
    for (const plan of [a, b]) if (plan.kwisatzHaderach) plan.player.kwisatzHaderachUsedThisTurn = true;
    // Treachery expansion battle cards: "Reinforcements" (+2 dial, 3 reserves into the
    // Tanks) and "Harass and Withdraw" (undialed forces go back to the reserves).
    const battleCardNotices = {};
    for (const plan of [a, b]) {
      const card = plan.battleCard;
      if (!card) continue;
      if (card.dialBonus) {
        plan.dial += Number(card.dialBonus) || 0;
        plan.battleCardDialBonus = Number(card.dialBonus) || 0;
      }
      if (card.reservesToTanks) {
        const sent = Math.min(Number(card.reservesToTanks) || 0, Math.max(0, Number(plan.player.reserve) || 0));
        if (sent) {
          plan.player.reserve -= sent;
          state.tanks = (Number(state.tanks) || 0) + sent;
          plan.player.troops = Math.max(0, (Number(plan.player.troops) || 0) - sent);
        }
        plan.battleCardReservesSent = sent;
      }
      if (card.id === 'harass-and-withdraw') {
        // Cancelled by Traitor and by a Face Dancer on the leader; the leader still
        // dies normally when a weapon kills it.
        const cancelled = (plan.faction === aggressorFaction ? defenderReveals : aggressorReveals)
          || !!state.battleState?.pendingFaceDancer;
        if (!cancelled) {
          const army = armyFor(plan.faction);
          const undialed = Math.max(0, (Number(army?.count) || 0) - plan.dial - plan.fedaykinDial);
          if (undialed) {
            this.removeArmyForBattle(state, siteId, plan.faction, undialed, 0);
            plan.player.reserve += undialed;
            plan.player.troops = Math.max(0, (Number(plan.player.troops) || 0) - undialed);
            plan.harassWithdrawn = undialed;
          }
        } else plan.harassCancelled = true;
      }
      battleCardNotices[plan.faction] = { card: card.name || card.id, ...(plan.battleCardDialBonus ? { dialBonus: plan.battleCardDialBonus } : {}), ...(plan.battleCardReservesSent ? { reservesSent: plan.battleCardReservesSent } : {}), ...(plan.harassWithdrawn ? { withdrawn: plan.harassWithdrawn } : {}), ...(plan.harassCancelled ? { harassCancelled: true } : {}) };
    }
    if (aggressorReveals || defenderReveals) {
      const doubleTraitor = aggressorReveals && defenderReveals;
      const winnerFaction = doubleTraitor ? null : aggressorReveals ? aggressorFaction : defenderFaction;
      const loserFaction = doubleTraitor ? null : winnerFaction === aggressorFaction ? defenderFaction : aggressorFaction;
      const killed = doubleTraitor
        ? [{ faction: a.leaderOwnerFaction, leader: a.leader && { ...a.leader, strength: effectiveLeaderStrength(a, b) } }, { faction: b.leaderOwnerFaction, leader: b.leader && { ...b.leader, strength: effectiveLeaderStrength(b, a) } }]
        : aggressorReveals
          ? [{ faction: b.leaderOwnerFaction, leader: b.leader && { ...b.leader, strength: effectiveLeaderStrength(b, a) } }]
          : [{ faction: a.leaderOwnerFaction, leader: a.leader && { ...a.leader, strength: effectiveLeaderStrength(a, b) } }];
      if (doubleTraitor) {
        removeAllForces(aggressorFaction);
        removeAllForces(defenderFaction);
      } else removeAllForces(loserFaction);
      const ecazSupportLost = settleEcazSupport(winnerFaction);
      for (const entry of killed) {
        if (!entry.leader) continue;
        leadersInTanks.push({ faction: entry.faction, leaderId: entry.leader.id, name: entry.leader.name, strength: entry.leader.strength });
      }
      const returnedCapturedLeaders = this.settleCapturedLeaders(state, prepared, killed);
      for (const faction of [aggressorFaction, defenderFaction]) {
        const plan = prepared[faction];
        if (plan.leader && !usedLeaders.some((entry) => typeof entry === 'string' ? entry === plan.leader.id : entry.leaderId === plan.leader.id && entry.siteId === siteId)) usedLeaders.push({ leaderId: plan.leader.id, siteId });
        const discard = doubleTraitor || faction === loserFaction || options.winnerKeepsCards === false;
        if (discard) {
          const discarded = [];
          for (const cardId of plan.cardIds) {
            const cardIndex = plan.player.hand.findIndex((card) => card.id === cardId);
            if (cardIndex >= 0) discarded.push(plan.player.hand.splice(cardIndex, 1)[0]);
          }
          state.treacheryDiscard.push(...discarded);
          this.awardEcazPoisonDiscard(state, discarded);
        }
      }
      let spiceAwarded = 0;
      let strongholdSpiceAwarded = 0;
      if (winnerFaction) {
        spiceAwarded = Math.min(killed[0].leader?.strength || 0, Math.max(0, Number(state.spiceBank) || 0));
        const winner = state.players.find((entry) => entry.faction === winnerFaction);
        winner.spice += spiceAwarded;
        state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) - spiceAwarded);
        if (battleAdvantage === 'sietch-tabr') {
          const opponentPlan = winnerFaction === aggressorFaction ? b : a;
          const opponentDial = opponentPlan.dial + opponentPlan.fedaykinDial * 2;
          strongholdSpiceAwarded = Math.min(Math.floor(opponentDial / 2), Math.max(0, Number(state.spiceBank) || 0));
          winner.spice += strongholdSpiceAwarded;
          state.spiceBank -= strongholdSpiceAwarded;
        }
      }
      const techTokenTransfer = winnerFaction && loserFaction ? this.transferTechToken(state, loserFaction, winnerFaction, options.techTokenChoice) : null;
      return {
        ok: true, siteId, winner: winnerFaction, loser: loserFaction, tie: false,
        traitor: true, doubleTraitor, explosion: false, techTokenTransfer,
        winnerLeaderId: winnerFaction ? prepared[winnerFaction].leader?.id || null : null,
        winnerLeaderFaction: winnerFaction ? prepared[winnerFaction].leaderOwnerFaction : null,
        kwisatzHaderachUsed: [a, b].some((plan) => plan.kwisatzHaderach),
        returnedCapturedLeaders,
        scores: {}, dialed: { [aggressorFaction]: a.dial, [defenderFaction]: b.dial },
        fedaykinDialed: { [aggressorFaction]: a.fedaykinDial, [defenderFaction]: b.fedaykinDial },
        spicePaid: battleSpicePaid, spiceStrength: battleSpiceStrength,
        killedLeaders: killed.filter((entry) => entry.leader).map((entry) => ({ faction: entry.faction, id: entry.leader.id, name: entry.leader.name, strength: entry.leader.strength })),
        spiceAwarded, strongholdSpiceAwarded, worthlessSpiceAwarded, battleSpiceBonus: { [aggressorFaction]: a.battleSpiceBonus, [defenderFaction]: b.battleSpiceBonus }, ecazSupportLost, battleCards: battleCardNotices, strongholdCard: battleAdvantage,
      };
    }
    const explosion = (a.weapon?.weapon === 'lasgun' && defenseTypeOf(b).includes('kinetic'))
      || (b.weapon?.weapon === 'lasgun' && defenseTypeOf(a).includes('kinetic'));
    const defenseAgainst = (plan, attacker) => {
      const types = defenseTypeOf(plan);
      const weaponTypes = weaponTypeOf(attacker);
      return weaponTypes.some((type) => types.includes(type));
    };
    // "Shelled" leaders survive Artillery Strike / Poison Tooth thanks to a defense of
    // the matching type, then stop counting towards the battle total.
    const shieldedLeader = (plan, attacker) => defenseAgainst(plan, attacker);
    const killedLeaders = [];
    if (explosion) {
      for (const faction of [aggressorFaction, defenderFaction]) {
        const plan = prepared[faction];
        const opponent = prepared[faction === aggressorFaction ? defenderFaction : aggressorFaction];
        if (plan.leader) killedLeaders.push({ faction, leader: { ...plan.leader, strength: effectiveLeaderStrength(plan, opponent) } });
        if (plan.kwisatzHaderach) {
          plan.player.kwisatzHaderachAlive = false;
          if (!leadersInTanks.some((entry) => entry.leaderId === 'atreides-kwisatz-haderach')) leadersInTanks.push({ faction, leaderId: 'atreides-kwisatz-haderach', name: 'Квизац Хадерах', strength: 2, special: 'kwisatz-haderach' });
        }
      }
      for (const army of armies.slice()) removeAllForces(army.faction);
    } else {
      // One pass over both sides: a weapon kills the enemy leader unless a matching
      // defense stops it. "Poison Tooth" ignores a Snooper, "Hunter Seeker" and
      // "Basilia Weapon" kill before the battle is resolved (still stoppable), while
      // "Artillery Strike" kills both leaders and lets a Shield save them.
      const shieldedSides = new Set();
      for (const [attacker, target] of [[a, b], [b, a]]) {
        if (!attacker.weapon || !target.leader) continue;
        const blocked = weaponTypeOf(attacker).some((type) => defenseTypeOf(target).includes(type));
        // "Not stopped by a Snooper" only ignores the poison defense; a Shield that also
        // counts as a Snooper (Shield Snooper) still stops a poison weapon.
        const onlySnooperBlocks = blocked && weaponTypeOf(attacker).every((type) => defenseTypeOf(target).includes(type));
        const effectivelyBlocked = blocked && !(attacker.weapon.ignoresSnooper && onlySnooperBlocks);
        if (attacker.weapon.killsBothLeaders) {
          // "Artillery Strike" is stopped by a Shield (projectile defense); "Poison
          // Tooth" only by a matching poison defense that also counts as a Snooper.
          const shielded = attacker.weapon.shieldSaves
            ? defenseTypeOf(target).includes('kinetic')
            : effectivelyBlocked;
          if (shielded) { shieldedSides.add(target.faction); continue; }
          killedLeaders.push({ faction: target.leaderOwnerFaction, leader: { ...target.leader, strength: effectiveLeaderStrength(target, attacker) }, preResolve: true });
          continue;
        }
        if (effectivelyBlocked) continue;
        killedLeaders.push({ faction: target.leaderOwnerFaction, leader: { ...target.leader, strength: effectiveLeaderStrength(target, attacker) }, preResolve: !!attacker.weapon.killsBeforeResolve });
      }
      // "Poison Tooth" and "Artillery Strike" kill both leaders — including the leader
      // of the faction that played the card, unless a matching defense shields them.
      if ([a, b].some((plan) => plan.weapon?.killsBothLeaders)) {
        for (const plan of [a, b]) {
          if (!plan.leader || shieldedSides.has(plan.faction)) continue;
          if (killedLeaders.some((entry) => entry.leader.id === plan.leader.id)) continue;
          const opponent = plan === a ? b : a;
          killedLeaders.push({ faction: plan.leaderOwnerFaction, leader: { ...plan.leader, strength: effectiveLeaderStrength(plan, opponent) }, preResolve: true });
        }
      }
      // "Surviving (shielded) leaders do not count towards the battle total."
      for (const plan of [a, b]) if (shieldedSides.has(plan.faction)) plan.leaderShielded = true;
    }
    const deadLeaderIds = new Set(killedLeaders.map(({ leader }) => leader.id));
    // "Surviving (shielded) leaders do not count towards the battle total" and, when
    // both leaders are killed, the higher dial wins (leaders never add their strength).
    const noLeaderScore = killedLeaders.some((entry) => entry.preResolve)
      || [a, b].some((plan) => plan.leaderShielded && [a, b].some((entry) => entry.weapon?.shieldSaves));
    // Passive leader skills that shape the battle total.
    const strongholdsHeld = (faction) => Object.keys(state.armies || {}).filter((site) => {
      const siteInfo = (options.sites || []).find((entry) => entry.id === site);
      const isStronghold = siteInfo ? !!siteInfo.city : false;
      return isStronghold && (state.armies[site] || []).some((army) => army.faction === faction && army.count > 0);
    }).length;
    // "Bureaucrat": the opponent's total is reduced by one for each stronghold the
    // Bureaucrat's owner occupies.
    const bureaucratPenalty = (opponent) => (opponent?.leader?.skill === 'bureaucrat'
      ? strongholdsHeld(opponent.faction) : 0);
    const ecazKaramaBonus = (faction) => (state.battleState?.encounters?.[state.battleState.index]?.ecazKaramaBonus?.faction === faction
      ? Math.max(0, Number(state.battleState.encounters[state.battleState.index].ecazKaramaBonus.diff) || 0) : 0);
    const score = (plan, opponent) => plan.dial + plan.fedaykinDial * 2 + plan.spiceStrength + (plan.sardaukarBonus || 0) + ecazKaramaBonus(plan.faction)
      + (plan.ecazSupportFaction === 'ecaz' ? Math.ceil(forceCount('ecaz') / 2) : 0)
      + (plan.leader && !deadLeaderIds.has(plan.leader.id) && !noLeaderScore ? effectiveLeaderStrength(plan, opponent) : 0)
      + (plan.kwisatzHaderach && (!plan.leader || !deadLeaderIds.has(plan.leader.id)) ? 2 : 0)
      - bureaucratPenalty(opponent);
    let winnerFaction = null;
    if (!explosion) winnerFaction = score(a, b) >= score(b, a) ? aggressorFaction : defenderFaction;
    if (!explosion && score(a, b) === score(b, a) && battleAdvantage === 'habbanya-erg') {
      const ixianCopy = siteId === 'hidden-mobile-stronghold';
      if (ixianCopy && [aggressorFaction, defenderFaction].includes('ixians')) winnerFaction = 'ixians';
      else winnerFaction = defenderFaction;
    }
    let loserFaction = winnerFaction === aggressorFaction ? defenderFaction : winnerFaction === defenderFaction ? aggressorFaction : null;
    if (loserFaction) {
      removeAllForces(loserFaction);
      const winningPlan = prepared[winnerFaction];
      const ixianLosses = winningPlan.hasTypedIxianForces
        ? { cyborgs: winningPlan.ixianCyborgDial, suboids: winningPlan.ixianSuboidDial } : null;
      this.removeArmyForBattle(state, siteId, winnerFaction,
        ixianLosses ? ixianLosses.cyborgs + ixianLosses.suboids : winningPlan.dial,
        winningPlan.fedaykinDial, ixianLosses);
    }
    const ecazSupportLost = explosion ? ecazSupportInitialCount : settleEcazSupport(winnerFaction);
    for (const { faction, leader } of killedLeaders) {
      leadersInTanks.push({ faction, leaderId: leader.id, name: leader.name, strength: leader.strength });
      if (!usedLeaders.some((entry) => typeof entry === 'string' ? entry === leader.id : entry.leaderId === leader.id && entry.siteId === siteId)) usedLeaders.push({ leaderId: leader.id, siteId });
    }
    const returnedCapturedLeaders = this.settleCapturedLeaders(state, prepared, killedLeaders);
    for (const faction of [aggressorFaction, defenderFaction]) {
      const plan = prepared[faction];
      if (plan.leader && !usedLeaders.some((entry) => typeof entry === 'string' ? entry === plan.leader.id : entry.leaderId === plan.leader.id && entry.siteId === siteId)) usedLeaders.push({ leaderId: plan.leader.id, siteId });
      const directive = options.cardDirectives?.[faction];
      const keepIds = new Set(directive?.keep || []);
      const discardIds = new Set(directive?.discard || []);
      // Ecaz alliance: an ally that loses a decisive battle may keep one Treachery card
      // it played. The card is chosen by the owning player (`options.ecazAllyKeepCardId`)
      // and defaults to the first one played.
      const ecazAllyKeep = faction !== winnerFaction && winnerFaction
        && faction !== 'ecaz' && this.allied(faction, 'ecaz', state.alliances)
        && state.players.some((entry) => entry.faction === 'ecaz');
      const allyKeepId = ecazAllyKeep
        ? (options.ecazAllyKeepCardId && plan.cardIds.includes(options.ecazAllyKeepCardId)
          ? options.ecazAllyKeepCardId : plan.cardIds[0]) : null;
      if (allyKeepId) keepIds.add(allyKeepId);
      for (const cardId of plan.cardIds) {
        const forcedKeep = keepIds.has(cardId);
        const forcedDiscard = discardIds.has(cardId);
        const played = [plan.weapon, plan.defense, plan.battleCard].find((card) => card && card.id === cardId);
        // Expansion cards printed "discard after use" always leave the hand; cards
        // printed "you may keep this card if you win" follow the normal discard rule.
        const alwaysDiscard = !!played?.discardAlways;
        const discard = alwaysDiscard || forcedDiscard || (!forcedKeep && (faction !== winnerFaction || options.winnerKeepsCards === false));
        if (!discard) continue;
        const cardIndex = plan.player.hand.findIndex((card) => card.id === cardId);
        if (cardIndex >= 0) {
          const [removed] = plan.player.hand.splice(cardIndex, 1);
          state.treacheryDiscard.push(removed);
          this.awardEcazPoisonDiscard(state, [removed]);
        }
      }
    }
    let spiceAwarded = 0;
    let strongholdSpiceAwarded = 0;
    if (winnerFaction) {
      spiceAwarded = killedLeaders.reduce((sum, entry) => sum + entry.leader.strength, 0);
      const winner = state.players.find((entry) => entry.faction === winnerFaction);
      const paid = Math.min(spiceAwarded, Math.max(0, Number(state.spiceBank) || 0));
      winner.spice += paid;
      state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) - paid);
      spiceAwarded = paid;
      if (battleAdvantage === 'sietch-tabr') {
          const opponentPlan = winnerFaction === aggressorFaction ? b : a;
          const opponentDial = opponentPlan.dial + opponentPlan.fedaykinDial * 2;
          strongholdSpiceAwarded = Math.min(Math.floor(opponentDial / 2), Math.max(0, Number(state.spiceBank) || 0));
        winner.spice += strongholdSpiceAwarded;
        state.spiceBank -= strongholdSpiceAwarded;
      }
    }
    const techTokenTransfer = winnerFaction && loserFaction ? this.transferTechToken(state, loserFaction, winnerFaction, options.techTokenChoice) : null;
    // Passive leader skills resolved after the battle: the Spice Broker collects from the
    // Bank on a win, and the Rihani Decipherer may take Traitor cards afterwards.
    const winnerLeaderSkill = winnerFaction ? prepared[winnerFaction].leader?.skill : null;
    let leaderSkillSpice = 0;
    if (winnerFaction && winnerLeaderSkill === 'spice-broker') {
      const winner = state.players.find((entry) => entry.faction === winnerFaction);
      leaderSkillSpice = Math.min(2, Math.max(0, Number(state.spiceBank) || 0));
      if (winner && leaderSkillSpice) {
        winner.spice += leaderSkillSpice;
        state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) - leaderSkillSpice);
      }
    }
    const rihaniDecipherer = winnerFaction && winnerLeaderSkill === 'rihani-decipherer' ? winnerFaction : null;
    if (rihaniDecipherer) state.rihaniDeciphererFaction = rihaniDecipherer;
    else state.rihaniDeciphererFaction = null;
    return {
      ok: true, siteId, winner: winnerFaction, loser: loserFaction,
      leaderSkillSpice, rihaniDecipherer, tie: !explosion && score(a, b) === score(b, a), techTokenTransfer,
      winnerLeaderId: winnerFaction ? prepared[winnerFaction].leader?.id || null : null,
      winnerLeaderFaction: winnerFaction ? prepared[winnerFaction].leaderOwnerFaction : null,
      explosion, kwisatzHaderachUsed: [a, b].some((plan) => plan.kwisatzHaderach),
      scores: { [aggressorFaction]: score(a, b), [defenderFaction]: score(b, a) },
      dialed: { [aggressorFaction]: a.dial, [defenderFaction]: b.dial },
      fedaykinDialed: { [aggressorFaction]: a.fedaykinDial, [defenderFaction]: b.fedaykinDial },
      spicePaid: battleSpicePaid, spiceStrength: battleSpiceStrength,
      killedLeaders: killedLeaders.map(({ faction, leader }) => ({ faction, id: leader.id, name: leader.name, strength: leader.strength })),
      spiceAwarded, strongholdSpiceAwarded, worthlessSpiceAwarded, battleSpiceBonus: { [aggressorFaction]: a.battleSpiceBonus, [defenderFaction]: b.battleSpiceBonus }, returnedCapturedLeaders, ecazSupportLost,
      cardsDiscarded: Object.fromEntries([aggressorFaction, defenderFaction].map((faction) => {
        const discarded = faction !== winnerFaction || options.winnerKeepsCards === false;
        if (!discarded) return [faction, []];
        // The Ecaz alliance lets the loser keep one card, so it is not reported/discarded.
        const kept = faction !== winnerFaction && winnerFaction && faction !== 'ecaz'
          && this.allied(faction, 'ecaz', state.alliances) && state.players.some((entry) => entry.faction === 'ecaz')
          ? options.ecazAllyKeepCardId || prepared[faction].cardIds[0] : null;
        return [faction, prepared[faction].cardIds.filter((cardId) => cardId !== kept)];
      })),
      battleCards: battleCardNotices,
      strongholdCard: { advantage: battleAdvantage, dealt: this.strongholdCardFor(state, siteId) },
    };
  },
  transferIxianTypesToTanks(state, army, count) {
    if (army?.faction !== 'ixians') return { cyborgs: 0, suboids: 0 };
    const lost = Math.min(Math.max(0, Math.trunc(Number(count) || 0)), Math.max(0, Number(army.count) || 0));
    const suboids = Math.max(0, Number(army.suboidCount) || 0);
    const cyborgs = Math.max(0, Number(army.cyborgCount) || 0);
    const suboidLoss = Math.min(lost, suboids);
    const cyborgLoss = Math.min(Math.max(0, lost - suboidLoss), cyborgs);
    army.suboidCount = suboids - suboidLoss;
    army.cyborgCount = cyborgs - cyborgLoss;
    const player = state.players.find((entry) => entry.faction === 'ixians');
    if (player) {
      player.suboidTanks = (Number(player.suboidTanks) || 0) + suboidLoss;
      player.cyborgTanks = (Number(player.cyborgTanks) || 0) + cyborgLoss;
    }
    return { cyborgs: cyborgLoss, suboids: suboidLoss };
  },
  removeArmyForBattle(state, siteId, faction, regularCount, fedaykinCount = 0, ixianLosses = null) {
    const army = (state.armies[siteId] || []).find((entry) => entry.faction === faction);
    if (!army) return 0;
    const totalFedaykin = Math.max(0, Number(army.fedaykinCount) || 0);
    const regular = Math.min(Math.max(0, Math.trunc(Number(regularCount) || 0)), Math.max(0, army.count - totalFedaykin));
    const fedaykin = Math.min(Math.max(0, Math.trunc(Number(fedaykinCount) || 0)), totalFedaykin);
    const amount = regular + fedaykin;
    if (!amount) return 0;
    army.count -= amount;
    army.fedaykinCount = totalFedaykin - fedaykin;
    let lostCyborgs = 0;
    let lostSuboids = 0;
    if (faction === 'ixians') {
      const preLossCount = army.count + amount;
      const suboids = Math.max(0, Math.min(preLossCount, Number(army.suboidCount) || 0));
      const cyborgs = Math.max(0, Math.min(preLossCount - suboids, Number(army.cyborgCount) || 0));
      lostCyborgs = ixianLosses ? Math.min(cyborgs, Math.max(0, Math.trunc(Number(ixianLosses.cyborgs) || 0))) : 0;
      lostSuboids = ixianLosses ? Math.min(suboids, Math.max(0, Math.trunc(Number(ixianLosses.suboids) || 0))) : Math.min(regular, suboids);
      if (!ixianLosses) lostCyborgs = Math.min(Math.max(0, regular - lostSuboids), cyborgs);
      army.suboidCount = suboids - lostSuboids;
      army.cyborgCount = cyborgs - lostCyborgs;
    }
    const player = state.players.find((entry) => entry.faction === faction);
    if (player) {
      player.troops = Math.max(0, player.troops - amount);
      player.tanks = (player.tanks || 0) + amount;
      // Every Emperor force is Sardaukar, so the lost force goes to the Sardaukar
      // side of the Tanks: Salusa Secundus and the one-per-round revival cap read it.
      if (player.faction === 'emperor') player.sardaukarTanks = Math.max(0, Number(player.sardaukarTanks) || 0) + amount;
      if (fedaykin) player.fedaykinTanks = (Number(player.fedaykinTanks) || 0) + fedaykin;
      if (faction === 'ixians') {
        player.cyborgTanks = (Number(player.cyborgTanks) || 0) + lostCyborgs;
        player.suboidTanks = (Number(player.suboidTanks) || 0) + lostSuboids;
      }
      player.battleForcesLost = Math.max(0, Number(player.battleForcesLost) || 0) + amount;
      if (player.faction === 'atreides' && player.battleForcesLost >= 7) player.kwisatzHaderachActive = true;
    }
    state.armies[siteId] = state.armies[siteId].filter((entry) => entry.count > 0);
    return amount;
  },
  drawSpiceCard(state) {
    if (!state.spiceDeck.length) {
      const discarded = state.advancedSpiceBlows
        ? [...(state.spiceDiscardA || []), ...(state.spiceDiscardB || []), ...(state.spiceDiscard || [])]
        : state.spiceDiscard.splice(0);
      state.spiceDiscardA = [];
      state.spiceDiscardB = [];
      state.spiceDiscard = [];
      state.lastSpiceSiteA = null;
      state.lastSpiceSiteB = null;
      state.spiceDeck = this.shuffle(discarded, state.rngSeed);
      if (!state.spiceDeck.length) return null;
    }
    return state.spiceDeck.shift();
  },
  discardSpiceCard(state, card) {
    if (!state.advancedSpiceBlows) {
      (state.spiceDiscard || (state.spiceDiscard = [])).push(card);
      return;
    }
    const pile = (Number(state.advancedSpiceBlowCount) || 0) === 0
      ? (state.spiceDiscardA || (state.spiceDiscardA = []))
      : (state.spiceDiscardB || (state.spiceDiscardB = []));
    pile.push(card);
    if (card.site) {
      if (pile === state.spiceDiscardA) state.lastSpiceSiteA = card.site;
      else state.lastSpiceSiteB = card.site;
    }
  },
  placeLittleMaker(state, sites = []) {
    const candidates = this.SPICE_BLOW_DECK.filter((card) => card.site).map((card) => card.site).filter((id) => {
      const site = sites.find((entry) => entry.id === id);
      const occupied = (state.armies[id] || []).some((army) => army.count > 0);
      return site && site.sector !== state.stormSector && !occupied && !(state.spiceOnMap[id] > 0);
    });
    if (!candidates.length) return null;
    const siteId = candidates[this.random(state, candidates.length)];
    const placed = Math.min(10, Math.max(0, state.spiceBank ?? 10));
    state.spiceOnMap[siteId] = (state.spiceOnMap[siteId] || 0) + placed;
    if (Number.isFinite(state.spiceBank)) state.spiceBank -= placed;
    state.lastSpiceSite = siteId;
    return siteId;
  },
  setFremenWormTarget(state, siteId, sites = []) {
    const betweenAdvancedBlows = state?.advancedSpiceBlows && Number(state.advancedSpiceBlowCount) === 1;
    if (!state || state.phase !== 1 || state.spiceBlowResolved && !betweenAdvancedBlows || !state.players?.some((player) => player.faction === 'fremen')) return { ok: false, reason: 'phase' };
    if (siteId === null || siteId === '') { state.fremenWormTarget = null; return { ok: true, siteId: null }; }
    const site = sites.find((entry) => entry.id === siteId);
    if (!site || site.terrain !== 'sand') return { ok: false, reason: 'site' };
    state.fremenWormTarget = siteId;
    return { ok: true, siteId };
  },
  submitGreatMakerVote(state, faction, vote) {
    const pending = state?.pendingGreatMakerVote;
    if (!pending || typeof vote !== 'boolean' || pending.voters?.[pending.index] !== faction) return { ok: false, reason: 'turn' };
    pending.votes.push({ faction, vote });
    pending.index += 1;
    if (pending.index < pending.voters.length) {
      state.active = state.players.findIndex((player) => player.faction === pending.voters[pending.index]);
      return { ok: true, waiting: true, nextFaction: pending.voters[pending.index] };
    }
    const yesVotes = pending.votes.filter((entry) => entry.vote).length;
    const nexus = yesVotes > pending.votes.length / 2;
    if (nexus) {
      state.nexusRound = pending.round;
      state.nexusWindowOpen = true;
    }
    state.pendingGreatMakerVote = null;
    state.active = Number.isInteger(pending.returnActive) ? pending.returnActive : 0;
    return { ok: true, resolved: true, nexus, yesVotes, noVotes: pending.votes.length - yesVotes };
  },
  // --- Treachery expansion action cards (non-battle) ---------------------------
  // A worm drawn for the last Spice Blow card. With advanced spice blows the site
  // also comes off that blow's discard pile.
  devourTopSpiceSite(state, siteId, currentDiscard = null) {
    if (state.advancedSpiceBlows && currentDiscard?.length && currentDiscard[currentDiscard.length - 1]?.site === siteId) {
      currentDiscard.pop();
      if ((Number(state.advancedSpiceBlowCount) || 0) === 0) state.lastSpiceSiteA = null;
      else state.lastSpiceSiteB = null;
    }
    return this.devourWithWorm(state, siteId);
  },
  // Called worms are placed at the end of the Nexus (CALL SANDWORMS / Bless the
  // Maker). Returns one devour result per worm and clears the queue.
  resolveCalledWorms(state) {
    const queue = state?.pendingCalledWorms;
    if (!Array.isArray(queue) || !queue.length) return { ok: true, worms: [] };
    state.pendingCalledWorms = [];
    const worms = queue.map((entry) => {
      const devoured = this.devourWithWorm(state, entry.siteId);
      state.lastSpiceSite = entry.siteId;
      return { siteId: entry.siteId, ...devoured };
    });
    return { ok: true, worms };
  },
  // A Sandworm devours everything in a territory: spice returns to the Bank and the
  // forces go to the Tleilaxu Tanks, unless protected by a Fremen alliance.
  devourWithWorm(state, siteId) {
    const lostSpice = Math.max(0, Number(state.spiceOnMap[siteId]) || 0);
    state.spiceOnMap[siteId] = 0;
    state.spiceBank = (Number(state.spiceBank) || 0) + lostSpice;
    const survivors = [];
    let lostForces = 0;
    for (const army of state.armies[siteId] || []) {
      // Wormriders: the Fremen themselves are never devoured, and a Fremen alliance
      // may extend the protection to an ally.
      if (army.faction === 'fremen') { survivors.push(army); this.recordWormRideForces(state, siteId, [army]); continue; }
      if (this.fremenAlliancePermits(army.faction, 'wormProtection', state.alliances)) { survivors.push(army); continue; }
      const owner = state.players.find((player) => player.faction === army.faction);
      if (!owner) { survivors.push(army); continue; }
      if (army.faction === 'ixians') this.transferIxianTypesToTanks(state, army, army.count);
      owner.troops = Math.max(0, (Number(owner.troops) || 0) - army.count);
      owner.tanks = (Number(owner.tanks) || 0) + army.count;
      lostForces += army.count;
    }
    state.armies[siteId] = survivors;
    this.recordWormRideForces(state, siteId, survivors);
    return { spice: lostSpice, forces: lostForces, survivors: survivors.length };
  },
  // "Thumper" resolves a Spice Blow as though Shai-Hulud had been revealed: the last
  // Spice Blow territory (or the Fremen's chosen sand target) is devoured, then the
  // Nexus opens. `resolveShaiHulud` returns the devoured territory for the log.
  resolveShaiHulud(state, sites = []) {
    const topSpiceSite = state.lastSpiceSite || null;
    const fremenTarget = state.players?.some((player) => player.faction === 'fremen')
      && sites.some((site) => site.id === state.fremenWormTarget && site.terrain === 'sand')
      ? state.fremenWormTarget : null;
    const siteId = fremenTarget || topSpiceSite;
    if (!siteId) return null;
    const devoured = this.devourWithWorm(state, siteId);
    state.lastSpiceSite = siteId;
    return { siteId, ...devoured };
  },
  // "Thumper": play at the start of the Spice Blow phase instead of revealing the
  // next Spice Blow card — a Sandworm appears as though Shai-Hulud had been revealed.
  playThumper(state, faction) {
    const player = state?.players?.find((entry) => entry.faction === faction);
    if (!state || !player || state.phase !== 1 || state.spiceBlowResolved) return { ok: false, reason: 'phase' };
    const index = (player.hand || []).findIndex((card) => card.id === 'thumper');
    if (index < 0) return { ok: false, reason: 'card' };
    const [card] = player.hand.splice(index, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    const worms = this.resolveShaiHulud(state, []);
    state.spiceBlowResolved = true;
    state.nexusRound = state.round;
    state.nexusWindowOpen = true;
    return { ok: true, faction, worms, nexus: true };
  },
  // "Harvester": play right after a spice blow — double the spice in that territory.
  playHarvester(state, faction) {
    const player = state?.players?.find((entry) => entry.faction === faction);
    if (!state || !player || state.phase !== 1 || !state.lastSpiceSite) return { ok: false, reason: 'phase' };
    if (state.harvesterPlayedRound === state.round) return { ok: false, reason: 'used' };
    const index = (player.hand || []).findIndex((card) => card.id === 'harvester');
    if (index < 0) return { ok: false, reason: 'card' };
    const siteId = state.lastSpiceSite;
    const current = Math.max(0, Number(state.spiceOnMap[siteId]) || 0);
    if (!current) return { ok: false, reason: 'spice' };
    const extra = Math.min(current, Math.max(0, Number(state.spiceBank) || 0));
    const [card] = player.hand.splice(index, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    state.spiceOnMap[siteId] = current + extra;
    state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) - extra);
    state.harvesterPlayedRound = state.round;
    return { ok: true, faction, siteId, added: extra, total: state.spiceOnMap[siteId] };
  },
  // "Recruits": played during Revival — all factions double their current free revival
  // rates and the normal revival limit becomes 7 for this round.
  playRecruits(state, faction) {
    const player = state?.players?.find((entry) => entry.faction === faction);
    if (!state || !player || state.phase !== 4) return { ok: false, reason: 'phase' };
    if (state.recruitsRound === state.round) return { ok: false, reason: 'used' };
    const index = (player.hand || []).findIndex((card) => card.id === 'recruits');
    if (index < 0) return { ok: false, reason: 'card' };
    const [card] = player.hand.splice(index, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    state.recruitsRound = state.round;
    return { ok: true, faction, limit: this.REVIVAL_LIMIT_WITH_RECRUITS };
  },
  // "Amal": at the beginning of any phase every player discards half of their spice
  // (rounded up) to the Spice Bank.
  playAmal(state, faction) {
    const player = state?.players?.find((entry) => entry.faction === faction);
    if (!state || !player) return { ok: false, reason: 'faction' };
    const index = (player.hand || []).findIndex((card) => card.id === 'amal');
    if (index < 0) return { ok: false, reason: 'card' };
    const [card] = player.hand.splice(index, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    const lost = {};
    for (const entry of state.players) {
      const half = Math.ceil(Math.max(0, Number(entry.spice) || 0) / 2);
      if (!half) continue;
      entry.spice -= half;
      lost[entry.faction] = half;
      state.spiceBank = (Number(state.spiceBank) || 0) + half;
    }
    return { ok: true, faction, lost };
  },
  resolveSpiceBlow(state, sites = []) {
    const events = [];
    let card = this.drawSpiceCard(state);
    let guard = 0;
    let wormsThisBlow = state.advancedSpiceBlows ? Math.max(0, Number(state.spiceWormsThisPhase) || 0) : 0;
    while (card && guard++ < 12) {
      if (card.site) {
        const siteId = card.site;
        const value = card.spice;
        state.lastSpiceSite = siteId;
        if (sites.find((site) => site.id === siteId)?.sector === state.stormSector) {
          events.push(`Вспышка в ${siteId} закрыта бурей — пряность не размещена.`);
        } else {
          // Discovery Spice Card: existing spice and forces in the territory are
          // destroyed outright before the 6 spice is placed (rulebook p. 12).
          if (card.discovery || String(card.id || '').startsWith('discovery-')) {
            const destroyedSpice = Math.max(0, Number(state.spiceOnMap[siteId]) || 0);
            if (destroyedSpice) {
              state.spiceBank = (state.spiceBank || 0) + destroyedSpice;
              state.spiceOnMap[siteId] = 0;
            }
            let destroyedForces = 0;
            for (const army of (state.armies[siteId] || []).slice()) {
              const owner = state.players.find((player) => player.faction === army.faction);
              const count = Math.max(0, Number(army.count) || 0);
              if (owner && count) {
                owner.troops = Math.max(0, (Number(owner.troops) || 0) - count);
                owner.tanks = (Number(owner.tanks) || 0) + count;
                destroyedForces += count;
              }
            }
            state.armies[siteId] = [];
            const token = this.placeDiscoveryToken(state, card);
            events.push(`Discovery: в ${siteId} уничтожено ${destroyedSpice} пряности и ${destroyedForces} сил, открыт жетон (${token ? 'лицом вниз' : 'жетонов нет'}).`);
          }
          const placed = Math.min(value, Math.max(0, state.spiceBank ?? value));
          state.spiceOnMap[siteId] = (state.spiceOnMap[siteId] || 0) + placed;
          if (Number.isFinite(state.spiceBank)) state.spiceBank -= placed;
          events.push(`Вспышка: ${placed} пряности появились в ${siteId}.`);
        }
        this.discardSpiceCard(state, card);
        break;
      }
      if (card.greatMaker) {
        if (state.round === 1) {
          state.spiceDeck.push(card);
          events.push('В первом раунде карта Great Maker отложена как карта Шай-Хулуда.');
          card = this.drawSpiceCard(state);
          continue;
        }
        wormsThisBlow++;
        state.greatMakerWormRideRound = state.round;
        const currentDiscard = state.advancedSpiceBlows
          ? ((Number(state.advancedSpiceBlowCount) || 0) === 0 ? state.spiceDiscardA : state.spiceDiscardB)
          : null;
        const topSpiceSite = state.advancedSpiceBlows
          ? (currentDiscard?.[currentDiscard.length - 1]?.site || null)
          : state.lastSpiceSite;
        const fremenTarget = wormsThisBlow > 1 && state.players.some((player) => player.faction === 'fremen')
          && sites.some((site) => site.id === state.fremenWormTarget && site.terrain === 'sand')
          ? state.fremenWormTarget : null;
        // CALL SANDWORMS: worms after the first one are placed at the end of the
        // Nexus, so allies protected by an alliance made there are spared.
        if (fremenTarget) {
          (state.pendingCalledWorms || (state.pendingCalledWorms = [])).push({ siteId: fremenTarget, round: state.round });
          events.push(`Фримены призвали червя: в конце Nexus он появится в «${sites.find((site) => site.id === fremenTarget)?.name || fremenTarget}».`);
        } else if (topSpiceSite) {
          const devoured = this.devourTopSpiceSite(state, topSpiceSite, currentDiscard);
          events.push(`Great Maker поглотил ${devoured.spice} пряности и ${devoured.forces} войск в ${topSpiceSite}; Фримены и допущенные союзники защищены.`);
        }
        this.discardSpiceCard(state, card);
        const voters = (state.stormOrder || state.players.map((player) => player.faction))
          .filter((faction, index, order) => state.players.some((player) => player.faction === faction) && order.indexOf(faction) === index);
        state.pendingGreatMakerVote = {
          round: state.round, voters, votes: [], index: 0,
          returnActive: Number.isInteger(state.active) ? state.active : 0, siteId: topSpiceSite,
        };
        if (voters.length) state.active = state.players.findIndex((player) => player.faction === voters[0]);
        events.push('Great Maker: все фракции голосуют в порядке бури, произойдёт ли Nexus; при равенстве голосов Nexus не будет.');
        card = this.drawSpiceCard(state);
        continue;
      }
      if (card.littleMaker) {
        const siteId = this.placeLittleMaker(state, sites);
        if (siteId) events.push(`Little Maker: 10 пряности размещены в ${siteId}.`);
        else events.push('Little Maker: нет свободных маркеров для размещения пряности.');
        this.discardSpiceCard(state, card);
        state.nexusRound = state.round;
        state.nexusWindowOpen = true;
        events.push('Возник Nexus.');
        break;
      }
      if (card.worm) {
        if (state.round === 1) {
          state.spiceDeck.push(card);
          events.push('Песчаный червь в первом раунде проигнорирован.');
          card = this.drawSpiceCard(state);
          continue;
        }
        wormsThisBlow++;
        state.nexusRound = state.round;
        state.nexusWindowOpen = true;
        const currentDiscard = state.advancedSpiceBlows
          ? ((Number(state.advancedSpiceBlowCount) || 0) === 0 ? state.spiceDiscardA : state.spiceDiscardB)
          : null;
        const topSpiceSite = state.advancedSpiceBlows
          ? (currentDiscard?.[currentDiscard.length - 1]?.site || null)
          : state.lastSpiceSite;
        const fremenTarget = wormsThisBlow > 1 && state.players.some((player) => player.faction === 'fremen')
          && sites.some((site) => site.id === state.fremenWormTarget && site.terrain === 'sand')
          ? state.fremenWormTarget : null;
        if (fremenTarget) {
          // CALL SANDWORMS: the Fremen place every worm after the first one at the
          // end of the Nexus, so alliances made in the Nexus already protect allies.
          (state.pendingCalledWorms || (state.pendingCalledWorms = [])).push({ siteId: fremenTarget, round: state.round });
          events.push(`Фримены призвали червя: в конце Nexus он появится в «${sites.find((site) => site.id === fremenTarget)?.name || fremenTarget}».`);
          this.discardSpiceCard(state, card);
          events.push('Возник Nexus.');
          card = this.drawSpiceCard(state);
          continue;
        }
        if (topSpiceSite) {
          const devoured = this.devourTopSpiceSite(state, topSpiceSite, currentDiscard);
          events.push(`Шай-Хулуд поглотил: ${devoured.spice} пряности и ${devoured.forces} войск в ${topSpiceSite}; Фримены и допущенные союзники защищены.`);
        }
        this.discardSpiceCard(state, card);
        events.push('Возник Nexus.');
        card = this.drawSpiceCard(state);
        continue;
      }
      this.discardSpiceCard(state, card);
      card = this.drawSpiceCard(state);
    }
    state.fremenWormTarget = null;
    if (state.advancedSpiceBlows) {
      state.advancedSpiceBlowCount = Math.min(2, (Number(state.advancedSpiceBlowCount) || 0) + 1);
      state.spiceWormsThisPhase = wormsThisBlow;
    }
    return events;
  },
  harvestSpice(state, sites) {
    const events = [];
    for (const site of sites) {
      let available = Math.max(0, Number(state.spiceOnMap[site.id]) || 0);
      if (!available) continue;
      const armies = state.armies[site.id] || [];
      const ecazAlliance = (state.alliances || []).find((alliance) => {
        const members = Array.isArray(alliance) ? alliance : alliance.members || [];
        return members.includes('ecaz');
      });
      const ecazMembers = Array.isArray(ecazAlliance) ? ecazAlliance : ecazAlliance?.members || [];
      const ecazAlly = ecazMembers.find((id) => id !== 'ecaz');
      const ecazArmy = armies.find((army) => army.faction === 'ecaz' && army.count > 0);
      const allyArmy = ecazAlly ? armies.find((army) => army.faction === ecazAlly && army.count > 0) : null;
      const processed = new Set();
      const collectionCapacity = (army, rate) => army.faction === 'ixians'
        ? Math.max(0, army.count - (Number(army.cyborgCount) || 0)) * rate + Math.min(army.count, Number(army.cyborgCount) || 0) * 3
        : army.count * rate;
      if (ecazArmy && allyArmy) {
        const ecazPlayer = state.players.find((p) => p.faction === 'ecaz');
        const allyPlayer = state.players.find((p) => p.faction === ecazAlly);
        const controlsCity = (faction) => ['arrakeen', 'carthag'].some((cityId) => (state.armies[cityId] || []).some((force) => force.faction === faction && force.count > 0));
        const rate = controlsCity('ecaz') || controlsCity(ecazAlly) ? 3 : 2;
        const total = Math.min(available, collectionCapacity(ecazArmy, rate) + collectionCapacity(allyArmy, rate));
        const ecazAmount = Math.floor(total / 2);
        const allyAmount = total - ecazAmount;
        ecazPlayer.spice += ecazAmount;
        allyPlayer.spice += allyAmount;
        available -= total;
        processed.add('ecaz');
        processed.add(ecazAlly);
        events.push(`Эказ и ${ecazAlly} совместно собрали ${total} пряности в области «${site.name}»: Эказ ${ecazAmount}, союзник ${allyAmount}.`);
      }
      for (const army of armies) {
        if (available <= 0) break;
        if (processed.has(army.faction)) continue;
        const player = state.players.find((p) => p.faction === army.faction);
        if (!player) continue;
        const isEcazAllianceMember = army.faction === 'ecaz' || army.faction === ecazAlly;
        const holdsHarvestCity = ['arrakeen', 'carthag'].some((cityId) => (state.armies[cityId] || []).some((force) =>
          force.count > 0 && (force.faction === army.faction || isEcazAllianceMember && (force.faction === 'ecaz' || force.faction === ecazAlly))));
        const rate = holdsHarvestCity ? 3 : 2;
        const amount = Math.min(available, collectionCapacity(army, rate));
        player.spice += amount;
        available -= amount;
        events.push(`${army.faction} собрали ${amount} пряности в области «${site.name}».`);
        // Homeworld Occupied (Southern Hemisphere): half of the Fremen collection
        // goes to the occupier of their homeworld.
        // Giedi Prime High Threshold: +2 spice from the bank once per collection
        // when the Harkonnen collect spice in a desert territory.
        if (army.faction === 'harkonnen' && site.terrain === 'sand' && amount && !state.harkonnenThresholdBonusThisRound
          && !this.lowThresholdActive(state, 'harkonnen')) {
          const bonus = Math.min(2, Math.max(0, Number(state.spiceBank) || 0));
          if (bonus) {
            player.spice += bonus;
            state.spiceBank -= bonus;
            state.harkonnenThresholdBonusThisRound = true;
            events.push(`Харконнены получают +${bonus} пряности из банка по высокому порогу Гиеди Прайм.`);
          }
        }
        const fremenOccupier = army.faction === 'fremen' ? this.homeworldOccupier(state, 'fremen') : null;
        if (fremenOccupier && amount) {
          const share = Math.floor(amount / 2);
          const occupier = state.players.find((entry) => entry.faction === fremenOccupier);
          if (share && occupier) {
            player.spice -= share;
            occupier.spice = (Number(occupier.spice) || 0) + share;
            events.push(`Оккупант «${fremenOccupier}» родного мира Фрименов получает половину сбора: ${share} пряности.`);
          }
        }
      }
      state.spiceOnMap[site.id] = available;
      // Discovery location tokens (rulebook p. 13) pay bonuses during collection.
      for (const entry of state.discoveryOnMap || []) {
        if (!entry.revealed || entry.siteId !== site.id) continue;
        const holders = [...new Set(armies.filter((army) => army.count > 0).map((army) => army.faction))];
        for (const faction of holders) {
          const player = state.players.find((item) => item.faction === faction);
          if (!player) continue;
          if (entry.token.id === 'discovery-charity') {
            const paid = Math.min(2, Math.max(0, Number(state.spiceBank) || 0));
            if (paid) { player.spice += paid; state.spiceBank -= paid; events.push(`${faction}: Дискавери-локация даёт ${paid} пряности из банка.`); }
          }
          if (entry.token.id === 'discovery-steal') {
            const others = state.players.filter((item) => item.faction !== faction && item.spice > 0);
            const stolen = others.reduce((sum, item) => sum + Math.min(1, item.spice), 0);
            for (const item of others) item.spice = Math.max(0, item.spice - 1);
            if (stolen) { player.spice += stolen; events.push(`${faction}: таможня контрабандистов забрала ${stolen} пряности у соперников.`); }
          }
        }
      }
    }
    if (state.advancedCollection) {
      for (const [siteId, income] of [['arrakeen', 2], ['carthag', 2], ['tueks-sietch', 1]]) {
        const occupants = [...new Set((state.armies[siteId] || []).filter((army) => army.count > 0).map((army) => army.faction))];
        for (const faction of occupants) {
          const player = state.players.find((entry) => entry.faction === faction);
          if (!player) continue;
          const paid = Math.min(income, Math.max(0, Number(state.spiceBank) || 0));
          if (!paid) continue;
          player.spice = (Number(player.spice) || 0) + paid;
          state.spiceBank -= paid;
          const strongholdName = sites.find((site) => site.id === siteId)?.name || siteId;
          events.push(`${faction} получили ${paid} пряности из банка за занятие «${strongholdName}».`);
        }
      }
    }
    return events;
  },
  setBeneGesseritPrediction(state, predictedFaction, predictedRound) {
    if (!state || state.phase !== 0 || state.round !== 1 || state.stormStarted) return { ok: false, reason: 'timing' };
    const bene = state.players?.find((player) => player.faction === 'bene-gesserit');
    const round = Number(predictedRound);
    if (!bene) return { ok: false, reason: 'faction' };
    if (bene.prediction) return { ok: false, reason: 'used' };
    if (!state.players.some((player) => player.faction === predictedFaction) || predictedFaction === 'bene-gesserit' || !Number.isInteger(round) || round < 1 || round > 10) return { ok: false, reason: 'choice' };
    bene.prediction = { faction: predictedFaction, round };
    return { ok: true, prediction: { ...bene.prediction } };
  },
  checkVictory(state, sites) {
    const strongholds = sites.filter((site) => site.city).map((site) => site.id);
    const held = new Map(state.players.map((p) => [p.faction, new Set()]));
    for (const siteId of strongholds) {
      for (const army of state.armies[siteId] || []) if (army.count > 0) held.get(army.faction)?.add(siteId);
    }
    const threshold = state.players.length === 2 ? 4 : 3;
    const parent = new Map(state.players.map((player) => [player.faction, player.faction]));
    const root = (id) => { const p = parent.get(id); if (!p || p === id) return p; const r = root(p); parent.set(id, r); return r; };
    for (const alliance of state.alliances || []) {
      const members = Array.isArray(alliance) ? alliance : alliance.members;
      if (Array.isArray(members) && members.length === 2 && parent.has(members[0]) && parent.has(members[1])) parent.set(root(members[1]), root(members[0]));
    }
    const coalitions = new Map();
    for (const player of state.players) {
      const key = root(player.faction);
      if (!coalitions.has(key)) coalitions.set(key, { factions: [], sites: new Set(), occupiedSites: new Set() });
      coalitions.get(key).factions.push(player.faction);
    }
    for (const siteId of strongholds) {
      const occupants = (state.armies[siteId] || []).filter((army) => army.count > 0);
      if (!occupants.length) continue;
      const roots = new Set(occupants.map((army) => root(army.faction)));
      for (const key of roots) coalitions.get(key)?.occupiedSites.add(siteId);
      // A stronghold is controlled by one faction or allied coalition only when
      // no forces from a rival coalition are present there.
      if (roots.size === 1) coalitions.get([...roots][0])?.sites.add(siteId);
    }
    for (const group of coalitions.values()) {
      group.techTokenStronghold = group.factions.some((faction) => this.TECH_TOKEN_IDS.every((token) => state.techTokens?.[token] === faction)) ? 1 : 0;
    }
    const qualifiedGroups = [];
    for (const group of coalitions.values()) {
      const strongholdCount = group.sites.size + group.techTokenStronghold;
      const ecazAlly = group.factions.find((id) => id !== 'ecaz' && this.allied('ecaz', id, state.alliances));
      const ecazSharedStrongholds = group.factions.includes('ecaz') && ecazAlly
        ? [...(held.get('ecaz') || [])].filter((siteId) => held.get(ecazAlly)?.has(siteId)).length : 0;
      const ecazCoOccupied = ecazSharedStrongholds >= 3;
      // Ecaz Homeworld advantage: an alliance with Ecaz may win by co-occupying at
      // least one stronghold and occupying two other factions' homeworlds.
      const ecazHomeworlds = group.factions.includes('ecaz') && ecazAlly
        ? this.homeworldIds(state).filter((worldId) => {
          const owner = this.homeworldOwner(worldId, state);
          return owner !== 'ecaz' && !group.factions.includes(owner)
            && group.factions.includes(this.homeworldOccupier(state, owner, worldId));
        }).length : 0;
      // "... by co-occupying at least one stronghold and occupying two other
      // factions' homeworlds."
      const ecazHomeworldVictory = ecazSharedStrongholds >= 1 && ecazHomeworlds >= 2;
      const required = group.factions.length > 1 ? 4 : threshold;
      if (ecazCoOccupied || ecazHomeworldVictory || strongholdCount >= required) {
        qualifiedGroups.push({
          factions: group.factions,
          winner: {
            factions: group.factions,
            reason: ecazHomeworldVictory ? 'ecaz-homeworlds' : group.factions.length > 1 ? 'alliance' : 'strongholds',
            count: ecazCoOccupied ? Math.max(3, strongholdCount) : strongholdCount,
            ...(ecazHomeworldVictory ? { homeworlds: ecazHomeworlds } : {}),
          },
          group,
        });
      }
    }
    if (qualifiedGroups.length) {
      const bene = state.players.find((player) => player.faction === 'bene-gesserit');
      const prediction = bene?.prediction;
      const predicted = prediction && prediction.round === state.round
        ? qualifiedGroups.find((entry) => entry.factions.includes(prediction.faction)) : null;
      if (predicted) {
        state.winner = { factions: ['bene-gesserit'], reason: 'prediction', count: predicted.group.sites.size, predictedFaction: prediction.faction };
      } else {
        const stormOrder = Array.isArray(state.stormOrder) ? state.stormOrder : state.players.map((player) => player.faction);
        const rank = (faction) => {
          const index = stormOrder.indexOf(faction);
          return index < 0 ? Number.MAX_SAFE_INTEGER : index;
        };
        qualifiedGroups.sort((a, b) => Math.min(...a.factions.map(rank)) - Math.min(...b.factions.map(rank)));
        state.winner = qualifiedGroups[0].winner;
      }
    }
    const lastRound = Math.max(1, Math.trunc(Number(state.maxRounds) || 10));
    if (!state.winner && state.round >= lastRound) {
      const hasGuild = state.players.some((player) => player.faction === 'guild');
      const fremen = state.players.find((player) => player.faction === 'fremen');
      if (!hasGuild) {
        // The default end-of-game rule awards the win to the Fremen when the Guild
        // is absent; if both are absent, the most-occupied stronghold total wins.
        if (fremen) {
          const alliance = (state.alliances || []).find((entry) => {
            const members = Array.isArray(entry) ? entry : entry.members;
            return Array.isArray(members) && members.includes('fremen');
          });
          const members = Array.isArray(alliance) ? alliance
            : Array.isArray(alliance?.members) ? alliance.members : ['fremen'];
          state.winner = {
            factions: members.filter((id) => state.players.some((player) => player.faction === id)),
            reason: 'fremen-default', count: 0,
          };
        } else {
          const highest = Math.max(0, ...[...coalitions.values()].map((group) => group.occupiedSites.size));
          const winners = [...coalitions.values()].filter((group) => group.occupiedSites.size === highest);
          state.winner = {
            factions: winners.flatMap((group) => group.factions),
            reason: 'default-strongholds', count: highest,
          };
        }
      } else if (fremen) {
        // When both named end-game powers could apply, resolve the Fremen's
        // specific territorial win before the Guild's general stall win.
        const fremenAlliance = (state.alliances || []).find((alliance) => {
          const members = Array.isArray(alliance) ? alliance : alliance.members;
          return Array.isArray(members) && members.includes('fremen');
        });
        const allies = Array.isArray(fremenAlliance) ? fremenAlliance
          : Array.isArray(fremenAlliance?.members) ? fremenAlliance.members : ['fremen'];
        // The project rulebook permits the Fremen, their ally, or no faction
        // to occupy either Sietch Tabr or Cave of Birds.
        const fremenOrAllyOrEmpty = (siteId) => (state.armies[siteId] || [])
          .every((army) => army.count <= 0 || army.faction === 'fremen' || this.allied('fremen', army.faction, state.alliances));
        // The listed factions block Tuek's Sietch only when they are not allied
        // with the Fremen, as stated on the Fremen faction sheet in this project.
        const restrictedTuekOccupier = (state.armies['tueks-sietch'] || []).some((army) => army.count > 0
          && ['atreides', 'harkonnen', 'richese', 'emperor'].includes(army.faction)
          && !this.allied('fremen', army.faction, state.alliances));
        if (fremenOrAllyOrEmpty('sietch-tabr') && fremenOrAllyOrEmpty('cave-birds') && !restrictedTuekOccupier) {
          state.winner = {
            factions: allies.filter((id) => state.players.some((player) => player.faction === id)),
            reason: 'fremen-endgame', count: 2,
          };
        }
      }
      if (!state.winner && hasGuild) {
        const guildCoalition = [...coalitions.values()].find((group) => group.factions.includes('guild'));
        const strongestRival = Math.max(0, ...[...coalitions.values()]
          .filter((group) => !group.factions.includes('guild'))
          .map((group) => group.sites.size + (group.techTokenStronghold || 0)));
        const guildStrongholds = (guildCoalition?.sites.size || 0) + (guildCoalition?.techTokenStronghold || 0);
        if (guildCoalition && guildStrongholds >= strongestRival) {
          state.winner = { factions: guildCoalition.factions, reason: 'guild-endgame', count: guildStrongholds };
        }
      }
    }
    return state.winner;
  },
  distance(from, to, blocked = new Set()) {
    if (from === to) return 0;
    const queue = [[from, 0]];
    const seen = new Set([from]);
    while (queue.length) {
      const [current, distance] = queue.shift();
      const neighbors = new Set([...(this.ADJACENCY[current] || []), ...Object.entries(this.ADJACENCY).filter(([, links]) => links.includes(current)).map(([id]) => id)]);
      for (const next of neighbors) {
        if (seen.has(next) || blocked.has(next)) continue;
        if (next === to) return distance + 1;
        seen.add(next);
        queue.push([next, distance + 1]);
      }
    }
    return Infinity;
  },
  distanceWithIxianStronghold(state, from, to, blocked = new Set()) {
    if (from !== 'hidden-mobile-stronghold' && to !== 'hidden-mobile-stronghold') return this.distance(from, to, blocked);
    const territory = state?.hiddenMobileStrongholdSiteId;
    if (!territory) return Infinity;
    if (from === 'hidden-mobile-stronghold' && to === 'hidden-mobile-stronghold') return 0;
    if (from === 'hidden-mobile-stronghold') return 1 + this.distance(territory, to, blocked);
    return 1 + this.distance(from, territory, blocked);
  },
  allied(factionA, factionB, alliances = []) {
    return alliances.some((alliance) => {
      const members = Array.isArray(alliance) ? alliance : alliance.members;
      return Array.isArray(members) && members.includes(factionA) && members.includes(factionB);
    });
  },
  rideGreatMakerReserves(state, count, siteId, sites = []) {
    const player = state?.players?.find((entry) => entry.faction === 'fremen');
    const amount = Number(count);
    if (!state || state.phase !== 5 || !player || state.greatMakerWormRideRound !== state.round) return { ok: false, reason: 'phase' };
    if (player.greatMakerReservesRiddenRound === state.round) return { ok: false, reason: 'used' };
    if (!Number.isInteger(amount) || amount < 1 || amount > Math.max(0, Number(player.reserve) || 0)) return { ok: false, reason: 'reserve' };
    const site = sites.find((entry) => entry.id === siteId);
    if (!site || !this.canEnter(state, 'fremen', siteId, sites, true)) return { ok: false, reason: 'blocked' };
    if (state.choamMovementBlock?.round === state.round && state.choamMovementBlock?.phase === state.phase
      && state.choamMovementBlock.target === 'fremen' && state.choamMovementBlock.site === siteId) return { ok: false, reason: 'choam-blocked' };
    const stormLoss = site.terrain === 'sand' && site.sector === state.stormSector ? Math.ceil(amount / 2) : 0;
    const survivors = amount - stormLoss;
    player.reserve -= amount;
    player.troops = Math.max(0, Number(player.troops) || 0) + survivors;
    player.tanks = Math.max(0, Number(player.tanks) || 0) + stormLoss;
    player.greatMakerReservesRiddenRound = state.round;
    if (survivors) {
      const armies = state.armies[siteId] || (state.armies[siteId] = []);
      const army = armies.find((entry) => entry.faction === 'fremen');
      if (army) army.count = (Number(army.count) || 0) + survivors;
      else armies.push({ faction: 'fremen', count: survivors, fedaykinCount: 0 });
    }
    const terror = this.checkMoritaniTerrorEntry(state, 'fremen', siteId, survivors, sites);
    const ambassador = survivors ? this.checkEcazAmbassadorEntry(state, 'fremen', siteId, survivors, sites) : { ok: false };
    return { ok: true, count: amount, survivingCount: survivors, stormLoss, siteId, wormRide: true,
      ...(terror.ok ? { terror: terror.pending } : {}), ...(ambassador.ok ? { ambassador: ambassador.tokenFaction } : {}) };
  },
  setAlliance(state, faction, allyFaction = null) {
    if (!state || state.phase !== 1 || !state.spiceBlowResolved || state.nexusRound !== state.round || state.nexusWindowOpen === false) return { ok: false, reason: 'nexus' };
    if (!state.players?.some((player) => player.faction === faction) || faction === allyFaction) return { ok: false, reason: 'faction' };
    const alliances = state.alliances || (state.alliances = []);
    const current = alliances.find((entry) => {
      const members = Array.isArray(entry) ? entry : entry.members;
      return Array.isArray(members) && members.includes(faction);
    });
    if (allyFaction === null || allyFaction === '') {
      if (!current) return { ok: false, reason: 'not-allied' };
      const members = Array.isArray(current) ? current : current.members;
      state.alliances = alliances.filter((entry) => entry !== current);
      return { ok: true, broken: members.slice() };
    }
    if (!state.players.some((player) => player.faction === allyFaction)) return { ok: false, reason: 'faction' };
    // Homeworlds: "No player may enter into an alliance with any faction whose
    // forces occupy their homeworld."
    if (this.homeworldOccupier(state, faction) === allyFaction || this.homeworldOccupier(state, allyFaction) === faction) {
      return { ok: false, reason: 'occupier' };
    }
    if (this.allied(faction, allyFaction, alliances)) return { ok: true, unchanged: true, factions: [faction, allyFaction] };
    const existing = [faction, allyFaction].map((id) => alliances.find((entry) => {
      const members = Array.isArray(entry) ? entry : entry.members;
      return Array.isArray(members) && members.includes(id);
    }));
    if (existing.some(Boolean)) return { ok: false, reason: 'already-allied' };
    if (alliances.length >= 2) return { ok: false, reason: 'limit' };
    const alliance = [faction, allyFaction];
    alliances.push(alliance);
    return { ok: true, factions: alliance };
  },
  setFremenAlliancePermission(state, faction, benefit, enabled) {
    const validBenefits = new Set(['wormProtection', 'wormRide', 'freeRevival']);
    if (!state || state.phase !== 1 || !state.spiceBlowResolved || state.nexusRound !== state.round || state.nexusWindowOpen === false || !validBenefits.has(benefit) || faction === 'fremen') return { ok: false, reason: 'invalid' };
    const alliances = state.alliances || (state.alliances = []);
    const index = alliances.findIndex((entry) => {
      const members = Array.isArray(entry) ? entry : entry.members;
      return Array.isArray(members) && members.includes('fremen') && members.includes(faction);
    });
    if (index < 0) return { ok: false, reason: 'alliance' };
    let alliance = alliances[index];
    if (Array.isArray(alliance)) {
      const members = alliance.slice();
      const fremenPermissions = {};
      for (const member of members) if (member !== 'fremen') fremenPermissions[member] = { wormProtection: true, wormRide: true, freeRevival: true };
      alliance = { members, fremenPermissions };
      alliances[index] = alliance;
    }
    alliance.fremenPermissions ||= {};
    alliance.fremenPermissions[faction] ||= { wormProtection: false, wormRide: false, freeRevival: false };
    alliance.fremenPermissions[faction][benefit] = !!enabled;
    return { ok: true, faction, benefit, enabled: !!enabled };
  },
  fremenAlliancePermits(faction, benefit, alliances = []) {
    if (faction === 'fremen') return true;
    const alliance = alliances.find((entry) => {
      const members = Array.isArray(entry) ? entry : entry.members;
      return Array.isArray(members) && members.includes('fremen') && members.includes(faction);
    });
    if (!alliance) return false;
    if (Array.isArray(alliance)) return true;
    const settings = alliance.fremenPermissions || alliance.permissions?.fremen || {};
    const playerSettings = settings[faction];
    return playerSettings === true || playerSettings?.[benefit] === true || settings[benefit] === true;
  },
  recordWormRideForces(state, siteId, armies) {
    const protectedArmies = (armies || []).filter((army) => Number(army.count) > 0
      && this.fremenAlliancePermits(army.faction, 'wormProtection', state.alliances));
    if (!protectedArmies.length) return [];
    state.wormRideSites ||= [];
    if (!state.wormRideSites.includes(siteId)) state.wormRideSites.push(siteId);
    state.wormRideForces ||= {};
    state.wormRideForces[siteId] ||= {};
    for (const army of protectedArmies) {
      state.wormRideForces[siteId][army.faction] = Math.max(
        Number(state.wormRideForces[siteId][army.faction]) || 0,
        Math.max(0, Number(army.count) || 0),
      );
    }
    return protectedArmies.map((army) => army.faction);
  },
  fremenFreeRevivalLimit(player, alliances = []) {
    if (!player) return 0;
    return this.fremenAlliancePermits(player.faction, 'freeRevival', alliances)
      ? Math.max(3, Number(player.freeRevival) || 0)
      : Math.max(0, Number(player.freeRevival) || 0);
  },
  canEnter(state, factionId, siteId, sites, allowFremenStorm = false) {
    const site = sites.find((entry) => entry.id === siteId);
    if (!site || siteId === 'hidden-mobile-stronghold' && (!state.hiddenMobileStrongholdSiteId || factionId !== 'ixians')
      || (site.sector === state.stormSector && !(allowFremenStorm && factionId === 'fremen'))) return false;
    const occupants = (state.armies[siteId] || []).filter((army) => army.count > 0 && army.faction !== factionId);
    const ecazSide = (id) => id === 'ecaz' || this.allied('ecaz', id, state.alliances);
    const occupantGroups = new Set(occupants.map((army) => ecazSide(army.faction) ? 'ecaz-alliance' : army.faction));
    const enteringGroup = ecazSide(factionId) ? 'ecaz-alliance' : factionId;
    if (site.city && occupantGroups.size >= 2 && !occupantGroups.has(enteringGroup)) return false;
    if (siteId !== 'polar-sink' && occupants.some((army) => this.allied(factionId, army.faction, state.alliances)
      && factionId !== 'ecaz' && army.faction !== 'ecaz'
      && !(siteId === 'hidden-mobile-stronghold' && factionId === 'bene-gesserit' && army.faction === 'ixians'))) return false;
    return true;
  },
  shipForces(state, factionId, siteId, count, sites, fedaykinCount = 0, options = {}) {
    const player = state.players.find((entry) => entry.faction === factionId);
    const site = sites.find((entry) => entry.id === siteId);
    const amount = Math.trunc(Number(count));
    const fedaykin = Math.trunc(Number(fedaykinCount) || 0);
    const ixianForceType = factionId === 'ixians' ? (options?.ixianForceType || 'suboid') : null;
    const ixianTypeReserve = ixianForceType === 'cyborg' ? Number(player?.cyborgReserve) || 0
      : ixianForceType === 'suboid' ? Number(player?.suboidReserve) || 0 : 0;
    const regularReserve = (Number(player?.reserve) || 0) - (Number(player?.fedaykinReserve) || 0);
    const solarisCardId = options?.solarisCardId || null;
    const solarisCard = solarisCardId ? player?.hand?.find((card) => card.id === solarisCardId && (
      (card.type === 'action' && card.id.startsWith('solaris')) || (factionId === 'bene-gesserit' && card.type === 'worthless')
    )) : null;
    if (state.phase !== 5 || !player || !site || !Number.isFinite(amount) || amount < 1 || fedaykin < 0 || fedaykin > amount || (factionId !== 'fremen' && fedaykin > 0) || (factionId === 'ixians' && !['cyborg', 'suboid'].includes(ixianForceType))) return { ok: false, reason: 'invalid' };
    if (solarisCardId && (!solarisCard || factionId === 'guild')) return { ok: false, reason: 'card' };
    if (player.shipmentBlockedThisRound) return { ok: false, reason: 'blockade' };
    if (player.shipmentUsed) return { ok: false, reason: 'used' };
    if (amount - fedaykin > regularReserve || fedaykin > (Number(player.fedaykinReserve) || 0)
      || factionId === 'ixians' && amount > ixianTypeReserve) return { ok: false, reason: 'reserve' };
    const stormEntry = site.sector === state.stormSector && factionId === 'fremen';
    if (state.moritaniAftermathSites?.includes(siteId)) return { ok: false, reason: 'atomics-aftermath' };
    if (!this.canEnter(state, factionId, siteId, sites, stormEntry)) return { ok: false, reason: 'blocked' };
    // Southern Hemisphere Low Threshold: no advantage to ship on Arrakis, and the
    // Occupied effect sends half of the collected spice to the occupier.
    const fremenFree = factionId === 'fremen' && this.distance('great-flat', siteId) <= 2;
    const baseCost = site.city ? 1 : 2;
    // Guild allies ship at the Guild tariff (half price), per the Guild homeworld sheet.
    const guildAlly = factionId !== 'guild' && this.allied(factionId, 'guild', state.alliances);
    const guildRate = factionId === 'guild' || guildAlly;
    const cost = fremenFree ? 0 : (guildRate || solarisCard) ? Math.ceil(amount * baseCost / 2) : amount * baseCost;
    if (player.spice < cost) return { ok: false, reason: 'spice', cost };
    player.spice -= cost;
    const guild = state.players.find((entry) => entry.faction === 'guild');
    // Junction Low Threshold / Occupied: the Guild keeps half (rounded up) of
    // shipping payments and the occupier takes the rest (rounded down).
    const junctionOccupier = this.homeworldOccupier(state, 'guild');
    const junctionSplit = junctionOccupier || this.lowThresholdActive(state, 'guild');
    if (cost && factionId !== 'guild' && guild && !solarisCard) {
      if (junctionSplit) {
        const guildPart = Math.ceil(cost / 2);
        const rest = cost - guildPart;
        guild.spice += guildPart;
        const occupier = junctionOccupier ? state.players.find((entry) => entry.faction === junctionOccupier) : null;
        if (rest && occupier) occupier.spice += rest;
        else state.spiceBank = (Number(state.spiceBank) || 0) + rest;
      } else guild.spice += cost;
    } else if (cost) state.spiceBank = (state.spiceBank || 0) + cost;
    if (solarisCard) {
      player.hand = player.hand.filter((card) => card.id !== solarisCard.id);
      (state.treacheryDiscard || (state.treacheryDiscard = [])).push(solarisCard);
    }
    // Bene Gesserit Spiritual Advisors: whenever another faction ships onto Dune, the
    // Bene Gesserit may deploy one advisor into that territory for free.
    if (factionId !== 'bene-gesserit' && state.players.some((entry) => entry.faction === 'bene-gesserit')) {
      state.bgAdvisorOpportunities = [...(state.bgAdvisorOpportunities || []).filter((entry) => entry.round === state.round), { round: state.round, siteId, fromFaction: factionId }];
    }
    const stormLoss = stormEntry && site.terrain === 'sand' ? Math.ceil(amount / 2) : 0;
    const fedaykinLost = Math.max(0, stormLoss - (amount - fedaykin));
    const survivingCount = amount - stormLoss;
    const survivingFedaykin = fedaykin - fedaykinLost;
    player.reserve -= amount;
    // All five Sardaukar count as Emperor reserves, so a shipment takes them from
    // the Sardaukar pile too (Salusa Secundus counts that pile).
    if (factionId === 'emperor') player.sardaukarReserve = Math.max(0, (Number(player.sardaukarReserve) || 0) - amount);
    if (factionId === 'ixians') player[`${ixianForceType}Reserve`] = Math.max(0, ixianTypeReserve - amount);
    player.troops += survivingCount;
    player.tanks = (Number(player.tanks) || 0) + stormLoss;
    player.fedaykinReserve = Math.max(0, (Number(player.fedaykinReserve) || 0) - fedaykin);
    if (fedaykinLost) player.fedaykinTanks = (Number(player.fedaykinTanks) || 0) + fedaykinLost;
    const list = state.armies[siteId] || (state.armies[siteId] = []);
    const army = list.find((entry) => entry.faction === factionId);
    if (survivingCount && army) {
      army.count += survivingCount;
      army.fedaykinCount = (Number(army.fedaykinCount) || 0) + survivingFedaykin;
      if (factionId === 'ixians') army[`${ixianForceType}Count`] = (Number(army[`${ixianForceType}Count`]) || 0) + survivingCount;
    } else if (survivingCount) list.push({
      faction: factionId, count: survivingCount, fedaykinCount: survivingFedaykin,
      ...(factionId === 'ixians' ? { cyborgCount: ixianForceType === 'cyborg' ? survivingCount : 0, suboidCount: ixianForceType === 'suboid' ? survivingCount : 0 } : {}),
    });
    player.shipmentUsed = true;
    if (factionId !== 'guild') state.techTokenShipmentTriggered = true;
    const terror = this.checkMoritaniTerrorEntry(state, factionId, siteId, survivingCount, sites);
    const ambassador = survivingCount ? this.checkEcazAmbassadorEntry(state, factionId, siteId, sites) : { ok: false };
    return { ok: true, count: amount, deployedCount: survivingCount, stormLoss, ...(factionId === 'ixians' ? { ixianForceType } : {}), ...(fedaykin ? { fedaykinCount: fedaykin } : {}), cost, recipient: cost && factionId !== 'guild' && !solarisCard && state.players.some((entry) => entry.faction === 'guild') ? 'guild' : 'bank', ...(solarisCard ? { solaris: true } : {}), ...(terror.ok ? { terror: terror.pending } : {}), ...(ambassador.ok ? { ambassador: ambassador.tokenFaction } : {}) };
  },
  moveForces(state, factionId, fromSiteId, toSiteId, count, sites, fedaykinCount = 0, options = {}) {
    const player = state.players.find((entry) => entry.faction === factionId);
    const source = (state.armies[fromSiteId] || []).find((entry) => entry.faction === factionId);
    const ixianCyborgMove = factionId === 'ixians' && options.ixianCyborgCount !== undefined
      ? Math.trunc(Number(options.ixianCyborgCount)) : 0;
    const ixianSuboidMove = factionId === 'ixians' && options.ixianSuboidCount !== undefined
      ? Math.trunc(Number(options.ixianSuboidCount)) : 0;
    const ixianTypedMove = factionId === 'ixians' && options.ixianCyborgCount !== undefined && options.ixianSuboidCount !== undefined;
    const amount = ixianTypedMove ? ixianCyborgMove + ixianSuboidMove : Math.trunc(Number(count));
    const sourceCyborgs = Math.max(0, Number(source?.cyborgCount) || 0);
    const sourceSuboids = Math.max(0, Number(source?.suboidCount) || 0);
    const cyborgsToMove = factionId === 'ixians'
      ? ixianTypedMove ? ixianCyborgMove : Math.max(0, amount - Math.min(amount, sourceSuboids)) : 0;
    const suboidsToMove = factionId === 'ixians'
      ? ixianTypedMove ? ixianSuboidMove : Math.min(amount, sourceSuboids) : 0;
    const fedaykin = Math.trunc(Number(fedaykinCount) || 0);
    const sourceFedaykin = Number(source?.fedaykinCount) || 0;
    if (state.phase !== 5 || !player || !source || !Number.isFinite(amount) || amount < 1 || amount > source.count || fedaykin < 0 || fedaykin > amount || fedaykin > sourceFedaykin || (factionId !== 'fremen' && fedaykin > 0) || amount - fedaykin > source.count - sourceFedaykin || fromSiteId === toSiteId) return { ok: false, reason: 'invalid' };
    if (factionId === 'ixians' && (cyborgsToMove < 0 || cyborgsToMove > sourceCyborgs || suboidsToMove < 0 || suboidsToMove > sourceSuboids || cyborgsToMove + suboidsToMove !== amount)) return { ok: false, reason: 'ixian-force-count' };
    if (state.choamMovementBlock?.round === state.round && state.choamMovementBlock?.phase === state.phase && state.choamMovementBlock.target === factionId && state.choamMovementBlock.site === toSiteId) return { ok: false, reason: 'choam-blocked' };
    if (player.movementUsed && !player.harjMovementReady) return { ok: false, reason: 'used' };
    const isHarjMovement = !!player.harjMovementReady;
    const blocked = new Set(sites.filter((site) => {
      if (site.sector === state.stormSector) return true;
      const occupants = (state.armies[site.id] || []).filter((army) => army.faction !== factionId && army.count > 0);
      if (site.id !== 'polar-sink' && occupants.some((army) => this.allied(factionId, army.faction, state.alliances)
        && factionId !== 'ecaz' && army.faction !== 'ecaz')) return true;
      const otherFactions = new Set(occupants.map((army) => (army.faction === 'ecaz' || this.allied('ecaz', army.faction, state.alliances)) ? 'ecaz-alliance' : army.faction));
      return site.city && otherFactions.size >= 2;
    }).map((site) => site.id));
    if (blocked.has(fromSiteId) && sites.find((site) => site.id === fromSiteId)?.sector === state.stormSector) return { ok: false, reason: 'storm' };
    const hasOrnithopters = ['arrakeen', 'carthag'].some((id) => (state.armies[id] || []).some((army) => army.faction === factionId && army.count > 0));
    const wormRideSiteActive = state.nexusRound === state.round
      && Array.isArray(state.wormRideSites) && state.wormRideSites.includes(fromSiteId)
      && this.fremenAlliancePermits(factionId, 'wormRide', state.alliances);
    const wormRideRecordsSite = Object.prototype.hasOwnProperty.call(state.wormRideForces || {}, fromSiteId);
    const wormRideAvailable = wormRideRecordsSite
      ? Math.max(0, Number(state.wormRideForces[fromSiteId]?.[factionId]) || 0)
      : Math.max(0, Number(source?.count) || 0);
    if (wormRideSiteActive && wormRideRecordsSite && amount > wormRideAvailable) {
      return { ok: false, reason: 'worm-ride-forces', available: wormRideAvailable };
    }
    const wormRide = wormRideSiteActive && (!wormRideRecordsSite || wormRideAvailable > 0);
    const destinationSite = sites.find((site) => site.id === toSiteId);
    const stormWalk = !wormRide && factionId === 'fremen' && destinationSite?.sector === state.stormSector;
    if (stormWalk) blocked.delete(toSiteId);
    const normalRange = Math.max(hasOrnithopters ? 3 : 1, factionId === 'fremen' ? 2 : 1, factionId === 'ixians' && cyborgsToMove > 0 ? 2 : 1);
    const kulonBonus = !wormRide && !stormWalk ? Math.max(0, Number(player.choamKulonBonus) || 0) : 0;
    const range = wormRide ? Infinity : stormWalk ? 1 : normalRange + kulonBonus;
    const distance = this.distanceWithIxianStronghold(state, fromSiteId, toSiteId, blocked);
    if (!wormRide && distance > range) return { ok: false, reason: 'range', distance, range };
    const destinationOccupants = (state.armies[toSiteId] || []).filter((army) => army.count > 0 && army.faction !== factionId);
    const hiddenMobileEntry = toSiteId === 'hidden-mobile-stronghold'
      && (factionId === 'ixians' || fromSiteId === state.hiddenMobileStrongholdSiteId || wormRide && factionId === 'fremen');
    const destinationAllowed = wormRide
      ? !!destinationSite && (!destinationSite.city || destinationOccupants.length < 2)
        && (toSiteId === 'polar-sink' || !destinationOccupants.some((army) => this.allied(factionId, army.faction, state.alliances) && factionId !== 'ecaz' && army.faction !== 'ecaz'))
      : toSiteId === 'hidden-mobile-stronghold'
        ? hiddenMobileEntry && !!state.hiddenMobileStrongholdSiteId && (!destinationSite.city || destinationOccupants.length < 2)
          && !destinationOccupants.some((army) => this.allied(factionId, army.faction, state.alliances) && factionId !== 'ecaz' && army.faction !== 'ecaz')
        : this.canEnter(state, factionId, toSiteId, sites, stormWalk);
    if (!destinationAllowed) return { ok: false, reason: 'blocked' };
    if (wormRideRecordsSite) {
      const remainingEligible = Math.max(0, wormRideAvailable - amount);
      if (remainingEligible) state.wormRideForces[fromSiteId][factionId] = remainingEligible;
      else delete state.wormRideForces[fromSiteId][factionId];
    }
    source.count -= amount;
    source.fedaykinCount = sourceFedaykin - fedaykin;
    if (factionId === 'ixians') {
      source.cyborgCount = sourceCyborgs - cyborgsToMove;
      source.suboidCount = sourceSuboids - suboidsToMove;
    }
    const stormLoss = (wormRide || stormWalk) && destinationSite.terrain === 'sand' && destinationSite.sector === state.stormSector ? Math.ceil(amount / 2) : 0;
    const fedaykinLost = Math.max(0, stormLoss - (amount - fedaykin));
    const survivingCount = amount - stormLoss;
    const survivingFedaykin = fedaykin - fedaykinLost;
    if (stormLoss) {
      player.troops = Math.max(0, (Number(player.troops) || 0) - stormLoss);
      player.tanks = (Number(player.tanks) || 0) + stormLoss;
      if (factionId === 'fremen' && fedaykinLost) player.fedaykinTanks = (Number(player.fedaykinTanks) || 0) + fedaykinLost;
    }
    const list = state.armies[toSiteId] || (state.armies[toSiteId] = []);
    const destination = list.find((entry) => entry.faction === factionId);
    if (survivingCount && destination) {
      destination.count += survivingCount;
      destination.fedaykinCount = (Number(destination.fedaykinCount) || 0) + survivingFedaykin;
      if (factionId === 'ixians') {
        destination.cyborgCount = (Number(destination.cyborgCount) || 0) + cyborgsToMove;
        destination.suboidCount = (Number(destination.suboidCount) || 0) + suboidsToMove;
      }
    } else if (survivingCount) list.push({
      faction: factionId, count: survivingCount, fedaykinCount: survivingFedaykin,
      ...(factionId === 'ixians' ? { cyborgCount: cyborgsToMove, suboidCount: suboidsToMove } : {}),
    });
    if (source.count === 0) state.armies[fromSiteId] = state.armies[fromSiteId].filter((entry) => entry.count > 0);
    player.movementUsed = true;
    player.movementExecutedThisTurn = true;
    if (kulonBonus && distance > normalRange) player.choamKulonBonus = Math.max(0, kulonBonus - (distance - normalRange));
    if (isHarjMovement) player.harjMovementReady = false;
    const terror = this.checkMoritaniTerrorEntry(state, factionId, toSiteId, survivingCount, sites);
    const ambassador = survivingCount ? this.checkEcazAmbassadorEntry(state, factionId, toSiteId, sites) : { ok: false };
    return { ok: true, count: amount, survivingCount, stormLoss, ...(factionId === 'ixians' ? { cyborgCount: cyborgsToMove, suboidCount: suboidsToMove } : {}), ...(fedaykin ? { fedaykinCount: fedaykin } : {}), distance, range, ...(wormRide ? { wormRide: true } : {}), ...(isHarjMovement ? { harjMovement: true } : {}), ...(terror.ok ? { terror: terror.pending } : {}), ...(ambassador.ok ? { ambassador: ambassador.tokenFaction } : {}) };
  },
  playTruthtrance(state, faction, cardId, targetFaction, question) {
    if (!state || ![0, 1, 2, 4, 7, 8].includes(state.phase) || state.truthtrancePrompt) return { ok: false, reason: 'timing' };
    const player = state.players?.find((entry) => entry.faction === faction);
    const target = state.players?.find((entry) => entry.faction === targetFaction);
    const prompt = String(question || '').trim();
    if (!player || !target || targetFaction === faction || prompt.length < 3 || prompt.length > 300) return { ok: false, reason: 'question' };
    const cardIndex = player.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('truthtrance') && card.type === 'action') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const [card] = player.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    state.truthtrancePrompt = { asker: faction, target: targetFaction, question: prompt };
    return { ok: true, ...state.truthtrancePrompt };
  },
  answerTruthtrance(state, faction, answer) {
    const prompt = state?.truthtrancePrompt;
    if (!prompt || prompt.target !== faction || typeof answer !== 'boolean') return { ok: false, reason: 'answer' };
    const result = { ok: true, ...prompt, answer };
    state.truthtrancePrompt = null;
    return result;
  },
  resolveCalledSandworm(state, siteId, sites) {
    const site = sites.find((entry) => entry.id === siteId);
    if (!site || site.terrain !== 'sand') return { ok: false, reason: 'site' };
    const spice = Math.max(0, Number(state.spiceOnMap[siteId]) || 0);
    state.spiceOnMap[siteId] = 0;
    state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) + spice);
    const survivors = [];
    const victims = [];
    for (const army of state.armies[siteId] || []) {
      if (this.fremenAlliancePermits(army.faction, 'wormProtection', state.alliances)) {
        survivors.push(army);
      } else {
        const owner = state.players.find((entry) => entry.faction === army.faction);
        if (owner) {
          const count = Math.max(0, Number(army.count) || 0);
          if (army.faction === 'ixians') this.transferIxianTypesToTanks(state, army, count);
          owner.troops = Math.max(0, (Number(owner.troops) || 0) - count);
          owner.tanks = (Number(owner.tanks) || 0) + count;
          victims.push({ faction: army.faction, count });
        }
      }
    }
    state.armies[siteId] = survivors;
    this.recordWormRideForces(state, siteId, survivors);
    return { ok: true, siteId, spice, victims, survivors: survivors.map((army) => army.faction) };
  },
  playFremenBlessMaker(state, cardId, siteId, sites) {
    const fremen = state?.players?.find((entry) => entry.faction === 'fremen');
    if (!state || state.phase !== 1 || !state.spiceBlowResolved || state.nexusRound !== state.round || state.nexusWindowOpen === false || !fremen) return { ok: false, reason: 'phase' };
    if (fremen.blessMakerUsed) return { ok: false, reason: 'used' };
    const cardIndex = fremen.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('karama') && card.type === 'action') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const site = sites.find((entry) => entry.id === siteId && entry.terrain === 'sand');
    if (!site) return { ok: false, reason: 'site' };
    if (this.interceptChoamKullWahad(state, 'fremen', cardId)) return { ok: false, reason: 'kull-blocked' };
    const [card] = fremen.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    fremen.blessMakerUsed = true;
    state.pendingFremenBlessMaker = { round: state.round, siteId, cardName: card.name || 'Karama' };
    return { ok: true, blessing: true, scheduled: true, siteId, card: card.name || 'Karama' };
  },
  resolvePendingFremenBlessMaker(state, sites = []) {
    const pending = state?.pendingFremenBlessMaker;
    if (!pending) return { ok: false, reason: 'pending' };
    state.pendingFremenBlessMaker = null;
    const result = this.resolveCalledSandworm(state, pending.siteId, sites);
    return { ...result, blessing: true, card: pending.cardName || 'Karama' };
  },
  closeNexusWindow(state, sites = []) {
    if (!state || state.pendingGreatMakerVote) return { ok: false, reason: 'pending' };
    const open = state.nexusWindowOpen === true || state.nexusWindowOpen === undefined
      && state.spiceBlowResolved && state.nexusRound === state.round;
    if (!open) return { ok: false, reason: 'closed' };
    state.nexusWindowOpen = false;
    const worm = state.pendingFremenBlessMaker
      ? this.resolvePendingFremenBlessMaker(state, sites) : null;
    const called = this.resolveCalledWorms(state);
    // Nexus Cards are drawn after all alliances are made, at the end of the phase.
    const nexusCards = this.drawNexusCardsAtNexus(state);
    return {
      ok: true, closed: true,
      ...(worm?.ok ? { worm } : {}),
      ...(called.worms.length ? { calledWorms: called.worms } : {}),
      ...(nexusCards.ok ? { nexusCards: nexusCards.awarded } : {}),
    };
  },
  playGuildBlockade(state, cardId, targetFaction) {
    if (!state || state.phase !== 5 || !state.players?.some((player) => player.faction === 'guild')) return { ok: false, reason: 'phase' };
    const guild = state.players.find((player) => player.faction === 'guild');
    if (guild.guildBlockadeUsed) return { ok: false, reason: 'used' };
    const cardIndex = guild.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('karama') && card.type === 'action') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const target = state.players.find((player) => player.faction === targetFaction && player.faction !== 'guild');
    if (!target || target.shipmentUsed || target.movementDone) return { ok: false, reason: 'target' };
    if (this.interceptChoamKullWahad(state, 'guild', cardId)) return { ok: false, reason: 'kull-blocked' };
    const [card] = guild.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    guild.guildBlockadeUsed = true;
    target.shipmentBlockedThisRound = true;
    return { ok: true, target: targetFaction, card: card.name };
  },
  beginHarkonnenVendetta(state, cardId) {
    const harkonnen = state?.players?.find((entry) => entry.faction === 'harkonnen');
    if (!state || state.phase !== 3 || !state.auction?.completed || !harkonnen) return { ok: false, reason: 'phase' };
    if (harkonnen.vendettaUsed || state.pendingHarkonnenVendetta) return { ok: false, reason: 'used' };
    const cardIndex = harkonnen.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('karama') && card.type === 'action') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const opponents = state.players.filter((player) => player.faction !== 'harkonnen');
    const incomingCount = opponents.filter((player) => player.hand?.length).length + (state.treacheryDeck?.length ? 1 : 0);
    if (harkonnen.hand.length - 1 + incomingCount < opponents.length) return { ok: false, reason: 'not-enough' };
    if (this.interceptChoamKullWahad(state, 'harkonnen', cardId)) return { ok: false, reason: 'kull-blocked' };
    const [karama] = harkonnen.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(karama);
    const received = [];
    const recipients = [];
    for (const player of state.players) {
      if (player.faction === 'harkonnen') continue;
      recipients.push(player.faction);
      if (player.hand?.length) {
        const index = this.random(state, player.hand.length);
        received.push(player.hand.splice(index, 1)[0]);
      }
    }
    const deckCard = this.drawTreacheryCard(state);
    if (deckCard) received.push(deckCard);
    harkonnen.hand.push(...received);
    harkonnen.vendettaUsed = true;
    state.pendingHarkonnenVendetta = { recipients };
    return { ok: true, received: received.length, recipients: recipients.slice(), handSize: harkonnen.hand.length };
  },
  finishHarkonnenVendetta(state, gifts, discardCardId = null) {
    const harkonnen = state?.players?.find((entry) => entry.faction === 'harkonnen');
    const pending = state?.pendingHarkonnenVendetta;
    if (!harkonnen || !pending || !gifts || typeof gifts !== 'object') return { ok: false, reason: 'pending' };
    const giftIds = pending.recipients.map((faction) => gifts[faction]);
    if (giftIds.some((id) => typeof id !== 'string') || new Set(giftIds).size !== giftIds.length) return { ok: false, reason: 'gifts' };
    const cards = new Map((harkonnen.hand || []).map((card) => [card.id, card]));
    if (giftIds.some((id) => !cards.has(id))) return { ok: false, reason: 'gifts' };
    const remainingCount = harkonnen.hand.length - giftIds.length;
    if (remainingCount > 8 && (!discardCardId || !cards.has(discardCardId) || giftIds.includes(discardCardId))) return { ok: false, reason: 'discard' };
    if (remainingCount <= 8 && discardCardId && (!cards.has(discardCardId) || giftIds.includes(discardCardId))) return { ok: false, reason: 'discard' };
    const giftsByFaction = [];
    for (let index = 0; index < pending.recipients.length; index++) {
      const receiverFaction = pending.recipients[index];
      const cardId = giftIds[index];
      const cardIndex = harkonnen.hand.findIndex((card) => card.id === cardId);
      const [card] = harkonnen.hand.splice(cardIndex, 1);
      state.players.find((entry) => entry.faction === receiverFaction)?.hand.push(card);
      giftsByFaction.push({ faction: receiverFaction, card: card.name });
    }
    if (remainingCount > 8 && discardCardId) {
      const cardIndex = harkonnen.hand.findIndex((card) => card.id === discardCardId);
      const [card] = harkonnen.hand.splice(cardIndex, 1);
      (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    }
    state.pendingHarkonnenVendetta = null;
    return { ok: true, gifts: giftsByFaction, handSize: harkonnen.hand.length };
  },
  playEmperorWarMachine(state, cardId, { forceCount = 0, leaderId = null } = {}) {
    const emperor = state?.players?.find((entry) => entry.faction === 'emperor');
    if (!state || state.phase !== 4 || !emperor) return { ok: false, reason: 'phase' };
    if (emperor.warMachineUsed) return { ok: false, reason: 'used' };
    const cardIndex = emperor.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('karama') && card.type === 'action') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const count = Number(forceCount);
    if (!Number.isInteger(count) || count < 0 || count > 4 || count > Math.max(0, Number(emperor.tanks) || 0)) return { ok: false, reason: 'forces' };
    const deadLeader = leaderId ? (state.leadersInTanks || []).find((entry) => entry.faction === 'emperor' && entry.leaderId === leaderId) : null;
    if (leaderId && !deadLeader) return { ok: false, reason: 'leader' };
    if (count === 0 && !deadLeader) return { ok: false, reason: 'empty' };
    if (this.interceptChoamKullWahad(state, 'emperor', cardId)) return { ok: false, reason: 'kull-blocked' };
    emperor.tanks = Math.max(0, (Number(emperor.tanks) || 0) - count);
    emperor.reserve = Math.max(0, (Number(emperor.reserve) || 0) + count);
    // Sardaukar revived by War Machine do not count against the one-per-round limit.
    const sardaukarReturned = Math.min(count, Math.max(0, Number(emperor.sardaukarTanks) || 0));
    emperor.sardaukarTanks = Math.max(0, (Number(emperor.sardaukarTanks) || 0) - sardaukarReturned);
    emperor.sardaukarExtraRevivals = Math.min(4, Math.max(0, Number(emperor.sardaukarExtraRevivals) || 0) + sardaukarReturned);
    if (deadLeader) state.leadersInTanks = state.leadersInTanks.filter((entry) => entry !== deadLeader);
    const [card] = emperor.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    emperor.warMachineUsed = true;
    return { ok: true, forceCount: count, sardaukarReturned, leader: deadLeader ? { id: deadLeader.leaderId, name: deadLeader.name } : null };
  },
  revealTleilaxuFaceDancer(state, cardId) {
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    const index = tleilaxu?.faceDancers?.findIndex((entry) => entry.id === cardId) ?? -1;
    if (!tleilaxu || index < 0) return { ok: false, reason: 'dancer' };
    const dancer = tleilaxu.faceDancers[index];
    if (!dancer.faction || dancer.faction === 'tleilaxu') return { ok: false, reason: 'faction' };
    if ((tleilaxu.revealedFaceDancerFactions || []).includes(dancer.faction)) return { ok: false, reason: 'revealed' };
    if (this.faceDancerBlockedAgainst(state, dancer.faction)) return { ok: false, reason: 'occupied' };
    tleilaxu.faceDancers.splice(index, 1);
    tleilaxu.revealedFaceDancers ||= [];
    tleilaxu.revealedFaceDancers.push({ ...dancer });
    tleilaxu.revealedFaceDancerFactions ||= [];
    tleilaxu.revealedFaceDancerFactions.push(dancer.faction);
    let refreshed = false;
    if (!tleilaxu.faceDancers.length && tleilaxu.revealedFaceDancers.length >= 3) {
      state.traitorDeck ||= [];
      state.traitorDeck.push(...tleilaxu.revealedFaceDancers.splice(0));
      state.traitorDeck = this.shuffle(state.traitorDeck, this.random(state, 0x7fffffff));
      tleilaxu.faceDancers = state.traitorDeck.splice(0, 3);
      tleilaxu.revealedFaceDancerFactions = [];
      refreshed = true;
    }
    return { ok: true, dancer: { ...dancer }, refreshed };
  },
  refreshTleilaxuFaceDancerAtMentatPause(state, cardId) {
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    if (!state || state.phase !== 8 || state.winner || !tleilaxu) return { ok: false, reason: 'phase' };
    if (tleilaxu.faceDancerRedrawUsedThisRound) return { ok: false, reason: 'used' };
    const index = tleilaxu.faceDancers?.findIndex((entry) => entry.id === cardId) ?? -1;
    if (index < 0) return { ok: false, reason: 'dancer' };
    const [returned] = tleilaxu.faceDancers.splice(index, 1);
    state.traitorDeck ||= [];
    state.traitorDeck.push(returned);
    state.traitorDeck = this.shuffle(state.traitorDeck, this.random(state, 0x7fffffff));
    const replacement = state.traitorDeck.shift();
    if (!replacement) {
      tleilaxu.faceDancers.splice(index, 0, returned);
      return { ok: false, reason: 'deck' };
    }
    tleilaxu.faceDancers.push(replacement);
    tleilaxu.faceDancerRedrawUsedThisRound = true;
    return { ok: true, returned: returned.name, replacement: replacement.name };
  },
  prepareTleilaxuFaceDancer(state, siteId, result) {
    if (!state?.battleState || !result?.winner || result.winner === 'tleilaxu' || !result.winnerLeaderId) return null;
    const tleilaxu = state.players?.find((entry) => entry.faction === 'tleilaxu');
    const dancer = tleilaxu?.faceDancers?.find((entry) => entry.id === result.winnerLeaderId);
    if (!dancer || (tleilaxu.revealedFaceDancerFactions || []).includes(dancer.faction)) return null;
    const alreadyKilled = (result.killedLeaders || []).some((entry) => entry.id === result.winnerLeaderId);
    const winnerArmy = (state.armies[siteId] || []).find((army) => army.faction === result.winner);
    state.battleState.pendingFaceDancer = {
      siteId, winnerFaction: result.winner, leaderId: result.winnerLeaderId,
      leaderFaction: result.winnerLeaderFaction || result.winner, leaderName: dancer.name,
      leaderStrength: dancer.strength, forceCount: Math.max(0, Number(winnerArmy?.count) || 0),
      alreadyKilled,
    };
    return state.battleState.pendingFaceDancer;
  },
  resolveTleilaxuFaceDancerBattle(state, reveal, forceCount = 0) {
    const pending = state?.battleState?.pendingFaceDancer;
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    if (!pending || !tleilaxu) return { ok: false, reason: 'pending' };
    if (!reveal) { state.battleState.pendingFaceDancer = null; return { ok: true, revealed: false }; }
    const winningArmy = (state.armies[pending.siteId] || []).find((army) => army.faction === pending.winnerFaction);
    const returnedCount = Math.max(0, Number(winningArmy?.count) || 0);
    const availableFromBoard = Object.entries(state.armies).filter(([siteId]) => siteId !== pending.siteId)
      .reduce((sum, [, armies]) => sum + (armies || []).filter((army) => army.faction === 'tleilaxu').reduce((count, army) => count + Math.max(0, Number(army.count) || 0), 0), 0);
    const placedMax = Math.min(returnedCount, Math.max(0, Number(tleilaxu.reserve) || 0) + availableFromBoard);
    const requested = Number(forceCount);
    if (!Number.isInteger(requested) || requested < 0 || requested > placedMax) return { ok: false, reason: 'forces', max: placedMax };
    const dancerResult = this.revealTleilaxuFaceDancer(state, pending.leaderId);
    if (!dancerResult.ok) return dancerResult;
    if (!pending.alreadyKilled && !(state.leadersInTanks || []).some((entry) => entry.leaderId === pending.leaderId)) {
      state.leadersInTanks ||= [];
      state.leadersInTanks.push({ faction: pending.leaderFaction, leaderId: pending.leaderId, name: pending.leaderName, strength: pending.leaderStrength });
    }
    if (winningArmy && returnedCount) {
      const winner = state.players.find((entry) => entry.faction === pending.winnerFaction);
      winner.troops = Math.max(0, (Number(winner.troops) || 0) - returnedCount);
      winner.reserve = (Number(winner.reserve) || 0) + returnedCount;
      if (pending.winnerFaction === 'fremen') {
        const fedaykin = Math.min(returnedCount, Math.max(0, Number(winningArmy.fedaykinCount) || 0));
        winner.fedaykinReserve = (Number(winner.fedaykinReserve) || 0) + fedaykin;
      }
      state.armies[pending.siteId] = state.armies[pending.siteId].filter((army) => army !== winningArmy);
    }
    let fromReserve = Math.min(requested, Math.max(0, Number(tleilaxu.reserve) || 0));
    tleilaxu.reserve -= fromReserve;
    tleilaxu.troops = (Number(tleilaxu.troops) || 0) + fromReserve;
    let toMove = requested - fromReserve;
    for (const [siteId, armies] of Object.entries(state.armies)) {
      if (siteId === pending.siteId || toMove <= 0) continue;
      const army = (armies || []).find((entry) => entry.faction === 'tleilaxu');
      if (!army) continue;
      const moved = Math.min(toMove, Math.max(0, Number(army.count) || 0));
      army.count -= moved;
      toMove -= moved;
      if (army.count <= 0) state.armies[siteId] = armies.filter((entry) => entry !== army);
    }
    const targetArmy = (state.armies[pending.siteId] || []).find((army) => army.faction === 'tleilaxu');
    if (targetArmy) targetArmy.count += requested;
    else if (requested) (state.armies[pending.siteId] || (state.armies[pending.siteId] = [])).push({ faction: 'tleilaxu', count: requested, fedaykinCount: 0 });
    state.battleState.pendingFaceDancer = null;
    return { ok: true, revealed: true, leader: pending.leaderName, winner: pending.winnerFaction, site: pending.siteId, returned: returnedCount, placed: requested, refreshed: dancerResult.refreshed };
  },
  infiltrateWithFaceDancer(state, siteId, cardId, count, sites = []) {
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    if (!state || state.phase !== 4 || !tleilaxu || tleilaxu.revivalDone) return { ok: false, reason: 'phase' };
    const dancerIndex = tleilaxu.faceDancers?.findIndex((entry) => entry.id === cardId) ?? -1;
    if (dancerIndex < 0) return { ok: false, reason: 'dancer' };
    const dancer = tleilaxu.faceDancers[dancerIndex];
    if (!dancer.faction || dancer.faction === 'tleilaxu') return { ok: false, reason: 'faction' };
    if ((tleilaxu.revealedFaceDancerFactions || []).includes(dancer.faction)) return { ok: false, reason: 'revealed' };
    if (this.faceDancerBlockedAgainst(state, dancer.faction)) return { ok: false, reason: 'occupied' };
    const site = sites.find((entry) => entry.id === siteId);
    if (!site) return { ok: false, reason: 'site' };
    if (!(state.armies[siteId] || []).some((army) => army.faction === dancer.faction && army.count > 0)) return { ok: false, reason: 'target' };
    const amount = Number(count);
    const max = Math.min(Math.max(0, Number(dancer.strength) || 0), Math.max(0, Number(tleilaxu.reserve) || 0));
    if (!Number.isInteger(amount) || amount < 1 || amount > max) return { ok: false, reason: 'forces', max };
    const revealResult = this.revealTleilaxuFaceDancer(state, cardId);
    if (!revealResult.ok) return revealResult;
    tleilaxu.reserve -= amount;
    tleilaxu.troops = (Number(tleilaxu.troops) || 0) + amount;
    const forces = state.armies[siteId] || (state.armies[siteId] = []);
    const existing = forces.find((army) => army.faction === 'tleilaxu');
    if (existing) existing.count += amount;
    else forces.push({ faction: 'tleilaxu', count: amount, fedaykinCount: 0 });
    return { ok: true, faction: dancer.faction, leader: dancer.name, site: siteId, count: amount, refreshed: revealResult.refreshed };
  },
  setTleilaxuRevivalLimitBoost(state, factions) {
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    if (!state || state.phase !== 4 || state.revivalKaramaWindow || !tleilaxu || tleilaxu.revivalDone) return { ok: false, reason: 'timing' };
    if (state.tleilaxuRevivalBoostSetThisRound) return { ok: false, reason: 'used' };
    if (!Array.isArray(factions)) return { ok: false, reason: 'choice' };
    const selected = [...new Set(factions.map(String))];
    if (selected.some((id) => id === 'tleilaxu' || !state.players.some((player) => player.faction === id))) return { ok: false, reason: 'choice' };
    state.revivalForceLimitBoostFactions = selected.filter((id) => !state.players.find((player) => player.faction === id)?.revivalDone);
    state.tleilaxuRevivalBoostSetThisRound = true;
    return { ok: true, factions: state.revivalForceLimitBoostFactions.slice() };
  },
  beginTleilaxuRevivalKaramaWindow(state) {
    if (!state || state.phase !== 4) return { ok: false, reason: 'phase' };
    state.revivalKaramaWindowInitialized = true;
    state.revivalKaramaResponseIndex = 0;
    const hasTleilaxu = state.players?.some((entry) => entry.faction === 'tleilaxu');
    state.revivalKaramaResponders = hasTleilaxu ? state.players.map((player, index) => {
      const canCancel = player.faction !== 'tleilaxu' && (player.hand || []).some((card) =>
        (card.type === 'action' && card.id.startsWith('karama'))
        || (player.faction === 'bene-gesserit' && card.type === 'worthless'));
      return canCancel ? index : -1;
    }).filter((index) => index >= 0) : [];
    state.revivalKaramaWindow = state.revivalKaramaResponders.length > 0;
    return { ok: true, responders: state.revivalKaramaResponders.length, window: state.revivalKaramaWindow };
  },
  resolveTleilaxuRevivalKaramaWindow(state, playerIndex, cardId = null) {
    if (!state || state.phase !== 4 || !state.revivalKaramaWindow || state.revivalKaramaResponders?.[state.revivalKaramaResponseIndex] !== playerIndex) return { ok: false, reason: 'turn' };
    const player = state.players[playerIndex];
    if (!player || player.faction === 'tleilaxu') return { ok: false, reason: 'faction' };
    if (cardId) {
      const cardIndex = player.hand?.findIndex((card) => card.id === cardId && (
        (card.type === 'action' && card.id.startsWith('karama'))
        || (player.faction === 'bene-gesserit' && card.type === 'worthless')
      )) ?? -1;
      if (cardIndex < 0) return { ok: false, reason: 'card' };
      if (player.hand[cardIndex].type === 'action' && this.interceptChoamKullWahad(state, player.faction, cardId)) return { ok: false, reason: 'kull-blocked' };
      const [card] = player.hand.splice(cardIndex, 1);
      (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
      state.revivalIncomeBlockedThisRound = true;
      state.revivalKaramaWindow = false;
      return { ok: true, blocked: true, faction: player.faction };
    }
    state.revivalKaramaResponseIndex += 1;
    if (state.revivalKaramaResponseIndex >= state.revivalKaramaResponders.length) {
      state.revivalKaramaWindow = false;
      return { ok: true, windowClosed: true };
    }
    const nextIndex = state.revivalKaramaResponders[state.revivalKaramaResponseIndex];
    return { ok: true, nextPlayer: state.players[nextIndex].faction };
  },
  playTleilaxuRevivalBlock(state, cardId, targetFaction) {
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    if (!state || state.phase !== 4 || !tleilaxu) return { ok: false, reason: 'phase' };
    if (tleilaxu.tleilaxuRevivalBlockUsed) return { ok: false, reason: 'used' };
    const cardIndex = tleilaxu.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('karama') && card.type === 'action') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const target = state.players.find((entry) => entry.faction === targetFaction && entry.faction !== 'tleilaxu' && !entry.revivalDone);
    if (!target) return { ok: false, reason: 'target' };
    if (this.interceptChoamKullWahad(state, 'tleilaxu', cardId)) return { ok: false, reason: 'kull-blocked' };
    const [card] = tleilaxu.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    tleilaxu.tleilaxuRevivalBlockUsed = true;
    target.revivalBlockedThisRound = true;
    target.revivalDone = true;
    return { ok: true, target: targetFaction, card: card.name };
  },
  playChoamKarama(state, cardId, discardCardIds) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    if (!state || !choam) return { ok: false, reason: 'faction' };
    if (choam.choamKaramaUsed) return { ok: false, reason: 'used' };
    const karamaIndex = choam.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('karama') && card.type === 'action') ?? -1;
    if (karamaIndex < 0) return { ok: false, reason: 'card' };
    if (!Array.isArray(discardCardIds) || !discardCardIds.length) return { ok: false, reason: 'empty' };
    const uniqueIds = [...new Set(discardCardIds.map(String))];
    if (uniqueIds.length !== discardCardIds.length) return { ok: false, reason: 'cards' };
    const discarded = uniqueIds.map((id) => choam.hand.find((card, index) => index !== karamaIndex && card.id === id));
    if (discarded.some((card) => !card)) return { ok: false, reason: 'cards' };
    const spiceGain = discarded.length * 3;
    if (Number(state.spiceBank) < spiceGain) return { ok: false, reason: 'bank' };
    const trigger = choam.hand[karamaIndex];
    const cardsToDiscard = new Set([...discarded, trigger]);
    choam.hand = choam.hand.filter((card) => !cardsToDiscard.has(card));
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(trigger, ...discarded);
    state.spiceBank -= spiceGain;
    choam.spice = (Number(choam.spice) || 0) + spiceGain;
    choam.choamKaramaUsed = true;
    return { ok: true, discarded: discarded.length, spice: spiceGain, handSize: choam.hand.length };
  },
  choamDuplicateCandidates(hand = []) {
    const groups = new Map();
    for (const card of hand || []) {
      const key = `${card.name}::${card.type}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(card);
    }
    return [...groups.values()].filter((group) => group.length > 1).flatMap((group) => group.slice(1));
  },
  sellChoamDuplicateCards(state, cardIds) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    const pending = state?.pendingChoamDuplicateSale;
    if (!state || state.phase === undefined || !choam || pending?.round !== state.round || pending?.phase !== state.phase) return { ok: false, reason: 'timing' };
    if (!Array.isArray(cardIds) || !cardIds.length) return { ok: false, reason: 'cards' };
    const uniqueIds = [...new Set(cardIds.map(String))];
    if (uniqueIds.length !== cardIds.length) return { ok: false, reason: 'cards' };
    const cards = uniqueIds.map((id) => choam.hand?.find((card) => card.id === id));
    if (cards.some((card) => !card)) return { ok: false, reason: 'cards' };
    const selectedCounts = new Map();
    const originalCounts = new Map();
    for (const card of choam.hand || []) {
      const key = `${card.name}::${card.type}`;
      originalCounts.set(key, (originalCounts.get(key) || 0) + 1);
    }
    for (const card of cards) {
      const key = `${card.name}::${card.type}`;
      selectedCounts.set(key, (selectedCounts.get(key) || 0) + 1);
      if ((originalCounts.get(key) || 0) < 2) return { ok: false, reason: 'duplicates' };
    }
    for (const [key, count] of selectedCounts) if (count >= originalCounts.get(key)) return { ok: false, reason: 'keep-one' };
    const spice = cards.length * 3;
    if ((Number(state.spiceBank) || 0) < spice) return { ok: false, reason: 'bank' };
    const discarded = new Set(cards);
    choam.hand = choam.hand.filter((card) => !discarded.has(card));
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(...cards);
    choam.spice = (Number(choam.spice) || 0) + spice;
    state.spiceBank -= spice;
    return { ok: true, discarded: cards.length, spice };
  },
  armChoamKullWahad(state, cardId, targetFaction) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    const active = state?.players?.[state.active];
    if (!state || active?.faction !== 'choam' || !choam || !state.players.some((entry) => entry.faction === targetFaction && entry.faction !== 'choam') || state.choamKullArmed || state.choamKullBlocked) return { ok: false, reason: 'turn' };
    const card = choam.hand?.find((entry) => entry.id === cardId && entry.id.startsWith('kull-wahad') && entry.type === 'worthless');
    if (!card) return { ok: false, reason: 'card' };
    state.choamKullArmed = { cardId, target: targetFaction, round: state.round, phase: state.phase };
    return { ok: true, target: targetFaction };
  },
  disarmChoamKullWahad(state) {
    if (state?.players?.[state.active]?.faction !== 'choam') return { ok: false, reason: 'turn' };
    if (!state?.choamKullArmed) return { ok: false, reason: 'unarmed' };
    state.choamKullArmed = null;
    return { ok: true };
  },
  interceptChoamKullWahad(state, faction, cardId) {
    const target = state?.players?.find((entry) => entry.faction === faction);
    const karama = target?.hand?.find((entry) => entry.id === cardId && entry.id.startsWith('karama') && entry.type === 'action');
    if (!karama) return false;
    const blocked = state.choamKullBlocked;
    if (blocked && blocked.round === state.round && blocked.phase === state.phase && blocked.target === faction) return true;
    if (blocked && (blocked.round !== state.round || blocked.phase !== state.phase)) state.choamKullBlocked = null;
    const armed = state?.choamKullArmed;
    if (!armed) return false;
    if (armed.round !== state.round || armed.phase !== state.phase) { state.choamKullArmed = null; return false; }
    if (armed.target !== faction) return false;
    const player = state.players?.find((entry) => entry.faction === 'choam');
    const kullIndex = player?.hand?.findIndex((entry) => entry.id === armed.cardId && entry.id.startsWith('kull-wahad') && entry.type === 'worthless') ?? -1;
    if (kullIndex < 0) { state.choamKullArmed = null; return false; }
    const [kull] = player.hand.splice(kullIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(kull);
    state.choamKullArmed = null;
    state.choamKullBlocked = { target: faction, round: state.round, phase: state.phase };
    return true;
  },
  beginChoamAllianceTrade(state) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    if (!state || state.phase < 0 || state.phase > 8 || !choam || state.choamAllianceTradeUsedRound === state.round || state.pendingChoamAllianceTrade) return { ok: false, reason: 'timing' };
    const ally = state.players.find((entry) => entry.faction !== 'choam' && this.allied('choam', entry.faction, state.alliances));
    if (!ally || !choam.hand?.length || !ally.hand?.length) return { ok: false, reason: 'unavailable' };
    state.pendingChoamAllianceTrade = { stage: 'choam', ally: ally.faction, round: state.round, phase: state.phase };
    return { ok: true, ally: ally.faction };
  },
  offerChoamAllianceTrade(state, cardId) {
    const pending = state?.pendingChoamAllianceTrade;
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    const ally = state?.players?.find((entry) => entry.faction === pending?.ally);
    if (!pending || pending.stage !== 'choam' || pending.round !== state.round || pending.phase !== state.phase || !choam || !ally || !this.allied('choam', ally.faction, state.alliances)) return { ok: false, reason: 'timing' };
    if (!choam.hand?.some((card) => card.id === cardId) || !ally.hand?.length) return { ok: false, reason: 'card' };
    pending.stage = 'ally';
    pending.choamCardId = cardId;
    return { ok: true, ally: ally.faction };
  },
  completeChoamAllianceTrade(state, allyFaction, allyCardId) {
    const pending = state?.pendingChoamAllianceTrade;
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    const ally = state?.players?.find((entry) => entry.faction === allyFaction);
    if (!pending || pending.stage !== 'ally' || pending.ally !== allyFaction || pending.round !== state.round || pending.phase !== state.phase || !choam || !ally || !this.allied('choam', allyFaction, state.alliances)) return { ok: false, reason: 'timing' };
    const choamIndex = choam.hand.findIndex((card) => card.id === pending.choamCardId);
    const allyIndex = ally.hand.findIndex((card) => card.id === allyCardId);
    if (choamIndex < 0 || allyIndex < 0) return { ok: false, reason: 'card' };
    const [choamCard] = choam.hand.splice(choamIndex, 1);
    const [allyCard] = ally.hand.splice(allyIndex, 1);
    choam.hand.push(allyCard);
    ally.hand.push(choamCard);
    state.choamAllianceTradeUsedRound = state.round;
    state.pendingChoamAllianceTrade = null;
    return { ok: true, ally: allyFaction, choamCard: choamCard.name, allyCard: allyCard.name };
  },
  declineChoamAllianceTrade(state) {
    if (!state?.pendingChoamAllianceTrade) return { ok: false, reason: 'timing' };
    const pending = state.pendingChoamAllianceTrade;
    state.choamAllianceTradePromptSeen = `${pending.round}:${pending.phase}`;
    state.pendingChoamAllianceTrade = null;
    return { ok: true, declined: true };
  },
  playChoamKulon(state, cardId) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    if (!state || state.phase !== 5 || !choam || choam.movementDone) return { ok: false, reason: 'timing' };
    const cardIndex = choam.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('kulon') && card.type === 'worthless') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const [card] = choam.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    choam.choamKulonBonus = (Number(choam.choamKulonBonus) || 0) + 1;
    return { ok: true, bonus: choam.choamKulonBonus };
  },
  playChoamMovementBlock(state, cardId, targetFaction, siteId) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    const target = state?.players?.find((entry) => entry.faction === targetFaction);
    if (!state || state.phase !== 5 || !choam || !target || targetFaction === 'choam' || target.movementDone || state.pendingChoamWorthlessCancellation || state.choamMovementBlock) return { ok: false, reason: 'timing' };
    if (!(state.armies?.[siteId] || []).some((army) => army.faction === 'choam' && army.count > 0)) return { ok: false, reason: 'territory' };
    const cardIndex = choam.hand?.findIndex((card) => card.id === cardId && ['baliset', 'jubba-cloak'].some((prefix) => card.id.startsWith(prefix)) && card.type === 'worthless') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const [card] = choam.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    state.pendingChoamWorthlessCancellation = { effect: 'movement-block', target: targetFaction, site: siteId, cardName: card.name, round: state.round, phase: state.phase };
    return { ok: true, target: targetFaction, site: siteId, cardName: card.name, awaitingResponse: true };
  },
  playChoamLaLaLa(state, cardId, targetFaction) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    const target = state?.players?.find((entry) => entry.faction === targetFaction);
    if (!state || state.phase !== 4 || !choam || !target || target.faction === 'choam' || target.revivalDone) return { ok: false, reason: 'timing' };
    const freeLimit = target.faction === 'tleilaxu' ? 0 : this.fremenFreeRevivalLimit(target, state.alliances);
    if (freeLimit <= (Number(target.revivedThisTurn) || 0)) return { ok: false, reason: 'no-free-revival' };
    const cardIndex = choam.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('la-la-la') && card.type === 'worthless') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const used = new Set(state.choamBlockedFreeRevivalFactions || []);
    if (used.has(targetFaction)) return { ok: false, reason: 'already-blocked' };
    const [card] = choam.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    state.pendingChoamWorthlessCancellation = { effect: 'la-la-la', target: targetFaction, round: state.round, phase: state.phase };
    return { ok: true, target: targetFaction, awaitingResponse: true };
  },
  resolveChoamWorthlessCancellation(state, responderFaction, karamaCardId = null) {
    const pending = state?.pendingChoamWorthlessCancellation;
    const responder = state?.players?.find((entry) => entry.faction === responderFaction);
    if (!pending || pending.round !== state.round || pending.phase !== state.phase || pending.target !== responderFaction || !responder) return { ok: false, reason: 'timing' };
    if (karamaCardId) {
      const index = responder.hand?.findIndex((card) => card.id === karamaCardId && card.type === 'action' && card.id.startsWith('karama')) ?? -1;
      if (index < 0) return { ok: false, reason: 'card' };
      if (this.interceptChoamKullWahad(state, responderFaction, karamaCardId)) return { ok: false, reason: 'kull-blocked' };
      const [card] = responder.hand.splice(index, 1);
      (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
      state.pendingChoamWorthlessCancellation = null;
      return { ok: true, cancelled: true, effect: pending.effect };
    }
    if (pending.effect === 'la-la-la') {
      const used = new Set(state.choamBlockedFreeRevivalFactions || []);
      state.choamBlockedFreeRevivalFactions = [...used, pending.target];
    } else if (pending.effect === 'movement-block') {
      state.choamMovementBlock = { target: pending.target, site: pending.site, round: pending.round, phase: pending.phase };
    }
    state.pendingChoamWorthlessCancellation = null;
    return { ok: true, cancelled: false, effect: pending.effect, target: pending.target };
  },
  playChoamTripToGamont(state, cardId, factionId, siteId) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    const target = state?.players?.find((entry) => entry.faction === factionId);
    if (!state || state.phase !== 8 || !choam || !target || target.faction === 'choam') return { ok: false, reason: 'timing' };
    const cardIndex = choam.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('trip-to-gamont') && card.type === 'worthless') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const army = (state.armies?.[siteId] || []).find((entry) => entry.faction === factionId && entry.count > 0);
    if (!army) return { ok: false, reason: 'army' };
    if (factionId === 'ixians') this.transferIxianTypesToTanks(state, army, 1);
    army.count -= 1;
    const fedaykin = factionId === 'fremen' && (Number(army.fedaykinCount) || 0) > 0;
    if (fedaykin) {
      army.fedaykinCount -= 1;
      target.fedaykinReserve = (Number(target.fedaykinReserve) || 0) + 1;
    }
    target.troops = Math.max(0, (Number(target.troops) || 0) - 1);
    target.reserve = (Number(target.reserve) || 0) + 1;
    if (army.count <= 0) state.armies[siteId] = state.armies[siteId].filter((entry) => entry !== army);
    const [card] = choam.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    return { ok: true, faction: factionId, site: siteId, fedaykin };
  },
  sellChoamWorthlessCards(state, cardIds) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    if (!choam || !Array.isArray(cardIds) || !cardIds.length) return { ok: false, reason: 'cards' };
    if (!this.choamTupileLowThreshold(state)) return { ok: false, reason: 'high-threshold' };
    const uniqueIds = [...new Set(cardIds.map(String))];
    if (uniqueIds.length !== cardIds.length) return { ok: false, reason: 'cards' };
    const cards = uniqueIds.map((id) => choam.hand?.find((card) => card.id === id && card.type === 'worthless'));
    if (cards.some((card) => !card)) return { ok: false, reason: 'cards' };
    const spice = cards.length * 2;
    if ((Number(state.spiceBank) || 0) < spice) return { ok: false, reason: 'bank' };
    const cardSet = new Set(cards);
    choam.hand = choam.hand.filter((card) => !cardSet.has(card));
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(...cards);
    choam.spice = (Number(choam.spice) || 0) + spice;
    state.spiceBank -= spice;
    return { ok: true, discarded: cards.length, spice };
  },
  playSolarisFreeBid(state, playerIndex, cardId) {
    const auction = state?.auction;
    const player = state?.players?.[playerIndex];
    if (!state || state.phase !== 3 || !auction || auction.completed || !auction.card || auction.currentPlayer !== playerIndex || auction.highestBidder !== null || !player) return { ok: false, reason: 'auction' };
    const cardIndex = player.hand?.findIndex((card) => card.id === cardId && (
      (card.id.startsWith('solaris') && card.type === 'action') || (player.faction === 'bene-gesserit' && card.type === 'worthless')
    )) ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const [solaris] = player.hand.splice(cardIndex, 1);
    const purchased = auction.card;
    player.hand.push(purchased);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(solaris);
    auction.cardIndex += 1;
    auction.nextStarter = this.nextStormOrderIndex(state, auction.opener);
    this.startAuctionCard(state);
    return { ok: true, player: player.faction, card: purchased.name, free: true, completed: auction.completed };
  },
  playHarj(state, faction, cardId) {
    const player = (state?.players || []).find((entry) => entry.faction === faction);
    if (!state || state.phase !== 5 || !player || !player.movementUsed || !player.movementExecutedThisTurn || player.harjUsedThisTurn) return { ok: false, reason: 'timing' };
    const cardIndex = player.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('harj') && card.type === 'action') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const [card] = player.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    player.harjMovementReady = true;
    player.harjUsedThisTurn = true;
    return { ok: true, extraMovement: true };
  },
  // ------------------------------------------------------------ Storm deck --
  // The Storm deck cards read "Move the storm N sectors counter-clockwise",
  // "The storm does not move" or "Reposition the storm to the next Faction Marker".
  buildStormDeck(seed = 1) {
    return this.shuffle(this.STORM_CARDS.map((card) => ({ ...card })), seed);
  },
  drawStormCard(state) {
    state.stormDeck ||= this.buildStormDeck((Number(state.rngSeed) >>> 0) || 1);
    if (!state.stormDeck.length) {
      state.stormDeck = this.shuffle((state.stormDiscard || []).splice(0), (Number(state.rngSeed) >>> 0) || 1);
    }
    return state.stormDeck.shift() || null;
  },
  // Storm card "The storm does not move": "The Ecological Testing Station may still
  // move the storm forward or backward 1 sector." The station is held by a faction
  // (set-up choice) and may be used once per Storm phase.
  setEcologicalStation(state, faction = null) {
    if (!state || (faction !== null && !state.players?.some((entry) => entry.faction === faction))) return { ok: false, reason: 'faction' };
    state.ecologicalStationFaction = faction;
    return { ok: true, faction };
  },
  useEcologicalStation(state, faction, direction) {
    const dir = Math.trunc(Number(direction));
    if (!state || state.ecologicalStationFaction !== faction) return { ok: false, reason: 'station' };
    if (![-1, 1].includes(dir)) return { ok: false, reason: 'direction' };
    if (state.ecologicalStationUsedRound === state.round) return { ok: false, reason: 'used' };
    if (state.stormDeckMode !== true) return { ok: false, reason: 'deck' };
    if (state.stormCard?.id !== 'storm-0' && !state.stormPauseThisRound) return { ok: false, reason: 'pause' };
    state.stormSector = ((state.stormSector + dir) % 18 + 18) % 18;
    state.ecologicalStationUsedRound = state.round;
    return { ok: true, direction: dir, sector: state.stormSector };
  },
  // "Storm Insight" (Fremen): look at the top Storm deck card at the end of the Storm phase.
  peekStormDeck(state) {
    const card = state?.stormDeck?.[0];
    return card ? { ...card } : null;
  },
  // Two last factions in storm order secretly dial 1-3 on the battle wheels; the
  // sum moves the storm (Storm card "Storm").
  resolveStormWheel(state, dials = [1, 1]) {
    const [a, b] = [dials?.[0], dials?.[1]].map((value) => Math.max(1, Math.min(3, Math.trunc(Number(value) || 1))));
    return { movement: a + b, dials: [a, b] };
  },
  previewStormMovement(state, rolls = null) {
    if (!state) return null;
    if (state.stormMovementPreview) return { ...state.stormMovementPreview, dice: state.stormMovementPreview.dice?.slice() || null };
    let dice = null;
    let movement;
    let kind;
    let card = null;
    const useDeck = state.stormDeckMode === true && !rolls;
    if (state.round === 1 && !state.stormStarted) {
      if (useDeck) {
        card = this.peekStormDeck(state) || this.STORM_CARDS[0];
        movement = Math.max(0, Math.trunc(Number(card.move) || 0));
        kind = 'initial';
      } else {
        dice = rolls || [this.random(state, 21), this.random(state, 21)];
        movement = dice[0] + dice[1];
        kind = 'initial';
      }
    } else if (Number.isInteger(state.stormOverride)) {
      movement = Math.max(0, Math.min(10, state.stormOverride));
      kind = 'weather-control';
    } else if (useDeck) {
      card = this.peekStormDeck(state) || this.STORM_CARDS[1];
      movement = Math.max(0, Math.trunc(Number(card.move) || 0));
      if (card.wheel) {
        const wheel = this.resolveStormWheel(state, state.stormWheelDials || [1, 1]);
        movement = wheel.movement;
      }
      kind = 'storm';
    } else {
      dice = rolls || (Array.isArray(state.stormForecast?.dice) ? state.stormForecast.dice : [1 + this.random(state, 3), 1 + this.random(state, 3)]);
      movement = dice[0] + dice[1];
      kind = 'storm';
    }
    state.stormMovementPreview = {
      movement, dice: dice?.slice() || null, kind,
      ...(card ? { card: { id: card.id, name: card.name, marker: !!card.marker, pause: !!card.pause, wheel: !!card.wheel, note: card.note || null } } : {}),
    };
    return { ...state.stormMovementPreview, dice: state.stormMovementPreview.dice?.slice() || null };
  },
  playFamilyAtomics(state, faction, cardId, sites) {
    if (!state || state.phase !== 0 || state.round <= 1 || !this.previewStormMovement(state) || state.shieldWallDestroyed) return { ok: false, reason: 'timing' };
    const player = (state.players || []).find((entry) => entry.faction === faction);
    const cardIndex = player?.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('family-atomics') && card.type === 'action') ?? -1;
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    const connected = new Set(['shield-wall', ...(this.ADJACENCY['shield-wall'] || [])]);
    const shieldWall = sites.find((site) => site.id === 'shield-wall');
    const shieldSector = shieldWall?.sector ?? this.sectorFromPoint(shieldWall?.x ?? 50, shieldWall?.y ?? 50);
    const eligible = [...connected].some((siteId) => {
      const site = sites.find((entry) => entry.id === siteId);
      const armyPresent = (state.armies[siteId] || []).some((army) => army.faction === faction && army.count > 0);
      if (!armyPresent) return false;
      const fromSector = site?.sector ?? this.sectorFromPoint(site?.x ?? 50, site?.y ?? 50);
      const clockwise = (shieldSector - fromSector + 18) % 18;
      const direction = clockwise <= 9 ? 1 : -1;
      const steps = Math.min(clockwise, 18 - clockwise);
      for (let step = 1; step < steps; step++) {
        const between = (fromSector + direction * step + 18) % 18;
        if (between === state.stormSector) return false;
      }
      return true;
    });
    if (!eligible) return { ok: false, reason: 'position' };
    const [card] = player.hand.splice(cardIndex, 1);
    const destroyed = [];
    for (const army of state.armies['shield-wall'] || []) {
      const owner = (state.players || []).find((entry) => entry.faction === army.faction);
      const count = Math.max(0, Number(army.count) || 0);
      if (owner && count) {
        if (army.faction === 'ixians') this.transferIxianTypesToTanks(state, army, count);
        owner.troops = Math.max(0, (Number(owner.troops) || 0) - count);
        owner.tanks = (Number(owner.tanks) || 0) + count;
        if (army.faction === 'fremen') owner.fedaykinTanks = (Number(owner.fedaykinTanks) || 0) + Math.min(count, Math.max(0, Number(army.fedaykinCount) || 0));
        destroyed.push({ faction: army.faction, count });
      }
    }
    state.armies['shield-wall'] = [];
    state.shieldWallDestroyed = true;
    state.removedTreacheryCards ||= [];
    state.removedTreacheryCards.push(card);
    return { ok: true, destroyed, affectedSites: ['arrakeen', 'carthag', 'imperial-basin'] };
  },
  playWeatherControl(state, faction, cardId, movement) {
    if (!state || state.phase !== 0 || state.round <= 1) return { ok: false, reason: 'phase' };
    const player = (state.players || []).find((entry) => entry.faction === faction);
    const cardIndex = player?.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('weather-control') && card.type === 'action') ?? -1;
    const sectors = Number(movement);
    if (cardIndex < 0) return { ok: false, reason: 'card' };
    if (!Number.isInteger(sectors) || sectors < 0 || sectors > 10) return { ok: false, reason: 'movement' };
    const [card] = player.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    state.stormOverride = sectors;
    state.stormMovementPreview = { movement: sectors, dice: null, kind: 'weather-control' };
    return { ok: true, movement: sectors };
  },
  playTleilaxuGhola(state, faction, cardId, { kind = 'forces', count = 1, fedaykinCount = 0, leaderId = null } = {}) {
    const player = state?.players?.find((entry) => entry.faction === faction);
    const cardIndex = player?.hand?.findIndex((card) => card.id === cardId && card.id.startsWith('tleilaxu-ghola') && card.type === 'action') ?? -1;
    if (!player || cardIndex < 0) return { ok: false, reason: 'card' };
    if (kind === 'leader') {
      const dead = (state.leadersInTanks || []).find((entry) => entry.faction === faction && entry.leaderId === leaderId);
      if (!dead || dead.leaderId === 'choam-auditor' || dead.leaderId === this.DUKE_VIDAL.id) return { ok: false, reason: 'leader' };
      if (dead.leaderId === 'atreides-kwisatz-haderach') {
        if (faction !== 'atreides') return { ok: false, reason: 'leader' };
        player.kwisatzHaderachAlive = true;
        player.kwisatzHaderachActive = true;
        player.kwisatzHaderachRevivedBefore = true;
      } else {
        player.leaders ||= [];
        if (!player.leaders.some((leader) => leader.id === dead.leaderId)) player.leaders.push({ id: dead.leaderId, name: dead.name, strength: dead.strength });
      }
      state.leadersInTanks = state.leadersInTanks.filter((entry) => entry !== dead);
      const [card] = player.hand.splice(cardIndex, 1);
      (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
      this.collectTleilaxuGholaIncome(state);
      return { ok: true, kind: 'leader', leaderId: dead.leaderId, name: dead.name, free: true };
    }
    const amount = Math.trunc(Number(count));
    const fedaykin = Math.trunc(Number(fedaykinCount));
    const tanksAvailable = Math.max(0, Math.trunc(Number(player.tanks) || 0));
    const fedTanks = faction === 'fremen' ? Math.min(tanksAvailable, Math.max(0, Math.trunc(Number(player.fedaykinTanks) || 0))) : 0;
    const regularTanks = Math.max(0, tanksAvailable - fedTanks);
    if (kind !== 'forces' || !Number.isInteger(amount) || amount < 1 || amount > 5 || amount > tanksAvailable || !Number.isInteger(fedaykin) || fedaykin < 0 || fedaykin > amount || fedaykin > fedTanks || amount - fedaykin > regularTanks) return { ok: false, reason: 'forces' };
    player.tanks = tanksAvailable - amount;
    player.reserve = (Number(player.reserve) || 0) + amount;
    if (fedaykin) {
      player.fedaykinTanks = fedTanks - fedaykin;
      player.fedaykinReserve = (Number(player.fedaykinReserve) || 0) + fedaykin;
    }
    const [card] = player.hand.splice(cardIndex, 1);
    (state.treacheryDiscard || (state.treacheryDiscard = [])).push(card);
    this.collectTleilaxuGholaIncome(state);
    return { ok: true, kind: 'forces', count: amount, fedaykinCount: fedaykin, free: true };
  },
  peekNextStorm(state) {
    const forecastState = { rngSeed: (Number(state?.rngSeed) >>> 0) || 1 };
    const dice = [1 + this.random(forecastState, 3), 1 + this.random(forecastState, 3)];
    const movement = dice[0] + dice[1];
    return { dice, movement, sector: ((Number(state?.stormSector) - movement) % 18 + 18) % 18, rngSeedAfter: forecastState.rngSeed };
  },
  resolveStorm(state, sites, rolls = null) {
    const events = [];
    let movement;
    let stormCard = null;
    const consumeStormCard = () => {
      if (state.stormDeckMode !== true) return null;
      const card = this.drawStormCard(state);
      if (card) (state.stormDiscard ||= []).push(card);
      state.stormCard = card ? { id: card.id, name: card.name } : null;
      state.stormPauseThisRound = !!card?.pause;
      return card;
    };
    if (state.stormMovementPreview) {
      const preview = state.stormMovementPreview;
      movement = Math.max(0, Math.min(40, Number(preview.movement) || 0));
      const deck = state.stormDeckMode === true && !preview.dice;
      stormCard = preview.card || null;
      if (deck) stormCard = consumeStormCard() || stormCard;
      if (preview.kind === 'initial') {
        state.stormStarted = true;
        events.push(preview.dice
          ? `Начальная буря: ${preview.dice[0]} + ${preview.dice[1]} = ${movement} секторов.`
          : `Начальная буря по карте «${stormCard?.name || 'буря'}»: ${movement} секторов.`);
      } else if (preview.kind === 'weather-control') {
        state.stormOverride = null;
        state.stormForecast = null;
        events.push(`Контроль погоды: выбран ход бури на ${movement} секторов.`);
      } else {
        state.stormForecast = null;
        events.push(preview.dice
          ? `Буря: ${preview.dice[0]} + ${preview.dice[1]} = ${movement} секторов.`
          : `Буря по карте «${stormCard?.name || 'буря'}»: ${movement} секторов.`);
        // Discovery location "Wind pass": its holder may add or subtract one sector.
        const adjust = Math.trunc(Number(state.discoveryStormAdjust) || 0);
        if (adjust) {
          const holders = (state.discoveryOnMap || []).filter((entry) => entry.revealed && entry.token.id === 'discovery-weather'
            && (state.armies[entry.siteId] || []).some((army) => army.count > 0));
          if (holders.length) {
            movement = Math.max(0, Math.min(40, movement + adjust));
            events.push(`Дискавери-локация «Ветровой проход» сдвинула бурю на ${adjust} сектор.`);
          }
        }
        state.discoveryStormAdjust = 0;
      }
      state.stormMovementPreview = null;
    } else if (state.round === 1 && !state.stormStarted) {
      if (state.stormDeckMode === true && !rolls) {
        stormCard = consumeStormCard();
        movement = Math.max(0, Math.trunc(Number(stormCard?.move) || 0));
        state.stormStarted = true;
        events.push(`Начальная буря по карте «${stormCard?.name || 'буря'}»: ${movement} секторов.`);
      } else {
        const dice = rolls || [this.random(state, 21), this.random(state, 21)];
        movement = dice[0] + dice[1];
        state.stormStarted = true;
        events.push(`Начальная буря: ${dice[0]} + ${dice[1]} = ${movement} секторов.`);
      }
    } else if (Number.isInteger(state.stormOverride)) {
      movement = Math.max(0, Math.min(10, state.stormOverride));
      state.stormOverride = null;
      state.stormForecast = null;
      events.push(`Контроль погоды: выбран ход бури на ${movement} секторов.`);
    } else if (state.stormDeckMode === true && !rolls) {
      stormCard = consumeStormCard();
      movement = Math.max(0, Math.trunc(Number(stormCard?.move) || 0));
      if (stormCard?.wheel) {
        const wheel = this.resolveStormWheel(state, state.stormWheelDials || [1, 1]);
        movement = wheel.movement;
        events.push(`Колесо бури: ${wheel.dials[0]} + ${wheel.dials[1]} = ${movement} секторов.`);
      } else {
        events.push(`Буря по карте «${stormCard?.name || 'буря'}»: ${movement} секторов.`);
      }
      if (stormCard?.pause || movement === 0) events.push('Карта бури говорит: буря не движется.');
      state.stormForecast = null;
    } else {
      const dice = rolls || (Array.isArray(state.stormForecast?.dice) ? state.stormForecast.dice : [1 + this.random(state, 3), 1 + this.random(state, 3)]);
      movement = dice[0] + dice[1];
      state.stormForecast = null;
      events.push(`Буря: ${dice[0]} + ${dice[1]} = ${movement} секторов.`);
    }
    const previous = state.stormSector || 0;
    const swept = [];
    // Storm card "Reposition the storm to the next Faction Marker, changing who is
    // first player in storm order": only forces and spice under the storm at its
    // stop are destroyed, not those it passes over.
    let repositionOnly = false;
    if (stormCard?.marker) {
      // "Reposition the storm to the next Faction Marker, changing who is first
      // player in storm order": the marker belongs to the faction after the current
      // first player, and moving the storm there makes that faction first.
      const currentFirst = Number.isInteger(state.firstPlayer) ? state.firstPlayer : 0;
      const nextMarker = this.nextStormOrderIndex(state, currentFirst);
      const targetPlayer = state.players?.[nextMarker >= 0 ? nextMarker : 0];
      const target = targetPlayer?.markerSector;
      if (Number.isInteger(target)) {
        state.stormSector = ((target % 18) + 18) % 18;
        repositionOnly = true;
        state.stormMarkerFirstPlayer = Number.isInteger(nextMarker) && nextMarker >= 0 ? nextMarker : 0;
        events.push(`Метка бури: буря переставлена к маркеру фракции (сектор ${state.stormSector + 1}); первый игрок меняется.`);
      }
      state.stormSector ??= previous;
    } else {
      for (let step = 1; step <= movement; step++) swept.push(((previous - step) % 18 + 18) % 18);
      state.stormSector = ((previous - movement) % 18 + 18) % 18;
    }
    const resolveForcesInSector = (sector, skipFremen = false) => {
      // A sector is a wedge containing multiple territories; the storm affects every one of them.
      for (const site of sites.filter((entry) => (entry.sector ?? entry.stormWedge) === sector)) {
        const stormExposesStrongholds = state.shieldWallDestroyed && ['arrakeen', 'carthag', 'imperial-basin'].includes(site.id);
        if (site.terrain !== 'sand' && !stormExposesStrongholds) continue;
        const survivors = [];
        for (const army of state.armies[site.id] || []) {
          const player = state.players.find((p) => p.faction === army.faction);
          if (!player) continue;
          const fremenShelter = army.faction === 'fremen';
          if (fremenShelter && skipFremen) { survivors.push(army); continue; }
          const lost = fremenShelter ? Math.ceil(army.count / 2) : army.count;
          if (army.faction === 'ixians') this.transferIxianTypesToTanks(state, army, lost);
          player.troops = Math.max(0, player.troops - lost);
          player.tanks = (player.tanks || 0) + lost;
          const fedaykinLost = Math.max(0, lost - (army.count - (Number(army.fedaykinCount) || 0)));
          if (fremenShelter && fedaykinLost) player.fedaykinTanks = (Number(player.fedaykinTanks) || 0) + fedaykinLost;
          const remaining = army.count - lost;
          if (remaining) survivors.push({ ...army, count: remaining, ...(fremenShelter ? { fedaykinCount: Math.max(0, (Number(army.fedaykinCount) || 0) - fedaykinLost) } : {}) });
          events.push(`Буря уничтожила ${lost} из ${army.count} войск фракции ${army.faction} в «${site.name}»${fremenShelter ? ' (защита Фрименов)' : ''}.`);
        }
        state.armies[site.id] = survivors;
      }
    };
    // The starting sector is not affected merely because the storm leaves it.
    // Apply damage to sectors the storm passes over, including its final sector;
    // if it does not move, its starting sector is also where it stops.
    const affectedSectors = repositionOnly ? [state.stormSector] : [...new Set(swept.length ? swept : [previous])];
    for (const sector of affectedSectors) {
      for (const site of sites.filter((entry) => (entry.sector ?? entry.stormWedge) === sector)) {
        const sweptAmbassadors = this.removeEcazAmbassadorsFromSite(state, site.id);
        for (const marker of sweptAmbassadors) events.push(`Буря смела жетон посла «${marker.tokenFaction}» в «${site.name}»; жетон возвращён в запас Эказ.`);
        const spice = state.spiceOnMap[site.id] || 0;
        if (spice) { state.spiceOnMap[site.id] = 0; state.spiceBank = (state.spiceBank || 0) + spice; events.push(`Буря унесла ${spice} пряности из «${site.name}».`); }
      }
      resolveForcesInSector(sector);
      // A No-Field token caught in the storm is revealed and its forces are lost.
      for (const token of (state.noFieldTokens || []).filter((entry) => entry.siteId
        && (sites.find((site) => site.id === entry.siteId)?.sector ?? sites.find((site) => site.id === entry.siteId)?.stormWedge) === sector)) {
        const richese = state.players.find((entry) => entry.faction === 'richese');
        if (richese) {
          richese.reserve = Math.max(0, (Number(richese.reserve) || 0) - token.value);
          richese.tanks = (Number(richese.tanks) || 0) + token.value;
          events.push(`Буря раскрыла жетон Нет-Поля Ричез (${token.value}) в «${sites.find((site) => site.id === token.siteId)?.name || token.siteId}»; силы потеряны.`);
        }
        state.noFieldTokens = state.noFieldTokens.filter((entry) => entry !== token);
      }
    }
    if (repositionOnly) {
      // "Forces and spice in sand territories covered by the storm are sent to the
      // Tleilaxu Tanks and Spice Bank, but no forces or spice are destroyed by the
      // storm's movement." — only the stop sector was handled above.
    }
    const forecast = this.peekNextStorm(state);
    state.rngSeed = forecast.rngSeedAfter;
    // With the Storm deck the next movement is the printed card, so the forecast
    // only carries the top card for Storm Insight.
    state.stormForecast = state.stormDeckMode === true
      ? { card: this.peekStormDeck(state), movement: Number(this.peekStormDeck(state)?.move) || 0, sector: ((state.stormSector - (Number(this.peekStormDeck(state)?.move) || 0)) % 18 + 18) % 18 }
      : { dice: forecast.dice, movement: forecast.movement, sector: forecast.sector };
    this.updateStormOrder(state);
    // The Storm card that repositions to a Faction Marker also makes that faction
    // the first player this round.
    if (Number.isInteger(state.stormMarkerFirstPlayer)) {
      state.firstPlayer = state.stormMarkerFirstPlayer;
      state.stormMarkerFirstPlayer = null;
    }
    return events;
  },
  placeChoamInflation(state, mode) {
    const choam = state?.players?.find((entry) => entry.faction === 'choam');
    if (!state || state.phase !== 8 || state.winner || !choam) return { ok: false, reason: 'phase' };
    if (state.choamInflationUsed || state.choamInflation) return { ok: false, reason: 'used' };
    if (!['double', 'cancel'].includes(mode)) return { ok: false, reason: 'mode' };
    state.choamInflation = { mode, flipped: false, placedAtRound: state.round };
    state.choamInflationUsed = true;
    return { ok: true, mode };
  },
  advanceChoamInflationAtMentat(state) {
    const token = state?.choamInflation;
    if (!token || Number(token.placedAtRound) >= Number(state.round)) return null;
    if (!token.flipped) {
      token.mode = token.mode === 'double' ? 'cancel' : 'double';
      token.flipped = true;
      token.placedAtRound = state.round;
      return { event: 'flipped', mode: token.mode };
    }
    state.choamInflation = null;
    return { event: 'removed' };
  },
  resolveCharity(state) {
    const events = [];
    if (state.choamInflation?.mode === 'cancel') return ['CHOAM Charity отменена токеном Inflation на этот раунд.'];
    const targetCharity = state.choamInflation?.mode === 'double' ? 4 : 2;
    const choam = state.players.find((player) => player.faction === 'choam');
    const charityRecipients = [];
    if (choam) {
      const choamBonus = this.choamTupileLowThreshold(state) ? 1 : 0;
      const grant = Math.min(state.players.length * targetCharity + choamBonus, Math.max(0, Number(state.spiceBank) || 0));
      choam.spice += grant;
      state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) - grant);
      if (grant) { charityRecipients.push('choam'); events.push(`CHOAM: выплата за ${state.players.length} фракции +${grant} пряности из банка${choamBonus ? ' (включая +1 по низкому порогу Тупиле)' : targetCharity > 2 ? ' (удвоена)' : ''}.`); }
    }
    for (const player of state.players) {
      if (player === choam) continue;
      const desired = player.faction === 'bene-gesserit' ? targetCharity : player.spice <= 1 ? targetCharity - player.spice : 0;
      if (!desired) continue;
      const fund = choam ? Math.max(0, Number(choam.spice) || 0) : Math.max(0, Number(state.spiceBank) || 0);
      const offer = Math.min(desired, fund);
      if (!offer) continue;
      const amount = this.claimCharity(player, player.faction === 'bene-gesserit' ? offer : player.spice + offer);
      if (!amount) continue;
      charityRecipients.push(player.faction);
      if (choam) choam.spice = Math.max(0, choam.spice - amount);
      else state.spiceBank = Math.max(0, (Number(state.spiceBank) || 0) - amount);
      events.push(`${player.faction}: CHOAM Charity +${amount} пряности${choam ? ' от CHOAM' : ' из банка'}.`);
    }
    // Homeworld Low Threshold: the faction collects 1 extra spice directly from
    // the Spice Bank when collecting CHOAM Charity.
    for (const player of state.players) {
      if (player === choam || !this.lowThresholdActive(state, player.faction)) continue;
      // Tupile's low threshold is CHOAM's own advantage (see above).
      if (player.faction === 'choam') continue;
      if ((Number(state.spiceBank) || 0) < 1) break;
      player.spice = (Number(player.spice) || 0) + 1;
      state.spiceBank -= 1;
      events.push(`${player.faction}: +1 пряность из банка по низкому порогу родного мира «${this.homeworldDisplayName(player.faction)}».`);
      if (!charityRecipients.includes(player.faction)) charityRecipients.push(player.faction);
    }
    events.push(...this.collectTechTokenIncome(state, 'spiceProduction', charityRecipients));
    return events;
  },
  resolveFreeRevival(state) {
    const events = [];
    const revivalRecipients = [];
    for (const player of state.players) {
      let revived = 0;
      const freeLimit = this.freeRevivalLimitFor(state, player);
      while (player.tanks > 0 && player.revivedThisTurn < Math.min(this.revivalForceLimitFor(state), freeLimit)) {
        // `reviveOne` reports a paid revival as not free, which also covers Salusa
        // Secundus' ban on free Sardaukar: the free slot takes a standard force,
        // and when the Tanks hold nothing but Sardaukar it ends here.
        const result = this.reviveOne(player, 2, false, freeLimit, 3, 'suboid', state);
        if (!result.ok || !result.free) break;
        revived++;
      }
      if (revived) { revivalRecipients.push(player.faction); events.push(`${player.faction}: автоматически возрождено ${revived} бесплатных войск.`); }
    }
    events.push(...this.collectTechTokenIncome(state, 'axlotlTanks', revivalRecipients));
    return events;
  },
  resolvePhase(state, sites) {
    if (state.pendingMoritaniExtortion) return [];
    if (state.phase === 0) return this.resolveStorm(state, sites);
    if (state.phase === 1) return this.resolveSpiceBlow(state, sites);
    if (state.phase === 2) return this.resolveCharity(state);
    if (state.phase === 7) return this.harvestSpice(state, sites);
    if (state.phase === 8) {
      if (state.moritaniMentatResolvedRound === state.round) return [];
      const winner = this.checkVictory(state, sites);
      // Homeworld upkeep: occupiers are recomputed from the forces parked on each
      // card, the Harkonnen threshold bonus re-arms, and an occupier of Ecaz takes
      // Duke Vidal.
      this.updateHomeworldOccupiers(state);
      state.harkonnenThresholdBonusThisRound = false;
      const ecazOccupied = this.applyEcazHomeworldOccupied(state);
      const replacementTraitor = this.refreshMoritaniTraitorAtMentat(state);
      const extortionEvents = this.collectMoritaniExtortion(state);
      this.clearMoritaniDukeVidalAtMentat(state);
      state.moritaniMentatResolvedRound = state.round;
      const moritaniEvents = [
        ...(replacementTraitor ? [`Моретани получили новую карту предателя: ${replacementTraitor.name} (${replacementTraitor.faction}).`] : []),
        ...(ecazOccupied.ok ? [`Родной мир Эказ занят «${ecazOccupied.occupier}»: Дюк Видаль переходит к оккупанту${ecazOccupied.revived ? ' и возрождается из Баков' : ''}.`] : []),
      ];
      if (winner) return [...moritaniEvents, ...extortionEvents, `Победитель: ${winner.factions.join(' и ')}.`];
      const events = ['Победителя пока нет.', ...moritaniEvents, ...extortionEvents];
      const finalRound = Math.max(1, Math.trunc(Number(state.maxRounds) || 10));
      if (state.round >= finalRound) {
        state.winner = { factions: [], reason: 'no-winner', count: 0 };
        events[0] = 'Партия завершена без победителя: ни одна фракция не выполнила условие победы.';
        return events;
      }
      const inflation = this.advanceChoamInflationAtMentat(state);
      if (inflation?.event === 'flipped') events.push(`Токен CHOAM Inflation перевёрнут: теперь ${inflation.mode === 'double' ? 'удваивает' : 'отменяет'} CHOAM Charity следующего раунда.`);
      if (inflation?.event === 'removed') events.push('Токен CHOAM Inflation удалён из игры.');
      return events;
    }
    return [];
  },
  advancePhase(state, phaseCount) {
    if (state.winner) return { roundAdvanced: false, round: state.round, phase: state.phase, ended: true };
    if ('choamKullArmed' in state) state.choamKullArmed = null;
    if ('choamKullBlocked' in state) state.choamKullBlocked = null;
    if (state.phase === 4 && Array.isArray(state.choamBlockedFreeRevivalFactions)) state.choamBlockedFreeRevivalFactions = [];
    if (state.phase === 5) {
      for (const player of state.players || []) player.choamKulonBonus = 0;
      state.choamMovementBlock = null;
    }
    state.phase += 1;
    if ('spiceBlowResolved' in state) state.spiceBlowResolved = false;
    if (state.phase >= phaseCount) {
      state.phase = 0;
      state.round += 1;
      if ('battleState' in state) state.battleState = null;
      if ('usedLeaders' in state) state.usedLeaders = [];
      if ('revivalIncomeBlockedThisRound' in state) state.revivalIncomeBlockedThisRound = false;
      if ('ecazAmbassadorsPlacedThisRound' in state) state.ecazAmbassadorsPlacedThisRound = 0;
      if ('advancedSpiceBlowCount' in state) state.advancedSpiceBlowCount = 0;
      if ('spiceWormsThisPhase' in state) state.spiceWormsThisPhase = 0;
      if ('stormPauseThisRound' in state) state.stormPauseThisRound = false;
      if ('harkonnenThresholdBonusThisRound' in state) state.harkonnenThresholdBonusThisRound = false;
      if ('revivalKaramaWindow' in state) state.revivalKaramaWindow = false;
      if ('revivalKaramaWindowInitialized' in state) state.revivalKaramaWindowInitialized = false;
      if ('revivalKaramaResponders' in state) state.revivalKaramaResponders = [];
      if ('revivalKaramaResponseIndex' in state) state.revivalKaramaResponseIndex = 0;
      if ('revivalForceLimitBoostFactions' in state) state.revivalForceLimitBoostFactions = [];
      if ('tleilaxuRevivalBoostSetThisRound' in state) state.tleilaxuRevivalBoostSetThisRound = false;
      for (const player of state.players || []) {
        player.revivedThisTurn = 0;
        player.leaderRevivedThisTurn = false;
        player.kwisatzHaderachUsedThisTurn = false;
        player.fedaykinRevivedThisTurn = false;
        player.sardaukarRevivedThisTurn = 0;
        player.sardaukarExtraRevivals = 0;
        player.charityClaimed = false;
        player.shipmentUsed = false;
        player.shipmentBlockedThisRound = false;
        player.movementUsed = false;
        player.movementExecutedThisTurn = false;
        player.harjUsedThisTurn = false;
        player.harjMovementReady = false;
        player.movementDone = false;
        player.revivalDone = false;
        player.technologyUsedThisRound = false;
        player.technologyBlockedThisRound = false;
        player.revivalBlockedThisRound = false;
        player.revivalsPlacedThisRound = 0;
        player.freeRevivalIncomeClaimedThisRound = false;
        player.faceDancerRedrawUsedThisRound = false;
      }
      return { roundAdvanced: true, round: state.round, phase: state.phase };
    }
    if (state.phase === 3 && !state.auction && Array.isArray(state.players)) this.beginAuction(state);
    if (state.phase === 4) {
      for (const player of state.players || []) player.revivalDone = false;
      state.revivalForceLimitBoostFactions = [];
      state.tleilaxuRevivalBoostSetThisRound = false;
      this.beginTleilaxuRevivalKaramaWindow(state);
    }
    return { roundAdvanced: false, round: state.round, phase: state.phase };
  },
  nextSeat(state, seatCount) {
    if (seatCount < 1) return 0;
    state.active = (state.active + 1) % seatCount;
    return state.active;
  },
  adjustSpice(player, delta) {
    if (!player || !Number.isFinite(delta)) return 0;
    const before = Math.max(0, Number(player.spice) || 0);
    player.spice = Math.max(0, before + Math.trunc(delta));
    return player.spice - before;
  },
  adjustArmy(state, siteId, factionId, delta) {
    if (!state || !siteId || !factionId || !Number.isFinite(delta) || !delta) return { ok: false, count: 0, total: 0 };
    const list = state.armies[siteId] || (state.armies[siteId] = []);
    let entry = list.find((item) => item.faction === factionId);
    if (!entry && delta > 0) {
      entry = { faction: factionId, count: 0 };
      list.push(entry);
    }
    if (!entry || (delta < 0 && entry.count <= 0)) return { ok: false, count: 0, total: 0 };
    const player = state.players.find((item) => item.faction === factionId);
    const step = Math.trunc(delta);
    const fedaykin = Math.max(0, Number(entry.fedaykinCount) || 0);
    const regularOnMap = Math.max(0, entry.count - fedaykin);
    const regularReserve = player ? Math.max(0, player.reserve - (Number(player.fedaykinReserve) || 0)) : Infinity;
    if (step > 0 && player && regularReserve < step) return { ok: false, count: entry.count, total: player.troops };
    if (step < 0 && -step > entry.count) return { ok: false, count: entry.count, total: player?.troops || 0 };
    const before = entry.count;
    entry.count = Math.max(0, before + step);
    const change = entry.count - before;
    if (player) {
      player.troops = Math.max(0, (Number(player.troops) || 0) + change);
      player.reserve = Math.max(0, (Number(player.reserve) || 0) - change);
      if (change > 0) this.spendSardaukarReserve(player, change);
      if (change < 0) {
        const removed = -change;
        const fedaykinRemoved = Math.max(0, removed - regularOnMap);
        entry.fedaykinCount = Math.max(0, fedaykin - fedaykinRemoved);
        player.tanks = (Number(player.tanks) || 0) + removed;
        player.fedaykinTanks = (Number(player.fedaykinTanks) || 0) + fedaykinRemoved;
        // `removed` Sardaukar go to the Tanks but never more than the Sardaukar the
        // Emperor could have had there.
        if (player.faction === 'emperor') player.sardaukarTanks = Math.min(5, Math.max(0, Number(player.sardaukarTanks) || 0) + removed);
      }
    }
    if (!entry.count) state.armies[siteId] = list.filter((item) => item.count > 0);
    return { ok: change !== 0, count: Math.max(0, entry.count), total: player ? player.troops : 0 };
  },
  claimCharity(player, amount = 2) {
    if (!player || player.charityClaimed) return 0;
    const target = Math.max(0, Math.trunc(amount));
    if (player.faction !== 'bene-gesserit' && player.spice > 1) return 0;
    const gained = player.faction === 'bene-gesserit' ? target : Math.max(0, target - player.spice);
    player.spice += gained;
    player.charityClaimed = true;
    return gained;
  },
  collectTleilaxuFreeRevivalIncome(state, faction) {
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    const payer = state?.players?.find((entry) => entry.faction === faction);
    if (!tleilaxu || !payer || payer.freeRevivalIncomeClaimedThisRound || state.revivalIncomeBlockedThisRound) return { ok: false, reason: 'unavailable' };
    // Tleilax Low Threshold: no spice when other factions take Free Revival.
    if (this.lowThresholdActive(state, 'tleilaxu')) return { ok: false, reason: 'threshold' };
    if ((Number(state.spiceBank) || 0) < 1) return { ok: false, reason: 'bank' };
    state.spiceBank -= 1;
    tleilaxu.spice = (Number(tleilaxu.spice) || 0) + 1;
    payer.freeRevivalIncomeClaimedThisRound = true;
    return { ok: true, amount: 1 };
  },
  collectTleilaxuGholaIncome(state) {
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    if (!tleilaxu || state.revivalIncomeBlockedThisRound || (Number(state.spiceBank) || 0) < 1) return { ok: false, reason: 'unavailable' };
    state.spiceBank -= 1;
    tleilaxu.spice = (Number(tleilaxu.spice) || 0) + 1;
    return { ok: true, amount: 1 };
  },
  payRevivalCost(state, payerFaction, amount) {
    const paid = Math.max(0, Math.trunc(Number(amount) || 0));
    if (!paid) return { paid: 0, recipient: null };
    const tleilaxu = state?.players?.find((entry) => entry.faction === 'tleilaxu');
    if (tleilaxu && payerFaction !== 'tleilaxu' && !state.revivalIncomeBlockedThisRound) {
      tleilaxu.spice = (Number(tleilaxu.spice) || 0) + paid;
      return { paid, recipient: 'tleilaxu' };
    }
    state.spiceBank = Math.max(0, Number(state.spiceBank) || 0) + paid;
    return { paid, recipient: 'bank' };
  },
  reviveOne(player, spiceCost = 2, fedaykin = false, freeRevivalLimit = player?.freeRevival, forceLimit = 3, ixianForceType = 'suboid', state = null) {
    if (!player || player.tanks <= 0 || (!['tleilaxu', 'choam'].includes(player.faction) && player.revivedThisTurn >= forceLimit)) return { ok: false, reason: 'limit' };
    if (fedaykin && (player.faction !== 'fremen' || player.fedaykinTanks <= 0 || player.fedaykinRevivedThisTurn)) return { ok: false, reason: 'fedaykin' };
    const isIxian = player.faction === 'ixians';
    const validIxianType = ['cyborg', 'suboid'].includes(ixianForceType);
    const ixianTanks = !isIxian ? 0 : Math.max(0, Number(player[`${ixianForceType}Tanks`]) || 0);
    const regularTanks = isIxian ? ixianTanks : Math.max(0, Number(player.tanks) - (Number(player.fedaykinTanks) || 0));
    if (isIxian && !validIxianType) return { ok: false, reason: 'force-type' };
    if (!fedaykin && regularTanks <= 0) return { ok: false, reason: 'unavailable' };
    const actualCost = isIxian && ixianForceType === 'cyborg' ? 3 : spiceCost;
    // Salusa Secundus Low Threshold: "Your Sardaukar forces may not be revived for
    // free." A free slot therefore revives a standard force instead; if the Tanks
    // hold nothing but Sardaukar the revival has to be paid for.
    const sardaukarTanksLeft = player.faction === 'emperor' ? Math.max(0, Number(player.sardaukarTanks) || 0) : 0;
    const freeBanned = !fedaykin && sardaukarTanksLeft > 0
      && this.sardaukarFreeRevivalBanned(state, player);
    const standardTanks = player.faction === 'emperor'
      ? Math.max(0, regularTanks - sardaukarTanksLeft) : regularTanks;
    const sardaukarRevival = player.faction === 'emperor' && sardaukarTanksLeft > 0
      && !(freeBanned && standardTanks > 0 && player.revivedThisTurn < Math.max(0, Number(freeRevivalLimit) || 0));
    const isFree = !(isIxian && ixianForceType === 'cyborg')
      && !(freeBanned && sardaukarRevival)
      && player.revivedThisTurn < Math.max(0, Number(freeRevivalLimit) || 0);
    if (!isFree && player.spice < actualCost) return { ok: false, reason: 'spice' };
    if (!isFree) player.spice -= actualCost;
    player.tanks -= 1;
    player.reserve += 1;
    // Emperor: only one Sardaukar may be revived normally per round (faction sheet)
    // and every revived Sardaukar goes back to Salusa Secundus' reserve.
    if (player.faction === 'emperor' && sardaukarRevival) {
      player.sardaukarTanks = Math.max(0, (Number(player.sardaukarTanks) || 0) - 1);
      player.sardaukarRevivedThisTurn = (Number(player.sardaukarRevivedThisTurn) || 0) + 1;
      player.sardaukarReserve = Math.min(
        Math.max(0, Number(player.reserve) || 0),
        Math.max(0, Number(player.sardaukarReserve) || 0) + 1,
      );
    }
    if (isIxian) {
      player[`${ixianForceType}Tanks`] = Math.max(0, ixianTanks - 1);
      player[`${ixianForceType}Reserve`] = Math.max(0, (Number(player[`${ixianForceType}Reserve`]) || 0) + 1);
    }
    if (fedaykin) { player.fedaykinTanks -= 1; player.fedaykinReserve = (Number(player.fedaykinReserve) || 0) + 1; player.fedaykinRevivedThisTurn = true; }
    player.revivedThisTurn += 1;
    return { ok: true, free: isFree, ...(isIxian ? { ixianForceType } : {}), ...(fedaykin ? { fedaykin: true } : {}), ...(player.faction === 'emperor' && sardaukarRevival ? { sardaukar: true } : {}), spicePaid: isFree ? 0 : actualCost };
  },
  reviveForces(player, requested, spiceCost = 2, includeFedaykin = false, freeRevivalLimit = player?.freeRevival, forceLimit = 3, state = null, ixianForceType = 'suboid') {
    if (!player || !Number.isFinite(Number(requested))) return { ok: false, reason: 'invalid', count: 0, paid: 0 };
    const wanted = Math.max(0, Math.trunc(Number(requested)));
    const useFedaykin = !!includeFedaykin && player.faction === 'fremen' && player.fedaykinTanks > 0 && !player.fedaykinRevivedThisTurn;
    if (includeFedaykin && !useFedaykin) return { ok: false, reason: 'fedaykin', count: 0, fedaykinCount: 0, paid: 0 };
    if (useFedaykin && wanted < 1) return { ok: false, reason: 'invalid', count: 0, fedaykinCount: 0, paid: 0 };
    if (player.faction === 'ixians' && !['cyborg', 'suboid'].includes(ixianForceType)) return { ok: false, reason: 'force-type', count: 0, paid: 0 };
    const remainingLimit = ['tleilaxu', 'choam'].includes(player.faction)
      ? Math.max(0, Number(player.tanks) || 0)
      : Math.max(0, Math.trunc(Number(forceLimit) || 0) - (Number(player.revivedThisTurn) || 0));
    const regularTanks = player.faction === 'ixians'
      ? Math.max(0, Number(player[`${ixianForceType}Tanks`]) || 0)
      : Math.max(0, Number(player.tanks) - (Number(player.fedaykinTanks) || 0));
    const ixianSpiceCost = player.faction === 'ixians' && ixianForceType === 'cyborg' ? 3 : spiceCost;
    // Sardaukar revivals: one per round beyond a one-time Karama "War Machine" boost.
    const emperorSardaukarTanks = player.faction === 'emperor' ? Math.max(0, Number(player.sardaukarTanks) || 0) : 0;
    const sardaukarAlreadyRevived = Math.max(0, Number(player.sardaukarRevivedThisTurn) || 0);
    const sardaukarRevivalCap = 1 + Math.max(0, Number(player.sardaukarExtraRevivals) || 0);
    const regularWanted = Math.max(0, wanted - (useFedaykin ? 1 : 0));
    let regularCount = Math.min(regularWanted, Math.max(0, remainingLimit - (useFedaykin ? 1 : 0)), regularTanks);
    // The Emperor may revive only one Sardaukar per round (plus Karama/Ghola extras);
    // any further revivals must use standard forces.
    if (player.faction === 'emperor') {
      const standard = Math.max(0, regularTanks - emperorSardaukarTanks);
      const allowedSardaukar = Math.min(emperorSardaukarTanks, Math.max(0, sardaukarRevivalCap - sardaukarAlreadyRevived));
      regularCount = Math.min(regularCount, standard + allowedSardaukar);
    }
    const before = Number(player.revivedThisTurn) || 0;
    let paid = 0;
    let freeSuboids = 0;
    // The threshold is judged on the reserves at the start of the revival, not
    // after the revived forces have already landed back home.
    const ixHighThreshold = state ? !this.lowThresholdActive(state, 'ixians') : true;
    for (let i = 0; i < regularCount; i++) {
      const result = this.reviveOne(player, ixianSpiceCost, false, freeRevivalLimit, forceLimit, ixianForceType, state);
      if (!result.ok) break;
      if (!result.free) {
        paid += result.spicePaid;
        // Ix High Threshold: "When you pay to revive a Cyborg, you get 2 Suboids
        // for free." The pair leaves the tanks without a revival slot.
        if (player.faction === 'ixians' && ixianForceType === 'cyborg' && ixHighThreshold) {
          const bonus = Math.min(2, Math.max(0, Number(player.suboidTanks) || 0));
          if (bonus) {
            player.suboidTanks -= bonus;
            player.suboidReserve = (Number(player.suboidReserve) || 0) + bonus;
            freeSuboids += bonus;
          }
        }
      }
    }
    let fedaykinCount = 0;
    if (useFedaykin && player.revivedThisTurn - before === regularCount) {
      const result = this.reviveOne(player, spiceCost, true, freeRevivalLimit, forceLimit, 'suboid', state);
      if (result.ok) { fedaykinCount = 1; if (!result.free) paid += result.spicePaid; }
    }
    const revived = (Number(player.revivedThisTurn) || 0) - before;
    const freeRevived = player.faction === 'ixians' && ixianForceType === 'cyborg' ? 0
      : Math.max(0, Math.min(revived, Math.max(0, Number(freeRevivalLimit) || 0) - before));
    const techTokenIncome = freeRevived && state ? this.collectTechTokenIncome(state, 'axlotlTanks', [player.faction]) : [];
    return { ok: revived > 0 || wanted === 0, count: revived, ...(player.faction === 'ixians' ? { ixianForceType } : {}), ...(fedaykinCount ? { fedaykinCount } : {}), ...(freeSuboids ? { freeSuboids } : {}), paid, reason: revived === 0 && wanted > 0 ? 'unavailable' : null, ...(techTokenIncome.length ? { techTokenIncome } : {}) };
  },
  leaderRevivalCandidates(state, faction) {
    const player = state.players?.find((entry) => entry.faction === faction);
    const roster = player?.leaders || [];
    if (!roster.length) return [];
    const dead = (state.leadersInTanks || []).filter((entry) => entry.faction === faction);
    const deadById = new Map(dead.map((entry) => [entry.leaderId, entry]));
    const allDeadIds = new Set(deadById.keys());
    const revived = (state.revivedLeaders || {})[faction] || [];
    const cycleComplete = roster.every((leader) => revived.includes(leader.id) && allDeadIds.has(leader.id));
    if (faction === 'ecaz' && deadById.has(this.DUKE_VIDAL.id)) return [deadById.get(this.DUKE_VIDAL.id)];
    if (faction === 'choam' && deadById.has('choam-auditor') && (cycleComplete || !revived.includes('choam-auditor'))) return [deadById.get('choam-auditor')];
    if (!roster.every((leader) => allDeadIds.has(leader.id))) return [];
    const cycle = cycleComplete ? [] : revived;
    return [...deadById.values()].filter((entry) => roster.some((leader) => leader.id === entry.leaderId) && !cycle.includes(entry.leaderId));
  },
  canReviveKwisatzHaderach(state, faction) {
    if (faction !== 'atreides') return false;
    const player = state.players?.find((entry) => entry.faction === faction);
    if (!player?.kwisatzHaderachActive || player.kwisatzHaderachAlive) return false;
    const deadIds = new Set((state.leadersInTanks || []).filter((entry) => entry.faction === faction && entry.special !== 'kwisatz-haderach').map((entry) => entry.leaderId));
    if (!(player.leaders || []).every((leader) => deadIds.has(leader.id))) return false;
    if (!player.kwisatzHaderachRevivedBefore) return true;
    const revivedCycle = (state.revivedLeaders || {})[faction] || [];
    return player.leaders.every((leader) => revivedCycle.includes(leader.id));
  },
  reviveKwisatzHaderach(state, faction) {
    const player = state.players?.find((entry) => entry.faction === faction);
    if (!this.canReviveKwisatzHaderach(state, faction)) return { ok: false, reason: 'not-all-dead' };
    if (player.leaderRevivedThisTurn) return { ok: false, reason: 'used' };
    const cost = 2;
    if (player.spice < cost) return { ok: false, reason: 'spice', cost };
    player.spice -= cost;
    this.payRevivalCost(state, faction, cost);
    state.leadersInTanks = (state.leadersInTanks || []).filter((entry) => !(entry.faction === faction && entry.special === 'kwisatz-haderach'));
    player.kwisatzHaderachAlive = true;
    player.kwisatzHaderachRevivedBefore = true;
    player.leaderRevivedThisTurn = true;
    return { ok: true, cost };
  },
  reviveLeader(state, faction, leaderId) {
    const player = state.players?.find((entry) => entry.faction === faction);
    if (!player || !leaderId) return { ok: false, reason: 'invalid' };
    if (player.leaderRevivedThisTurn) return { ok: false, reason: 'used' };
    const candidates = this.leaderRevivalCandidates(state, faction);
    const deadIndex = (state.leadersInTanks || []).findIndex((entry) => entry.faction === faction && entry.leaderId === leaderId);
    const dead = deadIndex >= 0 ? state.leadersInTanks[deadIndex] : null;
    if (!dead || !candidates.some((entry) => entry.leaderId === leaderId)) return { ok: false, reason: candidates.length ? 'leader' : 'not-all-dead' };
    if (dead.leaderId === this.DUKE_VIDAL.id) {
      if (faction !== 'ecaz') return { ok: false, reason: 'leader' };
      const cost = 5;
      if (player.spice < cost) return { ok: false, reason: 'spice', cost };
      player.spice -= cost;
      this.payRevivalCost(state, faction, cost);
      state.leadersInTanks.splice(deadIndex, 1);
      this.transferDukeVidal(state, 'ecaz');
      player.leaderRevivedThisTurn = true;
      return { ok: true, leaderId, name: this.DUKE_VIDAL.name, cost, spice: player.spice };
    }
    const printedCost = Math.max(0, Math.trunc(Number(dead.strength) || 0));
    const cost = faction === 'tleilaxu'
      ? dead.leaderId.endsWith('zoal') ? 3 : Math.ceil(printedCost / 2)
      : printedCost;
    if (player.spice < cost) return { ok: false, reason: 'spice', cost };
    state.revivedLeaders ||= {};
    const previous = state.revivedLeaders[faction] || [];
    const deadIds = new Set((state.leadersInTanks || []).filter((entry) => entry.faction === faction).map((entry) => entry.leaderId));
    const cycleComplete = player.leaders.every((leader) => previous.includes(leader.id) && deadIds.has(leader.id));
    player.spice -= cost;
    this.payRevivalCost(state, faction, cost);
    state.leadersInTanks.splice(deadIndex, 1);
    state.revivedLeaders[faction] = cycleComplete ? [leaderId] : [...new Set([...previous, leaderId])];
    player.leaderRevivedThisTurn = true;
    return { ok: true, leaderId, name: dead.name, cost, spice: player.spice };
  },
};
