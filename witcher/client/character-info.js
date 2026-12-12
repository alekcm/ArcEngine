// Character reference shared by the lobby picker and the in-game player sheet.
import { SCHOOLS, SPEC_TABLE, SKILLS, LEVEL_DRAW, isMage } from '/shared/data/rules-data.mjs';
import { MAGES, MAGE_TROPHY_TEXT } from '/shared/data/mages-data.mjs';
import { WITCHERTROPHIES } from '/shared/data/gen-data.mjs';
import { LOC } from '/shared/engine/util.mjs';
import { MUTAGEN_GAIN } from '/shared/data/trail-data.mjs';
import { esc } from './cards.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const signed = (n) => n > 0 ? `+${n}` : `${n}`;
function specRows(school, current = 0) {
    const rows = SPEC_TABLE[school] || [];
    return rows.map((v, i) => {
        let effect;
        switch (school) {
            case 'wolf': effect = `при комбинации из 3+ карт: урон ${signed(v[0])}${v[1] ? `, добор ${v[1]} карт` : ''}`; break;
            case 'cat': effect = `посмотреть ${v[0]} верхн. карт колоды, взять ${v[1]}`; break;
            case 'bear': effect = `при щите 0: щит +${v[0]}, добор ${v[1]} карт`; break;
            case 'viper': effect = `после сброса карт противником: посмотреть ${v[0]} верхн. карт, отправить ${v[1]} в сброс`; break;
            case 'griffin': effect = v[0] === 'top'
                ? `взять верхнюю карту сброса, затем сбросить ${v[1]} из руки`
                : `взять любую карту из сброса${v[1] ? `, затем сбросить ${v[1]} из руки` : ''}`; break;
            case 'ciri': effect = `связь любого цвета; эффект связи: ${v[0]} урон${v[1] > 0 ? ` и добор ${v[1]} карты` : v[1] < 0 ? ', добор на 1 карту меньше' : ''}`; break;
            case 'manticore': effect = `потратить ${v[0]} эликсир(а)/заряда: ${v[1]} урон${v[2] ? ` и добор ${v[2]} карты` : ''}`; break;
            case 'alzur': effect = `кубик ${signed(v[0])}; 2+/4+/6+ дают 1/2/3 урона`; break;
            case 'ardea': effect = `энергия +${v[0]}${v[1] ? `, добор ${v[1]} карты` : ''}`; break;
            case 'gehira': effect = `сбросить карту: ${v[0]} урон${v[1] ? `, энергия +${v[1]}` : ''}`; break;
            case 'otar': effect = `барьер +${v[0]}${v[1] ? `, энергия +${v[1]}` : ''}`; break;
            case 'philippa': effect = `кубик ${signed(v[0])}; формы открываются при результате 1+/3+/5+`; break;
            default: effect = v.join(' / ');
        }
        return `<tr class="${current === i + 1 ? 'current' : ''}"><th>${ROMAN[i]}</th><td>${esc(effect)}</td></tr>`;
    }).join('');
}
function schoolAbility(school) {
    const m = MAGES[school];
    if (m) {
        const forms = school === 'philippa' ? 'Формы: Кошка — взять 1 карту; с результата 3+ можно выбрать Волчицу (1 урон, энергия +1) или Медведицу (карта и барьер); с 5+ — Сову (любая карта из сброса).' : '';
        return `${m.specText} ${school === 'alzur' ? 'Молнии: результат 2+/4+/6+ наносит 1/2/3 урона.' : forms}`;
    }
    switch (school) {
        case 'wolf': return 'Владение мечом срабатывает после комбинации из 3 или более карт: добавляет урон и добор.';
        case 'cat': return 'Прыть: один раз за битву в первый ход посмотреть верх колоды и выбрать карты в руку.';
        case 'bear': return 'Доспехи срабатывают автоматически, когда щит достигает 0: восстанавливают щит и дают карты.';
        case 'viper': return 'Отравленный клинок срабатывает, когда из запаса жизни монстра (или колоды противника) сброшена карта: посмотреть верхние карты и отправить выбранные в сброс.';
        case 'griffin': return 'Магия: один раз за битву вернуть карту из сброса в руку; на уровнях I–III затем сбросить карты, на IV–V — выбрать карту из сброса.';
        case 'ciri': return 'Старшая Кровь: один раз за битву соединить карту с предыдущей связью любого цвета; специализация усиливает эффект связи.';
        case 'manticore': return 'Быстрый метаболизм: один раз за битву потратить эликсиры (или заряды алхимии в альтернативном балансе), чтобы нанести урон и добрать карты.';
        default: return '';
    }
}

export function schoolInfoHtml(school, { skills = null } = {}) {
    const sc = SCHOOLS[school];
    if (!sc) return '';
    const isMage = !!sc.mage;
    const home = sc.home != null ? LOC[sc.home]?.name : null;
    const start = isMage ? 'Старт: выберите свободную локацию школы.' : home ? `Стартовая локация: ${home}.` : '';
    const trophy = isMage ? MAGE_TROPHY_TEXT[school] : WITCHERTROPHIES[school];
    const current = Math.max(1, Math.min(5, Number(skills?.spec) || 1));
    const rows = specRows(school, skills ? current : 0);
    const levelRows = rows.length ? `<h4>Специализация «${esc(sc.spec)}» — эффекты уровней</h4><table class="char-levels"><tbody>${rows}</tbody></table><p class="char-note">${skills ? `Сейчас специализация ${current}-го уровня — выделена в таблице.` : 'Уровень специализации определяет строку эффекта.'} Эффект используется в битве по условию способности.</p>` : '';
    const skillNames = isMage ? 'Сражение, Мудрость, Алхимия и Специализация' : 'Сражение, Защита, Алхимия и Специализация';
    const common = `<p class="char-note">Навыки: ${skillNames}. В обычных локациях навык можно повышать, пока он не выше уровня персонажа; тренировка в своей школе стоит текущий уровень навыка + 1 золото.</p>`;
    return `<div class="char-sheet" style="--char:${sc.color}">
        <header><span class="char-mark"></span><div><h3>${esc(sc.hero)} · ${esc(sc.school)}</h3><p>${esc(sc.spec)}${start ? ` · ${esc(start)}` : ''}</p></div></header>
        <section><h4>Способность школы</h4><p>${esc(schoolAbility(school))}</p>${levelRows}</section>
        ${trophy ? `<section><h4>Трофей своей школы</h4><p>${esc(trophy)}</p><p class="char-note">Этот эффект доступен после получения трофея ведьмака своей школы.</p></section>` : ''}
        <section><h4>Как развивать персонажа</h4>${common}<p class="char-note">Чтобы перейти на следующий уровень, все четыре навыка должны стать выше текущего уровня. Навык специализации усиливает таблицу выше. В классических правилах уровни II–V дают ${Object.entries(LEVEL_DRAW).map(([l, n]) => `${l}: ${n} карт(ы)`).join(' · ')}; при включённых мутагенах эти карты заменяются мутагенами, а в альтернативном балансе награды за уровень нет.</p></section>
    </div>`;
}

export function growthInfoHtml(p, { balance = 'classic', exp = [] } = {}) {
    const level = Math.max(1, Math.min(5, Number(p.level) || 1));
    const names = { combat: 'Сражение', defense: isMage(p) ? 'Мудрость' : 'Защита', alchemy: 'Алхимия', spec: 'Специализация' };
    const target = level + 1;
    const ready = level >= 5;
    const gaps = SKILLS.map(s => ({ s, value: Number(p.skills?.[s]) || 0, need: Math.max(0, target - (Number(p.skills?.[s]) || 0)) }));
    const progress = ready ? 'Достигнут максимальный уровень.' : gaps.every(x => !x.need)
        ? `Все навыки выше ${level} — персонаж готов перейти на уровень ${target}.`
        : `Для уровня ${target} поднимите каждый навык выше ${level}. Осталось повышений: ${gaps.reduce((n, x) => n + x.need, 0)}.`;
    const rewards = ready
        ? 'Максимальный уровень достигнут.'
        : balance === 'alt'
            ? 'В альтернативном балансе новый уровень не даёт карты или мутагены.'
            : exp.includes('trail:mutagens')
            ? `При включённых мутагенах новый уровень даёт ${MUTAGEN_GAIN[target] || 0} мутаген(а) вместо карт.`
            : `В классических правилах новый уровень даёт ${LEVEL_DRAW[target] || 0} карт(ы) в руку.`;
    const skillGuide = `<ul class="skill-guide">
        <li><b>Сражение</b> — влияет на добор в битве; в альтернативном балансе также даёт подготовительный добор перед битвой.</li>
        <li><b>${isMage(p) ? 'Мудрость / энергия' : 'Защита / щит'}</b> — определяет предел ${isMage(p) ? 'энергии' : 'щита'}.</li>
        <li><b>Алхимия</b> — лимит эликсиров за битву и возможности рецептов.</li>
        <li><b>Специализация</b> — усиливает уникальную способность школы; уровни показаны в таблице выше.</li>
    </ul>`;
    return `<section class="growth-sheet"><h4>План развития · уровень ${level}${ready ? ' / 5' : ` → ${target}`}</h4>
        <p>${esc(progress)}</p><div class="growth-skills">${gaps.map(x => `<span class="${x.need ? 'behind' : 'ready'}"><b>${esc(names[x.s])}</b> ${x.value}${!ready && x.need ? ` <small>+${x.need} до цели</small>` : !ready ? ' ✓' : ''}</span>`).join('')}</div>
        ${skillGuide}<p class="char-note">${esc(rewards)} В обычных локациях повышение доступно, пока навык не выше уровня персонажа; тренировка в своей школе стоит текущий навык + 1 золото.</p>
    </section>`;
}
