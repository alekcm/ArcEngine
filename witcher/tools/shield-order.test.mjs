// «Порядок щитов»: щит, который ведьмак получил своей комбинацией, обязан ловить удар монстра в
// том же раунде; барьер чародея — так же, и по правилам он живёт до конца следующего хода монстра.
// Правила: База.md#page-23 (щит, затем колода, затем рука), с. 25 (ход монстра), Чародеи.md#page-7
// (барьер: −1 урона за единицу в следующем ходу противника, обнуляется в конце этого хода).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, apply } from '../shared/engine/core.mjs';
import { push, run } from '../shared/engine/flow.mjs';
import { CARDS } from '../shared/engine/util.mjs';
import { comboError } from '../shared/engine/fight.mjs';
import { resolvePrompts } from './test-helpers.mjs';

const ok = (r) => assert.ok(r.ok, r.err);

/** Answer every prompt by its first option / first cards until the table is idle again. */
function drain(st) {
    for (let i = 0; i < 80 && st.prompt; i++) {
        const pr = st.prompt;
        const cmd = pr.kind === 'cards' || pr.kind === 'dice'
            ? { t: 'answer', ids: (pr.ids || []).slice(0, pr.min || 0) }
            : { t: 'answer', choice: (pr.options || []).find(o => !o.disabled)?.id };
        ok(apply(st, pr.seat, cmd));
        run(st);
    }
}

/** Start a monster fight in the player's location. `track` — with the monster's track token. */
function fight({ seed = 5, school = 'wolf', mon = 'MON-01', track = true, balance = 'classic', shield = null, exp = [] } = {}) {
    const st = createGame({ seed, exp, balance, players: [{ name: 'Я', school }] });
    if (st.prompt) resolvePrompts(st, apply);
    const p = st.players[0];
    p.skills.defense = 4;
    p.skills.combat = 3;
    const slot = st.slots.find(s => s.mon);
    slot.mon = mon;
    p.loc = slot.token;
    st.turn.moved = true;
    // The first turn of a monster fight: with a track token the witcher goes first (База.md p. 24).
    if (track) p.trackTokens[slot.terrain] = true; else delete p.trackTokens[slot.terrain];
    if (shield != null) p.shield = shield;
    ok(apply(st, 0, { t: 'fight' }));
    run(st); drain(st);
    return { st, p, f: st.fight };
}

/** The first card that gives `n` shield on its own and can be played as a one-card combo. */
function shieldCard(st, p, n = 2, field = 'shield') {
    for (const c of Object.values(CARDS)) {
        if ((c.fx[field] || 0) < n || c.starter) continue;
        if (!p.hand.includes(c.id)) p.hand.push(c.id);
        if (!comboError(st, p, [c.id])) return c.id;
        p.hand.splice(p.hand.indexOf(c.id), 1);
    }
    assert.fail(`нет карты с ${field} ${n}`);
}

/** Play a one-card combo and let the round finish (the monster's turn included). */
function combo(st, p, id) {
    if (!p.hand.includes(id)) p.hand.push(id);
    const mark = st.log.length;
    ok(apply(st, 0, { t: 'combo', ids: [id] }));
    run(st); drain(st);
    return st.log.slice(mark).map(l => l.t).join('\n');
}

const life = (p) => p.deck.length + p.hand.length;
const damageIn = (text) => Number((/получает (\d+) урона/.exec(text) || [])[1] || 0);
/** Cards the attack itself cost (deck discards + the hand discards it names). */
function cardsLost(text) {
    const deck = Number((/сбрасывает (\d+) карт\(ы\) с верха колоды/.exec(text) || [])[1] || 0);
    const m = /сбрасывает из руки: ([^\n]+)/.exec(text);
    return deck + (m ? (m[1].match(/«/g) || []).length : 0);
}

test('монстр бьёт первым: его удар приходит до комбинации, а щиты комбинации ловят следующий', () => {
    const { st, p } = fight({ mon: 'MON-01' });
    const text0 = st.log.map(l => l.t).join('\n');
    assert.match(text0, /Монстр бьёт первым: сначала его атака, затем комбинация ведьмака/);
    assert.ok(text0.indexOf('получает') > 0, 'первый ход битвы — удар монстра');
    assert.equal(text0.indexOf('разыгрывает комбинацию'), -1, 'комбинации до этого удара ещё не было');
    // The first blow of the battle hits the cards: the witcher has not played a combo yet.
    p.shield = 0;
    const id = shieldCard(st, p, 2);
    st.fight.life.unshift('MON-ATK-08');            // the next revealed attack: 2 or 4 damage
    const text = combo(st, p, id);
    const dmg = damageIn(text);
    assert.ok(dmg > 0, 'в этом же раунде монстр бьёт ещё раз — уже после комбинации');
    assert.match(text, /щит 0 → 2 \(комбинация\)/, 'щит пришёл раньше следующей атаки');
    assert.ok(text.indexOf('щит 0 → 2') < text.indexOf('получает'), 'в логе щит раньше удара');
    assert.equal(p.shield, Math.max(0, 2 - dmg), 'удар съел щит, а не карты');
    assert.equal(cardsLost(text), Math.max(0, dmg - 2), 'в карты ушёл только остаток урона');
});

test('порядок один и тот же с жетоном следа и без него: первым бьёт монстр', () => {
    for (const track of [true, false]) {
        const { st } = fight({ mon: 'MON-01', track });
        const text = st.log.map(l => l.t).join('\n');
        assert.match(text, /Монстр бьёт первым/, `жетон следа: ${track}`);
        assert.doesNotMatch(text, /ведьмак ходит первым/, `жетон следа: ${track} — печатное «первым ходит ведьмак» подчинено порядку боя`);
        assert.ok(text.indexOf('получает') > 0, `жетон следа: ${track} — монстр атаковал первым`);
        assert.equal(text.indexOf('разыгрывает комбинацию'), -1, `жетон следа: ${track} — до комбинации`);
    }
});

test('щит живёт между раундами: следующий удар снимает его, а не карты', () => {
    const { st, p } = fight({ mon: 'MON-01' });
    p.shield = 2;
    const mark = st.log.length;
    st.fight.life.unshift('MON-ATK-08');
    st.fight.stage = 'busy';
    push(st, { op: 'monsterTurn', fight: 1 });
    run(st); drain(st);
    const text = st.log.slice(mark).map(l => l.t).join('\n');
    const dmg = damageIn(text);
    assert.ok(dmg > 0, 'монстр атаковал');
    assert.match(text, /щит −\d+ \(осталось \d+\)/, 'в логе видно, сколько урона ушло в щит');
    assert.equal(p.shield, Math.max(0, 2 - dmg));
    assert.equal(cardsLost(text), Math.max(0, dmg - 2), 'щит покрыл всё, что смог');
});

test('барьер чародея: 4 барьера и удар в 4 — весь урон уходит в барьер', () => {
    const { st, p } = fight({ school: 'otar', mon: 'MON-01' });
    p.barrier = 4;
    const before = life(p), energy = p.shield;
    st.fight.turn = 'monster';
    push(st, { op: 'hurtWitcher', n: 4, notAttack: true });
    run(st); drain(st);
    assert.equal(p.barrier, 0, 'барьер поглотил все 4');
    assert.equal(life(p), before, 'ни одна карта не потеряна');
    assert.equal(p.shield, energy, 'энергия не тронута');
    assert.match(st.log.map(l => l.t).join('\n'), /барьер поглощает 4 урона/);
});

test('барьер чародея: комбинация даёт барьер, атака монстра в тот же раунд его тратит', () => {
    const { st, p } = fight({ school: 'otar', mon: 'MON-01' });
    p.barrier = 0;
    const id = shieldCard(st, p, 2, 'barrier');
    st.fight.life.unshift('MON-ATK-08');            // a known attack: 2 or 4 damage
    const text = combo(st, p, id);
    assert.match(text, /барьер \+2/i, 'барьер поднят до атаки монстра');
    const absorbed = Number((/барьер поглощает (\d+) урона/.exec(text) || [])[1] || 0);
    const total = damageIn(text) + absorbed;
    assert.equal(absorbed, 2, 'барьер снял 2 урона с атаки');
    assert.equal(cardsLost(text), Math.max(0, total - 2), 'остаток урона ушёл в карты');
});

test('барьер обнуляется в конце хода монстра, даже неиспользованный', () => {
    const { st, p } = fight({ school: 'otar', mon: 'MON-01' });
    p.barrier = 3;
    const mark = st.log.length;
    // The monster's turn attacks once for 1: one barrier unit is spent, the rest must still go.
    st.fight.turn = 'monster';
    push(st, { op: 'hurtWitcher', n: 1, notAttack: true }, { op: 'afterMonsterTurn' });
    run(st); drain(st);
    assert.equal(p.barrier, 0, 'после хода монстра барьер нулевой');
    const text = st.log.slice(mark).map(l => l.t).join('\n');
    assert.match(text, /барьер поглощает 1 урона \(осталось 2\)/);
    assert.match(text, /барьер \(2\) обнуляется/);
});

test('урон чародею в бою не понижает энергию: он идёт в карты (Чародеи, с. 6)', () => {
    const { st, p } = fight({ school: 'otar', mon: 'MON-01' });
    p.shield = 3;
    p.barrier = 0;
    const before = life(p);
    st.fight.turn = 'monster';
    push(st, { op: 'hurtWitcher', n: 2, notAttack: true });
    run(st); drain(st);
    assert.equal(p.shield, 3, 'энергия не понижается уроном в бою');
    assert.equal(life(p), before - 2, 'урон ушёл в карты');
});
