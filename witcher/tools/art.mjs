// One-off asset tool: cuts the card ILLUSTRATIONS out of the scanned atlases in Witcher/ into
// client/art/<ID>.webp (the folder the client already reads instead of placeholders).
//
//  - action cards (starter + common): the whole 579 × 899 cell. The client draws the card frame
//    cut from the same scans (tools/frames.mjs) on top in the same pixel space, so the art lines
//    up with the frame exactly; the printed icons, name and cost under the frame are covered.
//  - monsters: the illustration above the name box of the small monster card.
//  - elixirs: the illustration between the name box and the flavour strip.
//  - equipment and companions (Ивенты 1): the whole card — it is shown as printed, the text
//    of these cards is never hidden. Other event cards are parchment only and are typeset by
//    the client (outcomes must stay covered until picked).
//
// Needs `sharp`, which is NOT a dependency of the game — run once on a developer machine:
//   SHARP=/path/to/node_modules/sharp node witcher/tools/art.mjs [actions|monsters|potions|bombs|gear|trail]
// Output (committed): witcher/client/art/*.webp. A hand-made file with the same ID but another
// extension (jpg/png) wins in the art index only if this one is deleted.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { createRequire } from 'node:module';
import { CARDS } from '../shared/engine/util.mjs';
import { MONSTERS, POTIONS, LEGENDS, LEGATTACKS, LEGMOVES, RUINS } from '../shared/data/gen-data.mjs';
import { EVENTS } from '../shared/data/events-data.mjs';
import { BOMBS } from '../shared/data/bombs-data.mjs';
import { MASTERS, UNIQUES, MUTAGENS } from '../shared/data/trail-data.mjs';
import { MAGE_COMMON, MAGE_START, MAGES, MAGE_TROPHIES, MAGE_UNIQUES } from '../shared/data/mages-data.mjs';

const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP || 'sharp');
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '../../Witcher');
const OUT = path.join(HERE, '../client/art');
const W = 579, H = 899;
const ATLAS = {
    A: 'Ведьмаки/31CF952873EE4D08B5859BA3EDF6FE2D3BD34A9A_httpcloud3steamusercontentcomugc20339843692024610201309DCB81F4B7AA9B217E29D4656DD593C544458.jpg',
    B: 'Ведьмаки/1058E3132D875A0D4B5202AC5990B30F6AEDD39F_httpcloud3steamusercontentcomugc2033984369202461196236CD89275EB685C16C282EB1B610F952BCBB4B6.jpg',
    S: 'Ведьмаки/Стартовые колоды.jpg',
    MON: 'Монстры/Упрощённые карты монстров.jpg',
    POT: 'Доп колоды/Зелья.jpg',
    BOMB: 'Доп колоды/Бомбы.jpg',
    M: 'Ведьмаки/4E644DF6BCD4C59326ADA604F3FE2B1A029470CD_httpcloud3steamusercontentcomugc2033984369202594531F621553636B9C5DE48E7E4D8956E483531A1F905.jpg',
    U: 'Ведьмаки/Трофеи и стартовые карты.jpg',
    MUT: 'Доп колоды/Мутагены.jpg',
    EV1: 'События/Ивенты 1.jpg',
    EV2: 'События/Ивенты 2.jpg',
    // The illustration-only legendary cards (no attack columns): the 29AF… scan.
    LEG: 'Легендарные монстры/29AF9C88C882690F92A56A6CFBA6861F1086FA4F_httpcloud3steamusercontentcomugc203398436920798075357E44F29EA2D9630C22CB5500520B12653C47A06.jpg',
    LATK: 'Легендарные монстры/Атаки.jpg',
    LMOVE: 'Легендарные монстры/Движение.jpg',
    MA: 'Маги/7E05E2AB2CAF8FB1603B57D484E25690532621B4_httpcloud3steamusercontentcomugc2031733202613567955910710BBF7AEDE6A9683CBA640F9184C7B1698B2.jpg',
    MB: 'Маги/D1C52B6A620843DD4CFD14FF2E8912A289E4A442_httpcloud3steamusercontentcomugc2031733202613568169C2949658BB637E7B6F165851739A1CD3DBA2559F.jpg',
    MS: 'Маги/Стартовые колоды.jpg',
    MU: 'Маги/Личные карты.jpg',
    ...Object.fromEntries(Object.values(MAGES).map(m => ['MT-' + m.id, `Маги/${m.hero} трофей.jpg`])),
    BIGMON: 'Монстры/C0A412B0121E82D71EABEBF758DFFE90C7A48D97_httpcloud3steamusercontentcomugc2033984369207806355AEF8C8D40EC913C9B22322C8BA6B19479F00B8B9.jpg',
};
const cellOf = (c) => { const m = /^r(\d+)c(\d+)$/.exec(c); return [+m[1], +m[2]]; };
const atlases = new Map();
async function atlas(k) {
    // Decode each atlas once (they are 10–20k pixels on a side).
    if (!atlases.has(k)) atlases.set(k, await sharp(path.join(SRC, ATLAS[k]), { limitInputPixels: false }).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
    return atlases.get(k);
}
/** Cut a rectangle of cell (r, c) and save it as webp of the given width. */
async function cut(k, cell, box, file, width, cw = W, ch = H) {
    const { data, info } = await atlas(k);
    const [r, c] = cellOf(cell);
    await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 }, limitInputPixels: false })
        .extract({ left: (c - 1) * cw + box.x, top: (r - 1) * ch + box.y, width: box.w, height: box.h })
        .resize({ width }).webp({ quality: 78 }).toFile(path.join(OUT, file));
}

async function actions() {
    let n = 0;
    for (const c of Object.values(CARDS)) {
        if (c.printed) continue;
        const k = c.starter ? 'S' : c.id.startsWith('W-A') ? 'A' : 'B';
        await cut(k, c.cell, { x: 0, y: 0, w: W, h: H }, `${c.id}.webp`, 420);
        n++;
    }
    console.log('карты действий:', n);
}
// The small monster card is 579 × 899: the illustration fills it down to y ≈ 547, and under that comes
// the parchment panel with the ability text. Cutting at 600 dragged the top of the panel into the fight
// window — a strip of paper under the monster's chin. Cutting just above the panel keeps every drawing
// whole and leaves the printed text out of the portrait.
const MON_H = 538;

async function monsters() {
    for (const m of MONSTERS) await cut('MON', m.cell, { x: 0, y: 0, w: W, h: MON_H }, `${m.id}.webp`, 420);
    console.log('монстры:', MONSTERS.length);
}
async function bombs() {
    for (const b of BOMBS) await cut('BOMB', b.cell, { x: 60, y: 500, w: W - 120, h: 252 }, `${b.id}.webp`, 420);
    console.log('бомбы:', BOMBS.length);
}
/** «По следу монстра»: master/unique actions and mutagens are shown as printed (whole card). */
async function trail() {
    for (const c of [...MASTERS, ...UNIQUES]) await cut(c.printed, c.cell, { x: 0, y: 0, w: W, h: H }, `${c.id}.webp`, 480);
    for (const m of MUTAGENS) await cut('MUT', m.cell, { x: 0, y: 0, w: W, h: H }, `${m.id}.webp`, 480);
    console.log('мастерские/уникальные действия и мутагены:', MASTERS.length + UNIQUES.length + MUTAGENS.length);
}
async function potions() {
    for (const p of POTIONS) await cut('POT', p.cell, { x: 0, y: 236, w: W, h: 510 }, `${p.id}.webp`, 420);
    console.log('эликсиры:', POTIONS.length);
}
async function gear() {
    // Printed full-art cards: the cell is in the card's `src` («Ивенты 2 · r6c2»).
    const ids = Object.keys(EVENTS).filter(id => EVENTS[id].gear);
    for (const id of ids) {
        const [book, cell] = EVENTS[id].src.split(' · ');
        await cut(book === 'Ивенты 2' ? 'EV2' : 'EV1', cell, { x: 0, y: 0, w: W, h: H }, `${id}.webp`, 579);
    }
    console.log('снаряжение и спутники:', ids.length);
}

fs.mkdirSync(OUT, { recursive: true });
/** Witcher trophies (Ведьмаки/Трофеи.md): the printed card, columns 2–5 of the atlas, 4 per school. */
async function witcherTrophies() {
    for (let r = 1; r <= 7; r++) for (let c = 2; c <= 5; c++) {
        const n = (r - 1) * 4 + (c - 1);
        await cut('U', `r${r}c${c}`, { x: 0, y: 0, w: W, h: H }, `WITCHER-TROPHY-${String(n).padStart(2, '0')}.webp`, 420);
    }
    console.log('трофеи ведьмаков: 28');
}
/** «Легендарная охота»: large cards (929 × 1160 cells), combat and movement cards, ruin tokens — as printed. */
async function legend() {
    for (const l of LEGENDS) await cut('LEG', l.cell, { x: 0, y: 0, w: 929, h: 1160 }, `${l.id}.webp`, 640, 929, 1160);
    for (const a of LEGATTACKS) await cut('LATK', a.cell, { x: 0, y: 0, w: W, h: H }, `${a.id}.webp`, 420);
    for (const m of LEGMOVES) await cut('LMOVE', m.cell, { x: 0, y: 0, w: W, h: H }, `${m.id}.webp`, 420);
    for (const r of RUINS) await sharp(path.join(SRC, 'Легендарные монстры', r.file)).resize({ width: 200 }).webp({ quality: 80 }).toFile(path.join(OUT, `${r.id}.webp`));
    console.log('легендарная охота:', LEGENDS.length + LEGATTACKS.length + LEGMOVES.length + RUINS.length);
}
/** «Скеллиге»: Dagon's illustration (large card r5c6, 929 × 1160 cells). The gifts are typeset by the
 *  client: the scan of DAGON-GIFT-02 (r1c2) repeats the text of 04 (Скелиге/Дары Дагона.md). */
async function skellige() {
    await cut('BIGMON', 'r5c6', { x: 0, y: 0, w: 929, h: 780 }, 'DAGON.webp', 420, 929, 1160);
    console.log('Скеллиге: 1');
}
/** «Чародеи»: mage action cards and trophies as printed (whole 579 × 899 cell); the small cards of
 *  Кащей (r5c1) of the monster atlas (the extra-monster set). */
/** «Чародеи»: only the personal cards (MAGE-UNIQUE-01..05). */
async function mageUniques() {
    for (const c of MAGE_UNIQUES) await cut('MU', c.cell, { x: 0, y: 0, w: W, h: H }, `${c.id}.webp`, 480);
    console.log('личные карты чародеев:', MAGE_UNIQUES.length);
}
async function mages() {
    await mageUniques();
    for (const c of MAGE_COMMON) await cut(c.id.startsWith('M-A-') ? 'MA' : 'MB', c.cell, { x: 0, y: 0, w: W, h: H }, `${c.id}.webp`, 480);
    for (const c of MAGE_START) await cut('MS', c.cell, { x: 0, y: 0, w: W, h: H }, `${c.id}.webp`, 480);
    for (const t of MAGE_TROPHIES) await cut('MT-' + t.mage, t.cell, { x: 0, y: 0, w: W, h: H }, `${t.id}.webp`, 420);
    for (const m of MONSTERS.filter(m => m.id === 'MON-29')) await cut('MON', m.cell, { x: 0, y: 0, w: W, h: MON_H }, `${m.id}.webp`, 420);
    console.log('чародеи:', MAGE_COMMON.length + MAGE_START.length + MAGE_TROPHIES.length, '+ Кащей');
}
const only = process.argv[2];
if (only === 'mages') await mages();
if (only === 'mu') await mageUniques();
if (only === 'sk') await skellige();
if (only === 'legend') await legend();
if (only === 'wtrophies') await witcherTrophies();
if (!only || only === 'actions') await actions();
if (!only || only === 'monsters') await monsters();
if (!only || only === 'potions') await potions();
if (!only || only === 'bombs') await bombs();
if (!only || only === 'gear') await gear();
if (!only || only === 'trail') await trail();
