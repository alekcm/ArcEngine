/* Dune tabletop prototype: hot-seat setup, map controls, phase navigation and local state. */
(() => {
  'use strict';

  const FACTIONS = [
    { id: 'atreides', name: 'Атрейдес', short: 'A', color: '#78a78c', epithet: 'Дом Атрейдес' },
    { id: 'harkonnen', name: 'Харконнен', short: 'H', color: '#c45d49', epithet: 'Дом Харконнен' },
    { id: 'emperor', name: 'Император', short: 'I', color: '#d5b56d', epithet: 'Дом Коррино' },
    { id: 'fremen', name: 'Фримены', short: 'F', color: '#d2874e', epithet: 'Свободные Арракиса' },
    { id: 'bene-gesserit', name: 'Бене Гессерит', short: 'B', color: '#a38cbb', epithet: 'Орден Сестёр' },
    { id: 'guild', name: 'Космическая гильдия', short: 'G', color: '#68a6b0', epithet: 'Межзвёздная Гильдия' },
    { id: 'choam', name: 'КООАМ', short: 'C', color: '#b9a36e', epithet: 'Торговый концерн' },
    { id: 'ixians', name: 'Иксиане', short: 'X', color: '#91a8c8', epithet: 'Икс' },
    { id: 'tleilaxu', name: 'Тлейлаксу', short: 'T', color: '#9a9c72', epithet: 'Бене Тлейлаксу' },
    { id: 'richese', name: 'Ричез', short: 'R', color: '#8ca2b0', epithet: 'Дом Ричез' },
    { id: 'ecaz', name: 'Эказ', short: 'E', color: '#b28399', epithet: 'Дом Эказ' },
    { id: 'moritani', name: 'Моретани', short: 'M', color: '#c26d55', epithet: 'Дом Моретани' },
  ];
  const PHASES = [
    { name: 'Буря', title: 'Фаза бури', description: 'Определите перемещение бури и первого игрока. В базовых правилах сила бури задаётся двумя тайными бросками.' },
    { name: 'Вспышка', title: 'Вспышка пряности и Nexus', description: 'Откройте карту пряности. Появление Шай-Хулуда запускает Nexus — окно для заключения и разрыва союзов.' },
    { name: 'CHOAM', title: 'Благотворительность CHOAM', description: 'Игроки с запасом 0–1 пряности могут довести его до 2. Бене Гессерит получает это пособие независимо от запаса.' },
    { name: 'Торги', title: 'Аукцион', description: 'Игроки делают ставки за карты предательства, не превышая доступный запас и лимит своей фракции.' },
    { name: 'Возрождение', title: 'Возрождение', description: 'Возвращайте войска из Баков Тлейлаксу: доступно не более трёх за раунд, сначала бесплатные по планшету.' },
    { name: 'Движение', title: 'Перемещение и высадка', description: 'Игроки по очереди высаживают резервы и передвигают силы по карте с учётом бури и доступных правил.' },
    { name: 'Сражения', title: 'Битвы', description: 'Разрешите конфликты в областях, где встретились силы фракций. План боя включает войска, лидера и карты.' },
    { name: 'Сбор', title: 'Сбор пряности', description: 'Собирайте пряность в занимаемых секторах: обычно 2 на силу, 3 на силу при занятии Арракина или Кархага.' },
    { name: 'Ментат', title: 'Пауза Ментата', description: 'Проверьте победу: обычно нужны три крепости. Если победителя нет, начинается следующий раунд; на последнем раунде проверяются особые условия конца игры.' },
  ];
  const SITES = [
    { id: 'arrakeen', name: 'Арракин', sub: 'Крепость', x: 62.5, y: 21, city: true, terrain: 'rock' },
    { id: 'carthag', name: 'Кархаг', sub: 'Крепость', x: 48, y: 22, city: true, terrain: 'rock' },
    { id: 'sietch-tabr', name: 'Ситч Табр', sub: 'Крепость', x: 20, y: 32, city: true, terrain: 'rock' },
    { id: 'tueks-sietch', name: 'Ситч Туэка', sub: 'Крепость', x: 79, y: 70, city: true, terrain: 'rock' },
    { id: 'cave-birds', name: 'Пещера птиц', sub: 'Крепость', x: 22, y: 72, city: true, terrain: 'rock' },
    { id: 'great-flat', name: 'Великая равнина', sub: 'Северные земли', x: 23, y: 49, terrain: 'sand', sector: 8 },
    { id: 'imperial-basin', name: 'Имперский бассейн', sub: 'Центр', x: 55, y: 35, terrain: 'rock' },
    { id: 'cielago-north', name: 'Сиелаг Северный', sub: 'Южные земли', x: 49, y: 68, terrain: 'sand', sector: 5 },
    { id: 'polar-sink', name: 'Полярная впадина', sub: 'Укрыта от бури', x: 48.5, y: 51, terrain: 'polar' },
    { id: 'false-wall-south', name: 'Ложная стена · Юг', sub: 'Южные земли', x: 65, y: 73, terrain: 'rock' },
    { id: 'false-wall-west', name: 'Ложная стена · Запад', sub: 'Южные земли', x: 34, y: 63, terrain: 'rock' },
    { id: 'hidden-mobile-stronghold', name: 'Скрытая мобильная крепость', sub: 'Иксианский жетон', x: 68, y: 83, city: true, terrain: 'rock' },
    { id: 'shield-wall', name: 'Щитовая стена', sub: 'Скалы', x: 70.5, y: 40, terrain: 'rock' },
    { id: 'red-chasm', name: 'Красная расселина', sub: 'Восток', x: 88, y: 43, terrain: 'sand', sector: 4 },
    { id: 'broken-land', name: 'Сломанная земля', sub: 'Пустыня', x: 44, y: 8, terrain: 'sand', sector: 0 },
    { id: 'funeral-plain', name: 'Погребальная равнина', sub: 'Пустыня', x: 23, y: 40, terrain: 'sand', sector: 10 },
    { id: 'habbanya-erg', name: 'Ситч Хаббанья', sub: 'Крепость · пустыня', x: 20, y: 63, city: true, terrain: 'sand', sector: 11 },
    { id: 'hagga-basin', name: 'Бассейн Хагга', sub: 'Пустыня', x: 40, y: 36, terrain: 'sand', sector: 15 },
    { id: 'old-gap', name: 'Старая щель', sub: 'Пустыня', x: 63, y: 10, terrain: 'sand', sector: 1 },
    { id: 'sihaya-ridge', name: 'Хребет Сихая', sub: 'Пустыня', x: 78, y: 22, terrain: 'sand', sector: 2 },
    { id: 'minor-erg', name: 'Малый эрг', sub: 'Пустыня', x: 64, y: 53, terrain: 'sand', sector: 4 },
    { id: 'cielago-depression', name: 'Впадина Сиелаг', sub: 'Пустыня', x: 46, y: 80, terrain: 'sand', sector: 6 },
    { id: 'habbanya-ridge-flat', name: 'Плато хребта Хаббанья', sub: 'Пустыня', x: 27, y: 79, terrain: 'sand', sector: 8 },
    { id: 'rock-outcroppings', name: 'Скалистые выступы', sub: 'Скалы', x: 16, y: 23, terrain: 'rock' },
    { id: 'greater-flat', name: 'Большая равнина', sub: 'Пустыня', x: 20, y: 58, terrain: 'sand', sector: 10 },
    { id: 'wind-pass-north', name: 'Северный ветровой проход', sub: 'Пустыня', x: 40, y: 54, terrain: 'sand', sector: 12 },
    { id: 'south-mesa', name: 'Южная Меса', sub: 'Пустыня', x: 75, y: 78, terrain: 'sand', sector: 6 },
    { id: 'cielago-south', name: 'Сиелаг Южный', sub: 'Пустыня', x: 54, y: 88, terrain: 'sand', sector: 7 },
    { id: 'cielago-east', name: 'Сиелаг Восточный', sub: 'Пустыня', x: 64, y: 84, terrain: 'sand', sector: 5 },
    { id: 'tsimpo', name: 'Цимпо', sub: 'Скалы', x: 43, y: 14, terrain: 'rock' },
    { id: 'arsunt', name: 'Арсант', sub: 'Скалы', x: 45, y: 34, terrain: 'rock' },
    { id: 'plastic-basin', name: 'Пластовый бассейн', sub: 'Скалы', x: 33, y: 32, terrain: 'rock' },
    { id: 'blight-of-the-cliff', name: 'Обрыв', sub: 'Скалы', x: 13, y: 34, terrain: 'rock' },
    { id: 'wind-pass', name: 'Ветровой проход', sub: 'Скалы', x: 42, y: 50, terrain: 'rock' },
    { id: 'cielago-west', name: 'Сиелаг Западный', sub: 'Пустыня', x: 37, y: 74, terrain: 'sand', sector: 9 },
    { id: 'harg-pass', name: 'Проход Харг', sub: 'Скалы', x: 57, y: 58, terrain: 'rock' },
    { id: 'false-wall-east', name: 'Ложная стена · Восток', sub: 'Скалы', x: 56, y: 47, terrain: 'rock' },
    { id: 'rim-wall-west', name: 'Кромка Западной стены', sub: 'Скалы', x: 66, y: 27, terrain: 'rock' },
    { id: 'hole-in-the-rock', name: 'Дыра в скале', sub: 'Скалы', x: 72, y: 33, terrain: 'rock' },
    { id: 'basin', name: 'Бассейн', sub: 'Пустыня', x: 73, y: 19, terrain: 'sand', sector: 2 },
    { id: 'gara-kulon', name: 'Гара-Кулон', sub: 'Пустыня', x: 83, y: 34, terrain: 'sand', sector: 3 },
    { id: 'pasty-mesa', name: 'Пасти-Меса', sub: 'Пустыня', x: 78, y: 53, terrain: 'sand', sector: 4 },
    { id: 'meridian', name: 'Меридиан', sub: 'Пустыня', x: 43, y: 91, terrain: 'sand', sector: 7 },
  ];
  for (const site of SITES) if (site.terrain === 'sand') site.sector = DuneModel.sectorFromPoint(site.x, site.y);
  for (const site of SITES) if (['arrakeen', 'carthag', 'imperial-basin', 'shield-wall'].includes(site.id)) site.stormWedge = DuneModel.sectorFromPoint(site.x, site.y);
  const DEFAULT_SELECTION = ['atreides', 'harkonnen', 'emperor', 'fremen'];
  const STORAGE_KEY = 'arcengine.dune.table.v1';
  const $ = (id) => document.getElementById(id);
  const state = {
    roster: DEFAULT_SELECTION.slice(),
    count: 4,
    maxRounds: 10,
    advancedCollection: false,
    advancedSpiceBlows: false,
    // Homeworlds module (cards, thresholds, the Emperor's Salusa Secundus).
    homeworldsEnabled: true,
    players: [],
    stormOrder: [],
    firstPlayer: 0,
    active: 0,
    round: 1,
    phase: 0,
    selectedSite: null,
    selectedHomeworld: null,
    armies: {},
    spiceOnMap: {},
    spiceBank: 564,
    treacheryDeck: [],
    treacheryDiscard: [],
    auction: null,
    tanks: {},
    stormSector: 0,
    stormStarted: false,
    stormForecast: null,
    stormOverride: null,
    stormMovementPreview: null,
    shieldWallDestroyed: false,
    spiceDeck: [],
    spiceDiscard: [],
    spiceDiscardA: [],
    spiceDiscardB: [],
    advancedSpiceBlowCount: 0,
    spiceWormsThisPhase: 0,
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
    recruitsRound: null,
    harvesterPlayedRound: null,
    treacheryExpansion: false,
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
    truthtrancePrompt: null,
    pendingHarkonnenVendetta: null,
    pendingAtreidesGoldenPathReveal: null,
    choamKullArmed: null,
    choamKullBlocked: null,
    tupileOccupantFaction: null,
    techTokens: { axlotlTanks: null, heighliners: null, spiceProduction: null },
    techTokenShipmentTriggered: false,
    techTokenIncomeCollected: {},
    moritaniSetupPending: null,
    hiddenMobileStrongholdSiteId: null,
    hiddenMobileStrongholdSetupPending: false,
    hiddenMobileStrongholdAdvisors: 0,
    pendingIxianStrongholdAdvisor: null,
    ixianStrongholdMovedRound: null,
    ixianStrongholdKaramaUsed: false,
    moritaniTerrorTokens: [],
    moritaniSpentTerrorTypes: [],
    moritaniAftermathSites: [],
    pendingMoritaniTerror: null,
    moritaniExtortion: 0,
    pendingMoritaniExtortion: null,
    moritaniMentatResolvedRound: null,
    moritaniExecutedFactions: [],
    moritaniDukeVidal: false,
    ecazAmbassadorPool: DuneModel.AMBASSADOR_FACTIONS.slice(),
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
    moritaniRevealedTraitors: [],
    moritaniExecutionReplacementPending: false,
    pendingMoritaniExecution: null,
    pendingMoritaniAllyKeep: null,
    moritaniTerrorUsedRound: null,
    moritaniGrummanUsedRound: null,
    rngSeed: 1,
    log: [],
    dock: 'log',
    zoom: 1,
    panX: 0,
    panY: 0,
  };
  let toastTimer = 0;
  let savedExists = false;
  let pointers = new Map();
  let dragStart = null;

  function faction(id) { return FACTIONS.find((x) => x.id === id) || FACTIONS[0]; }
  function player() { return state.players[state.active] || null; }
  function safeText(value) { return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]); }
  function addLog(text) {
    const now = new Date();
    state.log.unshift({ time: now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), text });
    state.log = state.log.slice(0, 50);
    renderDock();
    persist();
  }
  function handleChoamKullBlocked(result) {
    if (result?.reason !== 'kull-blocked') return false;
    addLog('Кулл-Вахад CHOAM блокирует Karama этой фракции до конца фазы; Karama осталась в руке, Кулл-Вахад сброшен при первом срабатывании.');
    showToast('Кулл-Вахад не позволил разыграть Karama в этой фазе.');
    render();
    return true;
  }
  function showToast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
  }
  function persist() {
    const data = {
      roster: state.roster, count: state.count, maxRounds: state.maxRounds, advancedCollection: state.advancedCollection, advancedSpiceBlows: state.advancedSpiceBlows, homeworldsEnabled: state.homeworldsEnabled, players: state.players, stormOrder: state.stormOrder, firstPlayer: state.firstPlayer, active: state.active,
      round: state.round, phase: state.phase, selectedSite: state.selectedSite, selectedHomeworld: state.selectedHomeworld,
      armies: state.armies, spiceOnMap: state.spiceOnMap, spiceBank: state.spiceBank,
      treacheryDeck: state.treacheryDeck, treacheryDiscard: state.treacheryDiscard, traitorDeck: state.traitorDeck, auction: state.auction,
      tanks: state.tanks, revivalIncomeBlockedThisRound: state.revivalIncomeBlockedThisRound,
      revivalKaramaWindowInitialized: state.revivalKaramaWindowInitialized, revivalKaramaWindow: state.revivalKaramaWindow,
      revivalKaramaResponders: state.revivalKaramaResponders, revivalKaramaResponseIndex: state.revivalKaramaResponseIndex,
      revivalForceLimitBoostFactions: state.revivalForceLimitBoostFactions, tleilaxuRevivalBoostSetThisRound: state.tleilaxuRevivalBoostSetThisRound,
      choamInflation: state.choamInflation, choamInflationUsed: state.choamInflationUsed,
      pendingChoamDuplicateSale: state.pendingChoamDuplicateSale, choamDuplicatePromptSeen: state.choamDuplicatePromptSeen, choamBlockedFreeRevivalFactions: state.choamBlockedFreeRevivalFactions, pendingChoamWorthlessCancellation: state.pendingChoamWorthlessCancellation, choamMovementBlock: state.choamMovementBlock, pendingChoamAllianceTrade: state.pendingChoamAllianceTrade, choamAllianceTradeUsedRound: state.choamAllianceTradeUsedRound, choamAllianceTradePromptSeen: state.choamAllianceTradePromptSeen, choamKullArmed: state.choamKullArmed, choamKullBlocked: state.choamKullBlocked, tupileOccupantFaction: state.tupileOccupantFaction, techTokens: state.techTokens, techTokenShipmentTriggered: state.techTokenShipmentTriggered, techTokenIncomeCollected: state.techTokenIncomeCollected, moritaniSetupPending: state.moritaniSetupPending, hiddenMobileStrongholdSiteId: state.hiddenMobileStrongholdSiteId, hiddenMobileStrongholdSetupPending: state.hiddenMobileStrongholdSetupPending, hiddenMobileStrongholdAdvisors: state.hiddenMobileStrongholdAdvisors, pendingIxianStrongholdAdvisor: state.pendingIxianStrongholdAdvisor, ixianStrongholdMovedRound: state.ixianStrongholdMovedRound, ixianStrongholdKaramaUsed: state.ixianStrongholdKaramaUsed, moritaniTerrorTokens: state.moritaniTerrorTokens, moritaniSpentTerrorTypes: state.moritaniSpentTerrorTypes, moritaniAftermathSites: state.moritaniAftermathSites, pendingMoritaniTerror: state.pendingMoritaniTerror, moritaniExtortion: state.moritaniExtortion, pendingMoritaniExtortion: state.pendingMoritaniExtortion, moritaniMentatResolvedRound: state.moritaniMentatResolvedRound, moritaniExecutedFactions: state.moritaniExecutedFactions, moritaniDukeVidal: state.moritaniDukeVidal, ecazAmbassadorPool: state.ecazAmbassadorPool, ecazLoyaltyTraitor: state.ecazLoyaltyTraitor, ecazAmbassadorSupply: state.ecazAmbassadorSupply, ecazAmbassadorTriggered: state.ecazAmbassadorTriggered, ecazAmbassadors: state.ecazAmbassadors, ecazAmbassadorsPlacedThisRound: state.ecazAmbassadorsPlacedThisRound, ecazAmbassadorPlacementRound: state.ecazAmbassadorPlacementRound, pendingEcazAmbassadorPlacement: state.pendingEcazAmbassadorPlacement, pendingEcazAmbassador: state.pendingEcazAmbassador, pendingEcazAmbassadorEffect: state.pendingEcazAmbassadorEffect, pendingEcazAllianceOffer: state.pendingEcazAllianceOffer, dukeVidalOwner: state.dukeVidalOwner, dukeVidalTemporary: state.dukeVidalTemporary, dukeVidalUsedRound: state.dukeVidalUsedRound, moritaniRevealedTraitors: state.moritaniRevealedTraitors, moritaniExecutionReplacementPending: state.moritaniExecutionReplacementPending, pendingMoritaniExecution: state.pendingMoritaniExecution, pendingMoritaniAllyKeep: state.pendingMoritaniAllyKeep, moritaniTerrorUsedRound: state.moritaniTerrorUsedRound, moritaniGrummanUsedRound: state.moritaniGrummanUsedRound, stormSector: state.stormSector, stormForecast: state.stormForecast, stormOverride: state.stormOverride, stormMovementPreview: state.stormMovementPreview, shieldWallDestroyed: state.shieldWallDestroyed, stormDeck: state.stormDeck, stormDiscard: state.stormDiscard, stormCard: state.stormCard, stormDeckMode: state.stormDeckMode, stormWheelDials: state.stormWheelDials, ecologicalStationFaction: state.ecologicalStationFaction, ecologicalStationUsedRound: state.ecologicalStationUsedRound, stormPauseThisRound: state.stormPauseThisRound,
      homeworldForces: state.homeworldForces, homeworldOccupiers: state.homeworldOccupiers, homeworldSides: state.homeworldSides,
      noFieldTokens: state.noFieldTokens, noFieldUsedLast: state.noFieldUsedLast, noFieldRevealed: state.noFieldRevealed,
      richeseLiquidationCache: state.players.find((entry) => entry.faction === 'richese')?.liquidationCache || null,
      richeseLiquidationBlockedRound: state.richeseLiquidationBlockedRound, richeseBlackMarketBlockedRound: state.richeseBlackMarketBlockedRound, richeseNoFieldBlockedRound: state.richeseNoFieldBlockedRound, auctionMethod: state.auctionMethod, sardaukar: state.sardaukar, strongholdCards: state.strongholdCards, bgAdvisors: state.bgAdvisors, bgAdvisorOpportunities: state.bgAdvisorOpportunities,
      stormStarted: state.stormStarted, spiceDeck: state.spiceDeck, spiceDiscard: state.spiceDiscard, spiceDiscardA: state.spiceDiscardA, spiceDiscardB: state.spiceDiscardB, advancedSpiceBlowCount: state.advancedSpiceBlowCount, spiceWormsThisPhase: state.spiceWormsThisPhase,
      lastSpiceSiteA: state.lastSpiceSiteA, lastSpiceSiteB: state.lastSpiceSiteB, lastSpiceSite: state.lastSpiceSite, nexusRound: state.nexusRound, nexusWindowOpen: state.nexusWindowOpen, spiceBlowResolved: state.spiceBlowResolved, pendingGreatMakerVote: state.pendingGreatMakerVote, pendingFremenBlessMaker: state.pendingFremenBlessMaker, pendingCalledWorms: state.pendingCalledWorms, greatMakerWormRideRound: state.greatMakerWormRideRound, wormRideSites: state.wormRideSites, wormRideForces: state.wormRideForces, fremenWormTarget: state.fremenWormTarget, winner: state.winner, alliances: state.alliances,
      lastBattleRolls: state.lastBattleRolls, leadersInTanks: state.leadersInTanks, capturedLeaders: state.capturedLeaders, revivedLeaders: state.revivedLeaders,
      usedLeaders: state.usedLeaders, battleState: state.battleState, truthtrancePrompt: state.truthtrancePrompt, pendingHarkonnenVendetta: state.pendingHarkonnenVendetta, pendingAtreidesGoldenPathReveal: state.pendingAtreidesGoldenPathReveal, rngSeed: state.rngSeed, log: state.log,
    };
    try {
      if (typeof Store !== 'undefined') Store.set(STORAGE_KEY, JSON.stringify(data));
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      savedExists = true;
    } catch { /* The table remains playable when browser storage is disabled. */ }
  }
  function restore() {
    let raw = null;
    try { raw = typeof Store !== 'undefined' ? Store.getJSON(STORAGE_KEY) : JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { raw = null; }
    if (!raw || !Array.isArray(raw.players) || !raw.players.length) return;
    const needsCardMigration = raw.players.some((p) => !Array.isArray(p.hand));
    const needsTraitorMigration = raw.players.some((p) => !Array.isArray(p.traitorLeaderIds));
    const needsFedaykinMigration = raw.players.some((p) => p.faction === 'fremen' && (!Object.prototype.hasOwnProperty.call(p, 'fedaykinTanks') || !Object.prototype.hasOwnProperty.call(p, 'fedaykinReserve')));
    state.roster = Array.isArray(raw.roster) ? raw.roster.filter((id) => FACTIONS.some((f) => f.id === id)) : DEFAULT_SELECTION.slice();
    state.count = Math.max(2, Math.min(6, Number(raw.count) || raw.players.length));
    const savedMaxRounds = Number(raw.maxRounds);
    state.maxRounds = Number.isInteger(savedMaxRounds) && savedMaxRounds >= 1 && savedMaxRounds <= 10 ? savedMaxRounds : 10;
    state.advancedCollection = raw.advancedCollection === true;
    // Older saves predate the switch: those tables always played with homeworlds.
    state.homeworldsEnabled = raw.homeworldsEnabled !== false;
    state.advancedSpiceBlows = raw.advancedSpiceBlows === true;
    state.players = raw.players.slice(0, 6).map((p, playerIndex) => {
      const id = faction(p.faction).id;
      const setup = DuneModel.STARTS[id] || { spice: 0, reserve: 20, freeRevival: 0 };
      return {
        faction: id,
        markerSector: Number.isInteger(p.markerSector) && p.markerSector >= 0 && p.markerSector < 18
          ? p.markerSector : DuneModel.PLAYER_MARKER_SECTORS[playerIndex % DuneModel.PLAYER_MARKER_SECTORS.length],
        spice: Math.max(0, Number(p.spice) || 0),
        troops: Math.max(0, Number(p.troops) || 0),
        hand: Array.isArray(p.hand) ? p.hand.filter((card) => card && typeof card.id === 'string') : [],
        leaders: Array.isArray(p.leaders) ? p.leaders.filter((leader) => leader && typeof leader.id === 'string') : (DuneModel.LEADERS[id] || []).map((leader) => ({ ...leader })),
        traitorLeaderIds: Array.isArray(p.traitorLeaderIds) ? p.traitorLeaderIds.filter((id) => typeof id === 'string') : [],
        traitorLeaderId: typeof p.traitorLeaderId === 'string' ? p.traitorLeaderId : null,
        traitorProtectedLeaderId: typeof p.traitorProtectedLeaderId === 'string' ? p.traitorProtectedLeaderId : null,
        ecazLoyaltyTraitor: p.ecazLoyaltyTraitor && typeof p.ecazLoyaltyTraitor.id === 'string' && typeof p.ecazLoyaltyTraitor.faction === 'string' ? { ...p.ecazLoyaltyTraitor } : null,
        moritaniKaramaUsed: !!p.moritaniKaramaUsed,
        faceDancers: id === 'tleilaxu' && Array.isArray(p.faceDancers) ? p.faceDancers.filter((card) => card && typeof card.id === 'string' && typeof card.faction === 'string').map((card) => ({ id: card.id, faction: card.faction, name: String(card.name || card.id), strength: Number(card.strength) || 0 })) : [],
        revealedFaceDancers: id === 'tleilaxu' && Array.isArray(p.revealedFaceDancers) ? p.revealedFaceDancers.filter((card) => card && typeof card.id === 'string' && typeof card.faction === 'string').map((card) => ({ id: card.id, faction: card.faction, name: String(card.name || card.id), strength: Number(card.strength) || 0 })) : [],
        revealedFaceDancerFactions: id === 'tleilaxu' && Array.isArray(p.revealedFaceDancerFactions) ? p.revealedFaceDancerFactions.filter((factionId) => FACTIONS.some((entry) => entry.id === factionId)) : [],
        faceDancerRedrawUsedThisRound: !!p.faceDancerRedrawUsedThisRound,
        handLimit: Math.max(1, Number(p.handLimit) || (id === 'harkonnen' ? 8 : id === 'choam' ? 5 : 4)),

        reserve: Math.max(0, Number.isFinite(Number(p.reserve)) ? Number(p.reserve) : setup.reserve),
        tanks: Math.max(0, Number(p.tanks) || 0),
        freeRevival: Math.max(0, Number.isFinite(Number(p.freeRevival)) ? Number(p.freeRevival) : setup.freeRevival),
        revivedThisTurn: Math.max(0, Number(p.revivedThisTurn) || 0),
        leaderRevivedThisTurn: !!p.leaderRevivedThisTurn,
        fedaykinReserve: Math.max(0, Number(p.fedaykinReserve) || 0),
        fedaykinTanks: Math.max(0, Number(p.fedaykinTanks) || 0),
        cyborgReserve: id === 'ixians' ? Math.max(0, Number.isFinite(Number(p.cyborgReserve)) ? Number(p.cyborgReserve) : 4) : 0,
        suboidReserve: id === 'ixians' ? Math.max(0, Number.isFinite(Number(p.suboidReserve)) ? Number(p.suboidReserve) : 10) : 0,
        cyborgTanks: id === 'ixians' ? Math.max(0, Number(p.cyborgTanks) || 0) : 0,
        suboidTanks: id === 'ixians' ? Math.max(0, Number(p.suboidTanks) || 0) : 0,
        fedaykinRevivedThisTurn: !!p.fedaykinRevivedThisTurn,
        battleForcesLost: Math.max(0, Number(p.battleForcesLost) || 0),
        kwisatzHaderachActive: !!p.kwisatzHaderachActive,
        kwisatzHaderachAlive: id === 'atreides' ? p.kwisatzHaderachAlive !== false : false,
        kwisatzHaderachRevivedBefore: !!p.kwisatzHaderachRevivedBefore,
        kwisatzHaderachUsedThisTurn: !!p.kwisatzHaderachUsedThisTurn,
        charityClaimed: !!p.charityClaimed,
        shipmentUsed: !!p.shipmentUsed,
        shipmentBlockedThisRound: !!p.shipmentBlockedThisRound,
        movementUsed: !!p.movementUsed,
        movementExecutedThisTurn: !!p.movementExecutedThisTurn,
        harjUsedThisTurn: !!p.harjUsedThisTurn,
        harjMovementReady: !!p.harjMovementReady,
        movementDone: !!p.movementDone,
        revivalDone: !!p.revivalDone,
        prediction: p.prediction && typeof p.prediction.faction === 'string' && Number.isInteger(Number(p.prediction.round))
          ? { faction: p.prediction.faction, round: Math.max(1, Math.min(10, Number(p.prediction.round))) } : null,
        goldenPathUsed: !!p.goldenPathUsed,
        nexusCards: Array.isArray(p.nexusCards) ? p.nexusCards.filter((card) => card && typeof card.id === 'string') : [],
        richeseKaramaUsed: !!p.richeseKaramaUsed,
        ecazDiscKaramaUsed: !!p.ecazDiscKaramaUsed,
        ixianCardPeekPending: !!p.ixianCardPeekPending,
        ixianCardChoices: Array.isArray(p.ixianCardChoices) ? p.ixianCardChoices.filter((card) => card && typeof card.id === 'string') : [],
        blessMakerUsed: !!p.blessMakerUsed,
        guildBlockadeUsed: !!p.guildBlockadeUsed,
        vendettaUsed: !!p.vendettaUsed,
        warMachineUsed: !!p.warMachineUsed,
        choamKaramaUsed: !!p.choamKaramaUsed,
        tleilaxuRevivalBlockUsed: !!p.tleilaxuRevivalBlockUsed,
        revivalBlockedThisRound: !!p.revivalBlockedThisRound,
        freeRevivalIncomeClaimedThisRound: !!p.freeRevivalIncomeClaimedThisRound,
        technologyUsedThisRound: !!p.technologyUsedThisRound,
        technologyBlockedThisRound: !!p.technologyBlockedThisRound,
      };
    });
    state.active = Math.max(0, Math.min(state.players.length - 1, Number(raw.active) || 0));
    state.stormOrder = Array.isArray(raw.stormOrder) ? raw.stormOrder.filter((id) => state.players.some((entry) => entry.faction === id)) : state.players.map((entry) => entry.faction);
    for (const entry of state.players) if (!state.stormOrder.includes(entry.faction)) state.stormOrder.push(entry.faction);
    state.round = Math.max(1, Number(raw.round) || 1);
    state.phase = Math.max(0, Math.min(PHASES.length - 1, Number(raw.phase) || 0));
    state.selectedSite = SITES.some((s) => s.id === raw.selectedSite) ? raw.selectedSite : null;
    state.selectedHomeworld = DuneModel.homeworldById(raw.selectedHomeworld, state) ? raw.selectedHomeworld : null;
    state.armies = raw.armies && typeof raw.armies === 'object' ? raw.armies : {};
    if (state.players.some((entry) => entry.faction === 'ixians')) {
      for (const [siteId, armies] of Object.entries(state.armies)) for (const army of armies || []) {
        if (army.faction !== 'ixians' || Number.isFinite(Number(army.cyborgCount)) && Number.isFinite(Number(army.suboidCount))) continue;
        const count = Math.max(0, Number(army.count) || 0);
        const cyborgCount = siteId === 'hidden-mobile-stronghold' ? Math.min(3, count) : 0;
        army.cyborgCount = cyborgCount;
        army.suboidCount = Math.max(0, count - cyborgCount);
      }
    }
    if (needsFedaykinMigration) {
      const fremen = state.players.find((entry) => entry.faction === 'fremen');
      if (fremen) {
        let assigned = 0;
        for (const list of Object.values(state.armies)) for (const army of list || []) {
          if (army.faction !== 'fremen') continue;
          if (Object.prototype.hasOwnProperty.call(army, 'fedaykinCount')) assigned += Math.max(0, Number(army.fedaykinCount) || 0);
        }
        let remaining = Math.max(0, 3 - assigned);
        for (const list of Object.values(state.armies)) for (const army of list || []) {
          if (army.faction !== 'fremen' || remaining <= 0 || Object.prototype.hasOwnProperty.call(army, 'fedaykinCount')) continue;
          const amount = Math.min(remaining, Math.max(0, Number(army.count) || 0));
          army.fedaykinCount = amount;
          assigned += amount;
          remaining -= amount;
        }
        fremen.fedaykinTanks = Math.min(remaining, Math.max(0, Number(fremen.tanks) || 0));
        remaining -= fremen.fedaykinTanks;
        fremen.fedaykinReserve = Math.min(remaining, Math.max(0, Number(fremen.reserve) || 0));
      }
    }
    state.spiceOnMap = raw.spiceOnMap && typeof raw.spiceOnMap === 'object' ? raw.spiceOnMap : {};
    state.spiceBank = Number.isFinite(Number(raw.spiceBank)) ? Math.max(0, Number(raw.spiceBank)) : Math.max(0, 564 - state.players.reduce((sum, p) => sum + p.spice, 0));
    state.treacheryDeck = Array.isArray(raw.treacheryDeck) && raw.treacheryDeck.length
      ? raw.treacheryDeck
      : DuneModel.buildTreacheryDeck((Number(raw.rngSeed) >>> 0) || 1, state.treacheryExpansion === 'mixed' ? { includeExpansion: true } : { expansion: state.treacheryExpansion === true });
    if (needsCardMigration) for (const player of state.players) {
      const initialCount = player.faction === 'harkonnen' ? 2 : 1;
      while (player.hand.length < initialCount && state.treacheryDeck.length) player.hand.push(state.treacheryDeck.shift());
    }
    state.treacheryDiscard = Array.isArray(raw.treacheryDiscard) ? raw.treacheryDiscard : [];
    state.auction = raw.auction && typeof raw.auction === 'object' ? raw.auction : null;
    state.tanks = raw.tanks && typeof raw.tanks === 'object' ? raw.tanks : {};
    state.revivalIncomeBlockedThisRound = !!raw.revivalIncomeBlockedThisRound;
    state.revivalKaramaWindowInitialized = !!raw.revivalKaramaWindowInitialized;
    state.revivalKaramaWindow = !!raw.revivalKaramaWindow;
    state.revivalKaramaResponders = Array.isArray(raw.revivalKaramaResponders) ? raw.revivalKaramaResponders.filter((index) => Number.isInteger(index) && index >= 0 && index < state.players.length) : [];
    state.revivalKaramaResponseIndex = Math.max(0, Math.min(state.revivalKaramaResponders.length, Number(raw.revivalKaramaResponseIndex) || 0));
    state.revivalForceLimitBoostFactions = Array.isArray(raw.revivalForceLimitBoostFactions) ? raw.revivalForceLimitBoostFactions.filter((id) => state.players.some((entry) => entry.faction === id) && id !== 'tleilaxu') : [];
    state.tleilaxuRevivalBoostSetThisRound = !!raw.tleilaxuRevivalBoostSetThisRound;
    state.choamInflation = raw.choamInflation && ['double', 'cancel'].includes(raw.choamInflation.mode)
      ? { mode: raw.choamInflation.mode, flipped: !!raw.choamInflation.flipped, placedAtRound: Math.max(1, Number(raw.choamInflation.placedAtRound) || 1) } : null;
    state.choamInflationUsed = !!raw.choamInflationUsed;
    state.pendingChoamDuplicateSale = raw.pendingChoamDuplicateSale && Number(raw.pendingChoamDuplicateSale.round) === state.round && Number(raw.pendingChoamDuplicateSale.phase) === state.phase
      ? { round: state.round, phase: state.phase } : null;
    state.choamDuplicatePromptSeen = typeof raw.choamDuplicatePromptSeen === 'string' ? raw.choamDuplicatePromptSeen.slice(0, 32) : null;
    state.choamBlockedFreeRevivalFactions = Array.isArray(raw.choamBlockedFreeRevivalFactions) ? raw.choamBlockedFreeRevivalFactions.filter((id) => state.players.some((entry) => entry.faction === id && id !== 'choam')) : [];
    const pendingChoamEffect = raw.pendingChoamWorthlessCancellation;
    state.pendingChoamWorthlessCancellation = pendingChoamEffect && ['la-la-la', 'movement-block'].includes(pendingChoamEffect.effect) && state.phase === Number(pendingChoamEffect.phase) && state.round === Number(pendingChoamEffect.round) && state.players.some((entry) => entry.faction === pendingChoamEffect.target)
      ? { effect: pendingChoamEffect.effect, target: pendingChoamEffect.target, ...(pendingChoamEffect.effect === 'movement-block' ? { site: String(pendingChoamEffect.site || ''), cardName: String(pendingChoamEffect.cardName || '').slice(0, 60) } : {}), round: state.round, phase: state.phase } : null;
    state.choamMovementBlock = raw.choamMovementBlock && state.phase === 5 && Number(raw.choamMovementBlock.round) === state.round && Number(raw.choamMovementBlock.phase) === state.phase && state.players.some((entry) => entry.faction === raw.choamMovementBlock.target)
      ? { target: raw.choamMovementBlock.target, site: String(raw.choamMovementBlock.site || ''), round: state.round, phase: state.phase } : null;
    state.pendingChoamAllianceTrade = raw.pendingChoamAllianceTrade && ['choam', 'ally'].includes(raw.pendingChoamAllianceTrade.stage) && Number(raw.pendingChoamAllianceTrade.round) === state.round && Number(raw.pendingChoamAllianceTrade.phase) === state.phase && state.players.some((entry) => entry.faction === raw.pendingChoamAllianceTrade.ally && DuneModel.allied('choam', entry.faction, state.alliances))
      ? { stage: raw.pendingChoamAllianceTrade.stage, ally: raw.pendingChoamAllianceTrade.ally, ...(typeof raw.pendingChoamAllianceTrade.choamCardId === 'string' ? { choamCardId: raw.pendingChoamAllianceTrade.choamCardId.slice(0, 100) } : {}), round: state.round, phase: state.phase } : null;
    state.choamAllianceTradeUsedRound = Number.isInteger(raw.choamAllianceTradeUsedRound) ? raw.choamAllianceTradeUsedRound : null;
    state.choamAllianceTradePromptSeen = typeof raw.choamAllianceTradePromptSeen === 'string' ? raw.choamAllianceTradePromptSeen.slice(0, 32) : null;
    state.choamKullArmed = raw.choamKullArmed && state.phase === Number(raw.choamKullArmed.phase) && state.round === Number(raw.choamKullArmed.round) && state.players.some((entry) => entry.faction === raw.choamKullArmed.target && entry.faction !== 'choam')
      ? { cardId: String(raw.choamKullArmed.cardId || '').slice(0, 100), target: raw.choamKullArmed.target, round: state.round, phase: state.phase } : null;
    state.choamKullBlocked = raw.choamKullBlocked && state.phase === Number(raw.choamKullBlocked.phase) && state.round === Number(raw.choamKullBlocked.round) && state.players.some((entry) => entry.faction === raw.choamKullBlocked.target && entry.faction !== 'choam')
      ? { target: raw.choamKullBlocked.target, round: state.round, phase: state.phase } : null;
    state.tupileOccupantFaction = state.players.some((entry) => entry.faction === raw.tupileOccupantFaction) ? raw.tupileOccupantFaction : null;
    // Homeworld state is keyed per card: the primary card keeps the faction key
    // (`atreides`, unchanged from older saves) and an extra card such as Salusa
    // Secundus uses its world id. The key is normalised here so saves that stored
    // everything under the faction keep working.
    const worldKeyOf = (key) => {
      const world = DuneModel.homeworldById(key, state) || DuneModel.homeworldFor(key, state);
      if (!world) return null;
      const owner = DuneModel.homeworldOwner(world.id);
      if (!state.players.some((entry) => entry.faction === owner)) return null;
      return DuneModel.homeworldStateKey(world.id, owner);
    };
    const ownerOf = (key) => {
      const world = DuneModel.homeworldById(key, state) || DuneModel.homeworldFor(key, state);
      return world ? DuneModel.homeworldOwner(world.id, state) : null;
    };
    state.homeworldForces = {};
    for (const [key, list] of Object.entries(raw.homeworldForces && typeof raw.homeworldForces === 'object' ? raw.homeworldForces : {})) {
      const stateKey = worldKeyOf(key);
      if (!stateKey || !Array.isArray(list)) continue;
      const cleaned = list.filter((entry) => entry && state.players.some((player) => player.faction === entry.faction) && Number(entry.count) > 0)
        .map((entry) => ({ faction: entry.faction, count: Math.max(0, Math.trunc(Number(entry.count)) || 0) }));
      if (cleaned.length) state.homeworldForces[stateKey] = cleaned;
    }
    state.homeworldOccupiers = {};
    for (const [key, occupant] of Object.entries(raw.homeworldOccupiers && typeof raw.homeworldOccupiers === 'object' ? raw.homeworldOccupiers : {})) {
      const stateKey = worldKeyOf(key);
      const owner = ownerOf(key);
      if (!stateKey || !state.players.some((entry) => entry.faction === occupant) || occupant === owner) continue;
      if (!(state.homeworldForces[stateKey] || []).some((entry) => entry.faction === occupant)) continue;
      state.homeworldOccupiers[stateKey] = occupant;
    }
    state.homeworldSides = raw.homeworldSides && typeof raw.homeworldSides === 'object'
      ? Object.fromEntries(Object.entries(raw.homeworldSides).filter(([worldId, side]) => DuneModel.homeworldById(worldId) && ['high', 'low'].includes(side)))
      : {};
    state.techTokens = Object.fromEntries(DuneModel.TECH_TOKEN_IDS.map((token) => [token, state.players.some((entry) => entry.faction === raw.techTokens?.[token]) ? raw.techTokens[token] : null]));
    state.techTokenShipmentTriggered = !!raw.techTokenShipmentTriggered;
    state.techTokenIncomeCollected = Object.fromEntries(DuneModel.TECH_TOKEN_IDS.map((token) => [token, typeof raw.techTokenIncomeCollected?.[token] === 'string' ? raw.techTokenIncomeCollected[token].slice(0, 32) : null]).filter(([, value]) => value));
    const moritaniSaved = state.players.find((entry) => entry.faction === 'moritani');
    state.moritaniSetupPending = moritaniSaved && (raw.moritaniSetupPending || moritaniSaved.troops < 6 && moritaniSaved.reserve >= 6)
      ? { returnActive: Math.max(0, Math.min(state.players.length - 1, Number(raw.moritaniSetupPending?.returnActive ?? state.active) || 0)) } : null;
    const ixiansSaved = state.players.some((entry) => entry.faction === 'ixians');
    const savedHiddenSiteId = SITES.some((site) => site.id === raw.hiddenMobileStrongholdSiteId && !site.city)
      ? raw.hiddenMobileStrongholdSiteId
      : ixiansSaved && raw.stormStarted && (state.round > 1 || state.phase > 0) ? 'cielago-south' : null;
    state.hiddenMobileStrongholdSiteId = savedHiddenSiteId;
    state.hiddenMobileStrongholdSetupPending = ixiansSaved && state.round === 1 && state.phase === 0 && !!raw.stormStarted
      && (!savedHiddenSiteId || raw.hiddenMobileStrongholdSetupPending === true);
    const beneSaved = state.players.find((entry) => entry.faction === 'bene-gesserit');
    state.hiddenMobileStrongholdAdvisors = beneSaved && savedHiddenSiteId
      ? Math.min(20, Math.max(0, Math.trunc(Number(raw.hiddenMobileStrongholdAdvisors) || 0)), Math.max(0, Number(beneSaved.troops) || 0)) : 0;
    const pendingIxianAdvisor = raw.pendingIxianStrongholdAdvisor;
    const ixianReturnActive = Number(pendingIxianAdvisor?.returnActive);
    const ixianSavedPlayer = state.players.find((entry) => entry.faction === 'ixians');
    state.pendingIxianStrongholdAdvisor = state.phase === 5 && ixiansSaved && beneSaved && savedHiddenSiteId
      && ixianSavedPlayer?.shipmentUsed && pendingIxianAdvisor?.siteId === 'hidden-mobile-stronghold'
      && Number(pendingIxianAdvisor.round) === state.round && Number.isInteger(ixianReturnActive)
      && state.players[ixianReturnActive]?.faction === 'ixians'
      && (state.armies['hidden-mobile-stronghold'] || []).some((army) => army.faction === 'ixians' && army.count > 0)
      ? { round: state.round, siteId: 'hidden-mobile-stronghold', returnActive: ixianReturnActive } : null;
    if (state.pendingIxianStrongholdAdvisor) state.active = state.players.findIndex((entry) => entry.faction === 'bene-gesserit');
    state.ixianStrongholdMovedRound = Number.isInteger(raw.ixianStrongholdMovedRound) ? raw.ixianStrongholdMovedRound : null;
    state.ixianStrongholdKaramaUsed = raw.ixianStrongholdKaramaUsed === true;
    if (state.moritaniSetupPending) state.active = state.players.findIndex((entry) => entry.faction === 'moritani');
    if (state.hiddenMobileStrongholdSetupPending) state.active = state.players.findIndex((entry) => entry.faction === 'ixians');
    const validTerrorTokens = Array.isArray(raw.moritaniTerrorTokens) ? raw.moritaniTerrorTokens.filter((token) => token && SITES.some((site) => site.id === token.siteId && site.city && site.id !== 'hidden-mobile-stronghold') && DuneModel.MORITANI_TERROR_TYPES.includes(token.type)) : [];
    state.moritaniTerrorTokens = validTerrorTokens.filter((token, index) => validTerrorTokens.findIndex((other) => other.type === token.type) === index).map((token) => ({ siteId: token.siteId, type: token.type, revealed: false }));
    state.moritaniSpentTerrorTypes = Array.isArray(raw.moritaniSpentTerrorTypes) ? [...new Set(raw.moritaniSpentTerrorTypes.filter((type) => DuneModel.MORITANI_TERROR_TYPES.includes(type) && !state.moritaniTerrorTokens.some((token) => token.type === type)))] : [];
    state.moritaniAftermathSites = Array.isArray(raw.moritaniAftermathSites) ? [...new Set(raw.moritaniAftermathSites.filter((id) => SITES.some((site) => site.id === id)))] : [];
    const pendingTerror = raw.pendingMoritaniTerror;
    state.pendingMoritaniTerror = pendingTerror && ['offer', 'reveal'].includes(pendingTerror.stage) && SITES.some((site) => site.id === pendingTerror.siteId) && state.players.some((entry) => entry.faction === pendingTerror.faction) && DuneModel.MORITANI_TERROR_TYPES.includes(pendingTerror.type) && state.moritaniTerrorTokens.some((token) => token.siteId === pendingTerror.siteId && token.type === pendingTerror.type)
      ? { siteId: pendingTerror.siteId, faction: pendingTerror.faction, enteredCount: Math.max(0, Number(pendingTerror.enteredCount) || 0), type: pendingTerror.type, stage: pendingTerror.stage, round: Number(pendingTerror.round) || state.round } : null;
    state.moritaniExtortion = Math.max(0, Number(raw.moritaniExtortion) || 0);
    const pendingMoritaniExtortion = raw.pendingMoritaniExtortion;
    const extortionOrder = Array.isArray(pendingMoritaniExtortion?.order)
      ? [...new Set(pendingMoritaniExtortion.order.filter((id) => state.players.some((entry) => entry.faction === id && id !== 'moritani')))] : [];
    const extortionIndex = Math.max(0, Math.trunc(Number(pendingMoritaniExtortion?.index) || 0));
    state.pendingMoritaniExtortion = pendingMoritaniExtortion && state.phase === 8 && pendingMoritaniExtortion.round === state.round && extortionOrder.length > 0 && extortionIndex < extortionOrder.length
      ? { order: extortionOrder, index: extortionIndex, round: state.round, returnActive: Math.max(0, Math.min(state.players.length - 1, Number(pendingMoritaniExtortion.returnActive) || 0)) } : null;
    if (state.pendingMoritaniExtortion) state.active = state.players.findIndex((entry) => entry.faction === state.pendingMoritaniExtortion.order[state.pendingMoritaniExtortion.index]);
    state.moritaniMentatResolvedRound = Number.isInteger(raw.moritaniMentatResolvedRound) ? raw.moritaniMentatResolvedRound : null;
    state.moritaniExecutedFactions = Array.isArray(raw.moritaniExecutedFactions) ? [...new Set(raw.moritaniExecutedFactions.filter((id) => state.players.some((entry) => entry.faction === id)))] : [];
    state.moritaniRevealedTraitors = Array.isArray(raw.moritaniRevealedTraitors) ? raw.moritaniRevealedTraitors.filter((entry) => entry && state.players.some((player) => player.faction === entry.faction) && typeof entry.leaderId === 'string').map((entry) => ({ faction: entry.faction, leaderId: entry.leaderId, name: String(entry.name || entry.leaderId).slice(0, 80), strength: Math.max(0, Number(entry.strength) || 0) })) : [];
    state.moritaniExecutionReplacementPending = !!raw.moritaniExecutionReplacementPending;
    const pendingExecution = raw.pendingMoritaniExecution;
    state.pendingMoritaniExecution = pendingExecution && state.phase === 6 && state.players.some((entry) => entry.faction === pendingExecution.targetFaction) && Array.isArray(pendingExecution.eligible)
      ? { siteId: String(pendingExecution.siteId || '').slice(0, 80), targetFaction: pendingExecution.targetFaction, opposedLeaderId: String(pendingExecution.opposedLeaderId || '').slice(0, 100), eligible: pendingExecution.eligible.filter((id) => typeof id === 'string').slice(0, 10), returnActive: Math.max(0, Math.min(state.players.length - 1, Number(pendingExecution.returnActive) || 0)) } : null;
    const pendingAllyKeep = raw.pendingMoritaniAllyKeep;
    state.pendingMoritaniAllyKeep = pendingAllyKeep && state.phase === 6 && state.players.some((entry) => entry.faction === pendingAllyKeep.faction)
      ? { faction: pendingAllyKeep.faction, cardIds: Array.isArray(pendingAllyKeep.cardIds) ? pendingAllyKeep.cardIds.filter((id) => typeof id === 'string').slice(0, 3) : [], returnActive: Math.max(0, Math.min(state.players.length - 1, Number(pendingAllyKeep.returnActive) || 0)) } : null;
    const savedVidalOwner = state.players.some((entry) => entry.faction === raw.dukeVidalOwner) ? raw.dukeVidalOwner : raw.moritaniDukeVidal ? 'moritani' : null;
    const savedVidalInTanks = (state.leadersInTanks || []).some((entry) => entry.leaderId === DuneModel.DUKE_VIDAL.id);
    state.dukeVidalOwner = savedVidalOwner && !savedVidalInTanks && state.players.some((entry) => entry.faction === savedVidalOwner) ? savedVidalOwner : null;
    state.dukeVidalTemporary = !!raw.dukeVidalTemporary && !!state.dukeVidalOwner;
    state.dukeVidalUsedRound = Number.isInteger(raw.dukeVidalUsedRound) ? raw.dukeVidalUsedRound : null;
    state.moritaniDukeVidal = state.dukeVidalOwner === 'moritani';
    if (state.dukeVidalOwner) {
      const owner = state.players.find((entry) => entry.faction === state.dukeVidalOwner);
      owner.leaders ||= [];
      if (!owner.leaders.some((leader) => leader.id === DuneModel.DUKE_VIDAL.id)) owner.leaders.push({ ...DuneModel.DUKE_VIDAL });
    }
    state.moritaniTerrorUsedRound = Number.isInteger(raw.moritaniTerrorUsedRound) ? raw.moritaniTerrorUsedRound : null;
    state.moritaniGrummanUsedRound = Number.isInteger(raw.moritaniGrummanUsedRound) ? raw.moritaniGrummanUsedRound : null;
    state.traitorDeck = Array.isArray(raw.traitorDeck) ? raw.traitorDeck.filter((card) => card && typeof card.id === 'string' && typeof card.faction === 'string') : [];
    state.stormSector = Math.max(0, Math.min(17, Number(raw.stormSector) || 0));
    DuneModel.updateStormOrder(state);
    state.stormStarted = !!raw.stormStarted;
    state.stormForecast = raw.stormForecast && Array.isArray(raw.stormForecast.dice) && raw.stormForecast.dice.length === 2
      ? { dice: raw.stormForecast.dice.map((n) => Math.max(1, Math.min(3, Number(n) || 1))), movement: Math.max(2, Number(raw.stormForecast.movement) || 2), sector: Math.max(0, Math.min(17, Number(raw.stormForecast.sector) || 0)) }
      : null;
    // Storm deck (DECK STORM) is optional: when the deck is in play the forecast is
    // a card rather than a pair of dice.
    state.stormDeck = Array.isArray(raw.stormDeck) ? raw.stormDeck.filter((card) => card && typeof card.id === 'string') : [];
    state.stormDiscard = Array.isArray(raw.stormDiscard) ? raw.stormDiscard.filter((card) => card && typeof card.id === 'string') : [];
    state.stormDeckMode = raw.stormDeckMode === true;
    state.stormCard = state.stormDeckMode && raw.stormCard && typeof raw.stormCard.id === 'string' ? raw.stormCard : null;
    state.stormWheelDials = Array.isArray(raw.stormWheelDials) ? raw.stormWheelDials.map((n) => Math.max(1, Math.min(3, Number(n) || 1))) : [];
    state.ecologicalStationFaction = state.players.some((entry) => entry.faction === raw.ecologicalStationFaction) ? raw.ecologicalStationFaction : null;
    state.ecologicalStationUsedRound = Number.isInteger(raw.ecologicalStationUsedRound) ? raw.ecologicalStationUsedRound : null;
    state.stormPauseThisRound = raw.stormPauseThisRound === true;
    if (state.stormDeckMode && raw.stormForecast && typeof raw.stormForecast.id === 'string') state.stormForecast = raw.stormForecast;
    state.noFieldTokens = Array.isArray(raw.noFieldTokens)
      ? raw.noFieldTokens.filter((token) => token && token.faction === 'richese' && typeof token.siteId === 'string').map((token) => ({
        faction: 'richese', siteId: token.siteId, value: DuneModel.NO_FIELD_VALUES.includes(Number(token.value)) ? Number(token.value) : 0,
        revealed: token.revealed === true, facesAlly: typeof token.facesAlly === 'string' ? token.facesAlly : null,
      })) : [];
    state.noFieldUsedLast = Array.isArray(raw.noFieldUsedLast) ? raw.noFieldUsedLast.filter((value) => DuneModel.NO_FIELD_VALUES.includes(Number(value))) : [];
    state.noFieldRevealed = Array.isArray(raw.noFieldRevealed) ? raw.noFieldRevealed : [];
    state.richeseLiquidationBlockedRound = Number.isInteger(raw.richeseLiquidationBlockedRound) ? raw.richeseLiquidationBlockedRound : null;
    state.richeseBlackMarketBlockedRound = Number.isInteger(raw.richeseBlackMarketBlockedRound) ? raw.richeseBlackMarketBlockedRound : null;
    state.richeseNoFieldBlockedRound = Number.isInteger(raw.richeseNoFieldBlockedRound) ? raw.richeseNoFieldBlockedRound : null;
    // The Richese cache is derived data: its remaining cards live in `auction.offers`
    // and `auction.richeseLiquidation`, so it is rebuilt after the auction is restored.
    const restoredRichese = state.players.find((entry) => entry.faction === 'richese');
    if (restoredRichese) {
      restoredRichese.liquidationCache = Array.isArray(raw.richeseLiquidationCache)
        ? raw.richeseLiquidationCache.filter((card) => card && typeof card.id === 'string')
        : DuneModel.RICHESE_LIQUIDATION_CARDS.map((card) => ({ ...card }));
    }
    state.auctionMethod = ['once-around', 'silent'].includes(raw.auctionMethod) ? raw.auctionMethod : null;
    state.sardaukar = raw.sardaukar && typeof raw.sardaukar === 'object' ? raw.sardaukar : { total: 5, reserve: 5 };
    // Sardaukar reserve: five at the start, tracked apart from the regular pile so
    // Salusa Secundus has its own threshold, revival ban and revival limit.
    const savedEmperor = state.players.find((entry) => entry.faction === 'emperor');
    if (savedEmperor) {
      const savedRaw = raw.players.find((entry) => entry.faction === 'emperor') || {};
      const savedReserve = Number(savedRaw.sardaukarReserve);
      savedEmperor.sardaukarReserve = Math.max(0, Math.min(Math.max(0, Number(savedEmperor.reserve) || 0),
        Number.isFinite(savedReserve) ? savedReserve : Math.max(0, Number(state.sardaukar?.reserve) || 5)));
      savedEmperor.sardaukarTanks = Math.max(0, Number(savedRaw.sardaukarTanks) || 0);
    }
    state.strongholdCards = raw.strongholdCards && typeof raw.strongholdCards === 'object' && Object.keys(raw.strongholdCards).length ? raw.strongholdCards : DuneModel.dealStrongholdCards(state);
    state.bgAdvisors = raw.bgAdvisors && typeof raw.bgAdvisors === 'object' ? Object.fromEntries(Object.entries(raw.bgAdvisors).filter(([, count]) => Number(count) > 0).map(([siteId, count]) => [siteId, Math.trunc(Number(count))])) : {};
    state.bgAdvisorOpportunities = Array.isArray(raw.bgAdvisorOpportunities) ? raw.bgAdvisorOpportunities.filter((entry) => entry && typeof entry.siteId === 'string') : [];
    state.nexusDeck = Array.isArray(raw.nexusDeck) ? raw.nexusDeck.filter((card) => card && typeof card.faction === 'string') : DuneModel.buildNexusDeck(state.rngSeed);
    state.nexusDiscard = Array.isArray(raw.nexusDiscard) ? raw.nexusDiscard : [];
    state.nexusPlayed = raw.nexusPlayed && typeof raw.nexusPlayed === 'object' ? raw.nexusPlayed : null;
    state.discoveryEnabled = raw.discoveryEnabled !== false;
    state.treacheryExpansion = ['true', true, 'mixed'].includes(raw.treacheryExpansion) ? raw.treacheryExpansion : false;
    state.spiceDeckBase = Array.isArray(raw.spiceDeckBase) && raw.spiceDeckBase.length ? raw.spiceDeckBase : DuneModel.SPICE_BLOW_DECK.map((card) => ({ ...card }));
    state.discoveryTokens = Array.isArray(raw.discoveryTokens) ? raw.discoveryTokens : DuneModel.shuffle(DuneModel.DISCOVERY_TOKENS.map((token) => ({ ...token })), state.rngSeed + 11);
    state.rihaniDeciphererFaction = typeof raw.rihaniDeciphererFaction === 'string' && state.players.some((entry) => entry.faction === raw.rihaniDeciphererFaction) ? raw.rihaniDeciphererFaction : null;
    state.discoveryOnMap = Array.isArray(raw.discoveryOnMap) ? raw.discoveryOnMap.filter((entry) => entry && typeof entry.siteId === 'string' && entry.token) : [];
    state.discoveryStormAdjust = Number.isInteger(raw.discoveryStormAdjust) ? raw.discoveryStormAdjust : 0;
    state.recruitsRound = Number.isInteger(raw.recruitsRound) ? raw.recruitsRound : null;
    state.harvesterPlayedRound = Number.isInteger(raw.harvesterPlayedRound) ? raw.harvesterPlayedRound : null;
    state.stormOverride = Number.isInteger(raw.stormOverride) && raw.stormOverride >= 0 && raw.stormOverride <= 10 ? raw.stormOverride : null;
    state.stormMovementPreview = raw.stormMovementPreview && Number.isFinite(Number(raw.stormMovementPreview.movement))
      ? { movement: Math.max(0, Math.min(40, Number(raw.stormMovementPreview.movement))), dice: Array.isArray(raw.stormMovementPreview.dice) ? raw.stormMovementPreview.dice.map((n) => Math.max(0, Math.min(20, Number(n) || 0))) : null, kind: ['initial', 'weather-control', 'storm'].includes(raw.stormMovementPreview.kind) ? raw.stormMovementPreview.kind : 'storm' } : null;
    state.shieldWallDestroyed = !!raw.shieldWallDestroyed;
    state.rngSeed = (Number(raw.rngSeed) >>> 0) || 1;
    if (needsTraitorMigration) DuneModel.assignTraitors(state.players, state.rngSeed);
    state.ecazLoyaltyTraitor = state.players.find((entry) => entry.faction === 'ecaz')?.ecazLoyaltyTraitor || raw.ecazLoyaltyTraitor || null;
    state.spiceDeck = Array.isArray(raw.spiceDeck) && raw.spiceDeck.length
      ? raw.spiceDeck
      : DuneModel.shuffle(DuneModel.SPICE_BLOW_DECK.map((card) => ({ ...card })), state.rngSeed);
    state.spiceDiscard = Array.isArray(raw.spiceDiscard) ? raw.spiceDiscard : [];
    state.spiceDiscardA = Array.isArray(raw.spiceDiscardA) ? raw.spiceDiscardA : [];
    state.spiceDiscardB = Array.isArray(raw.spiceDiscardB) ? raw.spiceDiscardB : [];
    state.advancedSpiceBlowCount = Math.max(0, Math.min(state.advancedSpiceBlows ? 2 : 0, Number(raw.advancedSpiceBlowCount) || 0));
    state.spiceWormsThisPhase = Math.max(0, Math.min(20, Number(raw.spiceWormsThisPhase) || 0));
    state.lastSpiceSiteA = SITES.some((site) => site.id === raw.lastSpiceSiteA) ? raw.lastSpiceSiteA : null;
    state.lastSpiceSiteB = SITES.some((site) => site.id === raw.lastSpiceSiteB) ? raw.lastSpiceSiteB : null;
    state.lastSpiceSite = SITES.some((site) => site.id === raw.lastSpiceSite) ? raw.lastSpiceSite : null;
    state.nexusRound = Number.isInteger(raw.nexusRound) ? raw.nexusRound : null;
    state.nexusWindowOpen = raw.nexusWindowOpen === undefined
      ? raw.nexusRound === state.round && !!raw.spiceBlowResolved
      : raw.nexusWindowOpen === true;
    state.pendingFremenBlessMaker = raw.pendingFremenBlessMaker && state.players.some((player) => player.faction === 'fremen')
      && SITES.some((site) => site.id === raw.pendingFremenBlessMaker.siteId && site.terrain === 'sand')
      ? { round: Math.trunc(Number(raw.pendingFremenBlessMaker.round) || state.round), siteId: raw.pendingFremenBlessMaker.siteId } : null;
    state.pendingCalledWorms = Array.isArray(raw.pendingCalledWorms)
      ? raw.pendingCalledWorms.filter((entry) => entry && SITES.some((site) => site.id === entry.siteId && site.terrain === 'sand'))
        .map((entry) => ({ siteId: entry.siteId, round: Math.trunc(Number(entry.round) || state.round) })) : [];
    state.spiceBlowResolved = !!raw.spiceBlowResolved;
    state.pendingGreatMakerVote = raw.pendingGreatMakerVote && Array.isArray(raw.pendingGreatMakerVote.voters)
      ? { round: Math.trunc(Number(raw.pendingGreatMakerVote.round) || state.round), voters: raw.pendingGreatMakerVote.voters.filter((id) => state.players.some((player) => player.faction === id)),
        votes: Array.isArray(raw.pendingGreatMakerVote.votes) ? raw.pendingGreatMakerVote.votes.filter((entry) => entry && typeof entry.vote === 'boolean' && state.players.some((player) => player.faction === entry.faction)).map((entry) => ({ faction: entry.faction, vote: entry.vote })) : [],
        index: Math.max(0, Math.min(Number(raw.pendingGreatMakerVote.index) || 0, raw.pendingGreatMakerVote.voters.length)),
        returnActive: Math.max(0, Math.min(state.players.length - 1, Number(raw.pendingGreatMakerVote.returnActive) || 0)),
        siteId: SITES.some((site) => site.id === raw.pendingGreatMakerVote.siteId) ? raw.pendingGreatMakerVote.siteId : null } : null;
    state.greatMakerWormRideRound = Number.isInteger(raw.greatMakerWormRideRound) ? raw.greatMakerWormRideRound : null;
    state.wormRideSites = Array.isArray(raw.wormRideSites) ? raw.wormRideSites.filter((id) => SITES.some((site) => site.id === id)) : [];
    state.wormRideForces = raw.wormRideForces && typeof raw.wormRideForces === 'object' && !Array.isArray(raw.wormRideForces)
      ? Object.fromEntries(Object.entries(raw.wormRideForces).filter(([siteId]) => SITES.some((site) => site.id === siteId)).map(([siteId, forces]) => [siteId,
        Object.fromEntries(Object.entries(forces || {}).filter(([factionId, count]) => state.players.some((player) => player.faction === factionId) && Number.isFinite(Number(count)) && Number(count) > 0).map(([factionId, count]) => [factionId, Math.trunc(Number(count))]))]))
      : {};
    state.fremenWormTarget = SITES.some((site) => site.id === raw.fremenWormTarget && site.terrain === 'sand') ? raw.fremenWormTarget : null;
    state.winner = raw.winner || null;
    state.truthtrancePrompt = raw.truthtrancePrompt && state.players.some((entry) => entry.faction === raw.truthtrancePrompt.asker) && state.players.some((entry) => entry.faction === raw.truthtrancePrompt.target)
      ? { asker: raw.truthtrancePrompt.asker, target: raw.truthtrancePrompt.target, question: String(raw.truthtrancePrompt.question || '').slice(0, 300) } : null;
    state.pendingHarkonnenVendetta = raw.pendingHarkonnenVendetta && Array.isArray(raw.pendingHarkonnenVendetta.recipients)
      ? { recipients: raw.pendingHarkonnenVendetta.recipients.filter((id) => state.players.some((entry) => entry.faction === id) && id !== 'harkonnen') } : null;
    const goldenReveal = raw.pendingAtreidesGoldenPathReveal;
    state.pendingAtreidesGoldenPathReveal = state.phase === 6 && goldenReveal?.faction && state.players.some((entry) => entry.faction === goldenReveal.faction)
      ? { faction: goldenReveal.faction, leader: String(goldenReveal.leader || '').slice(0, 80) || null, dial: Math.max(0, Number(goldenReveal.dial) || 0), spiceStrength: Math.max(0, Number(goldenReveal.spiceStrength) || 0), weapon: String(goldenReveal.weapon || '').slice(0, 80) || null, defense: String(goldenReveal.defense || '').slice(0, 80) || null } : null;
    state.alliances = Array.isArray(raw.alliances) ? raw.alliances : [];
    state.lastBattleRolls = Array.isArray(raw.lastBattleRolls) ? raw.lastBattleRolls : [1, 1];
    state.leadersInTanks = Array.isArray(raw.leadersInTanks) ? raw.leadersInTanks : [];
    const validAmbassador = (id) => id === 'ecaz' || DuneModel.AMBASSADOR_FACTIONS.includes(id);
    state.ecazAmbassadors = Array.isArray(raw.ecazAmbassadors) ? raw.ecazAmbassadors.filter((marker, index, all) => marker && validAmbassador(marker.tokenFaction) && SITES.some((site) => site.id === marker.siteId && site.city) && all.findIndex((item) => item?.siteId === marker.siteId) === index).map((marker) => ({ siteId: marker.siteId, tokenFaction: marker.tokenFaction })) : [];
    state.ecazAmbassadorTriggered = Array.isArray(raw.ecazAmbassadorTriggered) ? [...new Set(raw.ecazAmbassadorTriggered.filter((id) => DuneModel.AMBASSADOR_FACTIONS.includes(id)))].slice(0, 5) : [];
    state.ecazAmbassadorPool = Array.isArray(raw.ecazAmbassadorPool) ? [...new Set(raw.ecazAmbassadorPool.filter((id) => DuneModel.AMBASSADOR_FACTIONS.includes(id) && !state.ecazAmbassadorTriggered.includes(id))) ] : DuneModel.AMBASSADOR_FACTIONS.filter((id) => !state.ecazAmbassadorTriggered.includes(id));
    state.ecazAmbassadorSupply = Array.isArray(raw.ecazAmbassadorSupply) ? [...new Set(raw.ecazAmbassadorSupply.filter((id) => validAmbassador(id) && !state.ecazAmbassadors.some((marker) => marker.tokenFaction === id))) ] : [];
    if (state.players.some((entry) => entry.faction === 'ecaz') && !state.ecazAmbassadorSupply.length && !state.ecazAmbassadors.length) DuneModel.drawEcazAmbassadorSupply(state);
    state.ecazAmbassadorsPlacedThisRound = Math.max(0, Math.min(10, Number(raw.ecazAmbassadorsPlacedThisRound) || 0));
    state.ecazAmbassadorPlacementRound = Number.isInteger(raw.ecazAmbassadorPlacementRound) ? raw.ecazAmbassadorPlacementRound : null;
    const savedEcazPlacement = raw.pendingEcazAmbassadorPlacement;
    state.pendingEcazAmbassadorPlacement = savedEcazPlacement && state.phase === 4 && Number(savedEcazPlacement.round) === state.round && state.players.some((entry) => entry.faction === 'ecaz') && state.players.every((entry) => entry.revivalDone)
      ? { round: state.round, returnActive: Math.max(0, Math.min(state.players.length - 1, Number(savedEcazPlacement.returnActive) || 0)) } : null;
    if (state.pendingEcazAmbassadorPlacement) state.active = state.players.findIndex((entry) => entry.faction === 'ecaz');
    const savedAmbassador = raw.pendingEcazAmbassador;
    state.pendingEcazAmbassador = savedAmbassador && savedAmbassador.stage === 'offer' && SITES.some((site) => site.id === savedAmbassador.siteId && site.city) && state.players.some((entry) => entry.faction === savedAmbassador.enteringFaction) && state.ecazAmbassadors.some((marker) => marker.siteId === savedAmbassador.siteId && marker.tokenFaction === savedAmbassador.tokenFaction)
      ? { siteId: savedAmbassador.siteId, tokenFaction: savedAmbassador.tokenFaction, enteringFaction: savedAmbassador.enteringFaction, stage: 'offer', returnActive: Math.max(0, Math.min(state.players.length - 1, Number(savedAmbassador.returnActive) || 0)) } : null;
    const savedAmbassadorEffect = raw.pendingEcazAmbassadorEffect;
    state.pendingEcazAmbassadorEffect = savedAmbassadorEffect && validAmbassador(savedAmbassadorEffect.tokenFaction) && validAmbassador(savedAmbassadorEffect.effectFaction) && state.players.some((entry) => entry.faction === savedAmbassadorEffect.enteringFaction)
      ? { tokenFaction: savedAmbassadorEffect.tokenFaction, effectFaction: savedAmbassadorEffect.effectFaction, enteringFaction: savedAmbassadorEffect.enteringFaction, siteId: String(savedAmbassadorEffect.siteId || '').slice(0, 80), returnActive: Math.max(0, Math.min(state.players.length - 1, Number(savedAmbassadorEffect.returnActive) || 0)) } : null;
    const savedEcazAllianceOffer = raw.pendingEcazAllianceOffer;
    state.pendingEcazAllianceOffer = savedEcazAllianceOffer && ['response', 'lend'].includes(savedEcazAllianceOffer.stage) && savedEcazAllianceOffer.targetFaction !== 'ecaz' && state.players.some((entry) => entry.faction === savedEcazAllianceOffer.targetFaction) && state.players.some((entry) => entry.faction === 'ecaz')
      ? { stage: savedEcazAllianceOffer.stage, targetFaction: savedEcazAllianceOffer.targetFaction, siteId: String(savedEcazAllianceOffer.siteId || '').slice(0, 80), returnActive: Math.max(0, Math.min(state.players.length - 1, Number(savedEcazAllianceOffer.returnActive) || 0)) } : null;
    if (state.pendingEcazAllianceOffer) state.active = state.players.findIndex((entry) => entry.faction === (state.pendingEcazAllianceOffer.stage === 'response' ? state.pendingEcazAllianceOffer.targetFaction : 'ecaz'));
    state.capturedLeaders = Array.isArray(raw.capturedLeaders) ? raw.capturedLeaders : [];
    state.revivedLeaders = raw.revivedLeaders && typeof raw.revivedLeaders === 'object' ? raw.revivedLeaders : {};
    state.usedLeaders = Array.isArray(raw.usedLeaders) ? raw.usedLeaders : [];
    state.battleState = raw.battleState && typeof raw.battleState === 'object' ? raw.battleState : null;
    state.log = Array.isArray(raw.log) ? raw.log.slice(0, 50) : [];
    savedExists = true;
  }

  function renderLobby() {
    $('playerCount').textContent = state.count;
    if ($('roundLimit')) $('roundLimit').value = String(state.maxRounds);
    if ($('advancedRulesToggle')) $('advancedRulesToggle').checked = state.advancedCollection === true;
    if ($('advancedSpiceBlowsToggle')) $('advancedSpiceBlowsToggle').checked = state.advancedSpiceBlows === true;
    if ($('homeworldsToggle')) $('homeworldsToggle').checked = state.homeworldsEnabled !== false;
    $('countMinus').disabled = state.count <= 2;
    $('countPlus').disabled = state.count >= 6;
    $('factionGrid').innerHTML = FACTIONS.map((f) => {
      const order = state.roster.indexOf(f.id);
      const selected = order !== -1;
      const slot = selected ? `<small>МЕСТО ${order + 1}</small>` : `<small>${safeText(f.epithet)}</small>`;
      return `<button class="faction-option${selected ? ' selected' : ''}" style="--faction-color:${f.color}" data-faction="${f.id}" aria-pressed="${selected}"><span class="faction-sigil">${f.short}</span><span><strong>${safeText(f.name)}</strong>${slot}</span></button>`;
    }).join('');
    $('factionGrid').querySelectorAll('[data-faction]').forEach((el) => el.addEventListener('click', () => {
      const id = el.dataset.faction;
      const index = state.roster.indexOf(id);
      if (index >= 0) {
        if (state.roster.length <= 2) { showToast('Для стола нужны хотя бы две фракции.'); return; }
        state.roster.splice(index, 1);
      } else {
        if (state.roster.length >= state.count) { showToast(`Сначала увеличьте число мест: сейчас выбрано ${state.count}.`); return; }
        state.roster.push(id);
      }
      renderLobby();
    }));
    $('startGame').disabled = state.roster.length !== state.count;
    $('startGame').title = state.roster.length === state.count ? '' : `Выберите фракции для всех ${state.count} мест`;
    const canResume = savedExists && state.players.length > 0;
    $('resumeGame').classList.toggle('hidden', !canResume);
    $('startGame').innerHTML = canResume ? 'Новая партия <b>→</b>' : 'Открыть стол <b>→</b>';
  }
  function renderPhases() {
    $('phaseTrack').innerHTML = PHASES.map((phase, i) => `<button class="phase-step${i === state.phase ? ' active' : ''}${i < state.phase ? ' done' : ''}" data-phase="${i}" aria-current="${i === state.phase ? 'step' : 'false'}">${phase.name}</button>`).join('');
    $('phaseTrack').querySelectorAll('[data-phase]').forEach((button) => button.addEventListener('click', () => {
      if (Number(button.dataset.phase) !== state.phase) showToast('Фазы идут строго по порядку; переходите кнопкой «Завершить фазу».');
    }));
  }
  function renderPlayers() {
    $('seatList').innerHTML = state.players.map((p, i) => {
      const f = faction(p.faction);
      const phaseDone = state.phase === 5 ? p.movementDone : state.phase === 4 ? p.revivalDone : false;
      const stormRank = state.stormOrder.indexOf(p.faction);
      const seatStatus = [4, 5].includes(state.phase) ? (phaseDone ? 'ГОТОВО' : i === state.active ? 'ВАШ ХОД' : 'ОЖИДАНИЕ') : i === state.active ? 'ВАШ ХОД' : `МЕСТО ${String(i + 1).padStart(2, '0')}`;
      const fedaykinOnMap = p.faction === 'fremen' ? Object.values(state.armies).flat().filter((army) => army.faction === 'fremen').reduce((sum, army) => sum + (Number(army.fedaykinCount) || 0), 0) : 0;
      const special = `${p.faction === 'fremen' ? ` · Федайкины ${fedaykinOnMap}/${p.fedaykinReserve || 0}/${p.fedaykinTanks || 0}` : ''}${p.faction === 'ecaz' && p.ecazLoyaltyTraitor ? ` · открытая лояльность: «${safeText(p.ecazLoyaltyTraitor.name)}»` : ''}`;
      const techTokens = DuneModel.TECH_TOKEN_IDS.filter((token) => state.techTokens?.[token] === p.faction).map((token) => ({ axlotlTanks: 'Баки', heighliners: 'Хайлайнеры', spiceProduction: 'Производство пряности' })[token]).join(', ');
      return `<button class="seat-card${i === state.active ? ' active' : ''}${phaseDone ? ' completed' : ''}" style="--faction-color:${f.color}" data-seat="${i}" aria-pressed="${i === state.active}"><span class="seat-crest">${f.short}</span><span class="seat-copy"><b>${safeText(f.name)}</b><small>${seatStatus}${stormRank >= 0 ? ` · БУРЯ ${stormRank + 1}` : ''} · карты ${p.hand?.length ?? 0}/${DuneModel.handLimitFor(state, p)} · резерв ${p.reserve ?? 0}${special}${techTokens ? ` · Техжетоны: ${safeText(techTokens)}` : ''}${state.tupileOccupantFaction && (p.faction === state.tupileOccupantFaction || DuneModel.allied(p.faction, state.tupileOccupantFaction, state.alliances)) ? ' · бонус руки Тупиле' : ''}</small></span><span class="seat-spice">${p.spice}</span></button>`;
    }).join('');
    $('seatList').querySelectorAll('[data-seat]').forEach((el) => el.addEventListener('click', () => {
      if (state.phase === 5 || state.phase === 6 || (state.phase === 4 && state.revivalKaramaWindow) || state.pendingChoamDuplicateSale || state.pendingChoamWorthlessCancellation || state.pendingChoamAllianceTrade) { showToast(state.phase === 5 ? 'В фазе движения порядок фракций фиксирован. Используйте «Передать ход».' : state.phase === 6 ? 'Во время сражения ход задаётся очередью закрытых боевых планов.' : state.pendingChoamDuplicateSale ? 'Сначала завершите выбор дубликатов CHOAM.' : state.pendingChoamWorthlessCancellation ? 'Сначала ответьте на эффект CHOAM Worthless.' : state.pendingChoamAllianceTrade ? 'Сначала завершите или отклоните обмен картами CHOAM.' : 'Сначала завершите окно ответа Karama в фазе возрождения.'); return; }
      state.active = Number(el.dataset.seat);
      addLog(`Управление передано фракции «${faction(player().faction).name}».`);
      render();
    }));
    const active = player();
    const f = active ? faction(active.faction) : FACTIONS[0];
    $('activeSeatNote').innerHTML = active ? `Активный игрок: <strong>${safeText(f.name)}</strong>. Нажмите на другую фракцию, чтобы выбрать её.` : 'Откройте стол и добавьте игроков.';
    const activeFedaykin = active?.faction === 'fremen' ? Object.values(state.armies).flat().filter((army) => army.faction === 'fremen').reduce((sum, army) => sum + (Number(army.fedaykinCount) || 0), 0) : 0;
    $('activePlayerCard').innerHTML = active ? `<span class="seat-crest" style="--faction-color:${f.color}">${f.short}</span><span><strong>${safeText(f.name)}</strong><small>${safeText(f.epithet)} · резерв ${active.reserve} · Баки ${active.tanks}${active.faction === 'fremen' ? ` · Федайкины: ${activeFedaykin} на карте / ${active.fedaykinReserve || 0} в резерве / ${active.fedaykinTanks || 0} в Баках` : ''}</small></span>` : '';
  }
  function syncHiddenMobileStrongholdSite() {
    const marker = SITES.find((site) => site.id === 'hidden-mobile-stronghold');
    const territory = SITES.find((site) => site.id === state.hiddenMobileStrongholdSiteId);
    if (marker) {
      marker.x = territory?.x ?? 68;
      marker.y = territory?.y ?? 83;
    }
  }
  function renderSites() {
    syncHiddenMobileStrongholdSite();
    const stormAngle = ((state.stormSector * 20 - 90) * Math.PI) / 180;
    const stormX = 50 + 47 * Math.cos(stormAngle);
    const stormY = 50 + 47 * Math.sin(stormAngle);
    $('mapSites').innerHTML = SITES.map((site) => {
      const terror = state.moritaniTerrorTokens?.some((token) => token.siteId === site.id);
      const ambassador = state.ecazAmbassadors?.find((token) => token.siteId === site.id);
      const aftermath = state.moritaniAftermathSites?.includes(site.id);
      const noField = (state.noFieldTokens || []).find((token) => token.siteId === site.id);
      const discovery = (state.discoveryOnMap || []).find((entry) => entry.siteId === site.id);
      const discoveryLabel = discovery ? (discovery.revealed ? `${discovery.token.name}` : 'жетон открытия лицом вниз') : '';
      return `<button class="map-site${site.city ? ' city' : ''}${site.id === state.selectedSite ? ' selected' : ''}" style="--x:${site.x}%;--y:${site.y}%" data-site="${site.id}" data-map-x="${site.x}" data-map-y="${site.y}" title="${safeText(site.name)} · ${safeText(site.sub)}${terror ? ' · жетон террора лицом вниз' : ''}${ambassador ? ` · посол фракции ${safeText(faction(ambassador.tokenFaction).name)}` : ''}${aftermath ? ' · атомика: высадка запрещена' : ''}${noField ? ' · жетон No-Field Ричез' : ''}${discovery ? ` · ${safeText(discoveryLabel)}` : ''}" aria-label="Выбрать: ${safeText(site.name)}">${safeText(site.name)}${terror ? '<span class="terror-pin" aria-label="Скрытый жетон террора">◉</span>' : ''}${ambassador ? `<span class="terror-pin" aria-label="Посол фракции ${safeText(faction(ambassador.tokenFaction).name)}">♟</span>` : ''}${aftermath ? '<span class="aftermath-pin" aria-label="Последствия атомики">☢</span>' : ''}${noField ? '<span class="nofield-pin" aria-label="Жетон No-Field Ричез">◈</span>' : ''}${discovery ? `<span class="discovery-pin${discovery.revealed ? ' revealed' : ''}" aria-label="${safeText(discoveryLabel)}">⌘</span>` : ''}</button>`;
    }).join('') + (state.stormStarted ? `<span class="storm-marker" style="--x:${stormX}%;--y:${stormY}%" data-map-x="${stormX}" data-map-y="${stormY}" title="Сектор бури ${state.stormSector + 1}">✦</span>` : '');
    $('mapSites').querySelectorAll('[data-site]').forEach((el) => el.addEventListener('click', (event) => {
      event.stopPropagation();
      const site = SITES.find((s) => s.id === el.dataset.site);
      state.selectedSite = site.id;
      state.selectedHomeworld = null;
      $('selectedPlaceLabel').textContent = site.name;
      addLog(`Выбрана область «${site.name}».`);
      render();
    }));
    const pins = [];
    for (const [siteId, entries] of Object.entries(state.armies)) {
      const site = SITES.find((s) => s.id === siteId);
      if (!site || !Array.isArray(entries)) continue;
      entries.forEach((entry, index) => {
        if (!entry || entry.count <= 0) return;
        const f = faction(entry.faction);
        const offset = (index - (entries.length - 1) / 2) * 2.3;
        pins.push(`<div class="army-pin" style="--x:calc(${site.x}% + ${offset}px);--y:calc(${site.y}% + ${12 + offset}px);--faction-color:${f.color}" data-map-x="${site.x}" data-map-y="${site.y}" data-offset-x="${offset}" data-offset-y="${12 + offset}" title="${safeText(f.name)} · ${entry.count} войск"><b>${f.short}</b><span>${entry.count}</span></div>`);
      });
    }
    if (state.hiddenMobileStrongholdAdvisors > 0) {
      const marker = SITES.find((site) => site.id === 'hidden-mobile-stronghold');
      if (marker) pins.push(`<div class="army-pin advisor-pin" style="--x:calc(${marker.x}% + 18px);--y:calc(${marker.y}% + 14px);--faction-color:${faction('bene-gesserit').color}" data-map-x="${marker.x}" data-map-y="${marker.y}" data-offset-x="18" data-offset-y="14" title="Бене Гессерит · ${state.hiddenMobileStrongholdAdvisors} советник(ов), не участвуют в бою или контроле"><b>B</b><span>${state.hiddenMobileStrongholdAdvisors} сов.</span></div>`);
    }
    for (const [siteId, amount] of Object.entries(state.spiceOnMap)) {
      const site = SITES.find((item) => item.id === siteId);
      if (site && amount > 0) pins.push(`<div class="spice-pin" style="--x:${site.x}%;--y:${site.y}%" data-map-x="${site.x}" data-map-y="${site.y}" title="${safeText(site.name)} · ${amount} пряности">✳<b>${amount}</b></div>`);
    }
    for (const token of state.noFieldTokens || []) {
      const site = SITES.find((item) => item.id === token.siteId);
      if (site) pins.push(`<div class="army-pin nofield-pin" style="--x:calc(${site.x}% - 20px);--y:calc(${site.y}% + 6px);--faction-color:${faction('richese').color}" data-map-x="${site.x}" data-map-y="${site.y}" data-offset-x="-20" data-offset-y="6" title="Ричез · жетон No-Field ${token.revealed ? token.value : ''} лицом вниз"><b>R</b><span>${token.revealed ? token.value : '?'}</span></div>`);
    }
    for (const entry of state.discoveryOnMap || []) {
      const site = SITES.find((item) => item.id === entry.siteId);
      if (site) pins.push(`<div class="army-pin discovery-pin" style="--x:calc(${site.x}% + 22px);--y:calc(${site.y}% - 10px);--faction-color:${entry.type === 'smuggler' ? '#7fd3c8' : '#f3d98f'}" data-map-x="${site.x}" data-map-y="${site.y}" data-offset-x="22" data-offset-y="-10" title="${safeText(entry.revealed ? entry.token.name : 'Жетон открытия лицом вниз')} · ${safeText(entry.token.text || '')}"><b>${entry.type === 'smuggler' ? 'S' : 'H'}</b><span>${entry.revealed ? 'откр.' : '?'}</span></div>`);
    }
    $('armyMarkers').innerHTML = pins.join('');
  }
  // Homeworld fields sit on the map ring around Arrakis. Clicking one selects that
  // world, so the side panel shows its threshold, its Occupier and every force
  // parked there — the same information the Homeworld cards carry.
  function renderHomeworldsOnMap() {
    const host = $('homeworldSites');
    if (!host) return;
    const fields = DuneModel.homeworldMapFields(state, SITES);
    host.innerHTML = fields.map((field) => {
      const f = faction(field.faction);
      const active = state.selectedHomeworld === field.id;
      const intruders = field.forces.filter((group) => group.faction !== field.faction);
      const natives = field.forces.filter((group) => group.faction === field.faction);
      const pins = [...natives, ...intruders].map((group, index) => {
        const color = faction(group.faction).color;
        const offset = (index - (field.forces.length - 1) / 2) * 18;
        return `<span class="homeworld-pin" style="--faction-color:${color};--px:calc(50% + ${offset}px)" title="${safeText(faction(group.faction).name)} · ${group.count} сил">${safeText(faction(group.faction).short)}<b>${group.count}</b></span>`;
      }).join('');
      const reserveTitle = field.reserveType === 'sardaukar' ? 'Резерв сардаукаров' : 'Резерв фракции';
      return `<button class="homeworld-field${field.threshold === 'low' ? ' low' : ''}${field.occupier ? ' occupied' : ''}${active ? ' selected' : ''}" style="--x:${field.x}%;--y:${field.y}%;--faction-color:${f.color}" data-homeworld="${safeText(field.id)}" data-map-x="${field.x}" data-map-y="${field.y}" title="${safeText(field.name)} · ${safeText(f.name)} · ${field.threshold === 'low' ? 'низкий порог' : 'высокий порог'} · ${reserveTitle.toLowerCase()} ${field.reserve}${field.occupier ? ` · занят «${safeText(faction(field.occupier).name)}»` : ''}"><span class="homeworld-crest">${safeText(f.short)}</span><span class="homeworld-label">${safeText(field.name)}</span>${field.threshold === 'low' ? '<span class="homeworld-low" aria-label="Низкий порог">▼</span>' : ''}${field.occupier ? `<span class="homeworld-flag" aria-label="Занят">⚑</span>` : ''}<span class="homeworld-reserve" title="${reserveTitle}">${field.reserve}</span>${pins ? `<span class="homeworld-pins">${pins}</span>` : ''}</button>`;
    }).join('');
    host.querySelectorAll('[data-homeworld]').forEach((el) => el.addEventListener('click', (event) => {
      event.stopPropagation();
      state.selectedHomeworld = el.dataset.homeworld;
      state.selectedSite = null;
      addLog(`Выбран родной мир «${safeText(DuneModel.homeworldById(el.dataset.homeworld, state)?.name || el.dataset.homeworld)}».`);
      render();
    }));
  }
  function renderTerritory() {
    const site = SITES.find((s) => s.id === state.selectedSite);
    const world = state.selectedHomeworld ? DuneModel.homeworldById(state.selectedHomeworld, state) : null;
    const worldFaction = world ? DuneModel.homeworldOwner(world.id, state) : null;
    const worldStatus = world ? DuneModel.homeworldStatus(state, worldFaction, world.id) : null;
    if (world) {
      $('selectedPlaceLabel').textContent = world.name;
      $('territoryName').textContent = world.name;
      $('territoryMeta').textContent = `Родной мир «${faction(worldFaction).name}» · вне Арракиса`;
    } else {
      $('selectedPlaceLabel').textContent = site ? site.name : 'Выберите сектор';
      $('territoryName').textContent = site ? site.name : 'Ничего не выбрано';
      $('territoryMeta').textContent = site ? `${site.sub} · Арракис` : 'Укажите область на карте';
    }
    const f = player() ? faction(player().faction) : null;
    const army = site && f ? (state.armies[site.id] || []).find((x) => x.faction === f.id) : null;
    $('spiceValue').textContent = player() ? player().spice : '—';
    $('troopValue').textContent = player() ? player().troops : '—';
    $('reserveValue').textContent = player() ? player().reserve : '—';
    $('tankValue').textContent = player() ? `${player().tanks} в Баках` : '';
    $('bankValue').textContent = state.spiceBank;
    $('activePlayerCard').style.setProperty('--faction-color', f ? f.color : FACTIONS[0].color);
    if (world && worldStatus) {
      const groups = worldStatus.forces.map((group) => `${faction(group.faction).name} — ${group.count}`).join(', ');
      $('selectionNote').textContent = [
        `Родной мир ${world.name}: порог ${worldStatus.threshold === 'low'
          ? `низкий (${worldStatus.bandLow}) — ${world.low}`
          : `высокий (${worldStatus.bandHigh}) — ${world.high}`}`,
        worldStatus.reserveType === 'sardaukar'
          ? `резерв сардаукаров ${worldStatus.reserve}`
          : `резерв ${worldStatus.reserve}`,
        `в бою здесь +${DuneModel.homeworldCombat(world, worldStatus.threshold).dial} к колесу, взрыв снимает ${DuneModel.homeworldCombat(world, worldStatus.threshold).explosionLoss}`,
        `силы: ${groups || 'нет'}`,
        worldStatus.occupier ? `оккупант — ${faction(worldStatus.occupier).name}: ${worldStatus.occupied}` : 'не занят',
      ].join(' · ');
    } else {
      $('selectionNote').textContent = site && player()
        ? `Отряды «${f.name}» в области: ${army ? army.count : 0} · пряность на земле: ${state.spiceOnMap[site.id] || 0}.`
        : 'Выберите территорию, чтобы увидеть состояние поля и доступные действия.';
    }
  }
  function renderHomeworlds() {
    const list = $('homeworldList');
    if (!list) return;
    if (!state.players.length) { list.innerHTML = '<small class="action-status">Откройте стол, чтобы увидеть родные миры.</small>'; return; }
    if (!DuneModel.homeworldsEnabled(state)) { list.innerHTML = '<small class="action-status">Модуль родных миров выключен: играем по базовым правилам, без карт родных миров.</small>'; return; }
    list.innerHTML = state.players.flatMap((entry) => DuneModel.homeworldsFor(entry.faction, state).map((world) => {
      const status = DuneModel.homeworldStatus(state, entry.faction, world.id);
      if (!status) return [];
      const f = faction(entry.faction);
      const otherGroups = status.forces.filter((group) => group.faction !== entry.faction);
      const lost = otherGroups.reduce((sum, group) => sum + group.count, 0);
      const occupierName = status.occupier ? faction(status.occupier).name : null;
      const combat = DuneModel.homeworldCombat(world, status.threshold);
      return `<div class="homeworld-card${status.threshold === 'low' ? ' low' : ''}${status.occupier ? ' occupied' : ''}" style="--faction-color:${f.color}">
        <div class="homeworld-head"><b>${safeText(status.name)}</b><span>${safeText(f.name)}</span></div>
        <div class="homeworld-meta">Порог ${status.threshold === 'low' ? `низкий (${status.bandLow})` : `высокий (${status.bandHigh})`} · ${status.reserveType === 'sardaukar' ? 'резерв сардукаров' : 'резерв'} ${status.reserve} · в бою здесь +${combat.dial} к колесу · взрыв снимает ${combat.explosionLoss}</div>
        <div class="homeworld-text">${safeText(status.activeText)}</div>
        ${status.occupier ? `<div class="homeworld-occupied">Занят: <b>${safeText(occupierName)}</b> · преимущество оккупанта — ${safeText(status.occupied)}${lost ? ` · чужих сил здесь ${lost}` : ''}</div>` : ''}
      </div>`;
    })).join('');
  }
  // Shipping and fighting on a homeworld happens in the Shipment & Movement phase:
  // no faction but the Guild may send its own forces from Arrakis to its own
  // homeworld, and nobody may ship to an ally's homeworld.
  function homeworldPhasePanel(active) {
    if (!DuneModel.homeworldsEnabled(state)) return '';
    const others = state.players.filter((entry) => entry.faction !== active.faction
      && !DuneModel.allied(active.faction, entry.faction, state.alliances));
    const ownWorlds = DuneModel.homeworldsFor(active.faction, state);
    const fromArrakis = active.faction === 'guild';
    // Sources: any world (yours or, for the Guild, another faction's) holding your
    // forces. The Emperor can ship from Kaitain and Salusa Secundus, and a shipment
    // may combine forces from both cards.
    const sourceWorlds = state.players.flatMap((entry) => DuneModel.homeworldsFor(entry.faction, state)
      .filter((world) => (state.homeworldForces?.[DuneModel.homeworldStateKey(world.id, entry.faction)] || [])
        .some((group) => group.faction === active.faction && group.count > 0)));
    const sourceOptions = sourceWorlds
      .map((world) => `<option value="${safeText(world.id)}">${safeText(world.name)}</option>`).join('');
    if (!others.length) return '<small class="action-status">Нет родного мира, куда можно высадиться: чужие родные миры союзников недоступны.</small>';
    const targets = others.flatMap((entry) => DuneModel.homeworldsFor(entry.faction, state)
      .map((world) => `<option value="${safeText(world.id)}" data-owner="${safeText(entry.faction)}"${state.selectedHomeworld === world.id ? ' selected' : ''}>${safeText(world.name)} · ${safeText(faction(entry.faction).name)}</option>`)).join('');
    // The Emperor moves between his two homeworlds with the Movement phase; the form
    // below only ships to a rival world or from Arrakis.
    const ownNote = ownWorlds.length > 1
      ? `У вас два родных мира (${ownWorlds.map((world) => safeText(world.name)).join(' и ')}): переносить между ними силы можно перемещением в фазе высадки. `
      : '';
    const note = fromArrakis
      ? `<small class="action-status">Гильдия может отправить силы с Арракиса (резерв ${active.reserve}) — это межпланетная перевозка по половине тарифа.</small>`
      : `<small class="action-status">${ownNote}С Арракиса на собственный родной мир высаживаться нельзя${ownWorlds.length ? ' — только возрождение или межпланетная перевозка Гильдии' : ''}.</small>`;
    return `<form class="phase-action-form" id="homeworldShipForm"><b>Перевозка на родной мир</b><small class="action-status">1 пряность за силу (Гильдия — половина с округлением вверх). Между родными мирами могут высаживаться любые силы; на чужой родной мир — только враждебная фракция, не союзник.</small><label>Куда<select name="target">${targets}</select></label>${sourceOptions ? `<label>Откуда<select name="fromHomeworld"><option value="">С Арракиса (резерв)</option>${sourceOptions}</select></label>` : ''}<label>Сил<input name="count" type="number" min="1" value="1" required></label>${note}<button class="context-action" type="submit">Отправить силы</button></form>`;
  }
  function homeworldBattlePanel() {
    if (!DuneModel.homeworldsEnabled(state)) return '';
    const targets = state.players.flatMap((entry) => DuneModel.homeworldsFor(entry.faction, state).map((world) => {
      const key = DuneModel.homeworldStateKey(world.id, entry.faction);
      const groups = (state.homeworldForces?.[key] || []).filter((group) => group.count > 0 && group.faction !== entry.faction);
      if (groups.length !== 1) return null;
      const intruder = groups[0].faction;
      return `<option value="${safeText(world.id)}">${safeText(world.name)}: ${safeText(faction(entry.faction).name)} против ${safeText(faction(intruder).name)} (${groups[0].count})</option>`;
    })).filter(Boolean).join('');
    if (!targets) return '';
    return `<form class="phase-action-form" id="homeworldBattleForm"><b>Бой на родном мире</b><small class="action-status">Силы на карте родного мира сражаются: хозяин добавляет к колесу бонус своей стороны карты, оккупант — только своё колесо. Взрыв Lasgun/Shield снимает не больше напечатанного числа сил хозяина.</small><label>Где<select name="target">${targets}</select></label><label>Колесо хозяина<input name="nativeDial" type="number" min="0" value="0"></label><label>Колесо оккупанта<input name="intruderDial" type="number" min="0" value="0"></label><label class="check-row"><input type="checkbox" name="lasgun"> У хозяина Lasgun</label><label class="check-row"><input type="checkbox" name="intruderShield"> У оккупанта Shield</label><button class="context-action" type="submit">Провести бой</button></form>`;
  }
  // Emperor only: move forces between Kaitain and Salusa Secundus with the
  // Movement phase (advanced Homeworlds rule). Sardaukar stay typed to Salusa.
  function homeworldTransferPanel(active) {
    const worlds = DuneModel.homeworldsFor(active.faction, state);
    if (worlds.length < 2) return '';
    if (active.movementUsed && !active.harjMovementReady) return '<small class="action-status">Перемещение между родными мирами уже выполнено в этом ходу.</small>';
    const options = worlds.map((world) => {
      const key = DuneModel.homeworldStateKey(world.id, active.faction);
      const own = (state.homeworldForces?.[key] || []).find((group) => group.faction === active.faction);
      return { world, count: Math.max(0, Number(own?.count) || 0) };
    });
    const from = options.filter((entry) => entry.count > 0);
    if (!from.length) return '';
    return `<form class="phase-action-form" id="homeworldTransferForm"><b>Перемещение между родными мирами</b><small class="action-status">Император держит обычные резервы на Кайтане, а сардаукаров — на Салусе Секундус. Перемещение в фазе высадки переносит силы между картами без платы.</small><label>Откуда<select name="from">${from.map((entry) => `<option value="${safeText(entry.world.id)}">${safeText(entry.world.name)} · ${entry.count}</option>`).join('')}</select></label><label>Куда<select name="to">${options.map((entry) => `<option value="${safeText(entry.world.id)}">${safeText(entry.world.name)}</option>`).join('')}</select></label><label>Сил<input name="count" type="number" min="1" value="1" required></label><button class="context-action" type="submit">Перенести силы</button></form>`;
  }
  function passAuctionTurn() {
    const auction = state.auction;
    if (!auction || auction.currentPlayer === null) return;
    const bidder = state.players[auction.currentPlayer];
    const result = DuneModel.passAuction(state, auction.currentPlayer);
    if (!result.ok) return;
    if (result.noSale) addLog('Никто не сделал ставку. Оставшиеся карты возвращены в колоду; торги завершены.');
    else if (result.winner) addLog(`${faction(result.winner).name} приобрёл карту предательства за ${result.bid} пряности.`);
    else addLog(`${faction(bidder.faction).name} спасовал.`);
    if (!auction.completed && auction.currentPlayer !== null) state.active = auction.currentPlayer;
    render();
  }

  function renderPhaseActions() {
    const panel = $('phaseActionPanel');
    if (![0, 1, 3, 4, 5, 6, 7, 8].includes(state.phase) || !state.players.length) { panel.innerHTML = ''; return; }
    const active = player();
    if (!active) { panel.innerHTML = ''; return; }
    if (state.pendingIxianStrongholdAdvisor) {
      const bene = state.players.find((entry) => entry.faction === 'bene-gesserit');
      const resolveAdvisor = (deploy) => {
        const result = DuneModel.resolveIxianStrongholdAdvisor(state, deploy);
        if (!result.ok) { showToast(result.reason === 'reserve' ? 'У Бене Гессерит нет советников в резерве.' : 'Нельзя разрешить сопровождение высадки сейчас.'); return; }
        addLog(result.deployed
          ? `Бене Гессерит отправили советника вместе с высадкой Иксиан в скрытую крепость. Там теперь ${result.advisors} советник(ов).`
          : 'Бене Гессерит отказались сопровождать высадку Иксиан в скрытую крепость.');
        render();
      };
      panel.innerHTML = `<div class="phase-action-form"><b>Бене Гессерит · советник сопровождает высадку</b><small class="action-status">Иксиане высадились в скрытую мобильную крепость. Вы можете бесплатно разместить одного советника там: он не участвует в боях, сборе пряности и контроле крепости. В резерве: ${Math.max(0, Number(bene?.reserve) || 0)}.</small><button class="context-action" id="deployIxianStrongholdAdvisor" ${bene?.reserve > 0 ? '' : 'disabled'}>Отправить советника</button><button class="text-action" id="declineIxianStrongholdAdvisor">Не сопровождать</button></div>`;
      $('deployIxianStrongholdAdvisor').addEventListener('click', () => resolveAdvisor(true));
      $('declineIxianStrongholdAdvisor').addEventListener('click', () => resolveAdvisor(false));
      return;
    }
    const mobileChoices = SITES.filter((site) => !site.city && site.id !== 'hidden-mobile-stronghold');
    const mobileRouteChoices = SITES.filter((site) => site.id !== 'hidden-mobile-stronghold');
    if (state.hiddenMobileStrongholdSetupPending) {
      const choices = SITES.filter((site) => !site.city && site.id !== 'hidden-mobile-stronghold');
      panel.innerHTML = `<form class="phase-action-form" id="ixianStrongholdSetupForm"><b>Иксиане · размещение скрытой крепости</b><small class="action-status">После первой бури укажите несильную территорию: скрытая крепость размещается в выбранном секторе и защищена от бури и червей.</small><label>Территория<select name="siteId">${choices.map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Разместить крепость</button></form>`;
      $('ixianStrongholdSetupForm').addEventListener('submit', (event) => {
        event.preventDefault();
        const siteId = String(new FormData(event.currentTarget).get('siteId') || '');
        const result = DuneModel.placeIxianHiddenStronghold(state, siteId, SITES);
        if (!result.ok) { showToast('Скрытую крепость можно разместить только после первой бури в несильной территории.'); return; }
        state.active = Math.max(0, state.firstPlayer || 0);
        syncHiddenMobileStrongholdSite();
        addLog(`Иксиане разместили скрытую мобильную крепость в «${SITES.find((site) => site.id === siteId)?.name || siteId}».`);
        advanceResolvedPhase();
      });
      return;
    }
    if (state.pendingEcazAllianceOffer) {
      const offer = state.pendingEcazAllianceOffer;
      const target = state.players.find((entry) => entry.faction === offer.targetFaction);
      if (offer.stage === 'response') {
        panel.innerHTML = `<div class="phase-action-form"><b>Посол Эказ · предложение союза</b><small class="action-status">Эказ предлагают союз фракции «${safeText(faction(offer.targetFaction).name)}». Решение за вошедшей фракцией.</small><button class="context-action" id="acceptEcazAmbassadorAlliance">Принять союз</button><button class="text-action" id="declineEcazAmbassadorAlliance">Отказаться</button></div>`;
        const respond = (accept) => {
          const result = DuneModel.resolveEcazAllianceOffer(state, accept);
          if (!result.ok) { showToast('Не удалось разрешить предложение союза.'); return; }
          if (!result.accepted) addLog(`${faction(offer.targetFaction).name} отказались от предложения союза Эказ.`);
          else addLog(`Эказ и ${faction(offer.targetFaction).name} заключили союз.`);
          if (result.pendingLend) addLog('Эказ могут передать союзнику Дюка Видаля на этот ход.');
          render();
        };
        $('acceptEcazAmbassadorAlliance').addEventListener('click', () => respond(true));
        $('declineEcazAmbassadorAlliance').addEventListener('click', () => respond(false));
      } else {
        panel.innerHTML = `<div class="phase-action-form"><b>Эказ · передача Дюка Видаля</b><small class="action-status">Союз заключён. Эказ могут оставить Видаля у себя или передать союзнику на этот ход.</small><button class="context-action" id="lendEcazVidal">Передать Видаля ${safeText(faction(offer.targetFaction).name)}</button><button class="text-action" id="keepEcazVidal">Оставить Видаля у Эказ</button></div>`;
        const resolve = (lend) => {
          const result = DuneModel.resolveEcazAllianceOffer(state, true, lend);
          if (!result.ok) { showToast('Не удалось изменить владельца Дюка Видаля.'); return; }
          addLog(result.lent ? `Эказ передали Дюка Видаля союзнику «${faction(offer.targetFaction).name}» на этот ход.` : 'Эказ оставили Дюка Видаля у себя.');
          render();
        };
        $('lendEcazVidal').addEventListener('click', () => resolve(true));
        $('keepEcazVidal').addEventListener('click', () => resolve(false));
      }
      return;
    }
    if (state.pendingEcazAmbassador || state.pendingEcazAmbassadorEffect) {
      const pending = state.pendingEcazAmbassador;
      const effect = state.pendingEcazAmbassadorEffect;
      const labels = { ecaz: 'Эказ', atreides: 'Атрейдесы', 'bene-gesserit': 'Бене Гессерит', choam: 'CHOAM', emperor: 'Император', fremen: 'Фримены', harkonnen: 'Харконнены', ixians: 'Иксиане', richese: 'Ричезе', guild: 'Гильдия', tleilaxu: 'Тлейлаксу' };
      if (pending) {
        const ecazMode = pending.tokenFaction === 'ecaz' ? `<label>Эффект<select name="ecazMode"><option value="claim">Эказ получают Дюка Видаля (если доступен)</option><option value="ally">Предложить союз вошедшей фракции</option></select></label>` : '';
        const beneChoice = pending.tokenFaction === 'bene-gesserit' ? `<label>Выбрать эффект посла<select name="effectFaction">${DuneModel.AMBASSADOR_FACTIONS.filter((id) => id !== 'bene-gesserit' && !state.ecazAmbassadorSupply.includes(id)).map((id) => `<option value="${safeText(id)}">${safeText(labels[id])}</option>`).join('')}</select></label>` : '';
        panel.innerHTML = `<form class="phase-action-form" id="ecazAmbassadorTriggerForm"><b>Посол Эказ · ${safeText(SITES.find((site) => site.id === pending.siteId)?.name || pending.siteId)}</b><small class="action-status">${safeText(faction(pending.enteringFaction).name)} вошли в крепость с жетоном посла «${safeText(labels[pending.tokenFaction] || pending.tokenFaction)}». Эказ могут сработать жетоном сейчас или оставить его на месте.</small>${ecazMode}${beneChoice}<button class="context-action" type="submit" name="trigger" value="yes">Сработать послом</button><button class="text-action" type="submit" name="trigger" value="no">Не срабатывать</button></form>`;
        $('ecazAmbassadorTriggerForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const shouldTrigger = event.submitter?.value === 'yes';
          const result = DuneModel.resolveEcazAmbassadorTrigger(state, shouldTrigger, { ecazMode: String(form.get('ecazMode') || ''), effectFaction: String(form.get('effectFaction') || '') });
          if (!result.ok) { showToast(({ effect: 'Выберите доступный эффект посла.', choice: 'Выберите один из эффектов посла.', alliance: 'Союз невозможен: одна из фракций уже состоит в союзе.', unavailable: 'Дюк Видаль недоступен.' })[result.reason] || 'Не удалось разрешить жетон посла.'); return; }
          if (!result.triggered) addLog(`Эказ не стали срабатывать послом «${labels[pending.tokenFaction] || pending.tokenFaction}»; он остаётся в крепости.`);
          else if (!state.pendingEcazAmbassadorEffect && result.allianceOffer) addLog(`Эказ предложили фракции «${faction(result.targetFaction).name}» заключить союз через посла; требуется ответ.`);
          else if (!state.pendingEcazAmbassadorEffect) addLog('Эказ получили Дюка Видаля через посла.');
          else addLog(`Эказ сработали послом «${labels[result.effectFaction] || result.effectFaction}» для фракции «${faction(result.enteringFaction).name}».`);
          render();
        });
        return;
      }
      const beneficiaryOptions = [...new Set([effect.enteringFaction, ...(state.alliances || []).flatMap((alliance) => Array.isArray(alliance) ? alliance : alliance.members || []).filter((id) => id !== 'ecaz' && id !== effect.enteringFaction && DuneModel.allied('ecaz', id, state.alliances))])];
      const beneficiaryField = beneficiaryOptions.length > 1 ? `<label>Получатель эффекта<select name="beneficiaryFaction">${beneficiaryOptions.map((id) => `<option value="${safeText(id)}">${safeText(faction(id).name)}</option>`).join('')}</select></label>` : '';
      const beneficiary = state.players.find((entry) => entry.faction === effect.enteringFaction);
      const effectFaction = effect.effectFaction;
      let body = '<button class="context-action" type="submit">Разрешить эффект</button>';
      if (effectFaction === 'choam' || effectFaction === 'ixians') {
        body = effectFaction === 'choam'
          ? `${(beneficiary?.hand || []).map((card) => `<label class="check-row"><input type="checkbox" name="cardIds" value="${safeText(card.id)}"> Сбросить ${safeText(card.name)}</label>`).join('')}<button class="context-action" type="submit">Сбросить выбранные карты · +3 пряности за карту</button>`
          : `<label>Сбросить карту<select name="cardId">${(beneficiary?.hand || []).map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Сбросить и взять карту</button>`;
      } else if (effectFaction === 'fremen') {
        const sources = SITES.filter((site) => (state.armies[site.id] || []).some((army) => army.faction === effect.enteringFaction && army.count > 0));
        body = `<label>Откуда<select name="from">${sources.map((site) => `<option value="${site.id}">${safeText(site.name)}</option>`).join('')}</select></label><label>Куда<select name="to">${SITES.filter((site) => site.sector !== state.stormSector).map((site) => `<option value="${site.id}">${safeText(site.name)}</option>`).join('')}</select></label><label>Войск<input name="count" type="number" min="1" value="1"></label>${effect.enteringFaction === 'fremen' ? '<label>Федайкинов<input name="fedaykinCount" type="number" min="0" value="0"></label>' : ''}<button class="context-action" type="submit">Переместить группу сил</button>`;
      } else if (effectFaction === 'guild') {
        body = `<label>Область<select name="siteId">${SITES.filter((site) => site.sector !== state.stormSector).map((site) => `<option value="${site.id}">${safeText(site.name)}</option>`).join('')}</select></label><label>Войск<input name="count" type="number" min="0" max="${Math.min(4, beneficiary?.reserve || 0)}" value="${Math.min(4, beneficiary?.reserve || 0)}"></label><button class="context-action" type="submit">Бесплатно высадить до 4 войск</button>`;
      } else if (effectFaction === 'tleilaxu') {
        const deadLeaders = (state.leadersInTanks || []).filter((leader) => leader.faction === effect.enteringFaction);
        body = `<label>Что возродить<select name="kind"><option value="forces">До 4 войск из Баков</option>${deadLeaders.length ? '<option value="leader">Лидера из Баков</option>' : ''}</select></label><label>Лидер<select name="leaderId">${deadLeaders.map((leader) => `<option value="${safeText(leader.leaderId)}">${safeText(leader.name)}</option>`).join('')}</select></label><label>Войск<input name="count" type="number" min="1" max="${Math.min(4, beneficiary?.tanks || 0)}" value="${Math.min(4, beneficiary?.tanks || 0)}"></label><button class="context-action" type="submit">Бесплатно возродить</button>`;
      }
      panel.innerHTML = `<form class="phase-action-form" id="ecazAmbassadorEffectForm"><b>Эффект посла · ${safeText(labels[effect.effectFaction] || effect.effectFaction)}</b><small class="action-status">Выберите получателя, если Эказ состоят с ним в союзе, и разрешите эффект.</small>${beneficiaryField}${body}</form>`;
      $('ecazAmbassadorEffectForm').addEventListener('submit', (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const options = { beneficiaryFaction: String(form.get('beneficiaryFaction') || effect.enteringFaction), cardId: String(form.get('cardId') || ''), cardIds: form.getAll('cardIds').map(String), count: Number(form.get('count')), fedaykinCount: Number(form.get('fedaykinCount')) || 0, from: String(form.get('from') || ''), to: String(form.get('to') || ''), siteId: String(form.get('siteId') || ''), kind: String(form.get('kind') || ''), leaderId: String(form.get('leaderId') || ''), sites: SITES };
        const result = DuneModel.resolveEcazAmbassadorEffect(state, options);
        if (!result.ok) { showToast(({ beneficiary: 'Получателем может быть только вошедшая фракция или союзник Эказ.', card: 'Выберите карту в руке.', 'hand-full': 'Рука заполнена.', spice: 'Недостаточно пряности.', move: 'Проверьте перемещение и правила занятости.', shipment: 'Проверьте запас войск, территорию и бурю.', leader: 'Этого лидера нельзя возродить.', forces: 'Нельзя возродить выбранное количество войск.' })[result.reason] || 'Эффект посла нельзя разрешить.'); return; }
        if (result.hand) showToast(`Открытая рука ${faction(result.beneficiaryFaction).name}: ${result.hand.map((card) => card.name).join(', ') || 'карт нет'}`);
        else if (result.traitor) showToast(`Случайный предатель ${faction(result.beneficiaryFaction).name}: ${result.traitor.name || result.traitor.id}`);
        else addLog(`Эффект посла «${safeText(labels[result.effectFaction] || result.effectFaction)}» разрешён для фракции «${faction(result.beneficiaryFaction).name}».`);
        render();
      });
      return;
    }
    if (state.pendingMoritaniExtortion) {
      const pending = state.pendingMoritaniExtortion;
      const expectedFaction = pending.order[pending.index];
      const expectedPlayer = state.players.find((entry) => entry.faction === expectedFaction);
      panel.innerHTML = `<div class="phase-action-form"><b>Моретани · вымогательство</b><small class="action-status">Моретани собрали отложенную пряность. Сейчас ход фракции ${safeText(faction(expectedFaction).name)} по порядку игроков: можно заплатить Моретани 3 пряности, чтобы жетон Вымогательства не вернулся в запас, или отказаться.</small>${Number(expectedPlayer?.spice) >= 3 ? '<button class="context-action" id="payMoritaniExtortion">Заплатить 3 пряности</button>' : '<small class="action-status">Недостаточно пряности для платежа.</small>'}<button class="text-action" id="passMoritaniExtortion">Отказаться</button></div>`;
      const respond = (pay) => {
        const result = DuneModel.respondMoritaniExtortion(state, expectedFaction, pay);
        if (!result.ok) { showToast(result.reason === 'spice' ? 'Для платежа нужно 3 пряности.' : 'Сейчас ход не этой фракции.'); return; }
        if (result.paid) addLog(`${faction(expectedFaction).name} заплатили Моретани 3 пряности; жетон Вымогательства не возвращается в запас.`);
        else if (result.tokenReturned) addLog('Никто не заплатил Моретани 3 пряности; жетон Вымогательства возвращён в запас.');
        else addLog(`${faction(expectedFaction).name} отказались платить; очередь вымогательства продолжается.`);
        render();
      };
      const pay = $('payMoritaniExtortion');
      if (pay) pay.addEventListener('click', () => respond(true));
      $('passMoritaniExtortion').addEventListener('click', () => respond(false));
      return;
    }
    if (state.moritaniSetupPending) {
      const freeSites = SITES.filter((site) => site.id !== 'polar-sink' && site.id !== 'hidden-mobile-stronghold' && !(state.armies[site.id] || []).some((army) => army.count > 0));
      panel.innerHTML = `<div class="phase-action-form"><b>Начальная расстановка Моретани</b><small class="action-status">Разместите 6 войск в любой незанятой территории после стартовой расстановки остальных фракций. Остальные 14 остаются в резерве.</small><label>Территория<select id="moritaniSetupSite">${freeSites.map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}${site.city ? ' · крепость' : ''}</option>`).join('')}</select></label><button class="context-action" id="placeMoritaniSetup" type="button" ${freeSites.length ? '' : 'disabled'}>Разместить 6 войск</button></div>`;
      $('placeMoritaniSetup').addEventListener('click', () => {
        const siteId = String($('moritaniSetupSite').value || '');
        const result = DuneModel.placeMoritaniStartingForces(state, siteId, SITES);
        if (!result.ok) { showToast('Выберите незанятую территорию для стартовой расстановки Моретани.'); return; }
        addLog(`Моретани разместили 6 стартовых войск в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}»; 14 оставлены в резерве.`);
        render();
      });
      return;
    }
    if (state.pendingMoritaniTerror) {
      const pending = state.pendingMoritaniTerror;
      const siteName = SITES.find((site) => site.id === pending.siteId)?.name || pending.siteId;
      if (pending.stage === 'offer') {
        const intruder = state.players.find((entry) => entry.faction === pending.faction);
        const karama = intruder?.hand?.find((card) => card.type === 'action' && card.id.startsWith('karama'));
        panel.innerHTML = `<div class="phase-action-form"><b>Террор Моретани · ${safeText(siteName)}</b><small class="action-status">${safeText(faction(pending.faction).name)} вошли в область с жетоном ${safeText(pending.type)}. Моретани могут предложить союз до раскрытия жетона; жетон уязвим для Karama.</small><button class="context-action" id="moritaniAcceptTerrorAlliance">Принять союз · вернуть жетон</button><button class="text-action" id="moritaniDeclineTerrorAlliance">Отказаться · раскрыть жетон</button>${karama ? `<button class="text-action" id="moritaniTerrorKarama">Сыграть Karama · предотвратить раскрытие</button>` : ''}</div>`;
        const terrorKaramaButton = $('moritaniTerrorKarama');
        if (terrorKaramaButton) terrorKaramaButton.addEventListener('click', () => {
          const result = DuneModel.resolveMoritaniTerrorKarama(state, karama.id);
          if (!result.ok) { handleChoamKullBlocked({ reason: result.reason }); return; }
          addLog(`${faction(result.faction).name} сыграли Karama: жетон террора в «${siteName}» не раскрыт и может сработать при следующем входе.`);
          render();
        });
        $('moritaniAcceptTerrorAlliance').addEventListener('click', () => {
          const result = DuneModel.resolveMoritaniTerrorOffer(state, true);
          if (!result.ok) return;
          addLog(`Моретани и ${faction(result.faction).name} заключили союз до раскрытия террора; жетон возвращён в запас.`);
          render();
        });
        $('moritaniDeclineTerrorAlliance').addEventListener('click', () => {
          const result = DuneModel.resolveMoritaniTerrorOffer(state, false);
          if (!result.ok) return;
          addLog(`${faction(pending.faction).name} отказались от союза с Моретани; раскрывается жетон ${pending.type}.`);
          render();
        });
      } else {
        const moritani = state.players.find((entry) => entry.faction === 'moritani');
        const labels = { ambush: 'Засада', assassination: 'Убийство', atomics: 'Атомика', extortion: 'Вымогательство', robbery: 'Ограбление', sabotage: 'Саботаж', 'sneak-attack': 'Скрытая атака' };
        const robbery = pending.type === 'robbery' ? `<label>Ограбление<select name="mode"><option value="spice">Украсть половину пряности (округляя вверх)</option><option value="card">Забрать верхнюю карту предательства</option></select></label>` : '';
        const sabotage = pending.type === 'sabotage' && moritani?.hand?.length ? `<label>Передать карту (необязательно)<select name="giveCardId"><option value="">Не передавать</option>${moritani.hand.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('')}</select></label>` : '';
        const discard = pending.type === 'robbery' && moritani?.hand?.length >= DuneModel.handLimitFor(state, moritani) ? `<label>Сбросить при превышении лимита<select name="discardCardId">${moritani.hand.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('')}</select></label>` : '';
        panel.innerHTML = `<form class="phase-action-form" id="moritaniTerrorResolveForm"><b>Раскрыт жетон «${safeText(labels[pending.type] || pending.type)}» · ${safeText(siteName)}</b><small class="action-status">Разрешите эффект. Результат применяется к вошедшей фракции и затем жетон удаляется из игры.</small>${robbery}${sabotage}${discard}<button class="context-action" type="submit">Разрешить террор</button></form>`;
        $('moritaniTerrorResolveForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const result = DuneModel.resolveMoritaniTerror(state, { mode: String(form.get('mode') || ''), giveCardId: String(form.get('giveCardId') || ''), discardCardId: String(form.get('discardCardId') || ''), sites: SITES });
          if (!result.ok) { showToast('Не удалось разрешить жетон террора.'); return; }
          for (const message of result.events) addLog(message);
          render();
        });
      }
      return;
    }
    if (state.phase === 0) {
      const stormPreview = DuneModel.previewStormMovement(state);
      const predictionFormHtml = active.faction === 'bene-gesserit' && state.round === 1 && !active.prediction
        ? `<form class="phase-action-form" id="predictionForm"><b>Тайное предсказание Бене Гессерит</b><small class="action-status">Выберите другую фракцию и раунд 1–10. Если она победит обычным способом в указанном раунде, Бене Гессерит победят в одиночку.</small><label>Предсказанная фракция<select name="faction">${state.players.filter((entry) => entry.faction !== 'bene-gesserit').map((entry) => `<option value="${safeText(entry.faction)}">${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><label>Раунд<input name="round" type="number" min="1" max="10" value="5" required></label><button class="context-action" type="submit">Запечатать предсказание</button></form>` : '';
      const weather = (active.hand || []).find((card) => card.type === 'action' && card.id.startsWith('weather-control'));
      const atomics = (active.hand || []).find((card) => card.type === 'action' && card.id.startsWith('family-atomics'));
      const previewText = `<div class="auction-summary">Ход бури на этот раунд: ${stormPreview.dice ? `${stormPreview.dice.join(' + ')} = ` : ''}${stormPreview.movement} секторов${stormPreview.kind === 'weather-control' ? ' (Weather Control)' : ''}. Буря ещё не перемещена.</div>`
        + (stormPreview.card ? `<div class="auction-summary">Карта бури: <b>${safeText(stormPreview.card.name)}</b>${stormPreview.card.note ? ` · ${safeText(stormPreview.card.note)}` : ''}. В колоде ${state.stormDeck.length}, в сбросе ${state.stormDiscard.length}.</div>` : '')
        + (state.stormDeckMode && stormPreview.card?.wheel ? `<form class="phase-action-form" id="stormWheelForm"><b>Колесо бури</b><small class="action-status">Две последние фракции порядка бури скрыто выбирают 1–3; сумма задаёт ход.</small>${[0, 1].map((slot) => { const index = DuneModel.stormOrderIndices(state).slice(-2)[slot]; const entry = Number.isInteger(index) ? state.players[index] : null; return `<label>${entry ? safeText(faction(entry.faction).name) : `Ставка ${slot + 1}`}<input name="dial${slot}" type="number" min="1" max="3" value="${state.stormWheelDials?.[slot] || 1}" required></label>`; }).join('')}<button class="context-action" type="submit">Применить колесо бури</button></form>` : '');
      const weatherFormHtml = weather ? `<form class="phase-action-form" id="weatherControlForm"><b>Weather Control</b><small class="action-status">До перемещения бури задайте её ход от 0 до 10 секторов. В первом раунде карта недоступна.</small><label>Перемещение<input name="movement" type="number" min="0" max="10" value="${stormPreview.movement}" required></label><button class="context-action" type="submit" ${state.round <= 1 ? 'disabled' : ''}>Сыграть Weather Control</button></form>` : '';
      const atomicsFormHtml = atomics && state.round > 1 && !state.shieldWallDestroyed
        ? `<div class="phase-action-form"><b>Family Atomics</b><small class="action-status">Сыграйте до движения бури, если ваши войска стоят у Shield Wall. Все силы в Shield Wall будут уничтожены; далее буря действует на Арракин, Кархаг и Имперский бассейн.</small><button class="context-action" id="playFamilyAtomics" type="button">Сыграть Family Atomics</button></div>` : '';
      const ixians = state.players.find((entry) => entry.faction === 'ixians');
      const mobileArmy = (state.armies['hidden-mobile-stronghold'] || []).find((army) => army.faction === 'ixians' && army.count > 0);
      const mobileChoices = SITES.filter((site) => site.id !== 'hidden-mobile-stronghold');
      const ixianStrongholdMoveHtml = ixians && mobileArmy && state.hiddenMobileStrongholdSiteId && state.round >= 2 && state.ixianStrongholdMovedRound !== state.round
        ? `<form class="phase-action-form" id="ixianStrongholdMoveForm"><b>Иксиане · скрытая крепость</b><small class="action-status">До раскрытия хода бури переместите крепость на 1–3 соседние территории без повторов. В каждой территории с пряностью соберите до 2 за силу в крепости.</small><label>Шаг 1<select name="step1" required><option value="">Остановиться</option>${mobileChoices.map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label><label>Шаг 2 · необязательно<select name="step2"><option value="">Не идти дальше</option>${mobileChoices.map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label><label>Шаг 3 · необязательно<select name="step3"><option value="">Не идти дальше</option>${mobileChoices.map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Переместить крепость</button></form>` : '';
      // Ecological station owner (no rule assigns it automatically in the base game, so the
      // table pins the owner here) and the Wind Pass / discovery-weather storm shift.
      const ecoStationFormHtml = `<form class="phase-action-form" id="ecoStationOwnerForm"><b>Экологическая станция</b><small class="action-status">Отметьте, кто владеет станцией: при карте «Буря стоит» он сможет сдвинуть бурю на один сектор.</small><label>Владелец<select name="faction"><option value="">Нет владельца</option>${state.players.map((entry) => `<option value="${safeText(entry.faction)}"${state.ecologicalStationFaction === entry.faction ? ' selected' : ''}>${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Сохранить владельца</button></form>`;
      const weatherLocation = (state.discoveryOnMap || []).find((entry) => entry.revealed && entry.token.id === 'discovery-weather'
        && (state.armies[entry.siteId] || []).some((army) => army.faction === active.faction && army.count > 0));
      const stormAdjustFormHtml = weatherLocation ? `<form class="phase-action-form" id="stormAdjustForm"><b>Ветровой проход</b><small class="action-status">Открытая локация «Ветровой проход» с вашими силами может сдвинуть бурю на один сектор вперёд или назад в этом раунде.</small><label>Сдвиг<select name="adjust"><option value="0"${(state.discoveryStormAdjust || 0) === 0 ? ' selected' : ''}>Без сдвига</option><option value="1"${state.discoveryStormAdjust === 1 ? ' selected' : ''}>На 1 вперёд</option><option value="-1"${state.discoveryStormAdjust === -1 ? ' selected' : ''}>На 1 назад</option></select></label><button class="context-action" type="submit">Применить сдвиг бури</button></form>` : '';
      panel.innerHTML = `${predictionFormHtml}${previewText}${weatherFormHtml}${ecoStationFormHtml}${stormAdjustFormHtml}${atomicsFormHtml}${ixianStrongholdMoveHtml}${state.shieldWallDestroyed ? '<div class="auction-summary">Shield Wall разрушена: буря затрагивает Арракин, Кархаг и Имперский бассейн.</div>' : ''}`;
      const ecoStationOwnerForm = $('ecoStationOwnerForm');
      if (ecoStationOwnerForm) ecoStationOwnerForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const owner = String(new FormData(ecoStationOwnerForm).get('faction') || '') || null;
        const result = DuneModel.setEcologicalStation(state, owner);
        if (!result.ok) { showToast('Не удалось сохранить владельца станции.'); return; }
        addLog(owner ? `Экологическая станция закреплена за «${faction(owner).name}».` : 'Экологическая станция осталась без владельца.');
        render();
      });
      const stormAdjustForm = $('stormAdjustForm');
      if (stormAdjustForm) stormAdjustForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const adjust = Number(new FormData(stormAdjustForm).get('adjust'));
        const result = DuneModel.setDiscoveryStormAdjust(state, active.faction, adjust);
        if (!result.ok) { showToast('Сдвиг бури доступен только в области «Ветровой проход» с вашими силами.'); return; }
        addLog(result.adjust ? `«${faction(active.faction).name}» используют Ветровой проход: буря сдвинется на ${result.adjust > 0 ? '+1' : '-1'}.` : 'Сдвиг бури отменён.');
        render();
      });
      const ixianStrongholdMoveForm = $('ixianStrongholdMoveForm');
      if (ixianStrongholdMoveForm) ixianStrongholdMoveForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const form = new FormData(ixianStrongholdMoveForm);
        const selected = [form.get('step1'), form.get('step2'), form.get('step3')].map((value) => String(value || ''));
        const gap = selected.findIndex((value) => !value);
        if (gap === 0 || gap > 0 && selected.slice(gap + 1).some(Boolean)) { showToast('Укажите последовательные шаги без пропусков.'); return; }
        const path = selected.slice(0, gap < 0 ? selected.length : gap);
        const result = DuneModel.moveIxianHiddenStronghold(state, path, SITES);
        if (!result.ok) { showToast(result.reason === 'path' ? 'Маршрут должен проходить по соседним территориям без повторов.' : result.reason === 'used' ? 'Скрытая крепость уже перемещалась в этом раунде.' : 'Скрытую крепость сейчас нельзя переместить.'); return; }
        syncHiddenMobileStrongholdSite();
        addLog(`Иксиане переместили скрытую крепость в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}»${result.spiceCollected ? ` и собрали ${result.spiceCollected} пряности.` : '.'}`);
        render();
      });
      const predictionForm = $('predictionForm');
      if (predictionForm) predictionForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const values = new FormData(predictionForm);
        const result = DuneModel.setBeneGesseritPrediction(state, String(values.get('faction')), Number(values.get('round')));
        if (!result.ok) { showToast('Не удалось запечатать это предсказание.'); return; }
        addLog('Бене Гессерит тайно запечатали предсказание.');
        render();
      });
      const stationHolder = state.ecologicalStationFaction
        ? state.players.find((entry) => entry.faction === state.ecologicalStationFaction) : null;
      if (stationHolder && state.stormDeckMode && state.stormPauseThisRound && state.ecologicalStationUsedRound !== state.round) {
        const html = `<form class="phase-action-form" id="ecoStationForm"><b>Экологическая станция · ${safeText(faction(stationHolder.faction).name)}</b><small class="action-status">Карта «Буря стоит» позволяет сдвинуть бурю на 1 сектор вперёд или назад.</small><label>Направление<select name="direction"><option value="1">Вперёд, по часовой</option><option value="-1">Назад, против часовой</option></select></label><button class="context-action" type="submit">Сдвинуть бурю</button></form>`;
        panel.innerHTML = html + panel.innerHTML;
        const form = $('ecoStationForm');
        if (form) form.addEventListener('submit', (event) => {
          event.preventDefault();
          const direction = Number(new FormData(form).get('direction'));
          const result = DuneModel.useEcologicalStation(state, stationHolder.faction, direction);
          if (!result.ok) { showToast('Станция уже использована или буря не стоит.'); return; }
          addLog(`Экологическая станция сдвинула бурю в сектор ${result.sector + 1}.`);
          render();
        });
      }
      const stormWheelForm = $('stormWheelForm');
      if (stormWheelForm) stormWheelForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const data = new FormData(stormWheelForm);
        const dials = [Number(data.get('dial0')) || 1, Number(data.get('dial1')) || 1];
        state.stormWheelDials = dials;
        state.stormMovementPreview = null;
        const preview = DuneModel.previewStormMovement(state);
        addLog(`Колесо бури: ${dials[0]} + ${dials[1]} = ${preview.movement} секторов.`);
        render();
      });
      const weatherForm = $('weatherControlForm');
      if (weatherForm) weatherForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const movement = Number(new FormData(weatherForm).get('movement'));
        const result = DuneModel.playWeatherControl(state, active.faction, weather.id, movement);
        if (!result.ok) { showToast(({ phase: 'Weather Control нельзя сыграть в первом раунде или вне фазы бури.', card: 'Карта Weather Control отсутствует в руке.', movement: 'Укажите от 0 до 10 секторов.' })[result.reason] || 'Карта не сыграна.'); return; }
        addLog(`${faction(active.faction).name}: сыграна Weather Control, буря пройдёт ${result.movement} секторов.`);
        render();
      });
      const atomicsButton = $('playFamilyAtomics');
      if (atomicsButton) atomicsButton.addEventListener('click', () => {
        const result = DuneModel.playFamilyAtomics(state, active.faction, atomics.id, SITES);
        if (!result.ok) { showToast(result.reason === 'position' ? 'Family Atomics требует силы у Shield Wall без разделяющей сектор бури.' : 'Карту нельзя сыграть сейчас.'); return; }
        for (const force of result.destroyed) addLog(`Family Atomics: уничтожено ${force.count} войск фракции «${faction(force.faction).name}» у Shield Wall.`);
        addLog('Family Atomics разрушила Shield Wall. Теперь буря затрагивает Арракин, Кархаг и Имперский бассейн.');
        render();
      });
      return;
    }
    if (state.phase === 1) {
      if (state.pendingGreatMakerVote) {
        const pendingVote = state.pendingGreatMakerVote;
        const voterFaction = pendingVote.voters[pendingVote.index];
        const voteName = voterFaction ? faction(voterFaction).name : 'Неизвестная фракция';
        panel.innerHTML = `<div class="action-player-title">Great Maker · голосование о Nexus</div><div class="auction-summary">В порядке бури каждая фракция голосует, произойдёт ли Nexus. Для Nexus нужно большинство голосов «за»; при равенстве он не открывается. Решение о поездке на черве Фримены смогут использовать на фазе движения.</div><form class="phase-action-form" id="greatMakerVoteForm"><b>Голос фракции «${safeText(voteName)}»</b><label>Открыть Nexus?<select name="vote"><option value="yes">За</option><option value="no">Против</option></select></label><button class="context-action" type="submit">Подать голос</button></form>`;
        $('greatMakerVoteForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const vote = new FormData(event.currentTarget).get('vote') === 'yes';
          const result = DuneModel.submitGreatMakerVote(state, voterFaction, vote);
          if (!result.ok) { showToast('Сейчас голосует другая фракция.'); return; }
          if (result.waiting) {
            addLog(`Голос фракции «${faction(voterFaction).name}» принят. Передайте устройство следующей фракции.`);
          } else {
            addLog(`Голосование Great Maker завершено: ${result.yesVotes} за, ${result.noVotes} против. ${result.nexus ? 'Nexus открыт.' : 'Nexus не открылся.'}`);
            if (result.nexus) showToast('Большинство голосов открыло Nexus');
          }
          render();
        });
        return;
      }
      const nexusOpen = state.spiceBlowResolved && state.nexusRound === state.round && state.nexusWindowOpen !== false;
      const fremenPresent = state.players.some((entry) => entry.faction === 'fremen');
      const forecastText = state.stormForecast
        ? (Array.isArray(state.stormForecast.dice)
          ? `${state.stormForecast.dice.join(' + ')} = ${state.stormForecast.movement} секторов; сектор остановки ${Number(state.stormForecast.sector || 0) + 1}`
          : `карта «${state.stormForecast.name || 'буря'}»; сектор остановки ${Number(state.stormForecast.sector || 0) + 1}`)
        : null;
      const forecast = fremenPresent && forecastText
        ? `<div class="auction-summary">Прогноз бури по Storm Insight: ${forecastText}.</div>` : '';
      const sandSites = SITES.filter((site) => site.terrain === 'sand');
      const callSandworms = fremenPresent && (!state.spiceBlowResolved || state.advancedSpiceBlows && state.advancedSpiceBlowCount === 1)
        ? `<form class="phase-action-form" id="fremenWormForm"><b>Call Sandworms</b><small class="action-status">Выберите территорию для каждого последующего червя, если он появится в этом Nexus. Выбранная цель действует на все последующие карты червя этого раунда; сами черви приходят в конце Nexus, поэтому союз, заключённый в Nexus, уже защищает союзника.</small><label>Цель<select name="target"><option value="">Не использовать</option>${sandSites.map((site) => `<option value="${site.id}"${state.fremenWormTarget === site.id ? ' selected' : ''}>${safeText(site.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Задать цель для червя</button></form>` : '';
      const fremenPermissionForms = fremenPresent && nexusOpen ? state.alliances.flatMap((alliance) => {
        const members = Array.isArray(alliance) ? alliance : alliance.members;
        if (!Array.isArray(members) || !members.includes('fremen')) return [];
        return members.filter((id) => id !== 'fremen' && state.players.some((entry) => entry.faction === id)).map((id) => `<form class="phase-action-form" data-fremen-permissions="${safeText(id)}"><b>Права союзника: ${safeText(faction(id).name)}</b>${[['wormProtection', 'Защита от червей'], ['wormRide', 'Поездка на черве'], ['freeRevival', 'До 3 бесплатных возрождений']].map(([key, label]) => `<label class="check-row"><input type="checkbox" name="${key}"${DuneModel.fremenAlliancePermits(id, key, state.alliances) ? ' checked' : ''}> ${label}</label>`).join('')}<button class="context-action" type="submit">Сохранить права</button></form>`);
      }) : '';
      const blessMakerCard = active.faction === 'fremen' && !active.blessMakerUsed && nexusOpen
        ? (active.hand || []).find((card) => card.type === 'action' && card.id.startsWith('karama')) : null;
      const blessMakerForm = blessMakerCard
        ? `<form class="phase-action-form" id="blessMakerForm"><b>Karama · Bless the Maker</b><small class="action-status">Один раз за игру вызовите Шай-Хулуда в любую песчаную область во время Nexus.</small><label>Территория<select name="site">${sandSites.map((site) => `<option value="${site.id}">${safeText(site.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Вызвать Шай-Хулуда</button></form>` : '';
      // Treachery expansion: Thumper (before the reveal) and Harvester (after a blow).
      const spiceBlowExtras = [];
      if (active.hand?.some((card) => card.id === 'thumper') && !state.spiceBlowResolved) {
        spiceBlowExtras.push(`<form class="phase-action-form" id="thumperForm"><b>Трампетер</b><small class="action-status">Вместо открытия карты пряности вызовите Шай-Хулуда: червь поглотит пряность и силы в последней области вспышки, затем откроется Nexus.</small><button class="context-action" type="submit">Сыграть Трампетер</button></form>`);
      }
      if (active.hand?.some((card) => card.id === 'harvester') && state.lastSpiceSite && state.harvesterPlayedRound !== state.round) {
        spiceBlowExtras.push(`<form class="phase-action-form" id="harvesterForm"><b>Комбайн</b><small class="action-status">Удвойте пряность вспышки в «${safeText(SITES.find((site) => site.id === state.lastSpiceSite)?.name || state.lastSpiceSite)}» из банка.</small><button class="context-action" type="submit">Сыграть Комбайн</button></form>`);
      }
      const nexusAllianceForm = nexusOpen
        ? `<form class="phase-action-form" id="nexusAllianceForm"><b>Альянсы Nexus</b><small class="action-status">На этом локальном столе отметьте достигнутые договорённости. У фракции может быть только один союзник; сначала разорвите старый союз.</small><label>Фракция<select name="faction">${state.players.map((entry, index) => `<option value="${entry.faction}"${entry.faction === active.faction ? ' selected' : ''}>${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><label>Союзник<select name="ally"><option value="">Разорвать союз выбранной фракции</option>${state.players.map((entry) => `<option value="${entry.faction}">${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Записать договорённость</button>${state.alliances.length ? `<small class="action-status">Сейчас: ${state.alliances.map((alliance) => (Array.isArray(alliance) ? alliance : alliance.members || []).map((id) => safeText(faction(id).name)).join(' + ')).join(' · ')}</small>` : ''}</form>` : '';
      panel.innerHTML = `${forecast}${spiceBlowExtras.join('')}${callSandworms}${blessMakerForm}${nexusAllianceForm}${fremenPermissionForms}`;
      const thumperForm = $('thumperForm');
      if (thumperForm) thumperForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const result = DuneModel.playThumper(state, active.faction);
        if (!result.ok) { showToast('Трампетер нельзя сыграть сейчас.'); return; }
        addLog(`«${faction(active.faction).name}» сыграли Трампетер: ${result.worms ? `Шай-Хулуд поглотил ${result.worms.spice} пряности и ${result.worms.forces} сил в «${SITES.find((site) => site.id === result.worms.siteId)?.name || result.worms.siteId}».` : 'вызван Шай-Хулуд.'} Открыт Nexus.`);
        render();
      });
      const harvesterForm = $('harvesterForm');
      if (harvesterForm) harvesterForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const result = DuneModel.playHarvester(state, active.faction);
        if (!result.ok) { showToast('Комбайн нельзя сыграть сейчас.'); return; }
        addLog(`Комбайн «${faction(active.faction).name}»: вспышка удвоена, добавлено ${result.added} пряности (всего ${result.total}).`);
        render();
      });
      const blessForm = $('blessMakerForm');
      if (blessForm) blessForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const siteId = String(new FormData(blessForm).get('site'));
        const result = DuneModel.playFremenBlessMaker(state, blessMakerCard.id, siteId, SITES);
        if (handleChoamKullBlocked(result)) return;
        if (!result.ok) { showToast(result.reason === 'used' ? 'Bless the Maker уже использована в этой партии.' : 'Не удалось призвать червя в эту область.'); return; }
        addLog(`Фримены сыграли Bless the Maker: Шай-Хулуд появится в «${SITES.find((site) => site.id === siteId).name}» в конце Nexus.`);
        render();
      });
      const wormForm = $('fremenWormForm');
      if (wormForm) wormForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const target = new FormData(wormForm).get('target');
        const result = DuneModel.setFremenWormTarget(state, target, SITES);
        if (!result.ok) { showToast('Цель червя должна быть песчаной территорией.'); return; }
        addLog(result.siteId ? `Фримены направят последующих червей в «${SITES.find((site) => site.id === result.siteId).name}».` : 'Фримены отменили выбор цели для последующих червей.');
        render();
      });
      panel.querySelectorAll('[data-fremen-permissions]').forEach((form) => form.addEventListener('submit', (event) => {
        event.preventDefault();
        const ally = form.dataset.fremenPermissions;
        const data = new FormData(form);
        for (const benefit of ['wormProtection', 'wormRide', 'freeRevival']) {
          const result = DuneModel.setFremenAlliancePermission(state, ally, benefit, data.get(benefit) === 'on');
          if (!result.ok) { showToast('Не удалось изменить права союзника Фрименов.'); return; }
        }
        addLog(`Фримены обновили разрешённые преимущества для союзника «${faction(ally).name}».`);
        render();
      }));
      const allianceForm = $('nexusAllianceForm');
      if (allianceForm) {
        const factionSelect = allianceForm.elements.namedItem('faction');
        const allySelect = allianceForm.elements.namedItem('ally');
        const preventSelfAlliance = () => [...allySelect.options].forEach((option) => { option.disabled = option.value === factionSelect.value; });
        factionSelect.addEventListener('change', preventSelfAlliance);
        preventSelfAlliance();
        allianceForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const data = new FormData(allianceForm);
          const factionId = data.get('faction');
          const ally = data.get('ally');
          const result = DuneModel.setAlliance(state, factionId, ally || null);
          if (!result.ok) {
            showToast(({ nexus: 'Альянсы доступны только пока открыт Nexus.', faction: 'Выберите разные фракции из текущей партии.', 'not-allied': 'У выбранной фракции сейчас нет альянса.', 'already-allied': 'Сначала разорвите текущий альянс выбранной фракции.', limit: 'Одновременно разрешено не более двух альянсов.' })[result.reason] || 'Не удалось изменить альянс.');
            return;
          }
          if (result.unchanged) addLog(`Альянс фракций «${faction(factionId).name}» и «${faction(ally).name}» остаётся без изменений.`);
          else if (result.broken) addLog(`Альянс разорван: ${result.broken.map((id) => faction(id).name).join(' и ')}.`);
          else addLog(`Заключён альянс: ${result.factions.map((id) => faction(id).name).join(' и ')}.`);
          render();
        });
      }
      return;
    }
    if (state.phase === 3) {
      const auction = state.auction || DuneModel.beginAuction(state);
      if (auction.karamaWindow) {
        const responderIndex = auction.karamaResponders[auction.karamaResponseIndex];
        const responder = state.players[responderIndex];
        const cancelCard = (responder?.hand || []).find((card) => (card.type === 'action' && card.id.startsWith('karama')) || (responder.faction === 'bene-gesserit' && card.type === 'worthless'));
        panel.innerHTML = `<div class="action-player-title">Закрытый ответ · ${safeText(faction(responder.faction).name)}</div><div class="auction-summary">Перед началом аукциона можно разыграть Karama, чтобы отменить Market Manipulation Иксиан и заблокировать их Technology на этот раунд.</div>${cancelCard ? `<button class="context-action" type="button" id="cancelIxianAdvantages">${responder.faction === 'bene-gesserit' && cancelCard.type === 'worthless' ? 'Трансмутировать карту и отменить' : 'Сыграть Karama и отменить'} способности Иксиан</button>` : ''}<button class="text-action" type="button" id="passIxianKarama">${cancelCard ? 'Не играть Karama' : 'Продолжить'}</button>`;
        const resolveWindow = (cardId = null) => {
          const result = DuneModel.resolveIxianKaramaWindow(state, responderIndex, cardId);
          if (handleChoamKullBlocked(result)) return;
          if (!result.ok) { showToast('Окно ответа Karama уже закрыто.'); return; }
          if (result.cancelled) addLog(`${faction(result.player).name} отменили способности Иксиан перед торгами картами.`);
          if (result.nextPlayer) state.active = state.players.findIndex((entry) => entry.faction === result.nextPlayer);
          else if (!auction.marketManipulationPending && auction.currentPlayer !== null) state.active = auction.currentPlayer;
          render();
        };
        const cancelButton = $('cancelIxianAdvantages');
        if (cancelButton) cancelButton.addEventListener('click', () => resolveWindow(cancelCard.id));
        $('passIxianKarama').addEventListener('click', () => resolveWindow());
        return;
      }
      if (auction.marketManipulationPending) {
        const cardOptions = auction.offers.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(card.type)}</option>`).join('');
        panel.innerHTML = `<div class="action-player-title">Закрытая информация · Иксиане</div><div class="auction-summary">Иксиане просмотрели ${auction.offers.length} карт для ${auction.playersToBid} возможных лотов. Выберите одну карту, которую вернуть в колоду; остальные будут перемешаны и выставлены на торги.</div><form class="phase-action-form" id="ixianMarketForm"><label>Вернуть в колоду<select name="returnCardId">${cardOptions}</select></label><button class="context-action" type="submit">Перемешать рынок и начать торги</button></form>`;
        $('ixianMarketForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const returnCardId = String(new FormData(event.currentTarget).get('returnCardId'));
          const result = DuneModel.chooseIxianMarketCard(state, returnCardId);
          if (!result.ok) { showToast('Не удалось обновить рынок карт.'); return; }
          addLog('Иксиане использовали Market Manipulation перед торгами.');
          render();
        });
        return;
      }
      if (auction.completed || auction.currentPlayer === null) {
        panel.innerHTML = '<div class="action-status">Все торги завершены. Можно перейти к возрождению.</div>';
        return;
      }
      // Richese trade privileges (CHOAM & Richese): shown above the normal bidding
      // strip so ordinary bidding stays available. Silent auctions take over the
      // panel because no faction is on turn.
      const richesePanel = () => {
        const richese = state.players.find((entry) => entry.faction === 'richese');
        if (!richese || auction.richeseUiSkipped) return '';
        const isFirstCard = auction.cardIndex === 0;
        const canLiquidate = isFirstCard && !auction.richeseLiquidationDone
          && (richese.liquidationCache || []).length > 0
          && state.richeseLiquidationBlockedRound !== state.round;
        const canBlackMarket = !isFirstCard && auction.highestBidder === null
          && auction.richeseBlackMarketRound !== state.round
          && state.richeseBlackMarketBlockedRound !== state.round;
        const hiddenCard = auction.richeseBlackMarketCard;
        const cards = (richese.hand || []).map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(card.type)}</option>`).join('');
        const methodOptions = [['', 'Обычный аукцион'], ['once-around', 'Once Around'], ['silent', 'Silent']]
          .map(([value, label]) => `<option value="${value}"${(auction.auctionMethod || '') === value ? ' selected' : ''}>${label}</option>`).join('');
        const forms = [];
        if (canLiquidate) forms.push('<button class="context-action" type="button" id="richeseLiquidate">Liquidate · выставить карту из тайника</button>');
        if (hiddenCard) forms.push(`<div class="selection-note">Black Market: скрытая карта «${safeText(hiddenCard.name)}» добавлена к текущему лоту; победитель получит обе карты.</div>`);
        else if (canBlackMarket && cards) forms.push(`<form class="phase-action-form" id="richeseBlackMarketForm"><label>Black Market · карта из руки<select name="cardId">${cards}</select></label><button class="context-action" type="submit">Добавить скрытую карту к лоту</button></form>`);
        forms.push(`<form class="phase-action-form" id="richeseMethodForm"><label>Метод торгов<select name="method">${methodOptions}</select></label><label>Направление Once Around<select name="direction"><option value="counter-clockwise">Против часовой</option><option value="clockwise">По часовой</option></select></label><button class="context-action" type="submit">Применить метод</button></form>`);
        return `<div class="richese-strip"><div class="auction-summary"><b>Ричез · торговые привилегии</b> · ${(richese.liquidationCache || []).length} карт в тайнике</div>${forms.join('')}<button class="text-action" type="button" id="richeseSkipUi">Скрыть панель Ричез</button></div>`;
      };
      const bindRichesePanel = () => {
        const liquidate = $('richeseLiquidate');
        if (liquidate) liquidate.addEventListener('click', () => {
          const result = DuneModel.richeseBeginLiquidation(state);
          if (!result.ok) { showToast('Liquidation сейчас недоступна.'); return; }
          addLog(`Ричез выставили карту тайника: ${result.card.name}.`);
          render();
        });
        const blackMarketForm = $('richeseBlackMarketForm');
        if (blackMarketForm) blackMarketForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const cardId = String(new FormData(event.currentTarget).get('cardId'));
          const result = DuneModel.richeseOfferBlackMarket(state, cardId);
          if (!result.ok) { showToast('Black Market сейчас недоступна.'); return; }
          addLog('Ричез добавили скрытую карту к текущему лоту (Black Market).');
          render();
        });
        const methodForm = $('richeseMethodForm');
        if (methodForm) methodForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const method = String(data.get('method') || '');
          const direction = String(data.get('direction') || 'counter-clockwise');
          const result = DuneModel.setAuctionMethod(state, method || null, direction);
          if (!result.ok) { showToast('Не удалось сменить метод торгов.'); return; }
          addLog(method ? `Метод торгов: ${method === 'silent' ? 'Silent Auction' : 'Once Around'}.` : 'Возвращён обычный аукцион.');
          render();
        });
        const skip = $('richeseSkipUi');
        if (skip) skip.addEventListener('click', () => { auction.richeseUiSkipped = true; render(); });
      };
      const richeseSilentPanel = () => {
        const richese = state.players.find((entry) => entry.faction === 'richese');
        if (!richese || auction.auctionMethod !== 'silent') return null;
        const rows = state.players.map((entry) => `<label>${safeText(faction(entry.faction).name)}<input name="bid_${safeText(entry.faction)}" type="number" min="0" max="${Number(entry.spice) || 0}" value="0"></label>`).join('');
        return `<div class="auction-summary">Silent Auction: каждая фракция тайно вносит ставку; забирает карту высшая, при равенстве — по порядку бури.</div><form class="phase-action-form" id="richSilentForm">${rows}<button class="context-action" type="submit">Раскрыть ставки</button><button class="text-action" type="button" id="richSilentCancel">Вернуться к обычному аукциону</button></form>`;
      };
      const bindSilentPanel = () => {
        const silentForm = $('richSilentForm');
        if (silentForm) silentForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const bids = {};
          for (const entry of state.players) bids[entry.faction] = Number(data.get(`bid_${entry.faction}`)) || 0;
          const result = DuneModel.resolveSilentAuction(state, bids);
          if (!result.ok) { showToast('Не удалось провести Silent Auction.'); return; }
          addLog(result.winner ? `Silent Auction: ${faction(result.winner).name} забирает карту за ${result.bid} пряности.` : 'Silent Auction: карта не продана.');
          render();
        });
        const cancel = $('richSilentCancel');
        if (cancel) cancel.addEventListener('click', () => {
          DuneModel.setAuctionMethod(state, null);
          addLog('Возвращён обычный аукцион.');
          render();
        });
      };
      const silentPanel = richeseSilentPanel();
      if (silentPanel) {
        panel.innerHTML = `<div class="action-player-title">Аукцион: тихие ставки</div>${silentPanel}`;
        bindSilentPanel();
        return;
      }
      const richeseHtml = richesePanel();
      const atreidesIndex = state.players.findIndex((entry) => entry.faction === 'atreides');
      if (auction.highestBidder === null && atreidesIndex >= 0 && !auction.atreidesLookedAtCurrentCard) {
        panel.innerHTML = `${richeseHtml}<div class="action-player-title">Закрытая информация · только Атрейдесы</div><div class="auction-summary">Перед торгами Атрейдесы могут тайно посмотреть карту. Передайте устройство игроку Атрейдесов; после просмотра начнётся обычный аукцион.</div><button class="context-action" type="button" id="atreidesBiddingInsight">Посмотреть карту до торгов</button>`;
        bindRichesePanel();
        $('atreidesBiddingInsight').addEventListener('click', () => {
          const result = DuneModel.peekAuctionCard(state, 'atreides');
          if (!result.ok) { showToast('Сейчас нет карты для просмотра.'); return; }
          auction.atreidesLookedAtCurrentCard = true;
          state.active = auction.currentPlayer;
          persist();
          showToast(`Только Атрейдесы: ${result.card.name} (${result.card.type}).`);
          render();
        });
        return;
      }
      const ixians = state.players.find((entry) => entry.faction === 'ixians');
      if (auction.technologyWindow && ixians) {
        const cardOptions = (ixians.hand || []).map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(card.type)}</option>`).join('');
        panel.innerHTML = `<div class="action-player-title">Закрытая информация · Иксиане</div><div class="auction-summary">Перед началом торгов Иксиане могут заменить выставляемую карту «${safeText(auction.card.name)}» одной картой из своей руки. Взамен заберите карту с рынка. Способность действует один раз за раунд.</div>${cardOptions ? `<form class="phase-action-form" id="ixianTechnologyForm"><label>Карта из руки<select name="cardId">${cardOptions}</select></label><button class="context-action" type="submit">Обменять карты</button></form>` : '<div class="selection-note">В руке Иксиан нет карт для обмена.</div>'}<button class="text-action" type="button" id="skipIxianTechnology">Продолжить без обмена</button>`;
        const technologyForm = $('ixianTechnologyForm');
        if (technologyForm) technologyForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const cardId = String(new FormData(technologyForm).get('cardId'));
          const result = DuneModel.useIxianTechnology(state, cardId);
          if (!result.ok) { showToast('Не удалось применить Technology.'); return; }
          addLog('Иксиане обменяли карту из руки на карту торгового рынка.');
          state.active = auction.currentPlayer;
          render();
        });
        $('skipIxianTechnology').addEventListener('click', () => {
          const result = DuneModel.useIxianTechnology(state);
          if (!result.ok) { showToast('Окно Technology недоступно.'); return; }
          state.active = auction.currentPlayer;
          render();
        });
        return;
      }
      const bidder = state.players[auction.currentPlayer];
      const minBid = auction.highestBid + 1;
      const solarisCard = (bidder.hand || []).find((card) => (card.type === 'action' && card.id.startsWith('solaris')) || (bidder.faction === 'bene-gesserit' && card.type === 'worthless'));
      const solarisButton = solarisCard && auction.highestBidder === null ? `<button class="context-action" type="button" id="playSolarisBid">${bidder.faction === 'bene-gesserit' && solarisCard.type === 'worthless' ? 'Трансмутировать бесполезную карту' : 'Solaris'} · получить карту бесплатно</button>` : '';
      panel.innerHTML = `${richeseHtml}<div class="action-player-title">Аукцион: <b>${safeText(faction(bidder.faction).name)} · карта ${auction.cardIndex + 1} из ${auction.offers.length}</b></div><div class="auction-summary">${auction.highestBidder === null ? 'Ставок ещё нет' : `Текущая ставка: ${auction.highestBid} пряности`}${auction.highestBidder === auction.currentPlayer ? ' · вы лидируете' : ''}</div>${solarisButton}<form class="phase-action-form" id="bidForm"><b>Сделайте новую ставку</b><label>Пряность<input name="bid" type="number" min="${minBid}" max="${bidder.spice}" value="${Math.min(bidder.spice, Math.max(minBid, 1))}" required></label><button class="context-action" type="submit" ${bidder.spice < minBid ? 'disabled' : ''}>Сделать ставку</button><button class="text-action" type="button" id="passBid">Пас</button></form>`;
      $('bidForm').addEventListener('submit', (event) => {
        event.preventDefault();
        const amount = Number(new FormData(event.currentTarget).get('bid'));
        const result = DuneModel.bidAuction(state, auction.currentPlayer, amount);
        if (!result.ok) { showToast(result.reason === 'spice' ? 'Ставка выше запаса пряности.' : 'Новая ставка должна быть выше текущей.'); return; }
        if (result.winner) addLog(`${faction(result.winner).name} приобрёл карту предательства за ${result.bid} пряности.`);
        else addLog(`${faction(bidder.faction).name}: ставка ${amount} пряности.`);
        if (!auction.completed && auction.currentPlayer !== null) state.active = auction.currentPlayer;
        render();
      });
      $('passBid').addEventListener('click', passAuctionTurn);
      bindRichesePanel();
      const solarisControl = $('playSolarisBid');
      if (solarisControl) solarisControl.addEventListener('click', () => {
        const result = DuneModel.playSolarisFreeBid(state, auction.currentPlayer, solarisCard.id);
        if (!result.ok) { showToast('Solaris можно использовать только в свой ход до первой ставки по этой карте.'); return; }
        addLog(`${faction(result.player).name}: Solaris бесплатно приобрёл карту «${result.card}».`);
        if (!auction.completed && auction.currentPlayer !== null) state.active = auction.currentPlayer;
        render();
      });
      return;
    }
    if (state.phase === 6) {
      if (state.pendingAtreidesGoldenPathReveal) {
        const reveal = state.pendingAtreidesGoldenPathReveal;
        panel.innerHTML = `<div class="action-player-title">Закрытое раскрытие Golden Path · только Атрейдесы</div><div class="auction-summary">План фракции «${safeText(faction(reveal.faction).name)}»: боец ${safeText(reveal.leader || 'не выбран')}; колесо ${reveal.dial}; пряная сила +${reveal.spiceStrength}; оружие ${safeText(reveal.weapon || 'нет')}; защита ${safeText(reveal.defense || 'нет')}.</div><button class="context-action" id="dismissGoldenPathReveal">Закрыть просмотр</button>`;
        $('dismissGoldenPathReveal').addEventListener('click', () => { state.pendingAtreidesGoldenPathReveal = null; render(); });
        return;
      }
      const moritaniKaramaWindow = state.battleState?.pendingMoritaniKarama;
      if (moritaniKaramaWindow) {
        const encounter = state.battleState.encounters[state.battleState.index];
        const enemy = state.players.find((entry) => entry.faction === moritaniKaramaWindow.opponent);
        const ownPlan = encounter.plans.moritani || {};
        const enemyPlan = encounter.plans[moritaniKaramaWindow.opponent] || {};
        const plannedCards = (owner, plan) => [plan.cheapHeroCardId, plan.weaponCardId, plan.defenseCardId].filter(Boolean).map((id) => ({ id, name: owner.hand?.find((card) => card.id === id)?.name || id }));
        const enemyCards = plannedCards(enemy, enemyPlan);
        const ownCards = plannedCards(state.players.find((entry) => entry.faction === 'moritani'), ownPlan);
        const options = (cards) => cards.length ? cards.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('') : '<option disabled>Нет карт в плане</option>';
        panel.innerHTML = `<div class="action-player-title">Моретани · разовая Karama-сила</div><div class="auction-summary">Боевые планы раскрыты. Выберите, какие карты соперник обязан сохранить или сбросить; остальные подчинятся обычному исходу боя. Вы также можете сохранить любые выбранные карты из собственного плана.</div><form class="phase-action-form" id="moritaniKaramaBattleForm"><label>Соперник оставляет<select name="opponentKeep" multiple size="${Math.max(1, Math.min(3, enemyCards.length))}">${options(enemyCards)}</select></label><label>Соперник сбрасывает<select name="opponentDiscard" multiple size="${Math.max(1, Math.min(3, enemyCards.length))}">${options(enemyCards)}</select></label><label>Моретани сохраняют<select name="ownKeep" multiple size="${Math.max(1, Math.min(3, ownCards.length))}">${options(ownCards)}</select></label><button class="context-action" type="submit">Сыграть Karama и завершить бой</button><button class="text-action" type="button" id="skipMoritaniKarama">Не применять силу</button></form>`;
        $('moritaniKaramaBattleForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const result = DuneModel.resolveMoritaniKaramaBattle(state, { cardId: moritaniKaramaWindow.cardId, opponentKeep: form.getAll('opponentKeep'), opponentDiscard: form.getAll('opponentDiscard'), ownKeep: form.getAll('ownKeep'), sites: SITES });
          if (handleChoamKullBlocked(result)) return;
          if (!result.ok) { showToast('Не удалось применить разовую силу Моретани. Проверьте, что карты не выбраны одновременно для сохранения и сброса.'); return; }
          addLog(`Моретани сыграли Karama: сопернику предписано сохранить ${result.kept[moritaniKaramaWindow.opponent].length} карт и сбросить ${result.discarded[moritaniKaramaWindow.opponent].length}; Моретани сохраняют ${result.kept.moritani.length} своих карт.`);
          render();
        });
        $('skipMoritaniKarama').addEventListener('click', () => {
          const result = DuneModel.skipMoritaniKaramaBattle(state, SITES);
          if (!result.ok) { showToast('Нельзя закрыть окно Karama сейчас.'); return; }
          render();
        });
        return;
      }
      const pendingAudit = state.battleState?.pendingAudit;
      if (pendingAudit?.stage === 'target') {
        const target = state.players.find((entry) => entry.faction === pendingAudit.targetFaction);
        const auditor = state.players.find((entry) => entry.faction === 'choam');
        const canCancel = (Number(target?.spice) || 0) >= pendingAudit.count;
        panel.innerHTML = `<div class="action-player-title">Аудит CHOAM · ответ ${safeText(faction(target.faction).name)}</div><div class="auction-summary">${pendingAudit.auditorKilled ? 'Аудитор погиб в бою' : 'Аудитор выжил в бою'}: CHOAM могут раскрыть ${pendingAudit.count} случайных карт из вашей руки, не считая карт, сыгранных в этом бою. Заплатите ${pendingAudit.count} пряности CHOAM, чтобы отменить аудит.</div>${canCancel ? '<button class="context-action" id="payChoamAudit">Заплатить и отменить</button>' : `<small class="action-status">Для отмены требуется ${pendingAudit.count} пряности; у вас ${Number(target?.spice) || 0}.</small>`}<button class="text-action" id="acceptChoamAudit">Не отменять аудит</button>`;
        const answer = (pay) => {
          const result = DuneModel.resolveChoamAudit(state, target.faction, pay);
          if (!result.ok) { showToast(result.reason === 'spice' ? `Нужно ${result.cost} пряности, чтобы отменить аудит.` : 'Окно аудита уже закрыто.'); return; }
          if (result.canceled) {
            addLog(`${faction(target.faction).name} заплатили CHOAM ${result.paid} пряности и отменили аудит.`);
            render();
          } else {
            addLog(`CHOAM провели аудит руки фракции «${faction(target.faction).name}» после боя; подробности показаны только CHOAM.`);
            render();
          }
        };
        const pay = $('payChoamAudit');
        if (pay) pay.addEventListener('click', () => answer(true));
        $('acceptChoamAudit').addEventListener('click', () => answer(false));
        return;
      }
      if (pendingAudit?.stage === 'reveal') {
        const revealed = pendingAudit.revealedCards || [];
        panel.innerHTML = `<div class="action-player-title">Закрытый аудит · только CHOAM</div><div class="auction-summary">Случайные карты фракции «${safeText(faction(pendingAudit.targetFaction).name)}»:</div>${revealed.map((card) => `<div class="auction-summary">${safeText(card.name)} · ${safeText(card.type)}</div>`).join('')}<button class="context-action" id="dismissChoamAudit">Закрыть аудит</button>`;
        $('dismissChoamAudit').addEventListener('click', () => {
          const result = DuneModel.dismissChoamAudit(state, 'choam');
          if (!result.ok) { showToast('Аудит больше не ожидается.'); return; }
          render();
        });
        return;
      }
      const pendingFaceDancer = state.battleState?.pendingFaceDancer;
      if (pendingFaceDancer) {
        const tleilaxu = state.players.find((entry) => entry.faction === 'tleilaxu');
        const reserve = Math.max(0, Number(tleilaxu?.reserve) || 0);
        const mapForces = Object.entries(state.armies).filter(([siteId]) => siteId !== pendingFaceDancer.siteId)
          .reduce((sum, [, armies]) => sum + (armies || []).filter((army) => army.faction === 'tleilaxu').reduce((total, army) => total + (Number(army.count) || 0), 0), 0);
        const maxReplace = Math.min(pendingFaceDancer.forceCount, reserve + mapForces);
        panel.innerHTML = `<div class="action-player-title">Закрытый выбор · Тлейлаксу</div><div class="auction-summary">Победа «${safeText(faction(pendingFaceDancer.winnerFaction).name)}» с лидером ${safeText(pendingFaceDancer.leaderName)}. Если раскрыть соответствующего Face Dancer, победа останется за соперником, но его лидер попадёт в Баки, оставшиеся силы вернутся в резерв, а Тлейлаксу смогут заменить до ${pendingFaceDancer.forceCount} сил из своего резерва или с карты.</div><form class="phase-action-form" id="battleFaceDancerForm"><label>Сил Тлейлаксу для замены<input name="count" type="number" min="0" max="${maxReplace}" value="${maxReplace}" required></label><button class="context-action" type="submit">Раскрыть Face Dancer</button></form><button class="text-action" type="button" id="declineBattleFaceDancer">Не раскрывать</button>`;
        $('battleFaceDancerForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const count = Number(new FormData(event.currentTarget).get('count'));
          const result = DuneModel.resolveTleilaxuFaceDancerBattle(state, true, count);
          if (!result.ok) { showToast(`Нельзя заменить столько сил; максимум сейчас ${result.max ?? maxReplace}.`); return; }
          addLog(`Тлейлаксу раскрыли Face Dancer ${result.leader}: лидер фракции «${faction(pendingFaceDancer.leaderFaction).name}» отправлен в Баки; ${result.returned} победивших сил вернулись в резерв, Тлейлаксу разместили ${result.placed}.`);
          if (result.refreshed) addLog('Все три Face Dancers раскрыты: карты перемешаны в колоду предателей, Тлейлаксу получили три новых.');
          render();
        });
        $('declineBattleFaceDancer').addEventListener('click', () => {
          DuneModel.resolveTleilaxuFaceDancerBattle(state, false);
          render();
        });
        return;
      }
      const pendingCapture = state.battleState?.pendingCapture;
      if (pendingCapture) {
        panel.innerHTML = `<div class="action-player-title">Харконнены захватили лидера</div><div class="auction-summary">${safeText(faction(pendingCapture.loserFaction).name)}: ${safeText(pendingCapture.leader.name)}. Выберите: отправить лидера в Баки и получить до 2 пряности либо временно присоединить его к своим силам.</div><div class="phase-action-form"><button class="context-action" id="captureForSpice">Получить 2 пряности</button><button class="context-action" id="borrowCapturedLeader">Взять лидера для одного боя</button></div>`;
        $('captureForSpice').addEventListener('click', () => {
          const result = DuneModel.resolveHarkonnenCapture(state, 'bank');
          if (!result.ok) { showToast('Невозможно завершить захват лидера.'); return; }
          addLog(`Харконнены отправили лидера ${result.leader.name} в Баки и получили ${result.paid} пряности.`);
          render();
        });
        $('borrowCapturedLeader').addEventListener('click', () => {
          const result = DuneModel.resolveHarkonnenCapture(state, 'borrow');
          if (!result.ok) { showToast('Невозможно присоединить захваченного лидера.'); return; }
          addLog(`Харконнены временно захватили лидера ${result.leader.name}.`);
          if (result.returned.length) addLog('Все лидеры, захваченные Харконненами, возвращены владельцам: все собственные лидеры Харконненов в Баках.');
          render();
        });
        return;
      }
      const pendingAllyKeep = state.pendingMoritaniAllyKeep;
      if (pendingAllyKeep) {
        const choices = pendingAllyKeep.cardIds.map((id) => state.treacheryDiscard.find((card) => card.id === id)).filter(Boolean);
        panel.innerHTML = `<div class="action-player-title">Союзник Моретани · карта после боя</div><div class="auction-summary">Фракция «${safeText(faction(pendingAllyKeep.faction).name)}» проиграла бой с победителем и может оставить одну сыгранную карту предательства.</div>${choices.length ? `<form class="phase-action-form" id="moritaniAllyKeepForm"><label>Оставить карту<select name="cardId">${choices.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Сохранить карту</button></form>` : ''}<button class="text-action" id="declineMoritaniAllyKeep">Не сохранять карту</button>`;
        const form = $('moritaniAllyKeepForm');
        if (form) form.addEventListener('submit', (event) => {
          event.preventDefault();
          const cardId = String(new FormData(form).get('cardId'));
          const result = DuneModel.resolveMoritaniAllyKeep(state, cardId);
          if (!result.ok) { showToast('Эта карта больше недоступна для сохранения.'); return; }
          addLog(`${faction(result.faction).name}, союзник Моретани, сохранили карту «${result.card.name}» после поражения в бою.`);
          render();
        });
        $('declineMoritaniAllyKeep').addEventListener('click', () => {
          DuneModel.declineMoritaniAllyKeep(state);
          render();
        });
        return;
      }
      const pendingExecution = state.pendingMoritaniExecution;
      if (pendingExecution) {
        const candidates = pendingExecution.eligible.map((id) => {
          const owner = state.players.find((entry) => entry.faction === pendingExecution.targetFaction);
          return owner?.leaders?.find((leader) => leader.id === id) || state.capturedLeaders?.find((leader) => leader.faction === pendingExecution.targetFaction && leader.leaderId === id);
        }).filter(Boolean);
        panel.innerHTML = `<div class="action-player-title">Моретани · казнь предателя</div><div class="auction-summary">После поражения в крепости раскройте предателя фракции ${safeText(faction(pendingExecution.targetFaction).name)} (кроме лидера, против которого сражались). Убейте выбранного лидера и получите за него пряность. Это преимущество можно применить один раз против каждой фракции.</div><form class="phase-action-form" id="moritaniExecutionForm"><label>Предатель<select name="leaderId" required>${candidates.map((leader) => `<option value="${safeText(leader.id)}">${safeText(leader.name)} · сила ${leader.strength}</option>`).join('')}</select></label><button class="context-action" type="submit">Раскрыть предателя и казнить</button></form>`;
        $('moritaniExecutionForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const leaderId = String(new FormData(event.currentTarget).get('leaderId'));
          const result = DuneModel.resolveMoritaniExecution(state, leaderId);
          if (!result.ok) { showToast('Выбранный предатель или лидер больше не доступен.'); return; }
          addLog(`Моретани раскрыли предателя ${result.leader.name}: лидер фракции «${faction(result.targetFaction).name}» убит; получено ${result.paid} пряности. В Паузе Ментата будет взята новая карта предателя.`);
          render();
        });
        return;
      }
      const current = DuneModel.currentBattle(state);
      if (!current || state.battleState.completed) {
        panel.innerHTML = '<div class="action-status">Все обнаруженные сражения разрешены. Можно перейти к сбору пряности.</div>';
        return;
      }
      const encounter = state.battleState.encounters[state.battleState.index];
      const submitted = Object.keys(encounter.plans || {});
      const sideFaction = current.pendingFaction || (submitted.includes(current.aggressor) ? current.defender : current.aggressor);
      const voiceDirective = encounter.voiceDirective?.opponent === sideFaction ? encounter.voiceDirective : null;
      const combatPlayer = state.players.find((entry) => entry.faction === sideFaction);
      const battleSpiceRate = sideFaction !== 'emperor' && DuneModel.allied(sideFaction, 'emperor', state.alliances) ? 1 : 2;
      const maxSpiceStrength = combatPlayer ? Math.floor(Math.max(0, combatPlayer.spice) / battleSpiceRate) : 0;
      const army = (state.armies[current.siteId] || []).find((entry) => entry.faction === sideFaction);
      const fedaykinAvailable = sideFaction === 'fremen' ? Math.max(0, Number(army?.fedaykinCount) || 0) : 0;
      const regularForces = Math.max(0, (Number(army?.count) || 0) - fedaykinAvailable);
      const ixianCyborgsAvailable = sideFaction === 'ixians' ? Math.max(0, Number(army?.cyborgCount) || 0) : 0;
      const ixianSuboidsAvailable = sideFaction === 'ixians' ? Math.max(0, Number(army?.suboidCount) || 0) : 0;
      const ecazSupportArmy = (state.armies[current.siteId] || []).find((entry) => entry.faction === current.ecazSupportFaction);
      const ecazSupportText = current.ecazSupportFaction === 'ecaz' && current.ecazSideFaction === sideFaction && ecazSupportArmy?.count > 0
        ? `Эказ поддерживают сторону: +${Math.ceil(ecazSupportArmy.count / 2)} к силе; при победе половина их сил (округляя вниз) останется в крепости.` : '';
      const capturedLeaders = (state.capturedLeaders || []).filter((leader) => leader.ownerFaction === sideFaction);
      const readyLeaders = [
        ...(combatPlayer.leaders || []).map((leader) => ({ ...leader, captured: false })),
        ...capturedLeaders.map((leader) => ({ ...leader, captured: true })),
      ].filter((leader) => !DuneModel.leaderUsedElsewhere(state, leader.id, current.siteId) && !(state.leadersInTanks || []).some((dead) => dead.leaderId === leader.id));
      const voiceMustPlay = voiceDirective?.enforce && voiceDirective.mode === 'play' ? voiceDirective.element : null;
      const voiceMustAvoid = voiceDirective?.enforce && voiceDirective.mode === 'avoid' ? voiceDirective.element : null;
      const heroes = (combatPlayer.hand || []).filter((card) => card.type === 'cheap-hero' && voiceMustAvoid !== 'cheap-hero');
      const canUseKwisatz = sideFaction === 'atreides' && (readyLeaders.length || heroes.length) && combatPlayer.kwisatzHaderachActive && combatPlayer.kwisatzHaderachAlive && !combatPlayer.kwisatzHaderachUsedThisTurn;
      const fighterOptions = [
        ...(voiceMustPlay === 'cheap-hero' ? [] : readyLeaders.map((leader) => `<option value="leader:${safeText(leader.id)}">${safeText(leader.name)}${leader.captured ? ' · захвачен' : ''} · сила ${leader.strength}${leader.skillName ? ` · ${safeText(leader.skillName)}` : ''}</option>`)),
        ...heroes.map((card) => `<option value="hero:${safeText(card.id)}">Дешёвый герой (${safeText(card.name)})</option>`),
      ];
      if (!readyLeaders.length && !heroes.length) fighterOptions.unshift('<option value="none">Без лидера или героя</option>');
      const weapons = (combatPlayer.hand || []).filter((card) => card.type === 'weapon' && voiceMustAvoid !== 'weapon');
      const defenses = (combatPlayer.hand || []).filter((card) => card.type === 'defense' && voiceMustAvoid !== 'defense');
      const worthlessBattleCards = declaredAdvantage === 'tueks-sietch'
        ? (combatPlayer.hand || []).filter((card) => card.type === 'worthless') : [];
      // Treachery expansion: action cards played "in place of a weapon or defense".
      const extraBattleCards = (combatPlayer.hand || []).filter((card) => card.type === 'action'
        && ['battle', 'any'].includes(card.phase) && !(card.reservesToTanks && Math.max(0, Number(combatPlayer.reserve) || 0) < card.reservesToTanks));
      const cardOptions = (cards, allowNone = true) => `${allowNone ? '<option value="">Не использовать</option>' : ''}${cards.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('')}`;
      const weaponOptions = cardOptions(weapons, voiceMustPlay !== 'weapon');
      const defenseOptions = cardOptions(defenses, voiceMustPlay !== 'defense');
      const siteName = SITES.find((site) => site.id === current.siteId)?.name || current.siteId;
      const declaredAdvantage = current.siteId === 'hidden-mobile-stronghold' ? current.ixianStrongholdAdvantage : current.siteId;
      const strongholdAdvantageText = ({
        arrakeen: 'Арракин: при оплате боевой силы пряностью банк добавляет 2 пряности (ещё +1 силы).',
        carthag: 'Кархаг: если вы не играете оружие с ядом, любая неядовитая защита также считается Сниффером.',
        'habbanya-erg': 'Ситч Хаббанья: обороняющаяся сторона побеждает при равенстве.',
        'sietch-tabr': 'Ситч Табр: после победы получите из банка половину (округляя вниз) силы, выставленной противником на колесе.',
        'tueks-sietch': 'Ситч Туэка: получите из банка 2 пряности за каждую сыгранную Worthless-карту.',
      })[declaredAdvantage] || '';
      const dealtStrongholdCard = state.strongholdCards?.[declaredAdvantage];
      const strongholdCardLine = dealtStrongholdCard && DuneModel.strongholdCardName
        ? `<div class="auction-summary">Карта крепостей: «${safeText(DuneModel.strongholdCardName(dealtStrongholdCard))}» — ${safeText(DuneModel.STRONGHOLD_CARDS.find((card) => card.advantage === dealtStrongholdCard)?.text || 'когда вы платите пряность за силу в бою здесь, 2 пряности платит банк.')}</div>`
        : '';
      if (current.needsIxianCunningChoice) {
        panel.innerHTML = `<div class="action-player-title">Иксиане · Хитрость</div><div class="auction-summary">До первого боевого плана Иксиане решают, использовать ли Хитрость. При использовании все субоиды Иксиан во всех сражениях этого хода будут считаться полной силой на колесе; решение действует до конца фазы боёв.</div><form class="phase-action-form" id="ixianCunningForm"><label>Хитрость<select name="useCunning"><option value="yes">Использовать во всех боях этого хода</option><option value="no">Не использовать</option></select></label><button class="context-action" type="submit">Подтвердить решение</button></form>`;
        $('ixianCunningForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const useCunning = new FormData(event.currentTarget).get('useCunning') === 'yes';
          const result = DuneModel.chooseIxianCunning(state, useCunning);
          if (!result.ok) { showToast('Нельзя изменить решение о Хитрости после начала планирования боя.'); return; }
          addLog(`Иксиане ${useCunning ? 'используют Хитрость: субоиды считаются полной силой во всех боях этого хода' : 'отказываются от Хитрости на этот ход'}.`);
          render();
        });
        return;
      }
      if (current.needsIxianAdvantageChoice) {
        const sources = SITES.filter((site) => site.city && site.id !== 'hidden-mobile-stronghold'
          && ['arrakeen', 'carthag', 'habbanya-erg', 'sietch-tabr', 'tueks-sietch'].includes(site.id)
          && DuneModel.ixianControlsStronghold(state, site.id));
        const labels = { arrakeen: 'Арракин · бесплатная боевая сила при оплате пряностью', carthag: 'Кархаг · защита от яда', 'habbanya-erg': 'Ситч Хаббанья · преимущество в равных боях', 'sietch-tabr': 'Ситч Табр · пряность за колесо противника', 'tueks-sietch': 'Ситч Туэка · защита считается Сниффером' };
        panel.innerHTML = `<div class="action-player-title">Иксиане · преимущество скрытой крепости</div><div class="auction-summary">До составления боевых планов выберите преимущество другой крепости, контролируемой Иксианами или их союзом. Выбранная особенность будет применена в этом бою.</div>${sources.length ? `<form class="phase-action-form" id="ixianAdvantageForm"><label>Крепость<select name="siteId" required>${sources.map((site) => `<option value="${safeText(site.id)}">${safeText(labels[site.id] || site.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Объявить преимущество</button></form>` : '<div class="selection-note">Нет другой контролируемой Иксианами крепости с доступным преимуществом; планы боя пока не могут быть поданы.</div>'}`;
        const form = $('ixianAdvantageForm');
        if (form) form.addEventListener('submit', (event) => {
          event.preventDefault();
          const chosen = String(new FormData(form).get('siteId'));
          const result = DuneModel.chooseIxianStrongholdAdvantage(state, chosen, SITES);
          if (!result.ok) { showToast('Эта крепость больше не контролируется Иксианами или недоступна.'); return; }
          addLog(`Иксиане объявили преимущество крепости «${labels[chosen] || chosen}» для боя в скрытой мобильной крепости — до составления планов.`);
          render();
        });
        return;
      }
      if (encounter.pendingAdvantageResponse && !encounter.pendingAdvantageResponse.resolved && encounter.pendingAdvantageResponse.faction === sideFaction) {
        panel.innerHTML = `<div class="action-player-title">Ответ на преимущество</div><div class="auction-summary">${safeText(faction(encounter.pendingAdvantageResponse.usedBy).name)} применили ${encounter.pendingAdvantageResponse.kind === 'voice' ? 'Голос Бене Гессерит' : 'Пресвидение Атрейдесов'}. Вы можете отменить его картой Karama либо продолжить.</div>`;
        return;
      }
      if (current.needsDefenderChoice) {
        panel.innerHTML = `<div class="action-player-title">Выбор соперника в «${safeText(siteName)}»</div><div class="auction-summary">Фракция «${safeText(faction(current.aggressor).name)}» выбирает, с кем сражаться первой.</div><form class="phase-action-form" id="opponentChoiceForm"><label>Противник<select name="opponent" required>${current.defenderChoices.map((id) => `<option value="${safeText(id)}">${safeText(faction(id).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Выбрать противника</button></form>`;
        $('opponentChoiceForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const opponent = new FormData(event.currentTarget).get('opponent');
          const result = DuneModel.chooseBattleOpponent(state, current.aggressor, opponent);
          if (!result.ok) { showToast('Нельзя выбрать эту фракцию для сражения.'); return; }
          addLog(`Фракция «${faction(current.aggressor).name}» выбрала противником «${faction(opponent).name}» в «${siteName}».`);
          render();
        });
        return;
      }
      if (sideFaction === 'bene-gesserit' && !submitted.length && !encounter.voiceDirective) {
        const beneIsCombatant = [current.aggressor, current.defender].includes('bene-gesserit');
        const alliedVoiceTargets = [current.aggressor, current.defender].filter((participant) => DuneModel.allied('bene-gesserit', participant, state.alliances));
        const targetSelect = beneIsCombatant ? '' : `<label>Союзник<select name="targetFaction" required>${alliedVoiceTargets.map((id) => `<option value="${id}">${safeText(faction(id).name)}</option>`).join('')}</select></label>`;
        panel.innerHTML = `<div class="action-player-title">Сражение в «${safeText(siteName)}»</div><div class="auction-summary">Бене Гессерит могут приказать сопернику сыграть или не играть один элемент боевого плана.${beneIsCombatant ? '' : ' Можно направить Голос на противника союзной фракции.'}</div><form class="phase-action-form" id="voiceForm"><b>Голос Бене Гессерит</b>${targetSelect}<label>Элемент<select name="element"><option value="weapon">Оружие</option><option value="defense">Защиту</option><option value="cheap-hero">Дешёвого героя</option></select></label><label>Приказ<select name="mode"><option value="play">Сыграть</option><option value="avoid">Не играть</option></select></label><button class="context-action" type="submit">Применить Голос</button><button class="text-action" type="button" id="skipVoice">Пропустить</button></form>`;
        $('voiceForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const result = DuneModel.useBeneGesseritVoice(state, sideFaction, form.get('element'), form.get('mode'), form.get('targetFaction') || null);
          if (!result.ok) { showToast('Не удалось применить Голос в этом сражении.'); return; }
          render();
        });
        $('skipVoice').addEventListener('click', () => {
          const result = DuneModel.skipBeneGesseritVoice(state, sideFaction);
          if (!result.ok) { showToast('Нельзя пропустить этот шаг сейчас.'); return; }
          render();
        });
        return;
      }
      // Atreides alliance: the Atreides player may reveal one element in their ally's
      // battle, as long as the Atreides are not the opponent in that battle.
      const atreidesIsOpponent = current.aggressor === 'atreides' || current.defender === 'atreides';
      const atreidesAllyPrescience = sideFaction !== 'atreides' && !atreidesIsOpponent && submitted.length
        && state.players.some((entry) => entry.faction === 'atreides')
        && DuneModel.allied('atreides', sideFaction, state.alliances)
        && !encounter.allyPrescienceUsedBy;
      if (atreidesAllyPrescience) {
        const allyReveal = encounter.allyPrescienceReveal;
        panel.innerHTML = `<div class="action-player-title">Сражение в «${safeText(siteName)}»</div><div class="auction-summary">План соперника записан. Атрейдесы — союзники «${safeText(faction(sideFaction).name)}» — могут применить Пресвидение за этот бой.</div>${allyReveal ? `<div class="auction-summary">Раскрыто: ${safeText(allyReveal.value?.name || 'ничего не используется')}.</div>` : `<form class="phase-action-form" id="allyPrescienceForm"><b>Пресвидение Атрейдесов за союзника</b><label>Что раскрыть<select name="element"><option value="leader">Лидера или дешёвого героя</option><option value="weapon">Оружие</option><option value="defense">Защиту</option><option value="dial">Число на колесе</option></select></label><button class="context-action" type="submit">Раскрыть элемент</button></form>`}<button class="text-action" type="button" id="continueAllyBattle">Продолжить план боя</button>`;
        const allyForm = $('allyPrescienceForm');
        if (allyForm) allyForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const element = new FormData(allyForm).get('element');
          const result = DuneModel.useAtreidesAllyPrescience(state, sideFaction, element);
          if (!result.ok) { showToast('Не удалось применить Пресвидение за союзника.'); return; }
          render();
        });
        $('continueAllyBattle').addEventListener('click', () => {
          encounter.allyPrescienceUsedBy = 'skipped';
          render();
        });
        return;
      }
      if (sideFaction === 'atreides' && submitted.length && !encounter.prescienceUsedBy) {
        panel.innerHTML = `<div class="action-player-title">Сражение в «${safeText(siteName)}»</div><div class="auction-summary">План соперника записан скрыто. Атрейдесы могут раскрыть один элемент перед составлением собственного плана.</div><form class="phase-action-form" id="prescienceForm"><b>Пресвидение Атрейдесов</b><label>Что раскрыть<select name="element"><option value="leader">Лидера или дешёвого героя</option><option value="weapon">Оружие</option><option value="defense">Защиту</option><option value="dial">Число на колесе</option></select></label><button class="context-action" type="submit">Раскрыть элемент</button><button class="text-action" type="button" id="skipPrescience">Пропустить</button></form>`;
        $('prescienceForm').addEventListener('submit', (event) => {
          event.preventDefault();
          const element = new FormData(event.currentTarget).get('element');
          const result = DuneModel.useAtreidesPrescience(state, sideFaction, element);
          if (!result.ok) { showToast('Не удалось применить пресвидение в этом сражении.'); return; }
          render();
        });
        $('skipPrescience').addEventListener('click', () => {
          const result = DuneModel.skipAtreidesPrescience(state, sideFaction);
          if (!result.ok) { showToast('Нельзя пропустить этот шаг сейчас.'); return; }
          render();
        });
        return;
      }
      const reveal = encounter.prescienceReveal?.faction === sideFaction ? encounter.prescienceReveal : null;
      const revealText = reveal ? `Атрейдесы раскрыли: ${({ leader: 'боец', weapon: 'оружие', defense: 'защита', dial: 'число на колесе' })[reveal.element]} — ${reveal.value === null ? 'не используется' : reveal.element === 'dial' ? `${reveal.value} на колесе, +${reveal.spiceStrength || 0} силы за ${reveal.spicePaid || 0} пряности` : safeText(reveal.value.name)}.` : '';
      const voiceText = voiceDirective ? voiceDirective.skipped ? 'Бене Гессерит не применили Голос.' : voiceDirective.enforce
        ? `Голос Бене Гессерит: ${voiceDirective.mode === 'play' ? 'разыграть' : 'не разыгрывать'} ${({ weapon: 'оружие', defense: 'защиту', 'cheap-hero': 'дешёвого героя' })[voiceDirective.element]}.`
        : 'Голос не ограничивает план: подходящей карты нет.' : '';
      const submittedName = submitted[0] ? faction(submitted[0]).name : null;
      panel.innerHTML = `<div class="action-player-title">Сражение в «${safeText(siteName)}»</div>${submitted.length ? `<div class="auction-summary">План фракции «${safeText(submittedName)}» записан скрыто. Передайте устройство сопернику.</div>` : `<div class="auction-summary">${safeText(faction(current.aggressor).name)} (агрессор) против ${safeText(faction(current.defender).name)}</div>`}${strongholdAdvantageText ? `<div class="auction-summary">${safeText(strongholdAdvantageText)}</div>` : ''}${strongholdCardLine}${ecazSupportText ? `<div class="auction-summary">${safeText(ecazSupportText)}</div>` : ''}${revealText ? `<div class="auction-summary">${revealText}</div>` : ''}${voiceText ? `<div class="auction-summary">${voiceText}</div>` : ''}<form class="phase-action-form" id="battlePlanForm"><b>Скрытый план: ${safeText(faction(sideFaction).name)}</b>${sideFaction === 'ixians' ? `<label>Киборги на колесе (каждый = 2 силы; до ${ixianCyborgsAvailable})<input name="ixianCyborgDial" type="number" min="0" max="${ixianCyborgsAvailable}" value="0" required></label><label>Субоиды на колесе (${state.battleState.ixianCunningActive ? 'каждый = 1 сила' : 'каждые 2 = 1 сила'}; до ${ixianSuboidsAvailable})<input name="ixianSuboidDial" type="number" min="0" max="${ixianSuboidsAvailable}" step="${state.battleState.ixianCunningActive ? 1 : 2}" value="0" required></label><small class="action-status">${state.battleState.ixianCunningActive ? 'Хитрость действует во всех боях этого хода: 2 силы за киборга и 1 за каждого субоида.' : 'В боевой силе учитывается 2 за киборга и 1 за пару субоидов.'}</small>` : `<label>Обычные силы на колесе (0–${regularForces})<input name="dial" type="number" min="0" max="${regularForces}" value="0" required></label>${sideFaction === 'emperor' ? '<small class="action-status">Сардаукары считаются за две силы (против Фрименов — за одну). Император может отменить это Карамой.</small>' : ''}`}${fedaykinAvailable ? `<label>Федайкины (каждый = 2 силы)<input name="fedaykinDial" type="number" min="0" max="${fedaykinAvailable}" value="0" required></label>` : ''}${sideFaction === 'fremen' ? '<small class="action-status">Боевая грань Фрименов: бесплатная пряная сила рассчитывается автоматически по выбранным войскам.</small>' : `<label>Бонус боевой силы от пряности (0–${maxSpiceStrength})<input name="spiceStrength" type="number" min="0" max="${maxSpiceStrength}" value="0" required></label><small class="action-status">Цена +1 силы: ${battleSpiceRate} пряности${battleSpiceRate === 1 ? ' (союзная скидка Императора)' : ''}; оплата поступит в банк.</small>`}<label>Лидер или дешёвый герой<select name="fighter" ${readyLeaders.length || heroes.length ? 'required' : ''}>${fighterOptions.join('')}</select></label>${canUseKwisatz ? '<label class="check-row"><input name="kwisatzHaderach" type="checkbox"> Квизац Хадерах: +2 к силе (одна область за раунд)</label>' : ''}<label>Оружие<select name="weapon"${voiceMustPlay === 'weapon' ? ' required' : ''}>${weaponOptions}</select></label><label>Защита<select name="defense"${voiceMustPlay === 'defense' ? ' required' : ''}>${defenseOptions}</select></label>${extraBattleCards.length ? `<label>Особая карта в бою<select name="battleCard"><option value="">Не играть</option>${extraBattleCards.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(card.note || '')}</option>`).join('')}</select></label>` : ''}${worthlessBattleCards.length ? `<label>Worthless-карты (каждая даст 2 пряности из банка)<select name="worthlessCards" multiple size="${Math.min(4, worthlessBattleCards.length)}">${worthlessBattleCards.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('')}</select></label>` : ''}<button class="context-action" type="submit">Зафиксировать план</button></form>`;
      $('battlePlanForm').addEventListener('submit', (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const fighter = String(form.get('fighter') || '');
        const ixianCyborgDial = Number(form.get('ixianCyborgDial')) || 0;
        const ixianSuboidDial = Number(form.get('ixianSuboidDial')) || 0;
        const plan = { dial: sideFaction === 'ixians' ? ixianCyborgDial * 2 + ixianSuboidDial / 2 : Number(form.get('dial')), fedaykinDial: Number(form.get('fedaykinDial')) || 0, spiceStrength: Number(form.get('spiceStrength')) || 0, kwisatzHaderach: form.get('kwisatzHaderach') === 'on', worthlessCardIds: form.getAll('worthlessCards').map(String) };
        if (sideFaction === 'ixians') { plan.ixianCyborgDial = ixianCyborgDial; plan.ixianSuboidDial = ixianSuboidDial; }
        if (fighter.startsWith('leader:')) plan.leaderId = fighter.slice(7);
        if (fighter.startsWith('hero:')) plan.cheapHeroCardId = fighter.slice(5);
        if (form.get('weapon')) plan.weaponCardId = form.get('weapon');
        if (form.get('defense')) plan.defenseCardId = form.get('defense');
        if (form.get('battleCard')) plan.battleCardId = form.get('battleCard');
        const result = DuneModel.submitBattlePlan(state, sideFaction, plan, SITES);
        if (!result.ok) { showToast(({ dial: 'Количество на колесе должно соответствовать войскам в области.', 'leader-required': 'Нужно выбрать доступного лидера или дешёвого героя.', leader: 'Этот лидер недоступен: он уже сражался или находится в Баках.', weapon: 'Выбранная карта не является оружием.', defense: 'Выбранная карта не является защитой.', 'battle-card': 'Эта карта не играется в бою.', 'battle-card-reserve': 'Для этой карты нужно не меньше 3 сил в резерве.', 'cards-require-fighter': 'Оружие и защита требуют лидера или дешёвого героя.', hero: 'Дешёвого героя нет в руке.', kwisatz: 'Квизац Хадерах недоступен или уже использован в этом раунде.', 'kwisatz-fighter': 'Квизац Хадерах может сопровождать только лидера или дешёвого героя.', 'voice-play': 'Голос требует разыграть выбранный элемент плана.', 'voice-avoid': 'Голос запрещает разыгрывать выбранный элемент плана.', fedaykin: 'Количество Федайкинов в плане превышает доступное.', 'spice-dial': 'Укажите целое число пряностей не больше количества обычных войск на колесе.', spice: `Не хватает пряности: нужно ${result.cost || plan.spiceStrength * battleSpiceRate}.`, location: 'В этой области сражаться нельзя.' })[result.reason] || 'План боя не прошёл проверку.'); return; }
        if (result.waiting) {
          addLog(`План боя фракции «${faction(sideFaction).name}» закрыт. Передайте устройство фракции «${faction(result.nextFaction).name}».`);
          render();
          return;
        } else if (result.result.doubleTraitor) {
          addLog(`В «${siteName}» оба лидера оказались предателями: обе армии и оба лидера отправлены в Баки, пряность не присуждается.`);
        } else if (result.result.traitor) {
          const winnerName = faction(result.result.winner).name;
          const killed = result.result.killedLeaders[0];
          addLog(`Предатель раскрыт в «${siteName}»: «${winnerName}» побеждает без потерь; лидер ${killed.name} и войска его фракции потеряны.`);
          addLog(`Победитель получает ${result.result.spiceAwarded} пряности за лидера из банка.`);
        } else if (result.result.explosion) {
          addLog(`В «${siteName}» лазган и щит вызвали атомический взрыв: силы в области уничтожены.${result.result.kwisatzHaderachUsed ? ' Квизац Хадерах также погиб и отправлен в Баки.' : ''}`);
        } else {
          const winnerName = faction(result.result.winner).name;
          const loserName = faction(result.result.loser).name;
          addLog(`Бой в «${siteName}»: победила фракция «${winnerName}» (${result.result.scores[result.result.winner]} против ${result.result.scores[result.result.loser]}). «${loserName}» потеряла силы в области.${result.result.kwisatzHaderachUsed ? ' В расчёт включён бонус Квизац Хадераха.' : ''}`);
          for (const leader of result.result.killedLeaders) addLog(`Лидер ${leader.name} погиб; победитель получил ${leader.strength} пряности из банка.`);
        }
        for (const combatant of [current.aggressor, current.defender]) {
          const paid = result.result.spicePaid?.[combatant] || 0;
          const strength = result.result.spiceStrength?.[combatant] || 0;
          if (paid || (combatant === 'fremen' && strength)) addLog(`${faction(combatant).name}: пряная боевая сила +${strength}${paid ? ` за ${paid} пряности в банк` : ' бесплатно по преимуществу Фрименов'}.`);
          const worthlessReward = result.result.worthlessSpiceAwarded?.[combatant] || 0;
          if (worthlessReward) addLog(`${faction(combatant).name} получили ${worthlessReward} пряности за Worthless в крепости Туэка.`);
          const battleBonus = result.result.battleSpiceBonus?.[combatant] || 0;
          if (battleBonus) addLog(`${faction(combatant).name} получили +${battleBonus} боевую силу по преимуществу Арракина.`);
        }
        if (result.result.strongholdSpiceAwarded) addLog(`${faction(result.result.winner).name} получили ${result.result.strongholdSpiceAwarded} пряности за преимущество Ситч Табр.`);
        if (result.result.ecazSupportLost) addLog(`Поддержка Эказ: ${result.result.ecazSupportLost} войск отправлены в Баки.`);
        for (const marker of result.result.destroyedAmbassadors || []) addLog(`Взрыв уничтожил посла «${faction(marker.tokenFaction).name}»; жетон возвращён в запас Эказ.`);
        for (const leader of result.result.returnedCapturedLeaders || []) addLog(`Захваченный лидер ${leader.name} возвращён фракции «${faction(leader.faction).name}».`);
        if (result.result.techTokenTransfer) {
          const tokenName = ({ axlotlTanks: 'Акслотльские Баки', heighliners: 'Хайлайнеры', spiceProduction: 'Производство пряности' })[result.result.techTokenTransfer.token];
          addLog(`Техжетон «${tokenName}» переходит от «${faction(result.result.techTokenTransfer.from).name}» к победителю «${faction(result.result.techTokenTransfer.to).name}».`);
        }
        const next = DuneModel.currentBattle(state);
        if (next?.pendingFaction) state.active = Math.max(0, state.players.findIndex((entry) => entry.faction === next.pendingFaction));
        render();
      });
      return;
    }
    if (state.phase === 4) {
      if (state.pendingChoamWorthlessCancellation) { panel.innerHTML = '<div class="selection-note">Ожидается ответ на эффект CHOAM Worthless; возрождение пока приостановлено.</div>'; return; }
      if (state.revivalKaramaWindow) {
        const responderIndex = state.revivalKaramaResponders[state.revivalKaramaResponseIndex];
        const responder = state.players[responderIndex];
        const cancelCard = (responder?.hand || []).find((card) => (card.type === 'action' && card.id.startsWith('karama')) || (responder.faction === 'bene-gesserit' && card.type === 'worthless'));
        panel.innerHTML = `<div class="action-player-title">Закрытый ответ · ${safeText(faction(responder.faction).name)}</div><div class="auction-summary">Перед началом возрождения можно разыграть Karama, чтобы запретить Тлейлаксу получать платежи и доход от возрождения в этом раунде.</div>${cancelCard ? `<button class="context-action" id="cancelTleilaxuRevivalIncome">${responder.faction === 'bene-gesserit' && cancelCard.type === 'worthless' ? 'Трансмутировать карту и отменить' : 'Сыграть Karama и отменить'} доход Тлейлаксу</button>` : ''}<button class="text-action" id="passTleilaxuRevivalKarama">${cancelCard ? 'Не играть Karama' : 'Продолжить'}</button>`;
        const resolve = (cardId = null) => {
          const result = DuneModel.resolveTleilaxuRevivalKaramaWindow(state, responderIndex, cardId);
          if (handleChoamKullBlocked(result)) return;
          if (!result.ok) { showToast('Окно Karama уже закрыто.'); return; }
          if (result.blocked) addLog(`${faction(result.faction).name} сыграли Karama: Тлейлаксу не получат платежи или доход от возрождения в этом раунде.`);
          if (result.nextPlayer) state.active = state.players.findIndex((entry) => entry.faction === result.nextPlayer);
          render();
        };
        const cancel = $('cancelTleilaxuRevivalIncome');
        if (cancel) cancel.addEventListener('click', () => resolve(cancelCard.id));
        $('passTleilaxuRevivalKarama').addEventListener('click', () => resolve());
        return;
      }
      if (state.pendingEcazAmbassadorPlacement) {
        const ecaz = state.players.find((entry) => entry.faction === 'ecaz');
        const sites = SITES.filter((site) => site.city && site.sector !== state.stormSector && !(state.ecazAmbassadors || []).some((marker) => marker.siteId === site.id));
        panel.innerHTML = `<div class="action-player-title">Размещение послов · Эказ</div>${sites.length && state.ecazAmbassadorSupply.length ? `<form class="phase-action-form" id="ecazAmbassadorPlacementForm"><small class="action-status">После завершения возрождения Эказ могут разместить послов в свободных крепостях вне бури. Цена за каждый маркер растёт: 1, 2, 3… пряности.</small><label>Маркер<select name="tokenFaction">${state.ecazAmbassadorSupply.map((id) => `<option value="${safeText(id)}">${safeText(faction(id).name)}</option>`).join('')}</select></label><label>Крепость<select name="siteId">${sites.map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Разместить за ${Number(state.ecazAmbassadorsPlacedThisRound || 0) + 1} пряности</button></form>` : '<div class="selection-note">Нет доступных маркеров или свободных крепостей для размещения.</div>'}<button class="context-action turn-done" id="finishEcazAmbassadorPlacement">Завершить размещение <b>→</b></button>`;
        const placementForm = $('ecazAmbassadorPlacementForm');
        if (placementForm) placementForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const data = new FormData(placementForm);
          const siteId = String(data.get('siteId'));
          const result = DuneModel.placeEcazAmbassador(state, siteId, String(data.get('tokenFaction')), SITES);
          if (!result.ok) { showToast(({ spice: `Недостаточно пряности: требуется ${result.cost}.`, occupied: 'В этой крепости уже есть посол.', token: 'Этот посол отсутствует в поставке.', timing: 'Сейчас нельзя размещать послов.' })[result.reason] || 'Не удалось разместить посла.'); return; }
          addLog(`Эказ разместили посла «${faction(result.tokenFaction).name}» в «${SITES.find((site) => site.id === siteId)?.name || siteId}» за ${result.cost} пряности.`);
          render();
        });
        $('finishEcazAmbassadorPlacement').addEventListener('click', () => {
          const result = DuneModel.finishEcazAmbassadorPlacement(state);
          if (!result.ok) { showToast('Не удалось завершить размещение послов.'); return; }
          addLog(`Эказ завершили размещение послов на раунд ${result.round}.`);
          render();
        });
        return;
      }
      if (active.revivalDone) { panel.innerHTML = '<div class="selection-note">Возрождение фракции завершено. Передайте ход.</div>'; return; }
      const isTleilaxu = active.faction === 'tleilaxu';
      const isUnlimitedRevival = isTleilaxu || active.faction === 'choam';
      const revivalCost = isUnlimitedRevival ? 1 : 2;
      const forceLimit = (state.revivalForceLimitBoostFactions || []).includes(active.faction)
        ? 5 : DuneModel.revivalForceLimitFor(state);
      const remainingLimit = isUnlimitedRevival ? Math.max(0, Number(active.tanks) || 0) : Math.max(0, forceLimit - (active.revivedThisTurn || 0));
      const freeRevivalLimit = isTleilaxu || state.choamBlockedFreeRevivalFactions?.includes(active.faction) ? 0 : DuneModel.freeRevivalLimitFor(state, active);
      const freeLeft = Math.max(0, freeRevivalLimit - (active.revivedThisTurn || 0));
      const ixianCyborgRevivalMax = active.faction === 'ixians'
        ? Math.min(remainingLimit, Number(active.cyborgTanks) || 0, Math.floor(Math.max(0, active.spice) / 3)) : 0;
      const ixianSuboidRevivalMax = active.faction === 'ixians'
        ? Math.min(remainingLimit, Number(active.suboidTanks) || 0, freeLeft + Math.floor(Math.max(0, active.spice) / revivalCost)) : 0;
      const maxCanRevive = active.faction === 'ixians'
        ? Math.max(ixianCyborgRevivalMax, ixianSuboidRevivalMax)
        : Math.min(remainingLimit, active.tanks, freeLeft + Math.floor(active.spice / revivalCost));
      const defaultCount = active.faction === 'ixians'
        ? Math.min(maxCanRevive, active.suboidTanks > 0 ? freeLeft : ixianCyborgRevivalMax)
        : Math.min(maxCanRevive, freeLeft);
      const canReviveFedaykin = active.faction === 'fremen' && (Number(active.fedaykinTanks) || 0) > 0 && !active.fedaykinRevivedThisTurn;
      const revivalBoostTargets = state.players.filter((entry) => entry.faction !== 'tleilaxu' && !entry.revivalDone);
      const revivalBoostFormHtml = isTleilaxu && !active.revivalDone && !state.tleilaxuRevivalBoostSetThisRound && revivalBoostTargets.length
        ? `<form class="phase-action-form" id="tleilaxuRevivalBoostForm"><b>Tleilaxu · Force Revival</b><small class="action-status">Выберите любую группу других фракций, для которой в этом раунде лимит возрождения сил увеличится с 3 до 5.</small>${revivalBoostTargets.map((entry) => `<label class="check-row"><input type="checkbox" name="factions" value="${safeText(entry.faction)}"> ${safeText(faction(entry.faction).name)}</label>`).join('')}<button class="context-action" type="submit">Установить лимиты</button></form>` : '';
      const recruitsForm = active.hand?.some((card) => card.id === 'recruits') && state.recruitsRound !== state.round
        ? `<form class="phase-action-form" id="recruitsForm"><b>Новобранцы</b><small class="action-status">Удвойте бесплатное возрождение всех фракций и поднимите лимит до 7 до конца раунда.</small><button class="context-action" type="submit">Сыграть Новобранцев</button></form>` : '';
      const leaderCandidates = DuneModel.leaderRevivalCandidates(state, active.faction);
      const infiltrationCards = isTleilaxu && !active.revivalDone ? (active.faceDancers || []).filter((card) => card.faction !== 'tleilaxu' && !(active.revealedFaceDancerFactions || []).includes(card.faction)) : [];
      const infiltrationTargets = infiltrationCards.flatMap((card) => SITES.filter((site) => (state.armies[site.id] || []).some((army) => army.faction === card.faction && army.count > 0)).map((site) => ({ site, faction: card.faction })));
      const infiltrationFormHtml = infiltrationCards.length && infiltrationTargets.length && active.reserve > 0
        ? `<form class="phase-action-form" id="faceDancerInfiltrationForm"><b>Face Dancer · Infiltration</b><small class="action-status">Откройте карту лидера другой фракции и бесплатно разместите в занятой ею области силы Тлейлаксу числом до силы лидера.</small><label>Face Dancer<select name="cardId">${infiltrationCards.map((card) => `<option value="${safeText(card.id)}" data-faction="${safeText(card.faction)}" data-strength="${Number(card.strength) || 0}">${safeText(card.name)} · ${safeText(faction(card.faction).name)} · сила ${Number(card.strength) || 0}</option>`).join('')}</select></label><label>Область<select name="siteId">${infiltrationTargets.map(({ site, faction: factionId }) => `<option value="${safeText(site.id)}" data-faction="${safeText(factionId)}">${safeText(site.name)} · ${safeText(faction(factionId).name)}</option>`).join('')}</select></label><label>Войск<input name="count" type="number" min="1" max="${Math.min(active.reserve, Number(infiltrationCards[0].strength) || 0)}" value="${Math.min(active.reserve, Number(infiltrationCards[0].strength) || 0)}" required></label><button class="context-action" type="submit">Открыть Face Dancer и внедриться</button></form>` : '';
      // Tleilax High Threshold: revived forces may be deployed for free to one
      // territory per round, subject to storm and occupancy.
      const tleilaxuPlacement = isTleilaxu && !active.revivalDone && !DuneModel.lowThresholdActive(state, 'tleilaxu')
        && (active.revivalsPlacedThisRound || 0) < 1 && active.reserve > 0
        ? `<form class="phase-action-form" id="tleilaxuPlacementForm"><b>Tleilax · бесплатное размещение</b><small class="action-status">Высокий порог Тлейлакса: возрождённые силы можно бесплатно отправить в одну территорию или родной мир, учитывая бурю и правила занятия.</small><label>Куда<select name="site">${SITES.filter((site) => site.sector !== state.stormSector).map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label><label>Сил<input name="count" type="number" min="1" max="${active.reserve}" value="${Math.min(2, active.reserve)}" required></label><button class="context-action" type="submit">Разместить бесплатно</button></form>`
        : '';
      const faceDancerStatus = isTleilaxu && (active.revealedFaceDancers || []).length
        ? `<div class="auction-summary">Раскрытые Face Dancers: ${active.revealedFaceDancers.map((card) => `${safeText(card.name)} · ${safeText(faction(card.faction).name)}`).join(' · ')}.</div>` : '';
      const leaderRevival = leaderCandidates.length && !active.leaderRevivedThisTurn
        ? `<form class="phase-action-form" id="leaderRevivalForm"><b>Возродить лидера</b><label>Лидер<select name="leader" required>${leaderCandidates.map((leader) => `<option value="${safeText(leader.leaderId)}">${safeText(leader.name)} · ${leader.strength} пряности</option>`).join('')}</select></label><small class="action-status">Лидер возвращается в игру только если все лидеры фракции находятся в Баках.</small><button class="context-action" type="submit">Заплатить и вернуть лидера</button></form>`
        : active.leaderRevivedThisTurn ? '<small class="action-status">Лидер уже возрождён в этом раунде.</small>' : '';
      const kwisatzRevival = DuneModel.canReviveKwisatzHaderach(state, active.faction) && !active.leaderRevivedThisTurn
        ? '<button class="context-action" id="reviveKwisatz">Возродить Квизац Хадерах · 2 пряности</button>' : '';
      panel.innerHTML = `<div class="action-player-title">Возрождение: <b>${safeText(faction(active.faction).name)}</b></div>${faceDancerStatus}${revivalBoostFormHtml}${recruitsForm}${infiltrationFormHtml}${maxCanRevive ? `<form class="phase-action-form" id="revivalForm"><b>Войска из Баков → резерв</b>${active.faction === 'ixians' ? `<label>Тип сил<select id="ixianRevivalType" name="ixianForceType">${active.suboidTanks > 0 ? '<option value="suboid" selected>Субоиды</option>' : ''}${active.cyborgTanks > 0 ? `<option value="cyborg"${active.suboidTanks > 0 ? '' : ' selected'}>Киборги</option>` : ''}</select></label>` : ''}<label>Количество<input id="ixianRevivalCount" name="count" type="number" min="0" max="${maxCanRevive}" value="${defaultCount}" required></label>${canReviveFedaykin && maxCanRevive ? '<label class="check-row"><input name="reviveFedaykin" type="checkbox"> Включить одно войско Федайкинов</label>' : ''}<small class="action-status">${active.faction === 'ixians' ? `Лимит ${forceLimit} · субоиды: бесплатно в пределах ${freeLeft}, затем ${revivalCost} пряности; киборги: 3 пряности каждый, без бесплатного возрождения` : isUnlimitedRevival ? 'Без лимита; 1 пряность за войско' : `Лимит ${forceLimit} · бесплатно: до ${freeLeft} · платно: 2 пряности за войско`} · осталось ${active.tanks} в Баках${active.faction === 'fremen' ? ` · Федайкинов в Баках: ${active.fedaykinTanks || 0}` : ''}</small><button class="context-action" type="submit">Возродить войска</button></form>` : '<small class="action-status">Сейчас нельзя возродить войска по лимиту или запасу.</small>'}${leaderRevival}${kwisatzRevival}${tleilaxuPlacement}<button class="context-action turn-done" id="finishRevivalTurn">Завершить возрождение фракции <b>→</b></button>`;
      const revivalBoostForm = $('tleilaxuRevivalBoostForm');
      if (revivalBoostForm) revivalBoostForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const factions = new FormData(revivalBoostForm).getAll('factions').map(String);
        const result = DuneModel.setTleilaxuRevivalLimitBoost(state, factions);
        if (!result.ok) { showToast('Нельзя изменить лимиты возрождения сейчас.'); return; }
        addLog(result.factions.length
          ? `Тлейлаксу подняли лимит возрождения до пяти для: ${result.factions.map((id) => faction(id).name).join(', ')}.`
          : 'Тлейлаксу решили не повышать лимит возрождения других фракций.');
        render();
      });
      const infiltrationForm = $('faceDancerInfiltrationForm');
      if (infiltrationForm) {
        const dancerSelect = infiltrationForm.elements.namedItem('cardId');
        const siteSelect = infiltrationForm.elements.namedItem('siteId');
        const countInput = infiltrationForm.elements.namedItem('count');
        const updateInfiltrationOptions = () => {
          const dancer = dancerSelect.selectedOptions[0];
          const targetFaction = dancer?.dataset.faction;
          for (const option of siteSelect.options) option.disabled = option.dataset.faction !== targetFaction;
          const firstEligible = [...siteSelect.options].find((option) => !option.disabled);
          if (firstEligible && siteSelect.selectedOptions[0]?.disabled) firstEligible.selected = true;
          const max = Math.min(active.reserve, Number(dancer?.dataset.strength) || 0);
          countInput.max = String(max);
          if (Number(countInput.value) > max) countInput.value = String(max);
        };
        dancerSelect.addEventListener('change', updateInfiltrationOptions);
        updateInfiltrationOptions();
        infiltrationForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const data = new FormData(infiltrationForm);
          const result = DuneModel.infiltrateWithFaceDancer(state, String(data.get('siteId')), String(data.get('cardId')), Number(data.get('count')), SITES);
          if (!result.ok) { showToast(({ target: 'Выбранная область не занята соответствующей фракцией.', forces: `Можно отправить не больше ${result.max || 0} сил.`, revealed: 'На эту фракцию уже раскрыт Face Dancer.' })[result.reason] || 'Infiltration сейчас невозможна.'); return; }
          addLog(`Тлейлаксу раскрыли Face Dancer «${result.leader}» фракции «${faction(result.faction).name}» и внедрили ${result.count} сил в «${SITES.find((site) => site.id === result.site)?.name || result.site}».`);
          if (result.refreshed) addLog('Все три Face Dancers использованы: они вернулись в колоду предателей, Тлейлаксу получили три новых.');
          render();
        });
      }
      const recruitsEl = $('recruitsForm');
      if (recruitsEl) recruitsEl.addEventListener('submit', (event) => {
        event.preventDefault();
        const result = DuneModel.playRecruits(state, active.faction);
        if (!result.ok) { showToast('Новобранцев нельзя сыграть сейчас.'); return; }
        addLog(`«${faction(active.faction).name}» сыграли Новобранцев: бесплатное возрождение всех фракций удвоено, лимит возрождения — ${result.limit}.`);
        render();
      });
      const tleilaxuPlacementForm = $('tleilaxuPlacementForm');
      if (tleilaxuPlacementForm) tleilaxuPlacementForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const data = new FormData(tleilaxuPlacementForm);
        const result = DuneModel.placeTleilaxuRevivedForces(state, String(data.get('site')), Number(data.get('count')), SITES);
        if (!result.ok) {
          showToast(({ threshold: 'Тлейлакс на низком пороге: размещение недоступно.', used: 'Размещение уже выполнено в этом раунде.', reserve: 'В резерве недостаточно сил.', storm: 'В бурю размещать нельзя.', blocked: 'Территория недоступна.' })[result.reason] || 'Размещение не удалось.');
          return;
        }
        addLog(`Тлейлакс бесплатно разместили ${result.count} возрождённых сил в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}».`);
        render();
      });
      const revivalForm = $('revivalForm');
      const ixianRevivalType = $('ixianRevivalType');
      const ixianRevivalCount = $('ixianRevivalCount');
      if (ixianRevivalType && ixianRevivalCount) {
        const updateIxianRevivalMaximum = () => {
          const max = ixianRevivalType.value === 'cyborg' ? ixianCyborgRevivalMax : ixianSuboidRevivalMax;
          ixianRevivalCount.max = String(max);
          ixianRevivalCount.value = String(Math.min(Number(ixianRevivalCount.value) || 0, max));
        };
        ixianRevivalType.addEventListener('change', updateIxianRevivalMaximum);
        updateIxianRevivalMaximum();
      }
      if (revivalForm) revivalForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const revivalData = new FormData(revivalForm);
        const requested = Number(revivalData.get('count'));
        const includeFedaykin = revivalData.get('reviveFedaykin') === 'on';
        const ixianForceType = String(revivalData.get('ixianForceType') || 'suboid');
        const result = DuneModel.reviveForces(active, requested, revivalCost, includeFedaykin, freeRevivalLimit, forceLimit, state, ixianForceType);
        if (!result.ok) { showToast('Возрождение невозможно: проверьте Баки, лимит и пряность.'); return; }
        DuneModel.payRevivalCost(state, active.faction, result.paid);
        if (result.ixianForceType !== 'cyborg' && Math.min(result.count, freeLeft) > 0) {
          const income = DuneModel.collectTleilaxuFreeRevivalIncome(state, active.faction);
          if (income.ok) addLog(`Тлейлаксу получили ${income.amount} пряность за бесплатное возрождение фракции «${faction(active.faction).name}».`);
        }
        for (const event of result.techTokenIncome || []) addLog(event);
        if (result.count) addLog(`${faction(active.faction).name}: возрождено ${result.count} ${result.ixianForceType === 'cyborg' ? 'киборгов' : result.ixianForceType === 'suboid' ? 'субоидов' : 'войск'}${result.fedaykinCount ? `, включая ${result.fedaykinCount} Федайкина` : ''}; уплачено ${result.paid} пряности.`);
        else addLog(`${faction(active.faction).name}: войска из Баков не возрождены.`);
        render();
      });
      const leaderRevivalForm = $('leaderRevivalForm');
      if (leaderRevivalForm) leaderRevivalForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const leaderId = new FormData(leaderRevivalForm).get('leader');
        const result = DuneModel.reviveLeader(state, active.faction, leaderId);
        if (!result.ok) { showToast(({ used: 'Лидер уже возрождался в этом раунде.', spice: `Недостаточно пряности: требуется ${result.cost}.`, 'not-all-dead': 'Лидер может вернуться только после гибели всех лидеров фракции.', leader: 'Этот лидер пока нельзя вернуть.' })[result.reason] || 'Возрождение лидера невозможно.'); return; }
        addLog(`${faction(active.faction).name}: лидер ${result.name} возрождён за ${result.cost} пряности.`);
        render();
      });
      const reviveKwisatzButton = $('reviveKwisatz');
      if (reviveKwisatzButton) reviveKwisatzButton.addEventListener('click', () => {
        const result = DuneModel.reviveKwisatzHaderach(state, active.faction);
        if (!result.ok) { showToast(({ spice: `Недостаточно пряности: требуется ${result.cost}.`, used: 'В этом раунде лидер уже возрождён.' })[result.reason] || 'Квизац Хадерах пока нельзя вернуть.'); return; }
        addLog('Атрейдесы возродили Квизац Хадерах за 2 пряности.');
        render();
      });
      $('finishRevivalTurn').addEventListener('click', passTurn);
      return;
    }
    if (state.phase === 7) {
      const moritani = active.faction === 'moritani' ? active : null;
      const occupiedTokenSites = [...new Set(state.moritaniTerrorTokens.map((token) => token.siteId))].filter((id) => SITES.some((site) => site.id === id && site.city));
      const availableTokenTypes = DuneModel.MORITANI_TERROR_TYPES.filter((type) => !state.moritaniTerrorTokens.some((token) => token.type === type) && !state.moritaniSpentTerrorTypes.includes(type));
      const canUseGrumman = moritani && Number(active.reserve) >= 8 && Number(active.reserve) <= 20 && state.moritaniGrummanUsedRound !== state.round;
      panel.innerHTML = canUseGrumman
        ? `<form class="phase-action-form" id="moritaniGrummanForm"><b>Грумман · высокий порог</b><small class="action-status">Один раз за фазу сбора пряности: добавьте жетон террора в крепость, где уже лежит жетон, или снимите жетон с поля; затем получите до 4 пряности из банка.</small><label>Действие<select name="action"><option value="add">Добавить жетон</option><option value="remove">Убрать жетон</option></select></label><label>Крепость<select name="site">${occupiedTokenSites.map((id) => `<option value="${safeText(id)}">${safeText(SITES.find((site) => site.id === id)?.name || id)}</option>`).join('')}</select></label>${availableTokenTypes.length ? `<label>Тип добавляемого жетона<select name="type">${availableTokenTypes.map((type) => `<option value="${safeText(type)}">${safeText(type)}</option>`).join('')}</select></label>` : ''}<button class="context-action" type="submit">Применить преимущество Груммана</button></form>`
        : '<div class="selection-note">Сбор пряности: действия Моретани по Грумману доступны при 8–20 войсках в резерве.</div>';
      const grummanForm = $('moritaniGrummanForm');
      if (grummanForm) grummanForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const form = new FormData(grummanForm);
        const result = DuneModel.useMoritaniGrummanHighThreshold(state, String(form.get('action')), String(form.get('site')), String(form.get('type') || ''), SITES);
        if (!result.ok) { showToast('Преимущество Груммана не может быть применено к выбранной области.'); return; }
        addLog(`Моретани ${result.action === 'add' ? `добавили жетон «${result.tokenType}»` : 'убрали жетон террора'} в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}» и получили ${result.gained} пряности из банка.`);
        render();
      });
      return;
    }
    if (state.phase === 7) {
      // Discovery tokens: a faction with forces in the territory may look at and
      // reveal a face-down token during Spice Collection (Ecaz & Moritani p. 12).
      const candidates = (state.discoveryOnMap || []).filter((entry) => !entry.revealed
        && (state.armies[entry.siteId] || []).some((army) => army.faction === active.faction && army.count > 0));
      const inspectable = (state.discoveryOnMap || []).filter((entry) => !entry.revealed
        && ((entry.type === 'hiereg' && active.faction === 'fremen') || (entry.type === 'smuggler' && active.faction === 'guild')));
      if (candidates.length || inspectable.length) {
        const options = candidates.map((entry) => `<option value="${safeText(entry.siteId)}">${safeText(SITES.find((site) => site.id === entry.siteId)?.name || entry.siteId)}</option>`).join('');
        panel.innerHTML = `<div class="action-player-title">Открытия · ${safeText(faction(active.faction).name)}</div><div class="auction-summary">Жетоны открытий лежат лицом вниз. Фракция с силами в области может посмотреть жетон и открыть его — локации остаются на карте, награды срабатывают сразу.</div>${options ? `<form class="phase-action-form" id="discoveryRevealForm"><label>Область<select name="site">${options}</select></label><button class="context-action" type="submit">Открыть жетон</button></form>` : '<div class="selection-note">Открывать нечего — жетонов в ваших областях нет.</div>'}${inspectable.length ? `<div class="auction-summary">Доступно тайное знание жетонов: ${inspectable.map((entry) => safeText(SITES.find((site) => site.id === entry.siteId)?.name || entry.siteId)).join(' · ')}</div><form class="phase-action-form" id="discoveryPeekForm"><b>Тайный осмотр</b><small class="action-status">Фримены могут тайно осмотреть жетон Хиерега, Гильдия — жетон контрабандиста, не открывая его.</small><label>Жетон<select name="site">${inspectable.map((entry) => `<option value="${safeText(entry.siteId)}">${safeText(SITES.find((site) => site.id === entry.siteId)?.name || entry.siteId)}</option>`).join('')}</select></label><button class="context-action" type="submit">Посмотреть тайно</button></form>` : ''}`;
        const peekForm = $('discoveryPeekForm');
        if (peekForm) peekForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const siteId = String(new FormData(peekForm).get('site'));
          const result = DuneModel.peekDiscoveryToken(state, active.faction, siteId);
          if (!result.ok) { showToast('Этот жетон тайно осмотреть нельзя.'); return; }
          addLog(`«${faction(active.faction).name}» тайно осмотрели жетон в «${SITES.find((site) => site.id === siteId)?.name || siteId}»: ${result.token.name}. Показывается только вам.`);
          showToast(`Жетон: ${result.token.name}`);
        });
        const form = $('discoveryRevealForm');
        if (form) form.addEventListener('submit', (event) => {
          event.preventDefault();
          const siteId = String(new FormData(form).get('site'));
          const result = DuneModel.revealDiscoveryToken(state, active.faction, siteId, SITES);
          if (!result.ok) { showToast('Жетон нельзя открыть сейчас.'); return; }
          addLog(`Открыт жетон «${result.token.name}» в «${SITES.find((site) => site.id === siteId)?.name || siteId}».`);
          render();
        });
        return;
      }
    }
    if (state.phase === 8) {
      const tleilaxu = active.faction === 'tleilaxu' ? active : null;
      const dancers = tleilaxu && !tleilaxu.faceDancerRedrawUsedThisRound ? (tleilaxu.faceDancers || []) : [];
      const dancerFormHtml = dancers.length && !state.winner
        ? `<form class="phase-action-form" id="faceDancerRedrawForm"><b>Пауза Ментата · Face Dancer</b><small class="action-status">Один раз за эту паузу верните одну нераскрытую карту Face Dancer в колоду предателей, перемешайте и возьмите верхнюю карту.</small><label>Вернуть в колоду<select name="cardId">${dancers.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(faction(card.faction).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Обновить Face Dancer</button></form>` : '';
      const inflationFormHtml = active.faction === 'choam' && !state.choamInflationUsed && !state.winner
        ? `<form class="phase-action-form" id="choamInflationForm"><b>CHOAM · Inflation</b><small class="action-status">Установите токен на следующий раунд: Charity будет удвоена или отменена. На стороне Double запрещены взятки.</small><label>Режим<select name="mode"><option value="double">Удвоить Charity</option><option value="cancel">Отменить Charity</option></select></label><button class="context-action" type="submit">Установить Inflation на следующий раунд</button></form>` : '';
      const inflationStatus = active.faction === 'choam' && state.choamInflation
        ? `<div class="auction-summary">Токен Inflation: ${state.choamInflation.mode === 'double' ? 'Double' : 'Cancel'}${state.choamInflation.flipped ? ' · уже перевёрнут' : ''}.</div>` : '';
      const moritani = active.faction === 'moritani' ? active : null;
      const terrorSites = SITES.filter((site) => site.city && site.id !== 'hidden-mobile-stronghold' && !state.moritaniAftermathSites.includes(site.id) && !state.moritaniTerrorTokens.some((token) => token.siteId === site.id));
      const availableTerrorTypes = DuneModel.MORITANI_TERROR_TYPES.filter((type) => !state.moritaniTerrorTokens.some((token) => token.type === type) && !state.moritaniSpentTerrorTypes.includes(type));
      const moritaniTraitorMarkers = state.moritaniRevealedTraitors?.length ? `<div class="auction-summary">Предатели, раскрытые Моретани: ${state.moritaniRevealedTraitors.map((marker) => `${safeText(marker.name)} · ${safeText(faction(marker.faction).name)}`).join(' / ')}.</div>` : '';
      const terrorPlacementHtml = moritani && !state.winner && state.moritaniTerrorUsedRound !== state.round
        ? `<form class="phase-action-form" id="moritaniTerrorPlacementForm"><b>Моретани · террор</b><small class="action-status">Один раз за Паузы Ментата: тайно поставьте жетон в свободную крепость либо переместите уже размещённый. Террорные жетоны не уничтожаются бурей или атомикой.</small><label>Крепость<select name="site">${terrorSites.map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label>${availableTerrorTypes.length ? `<label>Новый жетон<select name="type">${availableTerrorTypes.map((type) => `<option value="${safeText(type)}">${safeText(({ ambush: 'Засада', assassination: 'Убийство', atomics: 'Атомика', extortion: 'Вымогательство', robbery: 'Ограбление', sabotage: 'Саботаж', 'sneak-attack': 'Скрытая атака' })[type])}</option>`).join('')}</select></label><button class="context-action" type="submit" name="mode" value="place">Поставить жетон</button>` : ''}${state.moritaniTerrorTokens.length ? `<label>Переместить жетон<select name="source">${state.moritaniTerrorTokens.map((token) => `<option value="${safeText(token.siteId)}">${safeText(({ ambush: 'Засада', assassination: 'Убийство', atomics: 'Атомика', extortion: 'Вымогательство', robbery: 'Ограбление', sabotage: 'Саботаж', 'sneak-attack': 'Скрытая атака' })[token.type])} · ${safeText(SITES.find((site) => site.id === token.siteId)?.name || token.siteId)}</option>`).join('')}</select></label><button class="text-action" type="submit" name="mode" value="move">Переместить выбранный жетон</button>` : ''}</form>` : '';
      panel.innerHTML = `${moritaniTraitorMarkers}${inflationFormHtml}${inflationStatus}${dancerFormHtml}${terrorPlacementHtml}${moritaniTraitorMarkers || inflationFormHtml || inflationStatus || dancerFormHtml || terrorPlacementHtml ? '' : '<div class="selection-note">Пауза Ментата: проверьте исход партии и завершите раунд.</div>'}`;
      const terrorPlacementForm = $('moritaniTerrorPlacementForm');
      if (terrorPlacementForm) terrorPlacementForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const form = new FormData(terrorPlacementForm);
        const mode = event.submitter?.value || 'place';
        const siteId = String(form.get('site') || '');
        const type = mode === 'move' ? state.moritaniTerrorTokens.find((token) => token.siteId === String(form.get('source')))?.type : String(form.get('type') || '');
        const result = DuneModel.placeMoritaniTerror(state, siteId, type, SITES, mode === 'move' ? String(form.get('source') || '') : null);
        if (!result.ok) { showToast(({ used: 'Моретани уже использовали террор в этой Паузе Ментата.', occupied: 'В этой крепости уже есть жетон террора.', unavailable: 'Этот жетон уже находится на карте.', site: 'Выберите свободную крепость.' })[result.reason] || 'Не удалось разместить жетон террора.'); return; }
        const label = ({ ambush: 'Засада', assassination: 'Убийство', atomics: 'Атомика', extortion: 'Вымогательство', robbery: 'Ограбление', sabotage: 'Саботаж', 'sneak-attack': 'Скрытая атака' })[result.placed || result.moved];
        addLog(`Моретани ${result.moved ? 'переместили' : 'тайно разместили'} жетон «${label}» в «${SITES.find((site) => site.id === siteId)?.name || siteId}».`);
        render();
      });
      const inflationForm = $('choamInflationForm');
      if (inflationForm) inflationForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const mode = String(new FormData(inflationForm).get('mode'));
        const result = DuneModel.placeChoamInflation(state, mode);
        if (!result.ok) { showToast('Токен CHOAM Inflation нельзя установить сейчас.'); return; }
        addLog(`CHOAM установили Inflation: Charity следующего раунда будет ${mode === 'double' ? 'удвоена' : 'отменена'}.`);
        render();
      });
      const redrawForm = $('faceDancerRedrawForm');
      if (redrawForm) redrawForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const cardId = String(new FormData(redrawForm).get('cardId'));
        const result = DuneModel.refreshTleilaxuFaceDancerAtMentatPause(state, cardId);
        if (!result.ok) { showToast('Не удалось обновить карту Face Dancer.'); return; }
        addLog('Тлейлаксу обменяли нераскрытого Face Dancer во время паузы Ментата.');
        showToast(`Новая карта Face Dancer: ${result.replacement}.`);
        render();
      });
      return;
    }
    if (active.movementDone) {
      panel.innerHTML = '<div class="selection-note">Ход в фазе движения завершён. Передайте ход следующей фракции.</div>';
      return;
    }
    const options = SITES.map((site) => `<option value="${site.id}">${safeText(site.name)}${site.city ? ' · крепость' : ''}</option>`).join('');
    const spiceVisionButton = active.faction === 'atreides' ? '<button class="text-action" type="button" id="atreidesSpiceVision">Посмотреть верхнюю карту пряности</button>' : '';
    const sources = SITES.filter((site) => (state.armies[site.id] || []).some((army) => army.faction === active.faction && army.count > 0));
    const sourceOptions = sources.map((site) => `<option value="${site.id}">${safeText(site.name)}</option>`).join('');
    const solarisForShip = active.faction !== 'guild' ? (active.hand || []).find((card) => (card.type === 'action' && card.id.startsWith('solaris')) || (active.faction === 'bene-gesserit' && card.type === 'worthless')) : null;
    const solarisShipmentOption = solarisForShip ? `<label class="check-row"><input type="checkbox" name="solarisCardId" value="${safeText(solarisForShip.id)}"> ${active.faction === 'bene-gesserit' && solarisForShip.type === 'worthless' ? 'Трансмутировать карту: тарифы Гильдии, платёж в банк' : 'Сыграть Solaris: тарифы Гильдии, платёж в банк'}</label>` : '';
    const ship = active.shipmentUsed ? '<small class="action-status">Высадка выполнена</small>' : `<form class="phase-action-form" id="shipForm"><b>Высадка из резерва</b><label>Область<select name="site">${options}</select></label>${active.faction === 'ixians' ? `<label>Тип войск<select name="ixianForceType"><option value="suboid"${active.suboidReserve > 0 ? ' selected' : ''} ${active.suboidReserve > 0 ? '' : 'disabled'}>Субоид · в резерве ${active.suboidReserve}</option><option value="cyborg"${active.suboidReserve <= 0 && active.cyborgReserve > 0 ? ' selected' : ''} ${active.cyborgReserve > 0 ? '' : 'disabled'}>Киборг · в резерве ${active.cyborgReserve}</option></select></label>` : ''}<label>Войск<input name="count" type="number" min="1" max="${active.faction === 'ixians' ? Math.max(active.cyborgReserve, active.suboidReserve) : active.reserve}" value="${Math.min(3, active.faction === 'ixians' ? Math.max(active.cyborgReserve, active.suboidReserve) : active.reserve)}" required></label>${active.faction === 'fremen' && active.fedaykinReserve ? `<label>Федайкинов (из ${active.fedaykinReserve} в резерве)<input name="fedaykinCount" type="number" min="0" max="${Math.min(active.reserve, active.fedaykinReserve)}" value="0" required></label>` : ''}${solarisShipmentOption}${active.faction === 'fremen' ? '<small class="action-status">Фримены могут высаживаться бесплатно в пределах двух территорий от Великой равнины; при высадке в бурю половина отряда (округляя вверх) попадёт в Баки.</small>' : ''}<button class="context-action" type="submit">Высадить войска</button><button class="text-action" type="button" data-skip="shipment">Пропустить высадку</button></form>`;
    const noFieldForm = (() => {
      if (active.faction !== 'richese' || active.shipmentUsed) return '';
      const values = DuneModel.richeseNoFieldAvailable(state);
      if (!values || !values.length) return '';
      if (state.richeseNoFieldBlockedRound === state.round) return '<div class="auction-summary">Karama заблокировала No-Field жетоны в этом раунде.</div>';
      if ((state.noFieldTokens || []).length) return '<div class="auction-summary">Жетон No-Field уже лежит на карте: до раскрытия он считается одной силой.</div>';
      const allies = state.players.filter((entry) => entry.faction !== 'richese' && DuneModel.allied('richese', entry.faction, state.alliances));
      return `<form class="phase-action-form" id="noFieldForm"><b>Ричез · No-Field</b><small class="action-status">Высадка одним жетоном лицом вниз вместо обычных войск: до раскрытия он считается одной силой, а при раскрытии даёт 0, 3 или 5 сил из резерва.</small><label>Область<select name="site">${options}</select></label><label>Жетон<select name="value">${values.map((value) => `<option value="${value}">No-Field ${value}</option>`).join('')}</select></label>${allies.length ? `<label>Оплату вносит<select name="alliedFaction"><option value="">Ричез</option>${allies.map((entry) => `<option value="${safeText(entry.faction)}">${safeText(faction(entry.faction).name)} · союзник</option>`).join('')}</select></label>` : ''}<button class="context-action" type="submit">Высадить жетон No-Field</button></form>`;
    })();
    const harjCard = (active.hand || []).find((card) => card.type === 'action' && card.id.startsWith('harj'));
    const harjButton = harjCard && active.movementExecutedThisTurn && !active.harjUsedThisTurn && !active.harjMovementReady ? '<button class="context-action" type="button" id="playHarj">Сыграть Harj · дополнительное перемещение</button>' : '';
    const movementAvailable = !active.movementUsed || active.harjMovementReady;
    const maxIxianCyborgs = sources.length ? Math.max(...sources.map((site) => Number((state.armies[site.id] || []).find((army) => army.faction === 'ixians')?.cyborgCount) || 0)) : 0;
    const maxIxianSuboids = sources.length ? Math.max(...sources.map((site) => Number((state.armies[site.id] || []).find((army) => army.faction === 'ixians')?.suboidCount) || 0)) : 0;
    const move = !movementAvailable ? '<small class="action-status">Перемещение выполнено</small>' : sources.length ? `<form class="phase-action-form" id="moveForm"><b>${active.harjMovementReady ? 'Дополнительное перемещение Harj' : 'Перемещение отряда'}</b><label>Откуда<select name="from">${sourceOptions}</select></label><label>Куда<select name="to">${options}</select></label>${active.faction === 'ixians' ? `<label>Киборгов переместить<input name="ixianCyborgCount" type="number" min="0" max="${maxIxianCyborgs}" value="0" required></label><label>Субоидов переместить<input name="ixianSuboidCount" type="number" min="0" max="${maxIxianSuboids}" value="0" required></label><small class="action-status">Киборги движутся на 2 области; субоиды — на 2 только вместе с киборгами, иначе на 1.</small>` : `<label>Войск<input name="count" type="number" min="1" max="${Math.max(...sources.map((site) => (state.armies[site.id] || []).find((army) => army.faction === active.faction).count))}" value="1" required></label>`}${active.faction === 'fremen' && sources.some((site) => ((state.armies[site.id] || []).find((army) => army.faction === active.faction)?.fedaykinCount || 0) > 0) ? `<label>Федайкинов (до ${Math.max(...sources.map((site) => Number((state.armies[site.id] || []).find((army) => army.faction === active.faction)?.fedaykinCount) || 0))})<input name="fedaykinCount" type="number" min="0" max="${Math.max(...sources.map((site) => Number((state.armies[site.id] || []).find((army) => army.faction === active.faction)?.fedaykinCount) || 0))}" value="0" required></label>` : ''}${active.faction === 'fremen' ? '<small class="action-status">Фримены могут пройти 2 территории; в бурю — на 1 территорию с половинными потерями. После Nexus на черве едут только силы, пережившие его появление; союзнику Фрименов нужно разрешение на поездку.</small>' : ''}<button class="context-action" type="submit">Переместить силы</button><button class="text-action" type="button" data-skip="movement">Пропустить перемещение</button></form>` : '<small class="action-status">На карте нет войск для перемещения.</small>';
    const greatMakerReserveRideForm = active.faction === 'fremen' && state.greatMakerWormRideRound === state.round
      && active.reserve > 0 && active.greatMakerReservesRiddenRound !== state.round
      ? `<form class="phase-action-form" id="greatMakerReserveRideForm"><b>Great Maker · резервы Фрименов</b><small class="action-status">Карта позволяет Фрименам отправить любое число резервов верхом на черве. В буре половина отряда (округляя вверх) потеряется.</small><label>Куда ехать<select name="site">${options}</select></label><label>Резервы (до ${active.reserve})<input name="count" type="number" min="1" max="${active.reserve}" value="${Math.min(3, active.reserve)}" required></label><button class="context-action" type="submit">Отправить резервы на черве</button></form>` : '';
    const ixianStrongholdArmy = active.faction === 'ixians' && (state.armies['hidden-mobile-stronghold'] || []).find((army) => army.faction === 'ixians' && army.count > 0);
    const ixianKaramaCard = active.faction === 'ixians' && !state.ixianStrongholdKaramaUsed
      ? (active.hand || []).find((card) => card.id.startsWith('karama') && card.type === 'action') : null;
    const ixianKaramaMoveHtml = ixianStrongholdArmy && ixianKaramaCard && state.hiddenMobileStrongholdSiteId && !state.ixianStrongholdKaramaUsed
      ? `<form class="phase-action-form" id="ixianStrongholdKaramaForm"><b>Иксиане · сила Karama</b><small class="action-status">Один раз за игру сыграйте Karama, чтобы переместить скрытую крепость на 1–2 территории в свой ход; пряность собирается обычным образом. Это не расходует обычное перемещение.</small><label>Шаг 1<select name="step1" required><option value="">Остановиться</option>${mobileRouteChoices.map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label><label>Шаг 2 · необязательно<select name="step2"><option value="">Не идти дальше</option>${mobileRouteChoices.map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Сыграть Karama и переместить</button></form>` : '';
    const choamSpyTargets = active.faction === 'choam'
      ? state.players.filter((entry) => entry.faction !== 'choam' && !(state.choamTupileSpiedFactions || []).includes(entry.faction))
      : [];
    const choamSpyHtml = active.faction === 'choam' && choamSpyTargets.length
      && DuneModel.lowThresholdActive(state, 'choam')
      && (DuneModel.homeworldOccupier(state, 'choam') || Object.keys(DuneModel.HOMEWORLDS).some((id) => id !== 'choam' && DuneModel.homeworldsFor(id, state).some((world) => (state.homeworldForces?.[DuneModel.homeworldStateKey(world.id, id)] || []).some((group) => group.faction === 'choam' && group.count > 0))))
      ? `<form class="phase-action-form" id="choamTupileSpyForm"><b>CHOAM · Тупиле, низкий порог</b><small class="action-status">Раз за фракцию CHOAM может узнать её запас пряности и число оружий/защит в руке.</small><label>Фракция<select name="target">${choamSpyTargets.map((entry) => `<option value="${safeText(entry.faction)}">${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Узнать сведения</button></form>`
      : '';
    const homeworldShip = homeworldPhasePanel(active);
    const homeworldBattle = homeworldBattlePanel();
    const homeworldTransfer = homeworldTransferPanel(active);
    // Bene Gesserit Spiritual Advisors: one free advisor when somebody ships, and the
    // pre-movement flip of advisors already on the board back into fighters.
    const bgAdvisorSites = active.faction === 'bene-gesserit'
      ? [...new Set((state.bgAdvisorOpportunities || []).filter((entry) => entry.round === state.round).map((entry) => entry.siteId))] : [];
    const bgAdvisorHtml = bgAdvisorSites.length ? `<form class="phase-action-form" id="bgAdvisorForm"><b>Бене Гессерит · Духовные советники</b><small class="action-status">Другая фракция высадилась на Дюну: можно бесплатно развернуть одного советника из резерва в той же области или обратить там своих бойцов в советников.</small><label>Область<select name="site">${bgAdvisorSites.map((siteId) => `<option value="${safeText(siteId)}">${safeText(SITES.find((site) => site.id === siteId)?.name || siteId)}</option>`).join('')}</select></label><label class="check-row"><input type="checkbox" name="flip"> Обратить одного бойца в советника (вместо резерва)</label><button class="context-action" type="submit">Развернуть советника</button></form>` : '';
    // Guild Troop Carrier: cross-ship between territories or fly forces back to the
    // reserves instead of shipping from off-planet.
    const guildArmies = (state.armies && Object.entries(state.armies)) || [];
    const guildSources = active.faction === 'guild' && !active.shipmentUsed
      ? guildArmies.filter(([, list]) => list.some((army) => army.faction === 'guild' && army.count > 0)) : [];
    const troopCarrierHtml = guildSources.length ? `<form class="phase-action-form" id="troopCarrierForm"><b>Гильдия · Troop Carrier</b><small class="action-status">Вместо высадки из резерва перебросьте силы между территориями или верните их в резерв. Цена — половина обычного тарифа с округлением вверх.</small><label>Откуда<select name="from">${guildSources.map(([siteId, list]) => `<option value="${safeText(siteId)}">${safeText(SITES.find((site) => site.id === siteId)?.name || siteId)} · ${list.find((army) => army.faction === 'guild').count}</option>`).join('')}</select></label><label>Куда<select name="to"><option value="__reserves">В резерв (вне Дюны)</option>${SITES.filter((site) => site.sector !== state.stormSector && site.id !== 'hidden-mobile-stronghold').map((site) => `<option value="${safeText(site.id)}">${safeText(site.name)}</option>`).join('')}</select></label><label>Войск<input name="count" type="number" min="1" value="1" required></label><button class="context-action" type="submit">Перебросить</button></form>` : '';
    const guildFoldSpaceAvailable = state.phase === 5 && active.faction !== 'guild'
      && state.players.some((entry) => entry.faction === 'guild' && !entry.movementDone)
      && state.guildFoldSpaceBlockedRound !== state.round && state.guildFoldSpaceTakenRound !== state.round;
    panel.innerHTML = `<div class="action-player-title">Ход фракции <b>${safeText(faction(active.faction).name)}</b></div>${bgAdvisorHtml}${spiceVisionButton}${ship}${noFieldForm}${harjButton}${move}${troopCarrierHtml}${guildFoldSpaceAvailable ? '<button class="text-action" id="guildFoldSpaceButton">Гильдия · Fold Space: сыграть вне очереди</button>' : ''}${greatMakerReserveRideForm}${ixianKaramaMoveHtml}${homeworldTransfer}${homeworldShip}${homeworldBattle}${choamSpyHtml}<button class="context-action turn-done" id="finishMovementTurn">Завершить ход фракции <b>→</b></button>`;
    const bgAdvisorForm = $('bgAdvisorForm');
    if (bgAdvisorForm) bgAdvisorForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(bgAdvisorForm);
      const result = DuneModel.deployBeneGesseritAdvisor(state, String(form.get('site')), { flipFighters: form.get('flip') === 'on' });
      if (!result.ok) { showToast(({ reserve: 'В резерве нет сил для советника.', fighters: 'В этой области нет бойцов для обращения.', opportunity: 'Сейчас нельзя развернуть советника.' })[result.reason] || 'Не удалось развернуть советника.'); return; }
      addLog(`Бене Гессерит развернули советника в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}»${result.fromReserve ? ' из резерва' : ' обратив бойца'}. Всего советников: ${DuneModel.beneGesseritAdvisorCount(state)}.`);
      render();
    });
    const troopCarrierForm = $('troopCarrierForm');
    if (troopCarrierForm) troopCarrierForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(troopCarrierForm);
      const toSite = String(form.get('to') || '');
      const toReserves = toSite === '__reserves';
      const result = DuneModel.troopCarrier(state, active.faction, {
        fromSiteId: String(form.get('from') || ''), toSiteId: toReserves ? null : toSite,
        count: Number(form.get('count')), toReserves, sites: SITES,
      });
      if (!result.ok) { showToast(({ spice: `Не хватает пряности: нужно ${result.cost}.`, used: 'Высадка уже выполнена.', blocked: 'Туда нельзя перебросить силы.', count: 'Проверьте число войск.' })[result.reason] || 'Переброска невозможна.'); return; }
      addLog(`Гильдия: Troop Carrier — ${result.count} сил ${result.toReserves ? 'вернулись в резерв' : `переброшены в «${SITES.find((site) => site.id === result.toSiteId)?.name || result.toSiteId}»`} за ${result.cost} пряности.`);
      render();
    });
    const guildFoldSpaceButton = $('guildFoldSpaceButton');
    if (guildFoldSpaceButton) guildFoldSpaceButton.addEventListener('click', () => {
      const result = DuneModel.takeGuildFoldSpace(state);
      if (!result.ok) { showToast('Fold Space сейчас недоступен.'); return; }
      const guildIndex = state.players.findIndex((entry) => entry.faction === 'guild');
      if (guildIndex >= 0) {
        state.active = guildIndex;
        addLog('Гильдия используют Fold Space и берут ход в фазе движения вне очереди.');
      }
      render();
    });
    const choamSpyForm = $('choamTupileSpyForm');
    if (choamSpyForm) choamSpyForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const target = String(new FormData(choamSpyForm).get('target'));
      const result = DuneModel.choamTupileSpy(state, target);
      if (!result.ok) { showToast('Сейчас нельзя использовать шпионаж Тупиле: нужен низкий порог и присутствие на чужом родном мире.'); return; }
      addLog(`CHOAM шпионят за «${safeText(faction(result.faction).name)}»: пряности ${result.spice}, оружий ${result.weapons}, защит ${result.defenses}.`);
      render();
    });
    const homeworldShipForm = $('homeworldShipForm');
    if (homeworldShipForm) homeworldShipForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(homeworldShipForm);
      const result = DuneModel.shipToHomeworld(state, active.faction, String(form.get('target')), Number(form.get('count')), {
        fromHomeworld: String(form.get('fromHomeworld') || '') || null,
      });
      if (!result.ok) {
        showToast(({
          timing: 'Перевозка на родной мир доступна только в фазе высадки.',
          count: 'Укажите число сил.', reserve: `В резерве недостаточно сил${result.available ? `: доступно ${result.available}` : ''}.`,
          spice: `Не хватает пряности: нужно ${result.cost}.`, used: 'Высадка уже выполнена.',
          ally: 'Нельзя высаживаться на родной мир союзника.', 'own-homeworld': 'Со своего Арракиса нельзя высаживаться на собственный родной мир — только Гильдия и только как межпланетную перевозку.',
          source: 'Не найден исходный родной мир.',
        })[result.reason] || 'Перевозка на родной мир не удалась.');
        return;
      }
      addLog(`${faction(active.faction).name} отправили ${result.count} сил на «${safeText(DuneModel.homeworldById(result.world, state)?.name || result.homeworld)}» за ${result.cost} пряности${result.occupier ? `; оккупант — ${safeText(faction(result.occupier).name)}` : ''}.`);
      render();
    });
    const homeworldTransferForm = $('homeworldTransferForm');
    if (homeworldTransferForm) homeworldTransferForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(homeworldTransferForm);
      const result = DuneModel.moveBetweenHomeworlds(state, active.faction, String(form.get('from')), String(form.get('to')), Number(form.get('count')));
      if (!result.ok) {
        showToast(({ timing: 'Перенос между родными мирами выполняется в фазе высадки.', 'same-world': 'Выберите два разных мира.', world: 'Это не ваши родные миры.', reserve: `На карте «откуда» столько сил нет${result.available !== undefined ? `: доступно ${result.available}` : ''}.`, count: 'Укажите число сил.', used: 'Перемещение уже выполнено в этом ходу.' })[result.reason] || 'Перенос не удался.');
        return;
      }
      addLog(`Император перенёс ${result.count} сил с «${safeText(DuneModel.homeworldById(result.from, state)?.name || result.from)}» на «${safeText(DuneModel.homeworldById(result.to, state)?.name || result.to)}».`);
      render();
    });
    const homeworldBattleForm = $('homeworldBattleForm');
    if (homeworldBattleForm) homeworldBattleForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(homeworldBattleForm);
      const targetWorld = String(form.get('target'));
      const owner = DuneModel.homeworldOwner(targetWorld, state);
      const intruder = (state.homeworldForces?.[DuneModel.homeworldStateKey(targetWorld, owner)] || [])
        .find((group) => group.count > 0 && group.faction !== owner);
      const result = DuneModel.resolveHomeworldBattle(state, targetWorld, {
        [owner]: { dial: Number(form.get('nativeDial')), lasgun: form.get('lasgun') === 'on' || form.get('lasgun') === 'true' },
        [intruder?.faction]: { dial: Number(form.get('intruderDial')), shield: form.get('intruderShield') === 'on' || form.get('intruderShield') === 'true' },
      });
      if (!result.ok) {
        showToast(({ dial: 'Колесо не может превышать доступные силы.', ally: 'Союзники не сражаются на родном мире.', occupier: 'На родном мире должен быть ровно один чужой отряд.' })[result.reason] || 'Бой на родном мире не удался.');
        return;
      }
      const worldName = DuneModel.homeworldById(result.world, state)?.name || result.homeworld;
      addLog(result.explosion
        ? `Взрыв на «${safeText(worldName)}»: хозяин потерял ${result.nativeLoss} сил, отряд оккупанта уничтожен.`
        : `Бой на «${safeText(worldName)}»: победили ${safeText(faction(result.winner).name)} (${result.scores[result.homeworld]} против ${result.scores[intruder.faction]}); потери хозяина ${result.nativeLoss}, оккупанта ${result.intruderLoss}.`);
      render();
    });
    const ixianKaramaForm = $('ixianStrongholdKaramaForm');
    if (ixianKaramaForm) ixianKaramaForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(ixianKaramaForm);
      const selected = [form.get('step1'), form.get('step2')].map((value) => String(value || ''));
      const gap = selected.findIndex((value) => !value);
      if (gap === 0 || gap > 0 && selected.slice(gap + 1).some(Boolean)) { showToast('Укажите последовательные шаги без пропусков.'); return; }
      const path = selected.slice(0, gap < 0 ? selected.length : gap);
      if (DuneModel.interceptChoamKullWahad(state, 'ixians', ixianKaramaCard.id)) {
        showToast('CHOAM отменили силу Karama; карта Кулл-Вахад сброшена, Karama осталась в руке.');
        render();
        return;
      }
      const result = DuneModel.moveIxianHiddenStronghold(state, path, SITES, { karamaCardId: ixianKaramaCard.id });
      if (!result.ok) { showToast(result.reason === 'path' ? 'Маршрут должен проходить по соседним территориям без повторов.' : 'Силу Karama нельзя применить к этому перемещению.'); return; }
      syncHiddenMobileStrongholdSite();
      addLog(`Иксиане сыграли Karama и переместили скрытую крепость в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}»${result.spiceCollected ? `, собрав ${result.spiceCollected} пряности.` : '.'}`);
      render();
    });
    const spiceVisionControl = $('atreidesSpiceVision');
    if (spiceVisionControl) spiceVisionControl.addEventListener('click', () => {
      const result = DuneModel.peekSpiceBlow(state, 'atreides');
      if (!result.ok) { showToast(result.reason === 'threshold' ? 'Каландан на низком пороге: Spice Vision недоступен.' : 'Колода пряности пуста.'); return; }
      const card = result.card;
      const description = card.site ? `${SITES.find((site) => site.id === card.site)?.name || card.site} · ${card.spice} пряности` : card.worm ? 'Шай-Хулуд' : card.littleMaker ? 'Little Maker' : card.greatMaker ? 'Great Maker · Sandworm Alert' : 'карта пряности';
      showToast(`Атрейдесы видят верхнюю карту: ${description}.`);
    });
    const playHarj = $('playHarj');
    if (playHarj) playHarj.addEventListener('click', () => {
      const result = DuneModel.playHarj(state, active.faction, harjCard.id);
      if (!result.ok) { showToast('Harj можно сыграть только после выполненного перемещения в этот ход.'); return; }
      addLog(`${faction(active.faction).name}: сыграна Harj — доступно дополнительное перемещение.`);
      render();
    });
    const noFieldFormEl = $('noFieldForm');
    if (noFieldFormEl) noFieldFormEl.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(noFieldFormEl);
      const result = DuneModel.shipWithNoField(state, 'richese', String(form.get('site')), SITES, {
        value: Number(form.get('value')), alliedFaction: String(form.get('alliedFaction') || '') || null,
      });
      if (!result.ok) {
        showToast(({ timing: 'No-Field доступен только в фазе высадки.', used: 'Высадка уже выполнена.', spice: `Не хватает пряности: нужно ${result.cost}.`, storm: 'Нельзя высаживаться в бурю.', blocked: 'Область недоступна.', karama: 'Karama заблокировала No-Field.', ally: 'Это не ваш союзник.' })[result.reason] || 'Не удалось высадить жетон No-Field.');
        return;
      }
      addLog(`Ричез высадили жетон No-Field ${result.value} в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}» за ${result.cost} пряности.`);
      render();
    });
    const shipForm = $('shipForm');
    if (shipForm) shipForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(shipForm);
      const result = DuneModel.shipForces(state, active.faction, form.get('site'), Number(form.get('count')), SITES, Number(form.get('fedaykinCount')) || 0, { solarisCardId: String(form.get('solarisCardId') || '') || null, ixianForceType: String(form.get('ixianForceType') || '') || null });
      if (!result.ok) { showToast(({ reserve: 'Недостаточно войск в резерве.', spice: `Не хватает пряности: нужно ${result.cost}.`, used: 'Высадка уже выполнена в этом раунде.', blockade: 'Гильдия заблокировала вашу высадку до конца раунда.', blocked: 'Нельзя высадиться в бурю или переполненную крепость.', invalid: 'Проверьте число войск и область.' })[result.reason] || 'Высадка невозможна.'); return; }
      addLog(`${faction(active.faction).name}: высадка ${result.count} ${result.ixianForceType === 'cyborg' ? 'киборгов' : result.ixianForceType === 'suboid' ? 'субоидов' : 'войск'} в «${SITES.find((site) => site.id === form.get('site')).name}» за ${result.cost} пряности${result.solaris ? ' (тариф Solaris, платёж в банк)' : ''}.${result.stormLoss ? ` Буря отправила ${result.stormLoss} в Баки.` : ''}`);
      const beneIndex = state.players.findIndex((entry) => entry.faction === 'bene-gesserit');
      if (active.faction === 'ixians' && form.get('site') === 'hidden-mobile-stronghold' && beneIndex >= 0 && state.players[beneIndex].reserve > 0) {
        state.pendingIxianStrongholdAdvisor = { round: state.round, siteId: 'hidden-mobile-stronghold', returnActive: state.active };
        state.active = beneIndex;
        addLog('Бене Гессерит могут выбрать бесплатного советника для сопровождения этой высадки.');
        render();
        return;
      }
      if (result.terror) addLog(`Сработал скрытый жетон террора Моретани в «${SITES.find((site) => site.id === result.terror.siteId)?.name || result.terror.siteId}».`);
      if (result.ambassador) addLog(`Сработал жетон посла «${faction(result.ambassador).name}» в этой крепости; ожидается решение Эказ.`);
      render();
    });
    const greatMakerRideForm = $('greatMakerReserveRideForm');
    if (greatMakerRideForm) greatMakerRideForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(greatMakerRideForm);
      const result = DuneModel.rideGreatMakerReserves(state, Number(form.get('count')), String(form.get('site')), SITES);
      if (!result.ok) {
        showToast(({ phase: 'Специальная поездка резервов доступна только Фрименам после Great Maker.', used: 'Резервы уже отправлены верхом на черве в этом раунде.', reserve: 'Количество резервов недоступно.', blocked: 'Нельзя прибыть в выбранную область.' })[result.reason] || 'Не удалось отправить резервы верхом на черве.');
        return;
      }
      addLog(`Фримены отправили ${result.count} резервных войск верхом на черве в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}».${result.stormLoss ? ` Буря поглотила ${result.stormLoss} войск.` : ''}`);
      render();
    });
    const moveForm = $('moveForm');
    if (moveForm) moveForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(moveForm);
      const ixianCyborgCount = Number(form.get('ixianCyborgCount')) || 0;
      const ixianSuboidCount = Number(form.get('ixianSuboidCount')) || 0;
      const moveCount = active.faction === 'ixians' ? ixianCyborgCount + ixianSuboidCount : Number(form.get('count'));
      const result = DuneModel.moveForces(state, active.faction, form.get('from'), form.get('to'), moveCount, SITES, Number(form.get('fedaykinCount')) || 0,
        active.faction === 'ixians' ? { ixianCyborgCount, ixianSuboidCount } : {});
      if (!result.ok) { showToast(({ range: `Дальность превышена: доступно ${result.range} область(и).`, 'worm-ride-forces': `На черве можно увезти не более ${result.available} сил, переживших его появление.`, used: 'Перемещение уже выполнено в этом раунде.', blocked: 'Путь закрыт бурей, крепость переполнена или туда нельзя войти союзникам.', storm: 'Нельзя выйти из области, накрытой бурей.', invalid: 'Проверьте область и количество войск.' })[result.reason] || 'Перемещение невозможно.'); return; }
      addLog(`${faction(active.faction).name}: перемещение ${active.faction === 'ixians' ? `${result.cyborgCount} киборгов и ${result.suboidCount} субоидов` : `${result.count} войск`}${result.wormRide ? ' верхом на черве после Nexus' : ` (${result.distance} области)`} из «${SITES.find((site) => site.id === form.get('from')).name}» в «${SITES.find((site) => site.id === form.get('to')).name}».${result.stormLoss ? ` Буря отправила ${result.stormLoss} отрядов в Баки.` : ''}`);
      if (result.terror) addLog(`Сработал скрытый жетон террора Моретани в «${SITES.find((site) => site.id === result.terror.siteId)?.name || result.terror.siteId}».`);
      if (result.ambassador) addLog(`Сработал жетон посла «${faction(result.ambassador).name}» в этой крепости; ожидается решение Эказ.`);
      render();
    });
    panel.querySelectorAll('[data-skip]').forEach((button) => button.addEventListener('click', () => {
      if (button.dataset.skip === 'shipment') active.shipmentUsed = true;
      if (button.dataset.skip === 'movement') active.movementUsed = true;
      render();
    }));
    $('finishMovementTurn').addEventListener('click', passTurn);
  }

  function renderAnytimeCards() {
    const active = player();
    const panel = $('phaseActionPanel');
    if (!active || !panel || state.pendingIxianStrongholdAdvisor) return;
    if (state.pendingAtreidesGoldenPathReveal) return;
    if (state.pendingChoamDuplicateSale) {
      const choam = state.players.find((entry) => entry.faction === 'choam');
      const candidates = DuneModel.choamDuplicateCandidates(choam?.hand || []);
      panel.innerHTML = `<div class="action-player-title">Закрытие фазы · CHOAM</div><div class="auction-summary">Сбросьте одну или несколько лишних копий одинаковых карт. Оставьте хотя бы одну копию каждого вида; оплата — 3 пряности за карту.</div>${candidates.length ? `<form class="phase-action-form" id="choamDuplicateSaleForm"><label>Лишние дубликаты<select name="cardIds" multiple size="${Math.min(5, candidates.length)}">${candidates.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(card.type)}</option>`).join('')}</select></label><button class="context-action" type="submit">Сбросить выбранные</button></form>` : ''}<button class="text-action" id="skipChoamDuplicateSale">Продолжить без сброса</button>`;
      const finishPrompt = () => {
        const pending = state.pendingChoamDuplicateSale;
        state.choamDuplicatePromptSeen = `${pending.round}:${pending.phase}`;
        state.pendingChoamDuplicateSale = null;
        if (!beginChoamAllianceTradeAtPhaseEnd()) advanceResolvedPhase();
      };
      const duplicateForm = $('choamDuplicateSaleForm');
      if (duplicateForm) duplicateForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const cardIds = new FormData(duplicateForm).getAll('cardIds').map(String);
        const revealedNames = cardIds.map((id) => choam.hand.find((card) => card.id === id)?.name).filter(Boolean);
        const result = DuneModel.sellChoamDuplicateCards(state, cardIds);
        if (!result.ok) { showToast(result.reason === 'bank' ? 'В банке недостаточно пряности.' : 'Сбросьте только лишние дубликаты, сохранив по одной карте каждого вида.'); return; }
        addLog(`CHOAM раскрыли и сбросили: ${revealedNames.join(', ')}. Получено ${result.spice} пряностей.`);
        finishPrompt();
      });
      $('skipChoamDuplicateSale').addEventListener('click', finishPrompt);
      return;
    }
    if (state.pendingChoamWorthlessCancellation) {
      const pending = state.pendingChoamWorthlessCancellation;
      const karama = (active.hand || []).find((card) => card.type === 'action' && card.id.startsWith('karama'));
      const effectSummary = pending.effect === 'la-la-la'
        ? 'CHOAM сыграли La La La: ваша фракция не получит бесплатное возрождение в этой фазе.'
        : `CHOAM сыграли ${safeText(pending.cardName || 'Baliset / Jubba Cloak')}: ваша фракция не сможет перемещаться в «${safeText(SITES.find((site) => site.id === pending.site)?.name || pending.site)}» в этой фазе (высадка не блокируется).`;
      panel.innerHTML = `<div class="action-player-title">Ответ на CHOAM Worthless · ${safeText(faction(active.faction).name)}</div><div class="auction-summary">${effectSummary} Karama отменит эффект, но карта CHOAM останется сброшенной.</div>${karama ? '<button class="context-action" id="cancelChoamWorthless">Сыграть Karama и отменить эффект</button>' : ''}<button class="text-action" id="acceptChoamWorthless">${karama ? 'Не играть Karama' : 'Продолжить'}</button>`;
      const respond = (cardId = null) => {
        const result = DuneModel.resolveChoamWorthlessCancellation(state, active.faction, cardId);
        if (handleChoamKullBlocked(result)) return;
        if (!result.ok) { showToast('Ответ на эффект CHOAM больше не ожидается.'); return; }
        if (pending.effect === 'la-la-la') {
          if (result.cancelled) addLog(`${faction(active.faction).name} сыграли Karama и отменили La La La; карта CHOAM остаётся сброшенной.`);
          else addLog(`${faction(active.faction).name} не стали отменять La La La; бесплатное возрождение заблокировано до конца фазы.`);
        } else if (result.cancelled) addLog(`${faction(active.faction).name} сыграли Karama и отменили ${pending.cardName}; карта CHOAM остаётся сброшенной.`);
        else addLog(`${faction(active.faction).name} не стали отменять ${pending.cardName}; движение в «${SITES.find((site) => site.id === pending.site)?.name || pending.site}» запрещено до конца фазы.`);
        render();
      };
      const cancelButton = $('cancelChoamWorthless');
      if (cancelButton) cancelButton.addEventListener('click', () => respond(karama.id));
      $('acceptChoamWorthless').addEventListener('click', () => respond());
      return;
    }
    if (state.pendingChoamAllianceTrade) {
      const pending = state.pendingChoamAllianceTrade;
      const choam = state.players.find((entry) => entry.faction === 'choam');
      const ally = state.players.find((entry) => entry.faction === pending.ally);
      if (pending.stage === 'choam') {
        panel.innerHTML = `<div class="action-player-title">Обмен CHOAM · выбор карты</div><div class="auction-summary">CHOAM могут обменять одну карту с союзником «${safeText(faction(pending.ally).name)}». Обмен добровольный, обе фракции должны передать по одной карте.</div><form class="phase-action-form" id="choamAllianceOfferForm"><label>Карта CHOAM<select name="cardId">${(choam?.hand || []).map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(card.type)}</option>`).join('')}</select></label><button class="context-action" type="submit">Предложить карту</button></form><button class="text-action" id="declineChoamAllianceTrade">Пропустить обмен</button>`;
        const offerForm = $('choamAllianceOfferForm');
        offerForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const result = DuneModel.offerChoamAllianceTrade(state, String(new FormData(offerForm).get('cardId')));
          if (!result.ok) { showToast('Не удалось предложить карту для обмена.'); return; }
          addLog(`CHOAM предложили карту союзнику «${faction(result.ally).name}»; ожидается ответная карта.`);
          render();
        });
        $('declineChoamAllianceTrade').addEventListener('click', () => {
          DuneModel.declineChoamAllianceTrade(state);
          addLog('CHOAM пропустили обмен картами в конце фазы.');
          advanceResolvedPhase();
        });
      } else {
        const offered = choam?.hand?.find((card) => card.id === pending.choamCardId);
        panel.innerHTML = `<div class="action-player-title">Обмен CHOAM · ответ союзника</div><div class="auction-summary">Выберите одну Treachery-карту для обмена с CHOAM. Предложена карта: ${safeText(offered?.name || 'карта')}</div><form class="phase-action-form" id="choamAllianceAcceptForm"><label>Ваша карта<select name="cardId">${(ally?.hand || []).map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(card.type)}</option>`).join('')}</select></label><button class="context-action" type="submit">Обменять карты</button></form><button class="text-action" id="declineChoamAllianceTrade">Отклонить предложение</button>`;
        const acceptForm = $('choamAllianceAcceptForm');
        acceptForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const result = DuneModel.completeChoamAllianceTrade(state, active.faction, String(new FormData(acceptForm).get('cardId')));
          if (!result.ok) { showToast('Не удалось завершить обмен картами.'); return; }
          addLog(`CHOAM обменялись картами с союзником «${faction(result.ally).name}»: «${result.choamCard}» ↔ «${result.allyCard}».`);
          advanceResolvedPhase();
        });
        $('declineChoamAllianceTrade').addEventListener('click', () => {
          DuneModel.declineChoamAllianceTrade(state);
          addLog(`${faction(active.faction).name} отклонили обмен картами с CHOAM.`);
          advanceResolvedPhase();
        });
      }
      return;
    }
    const ghola = (active.hand || []).find((entry) => entry.type === 'action' && entry.id.startsWith('tleilaxu-ghola'));
    const truthtrance = (active.hand || []).find((entry) => entry.type === 'action' && entry.id.startsWith('truthtrance'));
    const guildBlockadeCard = active.faction === 'guild' && state.phase === 5 && !active.guildBlockadeUsed
      ? (active.hand || []).find((entry) => entry.type === 'action' && entry.id.startsWith('karama')) : null;
    const warMachineCard = active.faction === 'emperor' && state.phase === 4 && !active.warMachineUsed
      ? (active.hand || []).find((entry) => entry.type === 'action' && entry.id.startsWith('karama')) : null;
    const vendettaCard = active.faction === 'harkonnen' && state.phase === 3 && state.auction?.completed && !active.vendettaUsed
      ? (active.hand || []).find((entry) => entry.type === 'action' && entry.id.startsWith('karama')) : null;
    const goldenPathCard = active.faction === 'atreides' && state.phase === 6 && !active.goldenPathUsed
      ? (active.hand || []).find((entry) => entry.type === 'action' && entry.id.startsWith('karama')) : null;
    const choamKaramaCard = active.faction === 'choam' && !active.choamKaramaUsed
      ? (active.hand || []).find((entry) => entry.type === 'action' && entry.id.startsWith('karama')) : null;
    const choamHasWorthlessCards = active.faction === 'choam' && (active.hand || []).some((entry) => entry.type === 'worthless');
    const choamWorthlessCards = choamHasWorthlessCards && DuneModel.choamTupileLowThreshold(state) ? active.hand.filter((entry) => entry.type === 'worthless') : [];
    const choamKullOwner = state.players.find((entry) => entry.faction === 'choam');
    const choamKullCard = (choamKullOwner?.hand || []).find((entry) => entry.id.startsWith('kull-wahad') && entry.type === 'worthless');
    const choamLaLaLaCards = active.faction === 'choam' && state.phase === 4 ? (active.hand || []).filter((entry) => entry.id.startsWith('la-la-la') && entry.type === 'worthless') : [];
    const choamKulonCard = active.faction === 'choam' && state.phase === 5 && !active.movementDone ? (active.hand || []).find((entry) => entry.id.startsWith('kulon') && entry.type === 'worthless') : null;
    const choamMoveBlockCards = active.faction === 'choam' && state.phase === 5 ? (active.hand || []).filter((entry) => ['baliset', 'jubba-cloak'].some((prefix) => entry.id.startsWith(prefix)) && entry.type === 'worthless') : [];
    const choamMoveBlockTargets = state.phase === 5 ? state.players.filter((entry) => entry.faction !== 'choam' && !entry.movementDone).flatMap((entry) => Object.entries(state.armies || {}).filter(([, armies]) => (armies || []).some((army) => army.faction === 'choam' && army.count > 0)).map(([siteId]) => ({ faction: entry.faction, siteId }))) : [];
    const choamTripCards = active.faction === 'choam' && state.phase === 8 ? (active.hand || []).filter((entry) => entry.id.startsWith('trip-to-gamont') && entry.type === 'worthless') : [];
    const gamontTargets = state.phase === 8 ? Object.entries(state.armies || {}).flatMap(([siteId, armies]) => (armies || []).filter((army) => army.faction !== 'choam' && army.count > 0).map((army) => ({ faction: army.faction, siteId, count: army.count }))) : [];
    const laLaLaTargets = state.phase === 4 ? state.players.filter((entry) => entry.faction !== 'choam' && !entry.revivalDone && !state.choamBlockedFreeRevivalFactions?.includes(entry.faction) && (entry.faction !== 'tleilaxu' && DuneModel.fremenFreeRevivalLimit(entry, state.alliances) > (entry.revivedThisTurn || 0))) : [];
    const tleilaxuBlockCard = active.faction === 'tleilaxu' && state.phase === 4 && !active.tleilaxuRevivalBlockUsed
      ? (active.hand || []).find((entry) => entry.type === 'action' && entry.id.startsWith('karama')) : null;
    const prompt = state.truthtrancePrompt;
    const isPromptTarget = prompt?.target === active.faction;
    const canStartTruthtrance = truthtrance && !prompt && [0, 1, 2, 4, 7, 8].includes(state.phase);
    const forms = [];
    const choamTupileOwner = state.players.find((entry) => entry.faction === 'choam');
    const choamTupileLow = DuneModel.choamTupileLowThreshold(state);
    if (active.faction === 'choam') {
      forms.push(`<form class="phase-action-form" id="tupileOccupantForm"><b>CHOAM · Тупиле</b><small class="action-status">Запасы КООАМ: ${Number(choamTupileOwner?.reserve) || 0}. ${choamTupileLow ? 'Низкий порог: +1 бесплатное возрождение и +1 к выплате CHOAM Charity; разрешена продажа Worthless.' : state.tupileOccupantFaction ? 'Тупиле занято: низкопороговые преимущества КООАМ отключены.' : 'Высокий порог: нельзя продавать Worthless за пряность, кроме способности Advanced Karama.'}</small><label>Занимающая фракция<select name="occupant"><option value="">Тупиле не занято</option>${state.players.filter((entry) => entry.faction !== 'choam').map((entry) => `<option value="${safeText(entry.faction)}"${state.tupileOccupantFaction === entry.faction ? ' selected' : ''}>${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Обновить контроль Тупиле</button></form>`);
    }
    if (state.choamKullBlocked) {
      forms.push(`<div class="phase-action-form"><b>CHOAM · Karama заблокирована</b><small class="action-status">Фракция «${safeText(faction(state.choamKullBlocked.target).name)}» не может разыгрывать Karama до конца этой фазы.</small></div>`);
    } else if (state.choamKullArmed) {
      forms.push(`<div class="phase-action-form"><b>CHOAM · Кулл-Вахад активен</b><small class="action-status">Karama фракции «${safeText(faction(state.choamKullArmed.target).name)}» будет остановлена при попытке розыгрыша в этой фазе. Карта Кулл-Вахад сбросится только при срабатывании.</small><button class="text-action" id="disarmChoamKull">Снять блокировку</button></div>`);
    } else if (active.faction === 'choam' && choamKullCard && state.players.length > 1) {
      forms.push(`<form class="phase-action-form" id="choamKullForm"><b>CHOAM · Кулл-Вахад</b><small class="action-status">Назначьте фракцию: если она попытается разыграть Karama в этой фазе, Karama не сработает. Кулл-Вахад будет сброшен, а Karama останется в руке.</small><label>Цель<select name="target">${state.players.filter((entry) => entry.faction !== 'choam').map((entry) => `<option value="${safeText(entry.faction)}">${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Вооружить Кулл-Вахад</button></form>`);
    }
    const karamaCard = (active.hand || []).find((entry) => (entry.type === 'action' && entry.id.startsWith('karama')) || (active.faction === 'bene-gesserit' && entry.type === 'worthless'));
    const currentBattle = state.phase === 6 ? DuneModel.currentBattle(state) : null;
    const currentEncounter = currentBattle ? state.battleState.encounters[state.battleState.index] : null;
    const planTargets = currentEncounter ? Object.keys(currentEncounter.plans || {}) : [];
    const pendingResponse = currentEncounter?.pendingAdvantageResponse;
    const karamaCanCancel = !!karamaCard && !!currentBattle && pendingResponse && !pendingResponse.resolved && pendingResponse.faction === active.faction;
    if (pendingResponse && !pendingResponse.resolved && pendingResponse.faction === active.faction) {
      if (karamaCanCancel) forms.push('<button class="context-action" type="button" id="cancelBattleAdvantage">Karama · отменить преимущество противника</button>');
      forms.push('<button class="text-action" type="button" id="passBattleAdvantage">Принять эффект и продолжить</button>');
    }
    if (ghola) {
      const fedaykinTanks = active.faction === 'fremen' ? Math.max(0, Number(active.fedaykinTanks) || 0) : 0;
      const revivalLimit = Math.min(5, Number(active.tanks) || 0);
      const deadLeaders = (state.leadersInTanks || []).filter((leader) => leader.faction === active.faction);
      const canReviveForces = revivalLimit > 0;
      const canReviveLeader = deadLeaders.length > 0;
      forms.push(`<div class="phase-action-form"><b>Tleilaxu Ghola · внеочередное возрождение</b><small class="action-status">Карта даёт до 5 войск или одного лидера бесплатно; это не расходует обычный лимит возрождения.</small>${canReviveForces ? `<form id="gholaForcesForm"><label>Войск из Баков<input name="count" type="number" min="1" max="${revivalLimit}" value="${Math.min(5, revivalLimit)}" required></label>${fedaykinTanks ? `<label>Из них Федайкинов<input name="fedaykinCount" type="number" min="0" max="${Math.min(fedaykinTanks, revivalLimit)}" value="0" required></label>` : ''}<button class="context-action" type="submit">Вернуть войска</button></form>` : ''}${canReviveLeader ? `<form id="gholaLeaderForm"><label>Лидер<select name="leaderId">${deadLeaders.map((leader) => `<option value="${safeText(leader.leaderId)}">${safeText(leader.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Вернуть лидера</button></form>` : ''}${!canReviveForces && !canReviveLeader ? '<small class="action-status">В Баках нет доступных целей для этой карты.</small>' : ''}</div>`);
    }
    if (guildBlockadeCard) {
      const targets = state.players.filter((entry) => entry.faction !== 'guild' && !entry.shipmentUsed && !entry.movementDone);
      forms.push(targets.length ? `<form class="phase-action-form" id="guildBlockadeForm"><b>Karama · Guild Blockade</b><small class="action-status">Один раз за игру остановите одну ещё не выполненную высадку.</small><label>Цель<select name="target">${targets.map((entry) => `<option value="${safeText(entry.faction)}">${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Остановить высадку</button></form>` : '<div class="selection-note">Blockade: нет доступной высадки для блокировки.</div>');
    }
    if (warMachineCard) {
      const dead = (state.leadersInTanks || []).filter((entry) => entry.faction === 'emperor');
      const maxForces = Math.min(4, Math.max(0, Number(active.tanks) || 0));
      forms.push(maxForces || dead.length ? `<form class="phase-action-form" id="warMachineForm"><b>Karama · War Machine</b><small class="action-status">Один раз за игру бесплатно верните до четырёх сил и одного лидера из Баков, сверх обычного лимита.</small><label>Силы<input name="forceCount" type="number" min="0" max="${maxForces}" value="${maxForces}" required></label><label>Лидер<select name="leaderId"><option value="">Не возвращать лидера</option>${dead.map((entry) => `<option value="${safeText(entry.leaderId)}">${safeText(entry.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Применить War Machine</button></form>` : '');
    }
    if (vendettaCard && !state.pendingHarkonnenVendetta) {
      forms.push('<button class="context-action" type="button" id="beginVendetta">Karama · активировать Vendetta</button>');
    }
    if (goldenPathCard && planTargets.length) {
      forms.push(`<form class="phase-action-form" id="goldenPathForm"><b>Karama · Golden Path</b><small class="action-status">Один раз за игру Атрейдесы могут тайно посмотреть весь боевой план любой фракции. Эффект нельзя отменить Karama.</small><label>План фракции<select name="target">${planTargets.map((id) => `<option value="${safeText(id)}">${safeText(faction(id).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Посмотреть весь план</button></form>`);
    }
    if (choamKaramaCard) {
      const discardable = (active.hand || []).filter((entry) => entry.id !== choamKaramaCard.id);
      if (discardable.length) forms.push(`<form class="phase-action-form" id="choamKaramaForm"><b>Karama · CHOAM</b><small class="action-status">Один раз за игру сбросьте любые карты из руки (включая Worthless) и получите 3 пряности за каждую. Karama-триггер также сбрасывается.</small><label>Сбросить карты<select name="cardIds" multiple size="${Math.min(5, discardable.length)}" required>${discardable.map((entry) => `<option value="${safeText(entry.id)}">${safeText(entry.name)} · ${safeText(entry.type)}</option>`).join('')}</select></label><button class="context-action" type="submit">Сбросить и получить пряность</button></form>`);
    }
    if (choamWorthlessCards.length) {
      forms.push(`<form class="phase-action-form" id="choamWorthlessSaleForm"><b>CHOAM · продажа Worthless</b><small class="action-status">Сбросьте любые Worthless карты и получите 2 пряности за каждую.</small><label>Сбросить<select name="cardIds" multiple size="${Math.min(4, choamWorthlessCards.length)}" required>${choamWorthlessCards.map((entry) => `<option value="${safeText(entry.id)}">${safeText(entry.name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Сбросить и продать</button></form>`);
    } else if (choamHasWorthlessCards) {
      forms.push('<div class="auction-summary">При текущем пороге Тупиле нельзя сбрасывать Worthless ради пряности. Доступна только способность Advanced Karama.</div>');
    }
    if (choamKulonCard) {
      forms.push(`<div class="phase-action-form"><b>CHOAM · Kulon</b><small class="action-status">Сбросьте карту, чтобы один раз увеличить дальность движения на одну область в этой фазе. Бонус используется только если вы перемещаетесь дальше обычного предела.</small><button class="context-action" id="playChoamKulon" type="button">Активировать Kulon</button></div>`);
    }
    if (choamMoveBlockCards.length && choamMoveBlockTargets.length && !state.choamMovementBlock) {
      forms.push(`<form class="phase-action-form" id="choamMovementBlockForm"><b>CHOAM · Baliset / Jubba Cloak</b><small class="action-status">Запретите одной фракции перемещаться в область, которую занимает CHOAM. Высадка в область остаётся разрешена; адресат может отменить эффект Karama.</small><label>Карта<select name="cardId">${choamMoveBlockCards.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('')}</select></label><label>Цель<select name="target">${choamMoveBlockTargets.map((target) => `<option value="${safeText(target.faction)}|${safeText(target.siteId)}">${safeText(faction(target.faction).name)} · ${safeText(SITES.find((site) => site.id === target.siteId)?.name || target.siteId)}</option>`).join('')}</select></label><button class="context-action" type="submit">Заблокировать движение</button></form>`);
    }
    if (choamLaLaLaCards.length && laLaLaTargets.length) {
      forms.push(`<form class="phase-action-form" id="choamLaLaLaForm"><b>CHOAM · La La La</b><small class="action-status">Сбросьте карту, чтобы запретить фракции получать бесплатное возрождение в этой фазе.</small><label>Карта<select name="cardId">${choamLaLaLaCards.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('')}</select></label><label>Цель<select name="target">${laLaLaTargets.map((entry) => `<option value="${safeText(entry.faction)}">${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Запретить бесплатное возрождение</button></form>`);
    }
    if (choamTripCards.length && gamontTargets.length) {
      forms.push(`<form class="phase-action-form" id="choamTripToGamontForm"><b>CHOAM · Trip to Gamont</b><small class="action-status">Во время Паузы Ментата отправьте одну силу любой другой фракции с карты в её резерв.</small><label>Карта<select name="cardId">${choamTripCards.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('')}</select></label><label>Сила<select name="target">${gamontTargets.map((target) => `<option value="${safeText(target.faction)}|${safeText(target.siteId)}">${safeText(faction(target.faction).name)} · ${safeText(SITES.find((site) => site.id === target.siteId)?.name || target.siteId)} · ${target.count} сил</option>`).join('')}</select></label><button class="context-action" type="submit">Вернуть силу в резерв</button></form>`);
    }
    if (tleilaxuBlockCard) {
      const targets = state.players.filter((entry) => entry.faction !== 'tleilaxu' && !entry.revivalDone);
      if (targets.length) forms.push(`<form class="phase-action-form" id="tleilaxuBlockForm"><b>Karama · Tleilaxu</b><small class="action-status">Один раз за игру отмените фазу возрождения одной ещё не ходившей фракции; её силы и лидеры останутся в Баках.</small><label>Цель<select name="target">${targets.map((entry) => `<option value="${safeText(entry.faction)}">${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><button class="context-action" type="submit">Заблокировать возрождение</button></form>`);
    }
    if (active.faction === 'harkonnen' && state.pendingHarkonnenVendetta) {
      const giftOptions = (active.hand || []).map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)}</option>`).join('');
      const recipients = state.pendingHarkonnenVendetta.recipients;
      const needsDiscard = active.hand.length - recipients.length > 8;
      forms.push(`<form class="phase-action-form" id="vendettaForm"><b>Vendetta · раздайте украденные карты</b>${recipients.map((id) => `<label>Карта для ${safeText(faction(id).name)}<select name="gift_${safeText(id)}" required>${giftOptions}</select></label>`).join('')}${needsDiscard ? `<label>Сбросить одну карту<select name="discardCardId" required>${giftOptions}</select></label>` : ''}<small class="action-status">Выберите отдельную карту каждому сопернику. Ваш лимит руки не прерывает обмен.</small><button class="context-action" type="submit">Завершить Vendetta</button></form>`);
    }
    if (canStartTruthtrance) {
      forms.push(`<form class="phase-action-form" id="truthtranceForm"><b>Truthtrance · публичный вопрос</b><label>Кому задать вопрос<select name="target" required>${state.players.filter((entry) => entry.faction !== active.faction).map((entry) => `<option value="${safeText(entry.faction)}">${safeText(faction(entry.faction).name)}</option>`).join('')}</select></label><label>Вопрос «да / нет»<input name="question" maxlength="300" minlength="3" required></label><small class="action-status">Ответ должен быть правдивым и публичным. Карту нельзя использовать, прерывая незавершённое действие.</small><button class="context-action" type="submit">Спросить</button></form>`);
    }
    if (prompt && isPromptTarget) {
      forms.push(`<div class="phase-action-form"><b>Truthtrance · публичный ответ</b><div class="auction-summary">${safeText(faction(prompt.asker).name)} спрашивает: «${safeText(prompt.question)}»</div><small class="action-status">Ответьте честно: он будет добавлен в общий журнал.</small><button class="context-action" type="button" id="truthtranceYes">Да</button><button class="context-action" type="button" id="truthtranceNo">Нет</button></div>`);
    } else if (prompt) {
      forms.push(`<div class="auction-summary">Ожидается публичный ответ фракции «${safeText(faction(prompt.target).name)}» на вопрос: «${safeText(prompt.question)}».</div>`);
    }
    // Treachery expansion "Amal": at the beginning of any phase every faction sends
    // half of its spice (rounded up) to the Spice Bank.
    if ((active.hand || []).some((card) => card.id === 'amal')) {
      forms.push(`<form class="phase-action-form" id="amalForm"><b>Амаль</b><small class="action-status">В начале любой фазы все фракции отдают в банк половину своей пряности (округляя вверх).</small><button class="context-action" type="submit">Сыграть Амаль</button></form>`);
    }
    // Karama against Richese advantages (CHOAM sheet: "how does Karama stop these").
    const richeseInPlay = state.players.some((entry) => entry.faction === 'richese');
    if (richeseInPlay && active.faction !== 'richese'
      && (active.hand || []).some((card) => card.type === 'action' && card.id.startsWith('karama'))) {
      const blocked = {
        bidding: state.richeseLiquidationBlockedRound === state.round,
        'black-market': state.richeseBlackMarketBlockedRound === state.round,
        'no-field': state.richeseNoFieldBlockedRound === state.round,
      };
      const choices = [['bidding', 'Ликвидация (цена карт Ричез)'], ['black-market', 'Black Market'], ['no-field', 'No-Field']]
        .filter(([id]) => !blocked[id]);
      if (choices.length) forms.push(`<form class="phase-action-form" id="richeseKaramaBlockForm"><b>Karama · против Ричез</b><small class="action-status">Отмените одно преимущество Ричез до конца раунда: оплату ликвидации, Black Market или жетоны No-Field.</small><label>Преимущество<select name="advantage">${choices.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label><button class="context-action" type="submit">Отменить преимущество</button></form>`);
    }
    // Bene Gesserit: advisors may flip to fighters any time before the shipping phase.
    if (active.faction === 'bene-gesserit' && DuneModel.beneGesseritAdvisorCount(state) > 0 && state.phase < 5) {
      forms.push(`<form class="phase-action-form" id="bgFlipForm"><b>Бене Гессерит · советники → бойцы</b><small class="action-status">До начала фазы высадки и движения можно обратить всех советников в области в бойцов.</small><label>Область<select name="site">${Object.entries(state.bgAdvisors || {}).filter(([, count]) => Number(count) > 0).map(([siteId, count]) => `<option value="${safeText(siteId)}">${safeText(SITES.find((site) => site.id === siteId)?.name || siteId)} · ${count}</option>`).join('')}</select></label><button class="context-action" type="submit">Обратить в бойцов</button></form>`);
    }
    // Rihani Decipherer: after a won battle the faction may take Traitor cards.
    if (state.rihaniDeciphererFaction === active.faction && (state.traitorDeck || []).length) {
      forms.push(`<form class="phase-action-form" id="rihaniDeciphererForm"><b>Риханская дешифровщица</b><small class="action-status">После победы можно взять карты предателей из колоды. Действует один раз за победу.</small><label>Карт взять<input name="count" type="number" min="1" max="${Math.min(3, state.traitorDeck.length)}" value="1" required></label><button class="context-action" type="submit">Взять карты предателей</button></form>`);
    }
    // Ixian start-of-game card peek: keep one of the cards looked at.
    if (active.faction === 'ixians' && active.ixianCardPeekPending && (active.ixianCardChoices || []).length) {
      forms.push(`<form class="phase-action-form" id="ixianCardPeekForm"><b>Иксиане · стартовая раздача</b><small class="action-status">Посмотрите карты, которые иначе ушли бы в стартовые руки, и оставьте одну. Остальные вернутся в колоду, и все получат стартовые карты обычным порядком.</small><label>Оставить карту<select name="cardId">${active.ixianCardChoices.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(card.type)}</option>`).join('')}</select></label><button class="context-action" type="submit">Оставить карту</button></form>`);
    }
    // Spice transfer (Emperor: "give any amount of spice to your ally at the end of any
    // phase"); the same form covers agreed table deals.
    if (state.players.length > 1 && (Number(active.spice) || 0) > 0) {
      forms.push(`<form class="phase-action-form" id="spiceTransferForm"><b>Передача пряности</b><small class="action-status">Передайте пряность другой фракции. Император может делать это для союзника в конце любой фазы; договорённости за столом также оформляются здесь.</small><label>Получатель<select name="target">${state.players.filter((entry) => entry.faction !== active.faction).map((entry) => `<option value="${safeText(entry.faction)}">${safeText(faction(entry.faction).name)}${entry.faction === 'emperor' || active.faction === 'emperor' ? ' · Император' : ''}</option>`).join('')}</select></label><label>Сколько пряности<input name="amount" type="number" min="1" max="${Number(active.spice) || 0}" value="1" required></label><button class="context-action" type="submit">Передать</button></form>`);
    }
    // Richese Karama: pull a Liquidation card out of the cache for 2 spice (once a game).
    if (active.faction === 'richese' && !active.richeseKaramaUsed && (active.liquidationCache || []).length
      && (active.hand || []).some((card) => card.type === 'action' && card.id.startsWith('karama'))) {
      forms.push(`<form class="phase-action-form" id="richeseKaramaForm"><b>Karama · ликвидация Ричез</b><small class="action-status">Один раз за игру заплатите 2 пряности и тайно возьмите любую карту «Ликвидации» из своего тайника. Карта Karama сбрасывается.</small><label>Карта тайника<select name="cardId">${active.liquidationCache.map((card) => `<option value="${safeText(card.id)}">${safeText(card.name)} · ${safeText(card.type)}</option>`).join('')}</select></label><button class="context-action" type="submit">Взять карту за 2 пряности</button></form>`);
    }
    // Ecaz Karama: add the leader-disc difference to the battle total (once a game).
    if (active.faction === 'ecaz' && !active.ecazDiscKaramaUsed && currentBattle
      && (active.hand || []).some((card) => card.type === 'action' && card.id.startsWith('karama'))) {
      forms.push(`<form class="phase-action-form" id="ecazKaramaForm"><b>Karama · разница дисков Эказ</b><small class="action-status">Один раз за игру после вскрытия планов добавьте к своему итогу разницу дисков вашего и чужого лидера — даже если один из них погибнет.</small><button class="context-action" type="submit">Прибавить разницу</button></form>`);
    }
    // Nexus cards (Ecaz & Moritani): own faction card = Cunning, foreign card = Betrayal.
    if ((active.nexusCards || []).length) {
      forms.push(`<form class="phase-action-form" id="nexusCardForm"><b>Карты Nexus</b><small class="action-status">Карта своей фракции играется как Хитрость, чужая — как Предательство. Эффект объявляется за столом; механические последствия применяются автоматически.</small><label>Карта<select name="index">${active.nexusCards.map((card, index) => `<option value="${index}">${safeText(DuneModel.nexusCardLabel ? DuneModel.nexusCardLabel(card, active.faction) : `${faction(card.faction)?.name || card.faction} · ${card.faction === active.faction ? 'Хитрость' : 'Предательство'}`)}</option>`).join('')}</select></label><button class="context-action" type="submit">Сыграть карту Nexus</button></form>`);
    }
    if (!forms.length) return;
    panel.insertAdjacentHTML('beforeend', forms.join(''));
    const richeseKaramaBlockForm = $('richeseKaramaBlockForm');
    if (richeseKaramaBlockForm) richeseKaramaBlockForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const advantage = String(new FormData(richeseKaramaBlockForm).get('advantage') || '');
      const karamaCard = (active.hand || []).find((card) => card.type === 'action' && card.id.startsWith('karama'));
      const result = DuneModel.blockRicheseAdvantage(state, advantage);
      if (!result.ok) { showToast('Не удалось отменить это преимущество.'); return; }
      if (karamaCard) {
        const index = active.hand.findIndex((card) => card.id === karamaCard.id);
        if (index >= 0) {
          const [played] = active.hand.splice(index, 1);
          (state.treacheryDiscard ||= []).push(played);
        }
      }
      const label = ({ bidding: 'Ликвидация', 'black-market': 'Black Market', 'no-field': 'No-Field' })[advantage] || advantage;
      addLog(`«${faction(active.faction).name}» сыграли Karama против Ричез: преимущество «${label}» отменено до конца раунда.`);
      render();
    });
    const bgFlipFormAnytime = $('bgFlipForm');
    if (bgFlipFormAnytime) bgFlipFormAnytime.addEventListener('submit', (event) => {
      event.preventDefault();
      const result = DuneModel.flipBeneGesseritAdvisors(state, String(new FormData(bgFlipFormAnytime).get('site')));
      if (!result.ok) { showToast('Обратить советников можно только до фазы высадки.'); return; }
      addLog(`Бене Гессерит обратили ${result.count} советников в бойцов в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}».`);
      render();
    });
    const rihaniDeciphererForm = $('rihaniDeciphererForm');
    if (rihaniDeciphererForm) rihaniDeciphererForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const count = Number(new FormData(rihaniDeciphererForm).get('count'));
      const result = DuneModel.useRihaniDecipherer(state, active.faction, count);
      if (!result.ok) { showToast('Карты предателей сейчас взять нельзя.'); return; }
      addLog(`Риханская дешифровщица: «${faction(active.faction).name}» получили карты предателей — ${result.cards.map((card) => card.name).join(', ')}.`);
      render();
    });
    const ixianCardPeekForm = $('ixianCardPeekForm');
    if (ixianCardPeekForm) ixianCardPeekForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const cardId = String(new FormData(ixianCardPeekForm).get('cardId') || '');
      const result = DuneModel.resolveIxianCardPeek(state, cardId);
      if (!result.ok) { showToast('Стартовая раздача уже завершена.'); return; }
      addLog(`Иксиане оставили стартовую карту «${result.kept.name}»; ${result.returned} карт вернулись в колоду.`);
      render();
    });
    const spiceTransferForm = $('spiceTransferForm');
    if (spiceTransferForm) spiceTransferForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = new FormData(spiceTransferForm);
      const target = String(form.get('target') || '');
      const result = DuneModel.transferSpice(state, active.faction, target, Number(form.get('amount')));
      if (!result.ok) { showToast('Не удалось передать пряность: проверьте количество.'); return; }
      addLog(`«${faction(result.from).name}» передали ${result.amount} пряности фракции «${faction(result.to).name}».`);
      render();
    });
    const richeseKaramaForm = $('richeseKaramaForm');
    if (richeseKaramaForm) richeseKaramaForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const cardId = String(new FormData(richeseKaramaForm).get('cardId') || '');
      const result = DuneModel.playRicheseKaramaLiquidation(state, active.faction, cardId);
      if (!result.ok) { showToast('Карту тайника сейчас взять нельзя.'); return; }
      addLog(`«${faction(active.faction).name}» использовали Karama: карта «${result.card}» перешла из тайника в руку за 2 пряности.`);
      render();
    });
    const ecazKaramaForm = $('ecazKaramaForm');
    if (ecazKaramaForm) ecazKaramaForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const result = DuneModel.playEcazKaramaDiscDifference(state, 'ecaz');
      if (!result.ok) { showToast('Эффект доступен только после вскрытия обоих планов.'); return; }
      addLog(`Эказ использовали Karama: к итогу добавлена разница дисков ${result.diff}.`);
      render();
    });
    const nexusCardFormEl = $('nexusCardForm');
    if (nexusCardFormEl) nexusCardFormEl.addEventListener('submit', (event) => {
      event.preventDefault();
      const index = Number(new FormData(nexusCardFormEl).get('index') || 0);
      const result = DuneModel.playNexusCard(state, active.faction, index);
      if (!result.ok) { showToast('Эту карту Nexus сейчас сыграть нельзя.'); return; }
      addLog(`«${faction(active.faction).name}» играют карту Nexus: ${result.mode === 'cunning' ? 'Хитрость' : 'Предательство'} — ${result.effect}${result.effects?.length ? ` (${result.effects.join('; ')})` : ''}.`);
      render();
    });
    const amalForm = $('amalForm');
    if (amalForm) amalForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const result = DuneModel.playAmal(state, active.faction);
      if (!result.ok) { showToast('Амаль можно сыграть только когда карта в руке.'); return; }
      const total = Object.values(result.lost).reduce((sum, value) => sum + value, 0);
      addLog(`«${faction(active.faction).name}» сыграли Амаль: все фракции отдали в банк ${total} пряности.`);
      render();
    });

    const tupileOccupantForm = $('tupileOccupantForm');
    if (tupileOccupantForm) tupileOccupantForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const factionId = String(new FormData(tupileOccupantForm).get('occupant') || '') || null;
      const result = DuneModel.setTupileOccupant(state, factionId);
      if (!result.ok) { showToast('Выберите фракцию из текущей партии.'); return; }
      addLog(factionId ? `На Тупиле отмечена фракция «${faction(factionId).name}»; низкопороговые преимущества КООАМ отключены.` : 'Тупиле отмечено как незанятое.');
      render();
    });
    const choamKullForm = $('choamKullForm');
    if (choamKullForm) choamKullForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const target = String(new FormData(choamKullForm).get('target'));
      const result = DuneModel.armChoamKullWahad(state, choamKullCard.id, target);
      if (!result.ok) { showToast(result.reason === 'turn' ? 'Кулл-Вахад может вооружить только КООАМ в свой ход.' : 'Кулл-Вахад нельзя применить к выбранной фракции.'); return; }
      addLog(`CHOAM вооружили Кулл-Вахад против фракции «${faction(target).name}» на эту фазу.`);
      render();
    });
    const disarmChoamKull = active.faction === 'choam' ? $('disarmChoamKull') : null;
    if (disarmChoamKull) disarmChoamKull.addEventListener('click', () => {
      const result = DuneModel.disarmChoamKullWahad(state);
      if (!result.ok) { showToast(result.reason === 'turn' ? 'Снять блокировку может только КООАМ в свой ход.' : 'Кулл-Вахад уже не активен.'); return; }
      addLog('CHOAM сняли Кулл-Вахад без сброса карты.');
      render();
    });
    const passBattleAdvantage = $('passBattleAdvantage');
    if (passBattleAdvantage) passBattleAdvantage.addEventListener('click', () => {
      const result = DuneModel.passBattleAdvantageResponse(state, active.faction);
      if (!result.ok) { showToast('Сейчас нет ожидающего ответа на преимущество.'); return; }
      addLog(`${faction(active.faction).name} приняли действие и отказались от отмены Karama.`);
      render();
    });
    const cancelBattleAdvantage = $('cancelBattleAdvantage');
    if (cancelBattleAdvantage) cancelBattleAdvantage.addEventListener('click', () => {
      const result = DuneModel.playKaramaCancelBattle(state, active.faction, karamaCard.id);
      if (handleChoamKullBlocked(result)) return;
      if (!result.ok) { showToast('Нет отменяемого боевого преимущества или карты Karama.'); return; }
      addLog(`${faction(active.faction).name} сыграли Karama и отменили ${result.canceled.map((kind) => kind === 'voice' ? 'Голос Бене Гессерит' : 'пресвидение Атрейдесов').join(' и ')}.`);
      render();
    });
    const forcesForm = $('gholaForcesForm');
    if (forcesForm) forcesForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(forcesForm);
      const result = DuneModel.playTleilaxuGhola(state, active.faction, ghola.id, {
        kind: 'forces', count: Number(data.get('count')), fedaykinCount: Number(data.get('fedaykinCount')) || 0,
      });
      if (!result.ok) { showToast('Нельзя вернуть выбранное количество войск из Баков.'); return; }
      addLog(`${faction(active.faction).name}: Tleilaxu Ghola бесплатно вернула ${result.count} войск в резерв${result.fedaykinCount ? `, включая ${result.fedaykinCount} Федайкина` : ''}.`);
      render();
    });
    const leaderForm = $('gholaLeaderForm');
    if (leaderForm) leaderForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const result = DuneModel.playTleilaxuGhola(state, active.faction, ghola.id, { kind: 'leader', leaderId: new FormData(leaderForm).get('leaderId') });
      if (!result.ok) { showToast('Лидер уже недоступен для возрождения.'); return; }
      addLog(`${faction(active.faction).name}: Tleilaxu Ghola бесплатно вернула лидера ${result.name}.`);
      render();
    });
    const guildBlockadeForm = $('guildBlockadeForm');
    if (guildBlockadeForm) guildBlockadeForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const target = String(new FormData(guildBlockadeForm).get('target'));
      const result = DuneModel.playGuildBlockade(state, karamaCard.id, target);
      if (handleChoamKullBlocked(result)) return;
      if (!result.ok) { showToast('Невозможно остановить уже выполненную или недоступную высадку.'); return; }
      addLog(`Гильдия сыграла Karama: высадка фракции «${faction(target).name}» заблокирована до конца раунда.`);
      render();
    });
    const warMachineForm = $('warMachineForm');
    if (warMachineForm) warMachineForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(warMachineForm);
      const result = DuneModel.playEmperorWarMachine(state, warMachineCard.id, { forceCount: Number(data.get('forceCount')), leaderId: String(data.get('leaderId') || '') || null });
      if (handleChoamKullBlocked(result)) return;
      if (!result.ok) { showToast('Проверьте доступные силы и лидеров в Баках.'); return; }
      addLog(`Император сыграл Karama: War Machine вернула ${result.forceCount} сил${result.leader ? ` и лидера ${result.leader.name}` : ''} бесплатно.`);
      render();
    });
    const goldenPathForm = $('goldenPathForm');
    if (goldenPathForm) goldenPathForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const target = String(new FormData(goldenPathForm).get('target'));
      const result = DuneModel.playAtreidesGoldenPath(state, goldenPathCard.id, target);
      if (handleChoamKullBlocked(result)) return;
      if (!result.ok) { showToast('Golden Path недоступен: выбранный план отсутствует или способность уже использована.'); return; }
      state.pendingAtreidesGoldenPathReveal = result.revealed;
      state.active = state.players.findIndex((entry) => entry.faction === 'atreides');
      addLog('Атрейдесы тайно использовали Golden Path и изучили весь план участника боя.');
      render();
    });
    const tleilaxuBlockForm = $('tleilaxuBlockForm');
    if (tleilaxuBlockForm) tleilaxuBlockForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const target = String(new FormData(tleilaxuBlockForm).get('target'));
      const result = DuneModel.playTleilaxuRevivalBlock(state, tleilaxuBlockCard.id, target);
      if (handleChoamKullBlocked(result)) return;
      if (!result.ok) { showToast('Не удалось заблокировать возрождение выбранной фракции.'); return; }
      addLog(`Тлейлаксу отменили фазу возрождения фракции «${faction(target).name}».`);
      render();
    });
    const choamWorthlessSaleForm = $('choamWorthlessSaleForm');
    if (choamWorthlessSaleForm) choamWorthlessSaleForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const cardIds = new FormData(choamWorthlessSaleForm).getAll('cardIds').map(String);
      const result = DuneModel.sellChoamWorthlessCards(state, cardIds);
      if (!result.ok) { showToast(result.reason === 'bank' ? 'В банке недостаточно пряности.' : result.reason === 'high-threshold' ? 'При текущем пороге Тупиле нельзя продавать Worthless за пряность.' : 'Выберите Worthless карты для сброса.'); return; }
      addLog(`CHOAM продали ${result.discarded} Worthless карты за ${result.spice} пряности.`);
      render();
    });
    const choamMovementBlockForm = $('choamMovementBlockForm');
    if (choamMovementBlockForm) choamMovementBlockForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(choamMovementBlockForm);
      const [target, siteId] = String(data.get('target')).split('|');
      const result = DuneModel.playChoamMovementBlock(state, String(data.get('cardId')), target, siteId);
      if (!result.ok) { showToast('Выберите фракцию и область с силами CHOAM, доступные в фазе движения.'); return; }
      addLog(`CHOAM сыграли ${result.cardName} против фракции «${faction(target).name}»; ожидается ответ на Karama.`);
      render();
    });
    const playChoamKulon = $('playChoamKulon');
    if (playChoamKulon) playChoamKulon.addEventListener('click', () => {
      const result = DuneModel.playChoamKulon(state, choamKulonCard.id);
      if (!result.ok) { showToast('Kulon доступен CHOAM до завершения движения.'); return; }
      addLog('CHOAM сбросили Kulon: доступна дальность движения на одну область сверх обычной в этой фазе.');
      render();
    });
    const choamLaLaLaForm = $('choamLaLaLaForm');
    if (choamLaLaLaForm) choamLaLaLaForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(choamLaLaLaForm);
      const cardId = String(data.get('cardId'));
      const target = String(data.get('target'));
      const result = DuneModel.playChoamLaLaLa(state, cardId, target);
      if (!result.ok) { showToast('La La La недоступна для выбранной фракции.'); return; }
      addLog(`CHOAM сбросили La La La: фракция «${faction(target).name}» не получит бесплатное возрождение в этой фазе.`);
      render();
    });
    const choamTripToGamontForm = $('choamTripToGamontForm');
    if (choamTripToGamontForm) choamTripToGamontForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(choamTripToGamontForm);
      const [factionId, siteId] = String(data.get('target')).split('|');
      const result = DuneModel.playChoamTripToGamont(state, String(data.get('cardId')), factionId, siteId);
      if (!result.ok) { showToast('Trip to Gamont: выберите силу другой фракции на карте.'); return; }
      addLog(`CHOAM сыграли Trip to Gamont: одна сила фракции «${faction(factionId).name}» покинула «${SITES.find((site) => site.id === siteId)?.name || siteId}» и вернулась в резерв${result.fedaykin ? ' (Федайкин)' : ''}.`);
      render();
    });
    const choamKaramaForm = $('choamKaramaForm');
    if (choamKaramaForm) choamKaramaForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const cardIds = new FormData(choamKaramaForm).getAll('cardIds').map(String);
      const result = DuneModel.playChoamKarama(state, choamKaramaCard.id, cardIds);
      if (!result.ok) { showToast(result.reason === 'bank' ? 'В банке недостаточно пряности для выбранного сброса.' : 'Выберите корректные карты для сброса.'); return; }
      addLog(`CHOAM сыграли Karama, сбросили ${result.discarded} карт и получили ${result.spice} пряности.`);
      render();
    });
    const beginVendetta = $('beginVendetta');
    if (beginVendetta) beginVendetta.addEventListener('click', () => {
      const result = DuneModel.beginHarkonnenVendetta(state, vendettaCard.id);
      if (handleChoamKullBlocked(result)) return;
      if (!result.ok) { showToast('Vendetta доступна только Харконненам после завершения аукциона.'); return; }
      addLog(`Харконнены активировали Vendetta и забрали ${result.received} случайных карт.`);
      render();
    });
    const vendettaForm = $('vendettaForm');
    if (vendettaForm) vendettaForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(vendettaForm);
      const gifts = Object.fromEntries(state.pendingHarkonnenVendetta.recipients.map((id) => [id, String(data.get(`gift_${id}`) || '')]));
      const result = DuneModel.finishHarkonnenVendetta(state, gifts, String(data.get('discardCardId') || '') || null);
      if (!result.ok) { showToast('Выберите разные карты для каждой фракции и нужный сброс.'); return; }
      for (const gift of result.gifts) addLog(`Vendetta: Харконнены передали карту «${gift.card}» фракции «${faction(gift.faction).name}».`);
      render();
    });
    const truthForm = $('truthtranceForm');
    if (truthForm) truthForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(truthForm);
      const target = String(data.get('target'));
      const result = DuneModel.playTruthtrance(state, active.faction, truthtrance.id, target, data.get('question'));
      if (!result.ok) { showToast('Невозможно задать вопрос сейчас или проверьте его формулировку.'); return; }
      state.active = state.players.findIndex((entry) => entry.faction === target);
      addLog(`${faction(active.faction).name} задали публичный вопрос фракции «${faction(target).name}» через Truthtrance.`);
      render();
    });
    for (const [id, answer] of [['truthtranceYes', true], ['truthtranceNo', false]]) {
      const button = $(id);
      if (button) button.addEventListener('click', () => {
        const result = DuneModel.answerTruthtrance(state, active.faction, answer);
        if (!result.ok) { showToast('Сейчас эта фракция не должна отвечать на Truthtrance.'); return; }
        state.active = state.players.findIndex((entry) => entry.faction === result.asker);
        addLog(`Truthtrance · ${faction(result.target).name} публично ответили: ${answer ? 'да' : 'нет'}.`);
        render();
      });
    }
  }

  function renderIxianAdvisorControls() {
    const active = player();
    if (!active || active.faction !== 'bene-gesserit' || state.phase >= 5 || state.hiddenMobileStrongholdAdvisors < 1
      || state.pendingIxianStrongholdAdvisor || !state.hiddenMobileStrongholdSiteId) return;
    const panel = $('phaseActionPanel');
    panel.insertAdjacentHTML('beforeend', '<div class="phase-action-form"><b>Бене Гессерит · духовные советники</b><small class="action-status">До начала фазы высадки и перемещения можно превратить всех ваших советников в скрытой мобильной крепости в бойцов.</small><button class="context-action" id="convertIxianStrongholdAdvisors">Превратить советников в бойцов</button></div>');
    $('convertIxianStrongholdAdvisors').addEventListener('click', () => {
      const result = DuneModel.convertIxianStrongholdAdvisorsToFighters(state);
      if (!result.ok) { showToast('Советников можно превратить в бойцов только до фазы высадки и перемещения.'); return; }
      addLog(`Бене Гессерит превратили ${result.count} советника в бойцов в скрытой мобильной крепости.`);
      render();
    });
  }

  function renderDock() {
    $('logCount').textContent = state.log.length;
    const content = $('dockContent');
    content.classList.toggle('open', state.dock !== 'closed');
    content.innerHTML = state.dock === 'reference'
      ? `<div class="reference-copy"><b>Фазы стола</b><br>${PHASES.map((p, i) => `${String(i + 1).padStart(2, '0')} · ${safeText(p.name)}`).join('<br>')}<br><br><b>Родные миры</b><br>${DuneModel.homeworldsEnabled(state) ? '' : 'модуль выключен — базовые правила без карт родных миров<br>'}${state.players.flatMap((entry) => DuneModel.homeworldsFor(entry.faction, state).map((world) => { const status = DuneModel.homeworldStatus(state, entry.faction, world.id); if (!status) return []; const combat = DuneModel.homeworldCombat(world, status.threshold); return `${safeText(world.name)} (${safeText(faction(entry.faction).name)}): ${status.threshold === 'low' ? `низкий порог ${status.bandLow}` : `высокий порог ${status.bandHigh}`}, +${combat.dial} к колесу, взрыв снимает ${combat.explosionLoss}${status.occupier ? ` · занят «${safeText(faction(status.occupier).name)}»` : ''}`; })).filter(Boolean).join('<br>')}<br><br>Состояние сохраняется локально. Буря, вспышка, благотворительность, аукцион, сбор, возрождение, движение и победа обрабатываются движком правил.</div>`
      : state.log.length ? state.log.map((entry) => `<div class="log-entry"><time>${safeText(entry.time)}</time>${safeText(entry.text)}</div>`).join('') : '<div class="log-entry">Хроника пуста. Первые действия появятся здесь.</div>';
  }
  function render() {
    if (state.phase === 3 && state.players.length && !state.auction) DuneModel.beginAuction(state);
    if (state.phase === 4 && state.players.length && !state.revivalKaramaWindowInitialized) DuneModel.beginTleilaxuRevivalKaramaWindow(state);
    if (state.phase === 3 && state.auction?.karamaWindow) {
      const responderIndex = state.auction.karamaResponders[state.auction.karamaResponseIndex];
      if (Number.isInteger(responderIndex)) state.active = responderIndex;
    } else if (state.phase === 3 && state.auction?.marketManipulationPending) {
      const ixiansIndex = state.players.findIndex((entry) => entry.faction === 'ixians');
      if (ixiansIndex >= 0) state.active = ixiansIndex;
    } else if (state.phase === 3 && state.auction?.currentPlayer !== null && state.auction?.currentPlayer !== undefined) {
      const atreidesIndex = state.players.findIndex((entry) => entry.faction === 'atreides');
      const ixiansIndex = state.players.findIndex((entry) => entry.faction === 'ixians');
      const atreidesMustLook = state.auction.highestBidder === null && atreidesIndex >= 0 && !state.auction.atreidesLookedAtCurrentCard;
      const ixiansMustChoose = !atreidesMustLook && state.auction.technologyWindow && ixiansIndex >= 0;
      state.active = atreidesMustLook ? atreidesIndex : ixiansMustChoose ? ixiansIndex : state.auction.currentPlayer;
    }
    if (state.phase === 4 && state.revivalKaramaWindow) {
      const responderIndex = state.revivalKaramaResponders[state.revivalKaramaResponseIndex];
      if (Number.isInteger(responderIndex)) state.active = responderIndex;
    }
    if (state.pendingChoamDuplicateSale) {
      const choamIndex = state.players.findIndex((entry) => entry.faction === 'choam');
      if (choamIndex >= 0) state.active = choamIndex;
    }
    if (state.pendingChoamWorthlessCancellation) {
      const targetIndex = state.players.findIndex((entry) => entry.faction === state.pendingChoamWorthlessCancellation.target);
      if (targetIndex >= 0) state.active = targetIndex;
    }
    if (state.pendingChoamAllianceTrade) {
      const faction = state.pendingChoamAllianceTrade.stage === 'choam' ? 'choam' : state.pendingChoamAllianceTrade.ally;
      const playerIndex = state.players.findIndex((entry) => entry.faction === faction);
      if (playerIndex >= 0) state.active = playerIndex;
    }
    if (state.phase === 6 && state.players.length && !state.battleState) {
      const previousVidalOwner = state.dukeVidalOwner;
      DuneModel.startBattlePhase(state, SITES, state.firstPlayer || 0);
      if (state.dukeVidalOwner === 'moritani' && previousVidalOwner !== 'moritani') addLog('Моретани участвовали минимум в двух боях за крепости без участия Эказ и получили Дюка Видаля до конца раунда.');
    }
    if (state.pendingAtreidesGoldenPathReveal) {
      const atreidesIndex = state.players.findIndex((entry) => entry.faction === 'atreides');
      if (atreidesIndex >= 0) state.active = atreidesIndex;
    } else if (state.phase === 6 && state.battleState?.pendingAudit) {
      const auditFaction = state.battleState.pendingAudit.stage === 'reveal' ? 'choam' : state.battleState.pendingAudit.targetFaction;
      state.active = Math.max(0, state.players.findIndex((entry) => entry.faction === auditFaction));
    } else if (state.phase === 6 && state.battleState?.pendingFaceDancer) {
      state.active = Math.max(0, state.players.findIndex((entry) => entry.faction === 'tleilaxu'));
    } else if (state.phase === 6 && state.battleState?.pendingCapture) {
      state.active = Math.max(0, state.players.findIndex((entry) => entry.faction === 'harkonnen'));
    } else if (state.phase === 6 && state.battleState && !state.battleState.completed) {
      const currentBattle = DuneModel.currentBattle(state);
      if (currentBattle) {
        const encounter = state.battleState.encounters[state.battleState.index];
        const submitted = Object.keys(encounter.plans || {});
        const factionToPlan = currentBattle.pendingFaction || (submitted.includes(currentBattle.aggressor) ? currentBattle.defender : currentBattle.aggressor);
        state.active = Math.max(0, state.players.findIndex((entry) => entry.faction === factionToPlan));
      }
    }
    renderPhases();
    renderPlayers();
    renderSites();
    renderHomeworldsOnMap();
    if (typeof DuneWorld3D !== 'undefined') {
      DuneWorld3D.update({ sites: SITES, factions: FACTIONS, selectedSite: state.selectedSite, armies: state.armies, spiceOnMap: state.spiceOnMap, stormStarted: state.stormStarted, stormSector: state.stormSector, homeworlds: DuneModel.homeworldMapFields(state, SITES) });
      DuneWorld3D.syncMarkers();
    }
    renderTerritory();
    renderHomeworlds();
    renderPhaseActions();
    renderAnytimeCards();
    renderIxianAdvisorControls();
    renderDock();
    const phase = PHASES[state.phase];
    $('roundValue').textContent = `${String(state.round).padStart(2, '0')} / ${String(state.maxRounds).padStart(2, '0')}`;
    $('phaseTitle').textContent = phase.title;
    $('phaseDescription').textContent = phase.description;
    $('phaseIndex').textContent = `${String(state.phase + 1).padStart(2, '0')} / ${String(PHASES.length).padStart(2, '0')}`;
    $('handoff').disabled = state.phase === 6 || !!state.winner || !!state.pendingIxianStrongholdAdvisor;
    $('phaseDescription').textContent = state.winner
      ? state.winner.reason === 'no-winner' ? 'Партия завершена без победителя: ни одна фракция не выполнила условие победы.'
        : `Партия завершена. Победитель: ${state.winner.factions.map((id) => faction(id).name).join(' и ')}.`
      : `${phase.description}${state.advancedCollection && state.phase === 7 ? ' В расширенных правилах занятый Арракин или Кархаг дают ещё по 2 пряности из банка, Ситч Туэка — 1.' : ''}${state.advancedSpiceBlows && state.phase === 1 ? ` Выполнено вспышек: ${state.advancedSpiceBlowCount}/2.` : ''}`;
    $('advancePhase').disabled = !!state.winner || !!state.pendingGreatMakerVote || !!state.pendingIxianStrongholdAdvisor || !!(state.pendingEcazAmbassador || state.pendingEcazAmbassadorEffect || state.pendingEcazAllianceOffer || state.pendingEcazAmbassadorPlacement) || (state.phase === 3 ? !state.auction?.completed : state.phase === 5 ? state.players.some((p) => !p.movementDone) : state.phase === 4 ? state.players.some((p) => !p.revivalDone) : state.phase === 6 && !!state.battleState && (!state.battleState.completed || !!state.battleState.pendingAudit || !!state.battleState.pendingCapture || !!state.battleState.pendingFaceDancer));
    const advanceLabel = $('advancePhase').querySelector('span');
    if (advanceLabel && state.phase === 1) {
      if (!state.spiceBlowResolved) advanceLabel.textContent = state.advancedSpiceBlows ? `Открыть вспышку ${state.advancedSpiceBlowCount === 1 ? 'B' : 'A'}` : 'Открыть вспышку';
      else if (state.advancedSpiceBlows && state.advancedSpiceBlowCount < 2) advanceLabel.textContent = state.nexusWindowOpen && state.nexusRound === state.round ? 'Завершить Nexus · открыть вспышку B' : 'Открыть вспышку B';
      else advanceLabel.textContent = state.nexusWindowOpen && state.nexusRound === state.round ? 'Завершить Nexus' : 'Продолжить';
    }
    else if (advanceLabel) advanceLabel.textContent = 'Завершить фазу';
    $('zoomLabel').textContent = `${Math.round(state.zoom * 100)}%`;
    document.documentElement.style.setProperty('--map-scale', state.zoom);
    $('mapSurface').style.setProperty('--pan-x', `${state.panX}px`);
    $('mapSurface').style.setProperty('--pan-y', `${state.panY}px`);
    $('statusText').textContent = state.players.length ? `Локальная партия · ${state.players.length} фракции · состояние сохраняется на этом устройстве` : 'Локальный стол · выберите фракции, чтобы начать';
    persist();
  }
  function advanceResolvedPhase() {
    if (state.phase === 5) for (const event of DuneModel.resolveTechTokenShipmentIncome(state)) addLog(event);
    const transition = DuneModel.advancePhase(state, PHASES.length);
    if (!transition.roundAdvanced && state.phase === 5) state.active = state.firstPlayer || 0;
    if (transition.roundAdvanced) addLog(`Начался раунд ${state.round}.`);
    else addLog(`Фаза завершена автоматически. Далее: «${PHASES[state.phase].name}».`);
    render();
  }
  function beginChoamAllianceTradeAtPhaseEnd() {
    const promptKey = `${state.round}:${state.phase}`;
    if (state.choamAllianceTradePromptSeen === promptKey) return false;
    const result = DuneModel.beginChoamAllianceTrade(state);
    if (!result.ok) return false;
    state.choamAllianceTradePromptSeen = promptKey;
    state.active = state.players.findIndex((entry) => entry.faction === 'choam');
    addLog('Конец фазы: CHOAM может обменяться одной картой с союзником.');
    render();
    return true;
  }
  function nextPhase() {
    if (!state.players.length) { showToast('Сначала откройте стол из лобби.'); return; }
    if (state.pendingGreatMakerVote) { showToast('Сначала завершите голосование о Nexus по карте Great Maker.'); return; }
    if (state.pendingIxianStrongholdAdvisor) { showToast('Сначала ответьте, будут ли Бене Гессерит сопровождать высадку.'); return; }
    if (state.winner) { showToast(state.winner.reason === 'no-winner' ? 'Партия завершена без победителя.' : 'Партия завершена: победитель уже определён.'); return; }
    if (state.pendingChoamDuplicateSale) { showToast('Сначала завершите выбор дубликатов CHOAM.'); return; }
    if (state.pendingChoamWorthlessCancellation) { showToast('Сначала ответьте на эффект CHOAM Worthless.'); return; }
    if (state.pendingChoamAllianceTrade) { showToast('Сначала завершите или отклоните обмен картами CHOAM.'); return; }
    if (state.pendingEcazAmbassador || state.pendingEcazAmbassadorEffect || state.pendingEcazAllianceOffer || state.pendingEcazAmbassadorPlacement) { showToast('Сначала разрешите текущее решение Эказ.'); return; }
    if (state.moritaniSetupPending) { showToast('Сначала разместите стартовые войска Моретани.'); return; }
    if (state.hiddenMobileStrongholdSetupPending) { showToast('Сначала разместите скрытую крепость Иксиан после первой бури.'); return; }
    if (state.pendingMoritaniTerror) { showToast('Сначала разрешите жетон террора Моретани.'); return; }
    if (state.pendingMoritaniExecution) { showToast('Сначала завершите казнь по правилу Моретани.'); return; }
    if (state.pendingMoritaniAllyKeep) { showToast('Сначала завершите решение союзника Моретани о сохранении карты.'); return; }
    if (state.pendingMoritaniExtortion) { showToast('Сначала завершите очередь решений по вымогательству Моретани.'); return; }
    if (state.battleState?.pendingMoritaniKarama) { showToast('Сначала завершите окно разовой Karama-силы Моретани.'); return; }
    if (state.phase === 3 && !state.auction?.completed) { showToast('Сначала завершите аукционы по всем доступным картам.'); return; }
    if (state.phase === 4 && state.players.some((p) => !p.revivalDone)) { showToast('Завершите решение о возрождении для каждой фракции.'); return; }
    if (state.phase === 5 && state.players.some((p) => !p.movementDone)) { showToast('Завершите ход каждой фракции в фазе движения.'); return; }
    if (state.phase === 6 && state.battleState && (!state.battleState.completed || state.battleState.pendingAudit || state.battleState.pendingCapture || state.battleState.pendingFaceDancer || state.battleState.pendingMoritaniKarama)) { showToast('Сначала завершите все боевые решения и окна способностей после сражения.'); return; }
    if (state.phase === 4 && !state.pendingEcazAmbassadorPlacement && state.ecazAmbassadorPlacementRound !== state.round && state.ecazAmbassadorSupply?.length) {
      const ecazIndex = state.players.findIndex((entry) => entry.faction === 'ecaz');
      const hasFreeStronghold = SITES.some((site) => site.city && site.sector !== state.stormSector && !(state.ecazAmbassadors || []).some((marker) => marker.siteId === site.id));
      if (ecazIndex >= 0 && hasFreeStronghold) {
        state.pendingEcazAmbassadorPlacement = { round: state.round, returnActive: state.active };
        state.active = ecazIndex;
        addLog('Все фракции завершили возрождение. Эказ могут разместить послов перед фазой движения.');
        render();
        return;
      }
    }
    if (state.phase === 1 && state.spiceBlowResolved && state.nexusWindowOpen) {
      const closed = DuneModel.closeNexusWindow(state, SITES);
      if (closed.worm?.ok) {
        const result = closed.worm;
        addLog(`Bless the Maker: червь поглотил ${result.spice} пряности в «${SITES.find((site) => site.id === result.siteId)?.name || result.siteId}» и уничтожил ${result.victims.reduce((sum, force) => sum + force.count, 0)} войск.`);
      }
      for (const worm of closed.calledWorms || []) {
        addLog(`Call Sandworms: в конце Nexus червь поглотил ${worm.spice} пряности и ${worm.forces} войск в «${SITES.find((site) => site.id === worm.siteId)?.name || worm.siteId}»; Фримены и допущенные союзники защищены.`);
      }
    }
    if (state.phase === 1 && state.spiceBlowResolved) {
      if (state.advancedSpiceBlows && state.advancedSpiceBlowCount < 2) {
        state.spiceBlowResolved = false;
        const events = DuneModel.resolvePhase(state, SITES);
        events.forEach(addLog);
        state.spiceBlowResolved = true;
        if (state.pendingGreatMakerVote) {
          render();
          showToast('Great Maker: требуется голосование перед завершением фазы.');
          return;
        }
        if (state.nexusWindowOpen && state.nexusRound === state.round) {
          addLog('Вторая вспышка пряности открыла Nexus: договоритесь об альянсах и правах союзников, затем завершите Nexus.');
          render();
          showToast('Вспышка B · Nexus открыт');
          return;
        }
      } else {
        state.spiceBlowResolved = false;
      }
    } else {
      const events = DuneModel.resolvePhase(state, SITES);
      events.forEach(addLog);
      if (state.phase === 0 && state.stormOrder.length) {
        addLog(`Порядок бури: ${state.stormOrder.map((id) => faction(id).name).join(' → ')}. Первый игрок: «${faction(state.stormOrder[0]).name}».`);
      }
      if (state.phase === 0 && state.round === 1 && state.stormStarted && state.players.some((entry) => entry.faction === 'ixians') && !state.hiddenMobileStrongholdSiteId) {
        state.hiddenMobileStrongholdSetupPending = true;
        state.active = state.players.findIndex((entry) => entry.faction === 'ixians');
        addLog('После первой бури Иксиане должны выбрать территорию для скрытой мобильной крепости.');
        render();
        return;
      }
      if (state.pendingMoritaniExtortion) { render(); showToast('Пауза Ментата: игроки отвечают на вымогательство.'); return; }
      if (state.winner) {
        render();
        showToast(state.winner.reason === 'no-winner' ? 'Партия завершена без победителя.' : `Победа: ${state.winner.factions.map((id) => faction(id).name).join(' и ')}.`);
        return;
      }
      if (state.phase === 1) {
        state.spiceBlowResolved = true;
        if (state.pendingGreatMakerVote) {
          render();
          showToast('Great Maker: требуется голосование перед завершением фазы.');
          return;
        }
        if (state.nexusWindowOpen && state.nexusRound === state.round) {
          addLog('Nexus открыт: договоритесь об альянсах и правах союзников, затем завершите Nexus.');
          render();
          showToast('Nexus открыт · альянсы можно заключить или разорвать');
          return;
        }
        if (state.advancedSpiceBlows && state.advancedSpiceBlowCount < 2) {
          render();
          showToast('Вспышка A разрешена · откройте вспышку B');
          return;
        }
      }
    }
    const choam = state.players.find((entry) => entry.faction === 'choam');
    const promptKey = `${state.round}:${state.phase}`;
    if (choam && state.choamDuplicatePromptSeen !== promptKey && DuneModel.choamDuplicateCandidates(choam.hand).length) {
      state.pendingChoamDuplicateSale = { round: state.round, phase: state.phase };
      state.active = state.players.findIndex((entry) => entry.faction === 'choam');
      addLog('Конец фазы: CHOAM может сбросить лишние дубликаты карт за 3 пряности каждый.');
      render();
      return;
    }
    if (beginChoamAllianceTradeAtPhaseEnd()) return;
    advanceResolvedPhase();
  }
  function passTurn() {
    if (!state.players.length) { showToast('Сначала откройте стол из лобби.'); return; }
    if (state.pendingIxianStrongholdAdvisor) { showToast('Сначала ответьте, будут ли Бене Гессерит сопровождать высадку.'); return; }
    if (state.winner) { showToast(state.winner.reason === 'no-winner' ? 'Партия завершена без победителя.' : 'Партия завершена: победитель уже определён.'); return; }
    if (state.pendingEcazAmbassador || state.pendingEcazAmbassadorEffect || state.pendingEcazAllianceOffer || state.pendingEcazAmbassadorPlacement) { showToast('Сначала разрешите текущее решение Эказ.'); return; }
    if (state.pendingChoamDuplicateSale) { showToast('Сначала завершите выбор дубликатов CHOAM.'); return; }
    if (state.pendingChoamWorthlessCancellation) { showToast('Сначала ответьте на эффект CHOAM Worthless.'); return; }
    if (state.pendingChoamAllianceTrade) { showToast('Сначала завершите или отклоните обмен картами CHOAM.'); return; }
    if (state.phase === 4) {
      if (state.revivalKaramaWindow) { showToast('Сначала завершите окно ответа Karama в фазе возрождения.'); return; }
      const current = player();
      if (current.revivalDone) return;
      current.revivalDone = true;
      const next = state.players.findIndex((entry, index) => index !== state.active && !entry.revivalDone);
      if (next >= 0) {
        state.active = next;
        addLog(`Возрождение: ход передан фракции «${faction(player().faction).name}».`);
      } else addLog('Все фракции завершили фазу возрождения.');
      render();
      return;
    }
    if (state.phase === 5) {
      const current = player();
      if (current.movementDone) return;
      if (current.harjMovementReady) { showToast('Сначала выполните дополнительное перемещение по карте Harj.'); return; }
      current.shipmentUsed = true;
      current.movementUsed = true;
      current.movementDone = true;
      const order = DuneModel.stormOrderIndices(state);
      const start = order.indexOf(state.active);
      let next = -1;
      for (let step = 1; step <= order.length; step++) {
        const index = order[(Math.max(0, start) + step) % order.length];
        if (!state.players[index].movementDone) { next = index; break; }
      }
      if (next >= 0) {
        state.active = next;
        addLog(`Фаза движения: ход передан фракции «${faction(player().faction).name}».`);
      } else {
        addLog('Все фракции завершили действия в фазе движения.');
      }
      render();
      return;
    }
    DuneModel.nextSeat(state, state.players.length);
    addLog(`Ход передан фракции «${faction(player().faction).name}».`);
    render();
  }
  function startGame() {
    if (state.roster.length !== state.count) return;
    state.maxRounds = Math.max(1, Math.min(10, Math.trunc(Number($('roundLimit')?.value) || 10)));
    state.advancedCollection = $('advancedRulesToggle')?.checked === true;
    state.advancedSpiceBlows = $('advancedSpiceBlowsToggle')?.checked === true;
    const stormDeckMode = $('stormDeckToggle')?.checked === true;
    const discovery = $('discoveryToggle')?.checked !== false;
    const leaderSkills = $('leaderSkillsToggle')?.checked === true;
    const treacheryExpansion = $('treacheryExpansionToggle')?.checked === true;
    state.homeworldsEnabled = $('homeworldsToggle')?.checked !== false;
    const initial = DuneModel.createGame(state.roster, { maxRounds: state.maxRounds, discovery, leaderSkills, treacheryExpansion, homeworlds: state.homeworldsEnabled });
    initial.advancedCollection = state.advancedCollection;
    initial.homeworldsEnabled = state.homeworldsEnabled;
    initial.advancedSpiceBlows = state.advancedSpiceBlows;
    if (stormDeckMode) {
      initial.stormDeckMode = true;
      initial.stormDeck = DuneModel.buildStormDeck(initial.rngSeed);
    }
    state.players = initial.players;
    for (const key of ['maxRounds', 'stormOrder', 'firstPlayer', 'armies', 'spiceOnMap', 'spiceBank', 'treacheryDeck', 'treacheryDiscard', 'traitorDeck', 'auction', 'tanks', 'revivalIncomeBlockedThisRound', 'revivalKaramaWindowInitialized', 'revivalKaramaWindow', 'revivalKaramaResponders', 'revivalKaramaResponseIndex', 'revivalForceLimitBoostFactions', 'tleilaxuRevivalBoostSetThisRound', 'choamInflation', 'choamInflationUsed', 'pendingChoamDuplicateSale', 'choamDuplicatePromptSeen', 'choamBlockedFreeRevivalFactions', 'pendingChoamWorthlessCancellation', 'choamMovementBlock', 'pendingChoamAllianceTrade', 'choamAllianceTradeUsedRound', 'choamAllianceTradePromptSeen', 'choamKullArmed', 'choamKullBlocked', 'tupileOccupantFaction', 'techTokens', 'techTokenShipmentTriggered', 'techTokenIncomeCollected', 'moritaniSetupPending', 'hiddenMobileStrongholdSiteId', 'hiddenMobileStrongholdSetupPending', 'hiddenMobileStrongholdAdvisors', 'pendingIxianStrongholdAdvisor', 'ixianStrongholdMovedRound', 'ixianStrongholdKaramaUsed', 'moritaniTerrorTokens', 'moritaniSpentTerrorTypes', 'moritaniAftermathSites', 'pendingMoritaniTerror', 'moritaniExtortion', 'pendingMoritaniExtortion', 'moritaniMentatResolvedRound', 'moritaniExecutedFactions', 'moritaniDukeVidal', 'ecazAmbassadorPool', 'ecazLoyaltyTraitor', 'ecazAmbassadorSupply', 'ecazAmbassadorTriggered', 'ecazAmbassadors', 'ecazAmbassadorsPlacedThisRound', 'ecazAmbassadorPlacementRound', 'pendingEcazAmbassadorPlacement', 'pendingEcazAmbassador', 'pendingEcazAmbassadorEffect', 'pendingEcazAllianceOffer', 'dukeVidalOwner', 'dukeVidalTemporary', 'dukeVidalUsedRound', 'moritaniRevealedTraitors', 'moritaniExecutionReplacementPending', 'pendingMoritaniExecution', 'pendingMoritaniAllyKeep', 'moritaniTerrorUsedRound', 'moritaniGrummanUsedRound', 'stormSector', 'stormStarted', 'stormForecast', 'stormOverride', 'stormDeck', 'stormDiscard', 'stormCard', 'stormDeckMode', 'stormWheelDials', 'ecologicalStationFaction', 'ecologicalStationUsedRound', 'stormPauseThisRound', 'homeworldForces', 'homeworldOccupiers', 'homeworldSides', 'noFieldTokens', 'noFieldUsedLast', 'noFieldRevealed', 'richeseLiquidationBlockedRound', 'richeseBlackMarketBlockedRound', 'richeseNoFieldBlockedRound', 'auctionMethod', 'sardaukar', 'strongholdCards', 'bgAdvisors', 'bgAdvisorOpportunities', 'nexusDeck', 'nexusDiscard', 'nexusPlayed', 'rihaniDeciphererFaction', 'guildFoldSpaceTakenRound', 'guildFoldSpaceBlockedRound', 'discoveryEnabled', 'spiceDeckBase', 'discoveryTokens', 'discoveryOnMap', 'discoveryStormAdjust', 'recruitsRound', 'harvesterPlayedRound', 'treacheryExpansion', 'stormMovementPreview', 'shieldWallDestroyed', 'spiceDeck', 'spiceDiscard', 'spiceDiscardA', 'spiceDiscardB', 'advancedSpiceBlowCount', 'spiceWormsThisPhase', 'lastSpiceSiteA', 'lastSpiceSiteB', 'lastSpiceSite', 'nexusRound', 'nexusWindowOpen', 'spiceBlowResolved', 'pendingGreatMakerVote', 'pendingFremenBlessMaker', 'pendingCalledWorms', 'greatMakerWormRideRound', 'wormRideSites', 'wormRideForces', 'fremenWormTarget', 'winner', 'alliances', 'lastBattleRolls', 'leadersInTanks', 'capturedLeaders', 'revivedLeaders', 'usedLeaders', 'battleState', 'truthtrancePrompt', 'pendingHarkonnenVendetta', 'pendingAtreidesGoldenPathReveal', 'rngSeed']) state[key] = initial[key];
    state.active = initial.active; state.round = 1; state.phase = 0; state.selectedSite = null; state.selectedHomeworld = null; state.log = [];
    $('lobbyOverlay').classList.add('hidden');
    addLog(`Стол открыт: ${state.players.length} фракции, максимум ${state.maxRounds} раундов. Активна «${faction(player().faction).name}».`);
    render();
    showToast('Стол готов · выберите сектор на карте');
  }
  function newGame() {
    const ok = !state.players.length || window.confirm('Начать новую партию? Если нужна копия текущего состояния, сначала скачайте сохранение.');
    if (!ok) return;
    state.players = []; state.active = 0; state.round = 1; state.phase = 0; state.selectedSite = null; state.selectedHomeworld = null; state.armies = {}; state.log = [];
    if (state.roster.length < 2) state.roster = DEFAULT_SELECTION.slice();
    state.count = Math.max(2, Math.min(6, state.roster.length));
    $('lobbyOverlay').classList.remove('hidden');
    renderLobby(); render();
  }
  function downloadSave() {
    persist();
    const data = { version: 2, savedAt: new Date().toISOString(), ...state };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `dune-table-round-${state.round}.json`; a.click(); URL.revokeObjectURL(url);
    showToast('Состояние стола сохранено в файл.');
  }
  function setZoom(value) {
    state.zoom = Math.max(.8, Math.min(1.5, value));
    render();
  }
  function centerMap() { state.zoom = 1; state.panX = 0; state.panY = 0; if (typeof DuneWorld3D !== 'undefined') DuneWorld3D.resetCamera(); render(); }

  $('advancedRulesToggle')?.addEventListener('change', () => { state.advancedCollection = $('advancedRulesToggle').checked; persist(); });
  $('advancedSpiceBlowsToggle')?.addEventListener('change', () => { state.advancedSpiceBlows = $('advancedSpiceBlowsToggle').checked; persist(); });
  $('homeworldsToggle')?.addEventListener('change', () => {
    state.homeworldsEnabled = $('homeworldsToggle').checked !== false;
    // The switch belongs to the module as a whole, so it also clears a selection
    // that pointed at a card which is no longer in play.
    if (!state.homeworldsEnabled) state.selectedHomeworld = null;
    persist();
    render();
  });
  $('countMinus').addEventListener('click', () => {
    if (state.count > 2) {
      state.count--;
      while (state.roster.length > state.count) state.roster.pop();
      renderLobby();
    }
  });
  $('countPlus').addEventListener('click', () => {
    if (state.count < 6) { state.count++; renderLobby(); }
  });
  $('startGame').addEventListener('click', startGame);
  $('resumeGame').addEventListener('click', () => { $('lobbyOverlay').classList.add('hidden'); render(); showToast('Партия продолжена.'); });
  $('advancePhase').addEventListener('click', nextPhase);
  $('handoff').addEventListener('click', passTurn);
  $('newGame').addEventListener('click', newGame);
  $('saveGame').addEventListener('click', downloadSave);
  $('helpOpen').addEventListener('click', () => $('helpOverlay').classList.remove('hidden'));
  document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => $(button.dataset.close).classList.add('hidden')));
  $('helpOverlay').addEventListener('click', (event) => { if (event.target === $('helpOverlay')) $('helpOverlay').classList.add('hidden'); });
  $('zoomIn').addEventListener('click', () => setZoom(state.zoom + .1));
  $('zoomOut').addEventListener('click', () => setZoom(state.zoom - .1));
  $('zoomLabel').addEventListener('click', centerMap);
  $('centerMap').addEventListener('click', centerMap);
  $('toggle3d')?.addEventListener('click', () => { if (typeof DuneWorld3D !== 'undefined') DuneWorld3D.toggle(); });
  $('playersToggle').addEventListener('click', () => {
    $('playersPanel').classList.toggle('collapsed');
    $('playersToggle').textContent = $('playersPanel').classList.contains('collapsed') ? '+' : '−';
  });
  document.querySelectorAll('[data-dock]').forEach((button) => button.addEventListener('click', () => {
    const tab = button.dataset.dock;
    state.dock = state.dock === tab ? 'closed' : tab;
    document.querySelectorAll('[data-dock]').forEach((b) => b.classList.toggle('active', b.dataset.dock === state.dock));
    renderDock();
  }));

  const viewport = $('mapViewport');
  viewport.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.map-site') || event.target.closest('.homeworld-field')) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      dragStart = { x: event.clientX, y: event.clientY, panX: state.panX, panY: state.panY, rotating: event.shiftKey && typeof DuneWorld3D !== 'undefined' && DuneWorld3D.status().enabled };
      viewport.classList.add('dragging');
      viewport.setPointerCapture(event.pointerId);
    }
  });
  viewport.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId) || pointers.size !== 1 || !dragStart) return;
    if (dragStart.rotating) {
      DuneWorld3D.rotate(event.clientX - dragStart.x, event.clientY - dragStart.y);
      dragStart.x = event.clientX; dragStart.y = event.clientY;
      return;
    }
    state.panX = dragStart.panX + event.clientX - dragStart.x;
    state.panY = dragStart.panY + event.clientY - dragStart.y;
    $('mapSurface').style.setProperty('--pan-x', `${state.panX}px`);
    $('mapSurface').style.setProperty('--pan-y', `${state.panY}px`);
  });
  function endPointer(event) {
    pointers.delete(event.pointerId);
    if (!pointers.size) { dragStart = null; viewport.classList.remove('dragging'); persist(); }
  }
  viewport.addEventListener('pointerup', endPointer);
  viewport.addEventListener('pointercancel', endPointer);
  viewport.addEventListener('wheel', (event) => {
    event.preventDefault();
    state.zoom = Math.max(.8, Math.min(1.5, state.zoom + (event.deltaY < 0 ? .06 : -.06)));
    render();
  }, { passive: false });

  document.addEventListener('keydown', (event) => {
    if (event.target.matches('input,textarea,select')) return;
    if (event.key === 'Escape') {
      const help = $('helpOverlay');
      if (!help.classList.contains('hidden')) help.classList.add('hidden');
      else if (!$('lobbyOverlay').classList.contains('hidden') && state.players.length) $('lobbyOverlay').classList.add('hidden');
      return;
    }
    if (event.key === 'Enter') { event.preventDefault(); nextPhase(); }
    else if (event.key === 'Tab') { event.preventDefault(); if (state.phase === 3) passAuctionTurn(); else passTurn(); }
  });

  if (typeof DuneWorld3D !== 'undefined') DuneWorld3D.init();
  restore();
  renderLobby();
  render();
  if (state.players.length) {
    $('lobbyOverlay').classList.remove('hidden');
    $('startGame').innerHTML = 'Начать новую <b>→</b>';
    $('startGame').disabled = state.roster.length !== state.count;
    showToast('Сохранённый стол загружен. Откройте новую партию или нажмите Esc для продолжения.');
  }
})();
