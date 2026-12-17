// round21.test.mjs — the five remarks made at the table after the twentieth round.
//   node --test nemesis/tools/round21.test.mjs
//   * a pass must be confirmable without ticking a card first ("Подтвердить" was dead until a card
//     was selected and un-selected again);
//   * the event card in the journal reads as three lines inside one card — intruder movement, the
//     effect of the card, and the dice it asks for — not as one wall of printed text;
//   * the event card is dealt face down, anybody at the table may turn it over, and "Готово" only
//     opens after that;
//   * a room that has not been revealed must never be named ("Бросок шума — Пожарный пост [003]"
//     named a tile that was still lying face down);
//   * a character who just walked into a room may walk straight back through the door that closed
//     behind them (the closed door used to make the room unreachable).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGame } from '../shared/engine/setup.mjs';
import { answer, next, run, roomName } from '../shared/engine/core.mjs';
import { eventLogLines } from '../shared/engine/events.mjs';
import { EVENT_CARDS } from '../shared/data/cards.mjs';
import { viewFor } from '../shared/view.mjs';
import { ROOM_TILES } from '../shared/ship.mjs';

function fresh(ui = {}) {
    const state = createGame({
        seed: 'round21', mode: 'original', draft: false,
        players: [{ name: 'Alpha', charId: 'soldier' }, { name: 'Beta', charId: 'scout' }],
        ui,
    });
    state.queue = []; state.prompt = null; state.resume = null; state.result = null;
    state.phase = 'player'; state.current = 0; state.firstPlayer = 0;
    state.seating = state.players.map(p => p.id); state.turnCursor = 0; state.actionsLeft = 2;
    state.players.forEach(p => { p.room = '011'; p.status = 'active'; });
    return state;
}
const clientFile = (name) => fs.readFileSync(new URL('../client/' + name, import.meta.url), 'utf8');

test('R21-01: a pass is confirmed without picking a card first', () => {
    const s = fresh();
    s.players[0].hand = s.players[0].deck.splice(0, 2);
    next(s, { op: 'pass.discard', player: 0 });
    run(s);
    assert.equal(s.prompt && s.prompt.kind, 'cards');
    assert.equal(s.prompt.min, 0, 'ни одной карты сбрасывать не обязательно');
    assert.equal(s.prompt.max, s.players[0].hand.length);
    const id = s.prompt.id;
    assert.equal(answer(s, 0, id, []), true, 'пустой выбор принимается сразу');
    // The button itself: disabled only when something HAS to be picked.
    const app = clientFile('app.js');
    assert.ok(app.includes("id=\"cardsOk\"' + (needPick ? ' disabled' : '')"), 'кнопка активна, если min = 0');
});

test('PASS-CONTAM-01: nothing selected — every card, contamination included, stays in hand', () => {
    const s = fresh();
    const actionCard = s.players[0].deck.splice(0, 1)[0];
    const contam1 = 'contam#1';
    const contam2 = 'contam#2';
    s.players[0].hand = [actionCard, contam1, contam2];

    next(s, { op: 'pass.discard', player: 0 });
    run(s);
    assert.equal(s.prompt && s.prompt.kind, 'cards');
    assert.match(s.prompt.title, /в том числе заражения/);
    // Player selects nothing ([]): deselected cards are kept — contamination is not swept away.
    answer(s, 0, s.prompt.id, []);
    run(s);

    assert.deepEqual(s.players[0].hand, [actionCard, contam1, contam2], 'the whole hand is kept');
    assert.deepEqual(s.players[0].discard, [], 'nothing was discarded');
});

test('PASS-CONTAM-02: only the selected cards leave the hand, contamination included', () => {
    const s = fresh();
    const actionCard = s.players[0].deck.splice(0, 1)[0];
    const contam1 = 'contam#3';
    const contam2 = 'contam#4';
    s.players[0].hand = [actionCard, contam1, contam2];

    next(s, { op: 'pass.discard', player: 0 });
    run(s);
    // Player selects the action card and one contamination; the other contamination stays.
    answer(s, 0, s.prompt.id, [actionCard, contam1]);
    run(s);

    assert.deepEqual(s.players[0].hand, [contam2], 'the deselected contamination stays in hand');
    assert.ok(s.players[0].discard.includes(actionCard));
    assert.ok(s.players[0].discard.includes(contam1));
    assert.ok(!s.players[0].discard.includes(contam2));
});

test('PASS-CONTAM-03: every Pass offers the same window — a pod, the technical corridors, the forced pass', () => {
    // Waiting inside an escape pod is a Pass: the player chooses, contamination is not swept.
    {
        const s = fresh();
        const p = s.players[0];
        p.hand = ['contam#11', s.players[0].deck.splice(0, 1)[0]];
        s.pods = [{ num: 1, section: 'A', occupants: [p.id], launched: false, removed: false, locked: false }];
        p.pod = 1;
        next(s, { op: 'pod.turn', player: 0 });
        run(s);
        assert.equal(s.prompt.kind, 'choice');
        answer(s, 0, s.prompt.id, 'wait');
        run(s);
        assert.equal(s.prompt.kind, 'cards', 'the pod Pass opens the ordinary discard window');
        assert.match(s.prompt.title, /в том числе заражения/);
        answer(s, 0, s.prompt.id, []);
        run(s);
        assert.ok(p.hand.includes('contam#11'), 'the deselected contamination stays');
    }
    // The forced Pass after «Ещё одну вещь» does the same.
    {
        const s = fresh();
        const p = s.players[0];
        p.hand = ['contam#12'];
        p.justOneMore = true;
        next(s, { op: 'turn.end' });
        run(s);
        assert.equal(s.prompt.kind, 'cards');
        answer(s, 0, s.prompt.id, []);
        run(s);
        assert.ok(p.hand.includes('contam#12'));
    }
});

test('R21-02: the event is logged as movement / effect / dice inside one card', () => {
    const ev = EVENT_CARDS.find(e => e.id === 'bulkheadsOpen');
    const lines = eventLogLines(ev);
    assert.equal(lines[0], '📜 Событие: «Переборки открыты».');
    // The printed movement band ends with the tie-break, so the journal line carries it too.
    assert.equal(lines[1], 'Движение чужих: Все чужие движутся к ближайшему персонажу. При равенстве — персонаж с наименьшим числом карт в руке, затем по порядку хода.');
    assert.equal(lines[2], 'Эффект: Откройте все двери (кроме уничтоженных).');
    assert.equal(lines[3], 'Встреча: Каждый персонаж без карт действий в руке разрешает встречу по порядку хода.');

    // A card that spawns an intruder says so in its effect line, not in a separate card.
    const eggs = eventLogLines(EVENT_CARDS.find(e => e.id === 'eggProtection'));
    assert.ok(eggs.some(l => l.startsWith('Эффект: ') && /Дрон появляется/.test(l)), 'появление чужого — в эффекте');
    assert.ok(eggs.some(l => l.startsWith('Бросок кубика: ')), 'и требование броска — отдельной строкой');

    // Every event card answers all three questions.
    for (const e of EVENT_CARDS) {
        const L = eventLogLines(e);
        assert.ok(L.some(x => x.startsWith('Движение чужих: ')), e.id + ': строка движения');
        // The last line is whatever the card really asks for: a Noise die, an Encounter, or nothing.
        // A card whose only other sentence is the movement (On the Hunt) has no separate effect line.
        assert.ok(L.length === 3 || L.length === 4, e.id + ': заголовок и две-три строки');
        assert.match(L[L.length - 1], /^(Бросок кубика: |Встреча: |Броска кубика нет\.$)/, e.id + ': строка требования');
        assert.ok(L.every(x => !x.includes('\n')), e.id + ': строки разделены переводом строки, а не внутри строки');
    }

    // One journal entry, three lines: the player reads it as one card of the log.
    const s = fresh();
    next(s, { op: 'event.reveal', id: 'bulkheadsOpen' });
    run(s);
    const entry = s.log.filter(l => l.kind === 'event' && l.text.startsWith('📜 Событие')).pop();
    assert.ok(entry, 'событие попало в журнал');
    const parts = entry.text.split('\n');
    assert.equal(parts.length, 4, 'заголовок + три строки');
    assert.ok(parts[1].startsWith('Движение чужих: ') && parts[2].startsWith('Эффект: ') && parts[3].startsWith('Встреча: '));
    // The log panel keeps the line breaks instead of flattening them into one paragraph.
    assert.match(clientFile('style.css'), /#log \.l \{[^}]*white-space: pre-line/);
});

test('R21-03: the event card lies face down and anybody may turn it over', () => {
    const s = fresh({ eventAck: true });
    next(s, { op: 'event.reveal', id: 'damage' });
    run(s);
    assert.equal(s.prompt && s.prompt.kind, 'ack');
    assert.equal(!!s.prompt.flipped, false, 'карта лежит рубашкой вниз');
    const id = s.prompt.id;
    assert.equal(answer(s, 0, id, 'ok'), false, 'лицом вниз «Готово» не принимается');
    assert.equal(answer(s, 'host', id, 'all'), false, 'даже ведущий не пропускает непрочитанную карту');

    // The flip is a table action: it changes the prompt every screen sees.
    s.prompt.flipped = true;
    assert.equal(viewFor(s, 0).prompt.flipped, true);
    assert.equal(viewFor(s, 1).prompt.flipped, true);
    assert.equal(answer(s, 0, id, 'ok'), true);
    assert.deepEqual(s.prompt.acked, [0]);

    const app = clientFile('app.js');
    assert.ok(app.includes("id=\"ackFlip\""), 'рубашка кликабельна');
    assert.ok(app.includes("net.send({ t: 'flip' })"), 'клиент шлёт переворот');
    assert.ok(app.includes('Сначала переверните карту события.'), 'подсказка до переворота');
    assert.ok(fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8').includes("case 'flip':"), 'сервер принимает переворот от любого игрока');
});

test('R21-04: a room nobody has revealed is never named', () => {
    const s = fresh();
    const slot = Object.keys(s.ship.rooms).find(id => s.ship.rooms[id].kind === 'slot1' && !s.ship.rooms[id].tech);
    const tileName = ROOM_TILES[s.secret.tiles[slot]].name;
    assert.equal(roomName(s, slot), '??? [' + slot + ']', 'до разведки — только номер');

    // A noise roll in that room asks for the die without naming the tile.
    s.players[0].room = slot;
    next(s, { op: 'noise.roll', player: 0, room: slot });
    run(s);
    assert.equal(s.prompt && s.prompt.kind, 'dice');
    assert.match(s.prompt.title, new RegExp('\\?\\?\\? \\[' + slot + '\\]$'), 'в заголовке броска — ???');
    assert.ok(!s.prompt.title.includes(tileName), 'имя неисследованной комнаты не прозвучало');
    assert.equal(s.prompt.room, slot, 'клиент знает комнату и сам решит, когда её называть');
    assert.equal(viewFor(s, 1).prompt.room, slot, 'и у остальных экранов есть id комнаты для той же маски');

    // Once the tile lies face up on the table the name is spoken again.
    s.prompt = null; s.resume = null; s.pendingRoll = null; s.queue = [];
    s.roomState[slot].explored = true;
    s.roomState[slot].tile = s.secret.tiles[slot];
    next(s, { op: 'noise.roll', player: 0, room: slot });
    run(s);
    assert.ok(s.prompt.title.includes(tileName), 'разведанная комната называется своим именем');

    // The client keeps the same rule while the scene is frozen for the die: the die prompt names a
    // room only when the room's shell is already built on the table.
    const app = clientFile('app.js');
    assert.ok(app.includes('function diceTitleMask'), 'маска заголовка броска на клиенте');
    assert.ok(app.includes("'??? [' + pr.room + ']'"), 'клиент подставляет ??? для неразвёрнутой комнаты');
    assert.ok(clientFile('dice.js').includes('(opts && opts.title)'), 'DiceUI принимает заголовок с маской');
});

test('R21-05: a closed door blocks ordinary movement and remains closed', () => {
    const s = fresh();
    const p = s.players[0];
    for (const id of ['003', '007']) {
        s.roomState[id].explored = true;
        s.roomState[id].tile = s.secret.tiles[id];
    }
    p.room = '003';
    s.ship.corridors['003-007'].door = 'closed';   // the exploration token closed it behind the character
    next(s, { op: 'move.start', player: 0 });
    run(s);
    assert.equal(s.prompt && s.prompt.kind, 'room');
    assert.ok(!s.prompt.rooms.includes('007'), 'нельзя выбрать комнату за закрытой дверью');
    assert.equal(p.room, '003', 'персонаж остаётся в исходной комнате');
    assert.equal(s.ship.corridors['003-007'].door, 'closed', 'движение не открывает дверь автоматически');
});

test('R21-06: an explicit mutation passage crosses a closed door without opening it', () => {
    const s = fresh(), p = s.players[0];
    for (const id of ['003', '007']) {
        s.roomState[id].explored = true;
        s.roomState[id].tile = s.secret.tiles[id];
    }
    p.room = '003';
    s.ship.corridors['003-007'].door = 'closed';
    next(s, { op: 'move.start', player: p.id, preserveDoor: true, noNoise: true, then: { op: 'noop' } });
    run(s);
    assert.ok(s.prompt.rooms.includes('007'), 'разрешённый эффект показывает комнату за закрытой дверью');
    assert.equal(answer(s, p.id, s.prompt.id, '007'), true);
    run(s);
    assert.equal(p.room, '007', 'персонаж проходит по исключению эффекта');
    assert.equal(s.ship.corridors['003-007'].door, 'closed', 'дверь остаётся закрытой');
});
