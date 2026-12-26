// «Ни одна способность монстра не ждёт хода, которого не будет».
// node witcher/tools/monster-audit.mjs [--check]
//
// The printed rules give the *player controlling the monster* a few decisions, and the base rules
// also say who takes them when nobody controls the monster (solo). Every such card must therefore be
// automated for the side the game plays. This tool compares the printed texts with the engine:
//   • which large cards mention the controlling player at all,
//   • which of those decisions the engine implements,
//   • who takes each of them in a solo game, with a bot controller, and at a live table.
// A card that mentions the controller with no engine decision behind it (or the other way round)
// breaks `--check` — the audit is the gate, the reasoning is printed for a human.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { BIG, DISCARD, ATTACKS } from '../shared/data/vuln-data.mjs';
import { LEGEND } from '../shared/data/legend-data.mjs';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
const ROMAN = ['I', 'II', 'III', 'IV'];
const MD = 'Witcher/Монстры/Большие карты монстров.md';

/** Cards whose printed text mentions the controlling player, with the quoted sentence. */
function printedController() {
    const text = fs.readFileSync(path.join(ROOT, MD), 'utf8');
    const out = [];
    const re = /^## (MON-LARGE-\d+) — (.+)$/gm;
    const heads = [...text.matchAll(re)];
    heads.forEach((h, i) => {
        const body = text.slice(h.index, i + 1 < heads.length ? heads[i + 1].index : text.length);
        for (const sent of body.split(/(?<=\.)\s+/)) {
            if (!/контролирующ/.test(sent)) continue;
            const clean = sent.replace(/^#+\s*[^А-Яа-яЁё]*/u, '').replace(/\s+/g, ' ').trim();
            out.push({ name: h[2].trim(), sentence: clean });
        }
    });
    return out;
}

/** The decisions the engine gives to the controlling player (engine/vuln.mjs, engine/fight.mjs). */
export function engineDecisions() {
    const out = [];
    for (const [id, d] of Object.entries(DISCARD)) {
        if (d.poolPick) out.push({ id, where: 'способность сброса', kind: 'карта из сброса монстра — на верх запаса жизни', auto: 'случайная карта' });
        if (d.cheapest) out.push({ id, where: 'способность сброса', kind: 'самая дешёвая карта руки активного игрока', auto: 'игрок берёт самую дешёвую' });
        if (d.nextM && d.nextM.chooseType) out.push({ id, where: 'способность сброса', kind: 'тип атаки после открытия карты', auto: 'атака по большему урону' });
    }
    for (const [id, list] of Object.entries(ATTACKS)) {
        (list || []).forEach((ops, i) => {
            if ((ops || []).some(o => o.k === 'nextM' && o.chooseType)) out.push({ id, where: `особая атака ${ROMAN[i]}`, kind: 'тип атаки после открытия карты', auto: 'атака по большему урону' });
        });
    }
    return out;
}

/** Туманник: the printed rule is the opposite — the controller does not choose on the first turn. */
const NO_CHOICE_CARDS = { 'MON-04': 'первый ход: контролирующий не выбирает тип атаки — игра применяет атаку с большим сбросом' };

export function auditCards() {
    const printed = printedController();
    const decisions = engineDecisions();
    const problems = [];
    const byName = new Map(Object.values(BIG).map(b => [b.name, b.id]));
    const rows = [];
    for (const p of printed) {
        const id = byName.get(p.name);
        if (!id) { problems.push(`печатный текст упоминает контролёра у «${p.name}», но такой большой карты нет в данных`); continue; }
        const own = decisions.filter(d => d.id === id);
        if (!own.length && !NO_CHOICE_CARDS[id]) problems.push(`${id} «${p.name}»: текст требует решения контролёра, а движок такого решения не знает`);
        rows.push({ id, name: p.name, printed: p.sentence, own });
    }
    for (const d of decisions) {
        if (!printed.some(p => byName.get(p.name) === d.id)) problems.push(`${d.id}: движок спрашивает контролёра (${d.where}), а печатный текст об этом не говорит`);
    }
    rows.sort((a, b) => a.id.localeCompare(b.id));
    return { rows, problems, decisions };
}

if (process.argv[1] && process.argv[1].endsWith('monster-audit.mjs')) {
    const { rows, problems, decisions } = auditCards();
    if (process.argv.includes('--check')) {
        // Gate mode: one line, and the exit code carried by the problems (check.mjs reads it).
        console.log(`    ${rows.length} карт с контролёром, ${decisions.length} решений движка, расхождений: ${problems.length}`);
        for (const p of problems) console.log('  • ' + p);
        process.exit(problems.length ? 1 : 0);
    }
    console.log(`Печатные тексты: большие карты, где правила называют игрока, контролирующего монстра (${MD})\n`);
    for (const r of rows) {
        console.log(`  ${r.id} ${r.name}`);
        console.log(`    текст:   «${r.printed}»`);
        if (r.own.length) {
            for (const d of r.own) console.log(`    движок:  ${d.where} — ${d.kind}; в одиночной игре / у бота / у сданного места: ${d.auto}`);
        } else {
            console.log(`    движок:  ${NO_CHOICE_CARDS[r.id] || 'решения нет'}`);
        }
    }
    console.log(`\nРешений контролёра в движке: ${decisions.length}`);
    for (const d of decisions) console.log(`  ${d.id} · ${d.where} · ${d.kind} (соло/бот: ${d.auto})`);
    const legendary = Object.values(LEGEND).filter(L => L.id !== 'TUT-VAMPIRE').length;
    console.log(`\nЛегендарные монстры: ${legendary} шт.; их способности и особые атаки решений контролёра не требуют (проверено тестами tools/monster-auto.test.mjs).`);
    if (problems.length) {
        console.log('\nПроблемы:');
        for (const p of problems) console.log('  • ' + p);
        process.exit(1);
    }
    console.log('\nВсе способности с контролёром автоматизированы: за монстра, которым играет игра, решает игра.');
}
