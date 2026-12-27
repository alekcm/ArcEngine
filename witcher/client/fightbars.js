// Fight table pieces shared by the battle screen and the bet window: the witcher art taken from
// the character plates, and the bars (health, armour/energy) with their previews.
import { esc } from './cards.js';
import { isMage } from '/shared/data/rules-data.mjs';
import { maxShield } from '/shared/engine/util.mjs';

// Portrait art: crops of the character plates (witchers and the five mages). Two cuts of the same
// art: the square bust for the fight window, and the tall full stand for the betting tiles.
const SIDE_ART = { wolf: 'wolf', cat: 'cat', bear: 'bear', viper: 'viper', griffin: 'griffin', ciri: 'ciri', manticore: 'manticore', alzur: 'alzur', ardea: 'ardea', gehira: 'gehira', otar: 'otar', philippa: 'philippa' };

// Where the head sits in each bust. The fight window is wider than it is tall (cover keeps the
// width and cuts the height), so the art is pinned by this percentage: the head lands in the middle
// of the window instead of the chest. On the plates every head stands at the very top of the art,
// hence the small numbers (Manticore and Otar have no room above the head at all).
const HEAD_POS = { wolf: 27, cat: 43, bear: 13, viper: 35, griffin: 38, ciri: 42, manticore: 0, alzur: 0, ardea: 50, gehira: 13, otar: 6, philippa: 46 };

/** URL of the plate art of a school, or null (mages and the rest have no plate art yet). */
export function sideArt(school, variant = '') {
    if (!SIDE_ART[school]) return null;
    return `assets/planshets/${SIDE_ART[school]}${variant === 'tall' ? '-tall' : ''}.webp`;
}

/** Health pool maximum: the cards the witcher had when the life pools were formed. */
export function lifeMaxOf(f, seat, cur) {
    return Math.max(cur, (f && f.lifeMax && f.lifeMax[seat]) || 0, 1);
}

/** Armour maximum (shield) or energy maximum (mages: always 4). */
export function armMax(v, q) {
    return isMage(q) ? 4 : maxShield(v, q);
}

const pct = (x, max) => Math.max(0, Math.min(100, (x / max) * 100));

/**
 * One bar. kind: 'hp' (cards left, red), 'arm' (armour, orange), 'en' (energy, blue-violet).
 * preview: { dmg } on health — the cards the combo takes away (drawn at the right end);
 * gain: armour/energy the combo restores (drawn after the current value, value shown beside);
 * barrier: a mage's barrier — blue, from the right end of the health bar.
 */
export function fbar({ kind, cur, max, dmg = 0, gain = 0, barrier = 0, label = '' }) {
    const top = Math.max(max, cur, 1);
    const fillW = pct(cur, top);
    const dmgN = Math.min(dmg, cur);
    const dmgHtml = dmgN > 0 ? `<span class="prev dmg" style="left:${pct(cur - dmgN, top)}%;width:${pct(dmgN, top)}%"><b>−${dmgN}</b></span>` : '';
    const gainN = Math.max(0, Math.min(gain, top - cur));
    const gainHtml = gainN > 0 ? `<span class="prev gain" style="left:${fillW}%;width:${pct(gainN, top)}%"></span>` : '';
    const barrierN = Math.min(barrier, cur);
    const barrierHtml = kind === 'hp' && barrierN > 0 ? `<span class="barrier" style="width:${pct(barrierN, top)}%" data-tip="Барьер: снижает урон следующего хода противника"></span>` : '';
    const txt = kind === 'hp' ? `${cur} из ${max}` : `${cur} / ${max}`;
    const gainLabel = gainN > 0 ? `<span class="fbar-gain" data-tip="Восполнится за этот ход">+${gainN}</span>` : (gain < 0 ? `<span class="fbar-gain down">${gain}</span>` : '');
    return `<div class="fbar-row">${label ? `<small class="fbar-label">${esc(label)}</small>` : ''}<div class="fbar ${kind}" data-tip="${esc(kind === 'hp' ? 'Здоровье: осталось карт (колода + рука)' : kind === 'en' ? 'Энергия' : 'Броня (щит)')}"><span class="fill" style="width:${fillW}%"></span>${gainHtml}${dmgHtml}${barrierHtml}<span class="txt">${txt}</span></div>${gainLabel}</div>`;
}

/** Portrait block: the plate art or, without one, the school's colour. */
export function fartHtml({ id = '', cls = '', school, color, name, sub = '', tall = false }) {
    const src = sideArt(school, tall ? 'tall' : '');
    const head = !tall && HEAD_POS[school] != null ? `background-position:center ${HEAD_POS[school]}%` : '';
    const bg = src
        ? `background-image:url('${src}')${head ? ';' + head : ''}`
        : `background:linear-gradient(160deg,${color || '#3a2a20'},#120d0a)`;
    return `<div ${id ? `id="${id}"` : ''} class="fart ${cls}" style="${bg};border-color:${color || '#6b5a43'}">`
        + `<span class="fart-name">${esc(name)}${sub ? ` <small>${esc(sub)}</small>` : ''}</span></div>`;
}
