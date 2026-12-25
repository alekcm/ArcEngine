// WIP, untested: full-decision rollout planner. Not wired into the bot.
// Full-decision rollout planner: each choice is scored by playing the rest of the game with the baseline bot.
import { apply, options, actingSeat } from '../../shared/engine/core.mjs';
import { viewFor } from '../../shared/view.mjs';
import { botCommand, cheapestPayment } from '../../shared/bots.mjs';
import { comboError } from '../../shared/engine/fight.mjs';

export const CFG = { K: Number(process.env.K || 4), MAXC: Number(process.env.MAXC || 24), ROLL_CAP: 1500 };

// Alternatives for a decision. The baseline command is always included.
function alternatives(st, base) {
  const view = viewFor(st, 0), me = view.players[0];
  const out = [base];
  const add = (c) => { if (!out.some(x => JSON.stringify(x) === JSON.stringify(c))) out.push(c); };
  const t = view.turn, o = options(st, 0);
  if (st.fight) {
    if (base.t !== 'combo') return out;
    const hand = me.hand, seen = new Set(); let n = 0;
    const dfs = (chain, rest) => {
      if (n >= CFG.MAXC) return;
      if (chain.length) {
        const k = chain.join(',');
        if (!seen.has(k) && !comboError(view, me, chain, {})) { seen.add(k); n++; add({ t: 'combo', ids: chain.slice() }); }
      }
      if (chain.length >= 5) return;
      for (const id of rest) dfs([...chain, id], rest.filter(x => x !== id));
    };
    dfs([], hand);
    return out;
  }
  if (!t || t.seat !== 0 || t.phase !== 1) return out;
  if (!t.afterExplore) {
    for (const m of (o.moves || [])) {
      if (m.via != null || m.err) continue;
      const pay = cheapestPayment(view, me, m.to, m.portalPath || null);
      if (!pay) continue;
      add({ t: 'move', to: m.to, cards: pay.cards, gold: pay.gold, ...(m.portalPath ? { route: m.portalPath } : {}) });
    }
  }
  for (const x of (o.phase2 || [])) {
    if (x.err) continue;
    if (x.id === 'legend') add({ t: 'legend' });
    if (x.id === 'fight') add({ t: 'fight' });
    if (x.id === 'skFight') add({ t: 'skFight' });
  }
  if (o.loc && !o.loc.err) add({ t: 'loc' });
  return out;
}

function progress(st) {
  const p = st.players[0];
  return 10 * (p.trophies || []).length + 5 * (p.monstersDefeated || 0);
}

function rollout(st, cmd, k) {
  const c = structuredClone(st);
  c.rng = (st.rng + 7919 * (k + 1)) | 0;
  let rs = (st.rng ^ (k * 2654435761)) >>> 0;
  const rand = () => { rs = (rs * 1103515245 + 12345) >>> 0; return rs / 4294967296; };
  if (apply(c, 0, cmd).ok === false) return null;
  for (let i = 0; i < CFG.ROLL_CAP && c.stage !== 'over'; i++) {
    if (actingSeat(c) !== 0) { if (c.stage === 'over') break; }
    const b = botCommand(viewFor(c, 0), { options: options(c, 0), rand });
    if (!b) break;
    if (apply(c, 0, b).ok === false) break;
  }
  return { win: c.stage === 'over' && c.winner === 0, prog: progress(c) };
}

/** Pick the command with the best mean rollout outcome (common random numbers across candidates). */
export function planCommand(st, base) {
  const cands = alternatives(st, base);
  if (cands.length < 2) return base;
  let best = null;
  for (const cmd of cands) {
    let s = 0, ok = 0;
    for (let k = 0; k < CFG.K; k++) {
      const o = rollout(st, cmd, k);
      if (!o) { s = -1e9; break; }
      s += (o.win ? 1000 : 0) + o.prog; ok++;
    }
    const v = s / Math.max(1, ok);
    if (!best || v > best.v) best = { cmd, v };
  }
  return best.cmd;
}
