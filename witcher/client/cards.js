// Card faces (DOM). Art is swappable per card: drop client/art/<ID>.jpg|png|webp and it is used
// instead of the generated placeholder (the server lists the folder in /art-index.json, so
// there are no 404 probes). Placeholders are deterministic vector compositions — every card
// id gets its own sky, ridge line, emblem and pattern, so cards stay distinguishable.
import { S, stamped } from './ctx.js';
import { CARDS, MONSTER, ATTACK, POTION, LOC } from '/shared/engine/util.mjs';
import { bombOf } from '/shared/data/bombs-data.mjs';
import { COLOR_SHORT, SKILL_NAME, SCHOOLS, potionName, mutagenName, isMage, altOn, mageCond, trophyText, POTION_UP_TEXT } from '/shared/data/rules-data.mjs';
import { SKILLTROPHIES, WITCHERTROPHIES } from '/shared/data/gen-data.mjs';
import { MAGE_TROPHY_TEXT } from '/shared/data/mages-data.mjs';
import { EVENTS, SORCERER_EVENTS } from '/shared/data/events-data.mjs';
import { MUTAGEN } from '/shared/data/trail-data.mjs';
import { BIG, SPECIAL, ROMAN as VROMAN } from '/shared/data/vuln-data.mjs';
import { LEGEND, LEG_ATTACK, LEG_MOVE, RUIN, ARMOR } from '/shared/data/legend-data.mjs';
import { DAGON, DAGON_BIG, GIFTS, GIFT_SECOND } from '/shared/data/skellige-data.mjs';
import { monsterText } from '/shared/monster-text.mjs';
export { monsterText };
import { icon, traceToken, CARD_COLOR, TERRAIN_COLOR } from './icons.js';

let ART = {};
export async function loadArtIndex() {
    try { ART = await (await fetch('/art-index.json')).json(); } catch { ART = {}; }
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lines = (s) => esc(String(s ?? '').replace(/\s+-\s+(?=\d+(?:[–-]\d+)?\s*:)/g, '\n- ')).replace(/\r?\n/g, '<br>');
export { esc };

function hash(s) {
    let h = 2166136261;
    for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    // murmur3 finaliser: ids differ only in the last digits, spread them over all bits
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return h >>> 0;
}
function rng(seed) { let a = seed; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const EMBLEMS = ['sword', 'shield', 'spec', 'skull', 'eye', 'alchemy', 'combat', 'bite', 'strike', 'crown', 'forest', 'mountain', 'water', 'potion', 'meditate', 'explore'];
const placeholderCache = new Map();
/** Deterministic placeholder art (SVG data URI) for any card id. */
export function placeholder(id, base = '#666', emblem = null) {
    const key = id + base + emblem;
    if (placeholderCache.has(key)) return placeholderCache.get(key);
    const r = rng(hash(id));
    const hue = Math.floor(r() * 360);
    const sky1 = `hsl(${hue},38%,${18 + r() * 10}%)`, sky2 = `hsl(${(hue + 40) % 360},45%,${34 + r() * 14}%)`;
    let ridge = 'M0 120', ridge2 = 'M0 130';
    const n = 5 + Math.floor(r() * 5);
    for (let i = 0; i <= n; i++) { ridge += ` L${(i / n) * 200} ${70 + r() * 45}`; ridge2 += ` L${(i / n) * 200} ${95 + r() * 35}`; }
    ridge += ' L200 160 L0 160Z'; ridge2 += ' L200 160 L0 160Z';
    const stars = Array.from({ length: 6 + Math.floor(r() * 10) }, () => `<circle cx="${(r() * 200).toFixed(1)}" cy="${(r() * 70).toFixed(1)}" r="${(0.5 + r() * 1.4).toFixed(1)}" fill="#fff" opacity="${(0.25 + r() * 0.5).toFixed(2)}"/>`).join('');
    const moon = `<circle cx="${(30 + r() * 140).toFixed(0)}" cy="${(18 + r() * 30).toFixed(0)}" r="${(8 + r() * 12).toFixed(0)}" fill="hsl(${(hue + 180) % 360},60%,80%)" opacity=".55"/>`;
    const em = emblem || EMBLEMS[Math.floor(r() * EMBLEMS.length)];
    const rot = Math.floor(r() * 30 - 15);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky1}"/><stop offset="1" stop-color="${sky2}"/></linearGradient>`
        + `<radialGradient id="v" cx=".5" cy=".45" r=".7"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient></defs>`
        + `<rect width="200" height="160" fill="url(#g)"/>${stars}${moon}`
        + `<path d="${ridge}" fill="${base}" opacity=".55"/><path d="${ridge2}" fill="#0c0d10" opacity=".8"/>`
        + `<g transform="translate(100 78) rotate(${rot}) scale(2.6) translate(-12 -12)" color="#f4ead2" opacity=".9">${iconBody(em)}</g>`
        + `<rect width="200" height="160" fill="url(#v)"/></svg>`;
    const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg).replace(/'/g, '%27');
    placeholderCache.set(key, uri);
    return uri;
}
function iconBody(name) { return icon(name).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''); }

/** URL of a card's art: the real file if there is one, else the generated placeholder (an SVG data
 *  URI, so it also works as an <img> src). Carries the build stamp: art is replaced under the same
 *  name, and the browser would keep the old picture for an hour without it. */
export function artUrl(id, base, emblem) {
    const extra = /^(M-(?:PORTAL|ULMA-AVALANCHE|ALZUR-LIGHTNING|CHAOS-CONTROL|COUNTER-ATTACK))-\d+$/.exec(id);
    // Tutorial opponents borrow the art of a printed monster.
    const file = ART[id] || (extra && ART[extra[1]]) || ART[MONSTER[id]?.art];
    return file ? stamped('art/' + encodeURI(file)) : placeholder(id, base, emblem);
}

/** CSS background for a card's art window: real art if present, else the placeholder. */
export function artCss(id, base, emblem) {
    return `url('${artUrl(id, base, emblem)}')`;
}

// ---------------------------------------------------------------------------------------------
const plural = (n, one, few, many) => {
    const m = Math.abs(n) % 100, d = Math.abs(n) % 10;
    return m >= 11 && m <= 14 ? many : d === 1 ? one : d >= 2 && d <= 4 ? few : many;
};
export function fxText(f) {
    const p = [];
    if (f.dmg) p.push(`урон ${f.dmg}`);
    if (f.shield) p.push(`щит +${f.shield}`);
    if (f.draw) p.push(f.draw < 0 ? `взять на ${-f.draw} ${plural(-f.draw, 'карту', 'карты', 'карт')} меньше` : `взять ${f.draw}`);
    if (f.top) p.push('взять верхнюю карту сброса');
    if (f.ret) p.push('эта карта вернётся в руку');
    if (f.dice) p.push(f.dice === 'aard' ? 'кубик: 4–6 — урон 2' : 'кубик: урон 2/3/4');
    if (f.fixedDraw != null) p.push('в конце хода — 0 карт');
    // «Чародеи»
    if (f.dmgE) p.push('урон = энергия');
    if (f.barrier) p.push(`барьер ${f.barrier}`);
    if (f.barrierE) p.push('барьер = энергия');
    if (f.energy) p.push(`энергия +${f.energy}`);
    if (f.drawE) p.push('добор + энергия');
    if (f.anyDiscard) p.push('любая карта из сброса');
    if (f.anyLink) p.push('связь любого цвета');
    return p.join(', ') || 'нет эффекта';
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/**
 * Hover of every card — one format for all of them: the card's own effect, then the effects of its
 * combos. Nothing else: no name, no colour, no cost, no terrain, no prose off the face. The combo
 * label («Связка (фиолетовая)») is white, its effect yellow like the main text (`#skill-tip`),
 * and a combo that does nothing is not mentioned at all. Returns HTML (see data-tip-html).
 */
export function cardTip(c) {
    const links = (c.links || []).filter(l => l.fx && Object.keys(l.fx).length);
    const own = fxText(c.fx);
    // Printed cards (masters, uniques, mage uniques) carry their rule as text: that text *is* the effect.
    const ownText = own === 'нет эффекта' && c.text ? c.text : own;
    const out = [];
    if (ownText !== 'нет эффекта' || !links.length) out.push(`<span class="ef">${esc(cap(ownText))}${/[.!?]$/.test(ownText) ? '' : '.'}</span>`);
    if (c.extra && !c.extra.all && c.extra.fx && Object.keys(c.extra.fx).length)
        out.push(`<span class="ef">Доплата ${c.extra.cost} энергии: ${esc(fxText(c.extra.fx))}.</span>`);
    for (const l of links) {
        out.push(`<span class="lk">Связка (${esc(COLOR_SHORT[l.color] || 'любая цветом')})</span><span class="ef">: ${esc(fxText(l.fx))}${l.cond ? `; условие: ${esc(fxText(l.cond.fx))}` : ''}.</span>`);
    }
    return out.join(' ');
}

// ---------------------------------------------------------------------------------------------
// Printed faces 1:1. Every face is laid out in the scan's own pixel space (579 × 899) and scaled
// with --k, so positions measured on the original cards (tools/frames.mjs, GEO) are used as is.
// Layer order of an action card: art → link tabs → frame of the card colour (stripe, ornament,
// map strip, plate, cost box) → terrain medallion, school emblem → icons, name, cost.
const A = 'assets/cards/';
const img = (n, cls = '', st = '') => `<img class="${cls}" src="${A}${n}.webp" style="${st}" alt="" draggable="false">`;
const svgI = (vb, body, cls) => `<svg class="${cls}" viewBox="${vb}" fill="none" stroke="#f4efe3" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const HAND = '<path d="M13 70V57a2.4 2.4 0 0 1 4.8 0v-4a2.4 2.4 0 0 1 4.8 0v-1a2.4 2.4 0 0 1 4.8 0v2a2.4 2.4 0 0 1 4.8 0v10c0 4-3 7-7 7h-5c-3 0-5-2-7.2-4.5z" fill="#f4efe3" stroke="none"/>';
// Glyphs not cut from the scans (thin line art) — redrawn after the printed ones.
const GLYPH_SVG = {
    // One card lying flat: the lower half of a rhombus with the ends of its upper sides (the
    // number stands in its open top, as printed).
    tray: () => svgI('0 0 48 22', '<path d="M11 3L3 8l21 11 21-11-8-5"/>', 'g tray'),
    stack: () => svgI('0 0 48 30', '<path d="M4 8l20-6 20 6-20 6z"/><path d="M4 15l20 6 20-6"/><path d="M4 22l20 6 20-6"/>', 'g stack'),
    energy: () => svgI('0 0 52 52', '<path d="M13 25a13 13 0 1 0 14-13"/><path d="M9 22a18 18 0 1 0 17-15"/><circle cx="8" cy="12" r="1.4" fill="#f4efe3" stroke="none"/><circle cx="45" cy="10" r="1.4" fill="#f4efe3" stroke="none"/><circle cx="7" cy="34" r="1.4" fill="#f4efe3" stroke="none"/>', 'g energy'),
    dice: () => svgI('0 0 52 52', '<path d="M26 4 46 14 46 37 26 48 6 37 6 14Z M6 14l20 11 20-11M26 25v23"/><circle cx="25" cy="13" r="2" fill="#f4efe3" stroke="none"/><circle cx="15" cy="25" r="2" fill="#f4efe3" stroke="none"/><circle cx="37" cy="31" r="2" fill="#f4efe3" stroke="none"/>', 'g dice'),
    // Barrier ward (mage cards): a hexagon with a triangle ward inside — NOT the shield badge.
    barrier: () => svgI('0 0 52 52', '<path d="M26 4 45 15v22L26 48 7 37V15Z"/><path d="M26 18l8 13H18Z"/>', 'g barrier'),
    top: () => svgI('0 0 44 76', '<rect x="10" y="3" width="24" height="30" rx="2"/><path d="M15 8v20l14-20v20"/><path d="M22 37v10m-5-5l5 5 5-5"/>' + HAND, 'g top'),
    ret: () => svgI('0 0 44 76', '<rect x="8" y="3" width="24" height="32" rx="2"/><path d="M20 10v12m0 6v.5"/><path d="M36 46a12 12 0 0 1-8 14"/><path d="M27 55l1 5 5-1"/>' + HAND, 'g ret'),
};
/** Strip/tab icon column for an effect, exactly as printed: one slash per damage, shield badge,
 *  ±N over a tray (1 card) or a stack (several), the "top card" and "return" glyphs. */
function fxGlyphs(f, opts = {}) {
    const out = [];
    for (let i = 0; i < (f.dmg || 0); i++) out.push(img('glyph-slash', 'g slash'));
    if (opts.dice) out.push(GLYPH_SVG.dice());
    if (f.shield) for (let i = 0; i < f.shield; i++) out.push(img('glyph-shield', 'g shield'));
    if (f.barrier) for (let i = 0; i < f.barrier; i++) out.push(GLYPH_SVG.barrier());
    if (f.draw) out.push(`<div class="g draw"><b>${f.draw > 0 ? '+' : '−'}${Math.abs(f.draw)}</b>${Math.abs(f.draw) > 1 ? GLYPH_SVG.stack() : GLYPH_SVG.tray()}</div>`);
    if (f.energy) for (let i = 0; i < f.energy; i++) out.push(GLYPH_SVG.energy());
    if (f.top) out.push(GLYPH_SVG.top());
    if (f.ret) out.push(GLYPH_SVG.ret());
    return out.join('');
}
// Link tab slot per target colour (measured: the tab sits where its colour is, top to bottom).
const TAB = { green: [100, -14], yellow: [95, 94], purple: [86, 196], blue: [76, 299], red: [66, 402] };
const nameSize = (name) => Math.min(27, Math.floor(250 / (name.length * 0.56)));

/** Action card (starter or common). opts: {sel, dim, order, small, cost, mod, linkHi} */
export function actionCard(id, opts = {}) {
    const c = CARDS[id];
    if (!c) return `<div class="card blank"></div>`;
    if (c.printed) return printedAction(c, opts);
    const col = CARD_COLOR[c.color] || '#777';
    const terr = c.terrain;
    const cost = opts.cost != null ? opts.cost : c.cost;
    const tabs = c.links.map((l, i) => {
        const [x, y] = TAB[l.color] || TAB.red;
        return `<div class="tab ${opts.linkHi === i ? 'hi' : ''}" style="left:${x}px;top:${y}px" data-tip-html="<span class=&quot;lk&quot;>Связка (${esc(COLOR_SHORT[l.color] || 'любая цветом')})</span><span class=&quot;ef&quot;>: ${esc(fxText(l.fx))}.</span>" data-tip="Связка (${esc(COLOR_SHORT[l.color] || 'любая цветом')}): ${esc(fxText(l.fx))}">
            <i style="background-image:url('${A}tab-${l.color}.webp')"></i>
            <div class="ic ${l.color === 'green' ? 'up' : ''}">${fxGlyphs(l.fx)}</div></div>`;
    }).join('');
    const tip = cardTip(c);
    const cc = cost < c.cost ? 'down' : cost > c.cost ? 'up' : '';
    return `<div class="card action ${c.mageCard ? 'mage-card' : ''} ${c.color === 'grey' && c.illustratedExtra ? 'mage-grey' : ''} ${opts.small ? 'small' : ''} ${opts.sel ? 'sel' : ''} ${opts.dim ? 'dim' : ''} ${opts.cls || ''}" data-id="${esc(id)}" style="--cc:${col}" data-tip-html="${esc(tip)}">
        <div class="face">
            <div class="art" style="background-image:${artCss(id, col)}"></div>
            ${tabs}
            ${c.color === 'grey' && c.illustratedExtra ? '<img class="frame" src="assets/cards/frame-grey-mage-user-5.png" alt="" draggable="false">' : img('frame-' + c.color, 'frame')}
            ${img('terrain-' + terr, 'terr')}
            ${c.school ? img('emblem-' + c.school, 'emblem') : ''}
            <div class="strip">${fxGlyphs(c.fx, { dice: c.special === 'chaosControl' })}</div>
            ${c.illustratedExtra ? `<div class="extra-text">${esc(c.text)}</div>` : ''}
            <div class="nm" style="font-size:${nameSize(c.name)}px">${esc(c.name)}</div>
            <div class="cs ${cc}">${cost}</div>
        </div>
        ${opts.mod && !opts.hideMod ? `<div class="cmod ${opts.mod < 0 ? 'down' : 'up'}">${opts.mod > 0 ? '+' : '−'}${Math.abs(opts.mod)}</div>` : ''}
        ${opts.order ? `<div class="order">${opts.order}</div>` : ''}
    </div>`;
}

/** Master and unique actions («По следу монстра»): the printed card as it is — their rules text
 *  is on the face. Only a changed cost (row cell) is drawn over the printed cost box. */
function printedAction(c, opts) {
    const col = CARD_COLOR[c.color] || '#777';
    const cost = opts.cost != null ? opts.cost : c.cost;
    const tip = cardTip(c);
    const cc = !c.burn && cost !== c.cost ? (cost < c.cost ? 'down' : 'up') : '';
    return `<div class="card action printed ${c.mageCard ? 'mage-card' : ''} ${opts.small ? 'small' : ''} ${opts.sel ? 'sel' : ''} ${opts.dim ? 'dim' : ''} ${opts.cls || ''}" data-id="${esc(c.id)}" style="--cc:${col}" data-tip-html="${esc(tip)}">
        <div class="face"><div class="art" style="background-image:${artCss(c.id, col)}"></div>${cc ? `<div class="cs over ${cc}">${cost}</div>` : ''}</div>
        ${opts.mod && !opts.hideMod && !c.burn ? `<div class="cmod ${opts.mod < 0 ? 'down' : 'up'}">${opts.mod > 0 ? '+' : '−'}${Math.abs(opts.mod)}</div>` : ''}
        ${opts.order ? `<div class="order">${opts.order}</div>` : ''}
    </div>`;
}
/** Mutagen card («По следу монстра»): printed scan. opts: {sel, cls, used, off, owner}
 *  — mages under the alternative balance see glyphs instead of mutagens. */
/** A mage's effect face: the witcher's shield becomes energy (never a barrier). */
function mageFace(f) {
    if (!f || !f.shield) return f;
    const { shield, ...rest } = f;
    return { ...rest, energy: (rest.energy || 0) + shield };
}
export function mutagenCard(id, opts = {}) {
    const m = MUTAGEN[id];
    if (!m) return '';
    const nm = mutagenName(S.view, ownerOf(opts), id);
    const mageOwner = altOn(S.view) && isMage(ownerOf(opts));
    const eff = mageOwner ? mageFace : (f) => f;
    // A rune's condition names the mage's spells (fire, water, earth, air, mind), not the witcher's cards.
    const cond = mageOwner ? mageCond(m.cond) : m.cond;
    const fx = fxText(eff(m.fx)) + (m.alt ? ' или ' + fxText(eff(m.alt)) : '');
    // The effect itself is drawn with the battle-card glyphs (no words); the condition stays text.
    const row = (f) => `<span class="fx-row">${fxGlyphs(eff(f))}</span>`;
    const effRow = row(m.fx) + (m.alt ? `<span class="fx-or">или</span>${row(m.alt)}` : '');
    // Same face as potions and bombs: the illustration fading into a dark panel with the text
    // (the printed scan carries its text on parchment, so only its illustration is used).
    const rune = altOn(S.view) && isMage(ownerOf(opts));
    const art = rune ? artCss('MAGE-RUNE-' + { 'Руна Даждьбог': '01', 'Руна Девана': '02', 'Руна Зоря': '03', 'Руна Марена': '04', 'Руна Стрибог': '05' }[nm]) : artCss(id, CARD_COLOR[m.color] || '#555', 'alchemy');
    return `<div class="card elixir mutagen mut-face ${rune ? 'mage-rune' : ''} ${opts.small ? 'small' : ''} ${opts.big ? 'big' : ''} ${opts.sel ? 'sel' : ''} ${opts.used ? 'used' : ''} ${opts.cls || ''}" data-id="${esc(id)}" style="--cc:${CARD_COLOR[m.color] || '#6b5a43'}" data-tip="${esc(`${cap(cond)}: ${fx}. Раз за битву.`)}">
        <div class="art" style="background-image:${art}"></div>
        <div class="name">${esc(nm)}</div><div class="txt">${esc(cond)}: ${effRow}. Раз за битву.</div></div>`;
}

export function cardBack(kind = 'action', label = '') {
    return `<div class="card back ${kind}"><div class="emb">${icon(kind === 'monster' ? 'skull' : kind === 'elixir' ? 'elixir' : 'spec')}</div>${label ? `<b>${esc(label)}</b>` : ''}</div>`;
}

export function fightMonsterPortrait(id, opts = {}) {
    const m = MONSTER[id] || (id === 'DAGON' ? DAGON : null);
    const l = LEGEND[id];
    if (!m && !l) return '';
    return `<div class="fight-monster-card" style="background-image:${artCss(id, '#5a2a2a', 'skull')}"><div class="fm-copy"><b>${esc((m || l).name)}</b><p>${esc(monsterText((m || l).ability, isMage(ownerOf(opts))))}</p></div></div>`;
}

export function monsterCard(id, opts = {}) {
    const m = MONSTER[id];
    if (!m) return '';
    if (LEGEND[id]) return legendCard(id, opts);
    const lv = ['', 'I', 'II', 'III'][m.level];
    const ability = monsterText(m.ability, isMage(ownerOf(opts)));
    const trophy = monsterText(trophyText(S.view, id, m.trophy), isMage(ownerOf(opts)));
    // A trophy card is not the monster any more: it shows the trophy text, so it carries neither
    // the monster's life nor a hover with its ability.
    const tip = opts.trophyFace || !ability.trim() ? '' : esc(cap(ability));
    return `<div class="card monster lv${m.level} ${opts.big ? 'big' : ''} ${opts.cls || ''}" data-id="${esc(id)}"${tip ? ` data-tip="${tip}"` : ''}>
        <div class="art" style="background-image:${artCss(id, '#5a2a2a', 'skull')}"></div>
        <div class="lv">${lv}</div>
        ${opts.trophyFace ? '' : `<div class="life">${icon('card')}<b>${opts.life != null ? opts.life : m.life}</b></div>`}
        <div class="txt ability"><b>Особая способность</b><br>${lines(ability)}</div>
        <div class="name">${esc(m.name)}</div>
        <div class="txt trophy"><i>${icon('trophy')}</i>${lines(trophy)}</div>
    </div>`;
}

// «Уязвимости и особые атаки»: the large monster card — art, level, life, special ability, the
// discard ability (crumbling card) and the special attacks I–IV (claw marks); its back lists the
// vulnerabilities I–VI. `opts.hi` — the number of the attack to highlight, `opts.dice` — dice on it.
const claws = (n) => `<span class="claws">${Array.from({ length: n }, () => '<i></i>').join('')}</span>`;
export function bigMonsterCard(id, opts = {}) {
    if (LEGEND[id]) return legendCard(id, opts);
    const m = MONSTER[id], b = BIG[id];
    if (!m || !b) return monsterCard(id, opts);
    const lv = ['', 'I', 'II', 'III'][m.level];
    const mage = isMage(ownerOf(opts));
    return `<div class="card bigmon lv${m.level} ${opts.cls || ''}" data-id="${esc(id)}">
        <div class="bm-left">
            <div class="bm-disc" data-tip="Способность сброса: срабатывает, когда особая боевая карта сбрасывается из запаса жизни монстра из-за вашего урона"><b>${icon('card')} ${esc(b.discard.name)}</b><span>${esc(monsterText(b.discard.text, mage))}</span></div>
            <div class="art" style="background-image:${artCss(id, '#5a2a2a', 'skull')}"></div>
            <div class="lv">${lv}</div>
            <div class="life">${icon('card')}<b>${opts.life != null ? opts.life : m.life}</b></div>
            ${opts.dice ? `<div class="bm-dice" data-tip="Кубики на карте монстра">${icon('dice')}<b>${opts.dice}</b></div>` : ''}
            <div class="bm-name">${esc(m.name)}</div>
            <div class="bm-ab">${esc(monsterText(m.ability, mage))}</div>
        </div>
        <div class="bm-right">${b.attacks.map((a, i) => `<div class="bm-atk ${(opts.disabled || []).includes(i + 1) ? 'disabled' : ''} ${opts.hi === i + 1 ? 'hi' : ''}">${claws(i + 1)}<b>${esc(a.name)}</b><span>${esc(monsterText(a.text, mage))}</span></div>`).join('')}</div>
    </div>`;
}
// Readable detail view, kept separate from the compact combat card.
export function monsterDetails(id, opts = {}) {
    const m = MONSTER[id], b = BIG[id] || (id === 'DAGON' ? DAGON_BIG : null);
    if (!b) return monsterCard(id, { big: true });
    // Dagon lives in the Skellige data set rather than the regular monster roster.
    const data = m || (id === 'DAGON' ? DAGON : null);
    if (!data) return '';
    const lv = ['', 'I', 'II', 'III'][data.level];
    const mage = isMage(ownerOf(opts));
    const trophy = trophyText(S.view, id, data.trophy || 'Трофей этого монстра.');
    // Dagon's own rewards are his five gifts (Дары Дагона.md); monster trophies are not listed.
    const gifts = id !== 'DAGON' ? '' : `<h3 class="md-sub">Трофеи Дагона</h3>${GIFTS.map((g, i) => {
        const holder = (opts.players || []).find(pl => (pl.gifts || []).includes(g.id));
        const who = !holder ? '' : ownerOf(opts)?.seat === holder.seat ? ' · у вас' : ` · у игрока ${holder.name}`;
        return `<article class="md-gift${holder ? ' taken' : ''}" data-gift-id="${esc(g.id)}"><div><b>Дар ${VROMAN[i]}${esc(who)}</b><p>${esc(monsterText(g.text, mage))}</p></div></article>`;
    }).join('')}<p class="md-note">Второй эффект каждого дара: ${esc(GIFT_SECOND)}</p>`;
    const track = opts.terrain || data.terrain;
    const mark = () => (track ? traceToken(track) : '');
    return `<div class="monster-details">
        <section class="md-portrait">
            <div class="md-passive"><b>Особая способность</b><p>${lines(monsterText(data.ability, mage))}</p></div>
            <div class="md-art-wrap"><div class="md-art" style="background-image:${artCss(id, '#5a2a2a', 'skull')}"></div>
                <div class="md-heading"><h3>${esc(data.name)}</h3><span>${id === 'DAGON' ? 'Уровень II' : `Уровень ${lv}`} · ${data.life} Здоровья</span></div></div>
            ${id === 'DAGON' ? '' : `<div class="md-trophy"><b>Трофей</b><p>${lines(monsterText(trophy, mage))}</p></div>`}
        </section>
        <section class="md-rules"><h3>Особые атаки</h3>${b.attacks.map((a, i) => `<article><b>${claws(i + 1)} ${VROMAN[i]} · ${esc(a.name)}</b><p>${lines(monsterText(a.text, mage))}</p></article>`).join('')}
            <h3>Способность сброса</h3><article><b>${esc(b.discard.name || 'Сброс особой карты')}</b><p>${lines(monsterText(b.discard.text || (id === 'DAGON' ? 'При сбросе особой боевой карты применяется эффект, указанный правилами Дагона.' : ''), mage))}</p></article></section>
        <section class="md-vulns"><h3>Уязвимости</h3>${!(b.vulns || []).length ? `<article class="no-vulnerabilities"><b>Нет уязвимостей</b><span>${esc(id === 'DAGON' ? 'В этой комбинации дополнений Дагон не имеет уязвимостей; уязвимости его стороны карты не предусмотрены правилами.' : 'У этого монстра нет уязвимостей.')}</span></article>` : ''}${(opts.have || []).map(n => n).sort((a, b) => Number((opts.have || []).includes(b)) - Number((opts.have || []).includes(a))).map(n => `<article class="have"><b>${VROMAN[n - 1]}</b><span>${mark()} ${lines(monsterText((b.vulns || [])[n - 1] || '', mage))} <strong aria-label="Активная уязвимость">✓</strong></span></article>`).join('')}${(b.vulns || []).map((t, i) => i + 1).filter(n => !(opts.have || []).includes(n)).map(n => `<article class="inactive"><b>${VROMAN[n - 1]}</b><span>${mark()} ${lines(monsterText((b.vulns || [])[n - 1], mage))}</span></article>`).join('')}${gifts}</section>
    </div>`;
}
export function bigMonsterBack(id, opts = {}) {
    const m = MONSTER[id], b = BIG[id];
    if (!m || !b) return '';
    const mage = isMage(ownerOf(opts));
    return `<div class="card bigmon back-side ${opts.cls || ''}"><div class="bm-vtitle">${esc(m.name)} — уязвимости</div>
        ${b.vulns.map((t, i) => `<div class="bm-vuln ${(opts.have || []).includes(i + 1) ? 'have' : ''}"><i>${VROMAN[i]}</i><span>${esc(monsterText(t, mage))}</span></div>`).join('')}</div>`;
}
/** A special combat card (MON-SPECIAL-0N): its number of claws; with `monId` — that monster's attack. */
export function specialCard(id, monId, opts = {}) {
    const s = SPECIAL[id];
    if (!s) return '';
    const b = monId && BIG[monId];
    const a = b ? b.attacks[s.n - 1] : null;
    return `<div class="card special ${opts.small ? 'small' : ''} ${opts.cls || ''}" data-id="${esc(id)}" data-tip="Особая боевая карта ${VROMAN[s.n - 1]}: открыта при атаке — особая атака ${VROMAN[s.n - 1]}; сброшена вашим уроном — способность сброса">
        <div class="sp-num">${VROMAN[s.n - 1]}</div>${claws(s.n)}<div class="sp-slash">/</div><div class="sp-disc">${icon('card')}</div>
        ${a ? `<div class="sp-name">${esc(a.name)}</div><div class="sp-txt">${esc(a.text)}</div>` : '<div class="sp-txt">Особая атака по номеру · способность сброса</div>'}
    </div>`;
}

// Monster attack card: background (frame + both pentagons) cut from the scans; parchment panel
// is a border-image; texts are the printed ones; icons are the printed glyphs.
const SKILL_GEN = { combat: 'сражения', defense: 'защиты', alchemy: 'алхимии', spec: 'специализации' };
const ROMAN = ['I', 'II', 'III'];
const hex = (lv) => `<svg class="hex" viewBox="0 0 40 46" fill="none" stroke="#f4efe3" stroke-width="3.4" stroke-linejoin="round"><path d="M20 3l15 8.5v23L20 43 5 34.5v-23z"/>${Array.from({ length: lv + 1 }, (_, i) => `<path d="M${20 + (i - lv / 2) * 6} 15v16"/>`).join('')}</svg>`;
const slashes = (n, cls = '') => Array.from({ length: n }, () => img('glyph-slash', 'g slash ' + cls)).join('');
function attackSide(e) {
    let text, icons;
    if (e.k === 'dmg' && !e.lvl) { text = `Игрок получает ${e.n} урона.`; icons = `<div class="arow">${slashes(e.n)}</div>`; }
    else if (e.k === 'dmg') { text = `Игрок получает ${e.lvl.join(', ').replace(/, (\d+)$/, ' или $1')} единиц урона в зависимости от уровня монстра.`; icons = levels(e.lvl.map(n => `<span class="pile">${slashes(n, 'sm')}</span>`)); }
    else if (e.k === 'skill') { text = `Игрок понижает свой навык <b>${SKILL_GEN[e.skill].toUpperCase()}</b> на 1, а также получает 0–2 урона согласно уровню монстра:`; icons = levels(e.lvl.map(n => `<span class="pile">${slashes(n, 'sm')}</span>`)); }
    else if (e.k === 'dmgSkill') { text = `Игрок получает урон, равный его уровню <b>${SKILL_GEN[e.skill].toUpperCase()}</b>.`; icons = `<div class="arow">${img('glyph-slash', 'g slash')}<span class="eq">=</span>${img('glyph-' + e.skill, 'g skill')}</div>`; }
    else if (e.k === 'remove') { text = 'Игрок убирает из игры 1 карту из своей руки (если в руке нет карт то верхнюю карту из своей колоды).'; icons = `<div class="arow">${img('glyph-burn', 'g burn')}</div>`; }
    else if (e.k === 'randDiscard') { text = 'Игрок сбрасывает несколько случайных карт из своей руки в зависимости от уровня монстра:'; icons = levels(e.lvl.map(n => `<span class="x">x${n}</span>`)); }
    else { text = ''; icons = ''; }
    return { text, icons, long: text.replace(/<[^>]+>/g, '').length > 30 };
}
const levels = (cells) => `<div class="arow lv">${cells.map((c, i) => `<span class="lvc">${hex(i)}<i>:</i>${c}</span>`).join('')}</div>`;

// «Легендарная охота»: the large legendary card, the combat / movement cards and the ruin tokens
// are shown as printed (Легендарные монстры/*.jpg, cut by tools/art.mjs legend).
export function legendDetails(id, opts = {}) {
    const l = LEGEND[id];
    if (!l) return '';
    const mage = isMage(ownerOf(opts));
    return `<div class="monster-details legend-details">
        <section class="md-portrait">
            <div class="md-passive"><b>Особая способность</b><p>${lines(monsterText(l.ability, mage))}</p></div>
            <div class="md-art-wrap"><div class="md-art" style="background-image:${artCss(id, '#5a3a2a', 'skull')}"></div>
                <div class="md-heading"><h3>${esc(l.name)}</h3><span>Легендарный монстр · локация ${esc(LOC[opts.loc] ? LOC[opts.loc].name : '—')}</span></div></div>
            <div class="md-trophy"><b>Трофей</b><p>Победив этого монстра, вы побеждаете в игре.</p></div></section>
        <section class="md-rules"><h3>Особые атаки</h3>${(l.attacks || []).map((a, i) => `<article><b>${claws(i + 1)} ${VROMAN[i]} · ${esc(a.name)}</b><p>${lines(monsterText(a.text, mage))}</p></article>`).join('')}</section>
        <section class="md-vulns">${armorSection(opts)}<h3>Уязвимости</h3><article class="no-vulnerabilities"><b>Уязвимостей нет</b><span>Легендарные монстры не используют жетоны уязвимостей.</span></article>
            <h3 class="md-sub">Жетоны руин</h3><article class="md-ruins"><span>Вместо этого монстр в начале битвы сбрасывает из своей колоды одну карту за ${opts.solo ? 'каждые 2 жетона руин (одиночная игра)' : 'каждый жетон руин'} у игрока, с которым он дерётся.</span></article></section>
    </div>`;
}

/** The armour of the legendary monster against the viewing player (by their trophies). */
function armorSection({ armor, track, solo }) {
    if (armor == null || track == null) return '';
    const word = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
    return `<h3>Текущая броня</h3><article class="md-armor"><span>У вас ${track} ${word(track, 'трофей', 'трофея', 'трофеев')}, поэтому для вас у монстра ${armor} брони. Это значит, что каждый раунд битвы монстр будет получать от вашей комбинации на ${armor} ед. урона меньше.</span></article>`;
}

export function legendCard(id, opts = {}) {
    const L = LEGEND[id];
    if (!L) return '';
    const title = `${L.name}. Начальная локация ${L.start}. ${L.ability}\n` + L.attacks.map((a, i) => `${VROMAN[i]} «${a.name}»: ${a.text}`).join('\n');
    // The art is the illustration-only cut (tools/art.mjs, atlas 29AF…): no attack columns to
    // highlight, so the card carries only the life and armor badges.
    return `<div class="card legendbig ${opts.big || opts.cls ? '' : 'small'} ${opts.cls || ''}" data-id="${esc(id)}" data-tip="${esc(title)}" style="background-image:${artCss(id, '#3a2420', 'skull')}">
        ${opts.life != null ? `<div class="life">${icon('card')}<b>${opts.life}</b></div>` : ''}
        ${opts.armor != null ? `<div class="lg-armor" data-tip="Броня легендарного монстра в этом ходу битвы">${icon('shield')}<b>${opts.armor}</b></div>` : ''}
    </div>`;
}
export function legendAttackCard(id, type, opts = {}) {
    const a = LEG_ATTACK[id];
    if (!a) return '';
    return `<div class="card attack printed ${opts.small ? 'small' : ''} ${type ? 'pick-' + type : ''} ${opts.cls || ''}" data-id="${esc(id)}" data-tip="${esc('Удар: ' + a.strikeText + '. Укус: ' + a.biteText + '.')}" style="background-image:${artCss(id, '#2a2a3a', 'skull')}"></div>`;
}
export function legendMoveCard(id, opts = {}) {
    const m = LEG_MOVE[id];
    if (!m) return '';
    return `<div class="card attack printed ${opts.small ? 'small' : ''} ${opts.cls || ''}" data-id="${esc(id)}" data-tip="${esc(`Перемещение: к локации ${m.main}, затем к ${m.second}; очки по числу игроков 1–5: ${m.pts.join('/')}`)}" style="background-image:${artCss(id, '#2a2a3a', 'spec')}"></div>`;
}
export function ruinToken(id, opts = {}) {
    const r = RUIN[id];
    return `<div class="ruin ${opts.cls || ''}" ${r ? `data-id="${esc(id)}" data-tip="${esc(r.text)}" style="background-image:${artCss(id, '#555', 'skull')}"` : 'title="Жетон руин (лицом вниз)"'}></div>`;
}

export function attackCard(id, type, opts = {}) {
    if (LEG_ATTACK[id]) return legendAttackCard(id, type, opts);
    const a = ATTACK[id];
    if (!a) return '';
    const sec = (k) => {
        const s = attackSide(a[k]);
        return `<div class="sec ${k} ${type === k ? 'on' : type ? 'off' : ''}"><div class="apanel ${s.long ? 'long' : ''}"><span>${s.text}</span></div><div class="icons">${s.icons}</div></div>`;
    };
    return `<div class="card attack ${opts.small ? 'small' : ''} ${opts.cls || ''}" data-id="${esc(id)}" data-tip="${esc('Удар: ' + a.strikeText + '. Укус: ' + a.biteText + '.')}">
        <div class="face">${img('attack-bg', 'frame')}${sec('strike')}${sec('bite')}</div></div>`;
}

/** The player an item card belongs to: `opts.owner`, else the current player (their own
 *  potions and mutagens are what the HUD and prompts show). */
const ownerOf = (opts) => opts.owner || (S.view && S.you >= 0 ? S.view.players[S.you] : null);
const stripTags = (h) => String(h).replace(/<[^>]*>/g, '');
/** What a potion does for this reader: an improved recipe shows the improved effect, exactly as
 *  the recipe window describes it, instead of the printed text plus a note. */
export function potionEffect(owner, inst) {
    const id = String(inst).split('#')[0];
    const e = POTION[id];
    if (!e) return '';
    const v = S.view;
    const up = !!(owner && (owner.recipes || []).includes(id));
    const mageAlt = !!(v && v.balance === 'alt' && owner && SCHOOLS[owner.school]?.mage);
    if (mageAlt && id === 'POTION-01') return `Получите ${up ? 3 : 2} барьера. В конце этого хода битвы возьмите на 1 карту меньше.`;
    if (mageAlt && id === 'POTION-04') return `${up ? 'Без потери энергии' : 'Понизьте энергию на 1'}, затем возьмите 2 карты из своей колоды.`;
    if (up && POTION_UP_TEXT[id]) return stripTags(POTION_UP_TEXT[id]);
    return e.text;
}
/** The potion's hover: the effect it actually has (improved for a recipe) and the note about it. */
export function potionTip(owner, inst) {
    const id = String(inst).split('#')[0];
    if (!POTION[id]) return '';
    const up = !!(owner && (owner.recipes || []).includes(id));
    return `${potionName(S.view, owner, inst)}: ${potionEffect(owner, inst)}${up ? ' (улучшенный рецепт)' : ''}`;
}
export function elixirCard(inst, opts = {}) {
    const id = String(inst).split('#')[0];
    const e = POTION[id];
    if (!e) return '';
    // The alternative balance renames the potion for mages and marks an improved recipe.
    const v = S.view;
    const owner = ownerOf(opts);
    const nm = potionName(v, owner, inst);
    const up = !!(owner && (owner.recipes || []).includes(id));
    const mageAlt = !!(v && v.balance === 'alt' && owner && SCHOOLS[owner.school]?.mage);
    const effect = potionEffect(owner, inst);
    return `<div class="card elixir ${opts.small ? 'small' : ''} ${up ? 'upgraded' : ''} ${opts.cls || ''} ${opts.sel ? 'sel' : ''} ${opts.dim ? 'dim' : ''}" data-id="${esc(inst)}" data-tip="${esc(potionTip(owner, inst))}">
        <div class="art" style="background-image:${artCss(mageAlt ? id.replace('POTION-', 'MAGE-POTION-') : id, '#2c5a4a', 'potion')}"></div>
        <div class="name">${esc(nm)}</div><div class="txt">${effect}</div></div>`;
}

/** Bomb card («По следу монстра»): art cut from Бомбы.jpg, name and effect. */
export function bombCard(inst, opts = {}) {
    const b = bombOf(inst);
    if (!b) return '';
    const id = b.id;
    return `<div class="card elixir bomb ${opts.small ? 'small' : ''} ${opts.cls || ''} ${opts.sel ? 'sel' : ''} ${opts.dim ? 'dim' : ''}" data-id="${esc(inst)}" data-tip="${esc(b.name + ': ' + b.text)}">
        <div class="art" style="background-image:${artCss(id, '#5a3a2a', 'bomb')}"></div>
        <div class="name">${esc(b.name)}</div><div class="txt">${esc(b.text)}</div></div>`;
}

const SCHOOL_GEN = { wolf: 'Волка', cat: 'Кота', bear: 'Медведя', viper: 'Змеи', griffin: 'Грифона', manticore: 'Мантикоры' };
export function trophyCard(t, owner = null) {
    if (t.kind === 'monster') return monsterCard(t.id, { trophy: true, trophyFace: true, cls: 'trophy-card' });
    if (t.kind === 'skill') {
        const sk = SKILLTROPHIES.find(s => s.id === String(t.id).split('#')[0]);
        const wisdom = !!SCHOOLS[owner?.school]?.mage && sk?.id === 'SKILL-DEFENSE';
        const title = wisdom ? 'Навык мудрости 5-го уровня' : sk?.title;
        const text = wisdom ? 'Один раз за битву: увеличьте свой уровень энергии на 3, если он равен 0.' : sk?.text;
        return `<div class="card skilltrophy" data-tip="${esc(text || '')}"><div class="art" style="background-image:${artCss(String(t.id).split('#')[0], '#3a3a5a', 'spec')}"></div><div class="name">${esc(title || t.id)}</div><div class="txt">${esc(text || '')}</div></div>`;
    }
    if (t.kind === 'witcher') {
        // The printed card (Ведьмаки/Трофеи.md) when cut; otherwise a text card.
        if (t.card && ART[t.card]) return `<div class="card mutagen" data-tip="${esc(trophyLabel(t) + ': ' + (WITCHERTROPHIES[t.id] || MAGE_TROPHY_TEXT[t.id] || ''))}"><div class="art" style="background-image:${artCss(t.card)}"></div></div>`;
        return `<div class="card skilltrophy"><div class="name">${esc(trophyLabel(t))}</div><div class="txt">${esc(WITCHERTROPHIES[t.id] || MAGE_TROPHY_TEXT[t.id] || '')}</div></div>`;
    }
    return '';
}
export function trophyLabel(t, mage = false) {
    if (t.kind === 'monster') return MONSTER[t.id] ? MONSTER[t.id].name : t.id;
    if (t.kind === 'skill') { const sk = SKILLTROPHIES.find(s => s.id === String(t.id).split('#')[0]); return mage && sk?.id === 'SKILL-DEFENSE' ? 'Навык мудрости 5-го уровня' : sk ? sk.title : 'Навык'; }
    if (t.kind === 'witcher') return t.id === 'ciri' ? 'Трофей Цири' : `Трофей школы ${SCHOOL_GEN[t.id] || t.id}`;
    return '?';
}

// ---------------------------------------------------------------------------------------------
// Event cards — the printed layout 1:1: parchment (assets/cards/event-bg.webp, cut from the
// scans), intro, options А/Б in dark discs, the «—∞✿∞—» divider, outcomes with the effect in
// bold. stage: 'choose' — outcomes are still covered (in the box game the neighbour reads them
// only after the choice); 'open' — house rule «open outcomes»: only the bold effects are shown,
// the flavour text stays covered; 'outcome' — the picked one in full and lit, the other one
// only by its bold effect and only under the house rule (its flavour is never revealed);
// 'full' — everything (cards without options). Roll tables reveal the flavour of the rolled
// branch only.
// Equipment cards are art + a parchment box, the art is swappable like any other (art/<ID>.*).
const STAR = '<svg class="evq" viewBox="0 0 24 24"><path d="M12 1.5l2.3 7.2 7.2 2.3-7.2 2.3L12 20.5l-2.3-7.2L2.5 11l7.2-2.3z" fill="#2a2420"/><path d="M12 6.5l1.2 3.6 3.6 1.2-3.6 1.2L12 16.1l-1.2-3.6-3.6-1.2 3.6-1.2z" fill="#e9dcc3"/></svg>';
const BOOK = '<svg class="evb" viewBox="0 0 26 20"><path d="M1 3c4-1.6 8-1.4 11.4.8V19C8.6 17 5 16.8 1 18.2zM25 3c-4-1.6-8-1.4-11.4.8V19c3.8-2 7.4-2.2 11.4-.8z" fill="#2a2420"/></svg>';
const para = (t) => (t || '').split('\n').map(l => `<p class="${/^«/.test(l) ? 'q' : ''}">${esc(l)}</p>`).join('');
const disc = (k) => `<b class="evd">${k === 'a' ? 'А' : 'Б'}</b>`;
function effectHtml(o) {
    const q = o.fx && o.fx.find(e => e.quest);
    if (!q) return `<p class="eff">${br(o.effect)}</p>`;
    // The printed effect without its quest part, then the quest block (star, place, book number).
    const rest = (o.effect || '').replace(/(При любом результате: )?Задание:.*$/s, '').trim();
    const Q = q.quest;
    const where = Q.terrain ? `${TERRAIN_ADJ[Q.terrain]} локация` : Q.school ? 'локация вашей школы' : `${LOC[Q.loc].name} (${Q.loc})`;
    const pay = Q.gold ? `сбросьте ${Q.gold} золота, чтобы взять ` : '';
    return `${rest ? `<p class="eff">${br(rest)}</p>` : ''}<div class="evquest">${STAR}<div><b>Задание: ${esc(where)}.</b><br><b>В локации: ${pay}${BOOK} ${EVENTS[Q.event].num}.</b></div></div>`;
}
const TERRAIN_ADJ = { forest: 'лесная', mountain: 'горная', water: 'водная' };
const br = (s) => esc(s || '').replace(/\n/g, '<br>').replace(/\[СОБЫТИЕ:(\d+)\]/g, (m, n) => `${BOOK} ${n}`);
/** Effect line of an equipment/companion card: the timing lead («Один раз за битву:») in bold. */
const gearText = (t) => esc(t).replace(/(Один раз за (?:битву|ход):|В течение всей битвы:)\s*/g, '<b>$1</b><br>').replace(/\[СОБЫТИЕ:(\d+)\]/g, `${BOOK} $1`);
export function eventCard(id, opts = {}) {
    const promptSeat = S.view?.prompt?.seat;
    const mage = opts.mage ?? (promptSeat != null && !!SCHOOLS[S.view?.players?.[promptSeat]?.school]?.mage);
    const ev = (mage ? SORCERER_EVENTS : EVENTS)[id];
    if (!ev) return '';
    const st = opts.stage || 'full';
    if (ev.gear && ART[id]) {
        // Equipment / companion with its printed face available: the card exactly as printed.
        return `<div class="evcard gear printed ${opts.small ? 'small' : ''} ${opts.cls || ''}" data-id="${esc(id)}" data-tip="${esc(ev.name + ': ' + ev.text)}" style="background-image:${artCss(id)}"></div>`;
    }
    if (ev.gear) {
        return `<div class="evcard gear ${opts.small ? 'small' : ''} ${opts.cls || ''}" data-id="${esc(id)}" data-tip="${esc(ev.name + ': ' + ev.text)}">
            <div class="evart" style="background-image:${artCss(id, '#6a4a2a', 'combat')}"></div>
            <div class="evbox"><div class="evkind">${esc(ev.kind || 'Снаряжение')}</div><p>Положите эту карту перед собой.</p><img class="evdiv" src="${A}event-div.webp" alt="">
            <div class="evname">${esc(ev.name)}</div>${ev.story && !opts.small ? `<p class="evstory">${br(ev.story)}</p>` : ''}<p class="eff">${gearText(ev.text)}</p></div></div>`;
    }
    let body = para(ev.intro);
    if (ev.text && !ev.a && !ev.fx && !ev.effect) body += `<p class="eff">${br(ev.text)}</p>`; // Skellige island events: bare text only
    if (ev.a) {
        const line = (k) => `<div class="evopt ${opts.pick === k ? 'on' : ''}" ${opts.choose ? `data-c="${k}"` : ''}>${disc(k)}<span>${esc(ev[k].label)}</span></div>`;
        if (st === 'choose') {
            body += line('a') + line('b') + `<img class="evdiv" src="${A}event-div.webp" alt="">` + `<div class="evhide"><span>Последствия откроются после выбора</span></div>`;
        } else {
            // Each option with its consequences right under it (А + последствия, divider, Б + …).
            // Flavour only on a fully shown card or for the picked option; the unpicked one keeps
            // its bold effects only under the open-outcomes rule.
            const flavour = (k) => st === 'full' || (st === 'outcome' && opts.pick === k);
            const shown = (k) => st === 'full' || st === 'open' || opts.pick === k || (st === 'outcome' && opts.open);
            const block = (k) => {
                const off = st === 'outcome' && opts.pick !== k;
                const res = shown(k) ? `<div class="evres">${flavour(k) && ev[k].outcome ? `<p class="evflav">${br(ev[k].outcome)}</p>` : ''}${effectHtml(ev[k])}</div>` : '';
                return `<div class="evpair ${off ? 'off' : ''} ${st === 'outcome' && opts.pick === k ? 'on' : ''}">${line(k)}${res}</div>`;
            };
            body += block('a') + `<img class="evdiv" src="${A}event-div.webp" alt="">` + block('b');
        }
    } else if (ev.fx && ev.fx.some(e => e.roll)) {
        const r = ev.fx.find(e => e.roll);
        const head = !r.by ? 'Бросьте кубик:' : r.by === 'combo' ? esc(ev.effect.split('\n').find(l => /разыграйте комбинацию/.test(l)) || '') : r.x2 ? `Умножьте уровень своего навыка ${SKILL_GEN_C[r.by]} на 2. Затем бросьте кубик и прибавьте выпавшее значение к результату. Выполните эффект согласно получившейся сумме:` : r.by === 'level' ? 'По уровню ведьмака:' : r.by === 'elixirs' ? 'По количеству сброшенных эликсиров:' : `По навыку ${SKILL_GEN_C[r.by]}:`;
        const preL = (ev.effect || '').split('\n').filter(l => l && !/^(Бросьте кубик:|При любом результате|Умножьте уровень|Если навык|Если уровень|По навыку|\d)/.test(l) && !/разыграйте комбинацию/.test(l));
        if (preL.length) body += `<p class="eff">${br(preL.join('\n'))}</p>`;
        body += `<p class="eff">${head}</p>` + r.roll.map(b => `<div class="evroll ${opts.dice != null ? (opts.dice >= b.from && opts.dice <= b.to ? 'on' : 'off') : ''}"><b class="rng">${b.to >= 99 ? b.from + '+' : b.from === b.to ? b.from : b.from + '–' + b.to}${r.by === 'combo' ? ' урона' : ''}:</b><div>${b.text && opts.dice != null && opts.dice >= b.from && opts.dice <= b.to ? `<p>${esc(b.text)}</p>` : ''}${b.effect ? `<p class="eff">${br(b.effect)}</p>` : ''}</div></div>`).join('');
        const tail = ev.effect.split('\n').filter(l => l.startsWith('При любом результате'));
        if (tail.length) body += `<p class="eff">${br(tail.join('\n'))}</p>`;
    } else if (ev.effect) {
        body += `<img class="evdiv" src="${A}event-div.webp" alt="">` + effectHtml(ev);
    }
    return `<div class="evcard ${opts.small ? 'small' : ''} ${opts.cls || ''}" data-id="${esc(id)}">${body}</div>`;
}
export { SKILL_NAME };
const SKILL_GEN_C = { combat: 'сражения', defense: 'защиты', alchemy: 'алхимии', spec: 'специализации' };
