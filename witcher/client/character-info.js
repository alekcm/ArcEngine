// Character reference shared by the lobby picker and the in-game player sheet.
// The sheet follows the printed character plate: four skill columns (Сражение, Защита,
// Алхимия, Специализация) with levels V → I, the current level marked. What a level gives
// is drawn in the cell itself as icons and numbers — no hovering needed; the cursor
// tooltip only reminds what the numbers mean. The specialization ability is described
// once, in the header; each level cell shows only its own numbers.
import { SCHOOLS, SKILLS, skillName, SPEC_TABLE, SKILL_VALUE, LEVEL_DRAW, isMage, BALANCES, CAT_MULLIGAN } from '/shared/data/rules-data.mjs';
import { SKILLTROPHIES } from '/shared/data/gen-data.mjs';
import { MAGES } from '/shared/data/mages-data.mjs';
import { esc } from './cards.js';
import { icon } from './icons.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const signed = (n) => n > 0 ? `+${n}` : `${n}`;
const plural = (n, one, few, many) => {
    const m = Math.abs(n) % 100, d = Math.abs(n) % 10;
    return m >= 11 && m <= 14 ? many : d === 1 ? one : d >= 2 && d <= 4 ? few : many;
};

/** One icon+number chip inside a level cell. `text` is shown instead of a number when given. */
/** The Cat's specialization row → its level (I..V) and the alternative balance's mulligan count. */
const catLevel = (row) => { const i = SPEC_TABLE.cat.findIndex(r => r[0] === row[0] && r[1] === row[1]); return i < 0 ? 1 : i + 1; };
const catPicks = (row) => CAT_MULLIGAN[catLevel(row) - 1] || 0;
const chip = (name, num, text = '') => `<span class="lv-chip">${icon(name)}${text ? `<b>${esc(text)}</b>` : num != null ? `<b>${num}</b>` : ''}</span>`;

/** Visible chips for a specialization level (SPEC_TABLE row). */
function specChips(school, v, balance = 'classic') {
    switch (school) {
        case 'wolf': return [chip('sword', v[0]), ...(v[1] ? [chip('draw', v[1])] : [])];
        case 'cat': return balance === 'alt' ? [chip('hand', catPicks(v))] : [chip('eye', v[0]), chip('hand', v[1])];
        case 'bear': return [...(v[0] ? [chip('shield', v[0])] : []), chip('draw', v[1])];
        case 'viper': return [chip('eye', v[0]), ...(v[1] ? [chip('card', `−${v[1]}`)] : [])];
        case 'griffin': return [chip(v[0] === 'top' ? 'top' : 'card', '', v[0] === 'top' ? 'верх сброса' : 'любая из сброса'), ...(v[1] ? [chip('card', `−${v[1]}`)] : [])];
        case 'ciri': return [...(v[0] ? [chip('sword', v[0])] : []), ...(v[1] ? [chip('draw', signed(v[1]))] : [])];
        case 'manticore': return [chip(balance === 'alt' ? 'alchemy' : 'elixir', v[0]), chip('sword', v[1]), ...(v[2] ? [chip('draw', v[2])] : [])];
        case 'alzur': case 'philippa': return [chip('dice', signed(v[0]))];
        case 'ardea': return [chip('bolt', v[0]), ...(v[1] ? [chip('draw', v[1])] : [])];
        case 'gehira': return [chip('sword', v[0]), ...(v[1] ? [chip('bolt', v[1])] : [])];
        case 'otar': return [chip('barrier', v[0]), ...(v[1] ? [chip('bolt', v[1])] : [])];
        default: return [chip('spec', '', v.join(' / '))];
    }
}

/** Effect of a specialization level, as a reminder for the hover tooltip. */
function specEffect(school, v, balance = 'classic') {
    switch (school) {
        case 'wolf': return `при комбинации из 3+ карт: урон ${signed(v[0])}${v[1] ? `, добор ${v[1]} ${plural(v[1], 'карты', 'карты', 'карт')}` : ''}`;
        case 'cat': return balance === 'alt'
            ? `сама в начале битвы: до ${catPicks(v)} ${plural(catPicks(v), 'возврата', 'возвратов', 'возвратов')} карты в колоду и открытие новой карты${catLevel(v) >= 4 ? '; +1 карта в начале битвы' : ''}`
            : `посмотреть ${v[0]} верхн. ${plural(v[0], 'карту', 'карты', 'карт')} колоды, взять ${v[1]}`;
        case 'bear': return `при щите 0: щит +${v[0]}, добор ${v[1]} ${plural(v[1], 'карты', 'карты', 'карт')}`;
        case 'viper': return `после сброса карт противником: посмотреть ${v[0]} верхн. ${plural(v[0], 'карту', 'карты', 'карт')}, отправить ${v[1]} в сброс`;
        case 'griffin': return v[0] === 'top'
            ? `взять верхнюю карту сброса, затем сбросить ${v[1]} из руки`
            : `взять любую карту из сброса${v[1] ? `, затем сбросить ${v[1]} из руки` : ''}`;
        case 'ciri': return `связь любого цвета; эффект связи: ${v[0]} урон${v[1] > 0 ? ` и добор ${v[1]} ${plural(v[1], 'карты', 'карты', 'карт')}` : v[1] < 0 ? ', добор на 1 карту меньше' : ''}`;
        case 'manticore': {
            const cost = balance === 'alt'
                ? `${v[0]} ${plural(v[0], 'заряд', 'заряда', 'зарядов')} алхимии`
                : `${v[0]} ${plural(v[0], 'эликсир', 'эликсира', 'эликсиров')}`;
            return `потратить ${cost}: ${v[1]} урон${v[2] ? ` и добор ${v[2]} ${plural(v[2], 'карты', 'карты', 'карт')}` : ''}`;
        }
        case 'alzur': case 'philippa': return `бонус к броску кубика: ${signed(v[0])}`;
        case 'ardea': return `энергия +${v[0]}${v[1] ? `, добор ${v[1]} ${plural(v[1], 'карты', 'карты', 'карт')}` : ''}`;
        case 'gehira': return `сбросить карту: ${v[0]} урон${v[1] ? `, энергия +${v[1]}` : ''}`;
        case 'otar': return `барьер +${v[0]}${v[1] ? `, энергия +${v[1]}` : ''}`;
        default: return v.join(' / ');
    }
}

// Alternative balance: the hand size the combat skill tops up to at the start of a battle
// (engine/fight.mjs COMBAT_PRE) and the price of buying back used elixirs by the alchemy skill
// (engine/fight.mjs, after the battle), both by level I..V.
const ALT_COMBAT_HAND = [0, 0, 1, 2, 3, 3];
const ALT_ELIXIR_BACK = [
    '1 эликсир за 2 золота',
    '1 эликсир за 1 золото',
    'до 2 эликсиров, каждый за 1 золото',
    'до 2 эликсиров: первый бесплатно, второй за 1 золото',
    'до 2 эликсиров: первый бесплатно, второй за 1 золото',
];

/** Effect of one level of one of the three basic skills (combat / defense / alchemy). */
function skillEffect(school, skill, level, balance = 'classic') {
    const n = SKILL_VALUE[level] || 0;
    const mage = isMage({ school });
    if (skill === 'combat') {
        if (balance !== 'alt') return `В конце хода битвы возьмите ${n} ${plural(n, 'карту', 'карты', 'карт')}`;
        const hand = ALT_COMBAT_HAND[level];
        return hand
            ? `В начале битвы: если в руке меньше ${hand} ${plural(hand, 'карты', 'карт', 'карт')}, доберите до ${hand}`
            : 'На этом уровне навык не даёт добора в начале битвы';
    }
    if (skill === 'defense') {
        return mage ? 'Мудрость: максимум энергии — 4' : `Максимальный щит — ${n}`;
    }
    if (skill === 'alchemy') {
        const base = balance === 'alt' && mage ? `Зарядов алхимии (эликсиры и бомбы) за битву — ${n}` : balance === 'alt' ? `Зарядов использования (эликсиры и бомбы) за битву — ${n}` : `Эликсиров и бомб за битву — ${n}`;
        if (balance !== 'alt') return base;
        return `${base}\nПосле битвы можно вернуть в руку использованные: ${ALT_ELIXIR_BACK[level - 1]}`;
    }
    return '';
}

/** The extra property the 5th level of a skill gives: the card of its skill trophy. */
function trophyLine(school, skill, balance = 'classic') {
    const sk = SKILLTROPHIES.find(t => t.skill === skill);
    if (!sk) return '';
    let text = skill === 'defense' && isMage({ school }) ? 'Один раз за битву: увеличьте свой уровень энергии на 3, если он равен 0.' : sk.text;
    // In the alternative balance the alchemy trophy also buys the elixirs back for free.
    if (skill === 'alchemy' && balance === 'alt') text += ' После битвы верните в руку до 4 использованных эликсиров бесплатно.';
    return `\nТрофей навыка: ${text}`;
}

/** Visible chip for a basic-skill level: the number the level gives, with its icon. */
function skillChip(school, skill, level, balance = 'classic') {
    const n = SKILL_VALUE[level] || 0;
    const mage = isMage({ school });
    if (skill === 'combat') return balance === 'alt' ? chip('hand', ALT_COMBAT_HAND[level]) : chip('draw', n);
    if (skill === 'defense') return chip(mage ? 'wisdom' : 'shield', mage ? 4 : n);
    if (skill === 'alchemy') return chip(balance === 'alt' && mage ? 'alchemy' : 'elixir', n);
    return '';
}

/** What the overall level of the character gives. */
function levelEffect(school, level, balance = 'classic') {
    const lines = [];
    if (balance === 'alt') {
        lines.push(`В конце своего хода битвы возьмите ${level} ${plural(level, 'карту', 'карты', 'карт')}`);
    } else if (LEVEL_DRAW[level]) {
        lines.push(`При получении уровня: ${LEVEL_DRAW[level]} ${plural(LEVEL_DRAW[level], 'карта', 'карты', 'карт')} (с мутагенами — вместо карт мутагены)`);
    }
    return lines.join('\n');
}

/** The specialization ability, described once — never repeated inside level cells. */
export function schoolAbility(school, balance = 'classic') {
    const m = MAGES[school];
    if (m) {
        if (school === 'alzur') {
            return 'Один раз за битву: потратьте 1 энергию и бросьте кубик.\n2+ — 1 урон\n4+ — 2 урона\n6+ — 3 урона';
        }
        if (school === 'otar') {
            return balance === 'alt'
                ? 'Телепортация: один раз за битву, сама в тот момент, когда удар монстра больше вашего барьера, — получите барьер и увеличьте энергию по уровню специализации.'
                : 'Телепортация: один раз за битву, сама в первый ход битвы, — получите барьер и увеличьте энергию по уровню специализации.';
        }
        if (school === 'philippa') {
            return `${m.specText} Формы: Кошка — взять 1 карту; с результата 3+ можно выбрать Волчицу (1 урон, энергия +1) или Медведицу (карта и барьер); с 5+ — Сову (любая карта из сброса).`;
        }
        return m.specText;
    }
    switch (school) {
        case 'wolf': return 'Специализация: при разыгрывании 3 карт и более за одну комбинацию, добавляет урон и добор, зависящий от уровня навыка';
        case 'cat': return balance === 'alt'
            ? 'Прыть: срабатывает сама в начале битвы — один раз за битву переберите карты руки. Выбранную карту верните в колоду, колоду перемешайте и откройте новую карту; её тоже можно вернуть. Остановиться можно в любой момент. Число возвратов по уровню специализации: I — 1, II — 2, III–V — 3. На IV и V уровне в начале битвы — ещё 1 карта.'
            : 'Прыть: один раз за битву в первый ход посмотреть верхние карты колоды и взять часть из них.';
        case 'bear': return 'Доспехи: срабатывают автоматически, когда щит достигает 0.';
        case 'viper': return 'Отравленный клинок: срабатывает, когда из запаса жизни монстра (или колоды противника) сброшена карта.';
        case 'griffin': return 'Магия: один раз за битву возьмите 1 карту с верха своего сброса, затем сбросьте из руки 2, 1 или 0 карт (по уровню I–III). На IV и V уровне вместо этого возьмите 1 любую карту из своего сброса.';
        case 'ciri': return 'Старшая Кровь: один раз за битву соединить карту с предыдущей связью любого цвета.';
        case 'manticore': return balance === 'alt'
            ? 'Быстрый метаболизм: один раз за битву потратить заряды алхимии, чтобы нанести урон и добрать карты.'
            : 'Быстрый метаболизм: один раз за битву сбросить эликсиры, чтобы нанести урон и добрать карты.';
        default: return '';
    }
}

/** What the alternative balance changes for a mage (the engine's own rules: charges, the alchemical
 *  composition, runes, and the barrier from the shield potion). */
const MAGE_ALT_NOTE = 'Алхимия даёт заряды за битву по уровню навыка: на эликсиры и бомбы. Эликсиры называются алхимическими составами, мутагены — рунами. Зелье, дающее у ведьмака щит, у чародея даёт барьер: 2 (улучшенное рецепт — 3).';
export function schoolInfoHtml(school, { skills = null, level = null, balance = 'classic' } = {}) {
    const sc = SCHOOLS[school];
    if (!sc) return '';
    const current = skills ? { combat: Number(skills.combat) || 0, defense: Number(skills.defense) || 0, alchemy: Number(skills.alchemy) || 0, spec: Number(skills.spec) || 0 } : null;
    const specRows = SPEC_TABLE[school] || [];
    const columns = SKILLS.map((skill) => {
        const cells = [5, 4, 3, 2, 1].map((level) => {
            const row = specRows[level - 1];
            const tip = skill === 'spec'
                ? (row ? `${sc.spec} · уровень ${ROMAN[level - 1]}: ${specEffect(school, row, balance)}` : '')
                : `${skillName({ school }, skill)} · уровень ${ROMAN[level - 1]}: ${skillEffect(school, skill, level, balance)}`;
            const full = level === 5 && tip ? tip + trophyLine(school, skill, balance) : tip;
            const body = skill === 'spec'
                ? (row ? specChips(school, row, balance).join('') : '')
                : skillChip(school, skill, level, balance);
            return `<div class="skill-cell${current && current[skill] === level ? ' current' : ''}" data-tip="${esc(full)}"><span class="lv-roman">${ROMAN[level - 1]}</span><span class="lv-chips">${body}</span></div>`;
        }).join('');
        return `<div class="skill-col"><h5>${esc(skillName({ school }, skill))}</h5>${cells}</div>`;
    }).join('');
    const levelCells = [5, 4, 3, 2, 1].map((lv) => {
        const tip = `Уровень ${ROMAN[lv - 1]}: ${levelEffect(school, lv, balance)}`;
        const n = balance === 'alt' ? lv : LEVEL_DRAW[lv] || 0;
        return `<div class="skill-cell${Number(level) === lv ? ' current' : ''}" data-tip="${esc(tip)}"><span class="lv-roman">${ROMAN[lv - 1]}</span><span class="lv-chips">${n ? chip('draw', n) : ''}</span></div>`;
    }).join('');
    const levelColumn = `<div class="skill-col level-col"><h5>Уровень</h5>${levelCells}</div>`;
    const ability = schoolAbility(school, balance);
    return `<div class="char-sheet" style="--char:${sc.color}">
        <header><span class="char-mark"></span><div><h3>${esc(sc.hero)} · ${esc(sc.school)}</h3>${level != null ? `<span class="char-level">ур. <b>${level}</b></span>` : ''}<span class="char-balance">${esc(BALANCES[balance === 'alt' ? 'alt' : 'classic'].name)}</span></div></header>
        ${ability ? `<section class="char-ability"><h4>Способность школы</h4><p>${esc(ability).replace(/\n/g, '<br>')}</p></section>` : ''}
        ${balance === 'alt' && isMage({ school }) ? `<section class="char-ability"><h4>Альтернативный баланс</h4><p>${esc(MAGE_ALT_NOTE)}</p></section>` : ''}
        <section><h4>Навыки — уровни V → I</h4><div class="skill-grid">${levelColumn}${columns}</div></section>
    </div>`;
}

// Cursor-following tooltip for elements marked with data-tip (installed once; the sheets
// are re-rendered often). The numbers themselves are always visible on the cells — the
// tooltip only reminds what they mean.
let skillTipInstalled = false;
export function installSkillTip() {
    if (skillTipInstalled) return;
    skillTipInstalled = true;
    const show = (cell, x, y) => {
        let tip = document.getElementById('skill-tip');
        if (!tip) {
            tip = document.createElement('div');
            tip.id = 'skill-tip';
            document.body.appendChild(tip);
        }
        // data-tip-html: ready-made markup (card hints colour the combo label white and its
        // effect yellow). It is built in the client with escaped text, never from the wire.
        const html = cell.dataset.tipHtml;
        const text = cell.dataset.tip || '';
        // An empty hint renders no box at all — a blank tooltip over a plain cell reads as a bug.
        if (!html && !text.trim()) { tip.style.display = 'none'; return; }
        if (html) tip.innerHTML = html;
        else {
            const head = text.split(':')[0], body = text.slice(text.indexOf(':') + 1).trim();
            tip.innerHTML = head && text.includes(':') ? `<b>${esc(head)}</b>: ${esc(body)}` : esc(text);
        }
        tip.style.display = 'block';
        const w = tip.offsetWidth || 280, h = tip.offsetHeight || 60;
        tip.style.left = Math.min(x + 16, window.innerWidth - w - 8) + 'px';
        tip.style.top = Math.min(y + 18, window.innerHeight - h - 8) + 'px';
    };
    document.addEventListener('mouseover', (e) => {
        const cell = e.target.closest?.('[data-tip], [data-tip-html]');
        if (cell) show(cell, e.clientX, e.clientY);
    });
    document.addEventListener('mousemove', (e) => {
        const tip = document.getElementById('skill-tip');
        if (tip && tip.style.display !== 'none') {
            const w = tip.offsetWidth || 280, h = tip.offsetHeight || 60;
            tip.style.left = Math.min(e.clientX + 16, window.innerWidth - w - 8) + 'px';
            tip.style.top = Math.min(e.clientY + 18, window.innerHeight - h - 8) + 'px';
        }
    });
    document.addEventListener('mouseout', (e) => {
        const cell = e.target.closest?.('[data-tip], [data-tip-html]');
        if (cell && !cell.contains(e.relatedTarget)) {
            const tip = document.getElementById('skill-tip');
            if (tip) tip.style.display = 'none';
        }
    });
}
installSkillTip();
