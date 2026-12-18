// Character reference shared by the lobby picker and the in-game player sheet.
import { SCHOOLS, SPEC_TABLE } from '/shared/data/rules-data.mjs';
import { MAGES } from '/shared/data/mages-data.mjs';
import { esc } from './cards.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const signed = (n) => n > 0 ? `+${n}` : `${n}`;
function specRows(school, current = 0, balance = 'classic') {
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
            case 'manticore': {
                const cost = balance === 'alt'
                    ? `${v[0]} ${v[0] === 1 ? 'заряд' : 'заряда'} алхимии`
                    : `${v[0]} ${v[0] === 1 ? 'эликсир' : 'эликсира'}`;
                effect = `потратить ${cost}: ${v[1]} урон${v[2] ? ` и добор ${v[2]} карты` : ''}`;
                break;
            }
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
/** One line: what the specialization does at the given level (1–5), for the fight panel. */
export function specEffectText(school, level = 1, balance = 'classic') {
    const v = (SPEC_TABLE[school] || [])[Math.max(0, Math.min(4, level - 1))];
    if (!v) return '';
    const html = specRows(school, level, balance);
    const m = html.match(new RegExp(`<th>${ROMAN[level - 1]}</th><td>([^<]*)</td>`));
    return m ? m[1] : '';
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
    const current = Math.max(1, Math.min(5, Number(skills?.spec) || 1));
    const rows = specRows(school, skills ? current : 0, balance).split('</tr>').filter(Boolean).reverse().map(row => row + '</tr>').join('');
    const levelRows = rows ? `<h4>Специализация «${esc(sc.spec)}» — уровни V → I</h4><table class="char-levels"><tbody>${rows}</tbody></table>` : '';
    return `<div class="char-sheet" style="--char:${sc.color}">
        <header><span class="char-mark"></span><div><h3>${esc(sc.hero)} · ${esc(sc.school)}</h3></div></header>
        <section><h4>Способность школы</h4><p>${esc(schoolAbility(school, balance))}</p>${levelRows}</section>
    </div>`;
}
