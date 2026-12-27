// ============================================================================
//  eu-guard.mjs — the "no spaghetti" check: one rule, one place.
// ----------------------------------------------------------------------------
//  node tools/eu-guard.mjs           run every gate, exit 1 on the first failure
//  node tools/eu-guard.mjs --list    names of the gates
//
//  This is a CODE check, not a style opinion. It reads the repository and fails
//  on the four ways duplicate logic appears in practice:
//
//   single-source  nothing outside EURules.apply writes the state; no helper
//                  that rebuilds a rule (buildShip / buildShipInPort …)
//   ui-writes      the panel layer never applies commands or assigns state
//   view-leak      every state field is either in the view, deliberately hidden,
//                  or the build fails
//   intents        every command has a schema and is listed for some role
//
//  Adding a file, a command or a state field is therefore always a deliberate
//  act: the check names what is missing.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', ylw: '\x1b[33m', cyn: '\x1b[36m' };

const EU_DIR = path.join(ROOT, 'js', 'eu');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const euFiles = () => fs.readdirSync(EU_DIR).filter(f => f.endsWith('.js')).sort();
const stripComments = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/**
 * The corpus a gate reads: file name, path and comment-free source.
 * Tests build one from literals, so a gate that stops working is visible.
 * @param {Record<string,string>} [files] rel path -> source; default: the repository
 */
function sources(files) {
    if (files) {
        return Object.entries(files).map(([rel, src]) => ({
            name: rel.split('/').pop(), rel, src: stripComments(src),
        })).sort((a, b) => a.rel.localeCompare(b.rel));
    }
    return euFiles().map(name => ({
        name,
        rel: 'js/eu/' + name,
        src: stripComments(fs.readFileSync(path.join(EU_DIR, name), 'utf8')),
    }));
}

// ---------------------------------------------------------------------------
const gates = [];

/** Nothing outside EURules.apply may assign a game-state field. */
gates.push({
    id: 'single-source',
    title: 'состояние пишет только EURules',
    run(files) {
        const problems = [];
        // Fields of the state that are game numbers, not bookkeeping.
        const FIELDS = ['ducats', 'manpower', 'stability', 'prestige', 'units', 'ships', 'army'];
        const WRITERS = new Set(['EURules.js', 'EUState.js']);
        for (const f of sources(files)) {
            if (WRITERS.has(f.name)) continue;
            for (const field of FIELDS) {
                const rx = new RegExp(`(?:state|\\.state|s)\\.${field}\\s*(?:\\+\\+|--|[+\\-*/]?=(?!=))`);
                if (rx.test(f.src)) problems.push(`${f.rel}: пишет ${field} в обход EURules`);
            }
            if (/\.apply\(\s*(state|EU_RULES)/.test(f.src) && f.name !== 'EUApp.js') {
                problems.push(`${f.rel}: вызывает apply — это делает только сервер`);
            }
        }
        // Duplicate builders: the same verb with a place glued on.
        const names = new Map();
        for (const f of sources(files)) {
            // Browsers and node both see `function name(` and `name = function`;
            // class methods are not rule helpers, so they are not collected.
            for (const m of f.src.matchAll(/\b(?:function\s+(?:[\w$]+\s*,?\s*)?)(build|recruit|create|make|add)([A-Z][\w$]*)|\b(build|recruit|create|make|add)([A-Z][\w$]*)\s*=\s*(?:function|\()/g)) {
                names.set((m[1] || m[3]) + (m[2] || m[4]), f.rel);
            }
        }
        // buildShip / buildShipInPort / buildShipAtPort all reduce to buildShip:
        // the base name exists and a variant with a place glued on appears.
        const SUFFIX = /(InPort|OnBoard|AtPort|InSeat|ForSeat|InArea|InProvince|Local|Alt|2)$/;
        const groups = new Map();
        for (const [name, file] of names) {
            const base = name.replace(SUFFIX, '');
            if (base === name) continue;
            const list = groups.get(base) || [];
            list.push(name + ' (' + file + ')');
            groups.set(base, list);
        }
        for (const [key, list] of groups) {
            // The duplicates are the two spellings of one rule, whatever the base is.
            problems.push('двойник правила ' + key + ': ' + list.join(', '));
        }
        return problems;
    },
});

/** The panel layer draws and sends intents; it never becomes a second engine. */
gates.push({
    id: 'ui-writes',
    title: 'интерфейс не меняет состояние',
    run(files) {
        const problems = [];
        for (const f of sources(files)) {
            if (!/^EU(App|View|UI)/.test(f.name)) continue;
            if (/\bEURules\.apply\b/.test(f.src)) problems.push(`${f.rel}: вызывает EURules.apply`);
            if (/\bstate\.[a-zA-Z]+\s*=(?!=)/.test(f.src)) problems.push(`${f.rel}: присваивает полю state`);
            if (/\bEUState\.random\b|\bEUState\.shuffle\b/.test(f.src)) problems.push(`${f.rel}: тянет случайность из состояния`);
        }
        // The client may only touch the network through EUNet.
        for (const f of sources(files)) {
            if (!/^EU(App|UI)/.test(f.name)) continue;
            if (/\bnew WebSocket\b/.test(f.src)) problems.push(`${f.rel}: открывает сокет сам — это делает EUNet`);
        }
        return problems;
    },
});

/** Every state field is either public, seat-local, or deliberately hidden. */
gates.push({
    id: 'view-leak',
    title: 'каждое поле состояния учтено в виде',
    run(files) {
        const state = (files && files['js/eu/EUState.js']) || read('js/eu/EUState.js');
        const view = (files && files['js/eu/EUView.js']) || read('js/eu/EUView.js');
        const shape = state.slice(state.indexOf('SHAPE: {'), state.indexOf('},', state.indexOf('SHAPE: {')));
        const fields = [...shape.matchAll(/^\s*([a-zA-Z_][\w]*)\s*:\s*'(public|seat|secret)'/gm)].map(m => m[1]);
        if (!fields.length) return ['EUState.SHAPE пуст — нечего проверять'];
        const problems = [];
        const hidden = /HIDDEN:\s*\[([^\]]*)\]/.exec(view);
        const hiddenList = hidden ? [...hidden[1].matchAll(/'([^']+)'/g)].map(m => m[1]) : [];
        const uses = /USES:\s*\[([^\]]*)\]/.exec(view);
        const usedList = uses ? [...uses[1].matchAll(/'([^']+)'/g)].map(m => m[1]) : [];
        for (const field of fields) {
            if (!hiddenList.includes(field) && !usedList.includes(field)) {
                problems.push(`поле ${field} ни в EU_VIEW.USES, ни в EU_VIEW.HIDDEN`);
            }
        }
        for (const field of hiddenList.concat(usedList)) {
            if (!fields.includes(field)) problems.push(`EU_VIEW ссылается на несуществующее поле ${field}`);
        }
        return problems;
    },
});

/** Every registered command has a schema, a hint, and a role that may send it. */
gates.push({
    id: 'intents',
    title: 'у каждой команды есть схема и роль',
    run(files) {
        const rules = (files && files['js/eu/EURules.js']) || read('js/eu/EURules.js');
        const view = (files && files['js/eu/EUView.js']) || read('js/eu/EUView.js');
        const names = [...rules.matchAll(/EURules\.add\('([^']+)'/g)].map(m => m[1]);
        const problems = [];
        if (!names.length) return ['ни одна команда не объявлена'];
        for (const name of names) {
            const block = rules.slice(rules.indexOf(`EURules.add('${name}'`));
            const end = block.indexOf('\n});');
            const body = block.slice(0, end < 0 ? 2000 : end);
            if (!/fields:\s*\{/.test(body)) problems.push(`${name}: нет схемы полей`);
            if (!/hint:\s*'[^']+'/.test(body)) problems.push(`${name}: нет подсказки (hint)`);
            if (!/\bapply\(/.test(body)) problems.push(`${name}: нет apply`);
            const sentBy = /host: \[([^\]]*)\]/.exec(view);
            const list = sentBy ? sentBy[1] : '';
            const declared = ['host', 'player', 'spectator'].some(role => {
                const rx = new RegExp(role + ':\\s*\\[([^\\]]*)\\]');
                const m = rx.exec(view);
                return Boolean(m && m[1].includes(`'${name}'`));
            });
            if (!declared) problems.push(`${name}: ни одна роль не может отправить команду (EU_VIEW.ACTIONS)`);
            if (list === '') problems.push(`${name}: EU_VIEW.ACTIONS не разобран`);
        }
        // The opposite direction: a role lists a command that does not exist.
        for (const m of view.matchAll(/(host|player|spectator):\s*\[([^\]]*)\]/g)) {
            for (const c of m[2].matchAll(/'([^']+)'/g)) {
                if (!names.includes(c[1])) problems.push(`EU_VIEW.ACTIONS: ${m[1]} может отправить несуществующую ${c[1]}`);
            }
        }
        return problems;
    },
});

/** A game number may live only in EURulesData.js; every other file reads it. */
gates.push({
    id: 'numbers',
    title: 'числа правил — только в EURulesData',
    run(files) {
        const problems = [];
        // Literals that look like a rule: a price of a unit, the pass table, ten.
        // Bookkeeping constants (a counter of 0, a slice length) are not rules and
        // are named in ALLOW so this gate stays about the rules.
        // Text in quotes is a message, not a number: cutting it out first keeps the
        // gate about arithmetic and stops it reading Russian hints as prices.
        const ALLOW = /(\.length|slice\(|\(0\)|\|\||&&|Math\.|\[0\]|\bTS\b)/;
        const noText = src => src.replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/"(?:[^"\\]|\\.)*"/g, '""');
        // Drawing and layout files carry pixels, not rules: their numbers are
        // coordinates and sizes, checked by the geometry test of EUIcons.
        const VISUAL = new Set(['EUIcons.js', 'EUApp.js', 'EUView.js', 'EUNet.js', 'EUState.js',
            'EUAtlasData.js', 'EUCardArt.js', 'EUPresentation.js',
            'EUMap.js', 'EUBoardLabels.js', 'EUWorld3D.js', 'EUHud.js', 'EUClient.js', 'EUGame3D.js', 'main_eu3d.js']);
        for (const raw of sources(files)) {
            if (raw.name === 'EURulesData.js' || raw.name === 'EUData.js' || VISUAL.has(raw.name)) continue;
            const f = { ...raw, src: noText(raw.src) };
            // A number that is a value, not a label: after = : ( , or in a sum.
            for (const m of f.src.matchAll(/[=(,:]\s*(\d+(?:\.\d+)?)\b|\+\s*(\d+(?:\.\d+)?)\b|\*\s*(\d+(?:\.\d+)?)\b/g)) {
                const num = Number(m[1] || m[2] || m[3]);
                // 0 and 1 are counters and indexes, not rules; the rest is content.
                if (num === 0 || num === 1) continue;

                const line = f.src.slice(Math.max(0, m.index - 60), m.index + 40);
                if (ALLOW.test(line)) continue;
                problems.push(`${f.rel}: число ${num} вне EURulesData — ${line.trim().split('\n').pop()}`);
            }
        }
        return problems;
    },
});

/**
 * Each open task names a machine-checkable witness: missing data or a present
 * implementation limitation. This checks those witnesses, not rule completeness.
 * Imported data retires a data debt, not the separate unimplemented mechanics.
 *
 * Closing a debt is deleting its entry, not editing this gate.
 */
gates.push({
    id: 'debts',
    title: 'реестр открытых задач согласован с данными и кодом',
    run(files) {
        // A test writes its own registry and its own witness file, so the gate is
        // proven to bite instead of being trusted.
        const REG = 'EU4/transcription/DEBTS.json';
        const text = rel => (files && rel in files ? files[rel]
            : (fs.existsSync(path.join(ROOT, rel)) ? read(rel) : null));
        const src = text(REG);
        if (src === null) return [REG + ': реестра долгов нет'];
        let book;
        try {
            book = JSON.parse(src);
        } catch (e) {
            return ['DEBTS.json: не разбирается — ' + e.message];
        }
        const problems = [];
        const seen = new Set();
        for (const debt of book.debts || []) {
            if (!debt.id || !/^DEBT-[A-Z]+-\d+$/.test(debt.id)) {
                problems.push((debt.id || '?') + ': id не по форме DEBT-РАЗДЕЛ-N');
                continue;
            }
            if (seen.has(debt.id)) problems.push(debt.id + ': id повторён');
            seen.add(debt.id);
            for (const key of ['title', 'need', 'blocks', 'fix', 'owner']) {
                if (!debt[key]) problems.push(debt.id + ': нет поля ' + key);
            }
            const g = debt.guard;
            if (!g || !g.file) {
                problems.push(debt.id + ': нет машинной проверки (guard.file) — долг станет прозой');
                continue;
            }
            const body = text(g.file);
            if (body === null) {
                problems.push(debt.id + ': guard.file не существует — ' + g.file);
                continue;
            }
            for (const word of g.missing || []) {
                const rx = new RegExp('(^|[^\\w])' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\w]|$)');
                if (rx.test(body)) {
                    problems.push(debt.id + ': данные пришли — «' + word + '» уже есть в '
                        + g.file + ': долг закрывать, запись удалять');
                }
            }
            for (const word of g.present || []) {
                if (!body.includes(word)) problems.push(debt.id + ': ожидалось «' + word + '» в ' + g.file + ' — проверка ослепла');
            }
            if (g.missing_port_field) {
                let parsed = null;
                try { parsed = JSON.parse(body); } catch (e) { problems.push(debt.id + ': ' + g.file + ' не JSON'); }
                const areas = (parsed && parsed.areas) || Object.values((parsed && parsed.years) || {})
                    .flatMap(side => side.areas || []);
                if (areas.some(a => a && Object.prototype.hasOwnProperty.call(a, 'ports'))) {
                    problems.push(debt.id + ': у областей появилось поле ports — долг закрывать');
                }
            }
        }
        return problems;
    },
});

// ---------------------------------------------------------------------------
export const GATES = gates;

/**
 * Run every gate on a corpus. The main block below uses the repository; tests
 * use hand-written files to prove a gate still bites.
 * @param {Record<string,string>} [files]
 * @returns {Record<string,string[]>} gate id -> problems
 */
export function runGuards(files) {
    const out = {};
    for (const gate of gates) out[gate.id] = gate.run(files);
    return out;
}

const isMain = Boolean(process.argv[1]) && import.meta.url === url.pathToFileURL(process.argv[1]).href;
if (isMain && process.argv.includes('--list')) {
    for (const g of gates) console.log(g.id + ' — ' + g.title);
    process.exit(0);
}

if (isMain) console.log('\n' + C.cyn + C.b + '  EU4 — защита от дублей' + C.r + C.dim + ' (правило: одна команда — один код)' + C.r + '\n');
if (isMain) {
let failed = 0;
for (const gate of gates) {
    const problems = gate.run();
    if (problems.length) {
        failed++;
        console.log(`  ${C.red}x ${C.r}${C.b}${gate.id}${C.r} ${C.dim}${gate.title}${C.r}`);
        for (const p of problems) console.log('      ' + C.red + '· ' + C.r + p);
    } else {
        console.log(`  ${C.grn}ok${C.r} ${C.b}${gate.id}${C.r} ${C.dim}${gate.title}${C.r}`);
    }
}
console.log('\n' + (failed
    ? C.red + C.b + `  Нарушено гейтов: ${failed}. Правило живёт не в своём доме — чинить сейчас.` + C.r
    : C.grn + C.b + '  Все гейты чисты.' + C.r) + '\n');
process.exit(failed ? 1 : 0);
}
