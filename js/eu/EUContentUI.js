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
    _P() { return typeof EUPresentation !== 'undefined' ? EUPresentation : null; },
    _t(key, fallback, vars) {
        if (typeof EUI18n !== 'undefined' && EUI18n && typeof EUI18n.t === 'function') {
            const v = EUI18n.t(key, vars);
            if (v && v !== key) return v;
        }
        return fallback;
    },
    // Delegate at the root: controls in dialogs, forms and the drawer are replaced
    // on every server update. Pointer events also work on native disabled buttons.
    installDisabledHints(root, reasonFor) {
        let anchor, timer, tip, observer, savedTitle;
        const hide = () => {
            clearTimeout(timer); observer?.disconnect(); tip?.remove();
            if (savedTitle && anchor && !anchor.hasAttribute('title')) anchor.title = savedTitle;
            anchor = tip = savedTitle = null;
        };
        const buttonAt = el => el?.closest?.('button:disabled') || el?.closest?.('.event-blocked')?.querySelector('button:disabled');
        const enter = event => {
            const button = buttonAt(event.target);
            if (button === anchor) return;
            hide(); if (!button) return;
            anchor = button;
            timer = setTimeout(() => {
                if (!button.isConnected || !button.matches(':disabled') || !button.getClientRects().length) return hide();
                tip = document.createElement('div'); tip.className = 'eu-disabled-tip'; tip.setAttribute('role', 'tooltip');
                const reason = reasonFor?.(button) || button.dataset.disabledReason || button.title || button.form?.querySelector(':invalid')?.validationMessage || this._t('choice.unavailable', 'Нет доступного варианта для этого действия.');
                tip.textContent = typeof EUI18n !== 'undefined' && EUI18n.refusal ? EUI18n.refusal(reason) : reason;
                savedTitle = button.title; if (savedTitle) button.removeAttribute('title');
                (button.closest('dialog[open]') || root).appendChild(tip);
                const box = button.getBoundingClientRect(), size = tip.getBoundingClientRect();
                tip.style.left = Math.max(6, Math.min(box.left, innerWidth - size.width - 6)) + 'px';
                tip.style.top = (box.top >= size.height + 10 ? box.top - size.height - 6 : Math.min(innerHeight - size.height - 6, box.bottom + 6)) + 'px';
                observer = new MutationObserver(() => { if (!button.isConnected || !button.matches(':disabled') || !button.getClientRects().length) hide(); });
                observer.observe(root, {childList:true, subtree:true, attributes:true, attributeFilter:['disabled','hidden','open']});
            }, 300);
        };
        root.addEventListener('pointerover', enter, true); root.addEventListener('focusin', enter);
        const leave = event => { if (buttonAt(event.relatedTarget) !== anchor) hide(); };
        root.addEventListener('pointerout', leave, true); root.addEventListener('focusout', leave);
        root.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); }, true);
        root.addEventListener('scroll', hide, true); root.addEventListener('pointerdown', hide, true);
    },
    resumeLobby(view, connected) {
        const { slots, age, round } = view.resume, mine = view.seats.find(s => s.you);
        const chosen = slots.some(s => s.occupant === mine?.seat);
        const shield = id => id ? this._P()?.shield?.(id) || '' : '';
        const online = view.seats.filter(s => s.connected).length;
        const scenario = view.opts.scenario, page = EU_DATA.scenarios.scenarios.find(s => s.id === scenario);
        const e = v => this.escape(v);
        return `<span class="eyebrow">Сохранённая партия</span><h2>${e(page ? this._P()?.scenarioShortTitle?.(scenario, page.title) || page.title : scenario || 'Продолжение партии')}</h2>
            <p>Эпоха ${e(age)} · Раунд ${e(round)}${view.resume.realmCount != null ? ` · Державы: ${e(view.resume.realmCount)}` : ''}</p><h3>Выберите своё место</h3>
            <div class="resume-seats">${slots.map(s => {
                const owner = view.seats.find(v => v.seat === s.occupant);
                const action = owner?.you ? 'Освободить' : owner ? 'Занято' : 'Занять';
                return `<button type="button" data-resume-seat="${e(s.seat)}" data-disabled-reason="${!connected ? 'Нет соединения с сервером.' : owner ? 'Место уже занято: ' + e(owner.name) : ''}" aria-pressed="${!!owner?.you}" ${!connected || (owner && !owner.you) ? 'disabled' : ''}>
                    ${shield(s.realm)}<span class="resume-seat-copy"><b>${e(this._realm(s.realm) || 'Место ' + (s.seat + 1))}</b><small>В сохранении: ${e(s.name)}</small></span><span class="resume-seat-action">${action}</span></button>`;
            }).join('')}</div>
            <section class="resume-roster" aria-label="Участники лобби"><h3>Участники лобби <small>На связи: ${online} из ${slots.length}</small></h3>
                <ul>${view.seats.map(player => {
                    const slot = slots.find(s => s.occupant === player.seat);
                    const place = slot ? this._realm(slot.realm) || 'Место ' + (slot.seat + 1) : 'Место не выбрано';
                    const status = !player.connected ? 'Нет связи' : player.ready ? 'Готов' : slot ? 'Не готов' : 'В лобби';
                    return `<li><span class="resume-player"><b>${e(player.name)}${player.you ? ' (вы)' : ''}</b><small>${shield(slot?.realm)}${e(place)}</small></span><span class="resume-player-status">${status}</span></li>`;
                }).join('')}</ul>
            </section>
            <p>Готовы: ${view.seats.filter(s => s.connected && s.ready).length} из ${slots.length}. ${slots.length === 1 ? 'Выберите место и подтвердите готовность, чтобы продолжить игру.' : 'Игра продолжится, когда все игроки подтвердят готовность.'}</p>
            <button type="button" class="lobby-ready" data-resume-ready data-disabled-reason="${connected ? 'Сначала выберите свою державу.' : 'Нет соединения с сервером.'}" ${connected && chosen ? '' : 'disabled'}>${mine?.ready ? 'Снять готовность' : 'Готов'}</button>`;
    },
    _title(v) { const P = this._P(); return P && P.title ? P.title(v) : String(v || ''); },
    _realm(id, fallback) {
        const P = this._P();
        if (P && P.realm && id) {
            const r = P.realm(id);
            if (r && r !== id) return r;
            if (fallback) { const rf = P.realm(fallback); if (rf && rf !== fallback) return rf; }
            return r;
        }
        return fallback || String(id || '');
    },
    _area(v) { const P = this._P(); return P && P.area ? P.area(v) : String(v || ''); },
    _city(v) { const P = this._P(); return P && P.city ? P.city(v) : String(v || ''); },
    _node(v, id) { const P = this._P(); return P && P.tradeNode ? (P.tradeNode(id || v) || P.tradeNode(v) || String(v || '')) : String(v || ''); },
    _good(v) { const P = this._P(); return P && P.good ? P.good(v) : String(v || ''); },
    _entity(v) { const P = this._P(); return P && P.entity ? P.entity(v) : String(v || ''); },
    _deck(d) { const P = this._P(); return P && P.deckLabel ? P.deckLabel(d) : String(d || ''); },
    _rich(v) {
        const P = this._P();
        return P && P.rich ? P.rich(v) : this.escape(v);
    },
    /** Mission and event prose: a bare capitalized place name is the printed
     *  AREA (the board marks Realms with «›»), so links prefer the Area. */
    _prose(v) {
        const P = this._P();
        return P && P.rich ? P.rich(v, { areaFirst: true }) : this.escape(v);
    },
    _help(termId) {
        const P = this._P();
        return P && P.helpBtn ? P.helpBtn(termId, 'eu-help-inline') : '';
    },
    _rules(v) {
        const P = this._P();
        const text = P && P.translateRulesText ? P.translateRulesText(v) : String(v || '');
        return P && P.rich ? P.rich(text) : this.escape(text);
    },
    _eventRules(eventId, v, optKey) {
        const P = this._P();
        const text = eventId && P && P.resolveEventText ? P.resolveEventText(eventId, v, optKey)
            : (P && P.translateRulesText ? P.translateRulesText(v) : String(v || ''));
        const ruler = eventId && P && P.eventCard ? P.eventCard(eventId)?.ruler?.name : null;
        const localized = ruler && P.characterName ? text.split(ruler).join(P.characterName(ruler)) : text;
        return P && P.rich ? P.rich(localized, { areaFirst: true }) : this.escape(localized);
    },
    _eventPlain(eventId, v, optKey) {
        const P = this._P();
        if (!v) return '';
        const text = eventId && P && P.resolveEventText ? P.resolveEventText(eventId, v, optKey)
            : (P && P.translateRulesText ? P.translateRulesText(v) : String(v || ''));
        const ruler = eventId && P && P.eventCard ? P.eventCard(eventId)?.ruler?.name : null;
        return this._plain(ruler && P.characterName ? text.split(ruler).join(P.characterName(ruler)) : text);
    },
    _cost(v) {
        const P = this._P();
        return P && P.costHtml ? P.costHtml(v) : this.escape(v);
    },
    _chip(kind, amount) {
        const P = this._P();
        return P && P.mpChip ? P.mpChip(kind, amount) : this.escape(amount == null ? kind : `${amount} ${kind}`);
    },
    _mapRealmId(...values) {
        const rows = typeof EU_DATA !== 'undefined' ? EU_DATA.realms?.realms || [] : [];
        const normalize = x => String(x || '').split(' · ')[0].replace(/\*$/, '').trim().toLocaleLowerCase();
        const keys = new Set(values.map(normalize).filter(Boolean));
        const P = this._P();
        return rows.find(r => keys.has(normalize(r.id)) || keys.has(normalize(r.name))
            || P?.realm && keys.has(normalize(P.realm(r.id))))?.id || '';
    },
    _plain(v) {
        const P = this._P();
        if (!v) return '';
        let s = P && P.translateRulesText ? P.translateRulesText(v) : String(v);
        if (P && P._tokenSpec) {
            s = s.replace(/\[([^\]]+)\]/g, (_, tok) => {
                const sp = P._tokenSpec(tok);
                return sp ? (P._isRu() ? sp[2] : sp[3]) : tok;
            });
        }
        return s;
    },
    // Keep authored goals (including printed card terms) intact. Generated goals
    // describe the operation and count; the select fields already list legal targets.
    _targetGuide(c) {
        const g = c.guide;
        if (!g || typeof EUI18n === 'undefined') return c.goal;
        const L = (key, vars) => EUI18n.t('target.' + key, vars);
        const count = c.optional ? L('range',{min:c.minimum || 0,max:c.count}) : c.count;
        const lines = [g.action === 'select' ? L(g.kind,{count}) : L(g.action,{count})];
        if (g.realm) lines.push(L('realm',{name:this._realm(g.realm)}));
        if (g.places?.length) lines.push(L('places',{names:g.places.map(p=>this._entity(p)).join(', ')}));
        if (['influence','removeInfluence'].includes(g.action) && c.repeated) lines.push(L('repeat'));
        return lines.join(' ');
    },
    form(decision, command, id, disabled = false, eventId = null, optKey = null) {
        const esc = value => this.escape(value), variants = decision && decision.variants || [];
        const L = (key, fallback) => this._t('choice.' + key, fallback);
        const recruit = command === 'answerEvent' && variants.length === 2 && variants[0].action?.command === 'recruit'
            && variants[1].id === 'decline' && !variants[1].action && !variants[1].choices?.length;
        const missionLabel = s => {
            if (command !== 'scoreMission') return s;
            const ru = !this._P() || !this._P()._isRu || this._P()._isRu();
            const tokens = { 'претензия': '[Claim]', 'влияние': '[Influence]', 'союз': '[Alliance]', 'снять беспокойство': ru ? 'снять [Unrest]' : 'remove [Unrest]', 'военного дела': '[Military Power]', 'Core': '[Core token]', 'смена религии': ru ? 'смена [Religion token]' : 'change [Religion token]', 'researchReward': ru ? 'изучить идею' : 'research an idea' };
            return String(s || '').replace(/снять беспокойство|военного дела|смена религии|researchReward|претензия|влияние|союз|Core/g, x => tokens[x]);
        };
        const fmt = s => this._eventRules(eventId, missionLabel(s), optKey);
        const fmtPlain = s => this._eventPlain(eventId, missionLabel(s), optKey);
        // Target-style events echo the same sentence into the instruction, the
        // single-variant legend and the target row; show each sentence once.
        const shownText = decision.text && command !== 'scoreMission' ? String(decision.text) : '';
        // 153B's three printed-identical A variants choose different power types.
        const variantLabel = v => fmt(v.label || L('none', 'Без дополнительного действия')) + (eventId === '153B' && /^A-(adm|dip|mil)$/.test(v.id) ? ' · ' + this._chip(v.id.slice(2), '+1') : '');
        const provinceName = raw => {
            const map = typeof EUMap !== 'undefined' && EUMap.provinceByName ? EUMap : null;
            if (!map) return '';
            const text = String(raw || '').split(' · ')[0].trim();
            if (map.provinceByName[text]) return text;
            return Object.keys(map.provinceByName).find(name => name.toLocaleLowerCase() === text.toLocaleLowerCase()) || '';
        };
        // How many of the fields may name one target; spent targets go grey in the rest.
        const cap = c => c.count < 2 ? '' : c.limits ? ` data-target-cap="${esc(JSON.stringify(c.limits))}"` : c.repeated === false ? ' data-target-cap="1"' : '';
        const targetOptions = c => c.options.map(o => {
            const raw = c.labels && c.labels[o] ? this._entity(c.labels[o]) : this._entity(o);
            const plain = c.labels && c.labels[o] ? (this._entity(c.labels[o]) !== c.labels[o] ? this._entity(c.labels[o]) : c.labels[o]) : this._entity(o);
            const label = fmtPlain(plain) + (c.guide && c.limits?.[o] != null ? ' · ' + this._t('target.limit', 'Предел: '+c.limits[o],{n:c.limits[o]}) : '');
            const mapName = provinceName(o) || provinceName(raw);
            const mapArea = !mapName && typeof EUMap !== 'undefined' && EUMap.areaByName
                ? (EUMap.areaByName[o] ? o : EUMap.areaByName[raw] ? raw : '') : '';
            const mapRealm = !mapName && !mapArea ? this._mapRealmId(o, raw, plain) : '';
            const mapAttr = mapName ? ` data-map-name="${esc(mapName)}"`
                : mapArea ? ` data-map-area="${esc(mapArea)}"`
                    : mapRealm ? ` data-map-realm="${esc(mapRealm)}"` : '';
            return `<option value="${esc(o)}"${mapAttr}>${esc(label)}</option>`;
        }).join('');
        // An event answer may submit itself once every required target has a
        // value — the confirm chip above the clicked place is the confirmation.
        // A CARD never auto-submits: it is played only when its player presses
        // «Сыграть карту», and the button is always there.
        // Auto-submit exists only for map-driven targets. A multi-variant
        // decision with no targets (a Bot Trade offer: one node or refuse) must
        // wait for the player's click, never answer itself on render.
        const hasTargets = variants.some(v => (v.choices || []).some(c => c.count > 0 && (c.options || []).length));
        const autoOk = command === 'answerEvent' && variants.length > 0
            && (hasTargets || variants.length === 1)
            && !variants.some(v => v.action || (v.choices || []).some(c => c.optional));
        return `<form class="content-choice ${recruit ? 'recruit-choice' : ''} ${decision.kind === 'battleCasualties' ? 'battle-loss-choice' : ''}" data-content-form="${esc(command)}" data-content-id="${esc(id)}" ${decision.token == null ? '' : `data-content-decision="${esc(decision.token)}"`}${autoOk ? ' data-content-auto="1"' : ''}>
            ${decision.effectSource ? this._P()?.secondaryExplanation?.(decision.effectSource.symbol, decision.effectSource.card) || '' : ''}
            ${shownText ? `<p class="content-instruction">${fmt(decision.text)}</p>` : ''}
            ${decision.kind === 'battleCasualties' ? `<p class="battle-loss-help">${L('loss', 'Выберите один отряд для этого попадания. Список учитывает порядок потерь. Подтвердите выбор перед следующим попаданием.')}</p>` : ''}
            ${variants.length > 1 && !recruit ? `<div class="content-variant-list" role="group" aria-label="${L('action', 'Выберите действие')}">${variants.map((v, i) => `<button type="button" data-content-pick="${esc(v.id)}" aria-pressed="${i === 0}" ${disabled ? 'disabled' : ''}><strong>${variantLabel(v)}</strong></button>${v.realm ? `<button type="button" class="eu-maplink variant-locate" data-map-kind="realm" data-map-id="${esc(v.realm)}" data-map-label="${esc(this._realm(v.realm, v.realm))}">${esc(this._realm(v.realm, v.realm))} · ${L('map', 'На карте')}</button>` : ''}`).join('')}</div>` : ''}
            ${variants.map((v, index) => `<fieldset data-content-variant="${esc(v.id)}" ${index ? 'hidden' : ''}>
                ${variants.length === 1 && String(v.label || L('none', 'Без дополнительного действия')) !== shownText ? `<legend>${fmt(v.label || L('none', 'Без дополнительного действия'))}</legend>` : ''}
                ${(v.choices || []).map(c => {
                    const label = String(c.label || '');
                    const echo = label && (label === shownText || (variants.length === 1 && label === String(v.label || '')));
                    const goal = c.guide ? this._rich(this._targetGuide(c)) : c.goal ? fmt(c.goal) : '';
                    return `<div class="content-targets" ${c.when ? `data-content-when="${esc(c.when.key)}" data-content-when-value="${esc(c.when.value)}"` : ''}><span class="ct-goal">${goal || (echo ? '' : fmt(c.label))}</span>${Array.from({ length: c.count }, (_, n) =>
                    `<label><span class="ct-key">${c.count > 1 ? `${L('target', 'Цель')} ${n + 1}` : L('target', 'Цель')}</span><select data-content-target="${esc(c.key)}"${cap(c)} ${index ? 'disabled' : ''} ${!c.optional || n < (c.minimum || 0) ? 'required' : ''}>
                    ${c.optional || c.options.length > 1 ? `<option value="">${c.optional ? L('skip', 'Пропустить') : L('select', 'Выберите цель')}</option>` : ''}
                    ${targetOptions(c)}</select></label>`).join('')}
                    ${!c.count ? `<small>${L('noTargets', 'Нет доступных целей.')}</small>` : ''}</div>`;
                }).join('')}
                ${v.action ? `<div class="content-action" data-action-command="${esc(v.action.command)}"><div data-action-group>${v.action.fields.map(f => this.actionField(f, v.action.command)).join('')}</div></div>` : ''}
            </fieldset>`).join('')}
            <select hidden aria-hidden="true" tabindex="-1" data-content-reward ${variants.length ? '' : 'disabled'}>${variants.map(v =>
                `<option value="${esc(v.id)}">${esc(fmtPlain(v.label) || L('none', 'Без дополнительного действия'))}</option>`).join('')}</select>
            ${recruit ? `<div class="recruit-footer"><button type="button" data-content-pick="decline" ${disabled ? 'disabled' : ''}>${L('declineRecruit', 'Отказаться от набора')}</button><button type="submit" class="primary" ${disabled ? 'disabled' : ''}>${L('confirmRecruit', 'Подтвердить набор')}</button></div>` : autoOk ? '' : `<button type="submit" class="primary" ${disabled || !variants.length ? 'disabled' : ''}>${command === 'playCard' ? L('play', 'Сыграть карту') : command === 'useDisplay' ? L('act', 'Выполнить действие') : L('confirm', 'Подтвердить выбор')}</button>`}
            <small class="content-error" role="status" aria-live="polite"></small>
        </form>`;
    },
    actionField(field, command) {
        const esc = v => this.escape(v), label = field.label || ({ lines: 'Отряды', type: 'Тип', where: 'Место', count: 'Количество', mercenary: 'Наёмники', from: 'Откуда', to: 'Куда', realm: 'Держава', area: 'Область', rerolls: 'Перебросы', ship: 'Движение корабля' })[field.name] || field.name;
        const attr = `data-action-field="${esc(field.name)}" data-action-kind="${esc(field.kind || 'select')}"`;
        const optionMarkup = o => {
            const labelText = field.labels && field.labels[o] ? this._entity(field.labels[o]) : this._entity(o);
            const map = typeof EUMap !== 'undefined' && EUMap.provinceByName ? EUMap : null;
            const rawName = String(o || '').split(' · ')[0].trim();
            const labelName = String(labelText || '').split(' · ')[0].trim();
            const mapName = map && (map.provinceByName[rawName] ? rawName : map.provinceByName[labelName] ? labelName : Object.keys(map.provinceByName).find(n => n.toLowerCase() === labelName.toLowerCase()));
            const mapArea = !mapName && map && map.areaByName ? (map.areaByName[rawName] ? rawName : map.areaByName[labelName] ? labelName : '') : '';
            const mapRealm = !mapName && !mapArea ? this._mapRealmId(o, labelText) : '';
            const mapAttr = mapName ? ` data-map-name="${esc(mapName)}"`
                : mapArea ? ` data-map-area="${esc(mapArea)}"`
                    : mapRealm ? ` data-map-realm="${esc(mapRealm)}"` : '';
            return `<option value="${esc(o)}"${mapAttr}>${esc(labelText)}</option>`;
        };
        if (field.kind === 'rows') return `<div ${attr}><strong class="action-rows-title">${esc(label)}</strong><div data-action-rows><div data-action-row><div data-action-group>${field.columns.map(f => this.actionField(f, command)).join('')}</div><button type="button" data-action-remove>${command === 'recruit' ? 'Убрать отряд' : 'Убрать строку'}</button></div></div><button type="button" data-action-add>${command === 'recruit' ? '+ Добавить отряд' : 'Добавить строку'}</button></div>`;
        if (field.kind === 'optionalObject') return `<div ${attr}><label><input type="checkbox" data-action-enabled>${esc(label)}</label><div data-action-group>${field.columns.map(f => this.actionField(f, command)).join('')}</div></div>`;
        if (command === 'recruit' && field.name === 'sources' && field.kind === 'set' && field.optional)
            return `<details ${attr}><summary>Указать провинции набора вручную</summary><label>${esc(label)}<select data-action-value multiple>${(field.options || []).map(optionMarkup).join('')}</select></label></details>`;
        if (field.kind === 'set') return `<label ${attr}>${esc(label)}<select data-action-value multiple ${field.optional ? '' : 'required'}>${(field.options || []).map(optionMarkup).join('')}</select></label>`;
        if (field.kind === 'bool') return `<label ${attr}><input type="checkbox" data-action-value>${esc(label)}</label>`;
        if (field.kind === 'number') return `<label ${attr}>${esc(label)}<input data-action-value type="number" step="1" min="${esc(field.min)}" ${field.max == null ? '' : `max="${esc(field.max)}"`} value="${esc(field.value ?? field.min ?? 0)}" required></label>`;
        return `<label ${attr}>${esc(label)}<select data-action-value required>${(field.options || []).length > 1 ? '<option value="">Выберите…</option>' : ''}${(field.options || []).map(optionMarkup).join('')}</select></label>`;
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
    displayUses(d) {
        const total = Math.max(0, Number(d.uses ?? d.remaining) || 0);
        const remaining = Math.max(0, Math.min(total, Number(d.remaining) || 0));
        const marks = total <= 20 ? `<span class="display-use-marks" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < remaining ? 'available' : 'spent'}"></i>`).join('')}</span>` : '';
        return `<p class="display-uses">Осталось использований: <b>${this.escape(remaining)} из ${this.escape(total)}</b>${marks}</p>`;
    },
    missions(view) {
        const esc = value => this.escape(value), missions = view && view.missions, P = this._P();
        if (!missions) return '';
        return `${(view.displayActions || []).map(d => `<section class="content-display"><h3>${esc(this._title(d.title))}</h3>${this.displayUses(d)}${d.decision ? this.form(d.decision, 'useDisplay', d.id) : '<p class="muted">Сейчас нет доступных действий этой карты.</p>'}</section>`).join('')}<section class="content-missions"><h3>${esc(this._t('hud.tabs.missions', 'Миссии'))} · ${missions.hand.length}/${missions.size} ${this._help('mission')}</h3>
            <small>${missions.tiered ? 'Миссии сценария: выполните хотя бы одну миссию предыдущего уровня.' : 'Рука и выбор награды видны только вам. Новые миссии выбираются в фазе добора.'}</small>
            ${missions.hand.map(m => {
                const loc = P && P.mission ? P.mission(m) : { title: m.title, req: m.requirement, rew: m.reward && m.reward.text };
                return `<article class="content-mission"><h4>${esc(loc.title)} <span>${this._chip('prestige', '+' + m.prestige)}</span></h4>
                <p>${this._prose(loc.req)}</p><p class="content-reward"><b><i>Награда:</i></b> ${this._prose(loc.rew)}</p>
                <p>${m.met === true ? 'Условия выполнены сейчас' : m.met === false ? 'Условия ещё не выполнены' : 'Проверка условия пока недоступна'}</p>
                ${m.reward && m.reward.supported ? `<details><summary>Выбрать награду</summary>${this.form(m.reward, 'scoreMission', m.id, !missions.canScore || m.met !== true)}</details>` : '<p>Полная награда пока не поддерживается.</p>'}
            </article>`;
            }).join('')}
            ${missions.canReplace && missions.candidates.length ? `<form class="content-replace" data-mission-replace>
                <label>Обмен / добор<select data-mission-out>${missions.hand.length < missions.size ? '<option value="">Заполнить свободное место</option>' : ''}${missions.hand.map(m => `<option value="${esc(m.id)}">Обменять: ${esc(this._title(m.title))}</option>`).join('')}</select></label>
                <label>Новая миссия<select data-mission-in required><option value="">Выберите…</option>${missions.candidates.map(m => `<option value="${esc(m.id)}">${esc(this._title(m.title))} · +${m.prestige}</option>`).join('')}</select></label>
                <details data-mission-preview><summary>Посмотреть полный текст миссии</summary>
                    <p data-preview-empty>Сначала выберите новую миссию в списке.</p>
                    ${missions.candidates.map(m => {
                        const loc = P?.mission(m) || {title:m.title, req:m.requirement, rew:m.reward};
                        return `<article class="content-mission" data-preview-mission="${esc(m.id)}" hidden><h4>${esc(m.mark || '')} ${esc(loc.title)} ${this._chip('prestige', '+' + m.prestige)}</h4>
                            <p>${this._prose(loc.req)}</p>${loc.rew ? `<p><b>Награда:</b> ${this._prose(loc.rew)}</p>` : ''}
                            ${m.chain?.before?.length ? `<small>После: ${esc(m.chain.before.join(' / '))}</small>` : ''}
                            ${m.chain?.after?.length ? `<small> · Открывает: ${esc(m.chain.after.join(', '))}</small>` : ''}</article>`;
                    }).join('')}</details>
                <button type="submit">Выбрать миссию</button></form>` : ''}
        </section>`;
    },
    battles(view) {
        const esc=v=>this.escape(v),name=side=>{
            const seat=side?.commander, mat=view.mats?.[seat];
            if(mat) return this._realm(mat.id,mat.name);
            const faction=(side?.factions||[]).find(f=>f.realm);
            if(faction) return this._realm(faction.realm);
            const seatRow=(view.seats||[]).find(s=>Number(s.seat)===Number(seat));
            if(seatRow?.name) return seatRow.name;
            return (side?.factions||[]).some(f=>f.kind==='rebel') ? 'Мятежники' : 'Малая держава';
        };
        return (view.battles||[]).filter(b=>b.open).map(b=>`<section class="content-battle" data-battle-summary="${esc(b.id)}"><h3>Бой · ${esc(this._area(b.where))} · раунд ${esc(['casualties','retreat'].includes(b.window) && b.dice ? Math.max(1,b.round-1) : b.round)}</h3>
            ${(b.forces||[]).map((side,i)=>`<div class="battle-force"><strong data-realm="${esc(side.factions[0]?.realm || '')}">${i?'Оборона':'Атака'}: ${esc(side.units)} · ${esc(name(side))}</strong>
                ${side.factions.length > 1 ? `<small>${side.factions.map(f=>`<span data-realm="${esc(f.realm||f.kind)}">${esc(this._realm(f.realm))} × ${esc(f.units)}</span>`).join(' / ')}</small>` : ''}
                <small>${Object.entries(side.composition||{}).map(([k,n])=>`${esc(this._entity(k))} × ${esc(n)}`).join(' · ')}</small>
                ${side.leader ? `<small>${esc(side.leader.name)}: +${esc(side.leader.dice)} куб. (${esc(this._entity(side.leader.kind))})</small>` : ''}
                ${side.holdsGround ? '<small>Малая держава не отступит из этой области при численном перевесе противника.</small>' : ''}</div>`).join('')}
            ${this._battleDice(b)}
            <small>${b.mine?'Вы участвуете в этой стороне боя.':'Вы наблюдаете бой.'} Отступления и потери выбирает владелец в сохранённом окне.</small></section>`).join('');
    },
    /** The last roll of a Battle as die faces, one row per side. */
    _battleDice(b) {
        const P = this._P(), d = b && b.dice;
        if (!d || !P || typeof P.dieFace !== 'function') return '';
        const row = (label, side, hits) => side && Array.isArray(side.rolls) && side.rolls.length
            ? `<div class="battle-dice-row"><span>${label}</span><span class="battle-dice-faces">${side.rolls.map(r => P.dieFace(r)).join('')}</span><b>${this.escape(hits)} ${P._isRu && P._isRu() ? 'поп.' : 'hits'}</b></div>` : '';
        const html = row('Атака', d.attacker, d.atkHits) + row('Оборона', d.defender, d.defHits);
        return html ? `<div class="battle-dice"><strong>Бросок · раунд ${this.escape(Math.max(1,b.round-1))}</strong>${html}</div>` : '';
    },
    /** The answer for a decision with a single variant and no free picks: every
     *  target is forced by the card, so there is nothing left to click. Returns
     *  null when the player still has a real choice (or a draft to confirm). */
    autoAnswer(decision) {
        if (!decision || decision.action || (decision.variants || []).length !== 1) return null;
        const variant = decision.variants[0];
        if (variant.action) return null;
        const targets = {};
        for (const c of variant.choices || []) {
            const options = c.options || [];
            if (!c.count || !options.length) continue;
            if (c.when) return null;
            if (options.length <= 1) continue;
            if (c.optional || c.repeated || c.count < options.length) return null;
            targets[c.key] = options.slice();
        }
        return { reward: variant.id, targets };
    },
    _place(kind, id) {
        return this._P()?.mapLink?.(kind, id) ?? this.escape(this['_' + kind](id));
    },
    rebelRolls(steps, active = null) {
        const esc = value => this.escape(value), P = this._P();
        const groups = (steps || []).filter(s => s.op === 'rebelDice');
        const resolved = new Map((steps || []).filter(s => s.op === 'rebelResult' && s.rolledFor)
            .map(s => [JSON.stringify([s.who, s.rolledFor]), s]));
        const faces = {rebellion:['flag','Восстание'], power:['crown','Потеря власти'], manpower:['reserve','Истощение'],
            ducats:['coin','Потеря дукатов'], unrest:['flame','Снять беспокойство'], nothing:['','Пустая грань']};
        const effect = s => {
            if (!s) return '';
            if (s.paid === 'bankrupt') return 'Банкротство';
            if (s.paid === 'botPower') return s.amount ? this._chip('botpower', '−' + s.amount) : 'Без дополнительной потери силы';
            if (s.paid) return this._chip('ducats', '−' + s.amount) + (s.paid === 'loan' ? ' · заём' : '');
            if (s.effect === 'noTarget') return 'Нет подходящей цели';
            if (s.result === 'nothing') return 'Без последствий';
            if (s.result === 'power') return this._chip(s.choice, '−1');
            if (s.result === 'unrest') return 'Беспокойство снято: ' + this._place('city', s.choice);
            if (s.effect === 'liberated') return 'Освобождена провинция: ' + this._place('city', s.choice);
            if (s.effect === 'rebel-town') return 'Занято повстанцами: ' + this._place('city', s.choice);
            if (s.unit) return 'Потерян отряд: ' + esc(this._entity(s.unit));
            if (s.result === 'manpower') {
                if (s.choice === 'reserve') return '−1 из резерва';
                try { const [area, type] = JSON.parse(s.choice); return 'Истощён отряд: ' + esc(this._entity(type)) + ' · ' + this._place('area', area); } catch (_) { return 'Истощён отряд'; }
            }
            return '';
        };
        if (!groups.length) return '<p class="rebel-empty">Кубики не бросали: нет провинций с учитываемым беспокойством.</p>';
        const groupHtml = g => `<section class="rebel-roll-group"><h4>${g.area ? this._place('area', g.area) : 'Общий бросок бота'} <small>${this._place('realm', g.who)} · Кубики: ${g.rolls.length}</small></h4>${g.rolls.map(r => {
            const [icon, name] = faces[r.result] || ['', r.result], current = active?.who === g.who && active.province === r.province;
            const outcome = resolved.get(JSON.stringify([g.who, r.province]));
            const why = effect(outcome);
            return `<div class="rebel-die-row${current ? ' current' : ''}" data-rebel-face="${esc(r.result)}"><span class="rebel-die" aria-hidden="true">${icon ? P?.icon?.(icon) || '' : '—'}</span><div><strong data-term="rebelDice" tabindex="0">${esc(name)}</strong><small>${this._place('city', r.province)}</small></div><span class="rebel-die-effect">${why || (current ? 'Ваш выбор ниже' : active ? 'Ожидает решения' : '')}</span></div>`;
        }).join('')}</section>`;
        // Keep the die being resolved and the player's buttons together. The
        // other areas are still inspectable without scrolling past them first.
        const focus = active?.province && groups.find(g => g.who === active.who && g.rolls.some(r => r.province === active.province));
        if (!focus) return groups.map(groupHtml).join('');
        const rest = groups.filter(g => g !== focus);
        return groupHtml(focus) + (rest.length ? `<details><summary>Другие области: ${rest.length}</summary>${rest.map(groupHtml).join('')}</details>` : '');
    },
    unrestCause(key) {
        return ({war:'Война', lowStability:'Стабильность −2 или ниже', highStability:'Стабильность +2 или выше', botIdeas:'Административные идеи бота'})[key] || '';
    },
    unrestChanges(steps) {
        const esc = v => this.escape(v), rows = (steps || []).filter(s => s.op === 'phaseUnrest');
        if (!rows.length) return '<small>Беспокойство не изменилось.</small>';
        return `<ul class="unrest-changes">${rows.map(s => {
            const changed = !!s.province, reason = this.unrestCause(s.cause);
            const label = changed ? (s.remove ? 'Снято' : 'Добавлено') + ': ' + this._place('city', s.province)
                : s.outcome === 'declined' ? 'Игрок отказался' : 'Нет подходящей провинции';
            return `<li><b class="unrest-delta ${!changed ? 'neutral' : s.remove ? 'relief' : 'gain'}">${changed ? (s.remove ? '−1' : '+1') : '0'}</b><span>${this._place('realm', s.who)} · ${label}${reason ? `<small>${esc(reason)}</small>` : ''}</span></li>`;
        }).join('')}</ul>`;
    },
    unrestDecision(pending, seat) {
        const u = pending.unrestStep, esc = v => this.escape(v), flame = this._P()?.icon?.('flame') || '';
        const enemies = (u.enemies || []).map(id => this._realm(id)).join(', ');
        const why = {war:this._t('choice.warUnrest','Война продолжается на шаге H. Добавьте беспорядки в два разных своих города.') + (enemies ? ' ' + this._t('choice.enemy','Противник') + ': ' + enemies + '.' : ''),
            lowStability:this._t('choice.lowStability', 'При стабильности −2 или ниже добавьте беспорядки в один свой город.'),
            highStability:this._t('choice.highStability', 'При стабильности +2 или выше можно снять беспорядки в одной провинции. Можно отказаться.'),
            botIdeas:this._t('choice.botIdeas', 'Бот может снять беспорядки с помощью административных идей.')}[u.cause];
        return `<section class="content-event unrest-step needs-decision" aria-live="polite" data-unrest-step>
            <small class="unrest-track">Мир и повстанцы <b>H · Беспорядки</b> → I · Кубики повстанцев</small>
            <h3>${flame} ${u.remove ? 'Снятие беспокойства' : 'Добавление беспокойства'}</h3>
            <p class="unrest-instruction"><b class="unrest-delta ${u.remove ? 'relief' : 'gain'}">${u.remove ? '−' : '+'}1</b><span>${esc(this._realm(u.who))} · ${esc(this.unrestCause(u.cause))}<small>Осталось провинций: ${esc(u.left)}</small></span></p>
            ${why ? `<p class="unrest-why">${esc(why)}</p>` : ''}
            <p>${u.remove ? this._t('choice.noRebelRoll', 'Если снять жетон, на следующем шаге эта провинция не добавит кубик мятежников.') : this._t('choice.rebelRoll', 'На следующем шаге каждый город с беспорядками добавит кубик мятежников. Сам жетон не вызывает восстание.')}</p>
            ${pending.decision ? this.form({...pending.decision, text:u.remove ? this._t('choice.calm', 'Выберите город для снятия беспорядков') : this._t('choice.unrestCity', 'Выберите один город из списка')}, 'answerEvent', pending.id) : `<p>Выбор делает ${esc(seat?.name || this._realm(u.who))}.</p>`}
            ${u.done?.length ? `<details><summary>Итоги предыдущих решений: ${u.done.length}</summary>${this.unrestChanges(u.done)}</details>` : ''}</section>`;
    },
    boardPlanner(pending, me) {
        const d = pending.decision, esc = v => this.escape(v), realm = id => esc(this._realm(id));
        const ids = new Set(d.variants.map(v => v.id)), plan = d.plan;
        const button = (id, label, cls='') => `<button type="button" class="${cls}" data-board-pick="${esc(id)}">${label}</button>`;
        const tax = names => names.reduce((n, name) => n + (d.provinces.find(p => p.name === name)?.tax || 0), 0);
        const rows = d.provinces.map(p => {
            const ret = plan.returns.find(r => r.province === p.name), released = plan.liberate.some(r => r.province === p.name);
            const exchanged = [...plan.exchange.give,...plan.exchange.receive].includes(p.name);
            const outcome = released ? 'Будет освобождена и не перейдёт захватившей её державе.'
                : exchanged || ret ? `Вернётся державе «${realm(p.owner)}»${ret ? ` за выкуп: ${ret.price} дук.` : ' по обмену, без выкупа'}.`
                : p.occupier === me ? 'Станет вашей провинцией.' : `Станет владением державы «${realm(p.occupier)}».`;
            const choices = [['return', d.negotiated ? 'Вернуть за согласованную цену' : `Вернуть за выкуп · ${p.tax * 3} дук.`],
                ['exchange',`Включить в обмен · налог ${p.tax}`],['liberate','Освободить']].map(([op,label]) => {
                const id = JSON.stringify([op,p.name]); return ids.has(id) ? button(id,label) : '';
            }).join('');
            return `<li><b>${esc(this._city(p.name))}</b><small>Владелец: ${realm(p.owner)} · Занимает: ${realm(p.occupier)}</small><strong>${outcome}</strong>${choices ? `<div>${choices}</div>` : ''}</li>`;
        }).join('');
        return `<section class="content-event peace-board needs-decision" data-board-planner="${esc(pending.id)}" data-decision="${esc(d.token)}"><small class="eyebrow">Мир с державой «${realm(d.enemy)}»</small><h3>Кому достанутся провинции?</h3>
            <p>${this._t('peace.default', 'По умолчанию каждая сторона оставляет за собой занятые провинции, кроме столиц. Столицы обычно возвращаются владельцам за выкуп.')}</p>
            <h4>По текущему плану</h4><ul>${rows || '<li>Нет занятых нестоличных провинций.</li>'}</ul>
            <p class="board-guide">${this._t('peace.ransom', 'При возврате провинции прежний владелец платит выкуп державе, которая её занимает.')} ${!d.negotiated ? this._t('peace.limit', 'При навязанном мире общий выкуп не может превышать двойной налоговый доход плательщика.') + ' ' : ''}${this._t('peace.exchange', 'Для обмена обе стороны должны занимать провинции друг друга. Суммы налога возвращаемых провинций должны совпадать. При обмене выкуп не нужен.')}</p>
            ${plan.exchange.give.length || plan.exchange.receive.length ? `<p>Налог выбранных для обмена провинций: ${tax(plan.exchange.give)} ↔ ${tax(plan.exchange.receive)}.${ids.has('done') ? '' : ' Для завершения суммы должны совпасть.'}</p>` : ''}
            <footer>${ids.has('done') ? button('done', d.negotiated ? 'Отправить противнику на согласование' : 'Заключить мир на этих условиях','primary') : ''}${button('cancel','Выйти без заключения мира')}</footer></section>`;
    },
    battleDiceDecision(pending, battle) {
        const d = pending.decision, choice = d.variants[0].choices[0], esc = v => this.escape(v);
        const source = d.sourceTitle ? `Карта «${esc(this._title(d.sourceTitle))}»` : 'Боевое действие';
        const names = { infantry: 'Пехота', cavalry: 'Кавалерия', artillery: 'Артиллерия' };
        return `<section class="content-event battle-dice-choice needs-decision"><small class="eyebrow">Бой · ${esc(this._area(battle.where))} · Раунд ${esc(battle.round)}</small>
            <h3>Выберите боевые кубики</h3><p>${source} добавляет кубики к вашему броску в этом раунде. ${this._t('dice.choose', 'Выберите тип каждого кубика. Можно выбрать один тип несколько раз.')}</p>
            <p class="dice-advice">${battle.sea ? this._t('dice.sea', 'В морском бою попадание даёт только символ артиллерии.') : this._t('dice.land', 'Учитывайте состав войск. Если на вашей стороне нет кавалерии, символ кавалерии не даёт попадания.')}</p>
            <form data-battle-dice="${esc(pending.id)}" data-decision="${esc(d.token)}">
            ${Array.from({length:choice.count}, (_, i) => `<fieldset><legend>Кубик ${i+1}</legend><div>${choice.options.map(type => `<label><input type="radio" name="die-${i}" value="${esc(type)}" required><span>${this._P()?.icon?.(type) || ''}${esc(names[type] || type)}</span></label>`).join('')}</div></fieldset>`).join('')}
            <footer><output aria-live="polite">Выбрано: 0 из ${choice.count}</output><button type="submit" class="primary" disabled>Подтвердить кубики</button></footer></form></section>`;
    },
    event(view) {
        const pending = view && view.eventResolution;
        if (!pending) return '';
        const esc = value => this.escape(value), P = this._P();
        const seat = (view.seats || []).find(s => s.seat === pending.seat);
        if (pending.decision?.kind === 'boardPlanner') return this.boardPlanner(pending, view.mats?.[view.you?.seat]?.id);
        if (pending.rebelStep && !pending.decision && pending.rebelStep.who !== view.mats?.[view.you?.seat]?.id)
            return `<p>Выбор делает ${this._place('realm', pending.rebelStep.who)}.</p>`;
        if (pending.rebelStep) return `<section class="content-event rebel-step" aria-live="polite"><small class="rebel-kicker">${pending.rebelStep.conversion ? 'После обращения области' : 'Мир и повстанцы · Шаг I'}</small><h3>Бросок кубиков повстанцев</h3><div class="rebel-roll-list">${this.rebelRolls(pending.rebelStep.steps, pending.decision ? pending.rebelStep : {})}</div>
            ${pending.decision ? this.form(pending.decision, 'answerEvent', pending.id) : `<p>Выбор делает ${esc(this._realm(pending.rebelStep.who))}.</p>`}</section>`;
        if (pending.unrestStep) return this.unrestDecision(pending, seat);
        const actor = (view.seats || []).find(s => Number(s.seat) === Number(pending.actor));
        const battle = pending.battleId && view.battles?.find(b => b.id === pending.battleId);
        if (battle && pending.decision?.kind === 'battleDicePick') return this.battleDiceDecision(pending, battle);
        const locTitle = battle ? `Бой · ${this._area(battle.where)}` : this._title(pending.title);
        const card = P && P.eventCard ? P.eventCard(pending.id) : null;
        const myMat = view.you && view.mats ? view.mats[view.you.seat] : null;
        const optObj = card && pending.option && Array.isArray(card.options)
            ? card.options.find(o => (o.key || o.choice) === pending.option) : null;
        const locOpt = optObj && P && P.eventOption ? P.eventOption(pending.id, optObj) : null;
        const actorHtml = actor && actor.realm && Number(actor.seat) !== Number(view.you && view.you.seat)
            ? `<p class="event-actor-line">${P && P.shield ? P.shield(actor.realm, 'mini-shield') : ''}<span>Выбрала держава: <b>${esc(this._realm(actor.realm, actor.name))}</b>${locOpt ? ` · вар. ${esc(pending.option)} (${esc(locOpt.title || '')})` : ''}</span></p>`
            : (locOpt ? `<p class="event-actor-line"><span>Вариант ${esc(pending.option)} · ${esc(locOpt.title || '')}</span></p>` : '');
        const variants = (pending.decision && pending.decision.variants) || [];
        // Ruler characteristics live only in the opened event card (EUHud.openCard):
        // among the listed events the panel stays about the choice itself.
        const draft = view.preparedEvent?.event === pending.id ? view.preparedEvent : null;
        const draftHtml = draft ? `<div class="event-draft"><strong>Вы заготовили мнение: ${this._eventRules(pending.id, draft.label, pending.option)}</strong>
            <small>${pending.decision ? draft.matches ? this._t('choice.send', 'Подтвердите выбор. Сервер проверит ответ перед применением.') : this._t('choice.changed', 'Условия изменились. Выберите ответ ещё раз.') : this._t('choice.private', 'Ответ виден только вам. Игра ещё не отправила его.')}</small>
            ${pending.decision && draft.matches ? '<button type="button" data-confirm-event-draft>Подтвердить мнение</button>' : ''}
            <button type="button" data-discard-event-draft>Отменить заготовку</button></div>` : '';
        const previewHtml = !pending.decision && pending.preview && !draft ? `<div class="event-preview"><h4>${this._t('choice.prepare', 'Подготовить ответ')}</h4><small>${this._t('choice.preview', 'Это черновик. Условия могут измениться. В свою очередь подтвердите выбор.')}</small>${this.form(pending.preview, 'prepareEventAnswer', pending.id, false, pending.id, pending.option)}</div>` : '';
        const openCardBtn = card ? `<button type="button" class="event-inspect-btn" data-card-open-event="${esc(pending.id)}">Открыть карту</button>` : '';
        return `<section class="content-event ${pending.decision ? 'needs-decision' : ''}" aria-live="polite"><div class="content-event-head"><div><h3>${esc(locTitle)}</h3>${pending.title && locTitle !== pending.title ? `<small class="original-title">${esc(pending.title)}</small>` : ''}</div>${openCardBtn}</div>
            ${actorHtml}${battle ? this._battleDice(battle) : ''}
            ${!pending.decision && pending.effectSource ? P?.secondaryExplanation?.(pending.effectSource.symbol, pending.effectSource.card) || '' : ''}
            <p class="event-status-line">${pending.waitingBattle ? this._t('choice.fightFirst', 'Нажмите «Бой». Завершите бой перед выбором.') : pending.decision ? this._t('choice.yours', 'Выберите ответ') : this._t('choice.waiting', 'Ожидается ответ') + ': ' + esc(seat && (seat.realm ? this._realm(seat.realm, seat.name) : seat.name) || pending.seat)}</p>
            ${pending.summary ? `<p class="content-instruction">${this._eventRules(pending.id, pending.summary, pending.option)}</p>` : ''}
            ${draftHtml}${previewHtml}
            ${pending.canWithdraw ? `<button type="button" data-withdraw-diplomacy="${esc(pending.id)}">Отозвать предложение · без затрат</button>` : ''}
            ${pending.decision ? this.form(pending.decision, 'answerEvent', pending.id, false, pending.id, pending.option) : ''}</section>`;
    },
    /** Paid relations and Forge use only the server's eligible target lists. */
    diplomacy(view) {
        const d = view?.diplo, esc = value => this.escape(value);
        if (!d || !view.mats?.[view.you?.seat]) return '';
        const name = id => {
            const mat = Object.values(view.mats || {}).find(m => m.id === id);
            return this._realm(id, mat && mat.name);
        };
        const partners = (list, disputed = []) => list.length ? list.map(id => esc(name(id)) + (disputed.includes(id) ? ' · спорное наследование' : '')).join(', ') : 'Нет';
        const cubes = d.cubes;
        const cubesHtml = cubes && cubes.max
            ? `<p class="cubes-reserve-row${cubes.free <= d.influencePerTurn ? ' is-low' : ''}"><strong>${this._rich('[Influence]')} Запас жетонов · ${cubes.free}/${cubes.max}</strong><small>Общий запас для влияния, власти монарха, витрины и оккупации/мятежа (занято: ${cubes.used}).</small></p>`
            : '';
        return `<section class="content-diplomacy"><h3>Дипломатические отношения ${this._help('act.diplo')}</h3>
            <p><strong>${this._rich('[Royal Marriage]')} Браки · ${d.marriages.length}/${d.maxMarriages}</strong><small>${partners(d.marriages, d.disputed)}</small></p>
            <p><strong>${this._rich('[Alliance]')} Союзы · ${d.alliances.length}/${d.maxAlliances}</strong><small>${partners(d.alliances)}</small></p>
            ${cubesHtml}
            <small>Все части соглашения требуют согласия другой стороны. Плата списывается только после принятия. Во время войны разрешена только денежная помощь.</small>
            ${this.influenceAction(view)}
            ${this.diplomaticTrades(view)}
            ${this.relationActions(view)}
        </section>`;
    },
    /** Standalone Marriage/Alliance/Forge offers live in the centre-screen deal
     *  window (the roster coin), not in the right-hand drawer. The eligible
     *  targets are the same server projection (`diplo.options`) as before. */
    relationForms(view) {
        const d = view?.diplo, esc = value => this.escape(value);
        if (!d || !view.mats?.[view.you?.seat]) return '';
        const opts = d.options || { marriage: [], alliance: [], combined: [], forge: [] };
        const name = id => {
            const mat = Object.values(view.mats || {}).find(m => m.id === id);
            return this._realm(id, mat && mat.name);
        };
        const deckOpts = `<option value="ADM">${esc(this._deck('ADM'))}</option><option value="DIP" selected>${esc(this._deck('DIP'))}</option><option value="MIL">${esc(this._deck('MIL'))}</option>`;
        const relHelp = { royalMarriage: 'act.marriage', alliance: 'act.alliance', forgeAlliance: 'act.forgeAlliance' };
        const form = (action, label, rows, extra = '') => `<form data-relation-action="${action}" data-content-form="relations" data-content-id="${action}"><h4>${label} ${this._help(relHelp[action] || '')}</h4>
            <label>Держава<select data-relation-realm data-content-target="realm" required ${rows.length ? '' : 'disabled'}>${rows.length ? '<option value="">Выберите…</option>' : '<option value="">Нет доступных целей</option>'}${rows.map(r => `<option value="${esc(r.id)}" data-map-realm="${esc(r.id)}" ${r.combined ? 'data-combined="true"' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
            ${extra}<button type="submit" ${rows.length ? '' : 'disabled'}>${action === 'forgeAlliance' ? 'Заключить союз' : 'Предложить соглашение'}</button></form>`;
        return `<section class="content-relations"><h3>Брак и союзы ${this._help('act.diplo')}</h3>
            ${form('royalMarriage', `Брак с державой · ${this._chip('dip', 1)}`, opts.marriage.map(id => ({ id, name: name(id), combined: opts.combined.includes(id) })),
                `<label>Тип карты за брак<select data-relation-deck>${deckOpts}</select></label><label class="relation-combined"><input type="checkbox" data-relation-alliance disabled>Также союз · ещё ${this._chip('dip', 1)}, тот же ход</label>`)}
            ${form('alliance', `Союз с державой · ${this._chip('dip', 1)}`, opts.alliance.map(id => ({ id, name: name(id) })))}
            ${form('forgeAlliance', `Союз с малой державой ${this._chip('dip', '')}`, opts.forge.map(r => ({ id: r.id, name: `${this._realm(r.id, r.name)} · ${r.price} ${this._t('stat.dip', 'ДИП')}` })))}
            <small>Для союза с малой державой нужны свободный жетон ${this._rich('[Alliance]')}, минимум два ${this._rich('[Influence]')} и мир; для перехвата — строго больше ${this._rich('[Influence]')}, чем у прежнего союзника.</small>
        </section>`;
    },
    influenceAction(view) {
        const data=view.diplo?.influenceAction,esc=v=>this.escape(v);if(!data?.areas.length)return '';
        const rows=(items,kind)=>items.map(r=>`<label class="ties-cubes"><span><input type="checkbox" data-influence-${kind}="${esc(r.area)}"> ${esc(this._area(r.area))}</span><input type="number" data-influence-count min="1" max="${r.max}" value="1" step="1" disabled required>${kind==='place'?`<span><input type="checkbox" data-influence-money disabled>${this._cost('3 дук.')}/кубик после первого</span>`:''}</label>`).join('');
        return `<details class="relation-maintenance"><summary>${this._rich('[Influence]')} Разложить влияние · несколько областей за одно действие</summary><form data-influence-action>
            <small>Первая единица — ${this._chip('dip', 1)}; каждая последующая — ${this._chip('dip', 1)} или ${this._cost('3 дук.')}. Достижимость фиксируется на начало хода. Не более 2 кубиков на область за ход, всего 5 в области. Свободных обычных кубиков: ${data.cubes}.</small>
            ${rows(data.areas,'place')}
            ${data.cubes<3?`<details><summary>Возврат жетонов при исчерпании запаса</summary>${rows(data.retrieve,'retrieve')}</details>`:''}
            <span class="act-pair"><button type="submit">Разложить влияние · одно действие</button>${this._help('act.influence')}</span></form></details>`;
    },
    relationActions(view) {
        const d = view.diplo?.relationActions, esc = v => this.escape(v), costs = view.religion?.steps;
        if (!d) return '';
        const faith = { catholic: 'Католичество', protestant: 'Протестантизм', 'counter-reformed': 'Контрреформация' };
        return `<details class="relation-maintenance"><summary>Религия и разрыв связей</summary>
            <form data-state-religion><h4>Государственная религия ${this._help('stateReligion')}</h4>
                <small>Обычная смена: −${costs?.change.prestige} ${this._rich('[Prestige]')}, −${costs?.change.stability} ${this._rich('[Stability]')}; затем выбор брака, перенос влияния и ${this._rich('[Unrest]')}. Контрреформация: ${this._chip('adm', costs?.change.counterReformed)}, без этих последствий.</small>
                <label>Новая вера<select data-state-faith ${d.religion.length ? 'required' : 'disabled'}><option value="">${d.religion.length ? 'Выберите…' : 'Нет доступного перехода'}</option>${d.religion.map(f => `<option value="${esc(f)}">${esc(faith[f] || f)}</option>`).join('')}</select></label>
                <button type="submit" ${d.religion.length ? '' : 'disabled'}>Сменить веру · действие</button></form>
            <form data-cut-ties><h4>Разрыв связей · малое действие ${this._help('act.cutTies')}</h4>
                <small>Вернуть свои жетоны ${this._rich('[Influence]')} / претензии ${this._rich('[Claim]')} или расторгнуть союз. Браки и щитовые жетоны ${this._rich('[Core]')} здесь не снимаются. Плата за мирный союз — до ${d.cost.influence} влияния с учётом браков; за воюющего союзника — всё влияние и ${d.cost.stability} стабильности. После разрыва действует перемирие.</small>
                ${d.influence.map(r => `<label class="ties-cubes"><span><input type="checkbox" data-cut-influence="${esc(r.area)}"> ${esc(this._area(r.area))} · ${r.count} ${this._rich('[Influence]')}</span><input type="number" data-cut-count min="1" max="${r.count}" value="1" step="1" disabled required aria-label="Вернуть кубики: ${esc(this._area(r.area))}"></label>`).join('')}
                ${d.claims.map(a => `<label class="relation-combined"><input type="checkbox" data-cut-claim="${esc(a)}">${this._rich('[Claim]')} Претензия · ${esc(this._area(a))}</label>`).join('')}
                ${d.alliances.map(r => `<label class="relation-combined"><input type="checkbox" data-cut-alliance="${esc(r.id)}">${esc(this._realm(r.id, r.name))}${r.atWar ? ' · воюет' : ' · в мире'}</label>`).join('')}
                ${!d.influence.length && !d.claims.length && !d.alliances.length ? '<small>Сейчас нет доступных связей для разрыва.</small>' : ''}
                <button type="submit" data-cut-submit disabled>Вернуть жетоны / расторгнуть союзы</button></form></details>`;
    },
    /** Monetary/territorial agreements use one partner and one saved consent.
     * All candidates, costs and limits below come from the server projection. */
    diplomaticTrades(view, partnerId) {
        const d = view.diplo?.transactions, esc = v => this.escape(v), me = view.mats?.[view.you?.seat];
        if (!d || !me) return '';
        const parties = d.partners || [];
        const name = id => {
            const mat = Object.values(view.mats).find(m => m.id === id);
            return this._realm(id, mat && mat.name);
        };
        const blockedText = {
            decision: this._t('choice.dealDecision', 'Завершите текущий выбор перед предложением сделки.'),
            battle: 'Сначала завершите открытый бой.',
            turn: this._t('choice.dealTurn', 'Предложите сделку в свой ход.'),
            passed: 'Вы уже завершили участие в этом раунде.',
            noHumans: this._t('choice.dealHumans', 'Для сделки нужна другая держава под управлением игрока. Такой державы нет.'),
            bot: this._t('choice.dealBlocked', 'Сейчас нельзя предложить сделку.'), mat: this._t('choice.dealBlocked', 'Сейчас нельзя предложить сделку.'),
        };
        const blocked = blockedText[d.blocked] || 'Сделка сейчас недоступна.';
        return `<details class="diplomatic-transactions" ${parties.length ? 'open' : ''}><summary>Деньги и провинции · сделка с игроком ${this._help('act.deals')}</summary>
            ${!parties.length ? `<small>${esc(blocked)}</small>` : `<form data-diplomatic-deal data-content-form="deal" data-content-id="deal">
            <label>Другая держава<select data-deal-realm data-content-target="realm" required><option value="">Выберите…</option>${parties.map(p => `<option value="${esc(p.id)}" data-map-realm="${esc(p.id)}"${partnerId === p.id ? ' selected' : ''}>${esc(this._realm(p.id, p.name))}</option>`).join('')}</select></label>
            ${parties.map(p => `<fieldset data-deal-party="${esc(p.id)}"${partnerId === p.id ? '' : ' hidden disabled'}><legend>${esc(this._realm(p.id, p.name))}</legend>
                <label>Транзакция<select data-deal-mode><option value="support">Денежная помощь</option>${p.peace ? `<option value="provinces" ${p.provinces.length ? '' : 'disabled'}>Купить / продать провинции${p.provinces.length ? '' : ' · нет доступных'}</option>` : ''}</select></label>
                <div data-deal-section="support"><label>Направление<select data-deal-direction>
                    <option value="${esc(me.id)}" data-max="${p.give}">Дать дукаты · до ${p.give}</option>
                    <option value="${esc(p.id)}" data-max="${p.receive}">Получить дукаты · до ${p.receive}</option></select></label>
                    <label>Дукаты<input data-deal-amount type="number" step="1" min="1" max="${p.give}" value="1" required></label>
                    <small>Активный игрок платит ${this._chip('dip', d.supportPower)} за каждые ${this._chip('ducats', d.perDip)} с округлением вверх — в любом направлении.</small></div>
                <div data-deal-section="provinces" hidden><small>Каждая провинция: ${d.minPrice}–${this._chip('ducats', d.maxPrice)}. Каждая сторона: ${this._chip('adm', d.adm)} за всё соглашение. Покупателю нужна претензия ${this._rich('[Claim]')} (или щитовой жетон ${this._rich('[Core]')}) в каждой области. Цены списываются в порядке строк; стрелки меняют порядок.</small>
                    <div data-deal-sales>${p.provinces.map(r => `<article class="deal-province"><label class="deal-province-title"><input type="checkbox" data-deal-province="${esc(r.province)}" data-deal-seller="${esc(r.seller)}"><span>${esc(this._city(r.province) !== r.province ? this._city(r.province) : (r.label || r.province))}</span></label>
                        <small>Налог ${r.tax}${r.prestigeLoss ? ` · щитовая продавца: ${this._chip('prestige', '−' + r.prestigeLoss)}` : ''}${r.unrest ? ` · ${this._rich('[Unrest]')} беспорядки сохраняются` : ''}</small>
                        <div class="deal-province-price"><label>Цена<input data-deal-price type="number" step="1" min="${d.minPrice}" max="${d.maxPrice}" value="${d.minPrice}" required disabled></label>
                        <button type="button" data-deal-up aria-label="Выше: ${esc(this._city(r.province))}">↑</button><button type="button" data-deal-down aria-label="Ниже: ${esc(this._city(r.province))}">↓</button></div></article>`).join('')}</div>
                    <small>${this._t('choice.excluded', 'Нельзя предложить занятую провинцию, восставшую провинцию, вассала или столицу.')}</small></div>
                ${p.peace ? '' : '<small>Одна из держав воюет: доступна только денежная помощь.</small>'}
            </fieldset>`).join('')}
            <small>${this._t('choice.dealTerms', 'Выберите помощь или продажу провинций для одного соглашения. До согласия партнёр видит цены и последствия. При отказе никто не платит.')}</small>
            <button type="submit" data-deal-submit disabled>Предложить соглашение</button><small class="content-error" role="status"></small></form>`}</details>`;
    },
    diplomacySummary(deal, name = id => id) {
        const parts = (deal.types || []).map(t => t === 'marriage' ? 'брак' : 'союз');
        if (deal.support) parts.push(name(deal.support.from) + ' передаёт ' + deal.support.amount + ' дукатов');
        if (deal.provinces?.length) parts.push(deal.provinces.map(r => this._city(r.province) + ': ' + name(r.seller) + ' → ' + name(r.buyer) + ', ' + r.price + ' дукатов').join('; '));
        return name(deal.target) + (parts.length ? ' · ' + parts.join(' · ') : '');
    },
    /** Trade projections are server-authored just like Event choices. A tie
     * stays visibly unresolved until its owner answers the shared saved form. */
    trade(view) {
        const t = view?.trade, esc = value => this.escape(value), P = this._P();
        if (!t || !t.pending?.length && !t.canStart) return '';
        const name = seat => view.mats?.[seat] ? this._realm(view.mats[seat].id, view.mats[seat].name) : (view.seats?.find(s => s.seat === seat)?.name || String(seat));
        const table = sheet => `<table class="content-trade-power"><thead><tr><th>Держава</th><th>Мощь</th><th>Строка</th><th>${this._chip('ducats', '')}</th></tr></thead><tbody>${(sheet.table || []).map(row =>
            `<tr><td>${esc(name(row.seat))}</td><td>${row.power}</td><td>${row.pending ? 'выбор' : row.row == null ? '—' : row.row + 1}</td><td>${row.pending ? '?' : row.ducats}</td></tr>`).join('')}</tbody></table>${sheet.tie ? '<p>Ничью разрешит игрок, выполняющий торговлю.</p>' : ''}`;
        return `<section class="content-trade"><h3>Торговля ${this._help('act.trade')}</h3>
            ${!t.pending.length ? `<p>Открыть ${t.numbers.draw} карты · ${this._chip('dip', t.numbers.power)}</p><button type="button" class="primary" data-trade-start>Начать торговлю ${this._chip('dip', t.numbers.power)}</button>` : `
            <p>Карты открыты в центре экрана: выберите узел на одной из них. Вторичный узел платит нижнюю строку вам и запускает связанный основной узел для остальных.</p>
            <button type="button" data-trade-decline ${t.canDecline ? '' : 'disabled'}>Отказаться · ${this._chip('ducats', '+' + t.numbers.decline)}</button>`}
        </section>`;
    },
    /** The revealed Trade Cards laid out as cards in the middle of the table:
     * each node prints what the active player would earn from it right now
     * (the authority's own preview — the same ledger the payment uses). */
    tradeTable(view) {
        const t = view?.trade, esc = value => this.escape(value), P = this._P();
        if (!t || !t.pending?.length) return '';
        const me = Number(view.you?.seat);
        const name = seat => view.mats?.[seat] ? this._realm(view.mats[seat].id, view.mats[seat].name) : (view.seats?.find(s => s.seat === seat)?.name || String(seat));
        const rivals = sheet => (sheet.table || []).filter(row => row.seat !== me).map(row =>
            `<li><span>${esc(name(row.seat))}</span><small title="Торговая мощь">${P && P.icon ? P.icon('tradePower') : ''}${row.power}</small><b>${row.pending ? '?' : row.ducats > 0 ? '+' + row.ducats : '—'}</b></li>`).join('');
        return `<div class="trade-table-head"><span class="eyebrow">Торговля · ${esc(name(me))}</span><h2>Выберите торговый узел</h2>
            <p>${this._t('trade.preview', 'Числа показывают доход держав в этом узле. Игра учитывает купцов, корабли, провинции и пиратов. При выборе вторичного узла вы получаете доход нижней строки. Для других держав действует связанный основной узел.')}</p></div>
            <div class="trade-cards">${t.pending.map(face => `<article class="trade-card" data-trade-card="${esc(face.id)}">
                <header><small>${esc(face.id)}</small><h3>${P && P.goodIcon ? P.goodIcon(face.good, 26) : ''}${esc(this._good(face.good))}</h3>
                    <p>Строки дохода: ${face.rows.map((r, i) => `<b>${i + 1}</b> ${esc(String(r.regular))}${r.expanded == null ? '' : '<i>/' + esc(String(r.expanded)) + '</i>'}`).join(' · ')}</p></header>
                ${face.nodes.map(node => {
                    const sheet = t.sheets.find(s => s.card === face.id)?.nodes.find(n => n.id === node.id) || {};
                    // A node you cannot take: a secondary one is not shown at all
                    // (there is nothing to do with it); a primary one is a single
                    // line that names the exact reason, without rivals or a button.
                    if (!sheet.canChoose && node.secondary) return '';
                    if (!sheet.canChoose) return `<section class="trade-node is-blocked is-compact" data-trade-node="${esc(node.id)}">
                        <div class="trade-node-head"><div><span class="eu-maplink" role="button" tabindex="0" data-map-kind="tradeNode" data-map-id="${esc(node.id)}" data-map-label="${esc(this._node(node.name, node.id))}">${esc(this._node(node.name, node.id))}</span></div></div>
                        ${sheet.refused ? `<p class="trade-refused">${this._rules(sheet.refused)}</p>` : ''}
                    </section>`;
                    const mine = (sheet.table || []).find(row => row.seat === me);
                    const req = node.requirement ? (P && P.tradeRequirement ? P.tradeRequirement(node.requirement) : node.requirement) : '';
                    const gain = !mine ? null : mine.pending || sheet.tie ? '?' : mine.ducats;
                    const gainHtml = gain == null ? '<b class="trade-gain none">—</b>'
                        : gain === '?' ? '<b class="trade-gain tie" title="Ничья по торговой мощи: её разрешит выбор после подтверждения">?</b>'
                        : `<b class="trade-gain ${gain > 0 ? 'win' : 'none'}">${gain > 0 ? '+' + gain : '0'}</b>`;
                    const rank = mine && !mine.pending && mine.row != null ? `${mine.row + 1}-я строка · мощь ${mine.power}` : mine ? `мощь ${mine.power}` : '';
                    const linkedMine = sheet.linked && node.secondary ? `<small class="trade-linked">Основной узел ${esc(this._node(sheet.linked.name, sheet.linked.node || sheet.linked.id))} разыграют остальные без вас</small>` : '';
                    return `<section class="trade-node ${sheet.canChoose ? '' : 'is-blocked'} ${node.secondary ? 'is-secondary' : ''}" data-trade-node="${esc(node.id)}">
                        <div class="trade-node-head">
                            <div><span class="eu-maplink" role="button" tabindex="0" data-map-kind="tradeNode" data-map-id="${esc(node.id)}" data-map-label="${esc(this._node(node.name, node.id))}">${esc(this._node(node.name, node.id))}</span>
                                <small>${node.secondary ? 'вторичный' : 'основной'}${rank ? ' · ' + rank : ''}</small></div>
                            ${gainHtml}</div>
                        ${node.provinces.length ? `<small class="trade-provinces">${node.provinces.map(p => esc(this._city(p.name)) + '+'.repeat(p.plus || 0)).join(', ')}</small>` : ''}
                        ${req ? `<p class="trade-req">${this._rich(req)}</p>` : ''}
                        ${rivals(sheet) ? `<ul class="trade-rivals">${rivals(sheet)}</ul>` : ''}
                        ${linkedMine}
                        ${sheet.refused ? `<p class="trade-refused">${this._rules(sheet.refused)}</p>` : ''}
                        <button type="button" class="${sheet.canChoose && gain !== '?' && gain > 0 ? 'primary' : ''}" data-trade-pay="${esc(node.id)}" data-disabled-reason="${esc(sheet.refused || 'Узел недоступен на этой карте.')}" ${sheet.canChoose ? '' : 'disabled'}>Выбрать${gain != null && gain !== '?' ? ' · ' + this._chip('ducats', '+' + gain) : ''}</button>
                    </section>`;
                }).join('')}
            </article>`).join('')}</div>
            <div class="trade-table-foot"><button type="button" data-trade-decline ${t.canDecline ? '' : 'disabled'}>Отказаться от торговли · ${this._chip('ducats', '+' + t.numbers.decline)}</button></div>`;
    },
    /** The server supplies eligibility; UI neither counts armies nor infers
     * Capitals. NPR Terms use the same command and saved choices as PR Peace. */
    peace(view) {
        const p = view?.peace, esc = value => this.escape(value);
        if (!p?.wars?.length && !p?.resolution) return '';
        const name = id => {
            const mat = Object.values(view.mats || {}).find(m => m.id === id);
            return this._realm(id, mat && mat.name);
        };
        const labels = { total: 'Полная победа', partial: 'Частичная победа', surrender: 'Противник сдался', loser: 'Преимущество противника', inconclusive: 'Без победителя' };
        const stages = { automatic: 'Автоматический белый мир', total: 'Полные победы', remaining: 'Оставшиеся войны', surrender: 'Обязательный мир после сдачи', aftermath: 'Возврат войск после мира', done: 'Мирные решения завершены' };
        return `<section class="content-peace"><h3>Мирные условия ${this._help('act.peace')}</h3><small>${p.step ? 'Мир и повстанцы · ' + esc(p.stepName || 'Заключение мира') : 'Переговоры проходят после фазы действий, когда разыграны вторжения и действия повстанцев.'}</small>
            ${p.resolution ? `<p class="content-peace-order" data-peace-order>${esc(view.eventResolution && p.resolution.complete ? 'Ожидаем решение о мире' : stages[p.resolution.stage])}${!view.eventResolution && p.resolution.realm ? ' · ' + esc(name(p.resolution.realm)) : ''}</p>
                ${view.eventResolution ? '<p>Сначала завершите ожидающее решение о мире.</p>' : !p.resolution.complete ? `<small>${this._rules(p.resolution.why)}</small>` : '<p>Все обязательные миры разрешены; игроки закончили решения об остальных войнах.</p>'}
                ${p.canPass ? '<button type="button" data-peace-pass>Закончить мои мирные решения · остальные войны продолжатся</button>' : ''}
                ${p.canStep ? `<button type="button" data-peace-step="${esc(p.phaseCommand)}">${esc(p.stepLabel)}</button>` : ''}` : ''}
            ${p.wars.map(w => `<details data-peace-realm="${esc(w.enemy)}" ${p.available ? 'open' : ''}><summary>${esc(this._realm(w.enemy, w.name) || name(w.enemy))} · ${esc(labels[w.victory] || w.victory)}${w.mandatory ? ' · обязательный мир' : ''}</summary>
                ${w.terms.map(t => `<p><button type="button" data-peace-term="${esc(t.id)}" ${t.ok ? '' : 'disabled'} data-disabled-reason="${esc(this._plain(t.help || t.hint))}" title="${esc(this._plain(t.help || t.hint))}">${this._rules(t.title)}</button><small>${this._rules(t.hint)}</small></p>`).join('')}
                ${w.negotiations?.length?`<form data-peace-negotiate><label>Единое предложение мира<select data-peace-option>${w.negotiations.map(n=>`<option value="${esc(JSON.stringify([n.term,n.victor]))}">${esc(this._plain(n.title))}</option>`).join('')}</select></label><button type="submit">Обсудить условия · без навязывания</button></form>`:''}
                ${w.canSurrender ? `<p><button type="button" data-peace-surrender>Сдаться · ${this._chip('prestige', '−2')}</button><small>Противник обязан закончить войну в этом раунде.</small></p>` : ''}
            </details>`).join('')}</section>`;
    },
    bind(root, send) {
        for (const panel of root.querySelectorAll('[data-board-planner]')) {
            panel.addEventListener('click', event => {
                const pick = event.target.closest('[data-board-pick]');
                if (pick) send({t:'answerEvent', event:panel.dataset.boardPlanner, decision:Number(panel.dataset.decision), reward:pick.dataset.boardPick, targets:{}});
            });
        }
        for (const form of root.querySelectorAll('[data-battle-dice]')) {
            const picks = () => Array.from(form.querySelectorAll('input:checked'), input => input.value);
            const count = form.querySelectorAll('fieldset').length;
            form.addEventListener('change', () => {
                const n = picks().length;
                form.querySelector('output').textContent = `Выбрано: ${n} из ${count}`;
                form.querySelector('[type=submit]').disabled = n !== count;
            });
            form.addEventListener('submit', e => {
                e.preventDefault(); const pick = picks();
                if (pick.length === count) send({t:'answerEvent', event:form.dataset.battleDice, decision:Number(form.dataset.decision), reward:'resolve', targets:{pick}});
            });
        }
        // Touching an open form re-arms its map-target picking (a text hint
        // disarms it): one event the HUD listens for, see EUHud.attach.
        if (typeof document !== 'undefined' && document.dispatchEvent) {
            const arm = () => document.dispatchEvent(new CustomEvent('eu-map-pick-arm'));
            for (const form of root.querySelectorAll('[data-content-form], [data-relation-action], [data-diplomatic-deal], [data-influence-action]')) {
                form.addEventListener('pointerdown', arm);
                form.addEventListener('focusin', arm);
            }
        }
        for(const form of root.querySelectorAll('[data-influence-action]')){
            form.addEventListener('change',()=>{for(const row of form.querySelectorAll('.ties-cubes')){const checked=row.querySelector('input[type=checkbox]').checked;row.querySelector('[data-influence-count]').disabled=!checked;const money=row.querySelector('[data-influence-money]');if(money)money.disabled=!checked;}});
            form.addEventListener('submit',event=>{event.preventDefault();if(!form.checkValidity())return;
                const get=(selector)=>[...form.querySelectorAll(selector+':checked')].map(i=>({area:i.dataset.influencePlace||i.dataset.influenceRetrieve,count:Number(i.closest('label').querySelector('[data-influence-count]').value),...(i.dataset.influencePlace?{ducats:!!i.closest('label').querySelector('[data-influence-money]').checked}:{})}));
                send({t:'influence',lines:get('[data-influence-place]'),retrieve:get('[data-influence-retrieve]')});});
        }
        for(const form of root.querySelectorAll('[data-peace-negotiate]'))form.addEventListener('submit',event=>{event.preventDefault();const [term,victor]=JSON.parse(form.querySelector('[data-peace-option]').value);send({t:'peace',realm:form.closest('[data-peace-realm]').dataset.peaceRealm,term,victor,negotiated:true,configureExtras:true,...(term==='board'?{configure:true}:{})});});
        for (const form of root.querySelectorAll('[data-state-religion]')) form.addEventListener('submit', event => {
            event.preventDefault(); const religion = form.querySelector('[data-state-faith]').value;
            if (religion) send({ t: 'stateReligion', religion });
        });
        for (const form of root.querySelectorAll('[data-cut-ties]')) {
            form.addEventListener('change', () => {
                for (const input of form.querySelectorAll('[data-cut-influence]')) input.closest('label').querySelector('[data-cut-count]').disabled = !input.checked;
                form.querySelector('[data-cut-submit]').disabled = !form.querySelector('input[type=checkbox]:checked');
            });
            form.addEventListener('submit', event => {
                event.preventDefault(); if (!form.checkValidity()) return;
                send({ t: 'cutTies', influence: [...form.querySelectorAll('[data-cut-influence]:checked')].map(input => ({ area: input.dataset.cutInfluence, count: Number(input.closest('label').querySelector('[data-cut-count]').value) })),
                    claims: [...form.querySelectorAll('[data-cut-claim]:checked')].map(i => i.dataset.cutClaim), alliances: [...form.querySelectorAll('[data-cut-alliance]:checked')].map(i => i.dataset.cutAlliance) });
            });
        }
        for (const button of root.querySelectorAll('[data-withdraw-diplomacy]')) button.addEventListener('click', () => send({ t: 'withdrawDiplomacy', event: button.dataset.withdrawDiplomacy }));
        for (const form of root.querySelectorAll('[data-diplomatic-deal]')) {
            const realm = form.querySelector('[data-deal-realm]'), parties = [...form.querySelectorAll('[data-deal-party]')], submit = form.querySelector('[data-deal-submit]');
            const current = () => parties.find(p => p.dataset.dealParty === realm.value);
            const refresh = () => {
                for (const p of parties) {
                    p.hidden = p.dataset.dealParty !== realm.value; p.disabled = p.hidden;
                    const mode = p.querySelector('[data-deal-mode]').value;
                    for (const section of p.querySelectorAll('[data-deal-section]')) {
                        section.hidden = section.dataset.dealSection !== mode;
                        for (const input of section.querySelectorAll('select, input, button')) input.disabled = section.hidden;
                    }
                    for (const row of p.querySelectorAll('.deal-province')) row.querySelector('[data-deal-price]').disabled = mode !== 'provinces' || !row.querySelector('[data-deal-province]').checked;
                    const direction = p.querySelector('[data-deal-direction]'), amount = p.querySelector('[data-deal-amount]');
                    amount.max = direction.selectedOptions[0].dataset.max;
                }
                const p = current();
                const why = !p ? 'Выберите державу для сделки.' : p.querySelector('[data-deal-mode]').value === 'provinces'
                    ? (!p.querySelector('[data-deal-province]:checked') ? 'Отметьте провинцию для передачи.' : '') : Number(p.querySelector('[data-deal-amount]').max) < 1 ? 'У отправителя нет свободных дукатов.' : '';
                submit.disabled = !!why; submit.title = why;
            };
            form.addEventListener('change', refresh);
            for (const button of form.querySelectorAll('[data-deal-up], [data-deal-down]')) button.addEventListener('click', () => {
                const row = button.closest('.deal-province'), prev = row.previousElementSibling, next = row.nextElementSibling;
                if (button.hasAttribute('data-deal-up') && prev) row.parentElement.insertBefore(row, prev);
                else if (button.hasAttribute('data-deal-down') && next) row.parentElement.insertBefore(next, row);
            });
            form.addEventListener('submit', event => {
                event.preventDefault(); const p = current(); if (!p || !form.checkValidity()) return;
                const mode = p.querySelector('[data-deal-mode]').value, marriage = p.querySelector('[data-deal-marriage]'), alliance = p.querySelector('[data-deal-alliance]');
                const command = { t: 'diplomacy', realm: realm.value,
                    ...(marriage?.checked && !marriage.disabled ? { marriage: true, deck: p.querySelector('[data-deal-deck]').value } : {}),
                    ...(alliance?.checked && !alliance.disabled ? { alliance: true } : {}) };
                if (mode === 'support') Object.assign(command, { support: { from: p.querySelector('[data-deal-direction]').value, amount: Number(p.querySelector('[data-deal-amount]').value) } });
                else Object.assign(command, { provinces: [...p.querySelectorAll('[data-deal-province]:checked')].map(input => ({
                    province: input.dataset.dealProvince, seller: input.dataset.dealSeller, price: Number(input.closest('.deal-province').querySelector('[data-deal-price]').value) })) });
                send(command);
            });
            refresh();
        }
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
            realm: button.closest('[data-peace-realm]').dataset.peaceRealm, term: button.dataset.peaceTerm, ...(button.dataset.peaceTerm==='board'?{configure:true}:{}) }));
        for (const button of root.querySelectorAll('[data-trade-start]')) button.addEventListener('click', () => send({ t: 'trade' }));
        for (const button of root.querySelectorAll('[data-trade-decline]')) button.addEventListener('click', () => send({ t: 'tradePay' }));
        for (const button of root.querySelectorAll('[data-trade-pay]')) button.addEventListener('click', () => send({ t: 'tradePay',
            card: button.closest('[data-trade-card]').dataset.tradeCard, node: button.dataset.tradePay }));
        for (const button of root.querySelectorAll('[data-confirm-event-draft]')) button.addEventListener('click', () => send({ t: 'confirmEventDraft' }));
        for (const button of root.querySelectorAll('[data-discard-event-draft]')) button.addEventListener('click', () => send({ t: 'discardEventDraft' }));
        // Relation and deal forms carry their own submit handlers above; their
        // data-content-form markers exist only so the 3D map can light up the
        // candidate Realms and fill the picked one.
        for (const form of root.querySelectorAll('[data-content-form]:not([data-relation-action]):not([data-diplomatic-deal])')) {
            const submitForm = () => {
                const reward = form.querySelector('[data-content-reward]').value, targets = {};
                for (const input of form.querySelectorAll('[data-content-target]')) {
                    if (input.disabled || !input.value) continue;
                    (targets[input.dataset.contentTarget] = targets[input.dataset.contentTarget] || []).push(input.value);
                }
                const t = form.dataset.contentForm, id = form.dataset.contentId;
                // An answerEvent with unfilled required targets must not go out:
                // the server would reject it as an invalid target.
                if (t === 'answerEvent') {
                    const missing = Array.from(form.querySelectorAll('[data-content-target]'))
                        .some(input => !input.disabled && input.required && !input.value);
                    if (missing) {
                        const error = form.querySelector('.content-error');
                        if (error) error.textContent = 'Сначала выберите цель на карте или в списке';
                        return;
                    }
                }
                const active = Array.from(form.querySelectorAll('[data-content-variant]')).find(field => !field.hidden);
                const action = active && active.querySelector('[data-action-command]');
                send({ t, ...(t === 'answerEvent' ? { event: id } : t === 'playCard' ? { instance: id } : { id }), reward, targets,
                    ...(form.dataset.contentDecision == null ? {} : { decision: Number(form.dataset.contentDecision) }),
                    ...(action ? { action: { t: action.dataset.actionCommand, ...this.readAction(action.querySelector('[data-action-group]')) } } : {}) });
            };
            const syncFields = () => {
                const reward = form.querySelector('[data-content-reward]').value;
                for (const button of form.querySelectorAll('[data-content-pick]')) button.setAttribute('aria-pressed', String(button.dataset.contentPick === reward));
                for (const field of form.querySelectorAll('[data-content-variant]')) {
                    field.hidden = field.dataset.contentVariant !== reward;
                    for (const input of field.querySelectorAll('select, input, button')) input.disabled = field.hidden;
                    for (const target of field.querySelectorAll('[data-content-when]')) {
                        const dependency = Array.from(field.querySelectorAll('[data-content-target]')).find(i => i.dataset.contentTarget === target.dataset.contentWhen);
                        target.hidden = dependency?.value !== target.dataset.contentWhenValue;
                        for (const input of target.querySelectorAll('select, input')) input.disabled = field.hidden || target.hidden;
                    }
                    for (const object of field.querySelectorAll('[data-action-kind="optionalObject"]')) { const enabled=object.querySelector('[data-action-enabled]'); for (const input of object.querySelector('[data-action-group]').querySelectorAll('select, input')) input.disabled=field.hidden||enabled.disabled||!enabled.checked; }
                }
                const capped = Array.from(form.querySelectorAll('[data-target-cap]')).filter(input => !input.disabled);
                for (const select of capped) {
                    const limit = JSON.parse(select.dataset.targetCap);
                    const others = capped.filter(o => o !== select && o.dataset.contentTarget === select.dataset.contentTarget).map(o => o.value);
                    for (const option of Array.from(select.options)) {
                        const max = typeof limit === 'number' ? limit : limit[option.value];
                        option.disabled = !!option.value && max != null && others.filter(v => v === option.value).length >= max;
                    }
                }
            };
            const change = () => {
                syncFields();
                // A map-driven decision submits itself the moment every required
                // target has a value — the confirm click lives in the chip.
                if (form.dataset.contentAuto) {
                    const needed = Array.from(form.querySelectorAll('[data-content-target]')).filter(input => input.required && !input.disabled);
                    if (needed.every(input => input.value) && typeof form.requestSubmit === 'function') form.requestSubmit();
                }
            };
            form.querySelector('[data-content-reward]').addEventListener('change', change);
            for (const target of form.querySelectorAll('[data-content-target]')) target.addEventListener('change', change);
            for (const enabled of form.querySelectorAll('[data-action-enabled]')) enabled.addEventListener('change', change);
            form.addEventListener('click', event => {
                const button = event.target.closest('button'); if (!button) return;
                if (button.hasAttribute('data-content-pick')) {
                    form.querySelector('[data-content-reward]').value = button.dataset.contentPick; change();
                    if (['answerEvent', 'prepareEventAnswer'].includes(form.dataset.contentForm)) send({ t: 'eventMapVariantChanged' });
                    // Picking a variant that needs no further input IS the answer:
                    // one click instead of pick + confirm (never for a saved draft).
                    if (form.dataset.contentForm === 'answerEvent' && !form.closest('.content-event')?.querySelector('[data-confirm-event-draft]')) {
                        const active = Array.from(form.querySelectorAll('[data-content-variant]')).find(field => !field.hidden);
                        const needsUser = active && (active.querySelector('[data-action-command]')
                            || Array.from(active.querySelectorAll('[data-content-target]')).some(select => !select.disabled && (select.options.length > 1 || !select.value)));
                        const submit = form.querySelector('[type="submit"]');
                        if (active && !needsUser && submit && !submit.disabled) submitForm();
                    }
                }
                if (button.hasAttribute('data-action-add')) { const list = button.parentElement.querySelector('[data-action-rows]'); list.appendChild(list.firstElementChild.cloneNode(true)); change(); }
                if (button.hasAttribute('data-action-remove')) { const row = button.closest('[data-action-row]'); if (row.parentElement.children.length > 1) row.remove(); }
            });
            form.addEventListener('submit', event => { event.preventDefault(); submitForm(); });
            // Rendering (including snapshot refreshes) is not a player's choice.
            syncFields();
        }
        for (const form of root.querySelectorAll('[data-mission-replace]')) {
            const incoming = form.querySelector('[data-mission-in]');
            const preview = () => {
                for (const card of form.querySelectorAll('[data-preview-mission]')) card.hidden = card.dataset.previewMission !== incoming.value;
                form.querySelector('[data-preview-empty]').hidden = !!incoming.value;
            };
            incoming.addEventListener('change', preview); preview();
            form.addEventListener('submit', event => {
                event.preventDefault();
                const id = form.querySelector('[data-mission-out]').value;
                send({ t: 'swapMission', ...(id ? { id } : {}), replacement: incoming.value });
            });
        }
    },
};
if (typeof module !== 'undefined') module.exports = EUContentUI;
