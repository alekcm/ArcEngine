import { CHARACTERS } from '../shared/data/cards.mjs';
import { createGame } from '../shared/engine/setup.mjs';
import { answer, OPS } from '../shared/engine/core.mjs';
function rnd(n) { return Math.floor(Math.random() * n); }
function pickAnswer(p) {
    switch (p.kind) {
        case 'choice': { const ok = p.options.filter(o => !o.disabled); if (!ok.length) return p.cancel ? 'cancel' : null; return ok[rnd(ok.length)].id; }
        case 'room': return p.rooms[rnd(p.rooms.length)];
        case 'cards': { const n = p.min + rnd(p.max - p.min + 1); const c = [...p.cards].sort(() => Math.random() - 0.5); return c.slice(0, n); }
        case 'info': return 'ok';
        case 'turn': { const ok = p.actions.filter(a => a.enabled); return { action: ok[rnd(ok.length)].id }; }
        case 'dice': return 'roll';
        case 'ack': return 'ok';
        case 'bag': return 'draw';
        default: return 'ok';
    }
}
let ipTurns = 0, fxN = 0, fails = 0, ipGames = 0, kinds = {};
const o1 = OPS['ip.turn']; OPS['ip.turn'] = s => { ipTurns++; return o1(s); };
const o2 = OPS['ip.play']; OPS['ip.play'] = (s, st) => { const k = String(st.answer).split(':')[0]; kinds[k] = (kinds[k] || 0) + 1; return o2(s, st); };
const ALL = Object.keys(CHARACTERS);
for (let i = 0; i < Number(process.argv[2] || 40); i++) {
    const n = 2 + (i % 3); const chars = Array.from({ length: n }, (_, k) => ALL[(i * 5 + k * 7) % ALL.length]);
    let state;
    try {
        state = createGame({ seed: 'ip' + i, mode: i % 2 ? 'random' : 'original', rules: 'original', intruderPlayer: true, players: chars.map((c, k) => ({ name: 'P' + k, charId: c })) });
        let steps = 0;
        while (!state.result && steps < 6000) {
            if (!state.prompt) throw new Error('no prompt; queue=' + JSON.stringify(state.queue.slice(0, 3)));
            const pr = state.prompt; const a = pickAnswer(pr);
            if (!answer(state, pr.player, pr.id, a)) throw new Error('rejected ' + JSON.stringify(pr).slice(0, 300) + ' -> ' + JSON.stringify(a));
            steps++;
        }
        if (!state.result) throw new Error('unfinished round=' + state.round + ' prompt=' + JSON.stringify(state.prompt).slice(0, 200));
        if (state.intruderPlayer && state.intruderPlayer.active) ipGames++;
    } catch (e) { fails++; console.log('FAIL ip' + i, e.stack.split('\n').slice(0, 4).join('\n')); if (state) console.log('  last log:', state.log.slice(-6).map(l => l.text).join(' / ')); }
}
console.log('games with active IP', ipGames, 'ip turns', ipTurns, 'actions', kinds, 'fails', fails);
