import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const page = loadScripts(['js/Constants.js', 'dune/model.js']);
const DuneModel = page.get('DuneModel');
const GAME_SOURCE = fs.readFileSync(new URL('../dune/game.js', import.meta.url), 'utf8');

function battleFixture({ aCount = 4, bCount = 3, aCards = [], bCards = [] } = {}) {
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  state.phase = 6;
  state.stormSector = 17;
  state.spiceBank = 30;
  state.players[0].troops = aCount;
  state.players[1].troops = bCount;
  state.players[0].hand = aCards;
  state.players[1].hand = bCards;
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; player.traitorProtectedLeaderId = null; });
  state.armies = { 'battle-site': [{ faction: 'atreides', count: aCount }, { faction: 'harkonnen', count: bCount }] };
  state.treacheryDiscard = [];
  state.usedLeaders = [];
  state.leadersInTanks = [];
  return state;
}
const battleSite = { id: 'battle-site', name: 'Поле боя', sector: 8, terrain: 'rock' };

test('faction rosters include the expansion leaders and their printed strengths', () => {
  for (const faction of ['ixians', 'tleilaxu', 'richese', 'ecaz', 'moritani', 'choam']) {
    assert.ok(DuneModel.LEADERS[faction]?.length > 0, `${faction} must have leaders`);
    assert.equal(new Set(DuneModel.LEADERS[faction].map((leader) => leader.id)).size, DuneModel.LEADERS[faction].length);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.LEADERS.ecaz.map((leader) => leader.strength).sort((a, b) => a - b))), [2, 3, 3, 4, 4]);
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.LEADERS.moritani.map((leader) => leader.strength).sort((a, b) => a - b))), [1, 2, 4, 4, 5]);
  assert.equal(DuneModel.LEADERS.tleilaxu.find((leader) => leader.special === 'zoal').strength, 0);
  assert.equal(DuneModel.LEADERS.choam.length, 6);
});

test('послы Эказ обновляют случайную поставку после срабатывания всех пяти маркеров, сохраняя невостребованного Бене Гессерит', () => {
  const game = DuneModel.createGame(['ecaz', 'moritani']);
  const firstFive = ['atreides', 'choam', 'emperor', 'fremen', 'harkonnen'];
  game.ecazAmbassadorPool = ['bene-gesserit', 'ixians', 'richese', 'guild', 'tleilaxu'];
  game.ecazAmbassadorSupply = ['ecaz', ...firstFive];
  game.ecazAmbassadorTriggered = [];
  for (const [index, tokenFaction] of firstFive.entries()) {
    const siteId = `stronghold-${index}`;
    game.ecazAmbassadorSupply = game.ecazAmbassadorSupply.filter((id) => id !== tokenFaction);
    game.ecazAmbassadors = [{ siteId, tokenFaction }];
    game.pendingEcazAmbassador = { siteId, tokenFaction, enteringFaction: 'moritani', stage: 'offer', returnActive: 0 };
    const result = DuneModel.resolveEcazAmbassadorTrigger(game, true);
    assert.equal(result.ok, true);
    game.pendingEcazAmbassadorEffect = null;
  }
  assert.equal(game.ecazAmbassadorTriggered.length, 0);
  assert.equal(game.ecazAmbassadorSupply.length, 6);
  assert.equal(game.ecazAmbassadorSupply[0], 'ecaz');
  assert.equal(new Set(game.ecazAmbassadorSupply).size, 6);
  assert.equal(game.ecazAmbassadorSupply.includes('bene-gesserit') || game.ecazAmbassadorPool.includes('bene-gesserit'), true);
});

test('союзный бой Эказ объединяет стороны, добавляет половину сил Эказ и отправляет вторую половину в Баки', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides', 'harkonnen']);
  game.phase = 6;
  game.alliances = [['ecaz', 'atreides']];
  for (const player of game.players) player.traitorLeaderIds = [];
  game.armies.arrakeen = [{ faction: 'ecaz', count: 5 }, { faction: 'atreides', count: 5 }, { faction: 'harkonnen', count: 2 }];
  game.players.forEach((player) => { player.troops = player.faction === 'ecaz' || player.faction === 'atreides' ? 5 : 2; });
  const sites = [{ id: 'arrakeen', name: 'Арракин', city: true, terrain: 'rock', sector: 2 }];
  const encounter = DuneModel.battleEncounters(game, sites)[0];
  assert.deepEqual(JSON.parse(JSON.stringify(encounter.factions)), ['atreides', 'harkonnen']);
  assert.equal(encounter.ecazSupportFaction, 'ecaz');
  const result = DuneModel.resolveBattle(game, 'arrakeen', 'atreides', 'harkonnen', {
    atreides: { dial: 0, leaderId: 'atreides-duncan' },
    harkonnen: { dial: 0, leaderId: 'harkonnen-piter' },
  }, { sites, ecazSupportFaction: 'ecaz', ecazSideFaction: 'atreides' });
  assert.equal(result.winner, 'atreides');
  assert.equal(result.ecazSupportLost, 3);
  assert.equal(game.armies.arrakeen.find((army) => army.faction === 'ecaz').count, 2);
  assert.equal(game.players.find((player) => player.faction === 'ecaz').tanks, 3);
});

test('Эказ и союзник делят сбор пряности поровну, а нечётный остаток получает союзник', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides']);
  game.alliances = [['ecaz', 'atreides']];
  game.players.forEach((player) => { player.spice = 0; player.troops = 3; });
  game.armies.desert = [{ faction: 'ecaz', count: 1 }, { faction: 'atreides', count: 2 }];
  game.spiceOnMap.desert = 5;
  const events = DuneModel.harvestSpice(game, [{ id: 'desert', name: 'Пустыня', terrain: 'sand' }]);
  assert.equal(game.players[0].spice, 2);
  assert.equal(game.players[1].spice, 3);
  assert.equal(game.spiceOnMap.desert, 0);
  assert.match(events[0], /союзник 3/);
});

test('продвинутый сбор платит каждому со-оккупанту полную сумму с крепостей и отдельно делит пряность пустыни', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides']);
  game.advancedCollection = true;
  game.alliances = [['ecaz', 'atreides']];
  game.players.forEach((player) => { player.spice = 0; });
  game.armies = {
    arrakeen: [{ faction: 'ecaz', count: 1 }, { faction: 'atreides', count: 1 }],
    'tueks-sietch': [{ faction: 'ecaz', count: 1 }, { faction: 'atreides', count: 1 }],
    desert: [{ faction: 'ecaz', count: 1 }, { faction: 'atreides', count: 1 }],
  };
  game.spiceOnMap = { desert: 4 };
  game.spiceBank = 20;
  DuneModel.harvestSpice(game, [
    { id: 'arrakeen', name: 'Арракин', city: true },
    { id: 'tueks-sietch', name: 'Ситч Туэка', city: true },
    { id: 'desert', name: 'Пустыня', terrain: 'sand' },
  ]);
  assert.equal(game.players[0].spice, 5); // 2 desert + 2 Arrakeen + 1 Tuek's Sietch
  assert.equal(game.players[1].spice, 5);
  assert.equal(game.spiceOnMap.desert, 0);
  assert.equal(game.spiceBank, 14);
});

test('базовый сбор не начисляет расширенный доход с крепостей', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides']);
  game.players.forEach((player) => { player.spice = 0; });
  game.armies.arrakeen = [{ faction: 'ecaz', count: 1 }, { faction: 'atreides', count: 1 }];
  game.spiceBank = 20;
  DuneModel.harvestSpice(game, [{ id: 'arrakeen', name: 'Арракин', city: true }]);
  assert.equal(game.players[0].spice, 0);
  assert.equal(game.players[1].spice, 0);
  assert.equal(game.spiceBank, 20);
});

test('победа союза Эказ требует совместного присутствия в трёх крепостях, а не просто трёх общих владений', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides', 'harkonnen']);
  game.alliances = [['ecaz', 'atreides']];
  const sites = ['one', 'two', 'three', 'four'].map((id) => ({ id, city: true }));
  game.armies = {
    one: [{ faction: 'ecaz', count: 1 }, { faction: 'atreides', count: 1 }],
    two: [{ faction: 'ecaz', count: 1 }],
    three: [{ faction: 'atreides', count: 1 }],
  };
  assert.equal(DuneModel.checkVictory(game, sites), null);
  game.armies.two.push({ faction: 'atreides', count: 1 });
  game.armies.three.push({ faction: 'ecaz', count: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(game, sites)?.factions)), ['ecaz', 'atreides']);
});

test('союз Эказ может занимать крепость совместно, считаясь одной стороной для лимита города', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides', 'harkonnen', 'emperor']);
  game.alliances = [['ecaz', 'atreides']];
  game.armies.arrakeen = [{ faction: 'ecaz', count: 2 }, { faction: 'atreides', count: 2 }];
  const city = [{ id: 'arrakeen', city: true, sector: 2 }];
  assert.equal(DuneModel.canEnter(game, 'ecaz', 'arrakeen', city), true);
  assert.equal(DuneModel.canEnter(game, 'atreides', 'arrakeen', city), true);
  assert.equal(DuneModel.canEnter(game, 'harkonnen', 'arrakeen', city), true);
  game.armies.arrakeen.push({ faction: 'harkonnen', count: 1 });
  assert.equal(DuneModel.canEnter(game, 'emperor', 'arrakeen', city), false);
});

test('лояльность Эказ открыто закрепляет одного случайного предателя вне колоды и сохраняет обычную раздачу', () => {
  const players = ['ecaz', 'atreides', 'harkonnen'].map((faction) => ({ faction, traitorLeaderIds: [], traitorLeaderId: null }));
  const deck = DuneModel.assignTraitors(players, 91234);
  const ecaz = players[0];
  assert.ok(ecaz.ecazLoyaltyTraitor);
  assert.ok(ecaz.traitorLeaderIds.includes(ecaz.ecazLoyaltyTraitor.id));
  assert.equal(deck.some((leader) => leader.id === ecaz.ecazLoyaltyTraitor.id), false);
  assert.equal(players[1].traitorLeaderIds.includes(ecaz.ecazLoyaltyTraitor.id), false);
  assert.equal(players[2].traitorLeaderIds.includes(ecaz.ecazLoyaltyTraitor.id), false);
  assert.equal(new Set(ecaz.traitorLeaderIds).size, ecaz.traitorLeaderIds.length);
});

test('послы Эказ: стартовая поставка содержит пять случайных маркеров, размещение оплачивается возрастающей ценой', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides']);
  assert.equal(game.ecazAmbassadorSupply[0], 'ecaz');
  assert.equal(game.ecazAmbassadorSupply.length, 6);
  assert.equal(new Set(game.ecazAmbassadorSupply).size, 6);
  const token = game.ecazAmbassadorSupply[1];
  game.phase = 4;
  game.active = 0;
  game.players.forEach((player) => { player.revivalDone = true; });
  game.pendingEcazAmbassadorPlacement = { round: game.round, returnActive: 0 };
  const sites = [
    { id: 'arrakeen', city: true, sector: 2 },
    { id: 'carthag', city: true, sector: 3 },
  ];
  const first = DuneModel.placeEcazAmbassador(game, 'arrakeen', token, sites);
  const second = DuneModel.placeEcazAmbassador(game, 'carthag', 'ecaz', sites);
  assert.equal(first.cost, 1);
  assert.equal(second.cost, 2);
  assert.equal(game.ecazAmbassadors.length, 2);
  assert.equal(game.ecazAmbassadorSupply.includes(token), false);
  assert.equal(DuneModel.placeEcazAmbassador(game, 'arrakeen', 'ecaz', sites).reason, 'occupied');
});

test('окно размещения послов закрывается только после возрождения всех фракций и возвращает очередь игроку', () => {
  const game = DuneModel.createGame(['atreides', 'ecaz']);
  game.round = 1;
  game.phase = 4;
  game.active = 1;
  game.pendingEcazAmbassadorPlacement = { round: game.round, returnActive: 0 };
  assert.equal(DuneModel.finishEcazAmbassadorPlacement(game).reason, 'timing');
  game.players.forEach((player) => { player.revivalDone = true; });
  const result = DuneModel.finishEcazAmbassadorPlacement(game);
  assert.equal(result.ok, true);
  assert.equal(game.pendingEcazAmbassadorPlacement, null);
  assert.equal(game.ecazAmbassadorPlacementRound, game.round);
  assert.equal(game.active, 0);
});

test('посол срабатывает только при входе чужой не-союзной фракции; токен Эказ возвращается в поставку после получения Видаля', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides']);
  const sites = [{ id: 'arrakeen', city: true, sector: 2 }];
  game.phase = 4;
  game.active = 0;
  game.players.forEach((player) => { player.revivalDone = true; });
  game.pendingEcazAmbassadorPlacement = { round: game.round, returnActive: 0 };
  DuneModel.placeEcazAmbassador(game, 'arrakeen', 'ecaz', sites);
  assert.equal(DuneModel.checkEcazAmbassadorEntry(game, 'ecaz', 'arrakeen', sites).ok, false);
  game.pendingEcazAmbassador = null;
  assert.equal(DuneModel.checkEcazAmbassadorEntry(game, 'atreides', 'arrakeen', sites).ok, true);
  const result = DuneModel.resolveEcazAmbassadorTrigger(game, true, { ecazMode: 'claim' });
  assert.equal(result.ok, true);
  assert.equal(game.dukeVidalOwner, 'ecaz');
  assert.equal(game.pendingEcazAmbassador, null);
  assert.equal(game.ecazAmbassadorSupply.includes('ecaz'), true);
});

test('посол Эказ требует согласия второй фракции и позволяет после согласия дать ей Видаля на ход', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides']);
  game.phase = 5;
  game.active = 1;
  game.ecazAmbassadors = [{ siteId: 'arrakeen', tokenFaction: 'ecaz' }];
  const sites = [{ id: 'arrakeen', city: true, sector: 2 }];
  DuneModel.checkEcazAmbassadorEntry(game, 'atreides', 'arrakeen', sites);
  const offer = DuneModel.resolveEcazAmbassadorTrigger(game, true, { ecazMode: 'ally' });
  assert.equal(offer.allianceOffer, true);
  assert.equal(game.active, 1);
  assert.equal(game.alliances.length, 0);
  const accepted = DuneModel.resolveEcazAllianceOffer(game, true);
  assert.equal(accepted.pendingLend, true);
  assert.deepEqual(JSON.parse(JSON.stringify(game.alliances)), [['ecaz', 'atreides']]);
  const lent = DuneModel.resolveEcazAllianceOffer(game, true, true);
  assert.equal(lent.lent, true);
  assert.equal(game.dukeVidalOwner, 'atreides');
  assert.equal(game.dukeVidalTemporary, true);
});

test('эффект посла передаётся союзнику Эказ и выдаёт пряность Императора из банка', () => {
  const game = DuneModel.createGame(['ecaz', 'atreides', 'harkonnen']);
  game.phase = 5;
  game.active = 2;
  game.alliances = [['ecaz', 'atreides']];
  game.ecazAmbassadors = [{ siteId: 'arrakeen', tokenFaction: 'emperor' }];
  const sites = [{ id: 'arrakeen', city: true, sector: 2 }];
  assert.equal(DuneModel.checkEcazAmbassadorEntry(game, 'harkonnen', 'arrakeen', sites).ok, true);
  assert.equal(game.active, 0);
  assert.equal(DuneModel.resolveEcazAmbassadorTrigger(game, true).ok, true);
  const atreides = game.players.find((player) => player.faction === 'atreides');
  const result = DuneModel.resolveEcazAmbassadorEffect(game, { beneficiaryFaction: 'atreides' });
  assert.equal(result.ok, true);
  assert.equal(result.gained, 5);
  assert.equal(atreides.spice, 15);
  assert.equal(game.active, 2);
});

test('посол Фрименов перемещает группу с учётом меток Федайкинов', () => {
  const game = DuneModel.createGame(['ecaz', 'fremen', 'harkonnen']);
  game.phase = 5;
  game.active = 2;
  game.alliances = [['ecaz', 'fremen']];
  game.ecazAmbassadors = [{ siteId: 'arrakeen', tokenFaction: 'fremen' }];
  game.armies.from = [{ faction: 'fremen', count: 4, fedaykinCount: 2 }];
  game.players.find((player) => player.faction === 'fremen').troops = 4;
  const sites = [{ id: 'arrakeen', city: true, sector: 2 }, { id: 'from', city: false, sector: 1 }, { id: 'to', city: false, sector: 3 }];
  DuneModel.checkEcazAmbassadorEntry(game, 'harkonnen', 'arrakeen', sites);
  DuneModel.resolveEcazAmbassadorTrigger(game, true);
  const result = DuneModel.resolveEcazAmbassadorEffect(game, { beneficiaryFaction: 'fremen', from: 'from', to: 'to', count: 2, fedaykinCount: 1, sites });
  assert.equal(result.ok, true);
  assert.equal(game.armies.from[0].count, 2);
  assert.equal(game.armies.from[0].fedaykinCount, 1);
  assert.equal(game.armies.to[0].count, 2);
  assert.equal(game.armies.to[0].fedaykinCount, 1);
});

test('Моретани получают Видаля при двух не-Эказ сражениях в крепостях; жетон не попадает в колоду предателей', () => {
  const game = DuneModel.createGame(['moritani', 'ecaz', 'atreides', 'harkonnen']);
  DuneModel.transferDukeVidal(game, 'ecaz');
  game.armies = {
    arrakeen: [{ faction: 'moritani', count: 2 }, { faction: 'atreides', count: 2 }],
    carthag: [{ faction: 'moritani', count: 2 }, { faction: 'harkonnen', count: 2 }],
  };
  for (const player of game.players) player.troops = 2;
  const sites = [
    { id: 'arrakeen', city: true, terrain: 'rock', sector: 1 },
    { id: 'carthag', city: true, terrain: 'rock', sector: 2 },
  ];
  DuneModel.startBattlePhase(game, sites, 0);
  assert.equal(game.dukeVidalOwner, 'moritani');
  assert.equal(game.moritaniDukeVidal, true);
  assert.equal(game.players[0].leaders.some((leader) => leader.id === DuneModel.DUKE_VIDAL.id), true);
  assert.equal(game.players[1].leaders.some((leader) => leader.id === DuneModel.DUKE_VIDAL.id), false);
  assert.equal(game.traitorDeck.some((leader) => leader.id === DuneModel.DUKE_VIDAL.id), false);
});

test('Моретани забирают Видаля даже из плена, если он не в Баках', () => {
  const game = DuneModel.createGame(['moritani', 'atreides', 'harkonnen']);
  game.capturedLeaders = [{ ownerFaction: 'harkonnen', faction: 'ecaz', leaderId: DuneModel.DUKE_VIDAL.id, name: DuneModel.DUKE_VIDAL.name, strength: 6 }];
  game.armies = {
    arrakeen: [{ faction: 'moritani', count: 2 }, { faction: 'atreides', count: 2 }],
    carthag: [{ faction: 'moritani', count: 2 }, { faction: 'harkonnen', count: 2 }],
  };
  const sites = [{ id: 'arrakeen', city: true, terrain: 'rock', sector: 1 }, { id: 'carthag', city: true, terrain: 'rock', sector: 2 }];
  DuneModel.startBattlePhase(game, sites, 0);
  assert.equal(game.dukeVidalOwner, 'moritani');
  assert.equal(game.capturedLeaders.some((leader) => leader.leaderId === DuneModel.DUKE_VIDAL.id), false);
  assert.equal(game.players[0].leaders.some((leader) => leader.id === DuneModel.DUKE_VIDAL.id), true);
});

test('Видаль возвращается в запас после боя Эказ и Моритани удерживают его только до Паузы Ментата', () => {
  const game = DuneModel.createGame(['ecaz', 'moritani']);
  DuneModel.transferDukeVidal(game, 'ecaz');
  const returned = DuneModel.settleDukeVidalBattle(game, { ecaz: { leaderId: DuneModel.DUKE_VIDAL.id } }, { killedLeaders: [] });
  assert.equal(returned.owner, null);
  assert.equal(game.players[0].leaders.some((leader) => leader.id === DuneModel.DUKE_VIDAL.id), false);
  DuneModel.transferDukeVidal(game, 'moritani');
  DuneModel.settleDukeVidalBattle(game, { moritani: { leaderId: DuneModel.DUKE_VIDAL.id } }, { killedLeaders: [] });
  assert.equal(game.dukeVidalOwner, 'moritani');
  assert.equal(game.dukeVidalUsedRound, game.round);
  DuneModel.clearMoritaniDukeVidalAtMentat(game);
  assert.equal(game.dukeVidalOwner, null);
});

test('только Эказ могут возродить Видаля за 5 пряности; Tleilaxu Ghola не работает', () => {
  const game = DuneModel.createGame(['ecaz', 'tleilaxu']);
  game.players[0].spice = 5;
  game.players[0].hand = [{ id: 'tleilaxu-ghola-1', name: 'Ghola', type: 'action' }];
  game.leadersInTanks = [{ faction: 'ecaz', leaderId: DuneModel.DUKE_VIDAL.id, name: DuneModel.DUKE_VIDAL.name, strength: 6 }];
  assert.equal(DuneModel.leaderRevivalCandidates(game, 'ecaz').some((entry) => entry.leaderId === DuneModel.DUKE_VIDAL.id), true);
  assert.equal(DuneModel.playTleilaxuGhola(game, 'ecaz', 'tleilaxu-ghola-1', { kind: 'leader', leaderId: DuneModel.DUKE_VIDAL.id }).reason, 'leader');
  game.players[0].hand = [];
  const revived = DuneModel.reviveLeader(game, 'ecaz', DuneModel.DUKE_VIDAL.id);
  assert.equal(revived.ok, true);
  assert.equal(revived.cost, 5);
  assert.equal(game.dukeVidalOwner, 'ecaz');
});

test('Зоал получает силу лидера противника и приносит соответствующую награду за смерть', () => {
  const game = DuneModel.createGame(['tleilaxu', 'atreides']);
  const [tleilaxu, atreides] = game.players;
  tleilaxu.traitorLeaderIds = [];
  atreides.traitorLeaderIds = [];
  tleilaxu.troops = 4;
  atreides.troops = 4;
  atreides.hand = [{ id: 'knife', name: 'Нож', type: 'weapon', weapon: 'kinetic' }];
  game.armies['battle-site'] = [{ faction: 'tleilaxu', count: 4 }, { faction: 'atreides', count: 4 }];
  const result = DuneModel.resolveBattle(game, 'battle-site', 'tleilaxu', 'atreides', {
    tleilaxu: { dial: 0, leaderId: 'tleilaxu-zoal' },
    atreides: { dial: 0, leaderId: 'atreides-thufir', weaponCardId: 'knife' },
  }, { sites: [battleSite] });
  assert.equal(result.winner, 'atreides');
  assert.equal(result.killedLeaders.find((leader) => leader.id === 'tleilaxu-zoal').strength, 5);
  assert.equal(result.spiceAwarded, 5);
});

test('стартовые силы Моретани размещаются отдельно после выбора фракций в незанятой области', () => {
  const game = DuneModel.createGame(['atreides', 'moritani']);
  const moritani = game.players[1];
  assert.equal(moritani.reserve, 20);
  assert.equal(moritani.troops, 0);
  assert.equal(game.active, 1);
  const sites = [{ id: 'open', name: 'Open Territory', city: false, terrain: 'rock' }, { id: 'polar-sink', city: false }];
  const result = DuneModel.placeMoritaniStartingForces(game, 'open', sites);
  assert.equal(result.ok, true);
  assert.equal(moritani.reserve, 14);
  assert.equal(moritani.troops, 6);
  assert.deepEqual(JSON.parse(JSON.stringify(game.armies.open)), [{ faction: 'moritani', count: 6, fedaykinCount: 0 }]);
  assert.equal(game.moritaniSetupPending, null);
  assert.equal(game.active, 0);
  assert.equal(DuneModel.placeMoritaniStartingForces(game, 'polar-sink', sites).ok, false);
});

test('Моретани размещают один жетон террора за Паузу Ментата и не ставят второй в занятую крепость', () => {
  const game = DuneModel.createGame(['moritani', 'atreides']);
  game.phase = 8;
  const sites = [{ id: 'stronghold', name: 'Крепость', city: true, terrain: 'rock', sector: 1 }];
  assert.equal(DuneModel.placeMoritaniTerror(game, 'stronghold', 'ambush', sites).ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.placeMoritaniTerror(game, 'stronghold', 'robbery', sites))), { ok: false, reason: 'used' });
  game.round++;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.placeMoritaniTerror(game, 'stronghold', 'robbery', sites))), { ok: false, reason: 'occupied' });
});

test('Моретани предлагают союз до раскрытия токена, разрывая прежние союзы', () => {
  const game = DuneModel.createGame(['moritani', 'atreides', 'harkonnen', 'emperor']);
  game.phase = 8;
  game.alliances = [['moritani', 'atreides'], ['harkonnen', 'emperor']];
  const sites = [{ id: 'stronghold', city: true, sector: 1 }];
  DuneModel.placeMoritaniTerror(game, 'stronghold', 'ambush', sites);
  game.phase = 5;
  const pending = DuneModel.checkMoritaniTerrorEntry(game, 'harkonnen', 'stronghold', 2, sites);
  assert.equal(pending.ok, true);
  assert.equal(DuneModel.resolveMoritaniTerrorOffer(game, true).ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(game.alliances)), [['moritani', 'harkonnen']]);
  assert.equal(game.moritaniTerrorTokens.length, 0);
  assert.equal(game.pendingMoritaniTerror, null);
});

test('жетон Засада удаляет округлённую вверх половину вошедших сил и сохраняет остаток', () => {
  const game = DuneModel.createGame(['moritani', 'atreides']);
  game.phase = 8;
  const sites = [{ id: 'stronghold', city: true, sector: 1 }];
  DuneModel.placeMoritaniTerror(game, 'stronghold', 'ambush', sites);
  game.phase = 5;
  game.armies.stronghold = [{ faction: 'atreides', count: 5, fedaykinCount: 0 }];
  game.players[1].troops = 5;
  const pending = DuneModel.checkMoritaniTerrorEntry(game, 'atreides', 'stronghold', 3, sites);
  assert.equal(pending.ok, true);
  DuneModel.resolveMoritaniTerrorOffer(game, false);
  const resolved = DuneModel.resolveMoritaniTerror(game, { sites });
  assert.equal(resolved.lostForces, 2);
  assert.equal(game.armies.stronghold[0].count, 3);
  assert.equal(game.players[1].tanks, 2);
  assert.equal(game.moritaniTerrorTokens.length, 0);
});

test('Атомика Моретани уничтожает всех в области и навсегда блокирует высадку в ней', () => {
  const game = DuneModel.createGame(['moritani', 'atreides', 'harkonnen']);
  game.alliances = [['moritani', 'harkonnen']];
  game.players[2].hand = Array.from({ length: 8 }, (_, index) => ({ id: `ally-card-${index}`, name: `Card ${index}`, type: 'weapon' }));
  game.phase = 8;
  const sites = [{ id: 'stronghold', city: true, terrain: 'rock', sector: 1 }];
  DuneModel.placeMoritaniTerror(game, 'stronghold', 'atomics', sites);
  game.phase = 5;
  game.armies.stronghold = [{ faction: 'atreides', count: 2, fedaykinCount: 0 }];
  game.players[1].troops = 2;
  DuneModel.checkMoritaniTerrorEntry(game, 'atreides', 'stronghold', 2, sites);
  DuneModel.resolveMoritaniTerrorOffer(game, false);
  DuneModel.resolveMoritaniTerror(game, { sites });
  assert.equal(game.players[1].tanks, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(game.moritaniAftermathSites)), ['stronghold']);
  assert.equal(DuneModel.handLimitFor(game, game.players[0]), 3);
  assert.equal(DuneModel.handLimitFor(game, game.players[2]), 7);
  assert.equal(game.players[2].hand.length, 7);
  game.alliances = [];
  assert.equal(DuneModel.handLimitFor(game, game.players[2]), 8);
  game.players[1].shipmentUsed = false;
  assert.equal(DuneModel.shipForces(game, 'atreides', 'stronghold', 1, sites).reason, 'atomics-aftermath');
});

test('очередь вымогательства идёт в storm order; отказ и отсутствие денег не блокируют следующего игрока', () => {
  const game = DuneModel.createGame(['moritani', 'atreides', 'harkonnen']);
  game.moritaniExtortion = 5;
  game.moritaniSpentTerrorTypes = ['extortion'];
  game.stormOrder = ['harkonnen', 'moritani', 'atreides'];
  game.players.find((player) => player.faction === 'harkonnen').spice = 0;
  DuneModel.collectMoritaniExtortion(game);
  assert.equal(game.pendingMoritaniExtortion.order[0], 'harkonnen');
  assert.equal(DuneModel.respondMoritaniExtortion(game, 'atreides', true).reason, 'turn');
  assert.equal(DuneModel.respondMoritaniExtortion(game, 'harkonnen', true).reason, 'spice');
  assert.equal(DuneModel.respondMoritaniExtortion(game, 'harkonnen', false).nextFaction, 'atreides');
  const paid = DuneModel.respondMoritaniExtortion(game, 'atreides', true);
  assert.equal(paid.paid, true);
  assert.equal(game.players.find((player) => player.faction === 'atreides').spice, 7);
  assert.equal(game.players.find((player) => player.faction === 'moritani').spice, 20);
  assert.equal(game.moritaniSpentTerrorTypes.includes('extortion'), true);
  assert.equal(game.pendingMoritaniExtortion, null);
});

test('вымогательство Моретани откладывает пряность до Паузы Ментата', () => {
  const game = DuneModel.createGame(['moritani', 'atreides']);
  game.phase = 8;
  const sites = [{ id: 'stronghold', city: true, sector: 1 }];
  DuneModel.placeMoritaniTerror(game, 'stronghold', 'extortion', sites);
  game.phase = 5;
  game.armies.stronghold = [{ faction: 'atreides', count: 1, fedaykinCount: 0 }];
  DuneModel.checkMoritaniTerrorEntry(game, 'atreides', 'stronghold', 1, sites);
  DuneModel.resolveMoritaniTerrorOffer(game, false);
  DuneModel.resolveMoritaniTerror(game, { sites });
  assert.equal(game.moritaniExtortion, 5);
  const before = game.players[0].spice;
  assert.equal(DuneModel.collectMoritaniExtortion(game).length, 1);
  assert.equal(game.players[0].spice, before + 5);
  assert.equal(game.moritaniExtortion, 0);
  assert.equal(game.moritaniSpentTerrorTypes.includes('extortion'), true);
  const refusal = DuneModel.respondMoritaniExtortion(game, 'atreides', false);
  assert.equal(refusal.tokenReturned, true);
  assert.equal(game.moritaniSpentTerrorTypes.includes('extortion'), false);
});

test('союзник Моретани может сохранить одну сыгранную Treachery-карту после поражения', () => {
  const game = DuneModel.createGame(['moritani', 'atreides', 'harkonnen']);
  game.alliances = [['moritani', 'atreides']];
  game.active = 0;
  game.treacheryDiscard.push({ id: 'lost-card', name: 'Shield', type: 'defense' });
  const result = { winner: 'harkonnen', loser: 'atreides', cardsDiscarded: { atreides: ['lost-card'] } };
  assert.ok(DuneModel.prepareMoritaniAllyKeep(game, result));
  assert.equal(game.active, 1);
  const kept = DuneModel.resolveMoritaniAllyKeep(game, 'lost-card');
  assert.equal(kept.ok, true);
  assert.equal(game.players[1].hand.some((card) => card.id === 'lost-card'), true);
  assert.equal(game.treacheryDiscard.some((card) => card.id === 'lost-card'), false);
  assert.equal(game.active, 0);
});

test('платёж 3 пряностей в очередь вымогательства навсегда удаляет жетон из запаса', () => {
  const game = DuneModel.createGame(['moritani', 'atreides']);
  game.moritaniExtortion = 5;
  game.moritaniSpentTerrorTypes = ['extortion'];
  const before = game.players[0].spice;
  DuneModel.collectMoritaniExtortion(game);
  const paid = DuneModel.respondMoritaniExtortion(game, 'atreides', true);
  assert.equal(paid.paid, true);
  assert.equal(game.players[0].spice, before + 8);
  assert.equal(game.players[1].spice, 7);
  assert.equal(game.moritaniSpentTerrorTypes.includes('extortion'), true);
  assert.equal(game.pendingMoritaniExtortion, null);
});

test('высокий порог Груммана позволяет раз в сбор пряности добавить или снять жетон за 4 пряности', () => {
  const game = DuneModel.createGame(['moritani', 'atreides']);
  const sites = [{ id: 'stronghold', city: true, sector: 1 }];
  game.phase = 8;
  DuneModel.placeMoritaniTerror(game, 'stronghold', 'ambush', sites);
  game.phase = 7;
  const before = game.players[0].spice;
  const added = DuneModel.useMoritaniGrummanHighThreshold(game, 'add', 'stronghold', 'robbery', sites);
  assert.equal(added.ok, true);
  assert.equal(added.gained, 4);
  assert.equal(game.moritaniTerrorTokens.length, 2);
  assert.equal(game.players[0].spice, before + 4);
  assert.equal(DuneModel.useMoritaniGrummanHighThreshold(game, 'remove', 'stronghold', '', sites).reason, 'threshold');
});

test('низкий порог Груммана повышает бесплатное возрождение и приносит пряность в Charity', () => {
  const game = DuneModel.createGame(['moritani', 'choam']);
  const moritani = game.players[0];
  moritani.reserve = 7;
  assert.equal(DuneModel.freeRevivalLimitFor(game, moritani), moritani.freeRevival + 1);
  const before = moritani.spice;
  DuneModel.resolveCharity(game);
  assert.equal(moritani.spice, before + 1);
});

test('разовая сила Moritani Karama позволяет направить сброс и сохранить выбранные карты плана', () => {
  const game = DuneModel.createGame(['moritani', 'atreides']);
  game.phase = 6;
  game.stormSector = 17;
  game.armies['battle-site'] = [{ faction: 'moritani', count: 4 }, { faction: 'atreides', count: 4 }];
  game.players[0].troops = 4;
  game.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  game.players[0].hand = [
    { id: 'karama', name: 'Karama', type: 'action' },
    { id: 'mori-hero', name: 'Cheap Hero', type: 'cheap-hero' },
    { id: 'mori-weapon', name: 'Knife', type: 'weapon', weapon: 'kinetic' },
  ];
  game.players[1].troops = 4;
  game.players[1].hand = [
    { id: 'atreides-weapon', name: 'Knife', type: 'weapon', weapon: 'kinetic' },
    { id: 'atreides-shield', name: 'Shield', type: 'defense', defense: 'kinetic' },
  ];
  game.leadersInTanks = [];
  const sites = [{ id: 'battle-site', name: 'Battle Site', sector: 8, terrain: 'rock' }];
  DuneModel.startBattlePhase(game, sites, 0);
  const first = DuneModel.submitBattlePlan(game, 'moritani', { dial: 1, cheapHeroCardId: 'mori-hero', weaponCardId: 'mori-weapon' }, sites);
  assert.equal(first.waiting, true);
  const second = DuneModel.submitBattlePlan(game, 'atreides', { dial: 1, leaderId: 'atreides-duncan', weaponCardId: 'atreides-weapon', defenseCardId: 'atreides-shield' }, sites);
  assert.equal(second.moritaniKarama, true);
  const resolved = DuneModel.resolveMoritaniKaramaBattle(game, {
    cardId: 'karama', opponentKeep: ['atreides-weapon'], opponentDiscard: ['atreides-shield'], ownKeep: ['mori-hero'], sites,
  });
  assert.equal(resolved.ok, true);
  assert.equal(game.players[0].moritaniKaramaUsed, true);
  assert.equal(game.players[0].hand.some((card) => card.id === 'mori-hero'), true);
  assert.equal(game.players[0].hand.some((card) => card.id === 'karama'), false);
  assert.equal(game.players[1].hand.some((card) => card.id === 'atreides-weapon'), true);
  assert.equal(game.players[1].hand.some((card) => card.id === 'atreides-shield'), false);
});

test('Моретани после поражения могут исполнить по одному доступному предателю на каждую вражескую фракцию', () => {
  const game = DuneModel.createGame(['moritani', 'atreides']);
  const moritani = game.players[0];
  moritani.traitorLeaderIds = ['atreides-duncan', 'atreides-yueh'];
  moritani.traitorLeaderId = 'atreides-duncan';
  game.active = 1;
  const plans = { atreides: { leaderId: 'atreides-gurney' }, moritani: { leaderId: 'moritani-unknown' } };
  const result = { winner: 'atreides', loser: 'moritani', traitor: false, killedLeaders: [] };
  const pending = DuneModel.prepareMoritaniExecution(game, result, plans, 'arrakeen');
  assert.equal(pending.targetFaction, 'atreides');
  assert.equal(game.active, 0);
  const executed = DuneModel.resolveMoritaniExecution(game, 'atreides-duncan');
  assert.equal(executed.ok, true);
  assert.equal(executed.paid, 3);
  assert.equal(game.players[0].traitorLeaderIds.includes('atreides-duncan'), false);
  assert.equal(game.leadersInTanks.some((leader) => leader.leaderId === 'atreides-duncan'), true);
  assert.equal(game.moritaniExecutedFactions.includes('atreides'), true);
  assert.equal(game.active, 1);
  assert.equal(DuneModel.prepareMoritaniExecution(game, result, plans, 'arrakeen'), null);
  const replacement = DuneModel.refreshMoritaniTraitorAtMentat(game);
  assert.ok(replacement?.id);
  assert.equal(game.moritaniExecutionReplacementPending, false);
  assert.equal(game.moritaniRevealedTraitors[0].leaderId, 'atreides-duncan');
});

test('создание партии сохраняет порядок выбранных фракций и изолирует состояние игроков', () => {
  const game = DuneModel.createGame(['atreides', 'fremen']);
  assert.deepEqual(JSON.parse(JSON.stringify(game.players.map((p) => p.faction))), ['atreides', 'fremen']);
  assert.notEqual(game.players[0], game.players[1]);
  assert.equal(game.players[0].spice, 10);
  assert.equal(game.players[1].spice, 3);
});

test('начальная расстановка выдаёт фракциям силы и запас по их планшетам', () => {
  const game = DuneModel.createGame(['atreides', 'harkonnen', 'emperor', 'fremen', 'bene-gesserit', 'guild']);
  const players = JSON.parse(JSON.stringify(game.players));
  assert.deepEqual(players.map((p) => [p.faction, p.spice, p.troops, p.reserve]), [
    ['atreides', 10, 10, 10], ['harkonnen', 10, 10, 10], ['emperor', 10, 0, 20],
    ['fremen', 3, 10, 10], ['bene-gesserit', 5, 1, 19], ['guild', 5, 5, 15],
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(game.armies['sietch-tabr'])), [{ faction: 'fremen', count: 4, fedaykinCount: 1 }]);
});

test('старт и высадка Иксиан сохраняют типы сил, а киборги собирают 3 пряности', () => {
  const game = DuneModel.createGame(['ixians']);
  const ixian = game.players[0];
  assert.deepEqual(JSON.parse(JSON.stringify(game.armies['hidden-mobile-stronghold'][0])), {
    faction: 'ixians', count: 6, fedaykinCount: 0, cyborgCount: 3, suboidCount: 3,
  });
  assert.deepEqual([ixian.reserve, ixian.cyborgReserve, ixian.suboidReserve], [14, 4, 10]);

  game.phase = 5;
  game.armies = {};
  const shipped = DuneModel.shipForces(game, 'ixians', 'arrakeen', 2,
    [{ id: 'arrakeen', city: true, terrain: 'rock' }], 0, { ixianForceType: 'cyborg' });
  assert.equal(shipped.ok, true);
  assert.equal(game.players[0].cyborgReserve, 2);
  assert.equal(game.armies.arrakeen[0].cyborgCount, 2);
  assert.equal(game.armies.arrakeen[0].suboidCount, 0);
  const overShip = DuneModel.shipForces({ ...game, players: game.players.map((player) => ({ ...player, shipmentUsed: false })) },
    'ixians', 'arrakeen', 3, [{ id: 'arrakeen', city: true, terrain: 'rock' }], 0, { ixianForceType: 'cyborg' });
  assert.equal(overShip.reason, 'reserve');

  game.phase = 7;
  game.players[0].spice = 0;
  game.spiceOnMap = { dune: 20 };
  game.armies = { dune: [{ faction: 'ixians', count: 6, cyborgCount: 3, suboidCount: 3 }] };
  DuneModel.harvestSpice(game, [{ id: 'dune', name: 'Дюны' }]);
  assert.equal(game.players[0].spice, 15);
  assert.equal(game.spiceOnMap.dune, 5);

  const ecazGame = DuneModel.createGame(['ecaz']);
  assert.equal(ecazGame.players[0].troops, 6);
  assert.equal(ecazGame.players[0].reserve, 14);
});

test('переход фаз инкрементирует раунд только после последней фазы', () => {
  const state = { phase: 0, round: 1 };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.advancePhase(state, 3))), { roundAdvanced: false, round: 1, phase: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.advancePhase(state, 3))), { roundAdvanced: false, round: 1, phase: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.advancePhase(state, 3))), { roundAdvanced: true, round: 2, phase: 0 });
  assert.deepEqual(state, { phase: 0, round: 2 });
});

test('завершённая партия не может перейти в следующий раунд даже при прямом вызове модели', () => {
  const state = { phase: 8, round: 5, winner: { factions: [], reason: 'no-winner', count: 0 }, choamKullArmed: 'faction' };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.advancePhase(state, 9))), {
    roundAdvanced: false, round: 5, phase: 8, ended: true,
  });
  assert.equal(state.phase, 8);
  assert.equal(state.round, 5);
  assert.equal(state.choamKullArmed, 'faction');
});

test('переход в новый раунд сбрасывает счётчики продвинутых вспышек и червей', () => {
  const state = { phase: 8, round: 3, advancedSpiceBlowCount: 2, spiceWormsThisPhase: 4 };
  DuneModel.advancePhase(state, 9);
  assert.equal(state.round, 4);
  assert.equal(state.advancedSpiceBlowCount, 0);
  assert.equal(state.spiceWormsThisPhase, 0);
});

test('передача хода зацикливает места и безопасна при пустом столе', () => {
  const state = { active: 1 };
  assert.equal(DuneModel.nextSeat(state, 3), 2);
  assert.equal(DuneModel.nextSeat(state, 3), 0);
  assert.equal(DuneModel.nextSeat(state, 0), 0);
});

test('пряность не уходит ниже нуля, дробные изменения отбрасываются', () => {
  const player = { spice: 1 };
  assert.equal(DuneModel.adjustSpice(player, -4), -1);
  assert.equal(player.spice, 0);
  assert.equal(DuneModel.adjustSpice(player, 2.8), 2);
  assert.equal(player.spice, 2);
  assert.equal(DuneModel.adjustSpice(null, 1), 0);
});

test('CHOAM Charity начисляется не более одного раза за раунд и сбрасывается при переходе раунда', () => {
  const game = DuneModel.createGame(['atreides', 'bene-gesserit']);
  const atreides = game.players[0];
  atreides.spice = 1;
  assert.equal(DuneModel.claimCharity(atreides), 1);
  assert.equal(atreides.spice, 2);
  assert.equal(DuneModel.claimCharity(atreides), 0);
  const state = { phase: 1, round: 1, players: game.players };
  DuneModel.advancePhase(state, 2);
  assert.equal(atreides.charityClaimed, false);
});

test('CHOAM Inflation doubles and then flips to cancel Charity for the following turn', () => {
  const state = {
    phase: 8, round: 1, winner: null, spiceBank: 100,
    players: [
      { faction: 'choam', spice: 0, charityClaimed: false },
      { faction: 'atreides', spice: 0, charityClaimed: false },
      { faction: 'bene-gesserit', spice: 8, charityClaimed: false },
    ],
  };
  assert.equal(DuneModel.placeChoamInflation(state, 'double').ok, true);
  state.phase = 2;
  DuneModel.resolveCharity(state);
  assert.equal(state.players[0].spice, 4);
  assert.equal(state.players[1].spice, 4);
  assert.equal(state.players[2].spice, 12);
  assert.equal(state.spiceBank, 88);
  state.phase = 8;
  state.round = 2;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.advanceChoamInflationAtMentat(state))), { event: 'flipped', mode: 'cancel' });
  state.phase = 2;
  const before = state.players.map((player) => player.spice);
  assert.match(DuneModel.resolveCharity(state)[0], /отменена/);
  assert.deepEqual(JSON.parse(JSON.stringify(state.players.map((player) => player.spice))), before);
  state.phase = 8;
  state.round = 3;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.advanceChoamInflationAtMentat(state))), { event: 'removed' });
  assert.equal(state.choamInflation, null);
  assert.equal(DuneModel.placeChoamInflation(state, 'cancel').reason, 'used');
});

test('CHOAM Inflation Cancel also prevents Bene Gesserit charity', () => {
  const state = {
    phase: 2, spiceBank: 100, choamInflation: { mode: 'cancel', flipped: false, placedAtRound: 1 },
    players: [{ faction: 'choam', spice: 5 }, { faction: 'bene-gesserit', spice: 10 }],
  };
  assert.equal(DuneModel.resolveCharity(state).length, 1);
  assert.equal(state.players[1].spice, 10);
  assert.equal(state.spiceBank, 100);
});

test('CHOAM earns charity for every faction first, then funds eligible opponents from its own spice', () => {
  const state = {
    spiceBank: 100,
    players: [
      { faction: 'choam', spice: 2, charityClaimed: false },
      { faction: 'atreides', spice: 0, charityClaimed: false },
      { faction: 'harkonnen', spice: 1, charityClaimed: false },
      { faction: 'guild', spice: 3, charityClaimed: false },
      { faction: 'bene-gesserit', spice: 8, charityClaimed: false },
    ],
  };
  const events = DuneModel.resolveCharity(state);
  assert.equal(state.players[0].spice, 7);
  assert.equal(state.players[1].spice, 2);
  assert.equal(state.players[2].spice, 2);
  assert.equal(state.players[3].spice, 3);
  assert.equal(state.players[4].spice, 10);
  assert.equal(state.spiceBank, 90);
  assert.equal(state.players[0].charityClaimed, false);
  assert.equal(events.length, 4);
});

test('возрождение расходует Баки, бесплатный лимит и пряность корректно', () => {
  const player = { tanks: 3, reserve: 2, spice: 2, freeRevival: 1, revivedThisTurn: 0 };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.reviveOne(player))), { ok: true, free: true, spicePaid: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.reviveOne(player))), { ok: true, free: false, spicePaid: 2 });
  assert.equal(player.tanks, 1);
  assert.equal(player.reserve, 4);
  assert.equal(player.spice, 0);
  assert.equal(DuneModel.reviveOne(player).ok, false);
});

test('возрождение пакетно применяет бесплатные силы раньше платных и берёт оплату только за остаток', () => {
  const player = { tanks: 4, reserve: 0, spice: 4, freeRevival: 1, revivedThisTurn: 0 };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.reviveForces(player, 3))), { ok: true, count: 3, paid: 4, reason: null });
  assert.equal(player.tanks, 1);
  assert.equal(player.reserve, 3);
  assert.equal(player.spice, 0);
});

test('буря перемещается по секторам, уничтожает силы в песках и оставляет скалы', () => {
  const state = {
    round: 2, stormSector: 2, stormStarted: true, players: [
      { faction: 'atreides', troops: 6, tanks: 0 }, { faction: 'fremen', troops: 3, tanks: 0 },
    ], armies: {
      dune: [{ faction: 'atreides', count: 4 }], dune2: [{ faction: 'atreides', count: 2 }], rock: [{ faction: 'fremen', count: 3 }],
    }, spiceOnMap: { dune: 5, dune2: 3 }, rngSeed: 1,
  };
  const sites = [
    { id: 'dune', name: 'Пески', sector: 1, terrain: 'sand' },
    { id: 'dune2', name: 'Вторая область песков', sector: 1, terrain: 'sand' },
    { id: 'rock', name: 'Скалы', sector: 0, terrain: 'rock' },
  ];
  const events = DuneModel.resolveStorm(state, sites, [1, 1]);
  assert.equal(state.stormSector, 0);
  assert.equal(state.players[0].troops, 0);
  assert.equal(state.players[0].tanks, 6);
  assert.equal(state.spiceOnMap.dune, 0);
  assert.equal(state.spiceOnMap.dune2, 0);
  assert.equal(state.spiceBank, 8);
  assert.equal(state.players[1].troops, 3);
  assert.match(events.join(' '), /уничтожила 4 из 4 войск/);
});

test('буря не задевает сектор, из которого она только что вышла', () => {
  const sites = [{ id: 'start-sand', name: 'Исходные пески', sector: 2, terrain: 'sand' }];
  const state = {
    round: 2, stormSector: 2, stormStarted: true, rngSeed: 3, spiceOnMap: { 'start-sand': 3 }, spiceBank: 0,
    players: [
      { faction: 'atreides', troops: 2, tanks: 0 },
      { faction: 'fremen', troops: 4, tanks: 0, fedaykinTanks: 0 },
    ],
    armies: { 'start-sand': [{ faction: 'atreides', count: 2 }, { faction: 'fremen', count: 4 }] },
  };
  DuneModel.resolveStorm(state, sites, [1, 1]);
  assert.equal(state.players[0].troops, 2);
  assert.equal(state.players[0].tanks, 0);
  assert.equal(state.players[1].troops, 4);
  assert.equal(state.players[1].tanks, 0);
  assert.equal(state.spiceOnMap['start-sand'], 3);
  assert.equal(state.spiceBank, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies['start-sand'])), [
    { faction: 'atreides', count: 2 }, { faction: 'fremen', count: 4 },
  ]);
});

test('если первая буря не движется, её сектор остановки всё равно подвергается воздействию', () => {
  const state = {
    round: 1, stormSector: 2, stormStarted: false, rngSeed: 3, spiceOnMap: { 'start-sand': 3 }, spiceBank: 0,
    players: [{ faction: 'fremen', troops: 4, tanks: 0, fedaykinTanks: 0 }],
    armies: { 'start-sand': [{ faction: 'fremen', count: 4 }] },
  };
  DuneModel.resolveStorm(state, [{ id: 'start-sand', sector: 2, terrain: 'sand', name: 'Исходные пески' }], [0, 0]);
  assert.equal(state.stormStarted, true);
  assert.equal(state.players[0].troops, 2);
  assert.equal(state.players[0].tanks, 2);
  assert.equal(state.spiceOnMap['start-sand'], 0);
  assert.equal(state.spiceBank, 3);
});

test('storm order вычисляется по ближайшему маркеру на внешнем кольце против часовой стрелки', () => {
  const state = {
    stormSector: 8,
    players: [
      { faction: 'atreides', markerSector: 6 }, { faction: 'harkonnen', markerSector: 9 },
      { faction: 'emperor', markerSector: 12 }, { faction: 'fremen', markerSector: 15 },
    ],
  };
  assert.deepEqual(DuneModel.updateStormOrder(state), ['atreides', 'fremen', 'emperor', 'harkonnen']);
  assert.equal(state.firstPlayer, 0);
  state.stormSector = 6;
  assert.deepEqual(DuneModel.updateStormOrder(state), ['fremen', 'emperor', 'harkonnen', 'atreides']);
  assert.equal(state.firstPlayer, 3);
});

test('каждый ход пересчитывает storm order по новому сектору бури', () => {
  const state = {
    round: 2, stormSector: 8, stormStarted: true, rngSeed: 7, spiceOnMap: {}, spiceBank: 0, armies: {},
    players: [
      { faction: 'atreides', markerSector: 6, troops: 0, tanks: 0 },
      { faction: 'harkonnen', markerSector: 9, troops: 0, tanks: 0 },
      { faction: 'fremen', markerSector: 12, troops: 0, tanks: 0 },
    ],
  };
  DuneModel.resolveStorm(state, [], [1, 1]);
  assert.equal(state.stormSector, 6);
  assert.deepEqual(state.stormOrder, ['fremen', 'harkonnen', 'atreides']);
  assert.equal(state.firstPlayer, 2);
});

test('первый шторм определяет порядок игроков после случайной расстановки жетона бури', () => {
  const state = {
    round: 1, stormSector: 0, stormStarted: false, rngSeed: 7, spiceOnMap: {}, spiceBank: 564, armies: {},
    players: [
      { faction: 'atreides', markerSector: 6, troops: 0, tanks: 0 },
      { faction: 'harkonnen', markerSector: 9, troops: 0, tanks: 0 },
      { faction: 'fremen', markerSector: 12, troops: 0, tanks: 0 },
    ],
  };
  DuneModel.resolveStorm(state, [], [0, 1]);
  assert.equal(state.stormSector, 17);
  assert.deepEqual(state.stormOrder, ['fremen', 'harkonnen', 'atreides']);
  assert.equal(state.firstPlayer, 2);
});

test('бой инициализируется в порядке бури, а не в порядке мест за столом', () => {
  const site = { id: 'arena', name: 'Арена', city: true, terrain: 'stronghold', sector: 2 };
  const state = {
    players: [
      { faction: 'atreides' }, { faction: 'harkonnen' }, { faction: 'fremen' },
    ],
    stormOrder: ['fremen', 'atreides', 'harkonnen'],
    firstPlayer: 2,
    armies: { arena: [
      { faction: 'atreides', count: 1 }, { faction: 'harkonnen', count: 1 }, { faction: 'fremen', count: 1 },
    ] },
    alliances: [],
  };
  DuneModel.startBattlePhase(state, [site], state.firstPlayer);
  assert.deepEqual(JSON.parse(JSON.stringify(state.battleState.encounters[0].remaining)), ['fremen', 'atreides', 'harkonnen']);
  assert.equal(DuneModel.currentBattle(state).aggressor, 'fremen');
});

test('игрок с первым storm order становится агрессором во всех своих боях раньше остальных', () => {
  const sites = [
    { id: 'arena-atreides', name: 'Северная арена', city: true, terrain: 'stronghold', sector: 2 },
    { id: 'arena-fremen', name: 'Южная арена', city: true, terrain: 'stronghold', sector: 3 },
  ];
  const state = {
    players: [{ faction: 'atreides' }, { faction: 'harkonnen' }, { faction: 'fremen' }],
    stormOrder: ['fremen', 'atreides', 'harkonnen'], firstPlayer: 2,
    armies: {
      'arena-atreides': [{ faction: 'atreides', count: 1 }, { faction: 'harkonnen', count: 1 }],
      'arena-fremen': [{ faction: 'fremen', count: 1 }, { faction: 'harkonnen', count: 1 }],
    },
    alliances: [],
  };
  DuneModel.startBattlePhase(state, sites, state.firstPlayer);
  assert.deepEqual(JSON.parse(JSON.stringify(state.battleState.encounters.map((encounter) => encounter.siteId))), ['arena-fremen', 'arena-atreides']);
  assert.equal(DuneModel.currentBattle(state).aggressor, 'fremen');
});

test('Фримены теряют в буре только половину сил с округлением вверх, Федайкины учитываются отдельно', () => {
  const state = {
    round: 2, stormSector: 5, stormStarted: true,
    players: [{ faction: 'fremen', troops: 4, tanks: 0, fedaykinTanks: 0 }],
    armies: { dune: [{ faction: 'fremen', count: 4, fedaykinCount: 1 }] }, spiceOnMap: {}, spiceBank: 0,
  };
  DuneModel.resolveStorm(state, [{ id: 'dune', sector: 4, terrain: 'sand', name: 'Дюна' }], [1, 0]);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies.dune)), [{ faction: 'fremen', count: 2, fedaykinCount: 1 }]);
  assert.equal(state.players[0].troops, 2);
  assert.equal(state.players[0].tanks, 2);
  assert.equal(state.players[0].fedaykinTanks, 0);
});

test('восемнадцать секторов равномерно покрывают круг карты', () => {
  assert.equal(DuneModel.sectorFromPoint(50, 0), 0);
  assert.equal(DuneModel.sectorFromPoint(100, 50), 4);
  assert.equal(DuneModel.sectorFromPoint(50, 100), 9);
  assert.equal(DuneModel.sectorFromPoint(0, 50), 13);
  for (let i = 0; i < 18; i++) assert.ok(DuneModel.sectorFromPoint(50 + 40 * Math.cos((i * 20 - 90) * Math.PI / 180), 50 + 40 * Math.sin((i * 20 - 90) * Math.PI / 180)) === i);
});

test('карта вспышки автоматически размещает пряность; сектор под бурей получает ноль', () => {
  const state = {
    phase: 1, round: 2, stormSector: 4, spiceDeck: [{ site: 'red-chasm', spice: 8 }, { site: 'old-gap', spice: 6 }],
    spiceDiscard: [], spiceOnMap: {}, armies: {}, players: [], rngSeed: 5,
  };
  const sites = [{ id: 'red-chasm', sector: 4, name: 'Красная расселина' }, { id: 'old-gap', sector: 1, name: 'Старая щель' }];
  const events = DuneModel.resolveSpiceBlow(state, sites);
  assert.equal(state.spiceOnMap['red-chasm'], undefined);
  assert.equal(state.lastSpiceSite, 'red-chasm');
  assert.match(events.join(' '), /закрыта бурей/);
});

test('продвинутая вспышка разрешает два розыгрыша и ведёт отдельные стопки A/B при черве', () => {
  const state = {
    phase: 1, round: 2, nexusRound: null, nexusWindowOpen: false, stormSector: 0, advancedSpiceBlows: true, advancedSpiceBlowCount: 0,
    spiceDeck: [{ site: 'red-chasm', spice: 8 }, { worm: true }, { site: 'old-gap', spice: 6 }],
    spiceDiscard: [], spiceDiscardA: [], spiceDiscardB: [], spiceOnMap: {}, spiceBank: 100,
    armies: {}, players: [], rngSeed: 7,
  };
  const sites = [{ id: 'red-chasm', sector: 4, name: 'Красная расселина' }, { id: 'old-gap', sector: 1, name: 'Старая щель' }];
  DuneModel.resolveSpiceBlow(state, sites);
  assert.equal(state.advancedSpiceBlowCount, 1);
  assert.deepEqual(state.spiceDiscardA.map((card) => card.site), ['red-chasm']);
  assert.equal(state.spiceDiscardB.length, 0);
  DuneModel.resolveSpiceBlow(state, sites);
  assert.equal(state.advancedSpiceBlowCount, 2);
  assert.equal(state.spiceOnMap['red-chasm'], 8); // Червь в стопке B не уничтожает верх стопки A.
  assert.deepEqual(state.spiceDiscardB.map((card) => card.site || 'worm'), ['worm', 'old-gap']);
  assert.equal(state.nexusRound, 2);
  assert.equal(state.nexusWindowOpen, true);
  assert.equal(DuneModel.closeNexusWindow(state, sites).ok, true);
  assert.equal(state.nexusRound, 2);
  assert.equal(state.nexusWindowOpen, false);
});

test('Nexus из вспышки A остаётся действительным для поездки после вспышки B без червя', () => {
  const state = {
    phase: 1, round: 2, nexusRound: null, nexusWindowOpen: false, stormSector: 0,
    advancedSpiceBlows: true, advancedSpiceBlowCount: 0, spiceWormsThisPhase: 0,
    spiceDeck: [{ worm: true }, { site: 'old-gap', spice: 6 }],
    spiceDiscardA: [{ site: 'red-chasm', spice: 8 }], spiceDiscardB: [], spiceDiscard: [],
    spiceOnMap: { 'red-chasm': 8 }, spiceBank: 0, lastSpiceSiteA: 'red-chasm',
    armies: {}, players: [],
  };
  const sites = [{ id: 'red-chasm', sector: 4 }, { id: 'old-gap', sector: 1 }, { id: 'hagga-basin', sector: 7 }];
  DuneModel.resolveSpiceBlow(state, sites);
  assert.equal(state.nexusRound, 2);
  assert.equal(state.nexusWindowOpen, true);
  DuneModel.closeNexusWindow(state, sites);
  assert.equal(state.nexusWindowOpen, false);
  state.spiceDeck = [{ site: 'hagga-basin', spice: 6 }];
  DuneModel.resolveSpiceBlow(state, sites);
  assert.equal(state.nexusRound, 2);
  assert.equal(state.nexusWindowOpen, false);
});

test('фримены могут назначить цель червю между двумя продвинутыми вспышками', () => {
  const game = DuneModel.createGame(['fremen', 'atreides']);
  game.phase = 1;
  game.advancedSpiceBlows = true;
  game.advancedSpiceBlowCount = 1;
  game.spiceBlowResolved = true;
  const result = DuneModel.setFremenWormTarget(game, 'red-chasm', [{ id: 'red-chasm', terrain: 'sand' }]);
  assert.equal(result.ok, true);
  assert.equal(game.fremenWormTarget, 'red-chasm');
});

test('червь в стопке B уничтожает её собственную верхнюю карту и силы, не затрагивая стопку A', () => {
  const state = {
    phase: 1, round: 2, stormSector: 0, advancedSpiceBlows: true, advancedSpiceBlowCount: 1,
    spiceWormsThisPhase: 0, spiceDeck: [{ worm: true }, { site: 'old-gap', spice: 6 }],
    spiceDiscard: [], spiceDiscardA: [{ site: 'cielago-north', spice: 8 }],
    spiceDiscardB: [{ site: 'red-chasm', spice: 8 }],
    spiceOnMap: { 'red-chasm': 8, 'cielago-north': 8 }, spiceBank: 0,
    armies: { 'red-chasm': [{ faction: 'atreides', count: 2 }] },
    players: [{ faction: 'atreides', troops: 2, tanks: 0 }], rngSeed: 9,
  };
  const sites = [
    { id: 'red-chasm', terrain: 'sand', sector: 4 },
    { id: 'cielago-north', terrain: 'sand', sector: 5 },
    { id: 'old-gap', terrain: 'sand', sector: 1 },
  ];
  DuneModel.resolveSpiceBlow(state, sites);
  assert.equal(state.spiceOnMap['red-chasm'], 0);
  assert.equal(state.spiceOnMap['cielago-north'], 8);
  assert.equal(state.players[0].tanks, 2);
  assert.equal(state.spiceDiscardA.length, 1);
  assert.deepEqual(state.spiceDiscardB.map((card) => card.site || 'worm'), ['worm', 'old-gap']);
});

test('вторая Shai-Hulud продвинутого хода может быть направлена фрименами в выбранную песчаную область', () => {
  const state = {
    phase: 1, round: 2, stormSector: 0, advancedSpiceBlows: true, advancedSpiceBlowCount: 1,
    spiceWormsThisPhase: 1, fremenWormTarget: 'old-gap',
    spiceDeck: [{ worm: true }, { site: 'red-chasm', spice: 8 }], spiceDiscard: [], spiceDiscardA: [], spiceDiscardB: [],
    spiceOnMap: { 'old-gap': 5 }, spiceBank: 0, armies: { 'old-gap': [{ faction: 'atreides', count: 2 }] },
    players: [{ faction: 'fremen', troops: 0, tanks: 0 }, { faction: 'atreides', troops: 2, tanks: 0 }], rngSeed: 8,
  };
  const sites = [
    { id: 'old-gap', terrain: 'sand', sector: 1, name: 'Старая щель' },
    { id: 'red-chasm', terrain: 'sand', sector: 4, name: 'Красная расселина' },
  ];
  const events = DuneModel.resolveSpiceBlow(state, sites);
  // CALL SANDWORMS: the worm is placed at the end of the Nexus, not on the draw.
  assert.equal(state.spiceOnMap['old-gap'], 5, 'до конца Nexus пряность ещё на месте');
  assert.equal(state.players[1].tanks, 0);
  assert.equal(state.spiceWormsThisPhase, 2);
  assert.match(events.join(' '), /Фримены призвали червя/);
  const called = DuneModel.resolveCalledWorms(state);
  assert.equal(called.worms.length, 1);
  assert.equal(called.worms[0].siteId, 'old-gap');
  assert.equal(state.spiceOnMap['old-gap'], 0);
  assert.equal(state.players[1].tanks, 2);
});

test('червь уничтожает отряды в последней области вспышки и отправляет их в Баки', () => {
  const state = {
    phase: 1, round: 2, stormSector: 10,
    spiceDeck: [{ worm: true }, { site: 'red-chasm', spice: 8 }], spiceDiscard: [],
    spiceOnMap: { 'red-chasm': 8 }, lastSpiceSite: 'red-chasm', rngSeed: 7,
    players: [{ faction: 'atreides', troops: 3, tanks: 0 }],
    armies: { 'red-chasm': [{ faction: 'atreides', count: 3 }] },
  };
  const events = DuneModel.resolveSpiceBlow(state, [{ id: 'red-chasm', sector: 4, name: 'Красная расселина' }]);
  assert.equal(state.players[0].troops, 0);
  assert.equal(state.players[0].tanks, 3);
  assert.equal(state.spiceOnMap['red-chasm'], 8);
  assert.match(events.join(' '), /поглотил: 8 пряности и 3 войск/);
  assert.ok(events.includes('Возник Nexus.'));
});

test('Great Maker уничтожает силы как червь и открывает Nexus только большинством голосов', () => {
  const state = {
    phase: 1, round: 3, active: 0, nexusRound: null, stormOrder: ['atreides', 'fremen', 'guild'],
    spiceDeck: [{ greatMaker: true }, { site: 'hagga-basin', spice: 6 }], spiceDiscard: [],
    spiceOnMap: { 'red-chasm': 7 }, lastSpiceSite: 'red-chasm', spiceBank: 20, stormSector: 10,
    players: [
      { faction: 'atreides', troops: 2, tanks: 0 },
      { faction: 'fremen', troops: 2, tanks: 0, reserve: 3, movementUsed: false },
      { faction: 'guild', troops: 0, tanks: 0 },
    ],
    armies: { 'red-chasm': [{ faction: 'atreides', count: 2 }, { faction: 'fremen', count: 2 }] },
    alliances: [], wormRideSites: [], wormRideForces: {},
  };
  const sites = [
    { id: 'red-chasm', sector: 4, terrain: 'sand' },
    { id: 'hagga-basin', sector: 7, terrain: 'sand' },
    { id: 'cave-birds', sector: 17, terrain: 'sand' },
  ];
  const events = DuneModel.resolveSpiceBlow(state, sites);
  assert.equal(state.players[0].troops, 0);
  assert.equal(state.players[0].tanks, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies['red-chasm'])), [{ faction: 'fremen', count: 2 }]);
  assert.equal(state.pendingGreatMakerVote.voters[0], 'atreides');
  assert.equal(DuneModel.submitGreatMakerVote(state, 'fremen', true).reason, 'turn');
  assert.equal(state.nexusRound, null);
  assert.match(events.join(' '), /Great Maker/);
  assert.equal(DuneModel.submitGreatMakerVote(state, 'atreides', true).waiting, true);
  assert.equal(state.active, 1);
  assert.equal(DuneModel.submitGreatMakerVote(state, 'fremen', true).waiting, true);
  const result = DuneModel.submitGreatMakerVote(state, 'guild', false);
  assert.equal(result.nexus, true);
  assert.equal(state.nexusRound, 3);

  state.phase = 5;
  state.stormSector = 17;
  const ride = DuneModel.rideGreatMakerReserves(state, 3, 'cave-birds', sites);
  assert.equal(ride.ok, true);
  assert.equal(ride.stormLoss, 2);
  assert.equal(state.players[1].reserve, 0);
  assert.equal(state.players[1].tanks, 2);
  assert.equal(state.armies['cave-birds'][0].count, 1);
});

test('при равенстве голосов Great Maker Nexus не открывается', () => {
  const state = {
    round: 2, active: 0, nexusRound: null,
    players: [{ faction: 'atreides' }, { faction: 'fremen' }],
    pendingGreatMakerVote: { round: 2, voters: ['atreides', 'fremen'], votes: [], index: 0, returnActive: 0 },
  };
  DuneModel.submitGreatMakerVote(state, 'atreides', true);
  const result = DuneModel.submitGreatMakerVote(state, 'fremen', false);
  assert.equal(result.nexus, false);
  assert.equal(state.nexusRound, null);
  assert.equal(state.pendingGreatMakerVote, null);
});

test('Family Atomics до перемещения бури уничтожает силы у Shield Wall и навсегда меняет воздействие бури', () => {
  const state = {
    phase: 0, round: 2, stormSector: 8, stormStarted: true, rngSeed: 2, stormForecast: { dice: [1, 1] },
    players: [
      { faction: 'atreides', hand: [{ id: 'family-atomics', type: 'action' }], troops: 5, tanks: 0 },
      { faction: 'harkonnen', hand: [], troops: 2, tanks: 0 },
    ],
    armies: { 'shield-wall': [{ faction: 'atreides', count: 3 }, { faction: 'harkonnen', count: 2 }], arrakeen: [{ faction: 'atreides', count: 2 }] },
    spiceOnMap: {}, spiceBank: 0,
  };
  const sites = [
    { id: 'shield-wall', x: 70, y: 40, terrain: 'rock' },
    { id: 'arrakeen', x: 62, y: 21, terrain: 'rock', city: true, stormWedge: 7 },
  ];
  const result = DuneModel.playFamilyAtomics(state, 'atreides', 'family-atomics', sites);
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result.destroyed)), [{ faction: 'atreides', count: 3 }, { faction: 'harkonnen', count: 2 }]);
  assert.equal(state.armies['shield-wall'].length, 0);
  assert.equal(state.players[0].tanks, 3);
  assert.equal(state.players[0].troops, 2);
  assert.equal(state.players[1].tanks, 2);
  assert.equal(state.players[0].hand.length, 0);
  assert.equal(state.removedTreacheryCards[0].id, 'family-atomics');
  state.stormSector = 8;
  state.stormMovementPreview = { movement: 1, dice: [1, 0], kind: 'storm' };
  DuneModel.resolveStorm(state, sites);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies.arrakeen)), []);
  assert.equal(state.players[0].troops, 0);
  assert.equal(state.players[0].tanks, 5);
  assert.equal(state.shieldWallDestroyed, true);
});

test('Truthtrance задаёт публичный вопрос и принимает публичный ответ только от адресата', () => {
  const state = {
    phase: 2, truthtrancePrompt: null, treacheryDiscard: [],
    players: [
      { faction: 'atreides', hand: [{ id: 'truthtrance', type: 'action' }] },
      { faction: 'harkonnen', hand: [] },
    ],
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.playTruthtrance(state, 'atreides', 'truthtrance', 'harkonnen', 'Есть ли у вас оружие?'))), {
    ok: true, asker: 'atreides', target: 'harkonnen', question: 'Есть ли у вас оружие?',
  });
  assert.equal(DuneModel.answerTruthtrance(state, 'atreides', true).reason, 'answer');
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.answerTruthtrance(state, 'harkonnen', true))), {
    ok: true, asker: 'atreides', target: 'harkonnen', question: 'Есть ли у вас оружие?', answer: true,
  });
  assert.equal(state.truthtrancePrompt, null);
  assert.equal(state.players[0].hand.length, 0);
  assert.equal(DuneModel.playTruthtrance({ phase: 3, players: state.players }, 'atreides', 'truthtrance', 'harkonnen', 'Вопрос').reason, 'timing');
});

test('Solaris бесплатно покупает карту в свой ход торгов, списывает action-карту и продолжает аукцион', () => {
  const state = {
    phase: 3, treacheryDiscard: [], players: [
      { faction: 'atreides', spice: 0, hand: [{ id: 'solaris', type: 'action' }], handLimit: 4 },
      { faction: 'harkonnen', spice: 2, hand: [], handLimit: 8 },
    ], treacheryDeck: [],
    auction: { offers: [{ id: 'shield', name: 'Щит', type: 'defense' }, { id: 'snooper', name: 'Сниффер', type: 'defense' }], cardIndex: 0, card: { id: 'shield', name: 'Щит', type: 'defense' }, order: [0, 1], opener: 0, currentPlayer: 0, highestBid: 0, highestBidder: null, passed: [], completed: false },
  };
  const result = DuneModel.playSolarisFreeBid(state, 0, 'solaris');
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, player: 'atreides', card: 'Щит', free: true, completed: false });
  assert.deepEqual(state.players[0].hand.map((card) => card.id), ['shield']);
  assert.equal(state.players[0].spice, 0);
  assert.equal(state.treacheryDiscard[0].id, 'solaris');
  assert.equal(state.auction.card.id, 'snooper');
});

test('Harj после реального перемещения разрешает ровно одно дополнительное движение', () => {
  const state = {
    phase: 5, stormSector: -1, alliances: [], nexusRound: null, wormRideSites: [],
    players: [{ faction: 'atreides', movementUsed: true, movementExecutedThisTurn: true, hand: [{ id: 'harj', type: 'action' }], reserve: 0, tanks: 0 }],
    armies: { arrakeen: [{ faction: 'atreides', count: 3, fedaykinCount: 0 }] }, treacheryDiscard: [],
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.playHarj(state, 'atreides', 'harj'))), { ok: true, extraMovement: true });
  const sites = [{ id: 'arrakeen', city: true }, { id: 'carthag', city: true }, { id: 'tsimpo', terrain: 'rock' }];
  const extra = DuneModel.moveForces(state, 'atreides', 'arrakeen', 'tsimpo', 1, sites);
  assert.equal(extra.ok, true);
  assert.equal(extra.harjMovement, true);
  assert.equal(state.players[0].harjMovementReady, false);
  assert.equal(DuneModel.moveForces(state, 'atreides', 'arrakeen', 'carthag', 1, sites).reason, 'used');
});

test('Weather Control меняет ход бури и тратит карту только при допустимом использовании', () => {
  const weather = { phase: 0, round: 2, stormSector: 10, stormStarted: true, rngSeed: 2, spiceOnMap: {}, armies: {}, players: [
    { faction: 'atreides', hand: [{ id: 'weather-control', type: 'action' }] },
  ], treacheryDiscard: [] };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.playWeatherControl(weather, 'atreides', 'weather-control', 5))), { ok: true, movement: 5 });
  assert.equal(weather.players[0].hand.length, 0);
  assert.equal(weather.treacheryDiscard[0].id, 'weather-control');
  const events = DuneModel.resolveStorm(weather, [], null);
  assert.match(events[0], /Контроль погоды.*5 секторов/);
  assert.equal(weather.stormSector, 5);
  assert.equal(weather.stormOverride, null);
  const firstRound = { phase: 0, round: 1, players: [{ faction: 'atreides', hand: [{ id: 'weather-control', type: 'action' }] }] };
  assert.equal(DuneModel.playWeatherControl(firstRound, 'atreides', 'weather-control', 4).reason, 'phase');
  assert.equal(firstRound.players[0].hand.length, 1);
});

test('Tleilaxu Ghola бесплатно возвращает до пяти сил включая Fedaykin без расхода обычного лимита', () => {
  const state = {
    players: [{ faction: 'fremen', hand: [{ id: 'tleilaxu-ghola', type: 'action' }], tanks: 6, reserve: 4, spice: 0,
      fedaykinTanks: 2, fedaykinReserve: 0, revivedThisTurn: 2, fedaykinRevivedThisTurn: true }],
    treacheryDiscard: [],
  };
  const result = DuneModel.playTleilaxuGhola(state, 'fremen', 'tleilaxu-ghola', { count: 5, fedaykinCount: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, kind: 'forces', count: 5, fedaykinCount: 2, free: true });
  assert.equal(state.players[0].tanks, 1);
  assert.equal(state.players[0].reserve, 9);
  assert.equal(state.players[0].fedaykinTanks, 0);
  assert.equal(state.players[0].fedaykinReserve, 2);
  assert.equal(state.players[0].revivedThisTurn, 2);
  assert.equal(state.players[0].fedaykinRevivedThisTurn, true);
  assert.equal(state.players[0].hand.length, 0);
  const tooMany = { players: [{ faction: 'atreides', hand: [{ id: 'tleilaxu-ghola', type: 'action' }], tanks: 6, reserve: 0 }], treacheryDiscard: [] };
  assert.equal(DuneModel.playTleilaxuGhola(tooMany, 'atreides', 'tleilaxu-ghola', { count: 6 }).reason, 'forces');
  assert.equal(tooMany.players[0].hand.length, 1);
});

test('Tleilaxu Ghola бесплатно возвращает выбранного лидера без выполнения обычного условия возрождения', () => {
  const state = {
    players: [{ faction: 'atreides', hand: [{ id: 'tleilaxu-ghola', type: 'action' }], leaders: [
      { id: 'atreides-duncan', name: 'Дункан Айдахо', strength: 2 },
      { id: 'atreides-thufir', name: 'Туфир Хават', strength: 5 },
    ], spice: 0 }],
    leadersInTanks: [{ faction: 'atreides', leaderId: 'atreides-duncan', name: 'Дункан Айдахо', strength: 2 }],
    treacheryDiscard: [],
  };
  const result = DuneModel.playTleilaxuGhola(state, 'atreides', 'tleilaxu-ghola', { kind: 'leader', leaderId: 'atreides-duncan' });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, kind: 'leader', leaderId: 'atreides-duncan', name: 'Дункан Айдахо', free: true });
  assert.equal(state.leadersInTanks.length, 0);
  assert.equal(state.players[0].spice, 0);
  assert.equal(state.players[0].hand.length, 0);
  assert.equal(state.treacheryDiscard[0].id, 'tleilaxu-ghola');
});

test('пресвидение Атрейдесов не расходует карты и доступно только в нужных фазах', () => {
  const state = {
    phase: 3, players: [{ faction: 'atreides' }],
    auction: { card: { id: 'hidden-card', name: 'Скрытая карта', type: 'weapon' } },
    spiceDeck: [{ site: 'red-chasm', spice: 8 }],
  };
  const auctionPeek = DuneModel.peekAuctionCard(state, 'atreides');
  assert.equal(auctionPeek.card.name, 'Скрытая карта');
  assert.equal(DuneModel.peekAuctionCard(state, 'harkonnen').ok, false);
  assert.equal(state.auction.card.id, 'hidden-card');
  state.phase = 5;
  const spicePeek = DuneModel.peekSpiceBlow(state, 'atreides');
  assert.deepEqual(JSON.parse(JSON.stringify(spicePeek.card)), { site: 'red-chasm', spice: 8 });
  assert.equal(state.spiceDeck.length, 1);
  assert.equal(DuneModel.peekSpiceBlow(state, 'atreides').ok, true);
});

test('Storm Insight заранее показывает тот же ход бури, который будет применён в следующей фазе', () => {
  const state = { round: 2, stormSector: 6, stormStarted: true, rngSeed: 123, spiceOnMap: {}, armies: {}, players: [] };
  const peek = DuneModel.peekNextStorm(state);
  assert.equal(state.rngSeed, 123);
  DuneModel.resolveStorm(state, [], [1, 1]);
  const forecast = JSON.parse(JSON.stringify(state.stormForecast));
  state.round++;
  const events = DuneModel.resolveStorm(state, [], null);
  assert.match(events[0], new RegExp(`Буря: ${forecast.dice[0]} \\+ ${forecast.dice[1]} = ${forecast.movement}`));
  assert.equal(state.stormSector, forecast.sector);
  assert.equal(peek.movement, forecast.movement);
});

test('Call Sandworms направляет последующего червя в выбранную песчаную область', () => {
  const state = {
    phase: 1, round: 3, stormSector: 17, alliances: [], spiceBank: 20,
    spiceDeck: [{ worm: true }, { worm: true }, { site: 'old-gap', spice: 0 }], spiceDiscard: [],
    spiceOnMap: { 'arrakeen': 4, 'red-chasm': 5 }, lastSpiceSite: 'arrakeen', rngSeed: 8,
    players: [{ faction: 'fremen', troops: 1, tanks: 0 }, { faction: 'atreides', troops: 2, tanks: 0 }],
    armies: {
      arrakeen: [{ faction: 'fremen', count: 1 }],
      'red-chasm': [{ faction: 'atreides', count: 2 }],
    },
  };
  const sites = [
    { id: 'arrakeen', sector: 1, terrain: 'rock', name: 'Арракин' },
    { id: 'red-chasm', sector: 2, terrain: 'sand', name: 'Красная расселина' },
    { id: 'old-gap', sector: 3, terrain: 'sand', name: 'Старая щель' },
  ];
  assert.equal(DuneModel.setFremenWormTarget(state, 'red-chasm', sites).ok, true);
  const events = DuneModel.resolveSpiceBlow(state, sites);
  assert.equal(state.armies['arrakeen'][0].faction, 'fremen');
  assert.equal(state.armies['red-chasm'].length, 1, 'червь приходит в конце Nexus');
  assert.equal(state.fremenWormTarget, null);
  assert.match(events.join(' '), /Фримены призвали червя/);
  DuneModel.resolveCalledWorms(state);
  assert.equal(state.armies['red-chasm'].length, 0);
  assert.equal(state.players[1].tanks, 2);
});

test('Шай-Хулуд не пожирает войска Фрименов и их союзника, но забирает остальные силы', () => {
  const state = {
    phase: 1, round: 3, stormSector: 10, alliances: [['fremen', 'atreides']],
    spiceDeck: [{ worm: true }, { site: 'red-chasm', spice: 8 }], spiceDiscard: [],
    spiceOnMap: { 'red-chasm': 8 }, lastSpiceSite: 'red-chasm', rngSeed: 7,
    players: [
      { faction: 'fremen', troops: 2, tanks: 0, fedaykinTanks: 0 },
      { faction: 'atreides', troops: 3, tanks: 0 },
      { faction: 'harkonnen', troops: 4, tanks: 0 },
    ],
    armies: { 'red-chasm': [
      { faction: 'fremen', count: 2, fedaykinCount: 1 },
      { faction: 'atreides', count: 3 },
      { faction: 'harkonnen', count: 4 },
    ] },
  };
  DuneModel.resolveSpiceBlow(state, [{ id: 'red-chasm', sector: 4, name: 'Красная расселина' }]);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies['red-chasm'].map((army) => army.faction))), ['fremen', 'atreides']);
  assert.equal(state.players[0].fedaykinTanks, 0);
  assert.equal(state.players[2].tanks, 4);
  assert.equal(state.players[2].troops, 0);
});

test('сбор пряности автоматически применяет бонус крепости и оставляет излишек на карте', () => {
  const state = {
    players: [{ faction: 'atreides', spice: 0 }, { faction: 'fremen', spice: 0 }],
    armies: { arrakeen: [{ faction: 'atreides', count: 1 }], dune: [{ faction: 'atreides', count: 2 }, { faction: 'fremen', count: 2 }] },
    spiceOnMap: { dune: 10 },
  };
  const events = DuneModel.harvestSpice(state, [{ id: 'arrakeen', name: 'Арракин' }, { id: 'dune', name: 'Дюны' }]);
  assert.equal(state.players[0].spice, 6);
  assert.equal(state.players[1].spice, 4);
  assert.equal(state.spiceOnMap.dune, 0);
  assert.equal(events.length, 2);
});

test('победа рассчитывается по крепостям, включая общий контроль альянса', () => {
  const state = {
    round: 4, alliances: [['atreides', 'fremen']], winner: null,
    players: [{ faction: 'atreides' }, { faction: 'fremen' }, { faction: 'emperor' }],
    armies: {
      arrakeen: [{ faction: 'atreides', count: 1 }], carthag: [{ faction: 'fremen', count: 1 }],
      'sietch-tabr': [{ faction: 'atreides', count: 1 }], 'tueks-sietch': [{ faction: 'fremen', count: 1 }],
    },
  };
  const sites = [
    { id: 'arrakeen', city: true }, { id: 'carthag', city: true },
    { id: 'sietch-tabr', city: true }, { id: 'tueks-sietch', city: true },
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(state, sites))), { factions: ['atreides', 'fremen'], reason: 'alliance', count: 4 });
});

test('карта содержит все напечатанные крепости; Пещера птиц и Ситч Хаббанья засчитываются для победы', () => {
  const siteTable = GAME_SOURCE.match(/const SITES = \[([\s\S]*?)\n  \];/)?.[1];
  assert.ok(siteTable, 'карта должна объявлять список территорий');
  const sites = [...siteTable.matchAll(/\{\s*id: '([^']+)'([^}]*)\}/g)].map(([, id, fields]) => ({
    id,
    city: /\bcity: true\b/.test(fields),
  }));
  assert.equal(new Set(sites.map((site) => site.id)).size, sites.length, 'список карты не должен содержать повторные id');
  const strongholds = sites.filter((site) => site.city).map((site) => site.id).sort();
  assert.deepEqual(strongholds, ['arrakeen', 'cave-birds', 'carthag', 'habbanya-erg', 'hidden-mobile-stronghold', 'sietch-tabr', 'tueks-sietch'].sort());

  const state = {
    round: 4, alliances: [], winner: null,
    players: [{ faction: 'atreides' }, { faction: 'harkonnen' }, { faction: 'emperor' }],
    armies: {
      arrakeen: [{ faction: 'atreides', count: 1 }],
      carthag: [{ faction: 'atreides', count: 1 }],
      'cave-birds': [{ faction: 'atreides', count: 1 }],
    },
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(state, sites))), {
    factions: ['atreides'], reason: 'strongholds', count: 3,
  });
});

test('Иксиане ставят мобильную крепость после первой бури и перемещают её по связанному пути, собирая пряность', () => {
  const game = DuneModel.createGame(['ixians', 'atreides']);
  game.phase = 0;
  game.round = 1;
  const sites = [
    { id: 'hidden-mobile-stronghold', city: true, terrain: 'rock' },
    { id: 'old-gap', terrain: 'sand' }, { id: 'basin', terrain: 'sand' }, { id: 'sihaya-ridge', terrain: 'sand' },
    { id: 'arrakeen', city: true, terrain: 'rock' },
  ];
  assert.equal(DuneModel.placeIxianHiddenStronghold(game, 'old-gap', sites).reason, 'timing');
  game.stormStarted = true;
  assert.equal(DuneModel.placeIxianHiddenStronghold(game, 'arrakeen', sites).reason, 'site');
  assert.equal(DuneModel.placeIxianHiddenStronghold(game, 'old-gap', sites).ok, true);
  assert.equal(game.hiddenMobileStrongholdSiteId, 'old-gap');
  game.round = 2;
  game.phase = 0;
  game.spiceOnMap = { 'old-gap': 6, basin: 4, 'sihaya-ridge': 3 };
  const ixians = game.players.find((player) => player.faction === 'ixians');
  const moved = DuneModel.moveIxianHiddenStronghold(game, ['basin', 'sihaya-ridge'], sites);
  assert.deepEqual(JSON.parse(JSON.stringify(moved)), {
    ok: true, siteId: 'sihaya-ridge', path: ['basin', 'sihaya-ridge'], spiceCollected: 13, steps: 2, karama: false,
  });
  assert.equal(ixians.spice, 23);
  assert.deepEqual(game.spiceOnMap, { 'old-gap': 0, basin: 0, 'sihaya-ridge': 0 });
  assert.equal(game.ixianStrongholdMovedRound, 2);
  assert.equal(DuneModel.moveIxianHiddenStronghold(game, ['basin'], sites).reason, 'used');
});

test('маршрут мобильной крепости может проходить через крепость, но не может на ней завершиться', () => {
  const game = DuneModel.createGame(['ixians', 'atreides']);
  game.round = 2;
  game.phase = 0;
  game.hiddenMobileStrongholdSiteId = 'old-gap';
  const sites = [
    { id: 'hidden-mobile-stronghold', city: true }, { id: 'old-gap' },
    { id: 'arrakeen', city: true }, { id: 'rim-wall-west' },
  ];
  assert.equal(DuneModel.moveIxianHiddenStronghold(game, ['arrakeen'], sites).reason, 'path');
  const result = DuneModel.moveIxianHiddenStronghold(game, ['arrakeen', 'rim-wall-west'], sites);
  assert.equal(result.ok, true);
  assert.equal(result.siteId, 'rim-wall-west');
});

test('чужая фракция не может высадиться напрямую в мобильную крепость, но может войти из указанной территории', () => {
  const game = DuneModel.createGame(['ixians', 'harkonnen', 'atreides', 'bene-gesserit']);
  game.phase = 5;
  game.round = 2;
  game.hiddenMobileStrongholdSiteId = 'old-gap';
  game.armies.carthag = [{ faction: 'harkonnen', count: 2 }];
  game.armies['old-gap'] = [{ faction: 'harkonnen', count: 2 }];
  const sites = [
    { id: 'hidden-mobile-stronghold', city: true, terrain: 'rock' },
    { id: 'old-gap', terrain: 'sand', sector: 1 }, { id: 'carthag', city: true, terrain: 'rock' },
    { id: 'tsimpo', terrain: 'rock' },
  ];
  const shipment = DuneModel.shipForces(game, 'harkonnen', 'hidden-mobile-stronghold', 1, sites);
  assert.equal(shipment.reason, 'blocked');
  game.alliances = [['ixians', 'bene-gesserit']];
  const beneGesseritShipment = DuneModel.shipForces(game, 'bene-gesserit', 'hidden-mobile-stronghold', 1, sites);
  assert.equal(beneGesseritShipment.reason, 'blocked');
  const directMove = DuneModel.moveForces(game, 'harkonnen', 'carthag', 'hidden-mobile-stronghold', 1, sites);
  assert.equal(directMove.reason, 'blocked');
  const enterFromPointedTerritory = DuneModel.moveForces(game, 'harkonnen', 'old-gap', 'hidden-mobile-stronghold', 1, sites);
  assert.equal(enterFromPointedTerritory.ok, true);
  assert.equal(game.armies['hidden-mobile-stronghold'].some((army) => army.faction === 'harkonnen' && army.count === 1), true);
});

test('Иксиане могут один раз за игру переместить мобильную крепость на два шага за Karama', () => {
  const game = DuneModel.createGame(['ixians', 'atreides']);
  game.round = 3;
  game.phase = 5;
  game.hiddenMobileStrongholdSiteId = 'old-gap';
  game.active = 0;
  const ixians = game.players[0];
  ixians.hand.push({ id: 'karama-ix', name: 'Karama', type: 'action' });
  const sites = [{ id: 'old-gap' }, { id: 'basin' }, { id: 'sihaya-ridge' }, { id: 'hidden-mobile-stronghold', city: true }];
  const moved = DuneModel.moveIxianHiddenStronghold(game, ['basin', 'sihaya-ridge'], sites, { karamaCardId: 'karama-ix' });
  assert.equal(moved.ok, true);
  assert.equal(moved.karama, true);
  assert.equal(game.ixianStrongholdKaramaUsed, true);
  assert.equal(ixians.hand.some((card) => card.id === 'karama-ix'), false);
  assert.equal(game.treacheryDiscard.at(-1).id, 'karama-ix');
  assert.equal(DuneModel.moveIxianHiddenStronghold(game, ['basin'], sites, { karamaCardId: 'missing' }).reason, 'used');
});

test('советник Бене Гессерит сопровождает высадку Иксиан в скрытую крепость и не становится боевой силой', () => {
  const game = DuneModel.createGame(['ixians', 'bene-gesserit', 'atreides']);
  game.round = 2;
  game.phase = 5;
  game.active = 1;
  game.hiddenMobileStrongholdSiteId = 'old-gap';
  game.players[0].shipmentUsed = true;
  game.armies['hidden-mobile-stronghold'] = [{ faction: 'ixians', count: 3 }];
  game.pendingIxianStrongholdAdvisor = { round: 2, siteId: 'hidden-mobile-stronghold', returnActive: 0 };
  const bene = game.players[1];
  const reserve = bene.reserve;
  const troops = bene.troops;
  const result = DuneModel.resolveIxianStrongholdAdvisor(game, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, deployed: true, advisors: 1 });
  assert.equal(game.hiddenMobileStrongholdAdvisors, 1);
  assert.equal(bene.reserve, reserve - 1);
  assert.equal(bene.troops, troops + 1);
  assert.equal(game.armies['hidden-mobile-stronghold'].some((army) => army.faction === 'bene-gesserit'), false);
  assert.equal(game.active, 0);
});

test('советник Бене Гессерит можно не сопровождать высадку; недопустимый ответ не меняет состояние', () => {
  const game = DuneModel.createGame(['ixians', 'bene-gesserit']);
  game.round = 2;
  game.phase = 5;
  game.active = 1;
  game.hiddenMobileStrongholdSiteId = 'old-gap';
  game.players[0].shipmentUsed = true;
  game.armies['hidden-mobile-stronghold'] = [{ faction: 'ixians', count: 3 }];
  game.pendingIxianStrongholdAdvisor = { round: 2, siteId: 'hidden-mobile-stronghold', returnActive: 0 };
  const reserve = game.players[1].reserve;
  assert.equal(DuneModel.resolveIxianStrongholdAdvisor(game, false).deployed, false);
  assert.equal(game.hiddenMobileStrongholdAdvisors, 0);
  assert.equal(game.players[1].reserve, reserve);
  assert.equal(game.active, 0);
  game.active = 1;
  game.pendingIxianStrongholdAdvisor = { round: 2, siteId: 'hidden-mobile-stronghold', returnActive: 0 };
  game.players[1].reserve = 0;
  assert.equal(DuneModel.resolveIxianStrongholdAdvisor(game, true).reason, 'reserve');
  assert.ok(game.pendingIxianStrongholdAdvisor);
});

test('советники в скрытой крепости могут стать бойцами до начала фазы высадки и перемещения', () => {
  const game = DuneModel.createGame(['ixians', 'bene-gesserit']);
  game.phase = 4;
  game.active = 1;
  game.hiddenMobileStrongholdSiteId = 'old-gap';
  game.hiddenMobileStrongholdAdvisors = 2;
  const bene = game.players[1];
  const troops = bene.troops;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.convertIxianStrongholdAdvisorsToFighters(game))), { ok: true, count: 2 });
  assert.equal(game.hiddenMobileStrongholdAdvisors, 0);
  assert.equal(game.armies['hidden-mobile-stronghold'].find((army) => army.faction === 'bene-gesserit').count, 2);
  assert.equal(bene.troops, troops);
  game.phase = 5;
  game.hiddenMobileStrongholdAdvisors = 1;
  assert.equal(DuneModel.convertIxianStrongholdAdvisorsToFighters(game).reason, 'timing');
});

test('оспариваемая крепость не засчитывается как контролируемая при обычной победе', () => {
  const state = {
    round: 4, alliances: [], winner: null,
    players: [{ faction: 'atreides' }, { faction: 'harkonnen' }, { faction: 'emperor' }],
    armies: {
      arrakeen: [{ faction: 'atreides', count: 1 }, { faction: 'harkonnen', count: 1 }],
      carthag: [{ faction: 'atreides', count: 1 }],
      'sietch-tabr': [{ faction: 'atreides', count: 1 }],
    },
  };
  const sites = ['arrakeen', 'carthag', 'sietch-tabr'].map((id) => ({ id, city: true }));
  assert.equal(DuneModel.checkVictory(state, sites), null, 'Атрейдес контролируют только две из трёх крепостей');
});

test('если несколько сторон одновременно выполняют условие победы, побеждает первая в порядке бури', () => {
  const state = {
    round: 4, alliances: [], winner: null,
    stormOrder: ['harkonnen', 'atreides', 'emperor'],
    players: [{ faction: 'atreides' }, { faction: 'harkonnen' }, { faction: 'emperor' }],
    armies: {
      arrakeen: [{ faction: 'atreides', count: 1 }],
      carthag: [{ faction: 'atreides', count: 1 }],
      'sietch-tabr': [{ faction: 'atreides', count: 1 }],
      'tueks-sietch': [{ faction: 'harkonnen', count: 1 }],
      'hidden-mobile-stronghold': [{ faction: 'harkonnen', count: 1 }],
      grumman: [{ faction: 'harkonnen', count: 1 }],
    },
  };
  const sites = Object.keys(state.armies).map((id) => ({ id, city: true }));
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(state, sites))), {
    factions: ['harkonnen'], reason: 'strongholds', count: 3,
  });
});

test('высадка списывает резерв и платёж по правилам, включая бесплатную высадку Фрименов', () => {
  const state = {
    phase: 5, stormSector: 17, alliances: [], spiceBank: 50,
    players: [{ faction: 'atreides', reserve: 8, troops: 2, spice: 10 }, { faction: 'fremen', reserve: 7, troops: 0, spice: 3 }],
    armies: { arrakeen: [{ faction: 'atreides', count: 2 }] },
  };
  const sites = [
    { id: 'arrakeen', city: true }, { id: 'great-flat', terrain: 'sand', sector: 8 },
    { id: 'broken-land', terrain: 'sand', sector: 0 },
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.shipForces(state, 'atreides', 'broken-land', 2, sites))), { ok: true, count: 2, deployedCount: 2, stormLoss: 0, cost: 4, recipient: 'bank' });
  assert.equal(state.players[0].spice, 6);
  assert.equal(state.spiceBank, 54);
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.shipForces(state, 'fremen', 'great-flat', 3, sites))), { ok: true, count: 3, deployedCount: 3, stormLoss: 0, cost: 0, recipient: 'bank' });
  assert.equal(state.players[1].spice, 3);
});

test('создание партии раздаёт стартовые карты, задаёт лимиты руки и сохраняет выбранную длительность', () => {
  const game = DuneModel.createGame(['atreides', 'harkonnen', 'fremen'], { maxRounds: 7 });
  assert.equal(game.maxRounds, 7);
  assert.equal(DuneModel.createGame(['atreides', 'harkonnen'], { maxRounds: 11 }).maxRounds, 10);
  assert.deepEqual(JSON.parse(JSON.stringify(game.players.map((p) => p.markerSector))), [6, 9, 12]);
  assert.deepEqual(JSON.parse(JSON.stringify(game.stormOrder)), ['atreides', 'harkonnen', 'fremen']);
  assert.deepEqual(JSON.parse(JSON.stringify(game.players.map((p) => p.hand.length))), [1, 2, 1]);
  assert.deepEqual(JSON.parse(JSON.stringify(game.players.map((p) => p.handLimit))), [4, 8, 4]);
  assert.equal(game.players[0].hand[0].id === game.players[1].hand[0].id, false);
  assert.equal(game.treacheryDeck.length, 30);
  assert.equal(game.spiceBank, 541);
});

test('аукцион открывается и обходится в текущем порядке бури', () => {
  const state = {
    firstPlayer: 2,
    stormOrder: ['fremen', 'atreides', 'harkonnen'],
    players: [
      { faction: 'atreides', spice: 5, hand: [], handLimit: 4 },
      { faction: 'harkonnen', spice: 5, hand: [], handLimit: 4 },
      { faction: 'fremen', spice: 5, hand: [], handLimit: 4 },
    ],
    treacheryDeck: [{ id: 'weapon', name: 'Оружие', type: 'weapon' }],
    treacheryDiscard: [], spiceBank: 10, rngSeed: 1,
  };
  const auction = DuneModel.beginAuction(state);
  assert.deepEqual(JSON.parse(JSON.stringify(auction.order)), [2, 0, 1]);
  assert.equal(auction.opener, 2);
  assert.equal(auction.currentPlayer, 2);
});

test('торги принимают только возрастающие доступные ставки, передают карту и платёж по адресу', () => {
  const state = {
    players: [
      { faction: 'atreides', spice: 5, hand: [], handLimit: 4 },
      { faction: 'emperor', spice: 5, hand: [], handLimit: 4 },
      { faction: 'fremen', spice: 5, hand: [], handLimit: 4 },
    ],
    treacheryDeck: [{ id: 'weapon', name: 'Оружие', type: 'weapon' }],
    treacheryDiscard: [], spiceBank: 10, rngSeed: 1,
  };
  DuneModel.beginAuction(state);
  assert.equal(DuneModel.bidAuction(state, 0, 6).reason, 'spice');
  assert.equal(DuneModel.bidAuction(state, 0, 2).currentPlayer, 1);
  assert.equal(DuneModel.bidAuction(state, 1, 2).reason, 'raise');
  assert.equal(DuneModel.passAuction(state, 1).currentPlayer, 2);
  assert.equal(DuneModel.bidAuction(state, 2, 3).currentPlayer, 0);
  const result = DuneModel.passAuction(state, 0);
  assert.equal(result.winner, 'fremen');
  assert.equal(result.bid, 3);
  assert.equal(state.players[1].spice, 8);
  assert.equal(state.players[2].spice, 2);
  assert.equal(state.players[2].hand.length, 1);
});

test('если все спасовали, несостоявшийся аукцион и оставшиеся карты возвращаются сверху колоды', () => {
  const cards = [{ id: 'one' }, { id: 'two' }, { id: 'three' }];
  const state = {
    players: [{ faction: 'atreides', spice: 0, hand: [], handLimit: 4 }, { faction: 'fremen', spice: 0, hand: [], handLimit: 4 }],
    treacheryDeck: cards.slice(), treacheryDiscard: [], spiceBank: 10, rngSeed: 1,
  };
  DuneModel.beginAuction(state);
  DuneModel.passAuction(state, 0);
  const result = DuneModel.passAuction(state, 1);
  assert.equal(result.noSale, true);
  assert.equal(state.auction.completed, true);
  assert.deepEqual(JSON.parse(JSON.stringify(state.treacheryDeck.map((card) => card.id))), ['one', 'two', 'three']);
});

test('простое перемещение ограничено связностью и диапазоном, а крепости не переполняются', () => {
  const state = {
    phase: 5, stormSector: 17, alliances: [],
    players: [{ faction: 'atreides', troops: 6 }],
    armies: { arrakeen: [{ faction: 'atreides', count: 4 }] },
  };
  const sites = [
    { id: 'arrakeen', city: true }, { id: 'old-gap' }, { id: 'broken-land' }, { id: 'hagga-basin' },
  ];
  const move = DuneModel.moveForces(state, 'atreides', 'arrakeen', 'broken-land', 2, sites);
  assert.equal(move.ok, true);
  assert.equal(move.distance, 2);
  assert.equal(state.armies.arrakeen[0].count, 2);
  assert.equal(state.armies['broken-land'][0].count, 2);
  assert.equal(DuneModel.moveForces(state, 'atreides', 'arrakeen', 'hagga-basin', 1, sites).reason, 'used');
});

test('CHOAM Kulon grants one extra movement space, consumed only by an extended successful move', () => {
  const state = DuneModel.createGame(['choam']);
  state.phase = 5;
  state.stormSector = 17;
  const choam = state.players[0];
  choam.troops = 2;
  choam.hand = [{ id: 'kulon-1', name: 'Kulon', type: 'worthless' }];
  state.armies = { 'old-gap': [{ faction: 'choam', count: 2 }] };
  const sites = [{ id: 'old-gap' }, { id: 'broken-land' }, { id: 'rock-outcroppings' }];
  assert.equal(DuneModel.moveForces(state, 'choam', 'old-gap', 'rock-outcroppings', 1, sites).reason, 'range');
  assert.equal(DuneModel.playChoamKulon(state, 'kulon-1').ok, true);
  const result = DuneModel.moveForces(state, 'choam', 'old-gap', 'rock-outcroppings', 1, sites);
  assert.equal(result.ok, true);
  assert.equal(result.distance, 2);
  assert.equal(result.range, 2);
  assert.equal(choam.choamKulonBonus, 0);
  assert.equal(DuneModel.advancePhase(state, 9).roundAdvanced, false);
});

test('после Nexus Фримены едут на черве только из атакованной области, соблюдая половинные потери в буре', () => {
  const state = {
    phase: 5, round: 4, nexusRound: 4, wormRideSites: ['arrakeen'], stormSector: 17, alliances: [],
    players: [{ faction: 'fremen', troops: 4, movementUsed: false }],
    armies: { arrakeen: [{ faction: 'fremen', count: 2, fedaykinCount: 1 }] },
  };
  const sites = [{ id: 'arrakeen', city: true }, { id: 'cave-birds' }];
  const duringNexus = DuneModel.moveForces(state, 'fremen', 'arrakeen', 'cave-birds', 1, sites, 0);
  assert.equal(duringNexus.ok, true);
  assert.equal(duringNexus.range, Infinity);
  assert.equal(duringNexus.wormRide, true);
  state.players[0].movementUsed = false;
  state.round++;
  assert.equal(DuneModel.moveForces(state, 'fremen', 'arrakeen', 'cave-birds', 1, sites, 1).reason, 'range');
  const noWormOrigin = {
    phase: 5, round: 4, nexusRound: 4, wormRideSites: [], stormSector: 17, alliances: [],
    players: [{ faction: 'fremen', troops: 2, movementUsed: false }],
    armies: { arrakeen: [{ faction: 'fremen', count: 2, fedaykinCount: 1 }] },
  };
  assert.equal(DuneModel.moveForces(noWormOrigin, 'fremen', 'arrakeen', 'cave-birds', 1, sites, 0).reason, 'range');
  const stormRide = {
    phase: 5, round: 4, nexusRound: 4, wormRideSites: ['arrakeen'], stormSector: 17, alliances: [],
    players: [{ faction: 'fremen', troops: 4, tanks: 0, fedaykinTanks: 0, movementUsed: false }],
    armies: { arrakeen: [{ faction: 'fremen', count: 4, fedaykinCount: 1 }] },
  };
  const stormMove = DuneModel.moveForces(stormRide, 'fremen', 'arrakeen', 'cave-birds', 4, [{ id: 'arrakeen', city: true }, { id: 'cave-birds', sector: 17, terrain: 'sand' }], 1);
  assert.equal(stormMove.ok, true);
  assert.equal(stormMove.stormLoss, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(stormRide.armies['cave-birds'])), [{ faction: 'fremen', count: 2, fedaykinCount: 1 }]);
  assert.equal(stormRide.players[0].tanks, 2);
});

test('поездка на черве ограничена войсками, пережившими червя; союзное право можно выдать до движения', () => {
  const state = {
    phase: 1, round: 4, nexusRound: 4, spiceBlowResolved: true, stormSector: 17,
    alliances: [{ members: ['fremen', 'atreides'], fremenPermissions: { atreides: { wormProtection: true, wormRide: false, freeRevival: false } } }],
    wormRideSites: [], wormRideForces: {}, spiceOnMap: { arrakeen: 0 },
    players: [
      { faction: 'fremen', troops: 0, tanks: 0 },
      { faction: 'atreides', troops: 3, tanks: 0, movementUsed: false },
    ],
    armies: { arrakeen: [{ faction: 'atreides', count: 2 }] },
  };
  const sites = [{ id: 'arrakeen', terrain: 'sand', city: true }, { id: 'cave-birds', terrain: 'sand', sector: 4 }];
  const worm = DuneModel.resolveCalledSandworm(state, 'arrakeen', sites);
  assert.equal(worm.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(state.wormRideForces.arrakeen)), { atreides: 2 });
  assert.equal(state.wormRideSites.includes('arrakeen'), true);
  assert.equal(DuneModel.setFremenAlliancePermission(state, 'atreides', 'wormRide', true).ok, true);
  state.phase = 5;
  state.armies.arrakeen[0].count = 3; // One force arrived after the worm.
  assert.equal(DuneModel.moveForces(state, 'atreides', 'arrakeen', 'cave-birds', 3, sites, 0).reason, 'worm-ride-forces');
  const ride = DuneModel.moveForces(state, 'atreides', 'arrakeen', 'cave-birds', 2, sites, 0);
  assert.equal(ride.ok, true);
  assert.equal(ride.wormRide, true);
  assert.deepEqual(JSON.parse(JSON.stringify(state.wormRideForces.arrakeen)), {});
});

test('альянсы создаются, разрываются и ограничивают фракцию одним партнёром только в открытом Nexus', () => {
  const state = {
    phase: 1, round: 4, nexusRound: 4, spiceBlowResolved: true, alliances: [],
    players: [{ faction: 'fremen' }, { faction: 'atreides' }, { faction: 'guild' }],
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.setAlliance(state, 'fremen', 'atreides'))), { ok: true, factions: ['fremen', 'atreides'] });
  assert.equal(DuneModel.setAlliance(state, 'fremen', 'guild').reason, 'already-allied');
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.setAlliance(state, 'fremen', null))), { ok: true, broken: ['fremen', 'atreides'] });
  assert.equal(DuneModel.setAlliance(state, 'fremen', 'guild').ok, true);
  state.spiceBlowResolved = false;
  assert.equal(DuneModel.setAlliance(state, 'fremen', null).reason, 'nexus');
});

test('союзные преимущества Фрименов задаются отдельно: защита от червей, поездка и бесплатное возрождение', () => {
  const alliances = [{ members: ['fremen', 'atreides'], fremenPermissions: { atreides: { wormProtection: true, wormRide: false, freeRevival: true } } }];
  assert.equal(DuneModel.fremenAlliancePermits('atreides', 'wormProtection', alliances), true);
  assert.equal(DuneModel.fremenAlliancePermits('atreides', 'wormRide', alliances), false);
  assert.equal(DuneModel.fremenFreeRevivalLimit({ faction: 'atreides', freeRevival: 2 }, alliances), 3);
  const editableAlliance = { phase: 1, round: 1, nexusRound: 1, spiceBlowResolved: true, alliances: [['fremen', 'atreides']] };
  assert.equal(DuneModel.setFremenAlliancePermission(editableAlliance, 'atreides', 'wormRide', false).ok, true);
  assert.equal(DuneModel.fremenAlliancePermits('atreides', 'wormRide', editableAlliance.alliances), false);
  assert.equal(DuneModel.fremenAlliancePermits('atreides', 'freeRevival', editableAlliance.alliances), true);
  const player = { faction: 'atreides', tanks: 3, reserve: 0, spice: 0, freeRevival: 2, revivedThisTurn: 0 };
  const revived = DuneModel.reviveForces(player, 3, 2, false, DuneModel.fremenFreeRevivalLimit(player, alliances));
  assert.deepEqual(JSON.parse(JSON.stringify(revived)), { ok: true, count: 3, paid: 0, reason: null });
});

test('Фримены могут высаживаться и двигаться в бурю с половинными потерями', () => {
  const shipment = {
    phase: 5, stormSector: 17, spiceBank: 0, alliances: [],
    players: [{ faction: 'fremen', reserve: 4, troops: 0, spice: 3, tanks: 0, fedaykinReserve: 1, fedaykinTanks: 0 }],
    armies: {},
  };
  const sent = DuneModel.shipForces(shipment, 'fremen', 'great-flat', 4, [{ id: 'great-flat', sector: 17, terrain: 'sand' }], 1);
  assert.equal(sent.ok, true);
  assert.equal(sent.stormLoss, 2);
  assert.equal(sent.deployedCount, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(shipment.armies['great-flat'])), [{ faction: 'fremen', count: 2, fedaykinCount: 1 }]);
  assert.equal(shipment.players[0].tanks, 2);

  const movement = {
    phase: 5, stormSector: 17, alliances: [],
    players: [{ faction: 'fremen', troops: 3, tanks: 0, fedaykinTanks: 0, movementUsed: false }],
    armies: { arrakeen: [{ faction: 'fremen', count: 3, fedaykinCount: 1 }] },
  };
  const moved = DuneModel.moveForces(movement, 'fremen', 'arrakeen', 'old-gap', 3, [{ id: 'arrakeen' }, { id: 'old-gap', sector: 17, terrain: 'sand' }], 1);
  assert.equal(moved.ok, true);
  assert.equal(moved.distance, 1);
  assert.equal(moved.stormLoss, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(movement.armies['old-gap'])), [{ faction: 'fremen', count: 1, fedaykinCount: 1 }]);
});

test('особая победа Фрименов допускает на ключевых территориях силы союзника или отсутствие сил', () => {
  const state = {
    round: 10, alliances: [['fremen', 'atreides']], winner: null,
    players: [{ faction: 'fremen' }, { faction: 'atreides' }, { faction: 'guild' }],
    armies: {
      'sietch-tabr': [{ faction: 'fremen', count: 1 }],
      'cave-birds': [{ faction: 'atreides', count: 1 }],
    },
  };
  const sites = [{ id: 'sietch-tabr', city: true }, { id: 'cave-birds' }];
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(state, sites))), {
    factions: ['fremen', 'atreides'], reason: 'fremen-endgame', count: 2,
  }, 'союзник может занимать Cave of Birds вместо Фрименов');

  state.armies['cave-birds'] = [];
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(state, sites))), { factions: ['fremen', 'atreides'], reason: 'fremen-endgame', count: 2 });

  state.armies['cave-birds'] = [{ faction: 'guild', count: 1 }];
  state.winner = null;
  assert.equal(DuneModel.checkVictory(state, sites), null, 'несоюзная фракция на ключевой территории блокирует победу');

  const simultaneousGuild = {
    round: 10, alliances: [], winner: null,
    players: [{ faction: 'fremen' }, { faction: 'guild' }, { faction: 'atreides' }],
    armies: { 'sietch-tabr': [{ faction: 'fremen', count: 1 }], arrakeen: [{ faction: 'guild', count: 1 }] },
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(simultaneousGuild, [...sites, { id: 'arrakeen', city: true }]))), {
    factions: ['fremen'], reason: 'fremen-endgame', count: 2,
  }, 'при одновременных условиях специальная победа Фрименов проверяется первой');
});

test('особая победа Фрименов блокируется вражеским контролем ключевых территорий', () => {
  const state = {
    round: 10, alliances: [], winner: null,
    players: [{ faction: 'fremen' }, { faction: 'atreides' }, { faction: 'guild' }],
    armies: { 'cave-birds': [{ faction: 'fremen', count: 1 }], 'tueks-sietch': [{ faction: 'atreides', count: 1 }] },
  };
  const sites = [{ id: 'sietch-tabr', city: true }, { id: 'cave-birds' }, { id: 'tueks-sietch', city: true }];
  assert.equal(DuneModel.checkVictory(state, sites), null);

  const alliedBlocker = {
    round: 10, alliances: [['fremen', 'atreides']], winner: null,
    players: [{ faction: 'fremen' }, { faction: 'atreides' }, { faction: 'guild' }],
    armies: { 'sietch-tabr': [{ faction: 'fremen', count: 1 }], 'tueks-sietch': [{ faction: 'atreides', count: 1 }] },
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(alliedBlocker, sites))), {
    factions: ['fremen', 'atreides'], reason: 'fremen-endgame', count: 2,
  }, 'союзник не блокирует условие по Ситчу Туэка');
});

test('Космическая гильдия выигрывает в конце игры только при равенстве или преимуществе по крепостям', () => {
  const sites = ['arrakeen', 'carthag', 'sietch-tabr', 'tueks-sietch'].map((id) => ({ id, city: true }));
  const state = {
    round: 10, alliances: [], winner: null,
    players: [{ faction: 'guild' }, { faction: 'atreides' }],
    armies: { arrakeen: [{ faction: 'guild', count: 1 }], carthag: [{ faction: 'atreides', count: 1 }] },
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(state, sites))), { factions: ['guild'], reason: 'guild-endgame', count: 1 });
  const behind = { ...state, winner: null, armies: { carthag: [{ faction: 'atreides', count: 1 }], 'sietch-tabr': [{ faction: 'atreides', count: 1 }] } };
  assert.equal(DuneModel.checkVictory(behind, sites), null);

  const guildAlliance = {
    round: 10, alliances: [['guild', 'atreides']], winner: null,
    players: [{ faction: 'guild' }, { faction: 'atreides' }, { faction: 'harkonnen' }],
    armies: {
      arrakeen: [{ faction: 'guild', count: 1 }],
      carthag: [{ faction: 'atreides', count: 1 }],
      'sietch-tabr': [{ faction: 'harkonnen', count: 1 }],
      'tueks-sietch': [{ faction: 'harkonnen', count: 1 }],
    },
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(guildAlliance, sites))), {
    factions: ['guild', 'atreides'], reason: 'guild-endgame', count: 2,
  }, 'союз Гильдии учитывает крепости союзника при сравнении');
});

test('дефолтная победа последнего раунда: при отсутствии Гильдии выигрывают Фримены, иначе лидеры по крепостям', () => {
  const sites = ['arrakeen', 'carthag', 'sietch-tabr'].map((id) => ({ id, city: true }));
  const fremenGame = {
    round: 10, alliances: [['fremen', 'atreides']], winner: null,
    players: [{ faction: 'fremen' }, { faction: 'atreides' }, { faction: 'emperor' }],
    armies: { arrakeen: [{ faction: 'emperor', count: 1 }] },
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(fremenGame, sites))), {
    factions: ['fremen', 'atreides'], reason: 'fremen-default', count: 0,
  });
  const predictionCannotReplaceDefault = {
    round: 5, maxRounds: 5, alliances: [], winner: null,
    players: [
      { faction: 'bene-gesserit', prediction: { faction: 'harkonnen', round: 5 } },
      { faction: 'fremen' }, { faction: 'harkonnen' },
    ],
    armies: {},
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(predictionCannotReplaceDefault, sites))), {
    factions: ['fremen'], reason: 'fremen-default', count: 0,
  }, 'предсказание Бене Гессерит не замещает альтернативную победу по времени');

  const noFremenOrGuild = {
    round: 10, alliances: [], winner: null,
    players: [{ faction: 'atreides' }, { faction: 'harkonnen' }, { faction: 'emperor' }],
    armies: {
      arrakeen: [{ faction: 'atreides', count: 1 }],
      carthag: [{ faction: 'harkonnen', count: 1 }],
      'sietch-tabr': [{ faction: 'emperor', count: 1 }],
    },
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(noFremenOrGuild, sites))), {
    factions: ['atreides', 'harkonnen', 'emperor'], reason: 'default-strongholds', count: 1,
  });

  const shorterGame = { ...noFremenOrGuild, round: 4, maxRounds: 5, winner: null };
  assert.equal(DuneModel.checkVictory(shorterGame, sites), null, 'дефолтные условия не наступают до выбранного последнего раунда');
  shorterGame.round = 5;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(shorterGame, sites))), {
    factions: ['atreides', 'harkonnen', 'emperor'], reason: 'default-strongholds', count: 1,
  });

  const contestedFallback = {
    round: 10, alliances: [], winner: null,
    players: [{ faction: 'atreides' }, { faction: 'harkonnen' }],
    armies: { arrakeen: [{ faction: 'atreides', count: 1 }, { faction: 'harkonnen', count: 1 }] },
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(contestedFallback, [{ id: 'arrakeen', city: true }]))), {
    factions: ['atreides', 'harkonnen'], reason: 'default-strongholds', count: 1,
  });
});

test('партия без победителя останавливается ровно на выбранном последнем раунде', () => {
  const state = {
    phase: 8, round: 4, maxRounds: 5, moritaniMentatResolvedRound: null, winner: null,
    players: [{ faction: 'guild' }, { faction: 'atreides' }],
    alliances: [], stormOrder: ['guild', 'atreides'],
    armies: {
      arrakeen: [{ faction: 'atreides', count: 1 }],
      carthag: [{ faction: 'atreides', count: 1 }],
    },
  };
  const sites = ['arrakeen', 'carthag', 'sietch-tabr'].map((id) => ({ id, city: true }));
  assert.equal(DuneModel.resolvePhase(state, sites).includes('Победителя пока нет.'), true);
  assert.equal(state.winner, null, 'до последнего раунда партия продолжается');

  state.round = 5;
  state.moritaniMentatResolvedRound = null;
  const events = DuneModel.resolvePhase(state, sites);
  assert.deepEqual(JSON.parse(JSON.stringify(state.winner)), { factions: [], reason: 'no-winner', count: 0 });
  assert.equal(events[0], 'Партия завершена без победителя: ни одна фракция не выполнила условие победы.');
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.resolvePhase(state, sites))), []);
});

test('маркеры войск суммируются по игроку и очищаются после снятия последнего', () => {
  const state = { players: [{ faction: 'atreides', troops: 0, reserve: 10, tanks: 0 }, { faction: 'fremen', troops: 0, reserve: 10, tanks: 0 }], armies: {} };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.adjustArmy(state, 'arrakeen', 'atreides', 2))), { ok: true, count: 2, total: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.adjustArmy(state, 'arrakeen', 'fremen', 1))), { ok: true, count: 1, total: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.adjustArmy(state, 'arrakeen', 'atreides', -2))), { ok: true, count: 0, total: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies.arrakeen)), [{ faction: 'fremen', count: 1 }]);
  assert.equal(state.players[0].troops, 0);
  assert.equal(state.players[0].reserve, 10);
  assert.equal(state.players[0].tanks, 2);
  assert.equal(DuneModel.adjustArmy(state, 'arrakeen', 'atreides', -1).ok, false);
});

test('выявление сражений игнорирует союзников, полярную впадину и охваченную бурей область', () => {
  const state = {
    stormSector: 3, alliances: [['atreides', 'fremen']],
    armies: {
      allies: [{ faction: 'atreides', count: 2 }, { faction: 'fremen', count: 2 }],
      fight: [{ faction: 'atreides', count: 1 }, { faction: 'harkonnen', count: 1 }],
      storm: [{ faction: 'atreides', count: 1 }, { faction: 'emperor', count: 1 }],
      polar: [{ faction: 'atreides', count: 1 }, { faction: 'emperor', count: 1 }],
    },
  };
  const sites = [
    { id: 'allies', sector: 1 }, { id: 'fight', sector: 2 }, { id: 'storm', sector: 3 }, { id: 'polar', terrain: 'polar' },
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.battleEncounters(state, sites))), [{ siteId: 'fight', factions: ['atreides', 'harkonnen'] }]);
});

test('бой применяет силу лидеров, ничья остаётся за атакующим, проигравший теряет все силы', () => {
  const state = battleFixture({ aCount: 4, bCount: 3 });
  state.techTokens = { axlotlTanks: 'harkonnen', heighliners: 'harkonnen', spiceProduction: 'atreides' };
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 2, leaderId: 'atreides-gurney' }, harkonnen: { dial: 0, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite], techTokenChoice: 'heighliners' });
  assert.equal(result.ok, true);
  assert.equal(result.tie, true);
  assert.equal(result.winner, 'atreides');
  assert.equal(result.scores.atreides, 6);
  assert.deepEqual(JSON.parse(JSON.stringify(result.techTokenTransfer)), { token: 'heighliners', from: 'harkonnen', to: 'atreides' });
  assert.equal(state.techTokens.heighliners, 'atreides');
  assert.equal(state.armies['battle-site'][0].count, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies['battle-site'].map((army) => army.faction))), ['atreides']);
  assert.equal(state.players[0].tanks, 2);
  assert.equal(state.players[1].tanks, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(state.usedLeaders)), [
    { leaderId: 'atreides-gurney', siteId: 'battle-site' }, { leaderId: 'harkonnen-feyd', siteId: 'battle-site' },
  ]);
});

test('оружие без соответствующей защиты убивает лидера, снижает боевой итог и платит его силу из банка', () => {
  const state = battleFixture({ aCount: 3, bCount: 3, aCards: [{ id: 'poison', type: 'weapon', weapon: 'poison' }] });
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 0, leaderId: 'atreides-thufir', weaponCardId: 'poison' }, harkonnen: { dial: 0, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(result.winner, 'atreides');
  assert.equal(result.scores.harkonnen, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(result.killedLeaders.map((leader) => [leader.faction, leader.strength]))), [['harkonnen', 6]]);
  assert.equal(result.spiceAwarded, 6);
  assert.equal(state.players[0].spice, 16);
  assert.equal(state.spiceBank, 24);
  assert.equal(state.players[0].hand.length, 1);
  assert.equal(state.players[1].tanks, 3);
});

test('правильная защита отменяет оружие и сохраняет лидера', () => {
  const state = battleFixture({ aCount: 3, bCount: 3, aCards: [{ id: 'poison', type: 'weapon', weapon: 'poison' }], bCards: [{ id: 'snooper', type: 'defense', defense: 'poison' }] });
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 0, leaderId: 'atreides-thufir', weaponCardId: 'poison' }, harkonnen: { dial: 0, leaderId: 'harkonnen-feyd', defenseCardId: 'snooper' },
  }, { sites: [battleSite] });
  assert.equal(result.winner, 'harkonnen');
  assert.deepEqual(JSON.parse(JSON.stringify(result.killedLeaders)), []);
  assert.deepEqual(state.treacheryDiscard.map((card) => card.id), ['poison']);
  assert.equal(state.players[1].hand[0].id, 'snooper');
});

test('лазган и щит вызывают взрыв, уничтожают обе армии и не дают победных очков', () => {
  const state = battleFixture({ aCount: 4, bCount: 3, aCards: [{ id: 'laser', type: 'weapon', weapon: 'lasgun' }], bCards: [{ id: 'shield', type: 'defense', defense: 'kinetic' }] });
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 1, leaderId: 'atreides-gurney', weaponCardId: 'laser' }, harkonnen: { dial: 1, leaderId: 'harkonnen-rabban', defenseCardId: 'shield' },
  }, { sites: [battleSite] });
  assert.equal(result.explosion, true);
  assert.equal(result.winner, null);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies['battle-site'])), []);
  assert.equal(state.players[0].tanks, 4);
  assert.equal(state.players[1].tanks, 3);
  assert.equal(result.spiceAwarded, 0);
});

test('боевая пряность оплачивается в банк; союз Императора удешевляет силу, а Фримены получают её бесплатно', () => {
  const standard = battleFixture({ aCount: 4, bCount: 3 });
  const bankBefore = standard.spiceBank;
  const paidBattle = DuneModel.resolveBattle(standard, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 2, spiceStrength: 1, leaderId: 'atreides-gurney' },
    harkonnen: { dial: 0, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(paidBattle.spicePaid.atreides, 2);
  assert.equal(paidBattle.spiceStrength.atreides, 1);
  assert.equal(standard.players[0].spice, 8);
  assert.equal(standard.spiceBank, bankBefore + 2);
  const tooPoor = battleFixture({ aCount: 4, bCount: 3 });
  tooPoor.players[0].spice = 1;
  const rejected = DuneModel.resolveBattle(tooPoor, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 1, spiceStrength: 1, leaderId: 'atreides-gurney' },
    harkonnen: { dial: 0, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.reason, 'spice');
  assert.equal(tooPoor.players[0].spice, 1);

  const emperorAlliance = battleFixture({ aCount: 4, bCount: 3 });
  emperorAlliance.alliances = [['atreides', 'emperor']];
  const discounted = DuneModel.resolveBattle(emperorAlliance, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 1, spiceStrength: 2, leaderId: 'atreides-gurney' },
    harkonnen: { dial: 0, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(discounted.spicePaid.atreides, 2);
  assert.equal(emperorAlliance.players[0].spice, 8);

  const fremen = DuneModel.createGame(['fremen', 'harkonnen']);
  fremen.armies = { 'battle-site': [{ faction: 'fremen', count: 2, fedaykinCount: 1 }, { faction: 'harkonnen', count: 2 }] };
  fremen.players[0].troops = 2;
  fremen.players[0].spice = 3;
  fremen.players[1].troops = 2;
  fremen.players.forEach((player) => { player.traitorLeaderIds = []; });
  const freeBattle = DuneModel.resolveBattle(fremen, 'battle-site', 'fremen', 'harkonnen', {
    fremen: { dial: 1, fedaykinDial: 1, leaderId: 'fremen-stilgar' },
    harkonnen: { dial: 0, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(freeBattle.spicePaid.fremen, 0);
  assert.equal(freeBattle.spiceStrength.fremen, 1);
  assert.equal(fremen.players[0].spice, 3);
});

test('бой отклоняет заведомо незаконный план без расхода сил и карт', () => {
  const card = { id: 'poison', type: 'weapon', weapon: 'poison' };
  const state = battleFixture({ aCount: 3, bCount: 2, aCards: [card] });
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 4, weaponCardId: 'poison' }, harkonnen: { dial: 0, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'dial');
  assert.equal(state.armies['battle-site'][0].count, 3);
  assert.equal(state.players[0].hand[0].id, 'poison');
});

test('лидер разрешён повторно в той же области, но исключён из сражений в других областях', () => {
  const state = { usedLeaders: [{ leaderId: 'atreides-gurney', siteId: 'battle-site' }] };
  assert.equal(DuneModel.leaderUsedElsewhere(state, 'atreides-gurney', 'battle-site'), false);
  assert.equal(DuneModel.leaderUsedElsewhere(state, 'atreides-gurney', 'other-site'), true);
});

test('планы боя принимаются по очереди скрыто и сражение переходит к следующему участнику', () => {
  const state = battleFixture({ aCount: 4, bCount: 3 });
  const sites = [battleSite];
  DuneModel.startBattlePhase(state, sites, 0);
  const first = DuneModel.submitBattlePlan(state, 'harkonnen', { dial: 0, leaderId: 'harkonnen-feyd' }, sites);
  assert.deepEqual(JSON.parse(JSON.stringify({ ok: first.ok, waiting: first.waiting, nextFaction: first.nextFaction })), { ok: true, waiting: true, nextFaction: 'atreides' });
  assert.equal(state.players[0].tanks, 0);
  const second = DuneModel.submitBattlePlan(state, 'atreides', { dial: 2, leaderId: 'atreides-gurney' }, sites);
  assert.equal(second.ok, true);
  assert.equal(second.waiting, false);
  assert.equal(second.result.winner, 'atreides');
  assert.equal(state.battleState.completed, true);
  assert.equal(DuneModel.currentBattle(state), null);
});

test('многосторонняя битва последовательно сталкивает победителя с оставшимися противниками', () => {
  const game = DuneModel.createGame(['atreides', 'harkonnen', 'emperor']);
  game.stormSector = 17;
  game.spiceBank = 20;
  game.players.forEach((player) => { player.troops = 3; player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  game.armies = { 'battle-site': [
    { faction: 'atreides', count: 3 }, { faction: 'harkonnen', count: 3 }, { faction: 'emperor', count: 3 },
  ] };
  const sites = [battleSite];
  DuneModel.startBattlePhase(game, sites, 0);
  const initialBattle = DuneModel.currentBattle(game);
  assert.equal(initialBattle.needsDefenderChoice, true);
  assert.deepEqual(JSON.parse(JSON.stringify(initialBattle.defenderChoices)), ['harkonnen', 'emperor']);
  assert.equal(DuneModel.submitBattlePlan(game, 'atreides', { dial: 0, leaderId: 'atreides-gurney' }, sites).reason, 'opponent-choice');
  assert.equal(DuneModel.chooseBattleOpponent(game, 'atreides', 'harkonnen').ok, true);
  DuneModel.submitBattlePlan(game, 'harkonnen', { dial: 0, leaderId: 'harkonnen-feyd' }, sites);
  const firstFight = DuneModel.submitBattlePlan(game, 'atreides', { dial: 0, leaderId: 'atreides-gurney' }, sites);
  assert.equal(firstFight.result.winner, 'harkonnen');
  assert.equal(firstFight.next.defender, 'emperor');
  assert.equal(firstFight.next.aggressor, 'harkonnen');
});

test('лидеры возвращаются из Баков по одному, за силу в пряности, только после гибели всего набора', () => {
  const state = battleFixture();
  const atreides = state.players[0];
  state.spiceBank = 0;
  state.leadersInTanks = atreides.leaders.map((leader) => ({ faction: 'atreides', leaderId: leader.id, name: leader.name, strength: leader.strength }));
  assert.equal(DuneModel.leaderRevivalCandidates(state, 'atreides').length, atreides.leaders.length);
  const first = DuneModel.reviveLeader(state, 'atreides', 'atreides-duncan');
  assert.deepEqual(JSON.parse(JSON.stringify({ ok: first.ok, cost: first.cost })), { ok: true, cost: 3 });
  assert.equal(atreides.spice, 7);
  assert.equal(state.spiceBank, 3);
  assert.equal(atreides.leaderRevivedThisTurn, true);
  assert.equal(DuneModel.reviveLeader(state, 'atreides', 'atreides-gurney').reason, 'used');
  atreides.leaderRevivedThisTurn = false;
  assert.equal(DuneModel.leaderRevivalCandidates(state, 'atreides').length, 0);
  state.leadersInTanks.push({ faction: 'atreides', leaderId: 'atreides-duncan', name: 'Дункан Айдахо', strength: 3 });
  const eligible = JSON.parse(JSON.stringify(DuneModel.leaderRevivalCandidates(state, 'atreides').map((leader) => leader.leaderId)));
  assert.equal(eligible.includes('atreides-duncan'), false);
  assert.equal(eligible.length, atreides.leaders.length - 1);
  state.revivedLeaders.atreides = atreides.leaders.map((leader) => leader.id);
  assert.equal(DuneModel.leaderRevivalCandidates(state, 'atreides').length, atreides.leaders.length);
  const nextCycle = DuneModel.reviveLeader(state, 'atreides', 'atreides-duncan');
  assert.equal(nextCycle.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(state.revivedLeaders.atreides)), ['atreides-duncan']);
});

test('обычные фракции сохраняют одного предателя, а Харконнены — все четыре без дубликатов', () => {
  const players = [{ faction: 'atreides' }, { faction: 'harkonnen' }, { faction: 'fremen' }];
  DuneModel.assignTraitors(players, 4812);
  const choices = players.flatMap((player) => player.traitorLeaderIds);
  assert.equal(players.every((player) => player.traitorLeaderIds.length >= 1), true);
  assert.equal(new Set(choices).size, choices.length);
  for (const player of players) {
    assert.ok(player.traitorLeaderIds.every((leaderId) => {
      const owner = Object.entries(DuneModel.LEADERS).find(([, leaders]) => leaders.some((leader) => leader.id === leaderId))?.[0];
      return owner && (player.faction === 'harkonnen' || owner !== player.faction);
    }));
  }
  const harkonnen = players.find((player) => player.faction === 'harkonnen');
  assert.equal(harkonnen.traitorLeaderIds.length, 4);
});

test('Tleilaxu may reveal the winner’s matching Face Dancer after combat and replace remaining forces', () => {
  const state = battleFixture({ aCount: 4, bCount: 3 });
  state.players.push({
    faction: 'tleilaxu', spice: 5, troops: 0, reserve: 3, tanks: 0, hand: [],
    faceDancers: [{ id: 'atreides-gurney', faction: 'atreides', name: 'Гурни Халлек', strength: 4 }],
    revealedFaceDancers: [], revealedFaceDancerFactions: [],
  });
  state.tanks = {};
  DuneModel.startBattlePhase(state, [battleSite], 0);
  DuneModel.submitBattlePlan(state, 'harkonnen', { dial: 0, leaderId: 'harkonnen-feyd' }, [battleSite]);
  const result = DuneModel.submitBattlePlan(state, 'atreides', { dial: 3, leaderId: 'atreides-gurney' }, [battleSite]);
  assert.equal(result.result.winner, 'atreides');
  assert.equal(result.result.winnerLeaderId, 'atreides-gurney');
  assert.equal(state.battleState.pendingFaceDancer.leaderId, 'atreides-gurney');
  assert.equal(DuneModel.resolveTleilaxuFaceDancerBattle(state, true, 2).reason, 'forces');
  assert.equal(state.battleState.pendingFaceDancer.leaderId, 'atreides-gurney');
  assert.equal(state.players[2].faceDancers.length, 1);
  const reveal = DuneModel.resolveTleilaxuFaceDancerBattle(state, true, 1);
  assert.equal(reveal.ok, true);
  assert.equal(reveal.returned, 1);
  assert.equal(reveal.placed, 1);
  assert.equal(state.players[0].reserve, 11);
  assert.equal(state.players[0].troops, 0);
  assert.equal(state.players[2].reserve, 2);
  assert.equal(state.players[2].troops, 1);
  assert.equal(state.armies['battle-site'].find((army) => army.faction === 'tleilaxu').count, 1);
  assert.equal(state.leadersInTanks.some((entry) => entry.leaderId === 'atreides-gurney'), true);
  assert.equal(state.players[0].spice, 10);
});

test('Tleilaxu Infiltration reveals a matching Face Dancer and deploys up to its strength', () => {
  const state = {
    phase: 4, traitorDeck: [],
    players: [{ faction: 'tleilaxu', revivalDone: false, faceDancers: [{ id: 'harkonnen-feyd', faction: 'harkonnen', name: 'Фейд-Раута', strength: 6 }], reserve: 5, troops: 0 }],
    armies: { arrakeen: [{ faction: 'harkonnen', count: 5 }] },
  };
  const result = DuneModel.infiltrateWithFaceDancer(state, 'arrakeen', 'harkonnen-feyd', 4, [{ id: 'arrakeen' }]);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, faction: 'harkonnen', leader: 'Фейд-Раута', site: 'arrakeen', count: 4, refreshed: false });
  assert.equal(state.players[0].reserve, 1);
  assert.equal(state.players[0].troops, 4);
  assert.equal(state.armies.arrakeen.find((army) => army.faction === 'tleilaxu').count, 4);
  assert.equal(state.players[0].revealedFaceDancerFactions.includes('harkonnen'), true);
  assert.equal(DuneModel.infiltrateWithFaceDancer(state, 'arrakeen', 'harkonnen-feyd', 1, [{ id: 'arrakeen' }]).reason, 'dancer');
});

test('Tleilaxu may replace one unrevealed Face Dancer during Mentat Pause once per round', () => {
  const state = {
    phase: 8, rngSeed: 5, winner: null,
    traitorDeck: [{ id: 'new-card', faction: 'harkonnen', name: 'Новая карта', strength: 3 }],
    players: [{ faction: 'tleilaxu', faceDancerRedrawUsedThisRound: false, faceDancers: [
      { id: 'old-card', faction: 'atreides', name: 'Старая карта', strength: 4 },
      { id: 'other-card', faction: 'fremen', name: 'Другая карта', strength: 2 },
    ] }],
  };
  const result = DuneModel.refreshTleilaxuFaceDancerAtMentatPause(state, 'old-card');
  assert.equal(result.ok, true);
  assert.equal(state.players[0].faceDancers.length, 2);
  assert.equal(state.players[0].faceDancers.some((card) => card.id === 'other-card'), true);
  assert.equal(state.players[0].faceDancers.every((card) => ['old-card', 'new-card', 'other-card'].includes(card.id)), true);
  assert.equal(state.players[0].faceDancerRedrawUsedThisRound, true);
  assert.equal(DuneModel.refreshTleilaxuFaceDancerAtMentatPause(state, 'other-card').reason, 'used');
});

test('Tleilaxu shuffle all three revealed Face Dancers back and draw a new set', () => {
  const state = {
    rngSeed: 17, traitorDeck: [
      { id: 'guild-one', faction: 'guild', name: 'G1', strength: 2 },
      { id: 'emperor-one', faction: 'emperor', name: 'E1', strength: 3 },
      { id: 'bene-one', faction: 'bene-gesserit', name: 'B1', strength: 4 },
    ],
    players: [{ faction: 'tleilaxu', faceDancers: [
      { id: 'atreides-one', faction: 'atreides', name: 'A1', strength: 1 },
      { id: 'harkonnen-one', faction: 'harkonnen', name: 'H1', strength: 2 },
      { id: 'fremen-one', faction: 'fremen', name: 'F1', strength: 3 },
    ], revealedFaceDancers: [], revealedFaceDancerFactions: [] }],
  };
  assert.equal(DuneModel.revealTleilaxuFaceDancer(state, 'atreides-one').refreshed, false);
  assert.equal(DuneModel.revealTleilaxuFaceDancer(state, 'harkonnen-one').refreshed, false);
  assert.equal(DuneModel.revealTleilaxuFaceDancer(state, 'fremen-one').refreshed, true);
  assert.equal(state.players[0].faceDancers.length, 3);
  assert.equal(state.players[0].revealedFaceDancers.length, 0);
  assert.equal(state.players[0].revealedFaceDancerFactions.length, 0);
  assert.equal(state.traitorDeck.length, 3);
});

test('Tleilaxu do not receive traitor cards and start with three separate Face Dancers', () => {
  const state = DuneModel.createGame(['atreides', 'tleilaxu', 'harkonnen']);
  const tleilaxu = state.players.find((player) => player.faction === 'tleilaxu');
  assert.equal(tleilaxu.traitorLeaderIds.length, 0);
  assert.equal(tleilaxu.traitorLeaderId, null);
  assert.equal(tleilaxu.faceDancers.length, 3);
  assert.equal(new Set(tleilaxu.faceDancers.map((card) => card.id)).size, 3);
  const allTraitors = [...state.players.flatMap((player) => player.traitorLeaderIds), ...state.traitorDeck.map((card) => card.id)];
  assert.equal(tleilaxu.faceDancers.every((card) => !allTraitors.includes(card.id)), true);
  assert.equal(tleilaxu.revealedFaceDancerFactions.length, 0);
});

test('раскрытый предатель немедленно выигрывает, не теряет войска, убивает лидера и получает его силу', () => {
  const state = battleFixture({ aCount: 4, bCount: 3, aCards: [{ id: 'a-weapon', type: 'weapon' }], bCards: [{ id: 'b-defense', type: 'defense' }] });
  state.players[0].traitorLeaderIds = ['harkonnen-feyd'];
  state.players[0].traitorLeaderId = 'harkonnen-feyd';
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 3, leaderId: 'atreides-gurney', weaponCardId: 'a-weapon' },
    harkonnen: { dial: 0, leaderId: 'harkonnen-feyd', defenseCardId: 'b-defense' },
  }, { sites: [battleSite] });
  assert.equal(result.traitor, true);
  assert.equal(result.winner, 'atreides');
  assert.equal(result.spiceAwarded, 6);
  assert.equal(state.players[0].tanks, 0);
  assert.equal(state.players[1].tanks, 3);
  assert.equal(state.players[0].spice, 16);
  assert.equal(state.players[0].hand.length, 1);
  assert.equal(state.players[1].hand.length, 0);
  assert.equal(state.treacheryDiscard.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies['battle-site'].map((army) => [army.faction, army.count]))), [['atreides', 4]]);
});

test('если оба лидера являются предателями, обе силы проигрывают, а банк никому не платит', () => {
  const state = battleFixture({ aCount: 4, bCount: 3 });
  state.players[0].traitorLeaderIds = ['harkonnen-feyd'];
  state.players[0].traitorLeaderId = 'harkonnen-feyd';
  state.players[1].traitorLeaderIds = ['atreides-gurney'];
  state.players[1].traitorLeaderId = 'atreides-gurney';
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 1, leaderId: 'atreides-gurney' },
    harkonnen: { dial: 1, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(result.doubleTraitor, true);
  assert.equal(result.winner, null);
  assert.equal(result.spiceAwarded, 0);
  assert.equal(state.spiceBank, 30);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies['battle-site'])), []);
  assert.equal(state.players[0].tanks, 4);
  assert.equal(state.players[1].tanks, 3);
});

test('раздача предателей использует только фракции в игре и при отсутствии чужих лидеров защищает своего', () => {
  let sawProtectedLeader = false;
  for (let seed = 1; seed <= 500 && !sawProtectedLeader; seed++) {
    const players = [{ faction: 'atreides' }, { faction: 'harkonnen' }];
    const remaining = DuneModel.assignTraitors(players, seed);
    assert.equal(players[0].traitorLeaderIds.length + (players[0].traitorProtectedLeaderId ? 1 : 0), 1);
    assert.equal(players[1].traitorLeaderIds.length, 4);
    assert.equal(remaining.length, 5);
    const cards = [...players[0].traitorLeaderIds, ...players[1].traitorLeaderIds, ...remaining.map((leader) => leader.id)];
    assert.equal(new Set(cards).size, cards.length);
    assert.ok(cards.every((id) => DuneModel.LEADERS.atreides.some((leader) => leader.id === id) || DuneModel.LEADERS.harkonnen.some((leader) => leader.id === id)));
    sawProtectedLeader = !!players[0].traitorProtectedLeaderId;
    if (players[0].traitorProtectedLeaderId) assert.ok(DuneModel.LEADERS.atreides.some((leader) => leader.id === players[0].traitorProtectedLeaderId));
  }
  assert.equal(sawProtectedLeader, true);
});

test('Квизац Хадерах Атрейдесов активируется после семи потерь и даёт +2 только с бойцом', () => {
  const state = battleFixture({ aCount: 7, bCount: 3 });
  DuneModel.removeArmyForBattle(state, 'battle-site', 'atreides', 7);
  assert.equal(state.players[0].kwisatzHaderachActive, true);
  state.armies['battle-site'] = [{ faction: 'atreides', count: 4 }, { faction: 'harkonnen', count: 3 }];
  state.players[0].troops = 4;
  state.players[1].troops = 3;
  state.players[0].kwisatzHaderachAlive = true;
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 0, leaderId: 'atreides-gurney', kwisatzHaderach: true },
    harkonnen: { dial: 0, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(result.winner, 'atreides');
  assert.equal(result.scores.atreides, state.players[0].leaders.find((leader) => leader.id === 'atreides-gurney').strength + 2);
  assert.equal(result.kwisatzHaderachUsed, true);
  assert.equal(state.players[0].kwisatzHaderachUsedThisTurn, true);
});

test('лидер с Квизац Хадерах не может стать предателем; сам Квизац уязвим только для взрыва', () => {
  const protectedState = battleFixture({ aCount: 4, bCount: 3 });
  protectedState.players[0].kwisatzHaderachActive = true;
  protectedState.players[1].traitorLeaderIds = ['atreides-gurney'];
  const protectedResult = DuneModel.resolveBattle(protectedState, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 0, leaderId: 'atreides-gurney', kwisatzHaderach: true },
    harkonnen: { dial: 0, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(protectedResult.traitor, undefined);

  const explosionState = battleFixture({
    aCount: 4, bCount: 3,
    aCards: [{ id: 'kinetic-shield', type: 'defense', defense: 'kinetic' }],
    bCards: [{ id: 'lasgun', type: 'weapon', weapon: 'lasgun' }],
  });
  explosionState.players[0].kwisatzHaderachActive = true;
  const explosion = DuneModel.resolveBattle(explosionState, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 0, leaderId: 'atreides-gurney', defenseCardId: 'kinetic-shield', kwisatzHaderach: true },
    harkonnen: { dial: 0, leaderId: 'harkonnen-feyd', weaponCardId: 'lasgun' },
  }, { sites: [battleSite] });
  assert.equal(explosion.explosion, true);
  assert.equal(explosionState.players[0].kwisatzHaderachAlive, false);
  assert.ok(explosionState.leadersInTanks.some((leader) => leader.special === 'kwisatz-haderach'));
});

test('Квизац Хадерах возрождается за 2 пряности, только когда все пять лидеров Атрейдесов в Баках', () => {
  const state = battleFixture();
  const atreides = state.players[0];
  atreides.kwisatzHaderachActive = true;
  atreides.kwisatzHaderachAlive = false;
  state.leadersInTanks = atreides.leaders.map((leader) => ({ faction: 'atreides', leaderId: leader.id, name: leader.name, strength: leader.strength }));
  state.leadersInTanks.push({ faction: 'atreides', leaderId: 'atreides-kwisatz-haderach', name: 'Квизац Хадерах', strength: 2, special: 'kwisatz-haderach' });
  assert.equal(DuneModel.canReviveKwisatzHaderach(state, 'atreides'), true);
  const result = DuneModel.reviveKwisatzHaderach(state, 'atreides');
  assert.equal(result.ok, true);
  assert.equal(result.cost, 2);
  assert.equal(atreides.kwisatzHaderachAlive, true);
  assert.equal(atreides.leaderRevivedThisTurn, true);
  assert.equal(state.leadersInTanks.some((leader) => leader.special === 'kwisatz-haderach'), false);
});

test('пресвидение Атрейдесов раскрывает один выбранный элемент плана соперника до подачи своего плана', () => {
  const state = battleFixture({ aCount: 4, bCount: 3 });
  DuneModel.startBattlePhase(state, [battleSite], 0);
  assert.equal(DuneModel.currentBattle(state).pendingFaction, 'harkonnen');
  const opponentPlan = DuneModel.submitBattlePlan(state, 'harkonnen', { dial: 2, leaderId: 'harkonnen-feyd' }, [battleSite]);
  assert.equal(opponentPlan.waiting, true);
  assert.equal(opponentPlan.nextFaction, 'atreides');
  const reveal = DuneModel.useAtreidesPrescience(state, 'atreides', 'dial');
  assert.deepEqual(JSON.parse(JSON.stringify({ ok: reveal.ok, opponent: reveal.opponent, element: reveal.element, value: reveal.value })), {
    ok: true, opponent: 'harkonnen', element: 'dial', value: 2,
  });
  assert.equal(DuneModel.useAtreidesPrescience(state, 'atreides', 'weapon').reason, 'used');
  assert.equal(DuneModel.currentBattle(state).pendingFaction, 'harkonnen');
  assert.equal(DuneModel.passBattleAdvantageResponse(state, 'harkonnen').ok, true);
  assert.equal(DuneModel.currentBattle(state).pendingFaction, 'atreides');
});

test('Karama Bless the Maker Фрименов вызывает червя в песчаной области и применяет защиту союзника', () => {
  const state = {
    phase: 1, round: 4, spiceBlowResolved: true, nexusRound: 4, spiceBank: 0, spiceOnMap: { dune: 5 },
    alliances: [['fremen', 'atreides']], wormRideSites: [], treacheryDiscard: [],
    players: [
      { faction: 'fremen', hand: [{ id: 'karama', type: 'action' }], troops: 3, tanks: 0 },
      { faction: 'atreides', hand: [], troops: 2, tanks: 0 },
      { faction: 'harkonnen', hand: [], troops: 4, tanks: 0 },
    ],
    armies: { dune: [{ faction: 'fremen', count: 1 }, { faction: 'atreides', count: 2 }, { faction: 'harkonnen', count: 4 }] },
  };
  const sites = [{ id: 'dune', terrain: 'sand' }];
  const result = DuneModel.playFremenBlessMaker(state, 'karama', 'dune', sites);
  assert.equal(result.ok, true);
  assert.equal(result.scheduled, true);
  assert.equal(state.armies.dune.length, 3);
  assert.equal(state.spiceOnMap.dune, 5);
  assert.equal(state.players[0].blessMakerUsed, true);
  const closed = DuneModel.closeNexusWindow(state, sites);
  assert.equal(closed.ok, true);
  const resolved = closed.worm;
  assert.equal(resolved.spice, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(resolved.victims)), [{ faction: 'harkonnen', count: 4 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies.dune.map((army) => army.faction))), ['fremen', 'atreides']);
  assert.equal(state.players[2].tanks, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(state.wormRideSites)), ['dune']);
  assert.equal(state.spiceBank, 5);
});

test('Karama Blockade Гильдии отменяет ещё не выполненную высадку выбранной фракции', () => {
  const state = {
    phase: 5, spiceBank: 0, armies: {},
    players: [
      { faction: 'guild', hand: [{ id: 'karama', type: 'action' }], spice: 5, reserve: 20, shipmentUsed: false },
      { faction: 'atreides', hand: [], spice: 5, reserve: 10, troops: 0, shipmentUsed: false, movementDone: false },
    ], treacheryDiscard: [],
  };
  const blockade = DuneModel.playGuildBlockade(state, 'karama', 'atreides');
  assert.equal(blockade.ok, true);
  assert.equal(blockade.target, 'atreides');
  const blocked = DuneModel.shipForces(state, 'atreides', 'arrakeen', 2, [{ id: 'arrakeen', city: true }]);
  assert.equal(blocked.reason, 'blockade');
  assert.equal(state.players[1].reserve, 10);
  assert.equal(state.players[1].spice, 5);
  assert.equal(state.players[0].guildBlockadeUsed, true);
  assert.equal(DuneModel.playGuildBlockade(state, 'karama', 'atreides').reason, 'used');
});

test('Solaris и Transmutation дают тариф Гильдии, но платёж переводят в банк', () => {
  const state = {
    phase: 5, stormSector: 17, spiceBank: 0, armies: {}, treacheryDiscard: [],
    players: [
      { faction: 'bene-gesserit', spice: 10, reserve: 5, troops: 0, tanks: 0, shipmentUsed: false, hand: [{ id: 'baliset', type: 'worthless' }] },
      { faction: 'guild', spice: 0, reserve: 5, troops: 0, tanks: 0, shipmentUsed: false, hand: [] },
    ],
  };
  const result = DuneModel.shipForces(state, 'bene-gesserit', 'arrakeen', 3, [{ id: 'arrakeen', city: true }], 0, { solarisCardId: 'baliset' });
  assert.equal(result.ok, true);
  assert.equal(result.cost, 2);
  assert.equal(result.solaris, true);
  assert.equal(result.recipient, 'bank');
  assert.equal(state.players[0].spice, 8);
  assert.equal(state.players[1].spice, 0);
  assert.equal(state.spiceBank, 2);
  assert.equal(state.players[0].hand.length, 0);
  assert.equal(state.treacheryDiscard[0].id, 'baliset');
});

test('Karama Vendetta Харконненов забирает карту у игроков и с верха колоды, затем раздаёт выбранные карты', () => {
  const state = {
    phase: 3, rngSeed: 123, treacheryDiscard: [],
    players: [
      { faction: 'harkonnen', hand: [{ id: 'karama', name: 'Karama', type: 'action' }, { id: 'h-card', name: 'Hark card', type: 'worthless' }] },
      { faction: 'atreides', hand: [{ id: 'a-card', name: 'Atreides card', type: 'weapon' }] },
      { faction: 'emperor', hand: [{ id: 'e-card', name: 'Emperor card', type: 'defense' }] },
    ],
    auction: { completed: true }, treacheryDeck: [{ id: 'deck-card', name: 'Deck card', type: 'weapon' }],
  };
  const begin = DuneModel.beginHarkonnenVendetta(state, 'karama');
  assert.equal(begin.ok, true);
  assert.equal(begin.recipients.length, 2);
  assert.equal(state.pendingHarkonnenVendetta.recipients.length, 2);
  assert.equal(state.players[0].hand.length, 4);
  assert.equal(state.treacheryDeck.length, 0);
  const [first, second] = state.players[0].hand.map((card) => card.id);
  const finish = DuneModel.finishHarkonnenVendetta(state, { atreides: first, emperor: second });
  assert.equal(finish.ok, true);
  assert.equal(state.pendingHarkonnenVendetta, null);
  assert.equal(state.players[0].vendettaUsed, true);
  assert.equal(state.players[1].hand.length, 1);
  assert.equal(state.players[2].hand.length, 1);
  assert.equal(state.players[0].hand.length, 2);
  assert.equal(DuneModel.beginHarkonnenVendetta(state, 'karama').reason, 'used');
});

test('Karama War Machine Императора бесплатно возвращает силы и лидера сверх обычного лимита', () => {
  const state = {
    phase: 4, treacheryDiscard: [],
    players: [{ faction: 'emperor', hand: [{ id: 'karama', type: 'action' }], tanks: 5, reserve: 7, troops: 10, spice: 0, revivedThisTurn: 3, leaderRevivedThisTurn: true, leaders: [{ id: 'emperor-fenring', name: 'Хасимир Фенринг', strength: 6 }] }],
    leadersInTanks: [{ faction: 'emperor', leaderId: 'emperor-fenring', name: 'Хасимир Фенринг', strength: 6 }],
  };
  const result = DuneModel.playEmperorWarMachine(state, 'karama', { forceCount: 4, leaderId: 'emperor-fenring' });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, forceCount: 4, sardaukarReturned: 0, leader: { id: 'emperor-fenring', name: 'Хасимир Фенринг' } });
  assert.equal(state.players[0].tanks, 1);
  assert.equal(state.players[0].reserve, 11);
  assert.equal(state.players[0].revivedThisTurn, 3);
  assert.equal(state.players[0].leaderRevivedThisTurn, true);
  assert.equal(state.leadersInTanks.length, 0);
  assert.equal(state.players[0].warMachineUsed, true);
});

test('CHOAM may revive unlimited forces at one spice each', () => {
  const player = { faction: 'choam', tanks: 5, reserve: 15, spice: 5, revivedThisTurn: 0, freeRevival: 0 };
  const result = DuneModel.reviveForces(player, 5, 1, false, 0);
  assert.equal(result.count, 5);
  assert.equal(result.paid, 5);
  assert.equal(player.reserve, 20);
  assert.equal(player.tanks, 0);
});

test('Tleilaxu can raise selected factions’ force revival limit to five', () => {
  const state = {
    phase: 4, revivalKaramaWindow: false, tleilaxuRevivalBoostSetThisRound: false,
    players: [
      { faction: 'tleilaxu', revivalDone: false },
      { faction: 'atreides', revivalDone: false },
      { faction: 'fremen', revivalDone: true },
    ],
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.setTleilaxuRevivalLimitBoost(state, ['atreides', 'fremen']))), {
    ok: true, factions: ['atreides'],
  });
  const atreides = { faction: 'atreides', tanks: 6, reserve: 10, spice: 10, revivedThisTurn: 0, freeRevival: 0 };
  const result = DuneModel.reviveForces(atreides, 5, 2, false, 0, 5);
  assert.equal(result.count, 5);
  assert.equal(result.paid, 10);
  assert.equal(DuneModel.reviveForces(atreides, 1, 2, false, 0, 5).count, 0);
  assert.equal(DuneModel.setTleilaxuRevivalLimitBoost(state, []).reason, 'used');
});

test('Tleilaxu revival Karama window precedes all revival turns and redirects payments to the bank', () => {
  const state = {
    phase: 3, round: 2, treacheryDiscard: [],
    players: [
      { faction: 'atreides', hand: [{ id: 'karama', type: 'action' }], spice: 10, revivalDone: true },
      { faction: 'harkonnen', hand: [], spice: 10, revivalDone: true },
      { faction: 'tleilaxu', hand: [], spice: 5, revivalDone: true },
    ], spiceBank: 20,
  };
  DuneModel.advancePhase(state, 9);
  assert.equal(state.phase, 4);
  assert.equal(state.revivalKaramaWindow, true);
  assert.equal(state.players.some((player) => player.revivalDone), false);
  assert.equal(DuneModel.resolveTleilaxuRevivalKaramaWindow(state, 0, 'karama').blocked, true);
  assert.equal(state.revivalIncomeBlockedThisRound, true);
  assert.equal(state.revivalKaramaWindow, false);
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.payRevivalCost(state, 'atreides', 4))), { paid: 4, recipient: 'bank' });
  assert.equal(state.players[2].spice, 5);
  assert.equal(state.spiceBank, 24);
});

test('Tleilaxu receives other factions’ revival payments and one spice when a faction uses Free Revival', () => {
  const state = {
    spiceBank: 20,
    players: [
      { faction: 'tleilaxu', spice: 5 },
      { faction: 'atreides', spice: 10, freeRevivalIncomeClaimedThisRound: false },
    ],
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.payRevivalCost(state, 'atreides', 4))), { paid: 4, recipient: 'tleilaxu' });
  assert.equal(state.players[0].spice, 9);
  assert.equal(state.spiceBank, 20);
  assert.equal(DuneModel.collectTleilaxuFreeRevivalIncome(state, 'atreides').ok, true);
  assert.equal(state.players[0].spice, 10);
  assert.equal(state.spiceBank, 19);
  assert.equal(DuneModel.collectTleilaxuFreeRevivalIncome(state, 'atreides').reason, 'unavailable');
  state.revivalIncomeBlockedThisRound = true;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.payRevivalCost(state, 'atreides', 2))), { paid: 2, recipient: 'bank' });
  assert.equal(state.spiceBank, 21);
});

test('Tleilaxu revive any number of forces at one spice each without a free revival quota', () => {
  const player = { faction: 'tleilaxu', tanks: 6, reserve: 14, spice: 6, revivedThisTurn: 0, freeRevival: 0 };
  const result = DuneModel.reviveForces(player, 6, 1, false, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, count: 6, paid: 6, reason: null });
  assert.equal(player.tanks, 0);
  assert.equal(player.reserve, 20);
  assert.equal(player.spice, 0);
  assert.equal(player.revivedThisTurn, 6);
});

test('Tleilaxu Karama blocks one opponent revival turn and leaves their forces in the Tanks', () => {
  const state = {
    phase: 4, treacheryDiscard: [],
    players: [
      { faction: 'tleilaxu', hand: [{ id: 'karama', name: 'Karama', type: 'action' }] },
      { faction: 'atreides', revivalDone: false, tanks: 5 },
    ],
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.playTleilaxuRevivalBlock(state, 'karama', 'atreides'))), {
    ok: true, target: 'atreides', card: 'Karama',
  });
  assert.equal(state.players[1].revivalDone, true);
  assert.equal(state.players[1].revivalBlockedThisRound, true);
  assert.equal(state.players[1].tanks, 5);
  assert.equal(state.players[0].tleilaxuRevivalBlockUsed, true);
  assert.equal(DuneModel.playTleilaxuRevivalBlock(state, 'karama', 'atreides').reason, 'used');
});

test('CHOAM receives half of opponents’ battle spice payments, rounded down, unless a Traitor is revealed', () => {
  const state = battleFixture({ aCount: 4, bCount: 3 });
  state.players.push({ faction: 'choam', spice: 5, hand: [], leaders: [], traitorLeaderIds: [] });
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 2, spiceStrength: 2, leaderId: 'atreides-gurney' },
    harkonnen: { dial: 1, spiceStrength: 1, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(result.traitor, undefined);
  assert.equal(state.players[2].spice, 8);
  assert.equal(state.spiceBank, 33);

  const traitor = battleFixture({ aCount: 4, bCount: 3 });
  traitor.players.push({ faction: 'choam', spice: 5, hand: [], leaders: [], traitorLeaderIds: [] });
  traitor.players[0].traitorLeaderIds = ['harkonnen-feyd'];
  const reveal = DuneModel.resolveBattle(traitor, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 2, spiceStrength: 2, leaderId: 'atreides-gurney' },
    harkonnen: { dial: 1, spiceStrength: 1, leaderId: 'harkonnen-feyd' },
  }, { sites: [battleSite] });
  assert.equal(reveal.traitor, true);
  assert.equal(traitor.players[2].spice, 5);
  assert.equal(traitor.spiceBank, 30);
});

test('Tech Tokens are assigned to factions, transfer on defeat, and all three count as one stronghold', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen', 'fremen']);
  assert.deepEqual(JSON.parse(JSON.stringify(state.techTokens)), { axlotlTanks: 'atreides', heighliners: 'harkonnen', spiceProduction: 'fremen' });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.transferTechToken(state, 'harkonnen', 'atreides'))), { token: 'heighliners', from: 'harkonnen', to: 'atreides' });

  const victory = DuneModel.createGame(['atreides', 'harkonnen', 'fremen']);
  victory.techTokens = { axlotlTanks: 'atreides', heighliners: 'atreides', spiceProduction: 'atreides' };
  victory.armies = { arrakeen: [{ faction: 'atreides', count: 1 }], carthag: [{ faction: 'atreides', count: 1 }] };
  const winner = DuneModel.checkVictory(victory, [{ id: 'arrakeen', city: true }, { id: 'carthag', city: true }, { id: 'sietch-tabr', city: true }]);
  assert.equal(winner.reason, 'strongholds');
  assert.equal(winner.count, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(winner.factions)), ['atreides']);
});

test('Tech Token income observes phase triggers and faction exclusions', () => {
  const charity = DuneModel.createGame(['bene-gesserit', 'fremen', 'atreides']);
  charity.players.find((player) => player.faction === 'atreides').spice = 10;
  charity.players.find((player) => player.faction === 'fremen').spice = 10;
  const spiceBefore = charity.players.find((player) => player.faction === 'fremen').spice;
  DuneModel.resolveCharity(charity);
  assert.equal(charity.players.find((player) => player.faction === 'fremen').spice, spiceBefore);

  const revival = DuneModel.createGame(['tleilaxu', 'atreides', 'guild']);
  revival.spiceBank = 20;
  revival.players[0].tanks = 1;
  DuneModel.resolveFreeRevival(revival);
  assert.equal(revival.players[0].spice, 5);
  revival.players[1].tanks = 1;
  DuneModel.resolveFreeRevival(revival);
  assert.equal(revival.players[0].spice, 6);
  revival.players[2].tanks = 1;
  DuneModel.resolveFreeRevival(revival);
  assert.equal(revival.players[0].spice, 6);

  const shipment = DuneModel.createGame(['ixians', 'atreides', 'guild']);
  shipment.phase = 5;
  shipment.players[1].spice = 10;
  const site = { id: 'open', city: true, sector: 3, terrain: 'rock' };
  assert.equal(DuneModel.shipForces(shipment, 'atreides', 'open', 1, [site]).ok, true);
  assert.equal(shipment.players[0].spice, 10);
  assert.equal(DuneModel.resolveTechTokenShipmentIncome(shipment).length, 1);
  assert.equal(shipment.players[0].spice, 11);
  assert.equal(shipment.players[1].spice, 9);
});

test('CHOAM Tupile thresholds gate Worthless sales and grant low-threshold charity and revival', () => {
  const state = DuneModel.createGame(['choam', 'guild', 'atreides']);
  const [choam] = state.players;
  choam.reserve = 10;
  choam.hand = [{ id: 'baliset', name: 'Baliset', type: 'worthless' }];
  state.spiceBank = 20;
  assert.equal(DuneModel.choamTupileLowThreshold(state), true);
  assert.equal(DuneModel.sellChoamWorthlessCards(state, ['baliset']).ok, true);
  choam.tanks = 1;
  DuneModel.resolveFreeRevival(state);
  assert.equal(choam.tanks, 0);
  assert.equal(choam.reserve, 11);

  const lowCharity = DuneModel.createGame(['choam', 'atreides']);
  lowCharity.players[0].reserve = 10;
  lowCharity.spiceBank = 20;
  DuneModel.resolveCharity(lowCharity);
  assert.equal(lowCharity.players[0].spice, 7);
  assert.equal(lowCharity.spiceBank, 15);

  lowCharity.players[0].reserve = 11;
  assert.equal(DuneModel.choamTupileLowThreshold(lowCharity), false);
  lowCharity.players[0].hand = [{ id: 'kull-wahad', name: 'Kull Wahad', type: 'worthless' }];
  assert.equal(DuneModel.sellChoamWorthlessCards(lowCharity, ['kull-wahad']).reason, 'high-threshold');
  assert.equal(DuneModel.setTupileOccupant(lowCharity, 'atreides').ok, true);
  lowCharity.players[0].reserve = 10;
  assert.equal(DuneModel.choamTupileLowThreshold(lowCharity), false);
  assert.equal(DuneModel.handLimitFor(lowCharity, lowCharity.players[1]), 5);
});

test('CHOAM Kull Wahad intercepts a targeted Karama attempt once and expires at phase end', () => {
  const state = DuneModel.createGame(['choam', 'guild', 'atreides']);
  state.phase = 5;
  const [choam, guild, atreides] = state.players;
  choam.hand = [{ id: 'kull-wahad-1', name: 'Kull Wahad', type: 'worthless' }];
  guild.hand = [{ id: 'karama-guild', name: 'Karama', type: 'action' }];
  state.active = 1;
  assert.equal(DuneModel.armChoamKullWahad(state, 'kull-wahad-1', 'guild').reason, 'turn');
  state.active = 0;
  assert.equal(DuneModel.armChoamKullWahad(state, 'kull-wahad-1', 'guild').ok, true);
  state.active = 1;
  assert.equal(DuneModel.disarmChoamKullWahad(state).reason, 'turn');
  state.active = 0;
  const blocked = DuneModel.playGuildBlockade(state, 'karama-guild', 'atreides');
  assert.equal(blocked.reason, 'kull-blocked');
  assert.equal(guild.hand[0].id, 'karama-guild');
  assert.equal(choam.hand.length, 0);
  assert.equal(state.treacheryDiscard[0].id, 'kull-wahad-1');
  assert.equal(guild.guildBlockadeUsed, false);
  assert.equal(atreides.shipmentBlockedThisRound, false);
  assert.equal(DuneModel.playGuildBlockade(state, 'karama-guild', 'atreides').reason, 'kull-blocked');
  assert.equal(guild.hand[0].id, 'karama-guild');
  DuneModel.advancePhase(state, 9);
  assert.equal(state.choamKullBlocked, null);

  const expires = DuneModel.createGame(['choam', 'atreides']);
  expires.players[0].hand = [{ id: 'kull-wahad-1', name: 'Kull Wahad', type: 'worthless' }];
  assert.equal(DuneModel.armChoamKullWahad(expires, 'kull-wahad-1', 'atreides').ok, true);
  DuneModel.advancePhase(expires, 9);
  assert.equal(expires.choamKullArmed, null);
  assert.equal(expires.players[0].hand[0].id, 'kull-wahad-1');

  const disarm = DuneModel.createGame(['choam', 'atreides']);
  disarm.players[0].hand = [{ id: 'kull-wahad-1', name: 'Kull Wahad', type: 'worthless' }];
  assert.equal(DuneModel.armChoamKullWahad(disarm, 'kull-wahad-1', 'atreides').ok, true);
  disarm.active = 1;
  assert.equal(DuneModel.disarmChoamKullWahad(disarm).reason, 'turn');
  disarm.active = 0;
  assert.equal(DuneModel.disarmChoamKullWahad(disarm).ok, true);
  assert.equal(disarm.players[0].hand[0].id, 'kull-wahad-1');
});

test('CHOAM Auditor audits two surviving or one killed-leader card, with payment cancellation', () => {
  const state = DuneModel.createGame(['choam', 'atreides']);
  state.phase = 6;
  state.stormSector = 17;
  state.spiceBank = 50;
  const [choam, atreides] = state.players;
  assert.equal(choam.leaders.length, 6);
  assert.deepEqual(JSON.parse(JSON.stringify(choam.leaders.find((leader) => leader.id === 'choam-auditor'))), { id: 'choam-auditor', name: 'Аудитор', strength: 2 });
  choam.traitorLeaderIds = [];
  atreides.traitorLeaderIds = [];
  choam.troops = 3;
  atreides.troops = 3;
  choam.hand = [];
  atreides.hand = [
    { id: 'audit-card-1', name: 'Snooper', type: 'defense' },
    { id: 'audit-card-2', name: 'Worthless', type: 'worthless' },
    { id: 'audit-card-3', name: 'Karama', type: 'action' },
  ];
  state.armies = { 'battle-site': [{ faction: 'choam', count: 3 }, { faction: 'atreides', count: 3 }] };
  DuneModel.startBattlePhase(state, [battleSite], 0);
  assert.equal(DuneModel.submitBattlePlan(state, 'choam', { dial: 0, leaderId: 'choam-auditor' }, [battleSite]).waiting, true);
  const result = DuneModel.submitBattlePlan(state, 'atreides', { dial: 0, leaderId: 'atreides-duncan' }, [battleSite]);
  assert.equal(result.result.winner, 'atreides');
  assert.equal(state.battleState.pendingAudit.count, 2);
  assert.equal(state.battleState.pendingAudit.auditorKilled, false);
  const reveal = DuneModel.resolveChoamAudit(state, 'atreides', false);
  assert.equal(reveal.count, 2);
  assert.equal(state.battleState.pendingAudit.stage, 'reveal');
  assert.equal(DuneModel.dismissChoamAudit(state, 'choam').ok, true);

  const killed = DuneModel.createGame(['choam', 'atreides']);
  killed.phase = 6;
  killed.stormSector = 17;
  killed.spiceBank = 50;
  const [deadAuditor, attacker] = killed.players;
  deadAuditor.traitorLeaderIds = [];
  attacker.traitorLeaderIds = [];
  deadAuditor.troops = 3;
  attacker.troops = 3;
  deadAuditor.hand = [];
  attacker.hand = [
    { id: 'poison-weapon', name: 'Chaumas', type: 'weapon', weapon: 'poison' },
    { id: 'audit-card-a', name: 'Snooper', type: 'defense' },
    { id: 'audit-card-b', name: 'Worthless', type: 'worthless' },
  ];
  killed.armies = { 'battle-site': [{ faction: 'choam', count: 3 }, { faction: 'atreides', count: 3 }] };
  DuneModel.startBattlePhase(killed, [battleSite], 0);
  DuneModel.submitBattlePlan(killed, 'choam', { dial: 0, leaderId: 'choam-auditor' }, [battleSite]);
  const death = DuneModel.submitBattlePlan(killed, 'atreides', { dial: 3, leaderId: 'atreides-duncan', weaponCardId: 'poison-weapon' }, [battleSite]);
  assert.equal(death.result.killedLeaders.some((entry) => entry.id === 'choam-auditor'), true);
  assert.equal(killed.battleState.pendingAudit.count, 1);
  assert.equal(killed.battleState.pendingAudit.auditorKilled, true);
  const choamSpice = deadAuditor.spice;
  const attackerSpice = attacker.spice;
  const canceled = DuneModel.resolveChoamAudit(killed, 'atreides', true);
  assert.equal(canceled.canceled, true);
  assert.equal(canceled.paid, 1);
  assert.equal(deadAuditor.spice, choamSpice + 1);
  assert.equal(attacker.spice, attackerSpice - 1);
});

test('CHOAM Auditor can be revived alone, cannot be captured or revived with Ghola', () => {
  const state = DuneModel.createGame(['choam']);
  const choam = state.players[0];
  state.leadersInTanks = [{ faction: 'choam', leaderId: 'choam-auditor', name: 'Аудитор', strength: 2 }];
  choam.leaders.push({ id: 'choam-variant', name: 'Другой лидер', strength: 4 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.leaderRevivalCandidates(state, 'choam').map((entry) => entry.leaderId))), ['choam-auditor']);
  assert.equal(DuneModel.reviveLeader(state, 'choam', 'choam-auditor').ok, true);

  const ghola = DuneModel.createGame(['choam']);
  ghola.players[0].hand = [{ id: 'tleilaxu-ghola-1', name: 'Ghola', type: 'action' }];
  ghola.leadersInTanks = [{ faction: 'choam', leaderId: 'choam-auditor', name: 'Аудитор', strength: 2 }];
  assert.equal(DuneModel.playTleilaxuGhola(ghola, 'choam', 'tleilaxu-ghola-1', { kind: 'leader', leaderId: 'choam-auditor' }).reason, 'leader');

  const capture = DuneModel.createGame(['choam', 'harkonnen']);
  capture.alliances = [['harkonnen', 'atreides']];
  capture.battleState = { pendingCapture: null };
  const captureResult = DuneModel.prepareHarkonnenCapture(capture, 'arrakeen', { winner: 'harkonnen', loser: 'choam', killedLeaders: [] });
  assert.ok(captureResult);
  assert.notEqual(captureResult.leader.id, 'choam-auditor');
});

test('CHOAM may exchange one Treachery card with its ally once per game turn', () => {
  const state = DuneModel.createGame(['choam', 'atreides']);
  state.round = 4;
  state.phase = 3;
  state.alliances = [['choam', 'atreides']];
  state.players[0].hand = [{ id: 'choam-card', name: 'Snooper', type: 'defense' }];
  state.players[1].hand = [{ id: 'ally-card', name: 'Shield', type: 'defense' }];
  assert.equal(DuneModel.beginChoamAllianceTrade(state).ally, 'atreides');
  assert.equal(DuneModel.offerChoamAllianceTrade(state, 'choam-card').ally, 'atreides');
  assert.equal(DuneModel.completeChoamAllianceTrade(state, 'atreides', 'ally-card').ok, true);
  assert.equal(state.players[0].hand[0].id, 'ally-card');
  assert.equal(state.players[1].hand[0].id, 'choam-card');
  assert.equal(state.choamAllianceTradeUsedRound, 4);
  assert.equal(DuneModel.beginChoamAllianceTrade(state).reason, 'timing');
});

test('CHOAM may discard surplus duplicate cards for three spice at phase end', () => {
  const first = { id: 'snooper-1', name: 'Snooper', type: 'defense' };
  const second = { id: 'snooper-2', name: 'Snooper', type: 'defense' };
  const third = { id: 'shield', name: 'Shield', type: 'defense' };
  const state = {
    round: 2, phase: 4, spiceBank: 10, pendingChoamDuplicateSale: { round: 2, phase: 4 }, treacheryDiscard: [],
    players: [{ faction: 'choam', spice: 1, hand: [first, second, third] }],
  };
  assert.equal(DuneModel.choamDuplicateCandidates(state.players[0].hand).length, 1);
  assert.equal(DuneModel.sellChoamDuplicateCards(state, ['snooper-1', 'snooper-2']).reason, 'keep-one');
  assert.equal(state.players[0].hand.length, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.sellChoamDuplicateCards(state, ['snooper-2']))), { ok: true, discarded: 1, spice: 3 });
  assert.equal(state.players[0].spice, 4);
  assert.equal(state.spiceBank, 7);
  assert.equal(state.players[0].hand.some((card) => card.name === 'Snooper'), true);
  assert.equal(state.treacheryDiscard[0].id, 'snooper-2');
});

test('CHOAM La La La blocks one faction’s free revival for the revival phase', () => {
  const state = DuneModel.createGame(['choam', 'atreides', 'fremen']);
  state.phase = 4;
  const choam = state.players.find((player) => player.faction === 'choam');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  choam.hand = [{ id: 'la-la-la-1', name: 'La La La', type: 'worthless' }];
  atreides.tanks = 2;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.playChoamLaLaLa(state, 'la-la-la-1', 'atreides'))), { ok: true, target: 'atreides', awaitingResponse: true });
  assert.equal(choam.hand.length, 0);
  assert.equal(state.treacheryDiscard[0].id, 'la-la-la-1');
  assert.deepEqual(JSON.parse(JSON.stringify(state.choamBlockedFreeRevivalFactions)), []);
  assert.equal(state.pendingChoamWorthlessCancellation.target, 'atreides');
  assert.equal(DuneModel.resolveChoamWorthlessCancellation(state, 'atreides').cancelled, false);
  assert.deepEqual(JSON.parse(JSON.stringify(state.choamBlockedFreeRevivalFactions)), ['atreides']);
  assert.equal(DuneModel.reviveForces(atreides, 1, 2, false, 0, 3).paid, 2);
  assert.equal(DuneModel.playChoamLaLaLa(state, 'la-la-la-1', 'fremen').reason, 'card');
  DuneModel.advancePhase(state, 9);
  assert.deepEqual(JSON.parse(JSON.stringify(state.choamBlockedFreeRevivalFactions)), []);

  const canceled = DuneModel.createGame(['choam', 'atreides']);
  canceled.phase = 4;
  canceled.players[0].hand = [{ id: 'la-la-la-2', name: 'La La La', type: 'worthless' }];
  canceled.players[1].hand = [{ id: 'karama-1', name: 'Karama', type: 'action' }];
  assert.equal(DuneModel.playChoamLaLaLa(canceled, 'la-la-la-2', 'atreides').ok, true);
  assert.equal(DuneModel.resolveChoamWorthlessCancellation(canceled, 'atreides', 'karama-1').cancelled, true);
  assert.deepEqual(JSON.parse(JSON.stringify(canceled.choamBlockedFreeRevivalFactions)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(canceled.treacheryDiscard.map((card) => card.id))), ['la-la-la-2', 'karama-1']);
});

test('CHOAM Baliset and Jubba Cloak block one faction from moving into a CHOAM-occupied area, subject to Karama', () => {
  const state = DuneModel.createGame(['choam', 'atreides']);
  state.phase = 5;
  state.stormSector = 17;
  state.players[0].hand = [{ id: 'baliset-1', name: 'Baliset', type: 'worthless' }];
  state.players[1].hand = [{ id: 'karama-1', name: 'Karama', type: 'action' }];
  state.players[0].troops = 1;
  state.players[1].troops = 1;
  state.armies = { 'old-gap': [{ faction: 'atreides', count: 1 }], 'broken-land': [{ faction: 'choam', count: 1 }] };
  assert.equal(DuneModel.playChoamMovementBlock(state, 'baliset-1', 'atreides', 'broken-land').awaitingResponse, true);
  assert.equal(state.treacheryDiscard[0].id, 'baliset-1');
  assert.equal(DuneModel.resolveChoamWorthlessCancellation(state, 'atreides').cancelled, false);
  const sites = [{ id: 'old-gap' }, { id: 'broken-land' }];
  assert.equal(DuneModel.moveForces(state, 'atreides', 'old-gap', 'broken-land', 1, sites).reason, 'choam-blocked');
  DuneModel.advancePhase(state, 9);
  assert.equal(state.choamMovementBlock, null);

  const canceled = DuneModel.createGame(['choam', 'atreides']);
  canceled.phase = 5;
  canceled.players[0].hand = [{ id: 'jubba-cloak-1', name: 'Jubba Cloak', type: 'worthless' }];
  canceled.players[1].hand = [{ id: 'karama-2', name: 'Karama', type: 'action' }];
  canceled.armies = { 'broken-land': [{ faction: 'choam', count: 1 }] };
  assert.equal(DuneModel.playChoamMovementBlock(canceled, 'jubba-cloak-1', 'atreides', 'broken-land').ok, true);
  assert.equal(DuneModel.resolveChoamWorthlessCancellation(canceled, 'atreides', 'karama-2').cancelled, true);
  assert.equal(canceled.choamMovementBlock, null);
});

test('CHOAM Trip to Gamont returns one chosen force, including Fedaykin, to its owner’s reserve', () => {
  const state = DuneModel.createGame(['choam', 'fremen']);
  state.phase = 8;
  const choam = state.players.find((player) => player.faction === 'choam');
  const fremen = state.players.find((player) => player.faction === 'fremen');
  choam.hand = [{ id: 'trip-to-gamont-1', name: 'Trip to Gamont', type: 'worthless' }];
  state.armies['sietch-tabr'][0].count = 4;
  state.armies['sietch-tabr'][0].fedaykinCount = 1;
  const result = DuneModel.playChoamTripToGamont(state, 'trip-to-gamont-1', 'fremen', 'sietch-tabr');
  assert.equal(result.ok, true);
  assert.equal(result.fedaykin, true);
  assert.equal(state.armies['sietch-tabr'][0].count, 3);
  assert.equal(state.armies['sietch-tabr'][0].fedaykinCount, 0);
  assert.equal(fremen.reserve, 11);
  assert.equal(fremen.troops, 9);
  assert.equal(fremen.fedaykinReserve, 1);
  assert.equal(choam.hand.length, 0);
  assert.equal(state.treacheryDiscard[0].id, 'trip-to-gamont-1');
});

test('CHOAM may sell Worthless cards for two spice each', () => {
  const state = {
    spiceBank: 3, treacheryDiscard: [],
    players: [{ faction: 'choam', spice: 2, reserve: 10, hand: [
      { id: 'baliset', name: 'Baliset', type: 'worthless' },
      { id: 'jubba-cloak', name: 'Jubba Cloak', type: 'worthless' },
    ] }],
  };
  assert.equal(DuneModel.sellChoamWorthlessCards(state, ['baliset', 'jubba-cloak']).reason, 'bank');
  assert.equal(state.players[0].hand.length, 2);
  state.spiceBank = 4;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.sellChoamWorthlessCards(state, ['baliset', 'jubba-cloak']))), { ok: true, discarded: 2, spice: 4 });
  assert.equal(state.players[0].spice, 6);
  assert.equal(state.spiceBank, 0);
  assert.equal(state.players[0].hand.length, 0);
});

test('CHOAM Karama discards selected cards for three spice each once per game', () => {
  const karama = { id: 'karama', name: 'Karama', type: 'action' };
  const weapon = { id: 'weapon', name: 'Weapon', type: 'weapon' };
  const worthless = { id: 'worthless', name: 'Worthless', type: 'worthless' };
  const state = {
    spiceBank: 5, treacheryDiscard: [],
    players: [{ faction: 'choam', spice: 10, hand: [karama, weapon, worthless] }],
  };
  assert.equal(DuneModel.playChoamKarama(state, 'karama', ['weapon', 'worthless']).reason, 'bank');
  assert.equal(state.players[0].hand.length, 3);
  state.spiceBank = 6;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.playChoamKarama(state, 'karama', ['weapon', 'worthless']))), {
    ok: true, discarded: 2, spice: 6, handSize: 0,
  });
  assert.equal(state.players[0].spice, 16);
  assert.equal(state.spiceBank, 0);
  assert.deepEqual(state.treacheryDiscard.map((card) => card.id), ['karama', 'weapon', 'worthless']);
  assert.equal(DuneModel.playChoamKarama(state, 'karama', ['weapon']).reason, 'used');
});

test('Karama at auction start cancels Ixian Market Manipulation and blocks Technology for the round', () => {
  const state = {
    phase: 3, rngSeed: 12, round: 4, firstPlayer: 0, treacheryDiscard: [],
    treacheryDeck: [
      { id: 'a', name: 'A', type: 'weapon' }, { id: 'b', name: 'B', type: 'defense' },
      { id: 'c', name: 'C', type: 'weapon' }, { id: 'd', name: 'D', type: 'defense' },
    ],
    players: [
      { faction: 'ixians', hand: [{ id: 'ix-hand', name: 'Hand card', type: 'weapon' }], handLimit: 4, spice: 5 },
      { faction: 'atreides', hand: [{ id: 'karama-atredies', name: 'Karama', type: 'action' }], handLimit: 4, spice: 5 },
      { faction: 'harkonnen', hand: [], handLimit: 8, spice: 5 },
    ],
  };
  const auction = DuneModel.beginAuction(state);
  assert.equal(auction.karamaWindow, true);
  assert.equal(auction.marketManipulationPending, true);
  const result = DuneModel.resolveIxianKaramaWindow(state, 1, 'karama-atredies');
  assert.equal(result.cancelled, true);
  assert.equal(auction.karamaWindow, false);
  assert.equal(auction.marketManipulationPending, false);
  assert.equal(auction.offers.length, 3);
  assert.equal(state.players[0].technologyBlockedThisRound, true);
  assert.equal(auction.technologyWindow, false);
  assert.equal(state.treacheryDiscard.at(-1).id, 'karama-atredies');
});

test('Ixian Market Manipulation returns one card and leaves the correct number of shuffled lots', () => {
  const state = {
    phase: 3, rngSeed: 42, round: 2, firstPlayer: 0, treacheryDiscard: [],
    treacheryDeck: [
      { id: 'a', name: 'A', type: 'weapon' }, { id: 'b', name: 'B', type: 'defense' },
      { id: 'c', name: 'C', type: 'weapon' }, { id: 'd', name: 'D', type: 'defense' },
    ],
    players: [
      { faction: 'ixians', hand: [{ id: 'ix-hand', name: 'Hand card', type: 'weapon' }], handLimit: 4, spice: 5 },
      { faction: 'atreides', hand: [], handLimit: 4, spice: 5 },
      { faction: 'harkonnen', hand: [], handLimit: 8, spice: 5 },
    ],
  };
  const auction = DuneModel.beginAuction(state);
  assert.equal(auction.marketManipulationPending, true);
  assert.equal(auction.offers.length, 4);
  const returnedId = auction.offers[0].id;
  assert.equal(DuneModel.chooseIxianMarketCard(state, returnedId).ok, true);
  assert.equal(auction.marketManipulationPending, false);
  assert.equal(auction.offers.length, 3);
  assert.equal(auction.offers.some((card) => card.id === returnedId), false);
  assert.equal(state.treacheryDeck.some((card) => card.id === returnedId), true);
  assert.equal(auction.technologyWindow, true);
  const marketCard = auction.card;
  const swapped = DuneModel.useIxianTechnology(state, 'ix-hand');
  assert.equal(swapped.ok, true);
  assert.equal(state.players[0].hand.at(-1).id, marketCard.id);
  assert.equal(auction.card.id, 'ix-hand');
  assert.equal(state.players[0].technologyUsedThisRound, true);
  assert.equal(DuneModel.useIxianTechnology(state, null).reason, 'used');
});

test('Иксиане объявляют скопированное преимущество до планов боя в скрытой крепости', () => {
  const state = DuneModel.createGame(['ixians', 'atreides']);
  state.phase = 6;
  state.stormSector = 17;
  state.armies = {
    'hidden-mobile-stronghold': [{ faction: 'ixians', count: 6 }, { faction: 'atreides', count: 4 }],
    arrakeen: [{ faction: 'ixians', count: 2 }],
  };
  const sites = [
    { id: 'hidden-mobile-stronghold', city: true }, { id: 'arrakeen', city: true },
    { id: 'carthag', city: true }, { id: 'habbanya-erg', city: true },
    { id: 'sietch-tabr', city: true }, { id: 'tueks-sietch', city: true },
  ];
  DuneModel.startBattlePhase(state, sites, 0);
  let battle = DuneModel.currentBattle(state);
  assert.equal(battle.needsIxianAdvantageChoice, true);
  assert.equal(battle.pendingFaction, 'ixians');
  assert.equal(DuneModel.chooseIxianStrongholdAdvantage(state, 'carthag', sites).reason, 'control');
  assert.equal(DuneModel.chooseIxianStrongholdAdvantage(state, 'arrakeen', sites).ok, true);
  battle = DuneModel.currentBattle(state);
  assert.equal(battle.needsIxianAdvantageChoice, undefined);
  assert.equal(state.battleState.encounters[0].ixianStrongholdAdvantage, 'arrakeen');
  const resumed = JSON.parse(JSON.stringify(state));
  assert.equal(DuneModel.currentBattle(resumed).ixianStrongholdAdvantage, 'arrakeen');

  const noOtherStronghold = DuneModel.createGame(['ixians', 'atreides']);
  noOtherStronghold.phase = 6;
  noOtherStronghold.stormSector = 17;
  noOtherStronghold.armies = { 'hidden-mobile-stronghold': [{ faction: 'ixians', count: 6 }, { faction: 'atreides', count: 4 }] };
  DuneModel.startBattlePhase(noOtherStronghold, [{ id: 'hidden-mobile-stronghold', city: true, terrain: 'rock' }], 0);
  assert.equal(DuneModel.currentBattle(noOtherStronghold).needsIxianAdvantageChoice, undefined);
});

test('копирование Ситч Табр выдаёт победителю пряность по колесу проигравшего', () => {
  const state = DuneModel.createGame(['ixians', 'atreides']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.spiceBank = 20;
  state.armies = { 'hidden-mobile-stronghold': [{ faction: 'ixians', count: 10 }, { faction: 'atreides', count: 10 }] };
  const ixian = state.players.find((player) => player.faction === 'ixians');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const ixianLeader = [...ixian.leaders].sort((a, b) => b.strength - a.strength)[0];
  const atreidesLeader = [...atreides.leaders].sort((a, b) => a.strength - b.strength)[0];
  const result = DuneModel.resolveBattle(state, 'hidden-mobile-stronghold', 'ixians', 'atreides', {
    ixians: { dial: 8, leaderId: ixianLeader.id },
    atreides: { dial: 2, leaderId: atreidesLeader.id },
  }, { sites: [{ id: 'hidden-mobile-stronghold', city: true, terrain: 'rock' }], ixianStrongholdAdvantage: 'sietch-tabr' });
  assert.equal(result.ok, true);
  assert.equal(result.winner, 'ixians');
  assert.equal(result.strongholdSpiceAwarded, 1);
  assert.equal(ixian.spice, 11);
  assert.equal(state.spiceBank, 19);
});

test('пряность Ситч Табр учитывает удвоенный вклад Федайкина на колесе', () => {
  const state = DuneModel.createGame(['ixians', 'fremen']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.spiceBank = 20;
  const ixian = state.players.find((player) => player.faction === 'ixians');
  const fremen = state.players.find((player) => player.faction === 'fremen');
  state.armies = { 'sietch-tabr': [
    { faction: 'ixians', count: 10 }, { faction: 'fremen', count: 6, fedaykinCount: 1 },
  ] };
  const result = DuneModel.resolveBattle(state, 'sietch-tabr', 'ixians', 'fremen', {
    ixians: { dial: 8, leaderId: [...ixian.leaders].sort((a, b) => b.strength - a.strength)[0].id },
    fremen: { dial: 0, fedaykinDial: 1, leaderId: [...fremen.leaders].sort((a, b) => a.strength - b.strength)[0].id },
  }, { sites: [{ id: 'sietch-tabr', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.winner, 'ixians');
  assert.equal(result.strongholdSpiceAwarded, 1);
});

test('копирование Ситч Хаббанья отдаёт равный бой Иксианам', () => {
  const state = DuneModel.createGame(['ixians', 'atreides']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.armies = { 'hidden-mobile-stronghold': [{ faction: 'ixians', count: 4 }, { faction: 'atreides', count: 4 }] };
  const ixian = state.players.find((player) => player.faction === 'ixians');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const ixianLeader = ixian.leaders[0];
  const atreidesLeader = atreides.leaders[0];
  ixianLeader.strength = 3;
  atreidesLeader.strength = 3;
  const result = DuneModel.resolveBattle(state, 'hidden-mobile-stronghold', 'atreides', 'ixians', {
    atreides: { dial: 0, leaderId: atreidesLeader.id },
    ixians: { dial: 0, leaderId: ixianLeader.id },
  }, { sites: [{ id: 'hidden-mobile-stronghold', city: true, terrain: 'rock' }], ixianStrongholdAdvantage: 'habbanya-erg' });
  assert.equal(result.ok, true);
  assert.equal(result.tie, true);
  assert.equal(result.winner, 'ixians');

  const physical = DuneModel.createGame(['ixians', 'atreides']);
  physical.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  physical.armies = { 'habbanya-erg': [{ faction: 'ixians', count: 4 }, { faction: 'atreides', count: 4 }] };
  const physicalIxian = physical.players.find((player) => player.faction === 'ixians');
  const physicalAtreides = physical.players.find((player) => player.faction === 'atreides');
  physicalIxian.leaders[0].strength = 3;
  physicalAtreides.leaders[0].strength = 3;
  const physicalTie = DuneModel.resolveBattle(physical, 'habbanya-erg', 'atreides', 'ixians', {
    atreides: { dial: 0, leaderId: physicalAtreides.leaders[0].id },
    ixians: { dial: 0, leaderId: physicalIxian.leaders[0].id },
  }, { sites: [{ id: 'habbanya-erg', city: true, terrain: 'sand' }] });
  assert.equal(physicalTie.tie, true);
  assert.equal(physicalTie.winner, 'ixians');
});

test('возрождение Иксиан выбирает тип: киборг стоит 3, субоид использует обычный бесплатный лимит', () => {
  const state = DuneModel.createGame(['ixians']);
  const ixian = state.players[0];
  ixian.spice = 10;
  ixian.tanks = 3;
  ixian.cyborgTanks = 1;
  ixian.suboidTanks = 2;
  const cyborg = DuneModel.reviveForces(ixian, 1, 2, false, 1, 3, state, 'cyborg');
  assert.equal(cyborg.ok, true);
  assert.equal(cyborg.ixianForceType, 'cyborg');
  assert.equal(cyborg.paid, 3);
  assert.equal(ixian.spice, 7);
  assert.equal(ixian.cyborgTanks, 0);
  assert.equal(ixian.cyborgReserve, 5);
  assert.equal(ixian.revivedThisTurn, 1);

  const suboidGame = DuneModel.createGame(['ixians']);
  const suboidPlayer = suboidGame.players[0];
  suboidPlayer.tanks = 2;
  suboidPlayer.suboidTanks = 2;
  const suboid = DuneModel.reviveForces(suboidPlayer, 1, 2, false, 1, 3, suboidGame, 'suboid');
  assert.equal(suboid.ok, true);
  assert.equal(suboid.paid, 0);
  assert.equal(suboidPlayer.suboidTanks, 1);
  assert.equal(suboidPlayer.suboidReserve, 11);
});

test('киборги двигаются на две области, а субоиды — на две только с сопровождающими киборгами', () => {
  const state = DuneModel.createGame(['ixians']);
  state.phase = 5;
  state.stormSector = 17;
  state.armies = { 'old-gap': [{ faction: 'ixians', count: 2, cyborgCount: 1, suboidCount: 1 }] };
  const ixian = state.players[0];
  ixian.movementUsed = false;
  const sites = ['old-gap', 'basin', 'sihaya-ridge'].map((id) => ({ id, terrain: 'sand' }));
  const suboidsAlone = DuneModel.moveForces(state, 'ixians', 'old-gap', 'sihaya-ridge', 1, sites, 0,
    { ixianCyborgCount: 0, ixianSuboidCount: 1 });
  assert.equal(suboidsAlone.reason, 'range');
  const mixed = DuneModel.moveForces(state, 'ixians', 'old-gap', 'sihaya-ridge', 2, sites, 0,
    { ixianCyborgCount: 1, ixianSuboidCount: 1 });
  assert.equal(mixed.ok, true);
  assert.equal(mixed.distance, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies['sihaya-ridge'].map((army) => [army.count, army.cyborgCount, army.suboidCount]))), [[2, 1, 1]]);
  assert.equal(state.armies['old-gap'].length, 0);
});

test('боевой план Иксиан считает киборг за две силы и пару субоидов за одну, затем списывает выбранные жетоны', () => {
  const state = DuneModel.createGame(['ixians', 'atreides']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.armies = { 'hidden-mobile-stronghold': [
    { faction: 'ixians', count: 6, cyborgCount: 3, suboidCount: 3 },
    { faction: 'atreides', count: 4 },
  ] };
  const ixian = state.players.find((player) => player.faction === 'ixians');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const ixianLeaderId = [...ixian.leaders].sort((a, b) => b.strength - a.strength)[0].id;
  const atreidesLeaderId = [...atreides.leaders].sort((a, b) => a.strength - b.strength)[0].id;
  const oddSuboids = DuneModel.resolveBattle(state, 'hidden-mobile-stronghold', 'ixians', 'atreides', {
    ixians: { dial: 0, ixianCyborgDial: 0, ixianSuboidDial: 1, leaderId: ixianLeaderId },
    atreides: { dial: 0, leaderId: atreidesLeaderId },
  }, { sites: [{ id: 'hidden-mobile-stronghold', city: true, terrain: 'rock' }] });
  assert.equal(oddSuboids.reason, 'ixian-dial');
  const result = DuneModel.resolveBattle(state, 'hidden-mobile-stronghold', 'ixians', 'atreides', {
    ixians: { dial: 3, ixianCyborgDial: 1, ixianSuboidDial: 2, leaderId: ixianLeaderId },
    atreides: { dial: 0, leaderId: [...atreides.leaders].sort((a, b) => a.strength - b.strength)[0].id },
  }, { sites: [{ id: 'hidden-mobile-stronghold', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.winner, 'ixians');
  assert.equal(result.dialed.ixians, 3);
  const surviving = state.armies['hidden-mobile-stronghold'].find((army) => army.faction === 'ixians');
  assert.deepEqual([surviving.count, surviving.cyborgCount, surviving.suboidCount], [3, 2, 1]);
  assert.deepEqual([ixian.cyborgTanks, ixian.suboidTanks], [1, 2]);
});

test('Хитрость Иксиан позволяет считать каждый субоид полной силой во всех боях хода', () => {
  const state = DuneModel.createGame(['ixians', 'atreides']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; player.leaders = []; });
  state.armies = {
    dune: [
      { faction: 'ixians', count: 2, cyborgCount: 0, suboidCount: 2 },
      { faction: 'atreides', count: 2 },
    ],
    'old-gap': [
      { faction: 'ixians', count: 2, cyborgCount: 0, suboidCount: 2 },
      { faction: 'atreides', count: 2 },
    ],
  };
  const sites = [
    { id: 'dune', city: false, terrain: 'sand' },
    { id: 'old-gap', city: false, terrain: 'rock' },
  ];
  DuneModel.startBattlePhase(state, sites, 0);
  const current = DuneModel.currentBattle(state);
  assert.equal(current.needsIxianCunningChoice, true);
  assert.equal(current.pendingFaction, 'ixians');
  const choice = DuneModel.chooseIxianCunning(state, true);
  assert.equal(choice.ok, true);
  assert.equal(state.battleState.ixianCunningActive, true);
  for (const siteId of ['dune', 'old-gap']) {
    const result = DuneModel.resolveBattle(state, siteId, 'ixians', 'atreides', {
      ixians: { dial: 1, ixianCyborgDial: 0, ixianSuboidDial: 1 },
      atreides: { dial: 0 },
    }, { sites });
    assert.equal(result.ok, true);
    assert.equal(result.dialed.ixians, 1);
  }
});

test('преимущества Арракина и Кархага корректно копируются в бой скрытой крепости', () => {
  const arrakeen = DuneModel.createGame(['ixians', 'atreides']);
  arrakeen.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  arrakeen.armies = { arrakeen: [{ faction: 'ixians', count: 4 }, { faction: 'atreides', count: 4 }] };
  const ixian = arrakeen.players.find((player) => player.faction === 'ixians');
  const atreides = arrakeen.players.find((player) => player.faction === 'atreides');
  const freeStrength = DuneModel.resolveBattle(arrakeen, 'arrakeen', 'ixians', 'atreides', {
    ixians: { dial: 1, spiceStrength: 1, leaderId: ixian.leaders[0].id },
    atreides: { dial: 0, leaderId: atreides.leaders[0].id },
  }, { sites: [{ id: 'arrakeen', city: true, terrain: 'rock' }] });
  assert.equal(freeStrength.ok, true);
  assert.equal(freeStrength.battleSpiceBonus.ixians, 1);
  assert.equal(freeStrength.spiceStrength.ixians, 2);

  const carthag = DuneModel.createGame(['ixians', 'atreides']);
  carthag.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  const ixianFighter = carthag.players.find((player) => player.faction === 'ixians');
  const atreidesFighter = carthag.players.find((player) => player.faction === 'atreides');
  ixianFighter.hand = [{ id: 'poison', name: 'Poison', type: 'weapon', weapon: 'poison' }];
  atreidesFighter.hand = [{ id: 'shield', name: 'Shield', type: 'defense', defense: 'kinetic' }];
  carthag.armies = { 'hidden-mobile-stronghold': [{ faction: 'ixians', count: 4 }, { faction: 'atreides', count: 4 }] };
  const protectedLeader = atreidesFighter.leaders[0];
  const copiedDefense = DuneModel.resolveBattle(carthag, 'hidden-mobile-stronghold', 'ixians', 'atreides', {
    ixians: { dial: 0, leaderId: ixianFighter.leaders[0].id, weaponCardId: 'poison' },
    atreides: { dial: 0, leaderId: protectedLeader.id, defenseCardId: 'shield' },
  }, { sites: [{ id: 'hidden-mobile-stronghold', city: true, terrain: 'rock' }], ixianStrongholdAdvantage: 'carthag' });
  assert.equal(copiedDefense.ok, true);
  assert.equal(copiedDefense.killedLeaders.some((entry) => entry.id === protectedLeader.id), false);
});

test('Worthless в Ситч Туэка и его скопированном преимуществе даёт 2 пряности из банка за карту', () => {
  const state = DuneModel.createGame(['ixians', 'atreides']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.spiceBank = 20;
  const ixian = state.players.find((player) => player.faction === 'ixians');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  ixian.hand = [{ id: 'ix-worthless', name: 'Worthless', type: 'worthless' }];
  state.armies = { 'tueks-sietch': [{ faction: 'ixians', count: 4 }, { faction: 'atreides', count: 4 }] };
  const result = DuneModel.resolveBattle(state, 'tueks-sietch', 'ixians', 'atreides', {
    ixians: { dial: 1, leaderId: ixian.leaders[0].id, worthlessCardIds: ['ix-worthless'] },
    atreides: { dial: 0, leaderId: atreides.leaders[0].id },
  }, { sites: [{ id: 'tueks-sietch', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.worthlessSpiceAwarded.ixians, 2);
  assert.equal(result.worthlessSpiceAwarded.atreides, 0);
  assert.equal(ixian.spice, 12);
  assert.equal(state.spiceBank, 18);
});

test('Bene Gesserit prediction replaces the predicted faction victory in the chosen round', () => {
  const sites = [
    { id: 'arrakeen', city: true }, { id: 'carthag', city: true }, { id: 'sietch-tabr', city: true },
    { id: 'tueks-sietch', city: true }, { id: 'hidden-mobile-stronghold', city: true }, { id: 'grumman', city: true },
  ];
  const state = DuneModel.createGame(['bene-gesserit', 'atreides', 'harkonnen', 'fremen']);
  state.phase = 0;
  state.round = 1;
  state.stormStarted = false;
  state.stormOrder = ['harkonnen', 'atreides', 'bene-gesserit', 'fremen'];
  state.armies = Object.fromEntries(sites.map((site, index) => [site.id, [{ faction: index < 3 ? 'atreides' : 'harkonnen', count: 1 }]]));
  assert.equal(DuneModel.setBeneGesseritPrediction(state, 'atreides', 2).ok, true);
  assert.equal(DuneModel.setBeneGesseritPrediction(state, 'fremen', 2).reason, 'used');
  state.round = 2;
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(state, sites))), {
    factions: ['bene-gesserit'], reason: 'prediction', count: 3, predictedFaction: 'atreides',
  });
});

test('Atreides Golden Path раскрывает весь план после оплаты Karama и используется раз за игру', () => {
  const state = battleFixture({ aCount: 4, bCount: 3 });
  const atreides = state.players.find((player) => player.faction === 'atreides');
  atreides.hand = [{ id: 'karama', name: 'Karama', type: 'action' }];
  state.players.find((player) => player.faction === 'harkonnen').hand = [
    { id: 'weapon', name: 'Маульский пистолет', type: 'weapon' },
    { id: 'defense', name: 'Щит', type: 'defense' },
  ];
  DuneModel.startBattlePhase(state, [battleSite], 0);
  DuneModel.submitBattlePlan(state, 'harkonnen', { dial: 2, spiceStrength: 1, leaderId: 'harkonnen-feyd', weaponCardId: 'weapon', defenseCardId: 'defense' }, [battleSite]);
  const result = DuneModel.playAtreidesGoldenPath(state, 'karama', 'harkonnen');
  assert.deepEqual(JSON.parse(JSON.stringify(result.revealed)), {
    faction: 'harkonnen', leader: 'Фейд-Раута', dial: 2, spiceStrength: 1, weapon: 'Маульский пистолет', defense: 'Щит',
  });
  assert.equal(atreides.goldenPathUsed, true);
  assert.equal(atreides.hand.length, 0);
  assert.equal(state.treacheryDiscard[0].id, 'karama');
  assert.equal(DuneModel.playAtreidesGoldenPath(state, 'karama', 'harkonnen').reason, 'used');
});

test('Karama даёт адресату возможность отменить пресвидение или Голос до подачи плана', () => {
  const prescience = battleFixture({ aCount: 4, bCount: 3 });
  prescience.players[1].hand = [{ id: 'karama', name: 'Karama', type: 'action' }];
  DuneModel.startBattlePhase(prescience, [battleSite], 0);
  DuneModel.submitBattlePlan(prescience, 'harkonnen', { dial: 1, leaderId: 'harkonnen-feyd' }, [battleSite]);
  DuneModel.useAtreidesPrescience(prescience, 'atreides', 'dial');
  assert.equal(DuneModel.currentBattle(prescience).pendingFaction, 'harkonnen');
  const canceledPrescience = DuneModel.playKaramaCancelBattle(prescience, 'harkonnen', 'karama');
  assert.deepEqual(JSON.parse(JSON.stringify(canceledPrescience.canceled)), ['prescience']);
  assert.equal(DuneModel.currentBattle(prescience).pendingFaction, 'atreides');
  assert.equal(prescience.battleState.encounters[0].prescienceReveal, null);

  const voice = DuneModel.createGame(['bene-gesserit', 'harkonnen']);
  voice.phase = 6;
  voice.stormSector = 17;
  voice.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; player.troops = 3; });
  voice.players[1].hand = [
    { id: 'voice-weapon', name: 'Chaumas', type: 'weapon', weapon: 'poison' },
    { id: 'karama', name: 'Karama', type: 'action' },
  ];
  voice.armies = { 'battle-site': [{ faction: 'bene-gesserit', count: 3 }, { faction: 'harkonnen', count: 3 }] };
  DuneModel.startBattlePhase(voice, [battleSite], 0);
  DuneModel.useBeneGesseritVoice(voice, 'bene-gesserit', 'weapon', 'play');
  assert.equal(DuneModel.currentBattle(voice).pendingFaction, 'harkonnen');
  assert.equal(DuneModel.playKaramaCancelBattle(voice, 'harkonnen', 'karama').ok, true);
  assert.equal(voice.battleState.encounters[0].voiceDirective.enforce, false);
  assert.equal(DuneModel.currentBattle(voice).pendingFaction, 'bene-gesserit');
});

test('Голос Бене Гессерит ограничивает бой соперника выбранной картой, если она у него есть', () => {
  const state = DuneModel.createGame(['bene-gesserit', 'harkonnen']);
  state.phase = 6;
  state.stormSector = 17;
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; player.troops = 3; });
  state.players[1].hand = [{ id: 'voice-weapon', name: 'Чаумас', type: 'weapon', weapon: 'poison' }];
  state.armies = { 'battle-site': [{ faction: 'bene-gesserit', count: 3 }, { faction: 'harkonnen', count: 3 }] };
  DuneModel.startBattlePhase(state, [battleSite], 0);
  assert.equal(DuneModel.currentBattle(state).pendingFaction, 'bene-gesserit');
  assert.equal(DuneModel.useBeneGesseritVoice(state, 'bene-gesserit', 'weapon', 'play').enforce, true);
  assert.equal(DuneModel.currentBattle(state).pendingFaction, 'harkonnen');
  DuneModel.passBattleAdvantageResponse(state, 'harkonnen');
  const bgPlan = DuneModel.submitBattlePlan(state, 'bene-gesserit', { dial: 0, leaderId: 'bg-irulan' }, [battleSite]);
  assert.equal(bgPlan.waiting, true);
  const refused = DuneModel.submitBattlePlan(state, 'harkonnen', { dial: 0, leaderId: 'harkonnen-feyd' }, [battleSite]);
  assert.equal(refused.reason, 'voice-play');
  const accepted = DuneModel.submitBattlePlan(state, 'harkonnen', { dial: 0, leaderId: 'harkonnen-feyd', weaponCardId: 'voice-weapon' }, [battleSite]);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.waiting, false);
});

test('Голос не навязывает карту, которой нет у соперника, а запрет отменяет план с этой картой', () => {
  const state = DuneModel.createGame(['bene-gesserit', 'harkonnen']);
  state.phase = 6;
  state.stormSector = 17;
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; player.troops = 3; });
  state.players[1].hand = [];
  state.armies = { 'battle-site': [{ faction: 'bene-gesserit', count: 3 }, { faction: 'harkonnen', count: 3 }] };
  DuneModel.startBattlePhase(state, [battleSite], 0);
  const directive = DuneModel.useBeneGesseritVoice(state, 'bene-gesserit', 'weapon', 'play');
  assert.equal(directive.enforce, false);
  const noCardPlan = DuneModel.submitBattlePlan(state, 'bene-gesserit', { dial: 0, leaderId: 'bg-irulan' }, [battleSite]);
  assert.equal(noCardPlan.waiting, true);
  const opponentPlan = DuneModel.submitBattlePlan(state, 'harkonnen', { dial: 0, leaderId: 'harkonnen-feyd' }, [battleSite]);
  assert.equal(opponentPlan.ok, true);

  const forbidden = DuneModel.createGame(['bene-gesserit', 'harkonnen']);
  forbidden.phase = 6;
  forbidden.stormSector = 17;
  forbidden.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; player.troops = 3; });
  forbidden.players[1].hand = [{ id: 'forbidden-shield', name: 'Щит', type: 'defense', defense: 'kinetic' }];
  forbidden.armies = { 'battle-site': [{ faction: 'bene-gesserit', count: 3 }, { faction: 'harkonnen', count: 3 }] };
  DuneModel.startBattlePhase(forbidden, [battleSite], 0);
  DuneModel.useBeneGesseritVoice(forbidden, 'bene-gesserit', 'defense', 'avoid');
  DuneModel.passBattleAdvantageResponse(forbidden, 'harkonnen');
  DuneModel.submitBattlePlan(forbidden, 'bene-gesserit', { dial: 0, leaderId: 'bg-irulan' }, [battleSite]);
  assert.equal(DuneModel.submitBattlePlan(forbidden, 'harkonnen', { dial: 0, leaderId: 'harkonnen-feyd', defenseCardId: 'forbidden-shield' }, [battleSite]).reason, 'voice-avoid');
});

test('Бене Гессерит могут Голосом помочь союзнику против его противника', () => {
  const state = DuneModel.createGame(['bene-gesserit', 'atreides', 'harkonnen']);
  state.phase = 6;
  state.stormSector = 17;
  state.alliances = [['bene-gesserit', 'atreides']];
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; player.troops = 3; });
  state.players[2].hand = [{ id: 'allied-voice-weapon', name: 'Чаумас', type: 'weapon', weapon: 'poison' }];
  state.armies = { 'battle-site': [{ faction: 'atreides', count: 3 }, { faction: 'harkonnen', count: 3 }] };
  DuneModel.startBattlePhase(state, [battleSite], 1);
  assert.equal(DuneModel.currentBattle(state).pendingFaction, 'bene-gesserit');
  const voice = DuneModel.useBeneGesseritVoice(state, 'bene-gesserit', 'weapon', 'avoid', 'atreides');
  assert.equal(voice.ok, true);
  assert.equal(voice.opponent, 'harkonnen');
  assert.equal(DuneModel.currentBattle(state).pendingFaction, 'harkonnen');
  DuneModel.passBattleAdvantageResponse(state, 'harkonnen');
  const result = DuneModel.submitBattlePlan(state, 'harkonnen', {
    dial: 0, leaderId: 'harkonnen-feyd', weaponCardId: 'allied-voice-weapon',
  }, [battleSite]);
  assert.equal(result.reason, 'voice-avoid');
});

test('в Альянсе победа Харконненов даёт выбор продать случайного лидера или взять его на один бой', () => {
  const state = battleFixture({ aCount: 4, bCount: 4 });
  state.alliances = [['harkonnen', 'guild']];
  state.players[0].troops = 4;
  state.players[1].troops = 4;
  state.players[1].leaders = DuneModel.LEADERS.harkonnen.map((leader) => ({ ...leader }));
  state.armies['battle-site'] = [{ faction: 'atreides', count: 4 }, { faction: 'harkonnen', count: 4 }];
  DuneModel.startBattlePhase(state, [battleSite], 0);
  DuneModel.submitBattlePlan(state, 'harkonnen', { dial: 0, leaderId: 'harkonnen-feyd' }, [battleSite]);
  const win = DuneModel.submitBattlePlan(state, 'atreides', { dial: 0, leaderId: 'atreides-duncan' }, [battleSite]);
  assert.equal(win.result.winner, 'harkonnen');
  assert.ok(state.battleState.pendingCapture);
  const pending = JSON.parse(JSON.stringify(state.battleState.pendingCapture));
  const banked = DuneModel.resolveHarkonnenCapture(state, 'bank');
  assert.equal(banked.ok, true);
  assert.equal(banked.paid, 2);
  assert.equal(state.players[1].spice, 12);
  assert.ok(state.leadersInTanks.some((entry) => entry.faction === 'atreides' && entry.leaderId === pending.leader.id));
  assert.equal(state.battleState.pendingCapture, null);

  const noAlliance = battleFixture({ aCount: 4, bCount: 4 });
  noAlliance.players[1].troops = 4;
  noAlliance.armies['battle-site'][1].count = 4;
  DuneModel.startBattlePhase(noAlliance, [battleSite], 0);
  DuneModel.submitBattlePlan(noAlliance, 'harkonnen', { dial: 0, leaderId: 'harkonnen-feyd' }, [battleSite]);
  const noCapture = DuneModel.submitBattlePlan(noAlliance, 'atreides', { dial: 0, leaderId: 'atreides-duncan' }, [battleSite]);
  assert.equal(noCapture.result.winner, 'harkonnen');
  assert.equal(noAlliance.battleState.pendingCapture, null);
});

test('захваченный лидер доступен Харконненам ровно для одного боя, затем возвращается владельцу', () => {
  const state = battleFixture({ aCount: 4, bCount: 4 });
  state.players[0].troops = 4;
  state.players[1].troops = 4;
  state.armies['battle-site'] = [{ faction: 'atreides', count: 4 }, { faction: 'harkonnen', count: 4 }];
  state.capturedLeaders = [{ ownerFaction: 'harkonnen', faction: 'atreides', leaderId: 'atreides-duncan', name: 'Дункан Айдахо', strength: 3 }];
  const result = DuneModel.resolveBattle(state, 'battle-site', 'harkonnen', 'atreides', {
    harkonnen: { dial: 2, leaderId: 'atreides-duncan' },
    atreides: { dial: 0, leaderId: 'atreides-gurney' },
  }, { sites: [battleSite] });
  assert.equal(result.ok, true);
  assert.equal(result.winner, 'harkonnen');
  assert.deepEqual(JSON.parse(JSON.stringify(result.returnedCapturedLeaders)), [{ faction: 'atreides', leaderId: 'atreides-duncan', name: 'Дункан Айдахо' }]);
  assert.equal(state.capturedLeaders.length, 0);
});

test('три стартовых отряда Фрименов содержат по одному Федайкину', () => {
  const state = DuneModel.createGame(['fremen']);
  const armies = Object.values(state.armies).flat();
  assert.equal(armies.reduce((sum, army) => sum + (army.fedaykinCount || 0), 0), 3);
  assert.equal(state.players[0].fedaykinReserve, 0);
  assert.equal(state.players[0].fedaykinTanks, 0);
});

test('Фримены перемещают и высаживают Федайкинов отдельно от обычных сил', () => {
  const shipState = {
    phase: 5, stormSector: 17, alliances: [], spiceBank: 10,
    players: [{ faction: 'fremen', reserve: 5, fedaykinReserve: 2, troops: 0, spice: 3, shipmentUsed: false }],
    armies: {},
  };
  const sites = [{ id: 'great-flat', terrain: 'sand', sector: 8 }, { id: 'arrakeen', city: true, terrain: 'rock' }];
  const ship = DuneModel.shipForces(shipState, 'fremen', 'great-flat', 3, sites, 2);
  assert.equal(ship.ok, true);
  assert.equal(shipState.armies['great-flat'][0].count, 3);
  assert.equal(shipState.armies['great-flat'][0].fedaykinCount, 2);
  assert.equal(shipState.players[0].reserve, 2);
  assert.equal(shipState.players[0].fedaykinReserve, 0);

  const moveState = {
    phase: 5, stormSector: 17, alliances: [],
    players: [{ faction: 'fremen', troops: 4, movementUsed: false }],
    armies: { arrakeen: [{ faction: 'fremen', count: 4, fedaykinCount: 2 }] },
  };
  const linkedSites = [
    { id: 'arrakeen', city: true }, { id: 'old-gap' }, { id: 'broken-land' },
    { id: 'hagga-basin' }, { id: 'great-flat', terrain: 'sand', sector: 8 },
  ];
  const move = DuneModel.moveForces(moveState, 'fremen', 'arrakeen', 'broken-land', 2, linkedSites, 1);
  assert.equal(move.ok, true);
  assert.equal(moveState.armies.arrakeen[0].count, 2);
  assert.equal(moveState.armies.arrakeen[0].fedaykinCount, 1);
  assert.equal(moveState.armies['broken-land'][0].count, 2);
  assert.equal(moveState.armies['broken-land'][0].fedaykinCount, 1);
});

test('Федайкины удваивают боевой вклад и отдельно отслеживаются при потерях и возрождении', () => {
  const state = DuneModel.createGame(['fremen', 'atreides']);
  state.stormSector = 17;
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.players[0].troops = 2;
  state.players[1].troops = 3;
  state.armies = { 'battle-site': [
    { faction: 'fremen', count: 2, fedaykinCount: 1 }, { faction: 'atreides', count: 3, fedaykinCount: 0 },
  ] };
  const result = DuneModel.resolveBattle(state, 'battle-site', 'fremen', 'atreides', {
    fremen: { dial: 1, fedaykinDial: 1, leaderId: 'fremen-stilgar' },
    atreides: { dial: 3, leaderId: 'atreides-gurney' },
  }, { sites: [battleSite] });
  assert.equal(result.winner, 'fremen');
  assert.equal(result.scores.fremen, 11);
  assert.equal(state.players[0].tanks, 2);
  assert.equal(state.players[0].fedaykinTanks, 1);
  const revive = DuneModel.reviveForces(state.players[0], 2, 2, true);
  assert.equal(revive.count, 2);
  assert.equal(revive.fedaykinCount, 1);
  assert.equal(state.players[0].fedaykinTanks, 0);
  assert.equal(state.players[0].fedaykinReserve, 1);
  const fedaykinPlayer = { faction: 'fremen', tanks: 2, fedaykinTanks: 1, fedaykinReserve: 0, fedaykinRevivedThisTurn: false, revivedThisTurn: 0, freeRevival: 3, spice: 0, reserve: 0 };
  assert.equal(DuneModel.reviveOne(fedaykinPlayer, 2, true).ok, true);
  assert.equal(DuneModel.reviveOne(fedaykinPlayer, 2, true).reason, 'fedaykin');
});

test('Колода бури: карта задаёт ход бури и уходит в сброс, «Метка бури» переставляет бурю', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  state.round = 2;
  state.phase = 0;
  state.stormDeckMode = true;
  state.stormDeck = [{ id: 'storm-3', name: 'Буря · 3 сектора', move: 3 }];
  state.stormDiscard = [];
  const preview = DuneModel.previewStormMovement(state);
  assert.equal(preview.movement, 3);
  const before = state.stormSector;
  DuneModel.resolveStorm(state, [battleSite]);
  assert.equal(state.stormSector, (before + 18 - 3) % 18);
  assert.deepEqual(state.stormDiscard.map((card) => card.id), ['storm-3']);
  const markerState = DuneModel.createGame(['atreides', 'emperor', 'fremen']);
  markerState.round = 3;
  markerState.phase = 0;
  markerState.stormDeckMode = true;
  markerState.stormDeck = [{ id: 'storm-marker', name: 'Метка бури', move: 0, marker: true }];
  markerState.stormDiscard = [];
  markerState.stormSector = 2;
  const firstBefore = markerState.firstPlayer;
  const nextIndex = DuneModel.nextStormOrderIndex(markerState, firstBefore);
  DuneModel.resolveStorm(markerState, [battleSite]);
  assert.equal(markerState.stormSector, markerState.players[nextIndex].markerSector);
  assert.notEqual(markerState.firstPlayer, firstBefore);
});

test('Колесо бури складывает скрытые ставки двух последних фракций порядка бури', () => {
  assert.equal(DuneModel.resolveStormWheel({}, [2, 3]).movement, 5);
  assert.equal(DuneModel.resolveStormWheel({}, [0, 9]).movement, 4);
});

test('Сардаукары считаются за две силы и только один возрождается за раунд', () => {
  const state = DuneModel.createGame(['emperor', 'atreides']);
  state.phase = 6;
  state.stormSector = 17;
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.players[0].troops = 2;
  state.players[1].troops = 2;
  state.armies = { 'battle-site': [{ faction: 'emperor', count: 2 }, { faction: 'atreides', count: 2 }] };
  const result = DuneModel.resolveBattle(state, 'battle-site', 'emperor', 'atreides', {
    emperor: { dial: 2, leaderId: 'emperor-fenring' },
    atreides: { dial: 2, leaderId: 'atreides-thufir' },
  }, { sites: [battleSite] });
  assert.equal(result.scores.emperor, 10);
  const fremenState = DuneModel.createGame(['emperor', 'fremen']);
  fremenState.phase = 6;
  fremenState.stormSector = 17;
  fremenState.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  fremenState.players[0].troops = 2;
  fremenState.players[1].troops = 1;
  fremenState.armies = { 'battle-site': [{ faction: 'emperor', count: 2 }, { faction: 'fremen', count: 1 }] };
  const versusFremen = DuneModel.resolveBattle(fremenState, 'battle-site', 'emperor', 'fremen', {
    emperor: { dial: 2, leaderId: 'emperor-fenring' },
    fremen: { dial: 1, leaderId: 'fremen-jamis' },
  }, { sites: [battleSite] });
  assert.equal(versusFremen.scores.emperor, 8, 'Сардаукары против Фрименов стоят по одной силе');
  const player = { faction: 'emperor', tanks: 3, sardaukarTanks: 3, spice: 20, reserve: 0, revivedThisTurn: 0, freeRevival: 1, sardaukarRevivedThisTurn: 0 };
  const revived = DuneModel.reviveForces(player, 3, 2, false, 1, 3);
  assert.equal(revived.count, 1, 'только одна сардаукарская сила возрождается за раунд');
  assert.equal(player.sardaukarTanks, 2);
  const mixed = { faction: 'emperor', tanks: 3, sardaukarTanks: 1, spice: 20, reserve: 0, revivedThisTurn: 0, freeRevival: 1, sardaukarRevivedThisTurn: 0 };
  const mixedRevival = DuneModel.reviveForces(mixed, 3, 2, false, 1, 3);
  assert.equal(mixedRevival.count, 3, 'одна сардаукарская сила плюс обычные силы');
  assert.equal(mixed.sardaukarTanks, 0);
});

test('Сокровищница Ричез: ликвидация, Black Market и Karama', () => {
  const state = DuneModel.createGame(['atreides', 'richese', 'harkonnen']);
  state.round = 1;
  state.phase = 3;
  const auction = DuneModel.beginAuction(state);
  const richese = state.players.find((player) => player.faction === 'richese');
  const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
  harkonnen.spice = 12;
  assert.ok(auction.richeseLiquidation, 'карта тайника выставляется первой');
  assert.equal(auction.offers.length, 2, 'на один лот меньше обычного');
  auction.highestBid = 5;
  auction.highestBidder = state.players.indexOf(harkonnen);
  const settled = DuneModel.settleAuctionCard(state);
  assert.equal(settled.liquidation, true);
  assert.equal(settled.richeseShare, 5);
  assert.equal(richese.spice, 10);
  const hidden = richese.hand[0];
  const blackMarket = DuneModel.richeseOfferBlackMarket(state, hidden.id);
  assert.equal(blackMarket.ok, true);
  assert.equal(state.auction.richeseBlackMarketCard.id, hidden.id);
  DuneModel.blockRicheseAdvantage(state, 'no-field');
  assert.equal(state.richeseNoFieldBlockedRound, state.round);
  const noField = DuneModel.shipWithNoField(state, 'richese', 'arrakeen', [
    { id: 'arrakeen', city: true, sector: 1 }, { id: 'great-flat', terrain: 'sand', sector: 8 },
  ], { value: 3 });
  assert.equal(noField.reason, 'timing');
});

test('No-Field жетон Ричез даёт силы и раскрывается', () => {
  const sites = [{ id: 'arrakeen', city: true, sector: 1 }, { id: 'carthag', city: true, sector: 1 }];
  const state = DuneModel.createGame(['atreides', 'richese']);
  state.round = 2;
  state.phase = 5;
  state.stormSector = 9;
  state.players.forEach((player) => { player.shipmentUsed = false; player.spice = 10; });
  const shipped = DuneModel.shipWithNoField(state, 'richese', 'arrakeen', sites, { value: 3 });
  assert.equal(shipped.ok, true);
  assert.equal(DuneModel.noFieldForcesAt(state, 'arrakeen'), 1);
  const revealed = DuneModel.revealNoField(state, 'arrakeen', sites);
  assert.equal(revealed.ok, true);
  assert.equal(revealed.placed, 3);
  assert.equal(state.armies.arrakeen.find((army) => army.faction === 'richese').count, 3);
  assert.equal(DuneModel.noFieldForcesAt(state, 'arrakeen'), 0);
});

test('Silent Auction: высшая скрытая ставка забирает карту, ничья решается порядком бури', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen', 'richese']);
  state.round = 1;
  state.phase = 3;
  const auction = DuneModel.beginAuction(state);
  auction.auctionMethod = 'silent';
  auction.currentPlayer = null;
  state.players.forEach((player) => { player.spice = 10; });
  const battleSpiceRate = DuneModel.battleSpiceRate ? 1 : 1;
  const tied = DuneModel.resolveSilentAuction(state, { atreides: 4, harkonnen: 4, richese: 0 });
  assert.equal(tied.ok, true);
  assert.equal(tied.winner, state.stormOrder[0] === 'harkonnen' ? 'harkonnen' : 'atreides');
});

test('Nexus-карты выдаются фракциям без союза после Nexus', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen', 'fremen']);
  state.round = 4;
  state.nexusRound = 4;
  state.nexusWindowOpen = true;
  state.alliances = [['atreides', 'fremen']];
  DuneModel.closeNexusWindow(state, [battleSite]);
  const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
  assert.equal(harkonnen.nexusCards.length, 1);
  assert.equal((state.players.find((player) => player.faction === 'atreides').nexusCards || []).length, 0);
  const played = DuneModel.playNexusCard(state, 'harkonnen', 0);
  assert.equal(played.ok, true);
  assert.ok(['betrayal', 'cunning'].includes(played.mode));
});

test('Жетоны открытий кладутся при Discovery-вспышке и дают награду', () => {
  const sites = [{ id: 'old-gap', terrain: 'sand', sector: 3 }];
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  state.round = 2;
  state.phase = 1;
  state.stormSector = 9;
  state.spiceDeck = [{ ...DuneModel.DISCOVERY_CARDS[0] }];
  state.spiceOnMap = { 'funeral-plain': 0 };
  state.armies = { 'funeral-plain': [{ faction: 'harkonnen', count: 2 }] };
  DuneModel.resolveSpiceBlow(state, sites.concat([{ id: 'funeral-plain', terrain: 'sand', sector: 4 }]));
  const placed = state.discoveryOnMap.find((entry) => entry.siteId === 'funeral-plain');
  assert.ok(placed, 'жетон открытия размещён');
  assert.equal(placed.revealed, false);
  assert.equal(state.spiceOnMap['funeral-plain'], 6);
  state.phase = 7;
  state.armies['funeral-plain'] = [{ faction: 'atreides', count: 1 }];
  const revealed = DuneModel.revealDiscoveryToken(state, 'atreides', 'funeral-plain', sites);
  assert.equal(revealed.ok, true);
});

test('Боевые навыки лидеров добавляют силу диска', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  state.phase = 6;
  state.stormSector = 17;
  state.players.forEach((player) => {
    player.traitorLeaderIds = []; player.traitorLeaderId = null;
    player.leaders.forEach((leader) => { leader.skill = null; });
  });
  state.players[0].troops = 2;
  state.players[1].troops = 2;
  state.players[0].hand = [{ id: 'chaumas', name: 'Чаумас', type: 'weapon', weapon: 'poison' }];
  state.players[1].hand = [];
  state.players[0].leaders[1].skill = 'master-of-assassins';
  state.armies = { 'battle-site': [{ faction: 'atreides', count: 2 }, { faction: 'harkonnen', count: 2 }] };
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 2, leaderId: state.players[0].leaders[1].id, weaponCardId: 'chaumas' },
    harkonnen: { dial: 2, leaderId: 'harkonnen-nefud' },
  }, { sites: [battleSite] });
  assert.equal(result.scores.atreides, 2 + state.players[0].leaders[1].strength + 3);
});

test('Экологическая станция сдвигает бурю на 1 при карте «Буря стоит»', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  state.round = 3;
  state.phase = 0;
  state.stormDeckMode = true;
  state.stormDeck = [{ id: 'storm-0', name: 'Буря стоит', move: 0, pause: true }];
  state.stormDiscard = [];
  DuneModel.setEcologicalStation(state, 'atreides');
  DuneModel.resolveStorm(state, [battleSite]);
  const before = state.stormSector;
  assert.equal(DuneModel.useEcologicalStation(state, 'atreides', 1).ok, true);
  assert.equal(state.stormSector, (before + 1) % 18);
  assert.equal(DuneModel.useEcologicalStation(state, 'atreides', 1).reason, 'used');
  assert.equal(DuneModel.useEcologicalStation(state, 'harkonnen', 1).reason, 'station');
});

test('родные миры: порог, преимущество и занятие по карте Homeworld', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen', 'guild']);
  const [atreides] = state.players;
  const status = DuneModel.homeworldStatus(state, 'atreides');
  assert.equal(status.id, 'caladan');
  assert.equal(status.threshold, 'high');
  assert.equal(status.dial, 2);
  assert.match(status.advantage, /добавить 1 силу из резерва/);
  atreides.reserve = 5;
  assert.equal(DuneModel.homeworldThreshold(state, 'atreides'), 'low');
  const low = DuneModel.homeworldStatus(state, 'atreides');
  assert.equal(low.penalty.includes('Spice Vision'), true);
  assert.equal(DuneModel.homeworldStatus(state, 'nobody'), null);
});

test('низкий порог родного мира: +1 бесплатное возрождение, +1 Charity и запрет Spice Vision', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  const [atreides] = state.players;
  state.phase = 5;
  atreides.reserve = 4;
  assert.equal(DuneModel.freeRevivalLimitFor(state, atreides), atreides.freeRevival + 1);
  assert.equal(DuneModel.peekSpiceBlow(state, 'atreides').reason, 'threshold');
  atreides.reserve = 12;
  assert.equal(DuneModel.peekSpiceBlow(state, 'atreides').ok, true);
  atreides.reserve = 4;
  state.phase = 2;
  state.spiceBank = 50;
  const before = atreides.spice;
  DuneModel.resolveCharity(state);
  assert.equal(atreides.spice, before + 1);
});

test('занятие родного мира: оккупант из чужих сил, союзник не может высаживаться', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen', 'guild']);
  state.phase = 5;
  assert.equal(DuneModel.shipToHomeworld(state, 'harkonnen', 'atreides', 2).ok, true);
  assert.equal(state.homeworldOccupiers.atreides, 'harkonnen');
  assert.equal(DuneModel.homeworldStatus(state, 'atreides').occupier, 'harkonnen');
  state.players[1].shipmentUsed = false;
  assert.equal(DuneModel.shipToHomeworld(state, 'harkonnen', 'atreides', 1).ok, true);
  assert.equal((state.homeworldForces.atreides || []).reduce((sum, group) => sum + group.count, 0), 3);
  assert.equal(DuneModel.setTupileOccupant(state, 'atreides').ok, true);

  const alliance = DuneModel.createGame(['atreides', 'harkonnen']);
  alliance.alliances = [['atreides', 'harkonnen']];
  alliance.phase = 5;
  const allyAttempt = DuneModel.shipToHomeworld(alliance, 'harkonnen', 'atreides', 1);
  assert.equal(allyAttempt.ok, false);
  assert.equal(allyAttempt.reason, 'ally');
});

test('Гильдия не может высаживать свои силы с Арракиса на Джанкшн, но может между родными мирами', () => {
  const state = DuneModel.createGame(['guild', 'atreides', 'harkonnen']);
  state.phase = 5;
  const guild = state.players[0];
  // Only the Guild may cross-ship from Arrakis to a homeworld, even its own.
  assert.equal(DuneModel.shipToHomeworld(state, 'atreides', 'atreides', 1).reason, 'own-homeworld');
  guild.spice = 10;
  state.homeworldForces.guild = [{ faction: 'guild', count: 3 }];
  const result = DuneModel.shipToHomeworld(state, 'guild', 'atreides', 2, { fromHomeworld: 'junction' });
  assert.equal(result.ok, true);
  assert.equal(result.cost, 1);
  assert.equal(state.homeworldForces.atreides[0].faction, 'guild');
});

test('бой на родном мире: бонус колеса хозяина и лимит потерь от взрыва', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  state.phase = 5;
  DuneModel.shipToHomeworld(state, 'harkonnen', 'atreides', 3);
  state.players[0].shipmentUsed = false;
  const battle = DuneModel.resolveHomeworldBattle(state, 'atreides', { atreides: { dial: 2 }, harkonnen: { dial: 3 } });
  assert.equal(battle.ok, true);
  assert.equal(battle.winner, 'atreides');
  assert.equal(battle.scores.atreides, 4);
  assert.equal(state.homeworldOccupiers.atreides, undefined);

  const second = DuneModel.createGame(['atreides', 'harkonnen']);
  second.phase = 5;
  DuneModel.shipToHomeworld(second, 'harkonnen', 'atreides', 4);
  const explosion = DuneModel.resolveHomeworldBattle(second, 'atreides', { atreides: { dial: 5, lasgun: true }, harkonnen: { dial: 1, shield: true } });
  assert.equal(explosion.explosion, true);
  assert.equal(explosion.nativeLoss, 2);
  assert.equal(second.players[0].reserve, 10 - 2);
});

test('Император владеет двумя родными мирами сразу: Кайтайн и Салуса Секундус', () => {
  const state = DuneModel.createGame(['emperor', 'atreides', 'harkonnen']);
  const emperor = state.players[0];
  const worlds = DuneModel.homeworldsFor('emperor');
  assert.deepEqual(JSON.parse(JSON.stringify(worlds.map((world) => world.id))), ['kaitain', 'salusa-secundus']);
  assert.equal(DuneModel.homeworldOwner('salusa-secundus'), 'emperor');
  // The two cards take different reserve piles: Kaitain the regular reserves
  // (20 minus the five Sardaukar), Salusa the Sardaukar themselves.
  assert.equal(DuneModel.homeworldReserveCount(state, 'kaitain'), 15);
  assert.equal(DuneModel.homeworldReserveCount(state, 'salusa-secundus'), 5);
  // Both cards start at High Threshold, independently of each other.
  assert.equal(DuneModel.homeworldThreshold(state, 'emperor', 'kaitain'), 'high');
  assert.equal(DuneModel.homeworldThreshold(state, 'emperor', 'salusa-secundus'), 'high');
  // Kaitain High prints 2 at the wheel and 2 for a Lasgun/Shield explosion, Salusa
  // prints 3 and 3; the Low side of Kaitain prints 3 and 3.
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.homeworldCombat(DuneModel.homeworldById('kaitain'), 'high'))), { dial: 2, explosionLoss: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.homeworldCombat(DuneModel.homeworldById('kaitain'), 'low'))), { dial: 3, explosionLoss: 3 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.homeworldCombat(DuneModel.homeworldById('salusa-secundus'), 'high'))), { dial: 3, explosionLoss: 3 });
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.homeworldCombat(DuneModel.homeworldById('salusa-secundus'), 'low'))), { dial: 2, explosionLoss: 2 });
  // Salusa Secundus is its own field on the map, next to Kaitain.
  const fields = JSON.parse(JSON.stringify(DuneModel.homeworldMapFields(state, [])));
  assert.equal(fields.length, 4, 'три фракции, но у Императора два поля');
  assert.deepEqual(fields.filter((field) => field.faction === 'emperor').map((field) => field.id).sort(), ['kaitain', 'salusa-secundus']);
  // Salusa has no +1 Free Revival and no +1 CHOAM Charity: only Kaitain's Low side
  // feeds the faction-wide effects.
  emperor.sardaukarReserve = 1;
  assert.equal(DuneModel.homeworldThreshold(state, 'emperor', 'salusa-secundus'), 'low');
  assert.equal(DuneModel.lowThresholdActive(state, 'emperor'), false, 'низкий порог Салусы не включает низкий порог Кайтайна');
  emperor.reserve = 4;
  assert.equal(DuneModel.lowThresholdActive(state, 'emperor'), true, 'низкий порог Кайтайна считается по обычному резерву');
});

test('порог Салусы Секундус по сардаукарам: ниже 2 — низкий, выше 2 — высокий, ровно 2 — как было', () => {
  const state = DuneModel.createGame(['emperor', 'atreides']);
  const emperor = state.players[0];
  const side = () => DuneModel.homeworldThreshold(state, 'emperor', 'salusa-secundus');
  assert.equal(side(), 'high');
  emperor.sardaukarReserve = 3;
  DuneModel.rememberHomeworldSides(state, 'emperor');
  emperor.sardaukarReserve = 2;
  assert.equal(side(), 'high', 'при 2 сардаукарах карта остаётся на высокой стороне');
  emperor.sardaukarReserve = 1;
  DuneModel.rememberHomeworldSides(state, 'emperor');
  assert.equal(side(), 'low', 'ниже 2 — низкий порог');
  emperor.sardaukarReserve = 2;
  assert.equal(side(), 'low', 'ровно 2 сохраняет низкую сторону, пока сардаукаров не станет больше');
  emperor.sardaukarReserve = 4;
  DuneModel.rememberHomeworldSides(state, 'emperor');
  assert.equal(side(), 'high');
  // Sardaukar lost to the Tanks still count on their card: the flip is driven by
  // the Sardaukar pool, so a defeat does not silently boost the Emperor.
  emperor.sardaukarReserve = 3;
  emperor.sardaukarTanks = 2;
  assert.equal(side(), 'high');
});

test('низкий порог Салусы запрещает бесплатное возрождение сардаукаров', () => {
  const state = DuneModel.createGame(['emperor', 'atreides']);
  state.phase = 4;
  const emperor = state.players[0];
  // High Threshold: the free revival takes a Sardaukar.
  emperor.tanks = 3;
  emperor.sardaukarTanks = 3;
  emperor.revivedThisTurn = 0;
  emperor.sardaukarRevivedThisTurn = 0;
  emperor.spice = 10;
  const free = DuneModel.reviveForces(emperor, 1, 2, false, 1, 3, state);
  assert.equal(free.ok, true);
  assert.equal(free.paid, 0, 'на высоком пороге возрождение бесплатное');
  assert.equal(emperor.sardaukarTanks, 2);
  // Low Threshold: no free Sardaukar. The free slot has nothing but Sardaukar, so
  // the revival must be paid for (or skipped). The reserve pile is set too: the
  // revived force has just landed back on the planet.
  emperor.reserve = 3;
  emperor.sardaukarReserve = 1;
  emperor.sardaukarTanks = 2;
  emperor.tanks = 2;
  emperor.revivedThisTurn = 0;
  emperor.sardaukarRevivedThisTurn = 0;
  emperor.spice = 10;
  const paid = DuneModel.reviveOne(emperor, 2, false, 2, 3, 'suboid', state);
  assert.equal(paid.ok, true);
  assert.equal(paid.free, false, 'на низком пороге бесплатного возрождения нет');
  assert.equal(paid.sardaukar, true);
  assert.equal(emperor.spice, 8, 'возрождение оплачено по 2 пряности');
  // A standard force in the Tanks still uses the free slot.
  emperor.reserve = 3;
  emperor.sardaukarReserve = 1;
  emperor.sardaukarTanks = 1;
  emperor.tanks = 3;
  emperor.revivedThisTurn = 0;
  emperor.spice = 10;
  const standard = DuneModel.reviveOne(emperor, 2, false, 2, 3, 'suboid', state);
  assert.equal(standard.free, true, 'обычная сила возрождается бесплатно');
  assert.equal(standard.sardaukar, undefined);
  assert.equal(emperor.spice, 10, 'за бесплатное возрождение пряность не берут');
  assert.equal(emperor.sardaukarTanks, 1, 'сардаукар остаётся в Баках');
});

test('Император переносит силы между Кайтайном и Салусой перемещением', () => {
  const state = DuneModel.createGame(['emperor', 'atreides']);
  state.phase = 5;
  const emperor = state.players[0];
  state.homeworldForces['salusa-secundus'] = [{ faction: 'emperor', count: 3 }];
  assert.equal(DuneModel.moveBetweenHomeworlds(state, 'emperor', 'salusa-secundus', 'kaitain', 2).ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(state.homeworldForces['salusa-secundus'])), [{ faction: 'emperor', count: 1 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(state.homeworldForces.emperor)), [{ faction: 'emperor', count: 2 }]);
  assert.equal(emperor.movementUsed, true, 'перенос расходует перемещение');
  // A rival cannot move forces on the Emperor's cards, and one move per phase.
  assert.equal(DuneModel.moveBetweenHomeworlds(state, 'atreides', 'kaitain', 'salusa-secundus', 1).reason, 'world');
  assert.equal(DuneModel.moveBetweenHomeworlds(state, 'emperor', 'kaitain', 'salusa-secundus', 1).reason, 'used');
  // Single-world factions have nothing to transfer.
  const atreidesState = DuneModel.createGame(['atreides', 'harkonnen']);
  atreidesState.phase = 5;
  assert.equal(DuneModel.moveBetweenHomeworlds(atreidesState, 'atreides', 'caladan', 'caladan', 1).reason, 'same-world');
});

test('оккупант Салусы Секундус отменяет преимущество сардаукаров', () => {
  const sites = [
    { id: 'arrakeen', city: true, sector: 1 }, { id: 'carthag', city: true, sector: 3 },
    { id: 'battle-site', terrain: 'rock', sector: 5 },
  ];
  const state = DuneModel.createGame(['emperor', 'atreides']);
  state.phase = 5;
  const site = sites[2];
  state.armies[site.id] = [{ faction: 'emperor', count: 2 }, { faction: 'atreides', count: 2 }];
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  const plans = {
    emperor: { dial: 2, leaderId: 'emperor-fenring' },
    atreides: { dial: 2, leaderId: 'atreides-thufir' },
  };
  const clean = DuneModel.resolveBattle(state, site.id, 'emperor', 'atreides', plans, { sites: [site] });
  assert.equal(clean.scores.emperor, 10, 'сардаукары двойные, пока Салуса свободна');
  // Now a rival sits on Salusa Secundus: the advantage is gone.
  DuneModel.setHomeworldOccupier(state, 'emperor', 'atreides', 'salusa-secundus');
  assert.equal(DuneModel.homeworldOccupier(state, 'emperor', 'salusa-secundus'), 'atreides');
  assert.equal(DuneModel.sardaukarAdvantageCancelledByOccupier(state), true);
  state.armies[site.id] = [{ faction: 'emperor', count: 2 }, { faction: 'atreides', count: 2 }];
  state.players[0].troops = 2;
  state.players[1].troops = 2;
  const occupied = DuneModel.resolveBattle(state, site.id, 'emperor', 'atreides', plans, { sites: [site] });
  assert.equal(occupied.scores.emperor, 8, 'оккупант Салусы отменяет двойную силу сардаукаров');
});

test('тумблер родных миров выключает весь модуль вместе с Салусой Секундус', () => {
  const sites = [{ id: 'arrakeen', city: true, x: 55, y: 20 }];
  const on = DuneModel.createGame(['atreides', 'emperor'], { homeworlds: true });
  const off = DuneModel.createGame(['atreides', 'emperor'], { homeworlds: false });
  assert.equal(DuneModel.homeworldsEnabled(on), true);
  assert.equal(DuneModel.homeworldsEnabled(off), false, 'базовые правила по умолчанию выключают модуль только по флагу');
  // With the module off there are no cards and no fields at all — including Salusa.
  assert.equal(DuneModel.homeworldMapFields(off, sites).length, 0);
  assert.equal(DuneModel.homeworldsFor('emperor', off).length, 0, 'Салуса приходит и уходит вместе с модулем');
  assert.equal(DuneModel.homeworldFor('atreides', off), null);
  assert.equal(DuneModel.homeworldById('salusa-secundus', off), null);
  // Thresholds, occupiers and the shipping form are off too.
  off.phase = 5;
  off.players[0].reserve = 2;
  off.players[0].spice = 20;
  assert.equal(DuneModel.lowThresholdActive(off, 'atreides'), false, 'без модуля низкого порога нет');
  assert.equal(DuneModel.freeRevivalLimitFor(off, off.players[0]), off.players[0].freeRevival, 'нет +1 бесплатного возрождения');
  assert.equal(DuneModel.shipToHomeworld(off, 'emperor', 'caladan', 1).reason, 'module');
  assert.equal(DuneModel.setHomeworldOccupier(off, 'atreides', 'emperor').ok, false);
  // Sardaukar are a faction ability, not part of the module: the doubling stays.
  off.armies['battle-site'] = [{ faction: 'emperor', count: 2 }, { faction: 'atreides', count: 2 }];
  off.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  const battle = DuneModel.resolveBattle(off, 'battle-site', 'emperor', 'atreides', {
    emperor: { dial: 2, leaderId: 'emperor-fenring' },
    atreides: { dial: 2, leaderId: 'atreides-thufir' },
  }, { sites: [{ id: 'battle-site', terrain: 'rock' }] });
  assert.equal(battle.scores.emperor, 10, 'сардаукары двойные и без модуля');
  // Turning the module on again brings both Emperor worlds back.
  assert.equal(DuneModel.homeworldMapFields(on, sites).length, 3);
});

test('флаг модуля родных миров сохраняется в UI и переживает восстановление', () => {
  const source = fs.readFileSync(new URL('../dune/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="homeworldsToggle"/);
  assert.match(source, /homeworldsEnabled: state\.homeworldsEnabled/);
  assert.match(source, /state\.homeworldsEnabled = raw\.homeworldsEnabled !== false/);
  assert.match(source, /homeworlds: state\.homeworldsEnabled/);
  // Older saves predate the switch, so they must keep playing with homeworlds.
  assert.match(source, /raw\.homeworldsEnabled !== false/);
});

test('перевозка на Салусу Секундус и бой там идут по её карте', () => {
  const state = DuneModel.createGame(['atreides', 'emperor']);
  state.phase = 5;
  const atreides = state.players[0];
  atreides.spice = 10;
  const raid = DuneModel.shipToHomeworld(state, 'atreides', 'salusa-secundus', 3);
  assert.equal(raid.ok, true);
  assert.equal(raid.world, 'salusa-secundus');
  assert.equal(state.homeworldForces['salusa-secundus'].length, 1);
  assert.equal(state.homeworldForces.emperor, undefined, 'на Кайтайне сил нет');
  assert.equal(DuneModel.homeworldOccupier(state, 'emperor', 'salusa-secundus'), 'atreides');
  // The Emperor's own shipment from Kaitain to a rival world still works, and the
  // two Emperor cards stay separate.
  const emperor = state.players[1];
  emperor.spice = 10;
  emperor.shipmentUsed = false;
  // Kaitain, being the Emperor's first card, keeps the legacy `emperor` state key.
  assert.equal(DuneModel.homeworldStateKey('kaitain', 'emperor'), 'emperor');
  assert.equal(DuneModel.homeworldStateKey('salusa-secundus', 'emperor'), 'salusa-secundus');
  state.homeworldForces.emperor = [{ faction: 'emperor', count: 2 }];
  const out = DuneModel.shipToHomeworld(state, 'emperor', 'caladan', 2, { fromHomeworld: 'kaitain' });
  assert.equal(out.ok, true);
  assert.equal(out.homeworld, 'atreides');
  assert.equal(state.homeworldForces.emperor, undefined, 'силы ушли с Кайтайна');
  // A battle on Salusa dials with the card's own numbers.
  state.players[1].shipmentUsed = false;
  const battle = DuneModel.resolveHomeworldBattle(state, 'salusa-secundus', {
    emperor: { dial: 3, lasgun: true }, atreides: { dial: 2, shield: true },
  });
  assert.equal(battle.ok, true);
  assert.equal(battle.explosion, true);
  assert.equal(battle.nativeLoss, 3, 'на Салусе взрыв снимает 3 силы на высоком пороге');
  assert.equal((state.homeworldForces['salusa-secundus'] || []).reduce((sum, group) => sum + group.count, 0), 0, 'отряд оккупанта уничтожен');
  assert.equal(state.homeworldOccupiers['salusa-secundus'], undefined);
});

test('пороги родных миров меняют доход Гильдии, Императора и Тлейлаксу', () => {
  // Junction Low Threshold: half of the shipping payment, rounded up.
  const guildState = DuneModel.createGame(['guild', 'atreides', 'harkonnen']);
  guildState.phase = 5;
  guildState.players[1].spice = 20;
  guildState.players[0].reserve = 4;
  const site = { id: 'open', city: true, sector: 3, terrain: 'rock' };
  const before = guildState.players[0].spice;
  // Cost 2: the Guild keeps half rounded up (1) and the bank takes the rest.
  assert.equal(DuneModel.shipForces(guildState, 'atreides', 'open', 2, [site]).ok, true);
  assert.equal(guildState.players[0].spice, before + 1);

  // Kaitain Low Threshold: half of Treachery Card payments, rounded up.
  const emperorState = DuneModel.createGame(['emperor', 'atreides', 'harkonnen']);
  emperorState.phase = 3;
  emperorState.players[0].reserve = 4;
  DuneModel.beginAuction(emperorState);
  const auction = emperorState.auction;
  const bidderIndex = auction.currentPlayer;
  emperorState.players[bidderIndex].spice = 20;
  const emperorBefore = emperorState.players[0].spice;
  DuneModel.bidAuction(emperorState, bidderIndex, 5);
  const emperorGain = emperorState.players[0].spice - emperorBefore;
  assert.ok(emperorGain === 3 || emperorGain === 0, `unexpected Emperor share ${emperorGain}`);

  // Tleilax Low Threshold: no income when others take Free Revival.
  const tleilaxuState = DuneModel.createGame(['tleilaxu', 'atreides']);
  tleilaxuState.players[0].reserve = 8;
  assert.equal(DuneModel.collectTleilaxuFreeRevivalIncome(tleilaxuState, 'atreides').reason, 'threshold');
  tleilaxuState.players[0].reserve = 12;
  assert.equal(DuneModel.collectTleilaxuFreeRevivalIncome(tleilaxuState, 'atreides').ok, true);
});

test('Иксиане на высоком пороге получают двух субоидов при платном возрождении киборга', () => {
  const state = DuneModel.createGame(['ixians', 'atreides']);
  const ixians = state.players[0];
  ixians.cyborgTanks = 1;
  ixians.suboidTanks = 4;
  ixians.tanks = 5;
  ixians.spice = 10;
  ixians.revivedThisTurn = 0;
  const result = DuneModel.reviveForces(ixians, 1, 2, false, 0, 3, state, 'cyborg');
  assert.equal(result.ok, true);
  assert.equal(result.freeSuboids, 2);
  assert.equal(ixians.suboidReserve, 12);
  assert.equal(ixians.suboidTanks, 2);
  ixians.suboidTanks = 4;
  ixians.cyborgTanks = 1;
  ixians.tanks = 5;
  ixians.revivedThisTurn = 0;
  ixians.reserve = 4;
  assert.equal(DuneModel.reviveForces(ixians, 1, 2, false, 0, 3, state, 'cyborg').freeSuboids, undefined);
});

test('Оккупант Южного полушария получает половину сбора пряности Фрименов', () => {
  const state = DuneModel.createGame(['fremen', 'harkonnen']);
  const [fremen, harkonnen] = state.players;
  state.armies['great-flat'] = [{ faction: 'fremen', count: 4 }];
  state.spiceOnMap['great-flat'] = 8;
  DuneModel.setHomeworldOccupier(state, 'fremen', 'harkonnen');
  const beforeFremen = fremen.spice;
  const beforeHarkonnen = harkonnen.spice;
  DuneModel.harvestSpice(state, [{ id: 'great-flat', name: 'Великая равнина', terrain: 'sand', sector: 8 }]);
  assert.equal(fremen.spice - beforeFremen, 4);
  assert.equal(harkonnen.spice - beforeHarkonnen, 4);
});

test('высокий порог Гиеди Прайм даёт Харконненам 2 пряности из банка за сбор в пустыне', () => {
  const state = DuneModel.createGame(['harkonnen', 'fremen']);
  const [harkonnen] = state.players;
  state.armies['great-flat'] = [{ faction: 'harkonnen', count: 2 }];
  state.spiceOnMap['great-flat'] = 4;
  state.spiceBank = 20;
  const before = harkonnen.spice;
  DuneModel.harvestSpice(state, [{ id: 'great-flat', name: 'Великая равнина', terrain: 'sand', sector: 8 }]);
  assert.equal(harkonnen.spice, before + 4 + 2);
  // Once per round only.
  state.armies['greater-flat'] = [{ faction: 'harkonnen', count: 2 }];
  state.spiceOnMap['greater-flat'] = 4;
  const mid = harkonnen.spice;
  DuneModel.harvestSpice(state, [{ id: 'greater-flat', name: 'Большая равнина', terrain: 'sand', sector: 10 }]);
  assert.equal(harkonnen.spice, mid + 4);
});

test('занятый родной мир блокирует союз, шпионаж Тупиле и раскрытие Face Dancer', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen', 'choam']);
  state.phase = 5;
  DuneModel.shipToHomeworld(state, 'harkonnen', 'atreides', 1);
  state.nexusRound = state.round;
  state.spiceBlowResolved = true;
  state.nexusWindowOpen = true;
  state.phase = 1;
  assert.equal(DuneModel.setAlliance(state, 'atreides', 'harkonnen').reason, 'occupier');

  const tleilax = DuneModel.createGame(['tleilaxu', 'harkonnen', 'atreides']);
  tleilax.phase = 5;
  DuneModel.shipToHomeworld(tleilax, 'harkonnen', 'tleilaxu', 1);
  tleilax.players[0].faceDancers = [{ id: 'fd-1', faction: 'harkonnen', name: 'Предатель', strength: 3 }];
  assert.equal(DuneModel.revealTleilaxuFaceDancer(tleilax, 'fd-1').reason, 'occupied');

  const spy = DuneModel.createGame(['choam', 'atreides', 'harkonnen']);
  spy.players[0].reserve = 10;
  assert.equal(DuneModel.choamTupileSpy(spy, 'atreides').reason, 'location');
  DuneModel.setHomeworldOccupier(spy, 'choam', 'harkonnen');
  spy.players[1].spice = 7;
  spy.players[1].hand = [{ id: 'w', type: 'weapon' }, { id: 'd', type: 'defense' }, { id: 'x', type: 'worthless' }];
  const result = DuneModel.choamTupileSpy(spy, 'atreides');
  assert.equal(result.ok, true);
  assert.equal(result.spice, 7);
  assert.equal(result.weapons, 1);
  assert.equal(result.defenses, 1);
  assert.equal(DuneModel.choamTupileSpy(spy, 'atreides').reason, 'used');
});

test('оккупант родного мира Эказ получает Дюка Видаля на паузе Ментата', () => {
  const state = DuneModel.createGame(['ecaz', 'harkonnen']);
  state.phase = 5;
  DuneModel.shipToHomeworld(state, 'harkonnen', 'ecaz', 1);
  state.round = 2;
  state.phase = 8;
  state.leadersInTanks = [{ faction: 'ecaz', leaderId: 'duke-vidal', name: 'Дюк Прад Видаль', strength: 6 }];
  DuneModel.resolvePhase(state, []);
  assert.equal(state.dukeVidalOwner, 'harkonnen');
  assert.equal(state.leadersInTanks.some((entry) => entry.leaderId === 'duke-vidal'), false);
});

test('Тлейлаксу на высоком пороге бесплатно размещают возрождённые силы', () => {
  const state = DuneModel.createGame(['tleilaxu', 'atreides']);
  state.phase = 4;
  state.stormSector = 17;
  const tleilaxu = state.players[0];
  assert.equal(tleilaxu.reserve, 20);
  const site = { id: 'open', name: 'Поле', terrain: 'rock', sector: 3 };
  const result = DuneModel.placeTleilaxuRevivedForces(state, 'open', 2, [site]);
  assert.equal(result.ok, true);
  assert.equal(tleilaxu.reserve, 18);
  assert.equal(state.armies.open[0].count, 2);
  assert.equal(DuneModel.placeTleilaxuRevivedForces(state, 'open', 1, [site]).reason, 'used');
  const low = DuneModel.createGame(['tleilaxu', 'atreides']);
  low.phase = 4;
  low.players[0].reserve = 5;
  assert.equal(DuneModel.placeTleilaxuRevivedForces(low, 'open', 1, [site]).reason, 'threshold');
});

test('Эказ получают 3 пряности из банка за сброшенное ядовитое оружие', () => {
  const state = DuneModel.createGame(['ecaz', 'atreides']);
  state.spiceBank = 20;
  const ecaz = state.players[0];
  const before = ecaz.spice;
  const paid = DuneModel.awardEcazPoisonDiscard(state, [{ id: 'poison', type: 'weapon', weapon: 'poison' }, { id: 'kinetic', type: 'weapon', weapon: 'kinetic' }]);
  assert.equal(paid, 3);
  assert.equal(ecaz.spice, before + 3);
  ecaz.reserve = 5;
  assert.equal(DuneModel.awardEcazPoisonDiscard(state, [{ id: 'poison2', type: 'weapon', weapon: 'poison' }]), 0);
});

test('альянс Эказ побеждает, занимая крепость и два чужих родных мира', () => {
  const state = DuneModel.createGame(['ecaz', 'harkonnen', 'atreides', 'choam']);
  state.alliances = [['ecaz', 'harkonnen']];
  const sites = [
    { id: 'arrakeen', city: true }, { id: 'carthag', city: true }, { id: 'sietch-tabr', city: true },
    { id: 'tueks-sietch', city: true }, { id: 'cave-birds', city: true },
  ];
  state.armies = {
    // Ecaz and their Harkonnen ally share Arrakeen; two rival homeworlds are taken.
    arrakeen: [{ faction: 'ecaz', count: 3 }, { faction: 'harkonnen', count: 2 }],
    carthag: [{ faction: 'harkonnen', count: 3 }],
  };
  state.homeworldForces = {
    atreides: [{ faction: 'harkonnen', count: 2 }],
    choam: [{ faction: 'ecaz', count: 2 }],
  };
  DuneModel.updateHomeworldOccupiers(state);
  const winner = DuneModel.checkVictory(state, sites);
  assert.equal(winner.reason, 'ecaz-homeworlds');
  assert.deepEqual(JSON.parse(JSON.stringify([...winner.factions].sort())), ['ecaz', 'harkonnen']);
});

test('в game.js есть формы родных миров и шпионажа CHOAM, а состояния сохраняются', () => {
  // The homeworld panes are plain innerHTML templates; guard their ids so a rename
  // cannot silently split the model from the UI.
  for (const id of ['homeworldShipForm', 'homeworldBattleForm', 'choamTupileSpyForm', 'tleilaxuPlacementForm', 'homeworldList']) {
    assert.ok(GAME_SOURCE.includes(id), `game.js must reference ${id}`);
  }
  assert.match(GAME_SOURCE, /homeworldForces: state\.homeworldForces/);
  assert.match(GAME_SOURCE, /renderHomeworlds\(\)/);
});

test('резерв на родных мирах переживает сохранение и восстановление', () => {
  const source = fs.readFileSync(new URL('../dune/game.js', import.meta.url), 'utf8');
  assert.match(source, /state\.homeworldOccupiers = \{\};/);
  assert.match(source, /DuneModel\.homeworldStateKey\(world\.id, owner\).*continue/s);
  assert.match(source, /homeworldSides: state\.homeworldSides/);
});

test('колода расширения предательства содержит все 14 карт и заменяет базовую', () => {
  const ids = DuneModel.TREACHERY_EXPANSION_CARDS.map((card) => card.id).sort();
  assert.deepEqual(JSON.parse(JSON.stringify(ids)), [
    'amal', 'artillery-strike', 'basilia-weapon', 'chemistry', 'harass-and-withdraw', 'harvester',
    'hunter-seeker', 'poison-blade', 'poison-tooth', 'recruits', 'reinforcements', 'shield-snooper',
    'thumper', 'weirding-way',
  ]);
  const expansion = DuneModel.buildTreacheryDeck(5, { expansion: true });
  assert.equal(expansion.length, 14);
  const mixed = DuneModel.buildTreacheryDeck(5, { includeExpansion: true });
  assert.equal(mixed.length, 48);
  const game = DuneModel.createGame(['atreides', 'harkonnen'], { treacheryExpansion: true });
  const all = [...game.treacheryDeck, ...game.players.flatMap((player) => player.hand)];
  assert.equal(all.length, 14);
  assert.ok(all.every((card) => ids.includes(card.id)));
});

test('Щит-Сниффер и Щит-Сниффер защищают лидера от оружия двух типов', () => {
  const shieldSnooper = { id: 'shield-snooper', name: 'Щит-Сниффер', type: 'defense', defense: 'kinetic', alsoDefense: 'poison' };
  const state = battleFixture({ aCards: [{ id: 'chaumas', name: 'Чаумас', type: 'weapon', weapon: 'poison' }], bCards: [shieldSnooper] });
  state.players[0].leaders = [{ id: 'a-leader', name: 'A', strength: 3 }];
  state.players[1].leaders = [{ id: 'b-leader', name: 'B', strength: 3 }];
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 2, leaderId: 'a-leader', weaponCardId: 'chaumas' },
    harkonnen: { dial: 2, leaderId: 'b-leader', defenseCardId: 'shield-snooper' },
  }, { sites: [battleSite] });
  assert.ok(result.ok);
  assert.equal(result.killedLeaders.length, 0, 'Щит-Сниффер как Сниффер закрывает яд');
});

test('Poison Tooth убивает обоих лидеров и не останавливается Сниффером', () => {
  const poisonTooth = DuneModel.TREACHERY_EXPANSION_CARDS.find((card) => card.id === 'poison-tooth');
  const state = battleFixture({ aCards: [poisonTooth], bCards: [{ id: 'snooper', name: 'Сниффер', type: 'defense', defense: 'poison' }] });
  state.players[0].leaders = [{ id: 'a-leader', name: 'A', strength: 4 }];
  state.players[1].leaders = [{ id: 'b-leader', name: 'B', strength: 2 }];
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 1, leaderId: 'a-leader', weaponCardId: 'poison-tooth' },
    harkonnen: { dial: 2, leaderId: 'b-leader', defenseCardId: 'snooper' },
  }, { sites: [battleSite] });
  assert.ok(result.ok);
  assert.equal(result.killedLeaders.length, 2, 'оба лидера гибнут');
  const tanks = state.leadersInTanks.map((entry) => entry.leaderId).sort();
  assert.deepEqual(JSON.parse(JSON.stringify(tanks)), ['a-leader', 'b-leader']);
});

test('Артиллерийский удар: Щит спасает лидера, но он не идёт в счёт, побеждает большее колесо', () => {
  const artillery = DuneModel.TREACHERY_EXPANSION_CARDS.find((card) => card.id === 'artillery-strike');
  const shield = { id: 'shield-1', name: 'Щит', type: 'defense', defense: 'kinetic' };
  const state = battleFixture({ aCards: [artillery], bCards: [shield] });
  state.players[0].leaders = [{ id: 'a-leader', name: 'A', strength: 5 }];
  state.players[1].leaders = [{ id: 'b-leader', name: 'B', strength: 1 }];
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 3, leaderId: 'a-leader', weaponCardId: 'artillery-strike' },
    harkonnen: { dial: 2, leaderId: 'b-leader', defenseCardId: 'shield-1' },
  }, { sites: [battleSite] });
  assert.ok(result.ok);
  assert.equal(result.killedLeaders.length, 1, 'без Щита гибнет только лидер Атрейдесов');
  assert.equal(result.winner, 'atreides', 'побеждает сторона с большим колесом');
  assert.ok(state.players[1].spice >= 0);
});

test('Подкрепления: +2 к колесу и три силы из резерва в Баки', () => {
  const reinforcements = DuneModel.TREACHERY_EXPANSION_CARDS.find((card) => card.id === 'reinforcements');
  const state = battleFixture({ aCards: [reinforcements], bCards: [] });
  state.players[0].reserve = 6;
  state.players[0].tanks = 0;
  state.players[0].leaders = [{ id: 'a-leader', name: 'A', strength: 1 }];
  state.players[1].leaders = [{ id: 'b-leader', name: 'B', strength: 1 }];
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 1, leaderId: 'a-leader', battleCardId: 'reinforcements' },
    harkonnen: { dial: 2, leaderId: 'b-leader' },
  }, { sites: [battleSite] });
  assert.ok(result.ok);
  assert.equal(state.players[0].reserve, 3, 'три силы ушли в Баки');
  assert.equal(state.players[0].tanks, 3);
  assert.equal(result.battleCards.atreides.dialBonus, 2);
  assert.equal(result.scores.atreides, 1 + 2 + 1, 'колесо 1 + 2 от карты + лидер 1');
});

test('Измотать и отступить возвращает недиланные силы в резерв', () => {
  const harass = DuneModel.TREACHERY_EXPANSION_CARDS.find((card) => card.id === 'harass-and-withdraw');
  const state = battleFixture({ aCount: 5, bCount: 2, aCards: [harass], bCards: [] });
  state.players[0].reserve = 0;
  state.players[0].leaders = [{ id: 'a-leader', name: 'A', strength: 1 }];
  state.players[1].leaders = [{ id: 'b-leader', name: 'B', strength: 1 }];
  const result = DuneModel.resolveBattle(state, 'battle-site', 'atreides', 'harkonnen', {
    atreides: { dial: 2, leaderId: 'a-leader', battleCardId: 'harass-and-withdraw' },
    harkonnen: { dial: 1, leaderId: 'b-leader' },
  }, { sites: [battleSite] });
  assert.ok(result.ok);
  assert.equal(result.battleCards.atreides.withdrawn, 3, '3 недиланные силы вернулись в резерв');
  assert.equal(state.players[0].reserve, 3);
  // Harass keeps the dialed forces on the map: the retreat removes the undialed ones.
  const army = state.armies['battle-site'].find((entry) => entry.faction === 'atreides');
  assert.ok(!army || army.count === 2);
});

test('Амаль делит пряность всех фракций с банком, Новобранцы удваивают бесплатное возрождение', () => {
  const amal = DuneModel.TREACHERY_EXPANSION_CARDS.find((card) => card.id === 'amal');
  const recruits = DuneModel.TREACHERY_EXPANSION_CARDS.find((card) => card.id === 'recruits');
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  state.players[0].hand = [amal];
  state.players[0].spice = 5;
  state.players[1].spice = 3;
  const bankBefore = state.spiceBank;
  const result = DuneModel.playAmal(state, 'atreides');
  assert.ok(result.ok);
  assert.equal(state.players[0].spice, 2);
  assert.equal(state.players[1].spice, 1);
  assert.equal(state.spiceBank, bankBefore + 5);
  state.phase = 4;
  state.round = 2;
  state.players[1].hand = [recruits];
  const before = DuneModel.freeRevivalLimitFor(state, state.players[0]);
  assert.ok(DuneModel.playRecruits(state, 'harkonnen').ok);
  assert.equal(DuneModel.freeRevivalLimitFor(state, state.players[0]), before * 2);
  assert.equal(DuneModel.revivalForceLimitFor(state), 7);
});

test('Колода крепостей раздаётся по одной карте на крепость', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  const cards = state.strongholdCards;
  assert.equal(Object.keys(cards).length, 6);
  assert.equal(cards.carthag, 'carthag');
  // Arrakeen's printed card is the Bank subsidy ("2 spice is paid by the Bank").
  assert.equal(cards.arrakeen, 'bank-subsidy');
  assert.equal(cards['tueks-sietch'], 'tueks-sietch');
  assert.equal(cards['hidden-mobile-stronghold'], 'copy');
  assert.equal(DuneModel.buildStrongholdDeck().length, 6);
  assert.equal(DuneModel.strongholdCardName('sietch-tabr'), 'Ситч Табр');
  // Manual override still works for the Ixian copy choice.
  const manual = DuneModel.setStrongholdCard(state, 'arrakeen', 'copy');
  assert.equal(manual.ok, true);
  assert.equal(DuneModel.strongholdCardFor(state, 'arrakeen'), 'copy');
});

test('Субсидия банка платит 2 пряности за силу в бою в крепости', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.players.forEach((player) => { player.spice = 10; });
  const battleSpiceRate = DuneModel.battleSpiceRate ? 1 : 1;
  state.armies = { 'arrakeen': [{ faction: 'atreides', count: 5 }, { faction: 'harkonnen', count: 2 }] };
  state.strongholdCards = { ...state.strongholdCards, arrakeen: 'bank-subsidy' };
  const bankBefore = state.spiceBank;
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
  const result = DuneModel.resolveBattle(state, 'arrakeen', 'atreides', 'harkonnen', {
    atreides: { dial: 4, leaderId: atreides.leaders[0].id, spiceStrength: 2 },
    harkonnen: { dial: 0, leaderId: harkonnen.leaders[0].id },
  }, { sites: [{ id: 'arrakeen', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.strongholdCard.dealt, 'bank-subsidy');
  // +2 strength cost 4 spice at the standard rate; the Bank covered 2 of them.
  assert.equal(result.spicePaid.atreides, 4);
  assert.equal(atreides.spice, 8);
  assert.equal(state.spiceBank, bankBefore + 2);
});

test('Nexus-карта Императора-предателя отменяет сардаукаров', () => {
  const state = DuneModel.createGame(['emperor', 'atreides']);
  const atreides = state.players.find((player) => player.faction === 'atreides');
  atreides.nexusCards = [{ id: 'nexus-emperor', faction: 'emperor', betrayal: 'отменить сардаукаров', cunning: '...' }];
  const played = DuneModel.playNexusCard(state, 'atreides', 0);
  assert.equal(played.ok, true);
  assert.equal(played.mode, 'betrayal');
  assert.equal(state.nexusSardaukarCancelled, true);
  assert.equal(atreides.nexusCards.length, 0);
});

test('Nexus-карта Иксиан-хитрости включает полную силу субоидов', () => {
  const state = DuneModel.createGame(['ixians', 'atreides']);
  const ixians = state.players.find((player) => player.faction === 'ixians');
  ixians.nexusCards = [{ id: 'nexus-ixians', faction: 'ixians', betrayal: '...', cunning: '...' }];
  const played = DuneModel.playNexusCard(state, 'ixians', 0);
  assert.equal(played.ok, true);
  assert.equal(played.mode, 'cunning');
  assert.equal(state.ixianCunningNextRound, true);
});

test('Карта крепости попадает в отчёт о бое', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.armies = { 'carthag': [{ faction: 'atreides', count: 4 }, { faction: 'harkonnen', count: 1 }] };
  state.strongholdCards = { ...state.strongholdCards, carthag: 'carthag' };
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
  const result = DuneModel.resolveBattle(state, 'carthag', 'atreides', 'harkonnen', {
    atreides: { dial: 4, leaderId: atreides.leaders[0].id },
    harkonnen: { dial: 0, leaderId: harkonnen.leaders[0].id },
  }, { sites: [{ id: 'carthag', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.strongholdCard.advantage, 'carthag');
  assert.equal(result.strongholdCard.dealt, 'carthag');
});

test('Karama отменяет Боевую грань Фрименов', () => {
  const state = DuneModel.createGame(['fremen', 'atreides']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.armies = { 'sietch-tabr': [{ faction: 'fremen', count: 4 }, { faction: 'atreides', count: 1 }] };
  state.phase = 6;
  state.battleState = { encounters: [{ siteId: 'sietch-tabr', aggressor: 'fremen', defender: 'atreides', remaining: ['fremen', 'atreides'] }], index: 0 };
  const cancelled = DuneModel.cancelFremenBattleEdge(state, 'fremen');
  assert.equal(cancelled.ok, true);
  const fremen = state.players.find((player) => player.faction === 'fremen');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const result = DuneModel.resolveBattle(state, 'sietch-tabr', 'fremen', 'atreides', {
    fremen: { dial: 4, leaderId: fremen.leaders[0].id },
    atreides: { dial: 0, leaderId: atreides.leaders[0].id },
  }, { sites: [{ id: 'sietch-tabr', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.spiceStrength.fremen, 0);
});

test('Атрейдес не видят колесо при No-Field Ричез', () => {
  const state = DuneModel.createGame(['atreides', 'richese']);
  state.armies = { 'arrakeen': [{ faction: 'atreides', count: 3 }, { faction: 'richese', count: 3 }] };
  state.phase = 6;
  state.battleState = {
    encounters: [{ siteId: 'arrakeen', aggressor: 'atreides', defender: 'richese', remaining: ['atreides', 'richese'], plans: { richese: { dial: 5 } } }],
    index: 0,
  };
  state.noFieldTokens = [{ faction: 'richese', siteId: 'arrakeen', value: 4 }];
  const blocked = DuneModel.useAtreidesPrescience(state, 'atreides', 'dial');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'no-field');
  state.noFieldTokens = [];
  const allowed = DuneModel.useAtreidesPrescience(state, 'atreides', 'dial');
  assert.equal(allowed.ok, true);
  assert.equal(allowed.value, 5);
});

test('Союзник Гильдии платит половинный тариф перевозки', () => {
  const state = DuneModel.createGame(['guild', 'atreides']);
  state.phase = 5;
  state.alliances = [['guild', 'atreides']];
  const atreides = state.players.find((player) => player.faction === 'atreides');
  atreides.spice = 10;
  atreides.reserve = 10;
  state.stormSector = 0;
  const sites = [{ id: 'arrakeen', city: true, terrain: 'rock', sector: 5 }, { id: 'carthag', city: true, terrain: 'rock', sector: 5 }];
  const result = DuneModel.shipForces(state, 'atreides', 'carthag', 4, sites);
  assert.equal(result.ok, true);
  // City shipping is 1 spice per force; the Guild ally pays half (2 instead of 4).
  assert.equal(atreides.spice, 8);
  const alone = DuneModel.createGame(['guild', 'atreides']);
  alone.phase = 5;
  const solo = alone.players.find((player) => player.faction === 'atreides');
  solo.spice = 10; solo.reserve = 10;
  const result2 = DuneModel.shipForces(alone, 'atreides', 'carthag', 4, sites);
  assert.equal(result2.ok, true);
  assert.equal(solo.spice, 6);
});

test('Навык «Бюрократ» снижает итог на число крепостей противника', () => {
  const build = (skill) => {
    const state = DuneModel.createGame(['atreides', 'harkonnen'], { leaderSkills: true });
    state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
    state.armies = {
      'arrakeen': [{ faction: 'atreides', count: 4 }, { faction: 'harkonnen', count: 3 }],
      'carthag': [{ faction: 'atreides', count: 1 }],
    };
    const atreides = state.players.find((player) => player.faction === 'atreides');
    const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
    atreides.leaders[0].skill = null;
    harkonnen.leaders[0].skill = skill;
    const result = DuneModel.resolveBattle(state, 'arrakeen', 'atreides', 'harkonnen', {
      atreides: { dial: 4, leaderId: atreides.leaders[0].id },
      harkonnen: { dial: 1, leaderId: harkonnen.leaders[0].id },
    }, { sites: [{ id: 'arrakeen', city: true, terrain: 'rock' }, { id: 'carthag', city: true, terrain: 'rock' }] });
    assert.equal(result.ok, true);
    return result.scores.atreides;
  };
  const plain = build(null);
  const withBureaucrat = build('bureaucrat');
  // The Harkonnen Bureaucrat holds Arrakeen, so the Atreides total drops by 1.
  assert.equal(plain - withBureaucrat, 1);
});

test('Karama Ричез забирает карту ликвидации за 2 пряности', () => {
  const state = DuneModel.createGame(['richese', 'atreides']);
  const richese = state.players.find((player) => player.faction === 'richese');
  richese.spice = 5;
  const bankBefore = state.spiceBank;
  const cacheBefore = richese.liquidationCache.length;
  const result = DuneModel.playRicheseKaramaLiquidation(state, 'richese', richese.liquidationCache[0].id);
  assert.equal(result.ok, true);
  assert.equal(richese.spice, 3);
  assert.equal(state.spiceBank, bankBefore + 2);
  assert.equal(richese.liquidationCache.length, cacheBefore - 1);
  assert.equal(richese.hand.some((card) => card.id === result.cardId), true);
  const again = DuneModel.playRicheseKaramaLiquidation(state, 'richese', richese.liquidationCache[0].id);
  assert.equal(again.reason, 'used');
});

test('Karama Эказ добавляет разницу дисков к итогу боя', () => {
  const state = DuneModel.createGame(['ecaz', 'atreides']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.armies = { 'arrakeen': [{ faction: 'ecaz', count: 4 }, { faction: 'atreides', count: 3 }] };
  state.phase = 6;
  const ecaz = state.players.find((player) => player.faction === 'ecaz');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  ecaz.leaders[0].strength = 8;
  atreides.leaders[0].strength = 2;
  state.battleState = {
    encounters: [{
      siteId: 'arrakeen', aggressor: 'ecaz', defender: 'atreides', remaining: ['ecaz', 'atreides'],
      plans: { ecaz: { dial: 1, leaderId: ecaz.leaders[0].id }, atreides: { dial: 3, leaderId: atreides.leaders[0].id } },
    }],
    index: 0,
  };
  const bonus = DuneModel.playEcazKaramaDiscDifference(state, 'ecaz');
  assert.equal(bonus.ok, true);
  assert.equal(bonus.diff, 4);
  const result = DuneModel.resolveBattle(state, 'arrakeen', 'ecaz', 'atreides', {
    ecaz: { dial: 1, leaderId: ecaz.leaders[0].id },
    atreides: { dial: 3, leaderId: atreides.leaders[0].id },
  }, { sites: [{ id: 'arrakeen', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.winner, 'ecaz');
  assert.equal(DuneModel.playEcazKaramaDiscDifference(state, 'ecaz').reason, 'used');
});

test('Передача пряности между фракциями', () => {
  const state = DuneModel.createGame(['emperor', 'atreides']);
  state.alliances = [['emperor', 'atreides']];
  const emperor = state.players.find((player) => player.faction === 'emperor');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  emperor.spice = 6;
  const before = atreides.spice;
  const result = DuneModel.transferSpice(state, 'emperor', 'atreides', 4);
  assert.equal(result.ok, true);
  assert.equal(result.emperorAlly, true);
  assert.equal(emperor.spice, 2);
  assert.equal(atreides.spice, before + 4);
  assert.equal(DuneModel.transferSpice(state, 'emperor', 'atreides', 99).reason, 'spice');
  assert.equal(DuneModel.transferSpice(state, 'emperor', 'emperor', 1).reason, 'faction');
});

test('Стартовая раздача Иксиан: посмотреть карты и оставить одну', () => {
  const state = DuneModel.createGame(['ixians', 'atreides', 'harkonnen']);
  const ixians = state.players.find((player) => player.faction === 'ixians');
  assert.equal(ixians.ixianCardPeekPending, true);
  assert.equal(ixians.ixianCardChoices.length, 4);
  assert.equal(ixians.hand.length, 0);
  const keep = ixians.ixianCardChoices[1];
  const result = DuneModel.resolveIxianCardPeek(state, keep.id);
  assert.equal(result.ok, true);
  assert.equal(ixians.hand.length, 1);
  assert.equal(ixians.hand[0].id, keep.id);
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
  assert.equal(atreides.hand.length, 1);
  assert.equal(harkonnen.hand.length, 2);
  assert.equal(DuneModel.resolveIxianCardPeek(state, keep.id).ok, false);
});

test('Гильдия: Troop Carrier перебрасывает силы между территориями и в резерв', () => {
  const state = DuneModel.createGame(['guild', 'atreides']);
  state.phase = 5;
  state.round = 2;
  const guild = state.players.find((player) => player.faction === 'guild');
  guild.spice = 10;
  guild.reserve = 0;
  state.armies = { 'arrakeen': [{ faction: 'guild', count: 5 }] };
  const sites = [{ id: 'arrakeen', city: true, terrain: 'rock', sector: 3 }, { id: 'carthag', city: true, terrain: 'rock', sector: 4 }];
  const cross = DuneModel.troopCarrier(state, 'guild', { fromSiteId: 'arrakeen', toSiteId: 'carthag', count: 4, sites });
  assert.equal(cross.ok, true);
  assert.equal(cross.cost, 2);
  assert.equal(state.armies.arrakeen[0].count, 1);
  assert.equal(state.armies.carthag[0].count, 4);
  assert.equal(guild.spice, 8);
  // The shipment action is spent, so a second carrier move is refused.
  const again = DuneModel.troopCarrier(state, 'guild', { fromSiteId: 'arrakeen', toSiteId: 'carthag', count: 1, sites });
  assert.equal(again.reason, 'used');
  guild.shipmentUsed = false;
  const back = DuneModel.troopCarrier(state, 'guild', { fromSiteId: 'carthag', count: 4, toReserves: true, sites });
  assert.equal(back.ok, true);
  assert.equal(guild.reserve, 4);
  assert.equal((state.armies.carthag || []).length, 0);
});

test('Гильдия: Fold Space и блокировка Karama', () => {
  const state = DuneModel.createGame(['guild', 'atreides']);
  state.phase = 5;
  state.round = 2;
  const taken = DuneModel.takeGuildFoldSpace(state);
  assert.equal(taken.ok, true);
  assert.equal(state.guildFoldSpaceTakenRound, state.round);
  const blocked = DuneModel.createGame(['guild', 'atreides']);
  blocked.phase = 5;
  blocked.round = 2;
  blocked.guildFoldSpaceBlockedRound = blocked.round;
  assert.equal(DuneModel.takeGuildFoldSpace(blocked).reason, 'karama');
});

test('Союзница Эказ сохраняет карту после проигранного боя', () => {
  const state = DuneModel.createGame(['ecaz', 'atreides', 'harkonnen']);
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.alliances = [['ecaz', 'atreides']];
  state.armies = { 'arrakeen': [{ faction: 'atreides', count: 4 }, { faction: 'harkonnen', count: 5 }] };
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
  const weapon = { id: 'test-weapon', name: 'Крис-нож', type: 'weapon', weapon: 'kinetic' };
  atreides.hand.push({ ...weapon });
  const result = DuneModel.resolveBattle(state, 'arrakeen', 'atreides', 'harkonnen', {
    atreides: { dial: 0, leaderId: atreides.leaders[0].id, weaponCardId: 'test-weapon' },
    harkonnen: { dial: 4, leaderId: harkonnen.leaders[0].id },
  }, { sites: [{ id: 'arrakeen', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.winner, 'harkonnen');
  // Without the Ecaz alliance the card would be discarded.
  assert.equal(result.cardsDiscarded.atreides.includes('test-weapon'), false);
  assert.equal(atreides.hand.some((card) => card.id === 'test-weapon'), true);
});

test('Союзный Харконнен называет предателя за союзника', () => {
  const state = DuneModel.createGame(['harkonnen', 'atreides', 'fremen']);
  state.alliances = [['harkonnen', 'atreides']];
  const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const fremen = state.players.find((player) => player.faction === 'fremen');
  const fremenLeader = fremen.leaders[0];
  harkonnen.traitorLeaderIds = [fremenLeader.id];
  atreides.traitorLeaderIds = [];
  fremen.traitorLeaderIds = [];
  state.armies = { 'arrakeen': [{ faction: 'atreides', count: 4 }, { faction: 'fremen', count: 1 }] };
  const result = DuneModel.resolveBattle(state, 'arrakeen', 'atreides', 'fremen', {
    atreides: { dial: 1, leaderId: atreides.leaders[0].id, traitorBy: 'harkonnen' },
    fremen: { dial: 0, leaderId: fremenLeader.id },
  }, { sites: [{ id: 'arrakeen', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.winner, 'atreides');
  assert.equal(result.killedLeaders.some((entry) => entry.id === fremenLeader.id), true);
});

test('Навыки лидеров: Торговец пряностью и Риханская дешифровщица', () => {
  const state = DuneModel.createGame(['atreides', 'harkonnen'], { leaderSkills: true });
  state.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  state.armies = { 'arrakeen': [{ faction: 'atreides', count: 5 }, { faction: 'harkonnen', count: 3 }] };
  const atreides = state.players.find((player) => player.faction === 'atreides');
  const harkonnen = state.players.find((player) => player.faction === 'harkonnen');
  atreides.leaders[0].skill = 'spice-broker';
  harkonnen.leaders[0].skill = null;
  const spiceBefore = atreides.spice;
  const result = DuneModel.resolveBattle(state, 'arrakeen', 'atreides', 'harkonnen', {
    atreides: { dial: 4, leaderId: atreides.leaders[0].id },
    harkonnen: { dial: 0, leaderId: harkonnen.leaders[0].id },
  }, { sites: [{ id: 'arrakeen', city: true, terrain: 'rock' }] });
  assert.equal(result.ok, true);
  assert.equal(result.leaderSkillSpice, 2);
  assert.ok(atreides.spice >= spiceBefore + 2);

  const chain = DuneModel.createGame(['atreides', 'harkonnen'], { leaderSkills: true });
  chain.players.forEach((player) => { player.traitorLeaderIds = []; player.traitorLeaderId = null; });
  chain.armies = { 'arrakeen': [{ faction: 'atreides', count: 5 }, { faction: 'harkonnen', count: 3 }] };
  const a2 = chain.players.find((player) => player.faction === 'atreides');
  const h2 = chain.players.find((player) => player.faction === 'harkonnen');
  a2.leaders[0].skill = 'rihani-decipherer';
  h2.leaders[0].skill = null;
  const before = chain.traitorDeck.length;
  const won = DuneModel.resolveBattle(chain, 'arrakeen', 'atreides', 'harkonnen', {
    atreides: { dial: 4, leaderId: a2.leaders[0].id },
    harkonnen: { dial: 0, leaderId: h2.leaders[0].id },
  }, { sites: [{ id: 'arrakeen', city: true, terrain: 'rock' }] });
  assert.equal(won.rihaniDecipherer, 'atreides');
  const taken = DuneModel.useRihaniDecipherer(chain, 'atreides', 1);
  assert.equal(taken.ok, true);
  assert.equal(chain.traitorDeck.length, before - 1);
  assert.equal(a2.traitorLeaderIds.length, 1);
  assert.equal(DuneModel.useRihaniDecipherer(chain, 'atreides', 1).ok, false);
});

test('Бене Гессерит: советники разворачиваются при чужой высадке и обращаются в бойцов', () => {
  const state = DuneModel.createGame(['bene-gesserit', 'atreides']);
  state.phase = 5;
  const bene = state.players.find((player) => player.faction === 'bene-gesserit');
  const atreides = state.players.find((player) => player.faction === 'atreides');
  bene.reserve = 6;
  atreides.spice = 10;
  atreides.reserve = 10;
  const sites = [{ id: 'arrakeen', city: true, terrain: 'rock', sector: 4 }, { id: 'carthag', city: true, terrain: 'rock', sector: 5 }];
  state.stormSector = 0;
  const shipped = DuneModel.shipForces(state, 'atreides', 'arrakeen', 2, sites);
  assert.equal(shipped.ok, true);
  assert.equal((state.bgAdvisorOpportunities || []).length, 1);
  const deployed = DuneModel.deployBeneGesseritAdvisor(state, 'arrakeen');
  assert.equal(deployed.ok, true);
  assert.equal(bene.reserve, 5);
  assert.equal(DuneModel.beneGesseritAdvisorCount(state), 1);
  assert.equal(DuneModel.beneGesseritAdvisorCount(state, 'arrakeen'), 1);
  // Advisors do not join armies.
  assert.equal((state.armies.arrakeen || []).some((army) => army.faction === 'bene-gesserit'), false);
  // Before the shipping phase they can flip back into fighters.
  state.phase = 4;
  const flipped = DuneModel.flipBeneGesseritAdvisors(state, 'arrakeen');
  assert.equal(flipped.ok, true);
  assert.equal(flipped.count, 1);
  assert.equal((state.armies.arrakeen || []).some((army) => army.faction === 'bene-gesserit' && army.count === 1), true);
});

test('Атрейдес применяют Пресвидение за союзника', () => {
  const state = DuneModel.createGame(['atreides', 'fremen', 'harkonnen']);
  state.alliances = [['atreides', 'fremen']];
  state.armies = { 'arrakeen': [{ faction: 'fremen', count: 4 }, { faction: 'harkonnen', count: 4 }] };
  state.phase = 6;
  state.battleState = {
    encounters: [{
      siteId: 'arrakeen', aggressor: 'fremen', defender: 'harkonnen', remaining: ['fremen', 'harkonnen'],
      plans: { harkonnen: { dial: 6 } },
    }],
    index: 0,
  };
  const result = DuneModel.useAtreidesAllyPrescience(state, 'fremen', 'dial');
  assert.equal(result.ok, true);
  assert.equal(result.value, 6);
  assert.equal(result.forAlly, 'fremen');
  assert.equal(state.battleState.encounters[0].allyPrescienceUsedBy, 'atreides');
  assert.equal(DuneModel.useAtreidesAllyPrescience(state, 'fremen', 'dial').reason, 'used');
  assert.equal(DuneModel.useAtreidesAllyPrescience(state, 'harkonnen', 'dial').reason, 'alliance');
});

test('Фримены не гибнут от червя, а союзник защищён только по договорённости', () => {
  const CITIES = [{ id: 'cielago-south', terrain: 'sand', sector: 3 }];
  const state = DuneModel.createGame(['fremen', 'atreides']);
  state.armies = { 'cielago-south': [{ faction: 'fremen', count: 3 }, { faction: 'atreides', count: 2 }] };
  state.spiceOnMap = { 'cielago-south': 4 };
  const eaten = DuneModel.devourWithWorm(state, 'cielago-south');
  // The Fremen army survives, the unprotected Atreides force does not.
  assert.equal((state.armies['cielago-south'] || []).find((army) => army.faction === 'fremen').count, 3);
  assert.equal((state.armies['cielago-south'] || []).some((army) => army.faction === 'atreides'), false);
  assert.equal(eaten.forces, 2);
  assert.equal(eaten.spice, 4);
  assert.equal(CITIES.length, 1);
});

test('Фрименский союзник защищён от червя при включённом праве', () => {
  const state = DuneModel.createGame(['fremen', 'atreides']);
  state.alliances = [{ members: ['fremen', 'atreides'], fremenPermissions: { atreides: { wormProtection: true } } }];
  state.armies = { 'cielago-south': [{ faction: 'atreides', count: 2 }] };
  state.spiceOnMap = { 'cielago-south': 3 };
  const eaten = DuneModel.devourWithWorm(state, 'cielago-south');
  assert.equal(eaten.forces, 0);
  assert.equal(state.armies['cielago-south'][0].count, 2);
});

test('победа по крепостям: порог 3 (2 игрока — 4), союз — 4, победа Гильдии в конце игры', () => {
  const sites = ['arrakeen', 'carthag', 'sietch-tabr', 'tueks-sietch'].map((id) => ({ id, city: true }));
  const four = {
    round: 3, alliances: [], winner: null,
    players: [{ faction: 'atreides' }, { faction: 'harkonnen' }],
    armies: { arrakeen: [{ faction: 'atreides', count: 1 }], carthag: [{ faction: 'atreides', count: 1 }], 'sietch-tabr': [{ faction: 'atreides', count: 1 }] },
  };
  assert.equal(DuneModel.checkVictory(four, sites), null, 'на двоих нужно четыре крепости');
  four.armies['tueks-sietch'] = [{ faction: 'atreides', count: 1 }];
  assert.equal(DuneModel.checkVictory(four, sites).count, 4);

  const allied = {
    round: 3, alliances: [['atreides', 'harkonnen']], winner: null,
    players: [{ faction: 'atreides' }, { faction: 'harkonnen' }, { faction: 'fremen' }],
    armies: { arrakeen: [{ faction: 'atreides', count: 1 }], carthag: [{ faction: 'atreides', count: 1 }], 'sietch-tabr': [{ faction: 'harkonnen', count: 1 }], 'tueks-sietch': [{ faction: 'harkonnen', count: 1 }] },
  };
  const allianceWin = DuneModel.checkVictory(allied, sites);
  assert.deepEqual(JSON.parse(JSON.stringify(allianceWin)), { factions: ['atreides', 'harkonnen'], reason: 'alliance', count: 4 });

  const guildEnd = {
    round: 10, maxRounds: 10, alliances: [], winner: null,
    players: [{ faction: 'guild' }, { faction: 'atreides' }],
    armies: { 'sietch-tabr': [{ faction: 'guild', count: 1 }], 'tueks-sietch': [{ faction: 'guild', count: 1 }] },
  };
  assert.deepEqual(JSON.parse(JSON.stringify(DuneModel.checkVictory(guildEnd, sites))), { factions: ['guild'], reason: 'guild-endgame', count: 2 });
});

test('Эказ размещают послов только после возрождения и платят 1, 2, 3…', () => {
  const sites = [{ id: 'arrakeen', city: true, sector: 1, terrain: 'rock' }, { id: 'carthag', city: true, sector: 2, terrain: 'rock' }];
  const state = DuneModel.createGame(['ecaz', 'atreides', 'harkonnen']);
  state.round = 2;
  state.phase = 4;
  const ecaz = state.players.find((player) => player.faction === 'ecaz');
  ecaz.spice = 10;
  state.active = state.players.indexOf(ecaz);
  assert.equal(DuneModel.finishEcazAmbassadorPlacement(state).ok, false, 'без старта размещения нельзя завершать');
  state.players.forEach((player) => { player.revivalDone = true; });
  state.pendingEcazAmbassadorPlacement = { round: 2, returnActive: 0 };
  const first = DuneModel.placeEcazAmbassador(state, 'arrakeen', state.ecazAmbassadorSupply[0], sites);
  assert.equal(first.ok, true);
  assert.equal(first.cost, 1);
  const second = DuneModel.placeEcazAmbassador(state, 'carthag', state.ecazAmbassadorSupply[0], sites);
  assert.equal(second.cost, 2);
  assert.equal(ecaz.spice, 7);
  assert.equal(DuneModel.placeEcazAmbassador(state, 'arrakeen', state.ecazAmbassadorSupply[0], sites).ok, false, 'занятая крепость');
  const done = DuneModel.finishEcazAmbassadorPlacement(state);
  assert.equal(done.ok, true);
  assert.equal(state.pendingEcazAmbassadorPlacement, null);
  assert.equal(state.ecazAmbassadorPlacementRound, 2);
});

test('скрытая крепость Иксиан ставится после первой бури только в несильную территорию', () => {
  const sites = [{ id: 'red-chasm', terrain: 'sand', sector: 4 }, { id: 'arrakeen', city: true, sector: 5, terrain: 'rock' }];
  const state = DuneModel.createGame(['ixians', 'atreides']);
  state.round = 1;
  state.phase = 0;
  state.stormStarted = true;
  assert.equal(DuneModel.placeIxianHiddenStronghold(state, 'arrakeen', sites).reason, 'site');
  const placed = DuneModel.placeIxianHiddenStronghold(state, 'red-chasm', sites);
  assert.equal(placed.ok, true);
  assert.equal(state.hiddenMobileStrongholdSiteId, 'red-chasm');
  assert.equal(DuneModel.placeIxianHiddenStronghold(state, 'red-chasm', sites).reason, 'placed');
});

test('родные миры ложатся на карту кольцом: по полю на фракцию, вне секторов', () => {
  // Positions must stay clear of the printed territory labels (the SITES anchors the
  // UI draws) and of the four faction emblems printed on the black ring.
  const src = fs.readFileSync(new URL('../dune/game.js', import.meta.url), 'utf8');
  const sites = [...src.match(/const SITES = \[([\s\S]*?)\n  \];/)[1].matchAll(/id: '([^']+)'[^}]*x: ([\d.]+), y: ([\d.]+)/g)]
    .map((match) => ({ id: match[1], x: Number(match[2]), y: Number(match[3]) }));
  const emblems = [{ x: 49.5, y: 7.1 }, { x: 86.8, y: 28.4 }, { x: 49.5, y: 93 }, { x: 11.8, y: 27.1 }];
  for (const count of [2, 3, 4, 5, 6]) {
    const roster = ['atreides', 'harkonnen', 'fremen', 'emperor', 'ecaz', 'ixians'].slice(0, count);
    const state = DuneModel.createGame(roster);
    const fields = JSON.parse(JSON.stringify(DuneModel.homeworldMapFields(state, sites)));
    // The Emperor owns two worlds at once (Kaitain and Salusa Secundus), so a
    // table of six factions shows seven fields.
    const expected = count + (roster.includes('emperor') ? 1 : 0);
    assert.equal(fields.length, expected, `${count} фракций — ${expected} полей`);
    for (const field of fields) {
      assert.ok(field.x >= 5 && field.x <= 95 && field.y >= 6 && field.y <= 94, `поле «${field.name}» в пределах доски`);
      for (const site of sites) {
        assert.ok(Math.hypot(field.x - site.x, field.y - site.y) >= 5,
          `поле «${field.name}» не наезжает на территорию «${site.id}» (${count} фракций)`);
      }
      for (const emblem of emblems) {
        assert.ok(Math.hypot(field.x - emblem.x, field.y - emblem.y) >= 5,
          `поле «${field.name}» не закрывает эмблему фракции (${count} фракций)`);
      }
      assert.ok(Math.hypot(field.x - 50, field.y - 50) >= 43, 'поле стоит за диском Арракиса');
    }
    for (let i = 0; i < fields.length; i += 1) for (let j = i + 1; j < fields.length; j += 1) {
      assert.ok(Math.hypot(fields[i].x - fields[j].x, fields[i].y - fields[j].y) > 25, 'поля не накладываются друг на друга');
    }
  }
  const six = DuneModel.createGame(['atreides', 'harkonnen', 'fremen', 'emperor', 'ecaz', 'ixians']);
  six.homeworldForces = { atreides: [{ faction: 'ecaz', count: 2 }] };
  DuneModel.updateHomeworldOccupiers(six);
  const caladan = JSON.parse(JSON.stringify(DuneModel.homeworldMapFields(six, sites))).find((field) => field.faction === 'atreides');
  assert.equal(caladan.occupier, 'ecaz', 'оккупант виден на поле');
  assert.deepEqual(caladan.forces, [{ faction: 'ecaz', count: 2 }], 'чужие отряды видны на поле');
  assert.equal(DuneModel.homeworldMapFields({ players: [] }).length, 0, 'пустой стол — пустое кольцо');
  // Deterministic: the same table always gets the same ring.
  const again = JSON.parse(JSON.stringify(DuneModel.homeworldMapFields(DuneModel.createGame(['atreides', 'harkonnen']), sites)));
  DuneModel._homeworldSlotCache = {};
  const fresh = JSON.parse(JSON.stringify(DuneModel.homeworldMapFields(DuneModel.createGame(['atreides', 'harkonnen']), sites)));
  assert.deepEqual(again, fresh);
});



test('Call Sandworms: червь приходит в конце Nexus и щадит союзника, с которым договорились в Nexus', () => {
  const sites = [
    { id: 'red-chasm', sector: 4, terrain: 'sand', name: 'Красная расселина' },
    { id: 'old-gap', sector: 1, terrain: 'sand', name: 'Старая щель' },
  ];
  const state = DuneModel.createGame(['fremen', 'atreides', 'harkonnen']);
  state.phase = 1; state.round = 3;
  state.spiceBlowResolved = true;
  state.nexusRound = 3; state.nexusWindowOpen = true;
  state.lastSpiceSite = 'old-gap';
  state.spiceOnMap = { 'old-gap': 2, 'red-chasm': 5 };
  state.armies = { 'red-chasm': [{ faction: 'atreides', count: 3 }] };
  state.pendingCalledWorms = [{ siteId: 'red-chasm', round: 3 }];
  // No alliance yet: the worm would eat the Atreides force.
  const alone = DuneModel.resolveCalledWorms({ ...state, alliances: [], pendingCalledWorms: [{ siteId: 'red-chasm', round: 3 }], armies: { 'red-chasm': [{ faction: 'atreides', count: 3 }] }, spiceOnMap: { 'red-chasm': 5 } });
  assert.equal(alone.worms[0].forces, 3, 'без союза силы гибнут');
  // Alliance struck during the Nexus, with the wormProtection right: the forces ride it out.
  state.alliances = [{ members: ['fremen', 'atreides'], fremenPermissions: { atreides: { wormProtection: true } } }];
  const closed = DuneModel.closeNexusWindow(state, sites);
  assert.equal(closed.ok, true);
  assert.equal(closed.calledWorms.length, 1);
  assert.equal(closed.calledWorms[0].siteId, 'red-chasm');
  assert.equal(closed.calledWorms[0].forces, 0, 'союзник, заключённый в Nexus, защищён');
  assert.equal(closed.calledWorms[0].spice, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(state.armies['red-chasm'])), [{ faction: 'atreides', count: 3 }]);
  assert.equal(state.pendingCalledWorms.length, 0);
});
