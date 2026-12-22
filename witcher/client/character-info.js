// Character reference shared by the lobby picker and the in-game player sheet.
// The sheet follows the printed character plate: four skill columns (Сражение, Защита,
// Алхимия, Специализация) with levels V → I, the current level marked, and the effect of a
// level shown in a tooltip that follows the cursor — not as a solid text block.
import { SCHOOLS, SKILLS, SKILL_NAME, skillName, SPEC_TABLE, SKILL_VALUE, isMage } from '/shared/data/rules-data.mjs';
import { MAGES } from '/shared/data/mages-data.mjs';
import { esc } from './cards.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const signed = (n) => n > 0 ? `+${n}` : `${n}`;
const plural = (n, one, few, many) => {
    const m = Math.abs(n) % 100, d = Math.abs(n) % 10;
    return m >= 11 && m <= 14 ? many : d === 1 ? one : d >= 2 && d <= 4 ? few : many;
};

/** Effect of a specialization level (SPEC_TABLE row), as printed for the school. */
function specEffect(school, v, balance = 'classic') {
    switch (school) {
        case 'wolf': return `при комбинации из 3+ карт: урон ${signed(v[0])}${v[1] ? `, добор ${v[1]} ${plural(v[1], 'карты', 'карты', 'карт')}` : ''}`;
        case 'cat': return `посмотреть ${v[0]} верхн. ${plural(v[0], 'карту', 'карты', 'карт')} колоды, взять ${v[1]}`;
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
        case 'alzur': return `кубик ${signed(v[0])}; 2+/4+/6+ дают 1/2/3 урона`;
        case 'ardea': return `энергия +${v[0]}${v[1] ? `, добор ${v[1]} ${plural(v[1], 'карты', 'карты', 'карт')}` : ''}`;
        case 'gehira': return `сбросить карту: ${v[0]} урон${v[1] ? `, энергия +${v[1]}` : ''}`;
        case 'otar': return `барьер +${v[0]}${v[1] ? `, энергия +${v[1]}` : ''}`;
        case 'philippa': return `кубик ${signed(v[0])}; формы открываются при результате 1+/3+/5+`;
        default: return v.join(' / ');
    }
}

/** Effect of one level of one of the three basic skills (combat / defense / alchemy). */
function skillEffect(school, skill, level, balance = 'classic') {
    const n = SKILL_VALUE[level] || 0;
    const mage = isMage({ school });
    if (skill === 'combat') {
        return balance === 'alt'
            ? 'Альтернативный баланс: в конце хода битвы — добор до уровня персонажа (навык Сражения добор не определяет)'
            : `В конце хода битвы возьмите ${n} ${plural(n, 'карту', 'карты', 'карт')}`;
    }
    if (skill === 'defense') {
        return mage ? `Мудрость: максимальная энергия — ${n}` : `Максимальный щит — ${n}`;
    }
    if (skill === 'alchemy') {
        return balance === 'alt' && mage ? `Зарядов алхимии за битву — ${n}` : `Эликсиров за битву — ${n}`;
    }
    return '';
}

export function schoolAbility(school, balance = 'classic') {
    const m = MAGES[school];
    if (m) {
        const forms = school === 'philippa' ? 'Формы: Кошка — взять 1 карту; с результата 3+ можно выбрать Волчицу (1 урон, энергия +1) или Медведицу (карта и барьер); с 5+ — Сову (любая карта из сброса).' : '';
        if (school === 'alzur') return 'Один раз за битву: потратьте 1 энергию и бросьте кубик. Прибавьте модификатор уровня специализации; после этого результат 2+ наносит 1 урон, 4+ — 2 урона, 6+ — 3 урона.';
        return `${m.specText} ${forms}`;
    }
    switch (school) {
        case 'wolf': return 'Владение мечом срабатывает после комбинации из 3 или более карт: добавляет урон и добор.';
        case 'cat': return 'Прыть: один раз за битву в первый ход посмотреть верх колоды и выбрать карты в руку.';
        case 'bear': return 'Доспехи срабатывают автоматически, когда щит достигает 0: восстанавливают щит и дают карты.';
        case 'viper': return 'Отравленный клинок срабатывает, когда из запаса жизни монстра (или колоды противника) сброшена карта: посмотреть верхние карты и отправить выбранные в сброс.';
        case 'griffin': return 'Магия: один раз за битву вернуть карту из сброса в руку; на уровнях I–III затем сбросить карты, на IV–V — выбрать карту из сброса.';
        case 'ciri': return 'Старшая Кровь: один раз за битву соединить карту с предыдущей связью любого цвета; специализация усиливает эффект связи.';
        case 'manticore': return balance === 'alt'
            ? 'Быстрый метаболизм: один раз за битву потратить заряды алхимии, чтобы нанести урон и добрать карты.'
            : 'Быстрый метаболизм: один раз за битву сбросить эликсиры, чтобы нанести урон и добрать карты.';
        default: return '';
    }
}

export function schoolInfoHtml(school, { skills = null, balance = 'classic' } = {}) {
    const sc = SCHOOLS[school];
    if (!sc) return '';
    const current = skills ? { combat: Number(skills.combat) || 0, defense: Number(skills.defense) || 0, alchemy: Number(skills.alchemy) || 0, spec: Number(skills.spec) || 0 } : null;
    const specRows = SPEC_TABLE[school] || [];
    const columns = SKILLS.map((skill) => {
        const cells = [5, 4, 3, 2, 1].map((level) => {
            const val = skill === 'spec' ? null : SKILL_VALUE[level] || 0;
            const tip = skill === 'spec'
                ? specRows[level - 1] ? `${sc.spec} · уровень ${ROMAN[level - 1]}: ${specEffect(school, specRows[level - 1], balance)}` : ''
                : `${skillName({ school }, skill)} · уровень ${ROMAN[level - 1]}: ${skillEffect(school, skill, level, balance)}`;
            return `<div class="skill-cell${current && current[skill] === level ? ' current' : ''}" data-tip="${esc(tip)}" title="${esc(tip)}"><span>${ROMAN[level - 1]}</span>${val != null ? `<span class="lv-val">${val}</span>` : ''}</div>`;
        }).join('');
        return `<div class="skill-col"><h5>${esc(skillName({ school }, skill))}</h5>${cells}</div>`;
    }).join('');
    const ability = schoolAbility(school, balance);
    return `<div class="char-sheet" style="--char:${sc.color}">
        <header><span class="char-mark"></span><div><h3>${esc(sc.hero)} · ${esc(sc.school)}</h3></div></header>
        ${ability ? `<section><h4>Способность школы</h4><p>${esc(ability)}</p></section>` : ''}
        <section><h4>Навыки — уровни V → I (подсказка — при наведении на ячейку)</h4><div class="skill-grid">${columns}</div></section>
    </div>`;
}

// Cursor-following tooltip for skill cells (installed once; the sheets are re-rendered often).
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
        const text = cell.dataset.tip || '';
        const head = text.split(':')[0], body = text.slice(text.indexOf(':') + 1).trim();
        tip.innerHTML = head ? `<b>${esc(head)}</b>: ${esc(body)}` : esc(text);
        tip.style.display = 'block';
        const w = tip.offsetWidth || 280, h = tip.offsetHeight || 60;
        tip.style.left = Math.min(x + 16, window.innerWidth - w - 8) + 'px';
        tip.style.top = Math.min(y + 18, window.innerHeight - h - 8) + 'px';
    };
    document.addEventListener('mouseover', (e) => {
        const cell = e.target.closest?.('[data-tip]');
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
        const cell = e.target.closest?.('[data-tip]');
        if (cell && !cell.contains(e.relatedTarget)) {
            const tip = document.getElementById('skill-tip');
            if (tip) tip.style.display = 'none';
        }
    });
}
installSkillTip();
