import { createGame, apply, options, actingSeat } from '../../shared/engine/core.mjs';
import { viewFor } from '../../shared/view.mjs';
import { botCommand } from '../../shared/bots.mjs';
import { normalizeLobbyExp } from '../../shared/data/rules-data.mjs';
import { planCommand, CFG } from './planner.mjs';
const [from, to, diff = 'easy'] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4] || 'easy'];
const PLAN = process.env.PLAN !== '0';
const exp = normalizeLobbyExp(['legendary', `legendary:solo:${diff}`]);
for (let seed = from; seed <= to; seed++) {
  let r = seed * 7919 + 13;
  const rand = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
  const st = createGame({ seed, players: [{ name: 'B', school: 'wolf', bot: 1 }], exp });
  let planned = 0;
  for (let i = 0; i < 4000 && st.stage !== 'over'; i++) {
    if (actingSeat(st) !== 0) break;
    const base = botCommand(viewFor(st, 0), { options: options(st, 0), rand });
    if (!base) break;
    let cmd = base;
    if (PLAN && base.t !== 'answer') { cmd = planCommand(st, base); planned++; }
    if (apply(st, 0, cmd).ok === false) { apply(st, 0, base); }
    if (st.lost) break;
  }
  const p = st.players[0];
  console.log(JSON.stringify({ seed, win: st.stage === 'over' && st.winner === 0, turns: p.turns, trophies: (p.trophies || []).length, planned }));
}
