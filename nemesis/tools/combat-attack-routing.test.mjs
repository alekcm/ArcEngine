// Boundary tests for OPS.attack: target selection, hard guards and special-rank short circuits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, answer, spawnIntruder, intruderLabel, pname, run } from '../shared/engine/core.mjs';
import { pickTarget } from '../shared/engine/combat.mjs';
import { spawnVoid } from '../shared/engine/voidseeders.mjs';
import { spawnCarnomorph } from '../shared/engine/carnomorphs.mjs';
import { ATTACK_CARDS } from '../shared/data/cards.mjs';

function game(enemySet = 'redux', players = 2, seed = 'combat-attack-routing', rules = 'original') {
  const crew = ['scout', 'convict', 'medic'].slice(0, players - 1)
    .map((charId, index) => ({ name: `Игрок ${index + 2}`, charId }));
  const s = createGame({ rules, enemySet, seed, players: [
    { name: 'А', charId: 'soldier' },
    ...crew,
  ] });
  s.queue = [];
  s.prompt = null;
  s.intruders = {};
  for (const p of s.players) {
    p.status = 'active';
    p.room = '011';
    p.hand = [];
    p.discard = [];
  }
  return s;
}

test('automatic target selection uses the fewest cards, then turn order for ties', () => {
  const s = game();
  const [first, second] = s.players;
  // Ties go to turn order, and the first player is drawn at setup: read it instead of assuming seat 0.
  const tieWinner = s.firstPlayer === first.id ? first : second;
  const other = tieWinner === first ? second : first;
  other.hand = ['a'];
  tieWinner.hand = ['a', 'b'];
  assert.equal(pickTarget(s, tieWinner.room), other, 'the fewest cards win');

  first.hand = ['a'];
  second.hand = ['b'];
  assert.equal(pickTarget(s, first.room), tieWinner, 'equal hands: turn order decides');
  second.room = '012';
  assert.equal(pickTarget(s, first.room), first);
  first.status = 'dead';
  assert.equal(pickTarget(s, first.room), null);
});

test('the original rule counts Action cards only: Contamination never makes a Character the target', () => {
  const s = game('redux', 2, 'combat-target-contam', 'original');
  const [first, second] = s.players;
  // Same hand size, different content: the 2018 rulebook (p. 20) says «наименьшее количество карт
  // Действия на руке», and a Contamination card is not an Action card. Redux §12.2 counts it.
  first.hand = ['soldier.move#0', 'soldier.move#1'];
  second.hand = ['contam#target-a', 'contam#target-b'];
  assert.equal(pickTarget(s, first.room), second, 'zero Action cards lose regardless of turn order');

  const it = spawnIntruder(s, 'adult', second.room);
  const card = ATTACK_CARDS.find((entry) => entry.adult);
  s.attackDeck = [card.id];
  OPS.attack(s, { intruder: it.uid, context: 'phase', noReaction: true });
  const shown = s.fx.find((event) => event.type === 'attack' && event.card === card.id);
  assert.equal(shown && shown.player, second.id, 'the attacked Character is the one without Action cards');
});

test('Redux still counts every card in hand, Contamination included', () => {
  const s = game('redux', 2, 'combat-target-contam-redux', 'redux');
  const [first, second] = s.players;
  first.hand = ['soldier.move#0', 'soldier.move#1'];
  second.hand = ['contam#target-a', 'contam#target-b'];
  // Both hands hold two cards, so Redux 12.2 falls through to turn order instead of the empty hand.
  const tieWinner = s.firstPlayer === first.id ? first : second;
  assert.equal(pickTarget(s, first.room), tieWinner);
});

test('missing, inactive and deactivated targets do not consume an Attack card', () => {
  const s = game('redux', 1);
  const p = s.players[0];
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  const cardId = ATTACK_CARDS.find((card) => card.adult).id;
  s.attackDeck = [cardId];

  OPS.attack(s, { player: p.id, intruder: 'missing', context: 'phase' });
  p.status = 'dead';
  OPS.attack(s, { player: p.id, intruder: it.uid, context: 'phase' });
  p.status = 'active';
  p.noAttacks = true;
  OPS.attack(s, { player: p.id, intruder: it.uid, context: 'phase' });

  const blocked = s.log.find((entry) => entry.text.includes('деактивирован(а) до конца раунда'));
  assert.ok(blocked);
  assert.equal(blocked.kind, 'minor');
  assert.deepEqual(s.attackDeck, [cardId]);
  assert.deepEqual(s.attackDiscard, []);
});

test('an unassigned attack chooses the eligible character with the fewest Action cards', () => {
  const s = game();
  const [first, second] = s.players;
  first.hand = ['a', 'b'];
  second.hand = ['c'];
  const it = spawnIntruder(s, 'adult', second.room);
  const card = ATTACK_CARDS.find((entry) => entry.adult);
  const cardId = card.id;
  assert.ok(it);
  s.attackDeck = [cardId];
  const logStart = s.log.length;

  OPS.attack(s, { intruder: it.uid, context: 'phase', noReaction: true });

  assert.deepEqual(s.attackDeck, []);
  assert.deepEqual(s.attackDiscard, [cardId]);
  const shown = s.fx.find((event) => event.type === 'attack' && event.card === cardId);
  assert.equal(shown && shown.player, second.id,
    'the character selected by the hand-count rule receives the revealed attack');
  const revealLog = s.log.slice(logStart).find((entry) => entry.text.startsWith('⚔ '));
  assert.ok(revealLog);
  assert.equal(revealLog.kind, 'combat');
  assert.equal(revealLog.text,
    `⚔ ${intruderLabel(s, it)} атакует ${pname(second)}: «${card.name}».`);
});

test('an empty Attack deck recycles its discard and records the shuffle before revealing a card', () => {
  const s = game('redux', 1);
  const p = s.players[0];
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  s.attackDeck = [];
  s.attackDiscard = ['bite'];

  OPS.attack(s, { player: p.id, intruder: it.uid, context: 'phase' });

  assert.ok(s.log.some((entry) => entry.text === 'Колода атак перемешана.' && entry.kind === 'minor'));
  assert.equal(s.queue[0].cardId, 'bite');
  assert.deepEqual(s.attackDiscard, ['bite']);
});

test('a Larva attack resolves immediately without drawing an Attack card', () => {
  const s = game('redux', 1);
  const p = s.players[0];
  const it = spawnIntruder(s, 'larva', p.room);
  assert.ok(it);
  s.secret.contamDeck = [true];
  s.attackDeck = ['adultAttack1'];

  OPS.attack(s, { player: p.id, intruder: it.uid, context: 'phase', noReaction: true });

  assert.equal(s.intruders[it.uid], undefined);
  assert.equal(p.larva, true);
  assert.deepEqual(p.discard, ['contam#1']);
  assert.equal(s.secret.contamInfected['contam#1'], true);
  assert.deepEqual(s.attackDeck, ['adultAttack1']);
  assert.deepEqual(s.attackDiscard, []);
});

test('a different Carnomorph mutation does not offer Mimicry just because the hand has Contamination', () => {
  const s = game('carnomorphs', 1);
  const p = s.players[0];
  const it = spawnCarnomorph(s, 'shambler', p.room);
  assert.ok(it);
  p.mutationCard = 'agility';
  p.hand = ['contam#other-mutation'];
  s.secret.contamInfected['contam#other-mutation'] = false;
  s.attackDeck = ['carnoAttack18'];

  OPS.attack(s, { player: p.id, intruder: it.uid, context: 'phase' });

  assert.equal(s.prompt, null);
  assert.deepEqual(s.attackDeck, []);
  assert.deepEqual(s.attackDiscard, ['carnoAttack18']);
});

test('Mimicry is offered for an infected card even when the hand also contains an Action card', () => {
  const s = game('carnomorphs', 1);
  const p = s.players[0];
  const it = spawnCarnomorph(s, 'shambler', p.room);
  assert.ok(it);
  p.mutationCard = 'mimicry';
  p.hand = ['contam#mixed-hand', 'soldier.move#0'];
  s.secret.contamInfected['contam#mixed-hand'] = false;
  s.attackDeck = ['carnoAttack18'];

  OPS.attack(s, { player: p.id, intruder: it.uid, context: 'phase' });

  assert.equal(s.prompt.kind, 'choice');
  assert.equal(s.prompt.reaction, true);
  assert.deepEqual(s.attackDeck, ['carnoAttack18'], 'Mimicry is offered before the Attack card is revealed');
});

test('Mimicry is not offered for surprise attacks, repeated offers, or another enemy set', () => {
  for (const { enemySet, context, mutationOffered } of [
    { enemySet: 'carnomorphs', context: 'surprise', mutationOffered: false },
    { enemySet: 'carnomorphs', context: 'phase', mutationOffered: true },
    { enemySet: 'redux', context: 'phase', mutationOffered: false },
  ]) {
    const s = game(enemySet, 1);
    const p = s.players[0];
    const it = enemySet === 'carnomorphs' ? spawnCarnomorph(s, 'shambler', p.room) : spawnIntruder(s, 'adult', p.room);
    assert.ok(it);
    p.mutationCard = 'mimicry';
    p.hand = ['contam#gate'];
    s.secret.contamInfected['contam#gate'] = false;
    const cardId = enemySet === 'carnomorphs' ? 'carnoAttack18' : 'bite';
    s.attackDeck = [cardId];

    OPS.attack(s, { player: p.id, intruder: it.uid, context, mutationOffered });

    assert.equal(s.prompt, null);
    assert.deepEqual(s.attackDeck, []);
    assert.deepEqual(s.attackDiscard, [cardId]);
    assert.equal(s.queue[0].cardId, cardId);
  }
});

test('a Voidseeder phase attack reveals its card before offering target reactions', () => {
  const s = game('voidseeders', 1);
  const p = s.players[0];
  const it = spawnVoid(s, 'whisperer', p.room);
  assert.ok(it);
  p.hand = ['soldier.nervesOfSteel#0'];
  s.attackDeck = ['voidAttack3'];
  s.attackDiscard = [];

  OPS.attack(s, { player: p.id, intruder: it.uid, context: 'phase' });

  assert.equal(s.prompt, null, 'the first step only reveals the Attack card');
  assert.deepEqual(s.attackDeck, []);
  assert.deepEqual(s.attackDiscard, ['voidAttack3']);
  assert.equal(s.queue[0].cardId, 'voidAttack3');

  const revealed = s.queue.shift();
  OPS.attack(s, revealed);
  assert.ok(s.prompt.options.some((option) => option.id === 'card'),
    'the target reaction is offered only after the card is visible');
});

test('Metagorger and Voidseeder surprise routes do not draw ordinary Attack cards', () => {
  const carno = game('carnomorphs', 1);
  const cp = carno.players[0];
  const metagorger = spawnCarnomorph(carno, 'metagorger', cp.room);
  assert.ok(metagorger);
  carno.attackDeck = ['carnoAttack18'];
  OPS.attack(carno, { player: cp.id, intruder: metagorger.uid, context: 'phase' });
  assert.deepEqual(carno.attackDeck, ['carnoAttack18']);
  assert.deepEqual(carno.attackDiscard, []);
  assert.equal(carno.queue[0].op, 'carnomorph.metagorgerAttack');

  const voidGame = game('voidseeders', 1);
  const vp = voidGame.players[0];
  const whisperer = spawnVoid(voidGame, 'whisperer', vp.room);
  assert.ok(whisperer);
  const voidDeck = [...voidGame.attackDeck];
  OPS.attack(voidGame, { player: vp.id, intruder: whisperer.uid, context: 'surprise' });
  assert.deepEqual(voidGame.attackDeck, voidDeck);
  assert.equal(voidGame.queue[0].op, 'void.surprise');
});

test('noReaction suppresses available target reactions but does not skip the attack', () => {
  const s = game('redux', 1);
  const p = s.players[0];
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  p.hand = ['soldier.nervesOfSteel#0'];
  const wounds = p.wounds.length;

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase', noReaction: true });

  assert.equal(s.prompt, null);
  assert.deepEqual(p.hand, ['soldier.nervesOfSteel#0']);
  assert.ok(p.wounds.length > wounds, 'the attack effect resolves despite suppressing the reaction window');
});

test('another character can prevent the attack with Dont Panic before target reactions', () => {
  const s = game();
  const [target, holder] = s.players;
  const it = spawnIntruder(s, 'adult', target.room);
  assert.ok(it);
  holder.hand = ['psych.search#0', 'psych.dontPanic#0'];
  const health = target.health;

  OPS.attack(s, { player: target.id, intruder: it.uid, cardId: 'bite', context: 'phase' });

  assert.equal(s.prompt.kind, 'choice');
  assert.equal(s.prompt.player, holder.id);
  assert.equal(s.prompt.title,
    `${intruderLabel(s, it)} атакует ${pname(target)}. Сыграть «Без паники», чтобы предотвратить атаку?`);
  assert.deepEqual(s.prompt.options, [
    { id: 'yes', label: 'Да' },
    { id: 'no', label: 'Нет' },
  ]);
  assert.equal(answer(s, holder.id, s.prompt.id, 'yes'), true);
  assert.deepEqual(holder.hand, ['psych.search#0']);
  assert.deepEqual(holder.discard, ['psych.dontPanic#0']);
  assert.deepEqual(target.wounds, []);
  assert.equal(target.health, health);

  const blocked = game();
  const [recipient, panicHolder] = blocked.players;
  const attacker = spawnIntruder(blocked, 'adult', recipient.room);
  assert.ok(attacker);
  panicHolder.hand = ['psych.dontPanic#0'];
  OPS.attack(blocked, { player: recipient.id, intruder: attacker.uid, cardId: 'bite',
    context: 'phase', noReaction: true });
  assert.equal(blocked.prompt, null, 'noReaction suppresses the other-player reaction window too');
  assert.deepEqual(panicHolder.hand, ['psych.dontPanic#0']);
  assert.ok(recipient.wounds.length > 0, 'the attack resolves when the reaction is suppressed');
});

test('Oculobe lets a connected remote Psychologist offer Dont Panic', () => {
  const s = game();
  const [target, holder] = s.players;
  const it = spawnIntruder(s, 'adult', target.room);
  assert.ok(it);
  holder.room = '012';
  holder.hand = ['psych.dontPanic#0'];
  holder.quests = [{ uid: 'oculobe', item: 'oculobe', open: true }];
  target.connections = [holder.id];
  const health = target.health;

  OPS.attack(s, { player: target.id, intruder: it.uid, cardId: 'bite', context: 'phase' });

  assert.equal(s.prompt.player, holder.id);
  assert.match(s.prompt.title, /Без паники/);
  OPS['attack.panic'](s, {
    holder: holder.id, target: target.id, card: holder.hand[0], answer: 'yes', intruder: it.uid,
  });
  assert.deepEqual(holder.hand, []);
  assert.deepEqual(holder.discard, ['psych.dontPanic#0']);
  assert.equal(target.health, health);
  assert.deepEqual(target.wounds, []);
});

test('Oculobe remote reaction requires every eligibility condition', () => {
  const cases = [
    ['the Oculobe quest is closed', { quests: [{ uid: 'oculobe', item: 'oculobe', open: false }], connected: true }],
    ['the Connection token is missing', { quests: [{ uid: 'oculobe', item: 'oculobe', open: true }], connected: false }],
    ['the remote holder is inactive', { quests: [{ uid: 'oculobe', item: 'oculobe', open: true }], connected: true, inactive: true }],
    ['an inactive character in the room cannot offer Dont Panic', { local: true, inactive: true }],
    ['the remote holder has no Dont Panic card', { quests: [{ uid: 'oculobe', item: 'oculobe', open: true }], connected: true, noCard: true }],
  ];

  for (const [label, setup] of cases) {
    const s = game();
    const [target, holder] = s.players;
    const it = spawnIntruder(s, 'adult', target.room);
    assert.ok(it);
    holder.room = setup.local ? target.room : '012';
    holder.quests = setup.quests;
    holder.hand = setup.noCard ? [] : ['psych.dontPanic#0'];
    if (setup.connected) target.connections = [holder.id];
    if (setup.inactive) holder.status = 'dead';

    OPS.attack(s, { player: target.id, intruder: it.uid, cardId: 'bite', context: 'phase' });

    assert.notEqual(s.prompt?.player, holder.id, label);
    if (!setup.noCard) assert.deepEqual(holder.hand, ['psych.dontPanic#0'], label);
  }
});

test('the target can use Dont Panic from their own reaction window', () => {
  const s = game('redux', 1);
  const p = s.players[0];
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  p.hand = ['psych.dontPanic#0'];
  const health = p.health;
  const wounds = [...p.wounds];

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase' });
  assert.ok(s.prompt.options.some((option) => option.id === 'panic'));
  OPS['attack.reaction'](s, { player: p.id, intruder: it.uid, answer: 'panic', panic: p.hand[0] });

  assert.deepEqual(p.hand, []);
  assert.deepEqual(p.discard, ['psych.dontPanic#0']);
  assert.equal(p.health, health);
  assert.deepEqual(p.wounds, wounds);
  assert.ok(s.log.some((entry) => entry.text.includes('«Без паники»: атака предотвращена.')));
});

test('declining Dont Panic does not play it and lets the attack resolve', () => {
  const s = game('redux', 1);
  const p = s.players[0];
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  p.hand = ['psych.dontPanic#0'];
  const health = p.health;
  const wounds = p.wounds.length;

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase' });
  assert.ok(s.prompt.options.some((option) => option.id === 'panic'));
  s.prompt = null; // answer() clears the prompt before dispatching the continuation
  OPS['attack.reaction'](s, {
    player: p.id, intruder: it.uid, answer: 'no', panic: p.hand[0],
  });
  run(s);

  assert.deepEqual(p.hand, ['psych.dontPanic#0']);
  assert.deepEqual(p.discard, []);
  // The attack resolves — whether it wounds depends on the drawn Attack card and the die, so the
  // evidence is the resolution itself (a wound line or a miss line), never a fixed Health drop.
  assert.ok(p.health < health || p.wounds.length > wounds || (p.light || 0) > 0 ||
    s.log.some(entry => /Атака чужого|атакует|проходит мимо|предотвращена/i.test(entry.text)),
    'declining the reaction resolves the attack');
});

test('reaction windows offer the correct defenses and apply Deactivation pass state', () => {
  const s = game('redux', 1);
  const p = s.players[0];
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  p.hand = ['soldier.nervesOfSteel#0'];

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase' });
  assert.ok(s.prompt.options.some((option) => option.id === 'card'));
  OPS['attack.reaction'](s, { player: p.id, intruder: it.uid, answer: 'card', card: p.hand[0] });
  assert.deepEqual(p.hand, []);
  assert.deepEqual(p.discard, ['soldier.nervesOfSteel#0']);

  p.hand = ['android.deactivation#0'];
  s.phase = 'player';
  s.prompt = null;
  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase' });
  assert.ok(s.prompt.options.some((option) => option.id === 'deact' && option.label.includes('можно спасовать')));
  OPS['attack.reaction'](s, { player: p.id, intruder: it.uid, answer: 'deact', deact: p.hand[0] });
  assert.match(s.prompt.title, /спасовать/);
  OPS['attack.deactPass'](s, { player: p.id, answer: 'yes' });
  assert.equal(p.passed, true);
  assert.equal(p.noAttacks, true);

  const event = game('redux', 1);
  const [eventTarget] = event.players;
  const eventIntruder = spawnIntruder(event, 'adult', eventTarget.room);
  assert.ok(eventIntruder);
  eventTarget.hand = ['android.deactivation#0'];
  event.phase = 'event';
  OPS.attack(event, {
    player: eventTarget.id, intruder: eventIntruder.uid, cardId: 'bite', context: 'phase',
  });
  const eventDeactivation = event.prompt.options.find((option) => option.id === 'deact');
  assert.ok(eventDeactivation);
  assert.ok(!eventDeactivation.label.includes('можно спасовать'));
});

test('Sentinel, Stop It and Pheromones apply their distinct attack costs', () => {
  const sentinel = game();
  const [bounty] = sentinel.players;
  const adult = spawnIntruder(sentinel, 'adult', bounty.room);
  assert.ok(adult);
  bounty.hand = ['bounty.protector#0'];
  bounty.laika = 'board';
  const bountyHealth = bounty.health;

  OPS.attack(sentinel, {
    player: bounty.id, intruder: adult.uid, cardId: 'bite', context: 'surprise',
  });
  assert.ok(sentinel.prompt.options.some((option) => option.id === 'sentinel'));
  assert.equal(answer(sentinel, bounty.id, sentinel.prompt.id, 'sentinel'), true);
  assert.deepEqual(bounty.hand, []);
  assert.deepEqual(bounty.discard, ['bounty.protector#0']);
  assert.equal(bounty.laika, 'board');
  assert.equal(bounty.health, bountyHealth);
  assert.deepEqual(bounty.wounds, []);

  const robot = game('redux', 1, 'combat-attack-routing', 'redux');
  const [ceo] = robot.players;
  const robotAdult = spawnIntruder(robot, 'adult', ceo.room);
  assert.ok(robotAdult);
  ceo.hand = ['ceo.stopIt#0'];
  ceo.items = [{ uid: 'robot', item: 'robot', charge: 1 }];
  const ceoHealth = ceo.health;
  OPS.attack(robot, {
    player: ceo.id, intruder: robotAdult.uid, cardId: 'bite', context: 'phase',
  });
  assert.ok(robot.prompt.options.some((option) => option.id === 'stopit'));
  assert.equal(answer(robot, ceo.id, robot.prompt.id, 'stopit'), true);
  assert.deepEqual(ceo.removedCards, ['ceo.stopIt#0']);
  assert.equal(ceo.items[0].charge, 0);
  assert.equal(ceo.health, ceoHealth);
  assert.deepEqual(ceo.wounds, []);

  const xeno = game('redux', 1);
  const [specimen] = xeno.players;
  const xenoAdult = spawnIntruder(xeno, 'adult', specimen.room);
  assert.ok(xenoAdult);
  specimen.hand = ['xeno.pheromones#0'];
  specimen.tissue = 1;
  const specimenHealth = specimen.health;
  OPS.attack(xeno, {
    player: specimen.id, intruder: xenoAdult.uid, cardId: 'bite', context: 'surprise',
  });
  assert.ok(xeno.prompt.options.some((option) => option.id === 'pher'));
  assert.equal(answer(xeno, specimen.id, xeno.prompt.id, 'pher'), true);
  assert.equal(specimen.tissue, 0);
  assert.deepEqual(specimen.hand, []);
  assert.deepEqual(specimen.discard, ['xeno.pheromones#0']);
  assert.equal(specimen.health, specimenHealth);
  assert.deepEqual(specimen.wounds, []);
});

test('Circle Strafe prevents the attack and only offers a shot when a weapon can fire', () => {
  const safe = game('redux', 1);
  const [p] = safe.players;
  const it = spawnIntruder(safe, 'adult', p.room);
  assert.ok(it);
  p.hand = ['field.circleStrafe#0'];
  p.items = [];
  const health = p.health;

  OPS.attack(safe, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase' });
  assert.ok(safe.prompt.options.some((option) => option.id === 'strafe'));
  assert.equal(answer(safe, p.id, safe.prompt.id, 'strafe'), true);
  assert.deepEqual(p.discard, ['field.circleStrafe#0']);
  assert.equal(p.health, health);
  assert.deepEqual(p.wounds, []);
  assert.notEqual(safe.prompt?.title, 'Стрейф по кругу: выстрелить в атакующего?');

  const armed = game('redux', 1);
  const [shooter] = armed.players;
  const target = spawnIntruder(armed, 'adult', shooter.room);
  assert.ok(target);
  shooter.hand = ['field.circleStrafe#0'];
  shooter.items = [{ uid: 'gun', item: 'handgun', ammo: 1 }];
  OPS.attack(armed, { player: shooter.id, intruder: target.uid, cardId: 'bite', context: 'phase' });
  assert.equal(answer(armed, shooter.id, armed.prompt.id, 'strafe'), true);
  assert.equal(armed.prompt.title, 'Стрейф по кругу: выстрелить в атакующего?');
  assert.equal(answer(armed, shooter.id, armed.prompt.id, 'yes'), true);
  assert.equal(armed.prompt.kind, 'dice');
  assert.equal(armed.prompt.die, 'combatOriginal');
  assert.equal(shooter.health, 12, 'the original attack remains prevented while the optional shot awaits its roll');
});

test('attack prompts include the eligible card, equipment and armor reactions', () => {
  const s = game();
  const [p, other] = s.players;
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  p.hand = [
    'soldier.nervesOfSteel#0', 'field.circleStrafe#0', 'psych.dontPanic#0',
    'ceo.stopIt#0', 'bounty.protector#0',
  ];
  p.items = [
    { uid: 'robot', item: 'robot', charge: 1 },
    { uid: 'shotgun', item: 'assaultShotgun', ammo: 2 },
    { uid: 'bayonet', item: 'bayonet' },
  ];
  p.armor = { uid: 'armor', item: 'heavyArmor' };
  p.laika = 'board'; p.tissue = 1;

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'surprise' });

  const options = new Set(s.prompt.options.map((option) => option.id));
  const labels = new Map(s.prompt.options.map((option) => [option.id, option.label]));
  assert.equal(labels.get('item:shotgun'), '«Штурмовой дробовик»: сбросить все патроны (2) — 1 ранение чужому');
  assert.equal(labels.get('item:bayonet'), '«Штык»: положить поломку');
  assert.equal(labels.get('armorGuard'), '«Тяжёлая броня»: предотвратить атаку и потерять 1 здоровье');
  for (const id of ['card', 'strafe', 'panic', 'stopit', 'sentinel',
    'item:shotgun', 'item:bayonet', 'armorGuard']) assert.ok(options.has(id), id);
  for (const id of ['deact', 'pher', 'duck']) assert.ok(!options.has(id), id);
  assert.ok(options.has('no'));

  for (const [context, laika] of [['phase', 'board'], ['surprise', p.room]]) {
    const blocked = game();
    const [wearer] = blocked.players;
    const blockedIntruder = spawnIntruder(blocked, 'adult', wearer.room);
    assert.ok(blockedIntruder);
    wearer.hand = ['bounty.protector#0'];
    wearer.laika = laika;
    OPS.attack(blocked, {
      player: wearer.id, intruder: blockedIntruder.uid, cardId: 'bite', context,
    });
    assert.ok(!blocked.prompt?.options.some((option) => option.id === 'sentinel'),
      `Protector should not be offered for ${context} with Laika at ${laika}`);
  }

  const camo = game('redux', 3);
  const [wearer, recipient, alternate] = camo.players;
  const camoIntruder = spawnIntruder(camo, 'adult', wearer.room);
  wearer.armor = { uid: 'camo', item: 'bloodyCamouflage' };
  recipient.armor = { uid: 'camo-recipient', item: 'bloodyCamouflage' };
  const wearerHealth = wearer.health;
  const recipientHealth = recipient.health;
  const alternateHealth = alternate.health;
  OPS.attack(camo, { player: wearer.id, intruder: camoIntruder.uid, cardId: 'bite', context: 'phase' });
  assert.equal(camo.prompt.options.find((option) => option.id === 'armorRedirect')?.label,
    '«Кровавый камуфляж»: атака переходит на другого персонажа');
  assert.equal(answer(camo, wearer.id, camo.prompt.id, 'armorRedirect'), true);
  assert.equal(camo.prompt.kind, 'choice');
  assert.equal(camo.prompt.player, wearer.id);
  assert.equal(camo.prompt.title, 'Кого атакует чужой вместо вас?');
  assert.deepEqual(camo.prompt.options.map((option) => option.id), [String(recipient.id), String(alternate.id)]);
  assert.equal(answer(camo, wearer.id, camo.prompt.id, String(recipient.id)), true);
  assert.equal(wearer.health, wearerHealth);
  assert.ok(recipient.health < recipientHealth || recipient.wounds.length > 0);
  assert.equal(alternate.health, alternateHealth);
  assert.ok(camo.log.some((entry) => entry.text.includes('кровавый камуфляж — чужой атакует другого персонажа.')
    && entry.kind === 'minor'));
  assert.ok(!camo.prompt?.options.some((option) => option.id === 'armorRedirect'),
    'a redirected attack cannot be redirected repeatedly by the recipient');

  const singleCamo = game('redux');
  const [singleWearer, singleRecipient] = singleCamo.players;
  const singleIntruder = spawnIntruder(singleCamo, 'adult', singleWearer.room);
  singleWearer.armor = { uid: 'single-camo', item: 'bloodyCamouflage' };
  singleRecipient.armor = { uid: 'single-recipient-camo', item: 'bloodyCamouflage' };
  const singleWearerHealth = singleWearer.health;
  const singleRecipientHealth = singleRecipient.health;
  OPS.attack(singleCamo, {
    player: singleWearer.id, intruder: singleIntruder.uid, cardId: 'bite', context: 'phase',
  });
  assert.ok(singleCamo.prompt.options.some((option) => option.id === 'armorRedirect'));
  assert.equal(answer(singleCamo, singleWearer.id, singleCamo.prompt.id, 'armorRedirect'), true);
  assert.equal(singleWearer.health, singleWearerHealth);
  assert.ok(singleRecipient.health < singleRecipientHealth || singleRecipient.wounds.length > 0);
  assert.notEqual(singleCamo.prompt?.title, 'Кого атакует чужой вместо вас?');
  assert.ok(!singleCamo.prompt?.options.some((option) => option.id === 'armorRedirect'),
    'one redirect is enough when there is only one other character');
});

test('Duck and Cover redirects to the only other character or a selected one', () => {
  const single = game('redux');
  const [target, other] = single.players;
  const intruder = spawnIntruder(single, 'adult', target.room);
  assert.ok(intruder);
  target.hand = ['convict.duckAndCover#0'];
  other.hand = ['convict.duckAndCover#0'];
  const targetHealth = target.health;
  const otherHealth = other.health;

  OPS.attack(single, {
    player: target.id, intruder: intruder.uid, cardId: 'bite', context: 'phase',
  });
  assert.ok(single.prompt.options.some((option) => option.id === 'duck'));
  assert.equal(answer(single, target.id, single.prompt.id, 'duck'), true);
  assert.deepEqual(target.discard, ['convict.duckAndCover#0']);
  assert.deepEqual(other.hand, ['convict.duckAndCover#0']);
  assert.equal(target.health, targetHealth);
  assert.ok(other.health < otherHealth || other.wounds.length > 0);
  assert.ok(!single.prompt?.options.some((option) => option.id === 'duck'));
  assert.ok(single.log.some((entry) => entry.text.includes('«Пригнуться»: чужой атакует другого персонажа.')));

  const declined = game('redux');
  const [decliningTarget, stillTarget] = declined.players;
  const declinedIntruder = spawnIntruder(declined, 'adult', decliningTarget.room);
  assert.ok(declinedIntruder);
  decliningTarget.hand = ['convict.duckAndCover#0'];
  const beforeDecline = decliningTarget.health;
  OPS.attack(declined, {
    player: decliningTarget.id, intruder: declinedIntruder.uid, cardId: 'bite', context: 'phase',
  });
  assert.equal(answer(declined, decliningTarget.id, declined.prompt.id, 'no'), true);
  assert.deepEqual(decliningTarget.hand, ['convict.duckAndCover#0']);
  assert.ok(decliningTarget.health < beforeDecline || decliningTarget.wounds.length > 0);
  assert.equal(stillTarget.health, 12);

  const multiple = game('redux', 3);
  const [originalTarget, first, chosen] = multiple.players;
  const multiIntruder = spawnIntruder(multiple, 'adult', originalTarget.room);
  assert.ok(multiIntruder);
  originalTarget.hand = ['convict.duckAndCover#0'];
  first.hand = ['convict.duckAndCover#0'];
  const before = multiple.players.map((p) => ({ health: p.health, wounds: p.wounds.length }));

  OPS.attack(multiple, {
    player: originalTarget.id, intruder: multiIntruder.uid, cardId: 'bite', context: 'phase',
  });
  assert.equal(answer(multiple, originalTarget.id, multiple.prompt.id, 'duck'), true);
  assert.equal(multiple.prompt.kind, 'choice');
  assert.equal(multiple.prompt.player, originalTarget.id);
  assert.equal(multiple.prompt.title, 'Кого атакует чужой вместо вас?');
  assert.deepEqual(multiple.prompt.options, [
    { id: String(first.id), label: pname(first) },
    { id: String(chosen.id), label: pname(chosen) },
  ]);
  assert.equal(answer(multiple, originalTarget.id, multiple.prompt.id, String(first.id)), true);
  assert.ok(!multiple.prompt?.options.some((option) => option.id === 'duck'),
    'the redirected recipient cannot redirect the same attack again');
  assert.deepEqual(originalTarget.discard, ['convict.duckAndCover#0']);
  assert.deepEqual(first.hand, ['convict.duckAndCover#0']);
  assert.deepEqual(multiple.players.map((p, index) => p.wounds.length > before[index].wounds
    || p.health < before[index].health), [false, true, false]);
});

test('empty or broken equipment cannot be chosen as an attack defense', () => {
  const s = game('redux', 1);
  const [p] = s.players;
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  p.items = [
    { uid: 'empty-shotgun', item: 'assaultShotgun', ammo: 0 },
    { uid: 'broken-shotgun', item: 'assaultShotgun', ammo: 2, broken: true },
    { uid: 'broken-bayonet', item: 'bayonet', broken: true },
  ];

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase' });

  const options = s.prompt?.options || [];
  assert.ok(!options.some((option) => option.id.startsWith('item:')));
});

test('Assault Shotgun spends all its ammo, wounds an Adult once, and prevents its attack', () => {
  const s = game('redux', 1);
  const [p] = s.players;
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  const shotgun = { uid: 'shotgun', item: 'assaultShotgun', ammo: 3 };
  p.items = [shotgun];
  const health = p.health;
  const wounds = [...p.wounds];

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase' });
  assert.ok(s.prompt.options.some((option) => option.id === 'item:shotgun'));
  assert.equal(answer(s, p.id, s.prompt.id, 'item:shotgun'), true);

  assert.equal(shotgun.ammo, 0);
  assert.equal(it.hits, 1);
  assert.equal(p.health, health);
  assert.deepEqual(p.wounds, wounds);
  assert.ok(s.log.some((entry) => entry.text.includes('«Штурмовой дробовик» — атака предотвращена.')
    && entry.kind === 'good'));
});

test('Redux Stop It is unavailable when the Robot has no energy', () => {
  const s = game('redux', 1, 'combat-attack-routing', 'redux');
  const [p] = s.players;
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  p.hand = ['ceo.stopIt#0'];
  p.items = [{ uid: 'robot', item: 'robot', charge: 0 }];

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'surprise' });

  assert.ok(!s.prompt?.options.some((option) => option.id === 'stopit'));
});

test('Original Stop It ignores the attack without requiring or spending Robot energy', () => {
  for (const charge of [0, 1]) {
    const s = game('redux', 1);
    const [p] = s.players;
    const it = spawnIntruder(s, 'adult', p.room);
    assert.ok(it);
    p.hand = ['ceo.stopIt#0'];
    p.items = [{ uid: 'robot', item: 'robot', charge }];
    const health = p.health;
    const wounds = [...p.wounds];

    OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase' });
    assert.ok(s.prompt.options.some((option) => option.id === 'stopit'));
    assert.equal(answer(s, p.id, s.prompt.id, 'stopit'), true);

    assert.deepEqual(p.removedCards, ['ceo.stopIt#0']);
    assert.equal(p.items[0].charge, charge);
    assert.equal(p.health, health);
    assert.deepEqual(p.wounds, wounds);
  }
});

test('choosing another reaction does not also resolve Stop It', () => {
  const s = game('redux', 1);
  const [p] = s.players;
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  p.hand = ['ceo.stopIt#0', 'android.deactivation#0'];
  p.items = [{ uid: 'robot', item: 'robot', charge: 1 }];
  const health = p.health;

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'phase' });
  assert.ok(s.prompt.options.some((option) => option.id === 'stopit'));
  assert.ok(s.prompt.options.some((option) => option.id === 'deact'));
  assert.equal(answer(s, p.id, s.prompt.id, 'deact'), true);

  assert.deepEqual(p.hand, ['ceo.stopIt#0']);
  assert.ok(!p.removedCards?.includes('ceo.stopIt#0'));
  assert.deepEqual(p.discard, ['android.deactivation#0']);
  assert.equal(p.items[0].charge, 1);
  assert.equal(p.health, health);
  assert.deepEqual(p.wounds, []);
});

test('surprise-only Pheromones and shared-room Duck and Cover have separate gates', () => {
  const s = game('redux');
  const [p] = s.players;
  const it = spawnIntruder(s, 'adult', p.room);
  assert.ok(it);
  p.hand = ['xeno.pheromones#0', 'convict.duckAndCover#0'];
  p.tissue = 1;

  OPS.attack(s, { player: p.id, intruder: it.uid, cardId: 'bite', context: 'surprise' });

  const surpriseOptions = new Set(s.prompt.options.map((option) => option.id));
  assert.ok(surpriseOptions.has('pher'));
  assert.ok(surpriseOptions.has('duck'));

  const phase = game('redux');
  const [phaseTarget] = phase.players;
  const phaseIntruder = spawnIntruder(phase, 'adult', phaseTarget.room);
  assert.ok(phaseIntruder);
  phaseTarget.hand = ['xeno.pheromones#0', 'convict.duckAndCover#0'];
  phaseTarget.tissue = 1;
  OPS.attack(phase, {
    player: phaseTarget.id, intruder: phaseIntruder.uid, cardId: 'bite', context: 'phase',
  });
  const phaseOptions = new Set(phase.prompt.options.map((option) => option.id));
  assert.ok(!phaseOptions.has('pher'));
  assert.ok(phaseOptions.has('duck'));

  const noSample = game('redux');
  const [noSampleTarget] = noSample.players;
  const noSampleIntruder = spawnIntruder(noSample, 'adult', noSampleTarget.room);
  assert.ok(noSampleIntruder);
  noSampleTarget.hand = ['xeno.pheromones#0'];
  noSampleTarget.tissue = 0;
  OPS.attack(noSample, {
    player: noSampleTarget.id, intruder: noSampleIntruder.uid, cardId: 'bite', context: 'surprise',
  });
  assert.ok(!noSample.prompt?.options.some((option) => option.id === 'pher'));

  const alone = game('redux', 1);
  const [solo] = alone.players;
  const soloIntruder = spawnIntruder(alone, 'adult', solo.room);
  assert.ok(soloIntruder);
  solo.hand = ['convict.duckAndCover#0'];
  OPS.attack(alone, {
    player: solo.id, intruder: soloIntruder.uid, cardId: 'bite', context: 'surprise',
  });
  assert.ok(!alone.prompt?.options.some((option) => option.id === 'duck'));
});

test('a Voidseeder Lair cannot make a character attack', () => {
  const s = game('voidseeders', 1);
  const p = s.players[0];
  const it = spawnVoid(s, 'lair', p.room);
  assert.ok(it);
  const deck = [...s.attackDeck];
  const discard = [...s.attackDiscard];

  OPS.attack(s, { player: p.id, intruder: it.uid, context: 'phase', noReaction: true });

  assert.deepEqual(s.attackDeck, deck);
  assert.deepEqual(s.attackDiscard, discard);
  assert.equal(s.queue.length, 0);
});
