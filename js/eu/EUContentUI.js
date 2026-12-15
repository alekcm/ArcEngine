// Shared presentation for server-authored Mission rewards and Event decisions.
// This module knows no rules, costs, targets or private state: it renders only
// the recipient's view and sends the selection back for server validation.
/** @satisfies {Record<string, any>} */
const EUContentUI = {
    escape(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
        })[ch]);
    },
    form(decision, command, id, disabled = false) {
        const esc = value => this.escape(value), variants = decision && decision.variants || [];
        return `<form class="content-choice" data-content-form="${esc(command)}" data-content-id="${esc(id)}" ${decision.token == null ? '' : `data-content-decision="${esc(decision.token)}"`}>
            ${decision.text ? `<p class="content-instruction">${esc(decision.text)}</p>` : ''}
            ${variants.map((v, index) => `<fieldset data-content-variant="${esc(v.id)}" ${index ? 'hidden' : ''}>
                <legend>${esc(v.label || 'Без дополнительного действия')}</legend>
                ${(v.choices || []).map(c => `<div class="content-targets" ${c.when ? `data-content-when="${esc(c.when.key)}" data-content-when-value="${esc(c.when.value)}"` : ''}><span>${esc(c.label)}</span>${Array.from({ length: c.count }, (_, n) =>
                    `<label>${c.count > 1 ? `Цель ${n + 1}` : 'Цель'}<select data-content-target="${esc(c.key)}" ${index ? 'disabled' : ''} ${!c.optional || n < (c.minimum || 0) ? 'required' : ''}>
                    ${c.optional || c.options.length > 1 ? `<option value="">${c.optional ? 'Не выбирать' : 'Выберите…'}</option>` : ''}
                    ${c.options.map(o => `<option value="${esc(o)}">${esc((c.labels || {})[o] || o)}</option>`).join('')}</select></label>`).join('')}
                    ${!c.count ? '<small>Нет применимых целей.</small>' : ''}</div>`).join('')}
                ${v.action ? `<div class="content-action" data-action-command="${esc(v.action.command)}"><div data-action-group>${v.action.fields.map(f => this.actionField(f)).join('')}</div></div>` : ''}
            </fieldset>`).join('')}
            <label>Вариант<select data-content-reward ${variants.length ? '' : 'disabled'}>${variants.map(v =>
                `<option value="${esc(v.id)}">${esc(v.label || 'Без дополнительного действия')}</option>`).join('')}</select></label>
            <button type="submit" class="primary" ${disabled || !variants.length ? 'disabled' : ''}>Подтвердить выбор</button>
            <small class="content-error" role="status" aria-live="polite"></small>
        </form>`;
    },
    actionField(field) {
        const esc = v => this.escape(v), label = field.label || ({ lines: 'Отряды', type: 'Тип', where: 'Место', count: 'Количество', mercenary: 'Наёмники', from: 'Откуда', to: 'Куда', realm: 'Держава', area: 'Область', rerolls: 'Перебросы', ship: 'Движение корабля' })[field.name] || field.name;
        const attr = `data-action-field="${esc(field.name)}" data-action-kind="${esc(field.kind || 'select')}"`;
        if (field.kind === 'rows') return `<div ${attr}><span>${esc(label)}</span><div data-action-rows><div data-action-row><div data-action-group>${field.columns.map(f => this.actionField(f)).join('')}</div><button type="button" data-action-remove>Убрать строку</button></div></div><button type="button" data-action-add>Добавить строку</button></div>`;
        if (field.kind === 'optionalObject') return `<div ${attr}><label><input type="checkbox" data-action-enabled>${esc(label)}</label><div data-action-group>${field.columns.map(f => this.actionField(f)).join('')}</div></div>`;
        if (field.kind === 'set') return `<label ${attr}>${esc(label)}<select data-action-value multiple ${field.optional ? '' : 'required'}>${(field.options || []).map(o => `<option value="${esc(o)}">${esc((field.labels || {})[o] || o)}</option>`).join('')}</select></label>`;
        if (field.kind === 'bool') return `<label ${attr}><input type="checkbox" data-action-value>${esc(label)}</label>`;
        if (field.kind === 'number') return `<label ${attr}>${esc(label)}<input data-action-value type="number" step="1" min="${esc(field.min)}" ${field.max == null ? '' : `max="${esc(field.max)}"`} value="${esc(field.min || 0)}" required></label>`;
        return `<label ${attr}>${esc(label)}<select data-action-value required>${(field.options || []).length > 1 ? '<option value="">Выберите…</option>' : ''}${(field.options || []).map(o => `<option value="${esc(o)}">${esc((field.labels || {})[o] || o)}</option>`).join('')}</select></label>`;
    },
    readAction(group) {
        const out = {};
        for (const field of Array.from(group.children).filter(el => el.dataset.actionField)) {
            const kind = field.dataset.actionKind, name = field.dataset.actionField;
            if (kind === 'rows') out[name] = Array.from(field.querySelector('[data-action-rows]').children).map(row => this.readAction(row.querySelector('[data-action-group]')));
            else if (kind === 'optionalObject') { if (field.querySelector('[data-action-enabled]').checked) out[name] = this.readAction(field.querySelector('[data-action-group]')); }
            else { const input = field.querySelector('[data-action-value]'); out[name] = kind === 'set' ? Array.from(input.selectedOptions).map(o => o.value) : kind === 'bool' ? input.checked : kind === 'number' ? Number(input.value) : input.value; }
        }
        return out;
    },
    missions(view) {
        const esc = value => this.escape(value), missions = view && view.missions;
        if (!missions) return '';
        return `${(view.displayActions || []).map(d => `<section class="content-display"><h3>${esc(d.title)} · ${d.remaining}</h3>${this.form(d.decision, 'useDisplay', d.id)}</section>`).join('')}<section class="content-missions"><h3>Миссии · ${missions.hand.length}/${missions.size}</h3>
            <small>${missions.tiered ? 'Миссии сценария: выполните хотя бы одну миссию предыдущего уровня.' : 'Рука и выбор награды видны только вам. Новые миссии выбираются в фазе добора.'}</small>
            ${missions.hand.map(m => `<article class="content-mission"><h4>${esc(m.title)} <span>+${m.prestige}</span></h4>
                <p>${esc(m.requirement)}</p><p class="content-reward">${esc(m.reward && m.reward.text)}</p>
                <p>${m.met === true ? 'Условия выполнены сейчас' : m.met === false ? 'Условия ещё не выполнены' : 'Проверка условия пока недоступна'}</p>
                ${m.reward && m.reward.supported ? `<details><summary>Выбрать награду</summary>${this.form(m.reward, 'scoreMission', m.id, !missions.canScore || m.met !== true)}</details>` : '<p>Полная награда пока не поддерживается.</p>'}
            </article>`).join('')}
            ${missions.canReplace && missions.candidates.length ? `<form class="content-replace" data-mission-replace>
                <label>Обмен / добор<select data-mission-out>${missions.hand.length < missions.size ? '<option value="">Заполнить свободное место</option>' : ''}${missions.hand.map(m => `<option value="${esc(m.id)}">Обменять: ${esc(m.title)}</option>`).join('')}</select></label>
                <label>Новая миссия<select data-mission-in required><option value="">Выберите…</option>${missions.candidates.map(m => `<option value="${esc(m.id)}">${esc(m.title)} · +${m.prestige}</option>`).join('')}</select></label>
                <button type="submit">Выбрать миссию</button></form>` : ''}
        </section>`;
    },
    event(view) {
        const pending = view && view.eventResolution;
        if (!pending) return '';
        const esc = value => this.escape(value);
        const seat = (view.seats || []).find(s => s.seat === pending.seat);
        return `<section class="content-event" aria-live="polite"><h3>${esc(pending.title)}</h3>
            <p>${pending.waitingBattle ? 'Сначала завершите бой (кнопка «Бой»).' : pending.decision ? 'Ваше решение' : 'Ожидаем решение: ' + esc(seat && seat.name || pending.seat)}</p>
            ${pending.decision ? this.form(pending.decision, 'answerEvent', pending.id) : ''}</section>`;
    },
    /** Paid relations and Forge use only the server's eligible target lists. */
    diplomacy(view) {
        const d = view?.diplo, esc = value => this.escape(value);
        if (!d || !view.mats?.[view.you?.seat]) return '';
        const opts = d.options || { marriage: [], alliance: [], combined: [], forge: [] };
        const name = id => Object.values(view.mats || {}).find(m => m.id === id)?.name || id;
        const partners = (list, disputed = []) => list.length ? list.map(id => esc(name(id)) + (disputed.includes(id) ? ' · спорное наследование' : '')).join(', ') : 'Нет';
        const form = (action, label, rows, extra = '') => `<form data-relation-action="${action}"><h4>${label}</h4>
            <label>Держава<select data-relation-realm required ${rows.length ? '' : 'disabled'}>${rows.length ? '<option value="">Выберите…</option>' : '<option value="">Нет доступных целей</option>'}${rows.map(r => `<option value="${esc(r.id)}" ${r.combined ? 'data-combined="true"' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
            ${extra}<button type="submit" ${rows.length ? '' : 'disabled'}>${action === 'forgeAlliance' ? 'Заключить союз' : 'Предложить соглашение'}</button></form>`;
        return `<section class="content-diplomacy"><h3>Дипломатические отношения</h3>
            <p><strong>Браки · ${d.marriages.length}/${d.maxMarriages}</strong><small>${partners(d.marriages, d.disputed)}</small></p>
            <p><strong>Союзы · ${d.alliances.length}/${d.maxAlliances}</strong><small>${partners(d.alliances)}</small></p>
            <small>Соглашения с игроками требуют их согласия и мира у обеих держав. Плата списывается после принятия.</small>
            ${form('royalMarriage', 'Брак с игроком · 1 DIP', opts.marriage.map(id => ({ id, name: name(id), combined: opts.combined.includes(id) })),
                '<label>Тип карты за брак<select data-relation-deck><option value="ADM">ADM</option><option value="DIP" selected>DIP</option><option value="MIL">MIL</option></select></label><label class="relation-combined"><input type="checkbox" data-relation-alliance disabled>Также союз · ещё 1 DIP, тот же ход</label>')}
            ${form('alliance', 'Союз с игроком · 1 DIP', opts.alliance.map(id => ({ id, name: name(id) })))}
            ${form('forgeAlliance', 'Forge Alliance · союз с NPR', opts.forge.map(r => ({ id: r.id, name: r.name + ' · ' + r.price + ' DIP' })))}
            <small>Для Forge нужны свободный жетон, минимум 2 влияния и мир; для перехвата — строго больше влияния, чем у прежнего союзника.</small>
        </section>`;
    },
    /** Trade projections are server-authored just like Event choices. A tie
     * stays visibly unresolved until its owner answers the shared saved form. */
    trade(view) {
        const t = view?.trade, esc = value => this.escape(value);
        if (!t || !t.pending?.length && !t.canStart) return '';
        const name = seat => view.mats?.[seat]?.name || view.seats?.find(s => s.seat === seat)?.name || String(seat);
        const table = sheet => `<table class="content-trade-power"><thead><tr><th>Держава</th><th>Мощь</th><th>Строка</th><th>Дукаты</th></tr></thead><tbody>${(sheet.table || []).map(row =>
            `<tr><td>${esc(name(row.seat))}</td><td>${row.power}</td><td>${row.pending ? 'выбор' : row.row == null ? '—' : row.row + 1}</td><td>${row.pending ? '?' : row.ducats}</td></tr>`).join('')}</tbody></table>${sheet.tie ? '<p>Ничью разрешит игрок, выполняющий торговлю.</p>' : ''}`;
        return `<section class="content-trade"><h3>Торговля</h3>
            ${!t.pending.length ? `<p>Открыть ${t.numbers.draw} карты · ${t.numbers.power} DIP</p><button type="button" data-trade-start>Начать торговлю</button>` : `
            <p>Выберите узел на одной из карт. Вторичный узел платит нижнюю строку вам и запускает связанный основной узел для остальных.</p>
            ${t.pending.map((face, i) => `<details class="content-trade-card" data-trade-card="${esc(face.id)}" ${i ? '' : 'open'}><summary>${esc(face.good)} · ${esc(face.id)}</summary>
                <p>Доход по строкам (обычный / расширенный): ${face.rows.map(r => esc(r.regular + (r.expanded == null ? '' : ' / ' + r.expanded))).join(' · ')}</p>
                ${face.nodes.map(node => {
                    const sheet = t.sheets.find(s => s.card === face.id)?.nodes.find(n => n.id === node.id) || {};
                    return `<article class="content-trade-node" data-trade-node="${esc(node.id)}"><h4>${esc(node.name)} · ${node.secondary ? 'вторичный' : 'основной'}</h4>
                        ${node.provinces.length ? `<small>${node.provinces.map(p => esc(p.name) + '+'.repeat(p.plus || 0)).join(', ')}</small>` : ''}
                        ${node.requirement ? `<p>${esc(node.requirement)}</p>` : ''}
                        ${table(sheet)}
                        ${sheet.linked ? `<details class="content-trade-linked"><summary>Также ${esc(sheet.linked.name)} · без вас</summary>${table(sheet.linked)}</details>` : ''}
                        ${sheet.refused ? `<p>${esc(sheet.refused)}</p>` : ''}
                        <button type="button" data-trade-pay="${esc(node.id)}" ${sheet.canChoose ? '' : 'disabled'}>Выбрать узел</button></article>`;
                }).join('')}</details>`).join('')}
            <button type="button" data-trade-decline ${t.canDecline ? '' : 'disabled'}>Отказаться · +${t.numbers.decline} дуката</button>`}
        </section>`;
    },
    /** The server supplies eligibility; UI neither counts armies nor infers
     * Capitals. NPR Terms use the same command and saved choices as PR Peace. */
    peace(view) {
        const p = view?.peace, esc = value => this.escape(value);
        if (!p?.wars?.length && !p?.resolution) return '';
        const name = id => Object.values(view.mats || {}).find(m => m.id === id)?.name || id;
        const labels = { total: 'Полная победа', partial: 'Частичная победа', surrender: 'Противник сдался', loser: 'Преимущество противника', inconclusive: 'Без победителя' };
        const stages = { automatic: 'Автоматический белый мир', total: 'Полные победы', remaining: 'Оставшиеся войны', surrender: 'Обязательный мир после сдачи', aftermath: 'Возврат войск после мира', done: 'Мирные решения завершены' };
        return `<section class="content-peace"><h3>Мирные условия</h3><small>Шаг ${esc(p.step || 'D')} · Мир и повстанцы</small>
            ${p.resolution ? `<p class="content-peace-order" data-peace-order>${esc(view.eventResolution && p.resolution.complete ? 'Ожидаем решение о мире' : stages[p.resolution.stage])}${!view.eventResolution && p.resolution.realm ? ' · ' + esc(name(p.resolution.realm)) : ''}</p>
                ${view.eventResolution ? '<p>Сначала завершите ожидающее решение о мире.</p>' : !p.resolution.complete ? `<small>${esc(p.resolution.why)}</small>` : '<p>Все обязательные миры разрешены; игроки закончили решения об остальных войнах.</p>'}
                ${p.canPass ? '<button type="button" data-peace-pass>Закончить мои мирные решения · остальные войны продолжатся</button>' : ''}
                ${p.canStep ? `<button type="button" data-peace-step="${esc(p.phaseCommand)}">${esc(p.stepLabel)}</button>` : ''}` : ''}
            ${p.wars.map(w => `<details data-peace-realm="${esc(w.enemy)}" ${p.available ? 'open' : ''}><summary>${esc(w.name || name(w.enemy))} · ${esc(labels[w.victory] || w.victory)}${w.mandatory ? ' · обязательный мир' : ''}</summary>
                ${w.terms.map(t => `<p><button type="button" data-peace-term="${esc(t.id)}" ${t.ok ? '' : 'disabled'} title="${esc(t.why || t.hint)}">${esc(t.title)}</button><small>${esc(t.ok ? t.hint : t.why)}</small></p>`).join('')}
                ${w.canSurrender ? '<p><button type="button" data-peace-surrender>Сдаться · −2 престижа</button><small>Противник обязан закончить войну в этом раунде.</small></p>' : ''}
            </details>`).join('')}</section>`;
    },
    bind(root, send) {
        for (const form of root.querySelectorAll('[data-relation-action]')) {
            const realm = form.querySelector('[data-relation-realm]'), alliance = form.querySelector('[data-relation-alliance]');
            if (alliance) realm.addEventListener('change', () => {
                alliance.disabled = realm.selectedOptions[0]?.dataset.combined !== 'true';
                if (alliance.disabled) alliance.checked = false;
            });
            form.addEventListener('submit', event => {
                event.preventDefault(); if (!realm.value) return;
                send({ t: form.dataset.relationAction, realm: realm.value,
                    ...(alliance ? { alliance: alliance.checked, deck: form.querySelector('[data-relation-deck]').value } : {}) });
            });
        }
        for (const button of root.querySelectorAll('[data-peace-pass]')) button.addEventListener('click', () => send({ t: 'peacePass' }));
        for (const button of root.querySelectorAll('[data-peace-step]')) button.addEventListener('click', () => send({ t: button.dataset.peaceStep }));
        for (const button of root.querySelectorAll('[data-peace-surrender]')) button.addEventListener('click', () => send({ t: 'surrender', realm: button.closest('[data-peace-realm]').dataset.peaceRealm }));
        for (const button of root.querySelectorAll('[data-peace-term]')) button.addEventListener('click', () => send({ t: 'peace',
            realm: button.closest('[data-peace-realm]').dataset.peaceRealm, term: button.dataset.peaceTerm }));
        for (const button of root.querySelectorAll('[data-trade-start]')) button.addEventListener('click', () => send({ t: 'trade' }));
        for (const button of root.querySelectorAll('[data-trade-decline]')) button.addEventListener('click', () => send({ t: 'tradePay' }));
        for (const button of root.querySelectorAll('[data-trade-pay]')) button.addEventListener('click', () => send({ t: 'tradePay',
            card: button.closest('[data-trade-card]').dataset.tradeCard, node: button.dataset.tradePay }));
        for (const form of root.querySelectorAll('[data-content-form]')) {
            const change = () => {
                const reward = form.querySelector('[data-content-reward]').value;
                for (const field of form.querySelectorAll('[data-content-variant]')) {
                    field.hidden = field.dataset.contentVariant !== reward;
                    for (const input of field.querySelectorAll('select, input, button')) input.disabled = field.hidden;
                    for (const target of field.querySelectorAll('[data-content-when]')) {
                        const dependency = Array.from(field.querySelectorAll('[data-content-target]')).find(i => i.dataset.contentTarget === target.dataset.contentWhen);
                        target.hidden = dependency?.value !== target.dataset.contentWhenValue;
                        for (const input of target.querySelectorAll('select, input')) input.disabled = field.hidden || target.hidden;
                    }
                    for (const object of field.querySelectorAll('[data-action-kind="optionalObject"]')) for (const input of object.querySelector('[data-action-group]').querySelectorAll('select, input')) input.disabled = field.hidden || !object.querySelector('[data-action-enabled]').checked;
                }
            };
            form.querySelector('[data-content-reward]').addEventListener('change', change);
            for (const target of form.querySelectorAll('[data-content-target]')) target.addEventListener('change', change);
            for (const enabled of form.querySelectorAll('[data-action-enabled]')) enabled.addEventListener('change', change);
            form.addEventListener('click', event => {
                const button = event.target.closest('button'); if (!button) return;
                if (button.hasAttribute('data-action-add')) { const list = button.parentElement.querySelector('[data-action-rows]'); list.appendChild(list.firstElementChild.cloneNode(true)); change(); }
                if (button.hasAttribute('data-action-remove')) { const row = button.closest('[data-action-row]'); if (row.parentElement.children.length > 1) row.remove(); }
            });
            change();
            form.addEventListener('submit', event => {
                event.preventDefault();
                const reward = form.querySelector('[data-content-reward]').value, targets = {};
                for (const input of form.querySelectorAll('[data-content-target]')) {
                    if (input.disabled || !input.value) continue;
                    (targets[input.dataset.contentTarget] = targets[input.dataset.contentTarget] || []).push(input.value);
                }
                const t = form.dataset.contentForm, id = form.dataset.contentId;
                const active = Array.from(form.querySelectorAll('[data-content-variant]')).find(field => !field.hidden);
                const action = active && active.querySelector('[data-action-command]');
                send({ t, ...(t === 'answerEvent' ? { event: id } : t === 'playCard' ? { instance: id } : { id }), reward, targets,
                    ...(form.dataset.contentDecision == null ? {} : { decision: Number(form.dataset.contentDecision) }),
                    ...(action ? { action: { t: action.dataset.actionCommand, ...this.readAction(action.querySelector('[data-action-group]')) } } : {}) });
            });
        }
        for (const form of root.querySelectorAll('[data-mission-replace]')) form.addEventListener('submit', event => {
            event.preventDefault();
            const id = form.querySelector('[data-mission-out]').value;
            send({ t: 'swapMission', ...(id ? { id } : {}), replacement: form.querySelector('[data-mission-in]').value });
        });
    },
};
if (typeof module !== 'undefined') module.exports = EUContentUI;
