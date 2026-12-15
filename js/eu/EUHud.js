// EUHud.js — the table's presentation layer. Compact chrome, physical cards,
// contextual inspection and a single next-step prompt. All values come from EUView.
/** @satisfies {Record<string, any>} */
const EUHud = {
    root: null, _els: {}, _actions: {}, _toastTimer: 0,
    _onAct: null, _onLobby: null, _onCard: null, _onEvent: null, _onViewAction: null,
    _lobbyVisible: true, _view: null, _hand: [], _events: [], _eventChoices: {},
    _handKey: '', _eventsKey: '', _tab: 'events', _drawTaken: false, _keepCost: 0,
    _dialogCard: null, _dialogKind: null, _lastFocus: null, _realmChoice: 'england',
    _eventAvailable: false, _handOpen: true, _decisionKey: '',
    _scenarioChoice: 'S2-01', _lobbyView: null, _lobbyConnected: false, _lobbyBusy: false,
    _missionPending: null, _missionKey: '', _setupKey: '', _renderedScenario: 'S2-01',
    _mapLayer: 'political', _layerMap: null, _layerLegendKey: '',

    init() {
        if (this.root) return;
        const P = EUPresentation, icon = name => P.icon(name), esc = value => P.esc(value);
        const campaign = EU_DATA.scenarios.scenarios.find(s => s.id === 'S2-01');
        const hud = document.createElement('div'); hud.id = 'eu-hud'; hud.className = 'in-lobby';
        hud.innerHTML = `
            <header id="eu-top">
                <button id="eu-realm" data-view-act="center" title="К своей столице">
                    <span data-swatch>${P.shield('england')}</span><span><small>ВАША ДЕРЖАВА</small><strong data-realm>Англия</strong></span>
                </button>
                <div id="eu-stats" aria-label="Ресурсы державы">
                    ${[['ducats','coin','Казна'],['manpower','reserve','Резерв'],['stability','balance','Стабильность'],['prestige','laurel','Престиж'],['army','swords','Войска'],['provinces','castle','Провинции']].map(([key, glyph, label]) => `<div class="stat" title="${label}">${icon(glyph)}<span><b data-s="${key}">—</b><small>${label}</small></span></div>`).join('')}
                </div>
                <div id="eu-date"><strong data-turn-year>1444</strong><span><small data-turn-age>ЭПОХА I</small><b data-turn-round>Раунд 1</b></span></div>
                <button class="icon-button" data-view-act="help" title="Управление" aria-label="Как управлять игрой">${icon('help')}</button>
            </header>
            <nav id="eu-turn" aria-label="Фазы раунда"><div class="phase-track" data-phase-track>
                ${[['draw','I','Добор'],['action','II','Действия'],['peace','III','Мир'],['income','IV','Доход'],['cleanup','V','Раунд']].map(([key, num, label]) => `<span data-phase="${key}"><i>${num}</i><b>${label}</b></span>`).join('')}
            </div></nav>
            <aside id="eu-left">
                <div class="section-heading"><span>ДЕРЖАВЫ</span><small data-seats-count></small></div>
                <div id="eu-roster" data-roster></div>
                <div class="atlas-search">${icon('search')}<input data-search placeholder="Найти провинцию" aria-label="Найти провинцию" autocomplete="off"><kbd>/</kbd></div>
                <div data-search-results class="search-results" hidden></div>
                <div id="eu-objective"><span class="eyebrow">СОВЕТ ДЕРЖАВЫ</span><p data-objective>Выберите провинцию на карте, чтобы осмотреть владения.</p></div>
            </aside>
            <button id="eu-drawer-toggle" data-drawer-toggle aria-controls="eu-drawer" aria-expanded="false">${icon('book')}<span>Сведения</span>${icon('chevron')}</button>
            <aside id="eu-drawer">
                <div class="drawer-tabs" role="tablist" aria-label="Сведения партии">
                    <button role="tab" id="eu-tab-events" data-tab="events" aria-controls="eu-events" aria-selected="true">События <b data-event-count>0</b></button>
                    <button role="tab" id="eu-tab-missions" data-tab="missions" aria-controls="eu-missions" aria-selected="false">Миссии</button>
                    <button role="tab" id="eu-tab-diplo" data-tab="diplo" aria-controls="eu-diplo" aria-selected="false">Дипломатия</button>
                    <button role="tab" id="eu-tab-info" data-tab="info" aria-controls="eu-info" aria-selected="false">На карте</button>
                    <button role="tab" id="eu-tab-log" data-tab="log" aria-controls="eu-log" aria-selected="false" title="Журнал партии" aria-label="Журнал партии">${icon('book')}</button>
                </div>
                <div id="eu-events" class="drawer-content" role="tabpanel" aria-labelledby="eu-tab-events"><div class="section-heading"><span>СОБЫТИЯ РАУНДА</span><small data-events-note>Выберите в фазе действий</small></div><div data-content-event></div><div data-event-cards></div></div>
                <div id="eu-missions" class="drawer-content" role="tabpanel" aria-labelledby="eu-tab-missions" hidden></div>
                <div id="eu-diplo" class="drawer-content" role="tabpanel" aria-labelledby="eu-tab-diplo" hidden></div>
                <div id="eu-info" class="drawer-content" role="tabpanel" aria-labelledby="eu-tab-info" hidden><div class="empty-inspector">${icon('compass')}<h3>Земли и владения</h3><p>Выберите город, область или войско на карте.</p></div></div>
                <div id="eu-log" class="drawer-content" role="tabpanel" aria-labelledby="eu-tab-log" hidden><div class="section-heading"><span>ХРОНИКА КАМПАНИИ</span></div><ol data-log></ol></div>
            </aside>
            <div id="eu-view-tools" aria-label="Управление картой">
                <div class="camera-buttons">
                    <button data-view-act="home" title="Европа · общий вид" aria-label="Общий вид Европы">${icon('compass')}</button>
                    <button data-view-act="colonies" title="Заморские владения" aria-label="К дальним картам">${icon('globe')}</button>
                    <i></i><button data-view-act="zoom-in" title="Приблизить" aria-label="Приблизить">${icon('plus')}</button>
                    <button data-view-act="zoom-out" title="Отдалить" aria-label="Отдалить">${icon('minus')}</button>
                    <button data-view-act="tilt" title="Вид сверху / объём" aria-label="Переключить наклон карты">3D</button>
                </div>
                <div class="map-modes" role="group" aria-label="Слой карты">${Object.entries(P.mapLayers).map(([id, label]) => `<button data-layer="${id}" aria-pressed="${id === 'political'}" ${id === 'hre' ? 'title="Священная Римская империя"' : ''}>${esc(label)}</button>`).join('')}</div>
            </div>
            <section id="eu-layer-legend" aria-label="Легенда слоя карты" aria-live="polite" hidden></section>
            <section id="eu-hand" aria-label="Карты в руке">
                <button class="hand-heading" data-hand-toggle aria-expanded="true">${icon('cards')}<span>Карты державы</span><b data-hand-count>0</b><small data-hand-note></small>${icon('chevron')}</button>
                <div data-hand-cards></div>
            </section>
            <footer id="eu-actions">
                <div class="turn-prompt"><span class="prompt-emblem" data-prompt-icon>${icon('cards')}</span><div><small data-turn-active>ВАШ ХОД</small><strong data-prompt-title>Добор карт</strong><span data-prompt-note>Возьмите карты действий из трёх колод.</span></div></div>
                <div class="action-group army-actions">
                    <button data-act="move">${icon('flag')}<span>Марш</span><kbd>M</kbd></button>
                    <button data-act="build">${icon('reserve')}<span>Набрать пехоту</span></button>
                    <button data-act="siege">${icon('castle')}<span>Осада</span></button>
                    <button data-act="fight">${icon('swords')}<span>Бой</span></button>
                    <button data-act="retreat">Отступить</button>
                </div>
                <div class="action-group phase-actions">
                    <button data-act="pass" title="Завершить участие в этом раунде">Пас</button>
                    <button data-act="phase">К действиям ${icon('arrow')}</button>
                    <button data-act="draw" class="primary">Взять карты ${icon('arrow')}</button>
                    <button data-act="collect" class="primary">Собрать доход ${icon('arrow')}</button>
                    <button data-act="bot" class="primary">Шаг бота ${icon('arrow')}</button>
                    <button data-act="end" class="primary">Завершить ход ${icon('arrow')}</button>
                </div>
            </footer>
            <div id="eu-legend"><strong class="map-key"><span>○ Город</span><span>━ Область</span><span>▲ Граница гор</span></strong><span>Перетащить — перемещение</span><i>·</i><span>ПКМ — поворот</span><i>·</i><span>Колесо — масштаб</span></div>
            <div id="eu-hover" hidden></div>
            <div id="eu-toast" role="status" aria-live="polite"></div>
            <div id="eu-connection" hidden role="status">Связь с сервером потеряна. Переподключаемся…</div>
            <section id="eu-lobby" aria-label="Начало кампании">
                <div class="lobby-heading"><span class="brand-kicker">THE PRICE OF POWER</span><h1>Europa<br><span>Universalis</span></h1><div class="title-rule"><span></span>${icon('crown')}<span></span></div><p>Европа, 1444 год.<br>История ещё не написана.</p></div>
                <div class="realm-introduction"><div data-lobby-shield>${P.shield('england')}</div><div><span class="eyebrow">ВАША ДЕРЖАВА</span><h2 data-lobby-title>Англия</h2><p data-lobby-dynasty>Ланкастеры · Лондон</p></div></div>
                <div class="lobby-panel">
                    <div class="section-heading"><span>НОВАЯ КАМПАНИЯ</span><span class="edition-label">1444</span></div>
                    <label class="field-label" for="eu-lobby-scenario">Сценарий</label>
                    <select id="eu-lobby-scenario" data-lobby-scenario aria-describedby="eu-scenario-note">${EU_DATA.scenarios.scenarios.filter(s => /^S[12]-/.test(s.id)).map(s => `<option value="${s.id}" ${s.id === this._scenarioChoice ? 'selected' : ''}>${s.id} · ${esc(s.id === 'S2-01' ? 'Большая кампания' : s.title)}</option>`).join('')}</select>
                    <div class="scenario-facts" id="eu-scenario-note"><b>1444–1821 <i>·</i> Эпохи I–IV <i>·</i> ${campaign.realms.length} держав</b><p>Первый ход — Османы. Стартовые владения, войска и колоды — по сценарию.</p><small>Россия и Северная Азия вне игры; торговые узлы остаются доступны.</small></div>
                    <button data-lobby-scenario-apply class="scenario-apply" hidden>Применить S2-01 к комнате</button>
                    <h2>Выберите державу</h2><p class="lobby-intro">Состав стола в порядке хода.</p>
                    <div class="realm-choices" role="group" aria-label="Державы сценария S2-01">${campaign.realms.map(id => `<button data-realm-pick="${id}" aria-pressed="${id === 'england'}">${P.shield(id)}<span>${esc(P.realm(id))}</span></button>`).join('')}</div>
                    <label class="field-label" for="eu-lobby-realm">Держава сценария</label><select id="eu-lobby-realm" data-lobby-realm></select>
                    <label class="field-label" for="eu-player-name">Ваше имя</label><input id="eu-player-name" data-lobby-name value="Игрок" maxlength="24" autocomplete="nickname">
                    <section class="lobby-missions" data-lobby-missions hidden aria-label="Стартовые миссии"></section>
                    <section class="lobby-missions" data-lobby-setup hidden aria-label="Параметры старта"></section>
                    <div class="lobby-table" data-lobby-seats></div>
                    <button data-lobby-ready class="lobby-ready" hidden>Готов</button>
                    <button data-lobby-start class="primary lobby-start">Начать кампанию ${icon('arrow')}</button>
                    <p class="solo-note" data-solo-note>Свободные места займут боты.</p>
                    <details class="network-options"><summary>Сетевая партия <span>+</span></summary>
                        <div class="network-row"><input data-lobby-code placeholder="Код комнаты" aria-label="Код комнаты" maxlength="8"><button data-lobby-join>Войти</button></div>
                        <div class="network-row"><button data-lobby-create>Создать комнату</button></div>
                    </details>
                    <div class="lobby-status" data-lobby-status><i></i><span>Соединение с сервером…</span></div>
                </div>
                <div class="lobby-caption"><span>ПОЛИТИЧЕСКИЙ АТЛАС</span><b>Начало эпохи открытий</b><small>S2-01 · Большая кампания · 6 держав</small></div>
            </section>
            <dialog id="eu-card-dialog" aria-labelledby="eu-dialog-title"><button class="dialog-close icon-button" data-dialog-close aria-label="Закрыть">${icon('close')}</button><div data-dialog-body></div></dialog>
        `;
        document.body.appendChild(hud); this.root = hud;
        const q = s => hud.querySelector(s);
        this._els = {
            swatch: q('[data-swatch]'), realm: q('[data-realm]'), turnYear: q('[data-turn-year]'),
            turnRound: q('[data-turn-round]'), turnAge: q('[data-turn-age]'), turnActive: q('[data-turn-active]'), phaseItems: hud.querySelectorAll('[data-phase]'),
            info: q('#eu-info'), hand: q('#eu-hand'), handCards: q('[data-hand-cards]'), events: q('#eu-events'), eventCards: q('[data-event-cards]'),
            lobby: q('#eu-lobby'), lobbyStatus: q('[data-lobby-status]'), lobbySeats: q('[data-lobby-seats]'),
            lobbyScenario: q('[data-lobby-scenario]'), lobbyScenarioApply: q('[data-lobby-scenario-apply]'),
            lobbySetup: q('[data-lobby-setup]'), lobbyMissions: q('[data-lobby-missions]'), lobbyRealm: q('[data-lobby-realm]'), lobbyName: q('[data-lobby-name]'), lobbyCode: q('[data-lobby-code]'),
            lobbyStart: q('[data-lobby-start]'), lobbyReady: q('[data-lobby-ready]'), lobbyCreate: q('[data-lobby-create]'),
            toast: q('#eu-toast'), roster: q('[data-roster]'), search: q('[data-search]'), results: q('[data-search-results]'),
            dialog: q('#eu-card-dialog'), dialogBody: q('[data-dialog-body]'), hover: q('#eu-hover'),
        };
        const realms = campaign.realms.map(id => EU_DATA.realms.realms.find(r => r.id === id)).filter(Boolean);
        for (const realm of realms) {
            const option = document.createElement('option'); option.value = realm.id; option.textContent = P.realm(realm.id);
            this._els.lobbyRealm.appendChild(option);
        }
        this._els.lobbyRealm.value = 'england';
        hud.querySelectorAll('[data-act]').forEach(el => { const button = /** @type {HTMLButtonElement} */ (el); this._actions[button.dataset.act] = button; });
        hud.addEventListener('click', event => this._click(event));
        this._els.lobbyScenario.addEventListener('change', () => {
            this._scenarioChoice = this._els.lobbyScenario.value;
            this._renderScenario();
            if (this._onLobby) this._onLobby('scenario', { scenario: this._scenarioChoice, realm: this._realmChoice });
        });
        this._els.lobbyRealm.addEventListener('change', () => this._chooseRealm(this._els.lobbyRealm.value));
        this._els.search.addEventListener('input', () => this._search());
        this._els.search.addEventListener('keydown', event => {
            if (event.key === 'Enter') { const result = this._els.results.querySelector('button'); if (result) result.click(); }
            if (event.key === 'Escape') { this._els.results.hidden = true; this._els.search.blur(); }
        });
        hud.addEventListener('change', event => {
            const select = /** @type {HTMLSelectElement} */ (/** @type {Element} */ (event.target).closest('[data-event-option]'));
            if (select) this._eventChoices[select.dataset.eventOption] = select.value;
        });
        this._els.dialog.addEventListener('close', () => {
            this._dialogCard = null; this._dialogKind = null;
            if (this._lastFocus && this._lastFocus.isConnected) this._lastFocus.focus();
        });
        this._els.dialog.addEventListener('click', event => { if (event.target === this._els.dialog) this.closeDialog(); });
        document.addEventListener('keydown', event => {
            if (this._els.dialog.open || /** @type {Element} */ (event.target).closest('input,select,textarea,button,[contenteditable]')) return;
            if (event.key === '/' && !this._lobbyVisible) { event.preventDefault(); this._els.search.focus(); }
            if (event.key === 'Escape') { this._els.results.hidden = true; if (this._onViewAction) this._onViewAction('cancel'); }
            if (event.code === 'KeyM' && !this._lobbyVisible && this._actions.move && !this._actions.move.disabled && this._onAct) this._onAct('move');
            if (event.code === 'KeyH' && !this._lobbyVisible) this._toggleHand();
        });
        this.setHand([]); this.setEvents([], false);
    },

    _click(event) {
        const b = event.target.closest('button'); if (!b || b.disabled) return;
        const d = b.dataset;
        if (d.act && this._onAct) return this._onAct(d.act);
        if (d.viewAct) {
            if (d.viewAct === 'help') return this.showHelp();
            if (d.viewAct === 'tilt') { b.classList.toggle('on'); b.setAttribute('aria-pressed', String(b.classList.contains('on'))); }
            if (this._onViewAction) this._onViewAction(d.viewAct);
        }
        if (d.layer) {
            if (this.setMapLayer(d.layer) && this._onViewAction) this._onViewAction('layer', d.layer);
        }
        if ('drawerToggle' in d) {
            const open = this.root.classList.toggle('drawer-open'); b.setAttribute('aria-expanded', String(open));
        }
        if (d.tab) this.setTab(d.tab);
        if (d.realmPick) this._chooseRealm(d.realmPick);
        if ('lobbyCreate' in d && this._onLobby) this._onLobby('create', { name: this._els.lobbyName.value.trim() || 'Игрок', realm: this._realmChoice, scenario: this._scenarioChoice });
        if ('lobbyJoin' in d && this._onLobby) this._onLobby('join', { name: this._els.lobbyName.value.trim() || 'Игрок', code: this._els.lobbyCode.value.trim().toUpperCase() });
        if ('lobbyStart' in d && this._onLobby) this._onLobby('start', { scenario: this._scenarioChoice, realm: this._realmChoice, name: this._els.lobbyName.value.trim() || 'Игрок' });
        if ('lobbyScenarioApply' in d && this._onLobby) this._onLobby('scenario', { scenario: this._scenarioChoice, realm: this._realmChoice });
        if (d.missionPick) this._chooseMission(d.missionPick);
        if ('provincePick' in d && this._onLobby) this._onLobby('provinces', { index: Number(d.provincePick) });
        if ('setupPowerApply' in d && this._onLobby) this._onLobby('power', { power: Object.fromEntries(
            [...this._els.lobbySetup.querySelectorAll('[data-setup-power]')].map(el => [el.dataset.setupPower, Number(el.value)])) });
        if ('lobbyReady' in d && this._onLobby) this._onLobby('ready', {});
        if ('handToggle' in d) this._toggleHand();
        if (d.cardOpen) this.openCard(d.cardOpen, 'hand');
        if (d.cardPlay && this._onContent) this._onContent({ t: 'playCard', instance: d.cardPlay });
        if (d.eventOpen) this.openCard(d.eventOpen, 'event');
        if ('dialogClose' in d) this.closeDialog();
        if (d.cardDiscard && this._onCard) {
            this._onCard({ instance: d.cardDiscard, discard: true }); this.closeDialog();
        }
        if ('cardKeep' in d && this._onCard) {
            this._onCard({ instance: d.instance, keep: d.cardKeep === 'true' });
            if (this._els.dialog.open) this.closeDialog();
        }
        if (d.eventPick && this._onEvent) {
            const other = this._els.dialogBody.querySelector('[data-event-other]');
            this._onEvent({ event: d.eventPick, option: this._eventChoices[d.eventPick] || '',
                ...(other ? { other: Number(other.value) } : {}) }); this.closeDialog();
        }
        if (d.provinceGo && this._onViewAction) {
            this._onViewAction('province', d.provinceGo); this._els.results.hidden = true; this._els.search.value = '';
        }
        if (d.realmGo && this._onViewAction) this._onViewAction('realm', d.realmGo);
    },

    _chooseRealm(id, notify = true) {
        this._realmChoice = id; this._els.lobbyRealm.value = id;
        this.root.querySelectorAll('[data-realm-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.realmPick === id)));
        this.root.querySelector('[data-lobby-shield]').innerHTML = EUPresentation.shield(id);
        this.root.querySelector('[data-lobby-title]').textContent = this._lobbyRealmName(id);
        const meta = EUPresentation.realms[id];
        this.root.querySelector('[data-lobby-dynasty]').textContent = meta ? [meta[2], meta[3]].filter(Boolean).join(' · ') : 'По книге сценариев';
        if (notify && this._onLobby) this._onLobby('pick', { realm: id, scenario: this._scenarioChoice });
    },
    _search() {
        const query = this._els.search.value.trim().toLocaleLowerCase('ru');
        if (!query) { this._els.results.hidden = true; return; }
        const provinces = typeof EUGame3D !== 'undefined' && EUGame3D.map ? EUGame3D.map.provinces : [];
        const matches = provinces.filter(p => [p.name, EUPresentation.city(p.name), p.area].some(text => text.toLocaleLowerCase('ru').includes(query))).slice(0, 8);
        this._els.results.innerHTML = matches.length ? matches.map(p => `<button data-province-go="${EUPresentation.esc(p.name)}"><b>${EUPresentation.esc(EUPresentation.city(p.name))}</b><small>${EUPresentation.esc(p.area)}</small>${EUPresentation.icon('arrow')}</button>`).join('') : '<p>Провинция не найдена</p>';
        this._els.results.hidden = false;
    },
    onAction(cb) { this._onAct = cb; }, onLobby(cb) { this._onLobby = cb; },
    onCard(cb) { this._onCard = cb; }, onEvent(cb) { this._onEvent = cb; }, onViewAction(cb) { this._onViewAction = cb; },

    setTurn(view) {
        if (!view) return;
        if (this._view && this._els.dialog.open && (this._view.turn?.phase !== view.turn?.phase || this._view.turn?.seat !== view.turn?.seat)) this.closeDialog();
        this._view = view;
        this._refreshLayerLegend();
        const P = EUPresentation, turn = view.turn || {}, seats = view.seats || [];
        this._keepCost = view.draw && view.draw.cost != null ? view.draw.cost : 0;
        this._els.turnYear.textContent = String(view.opts && view.opts.startYear || 1444);
        this._els.turnRound.textContent = 'Раунд ' + (turn.round || 1);
        this._els.turnAge.textContent = 'ЭПОХА ' + (['I', 'II', 'III', 'IV'][(turn.age || 1) - 1] || turn.age);
        const current = seats.find(s => Number(s.seat) === Number(turn.seat));
        this._els.turnActive.textContent = turn.phase !== 'action' ? 'ОБЩАЯ ФАЗА' : current && current.you ? 'ВАШ ХОД' : 'ХОД: ' + P.realm(current && current.realm);
        const order = ['draw','action','peace','income','cleanup'], at = order.indexOf(turn.phase);
        this._els.phaseItems.forEach(el => {
            const index = order.indexOf(el.dataset.phase); el.classList.toggle('current', index === at); el.classList.toggle('done', index < at);
            if (index === at) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
        });
        const seating = turn.seating || seats.map(s => s.seat);
        const ordered = seats.filter(s => s.realm).sort((a, b) => seating.indexOf(a.seat) - seating.indexOf(b.seat));
        this._els.roster.innerHTML = ordered.map(s => {
            const mat = view.mats && view.mats[s.seat] || {};
            const active = turn.phase === 'action' && Number(s.seat) === Number(turn.seat);
            return `<button class="realm-row ${active ? 'current' : ''}" data-realm-go="${P.esc(s.realm)}">${P.shield(s.realm)}<span><b>${P.esc(P.realm(s.realm))}</b><small>${s.you ? 'Вы' : mat.bot ? 'Бот' : P.esc(s.name)}${mat.hasPassed ? ' · пас' : ''}</small></span><strong title="Престиж">${mat.prestige == null ? '—' : mat.prestige}</strong>${active ? '<i class="turn-dot"></i>' : ''}</button>`;
        }).join('');
        this.root.querySelector('[data-seats-count]').textContent = String(seats.filter(s => s.realm).length).padStart(2, '0');
        const mine = seats.find(s => s.you), mat = mine && view.mats && view.mats[mine.seat];
        const power = mat && mat.monarch;
        this.root.querySelector('[data-objective]').textContent = power
            ? `Власть монарха: ${power.adm} управления · ${power.dip} дипломатии · ${power.mil} военного дела.`
            : 'Выберите провинцию на карте, чтобы осмотреть владения.';
        const log = (view.log || []).slice(-20).reverse();
        const kinds = { bot: 'Действие бота', start: 'Начало кампании', phase: 'Смена фазы', draw: 'Добор карт', keep: 'Карта оставлена', discard: 'Карта сброшена', move: 'Марш войска', recruit: 'Набор войск', event: 'Событие', takeEvent: 'Событие', pass: 'Пас', endTurn: 'Ход завершён', collect: 'Доход получен', pickRealm: 'Выбор державы', botSeat: 'Бот занял место', setReady: 'Готовность к игре', peace: 'Мир заключён', peaceDeclined: 'Мир отклонён', religion: 'Смена государственной религии', cutTies: 'Разрыв связей', diplomacy: 'Соглашение заключено', diplomacyDeclined: 'Соглашение отклонено', diplomacyWithdrawn: 'Предложение отозвано', alliance: 'Союз заключён', marriage: 'Брак заключён', playCard: 'Карта сыграна' };
        this.root.querySelector('[data-log]').innerHTML = log.map(row => {
            const d = row.data || {}, peace = row.kind === 'peace';
            // A saved Peace may finish on the recipient's Claim answer: that
            // command's seat is not the Realm which proposed/enforced Peace.
            const author = peace && Number.isInteger(d.seat) ? d.seat : row.seat;
            const seat = seats.find(s => Number(s.seat) === Number(author));
            const detail = peace ? P.realm(d.realm)
                + (d.exchange?.tax ? ' · обмен по ' + d.exchange.tax + ' Tax: ' + d.exchange.toBot.join(', ') + ' ↔ ' + d.exchange.toEnemy.join(', ') : '')
                + (d.ruler ? ' · новый правитель: ' + d.ruler.name : '')
                + (d.alliance ? ' · союз заключён' : '')
                : ['diplomacy', 'diplomacyDeclined', 'diplomacyWithdrawn'].includes(row.kind) ? EUContentUI.diplomacySummary(d, id => P.realm(id))
                : d.title || d.where || d.to || d.realm && P.realm(d.realm) || d.phase || '';
            return `<li><span>${P.esc(row.at)}</span><div><b>${P.esc(kinds[row.kind] || row.kind)}</b><small>${P.esc(seat ? P.realm(seat.realm) : '')}${detail ? (peace ? ' ↔ ' : ' · ') + P.esc(detail) : ''}</small></div></li>`;
        }).join('') || '<li class="muted">Хроника появится с началом кампании.</li>';
        if (this._els.dialog.open && this._dialogCard) {
            const list = this._dialogKind === 'hand' ? view.hand || [] : view.events && view.events.cards || [];
            if (!list.some(c => (this._dialogKind === 'hand' ? c.instance : c.id) === this._dialogCard)) this.closeDialog();
        }
    },

    showLobby(view, connected) {
        if (!this._els.lobby) return;
        this._lobbyView = view; this._lobbyConnected = connected;
        const lobby = !view || view.phase === 'lobby'; this._lobbyVisible = lobby;
        this._els.lobby.hidden = !lobby; this.root.classList.toggle('in-lobby', lobby);
        if (!lobby) return;
        const P = EUPresentation, seats = view && view.seats || [], mine = seats.find(s => s.you), host = mine && mine.host;
        if (mine && !host && view.opts?.scenario) this._scenarioChoice = view.opts.scenario;
        this._renderScenario();
        const scenario = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        const online = typeof EUNet !== 'undefined' && EUNet.state === 'on';
        const hasRoom = connected && !!mine, supported = view?.opts?.scenario === this._scenarioChoice;
        const choice = hasRoom && supported && view.missionChoice;
        if (this._missionPending && (!hasRoom || this._missionPending.realm !== mine.realm
            || JSON.stringify(this._missionPending.ids) === JSON.stringify(choice && choice.chosen))) this._missionPending = null;
        const busy = this._lobbyBusy || !!this._missionPending;
        const needMissions = !!(choice && choice.chosen.length !== choice.picks);
        const needSetup = !!(hasRoom && supported && (view.provinceChoice?.picked === null || view.setupPower && !view.setupPower.chosen));
        this._renderSetup(view, busy);
        this._els.lobbyStatus.innerHTML = `<i class="${online ? 'online' : ''}"></i><span>${hasRoom ? 'Комната ' + P.esc(EUNet.code) + ' · ' + (supported ? P.esc(this._scenarioChoice) + ' · ' + scenario.realms.length + ' мест' : 'сценарий ещё не выбран') : online ? 'Сервер на связи · готов к игре' : 'Соединение с сервером…'}</span>`;
        this._els.lobbyScenario.value = this._scenarioChoice;
        this._els.lobbyScenario.disabled = busy || !!(hasRoom && !host);
        this._els.lobbyScenarioApply.hidden = !hasRoom || supported || !host;
        this._els.lobbyScenarioApply.disabled = busy;
        this._els.lobbyStart.disabled = !online || busy || needMissions || needSetup || !!(hasRoom && !host);
        this._els.lobbyStart.title = hasRoom && !host ? 'Кампанию начинает создатель комнаты' : needMissions ? 'Выберите стартовые миссии' : needSetup ? 'Укажите параметры старта' : '';
        const caption = busy ? 'Подготовка…' : hasRoom && !host ? 'Ожидание ведущего'
            : needMissions ? 'Выберите миссии' : needSetup ? 'Укажите параметры старта' : hasRoom && supported && mine.realm ? 'Начать ' + this._scenarioChoice : 'Подготовить ' + this._scenarioChoice;
        this._els.lobbyStart.innerHTML = caption + P.icon('arrow');
        this._els.lobbyReady.hidden = !hasRoom || !!host;
        this._els.lobbyReady.disabled = busy || !hasRoom || !mine?.realm || !supported || (!mine.ready && (needMissions || needSetup));
        this._els.lobbyReady.textContent = mine && mine.ready ? 'Отменить готовность' : 'Я готов к кампании';
        this._els.lobbyCreate.disabled = !online || busy || hasRoom;
        this._els.lobbyRealm.disabled = busy || !!(hasRoom && !supported && !host);
        const taken = new Set(seats.filter(s => !s.you && s.realm).map(s => s.realm));
        for (const option of this._els.lobbyRealm.options) {
            option.disabled = taken.has(option.value) || (scenario.requiredBots || []).includes(option.value);
            option.textContent = this._lobbyRealmName(option.value) + (scenario.requiredBots?.includes(option.value) ? ' · бот' : taken.has(option.value) ? ' · занято' : '');
        }
        this.root.querySelectorAll('[data-realm-pick]').forEach(b => {
            b.disabled = this._els.lobbyRealm.disabled || taken.has(b.dataset.realmPick) || scenario.requiredBots?.includes(b.dataset.realmPick);
            b.title = taken.has(b.dataset.realmPick) ? 'Держава уже занята' : P.realm(b.dataset.realmPick);
        });
        if (supported && mine && mine.realm && mine.realm !== this._realmChoice) this._chooseRealm(mine.realm, false);
        else if (!mine?.realm && taken.has(this._realmChoice)) {
            const available = [...this._els.lobbyRealm.options].find(o => !o.disabled);
            if (available) this._chooseRealm(available.value, false);
        }
        this._renderMissions(choice, mine, busy);
        this._els.lobbySeats.innerHTML = hasRoom ? seats.map(s => `<div>${s.realm ? P.shield(s.realm) : P.icon('reserve')}<span>${P.esc(s.name || 'Игрок')}<small>${s.realm ? P.esc(P.realm(s.realm)) : 'Выбирает державу'}</small></span><em>${s.you ? 'Вы' : ''}${s.ready ? ' · готов' : ''}</em></div>`).join('') : '';
        this.root.querySelector('[data-solo-note]').textContent = hasRoom && !host
            ? 'Выберите параметры старта и подтвердите готовность.' : `${scenario.realms.length} держав по сценарию. Свободные места займут боты.`;
    },
    _lobbyRealmName(id) {
        const sc = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        return sc?.rules?.realmNames?.[id] || EUPresentation.realm(id);
    },
    _renderScenario() {
        const sc = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        if (!sc) return;
        const P = EUPresentation;
        this.root.querySelector('.edition-label').textContent = String(sc.startYear);
        this.root.querySelector('#eu-scenario-note').innerHTML = `<b>${P.esc(sc.startYear)} · ${sc.rounds} раундов · ${sc.realms.length} держав</b><p>Первый ход — ${P.esc(this._lobbyRealmName(sc.firstPlayer))}. ${sc.rules.noMissions ? 'Без миссий.' : sc.rules.tierMissions ? 'Особые миссии соло-сценария.' : 'Миссии и колоды по книге.'}</p><small>Базовая игра без Defying Destiny. Особые правила ещё проходят проверку.</small>`;
        this._els.lobbyScenarioApply.textContent = 'Применить ' + sc.id + ' к комнате';
        this.root.querySelector('.lobby-caption small').textContent = sc.id + ' · ' + sc.title;
        if (this._renderedScenario === sc.id) return;
        this._renderedScenario = sc.id;
        this._els.lobbyRealm.innerHTML = '';
        for (const id of sc.realms) {
            const option = document.createElement('option'); option.value = id; option.textContent = this._lobbyRealmName(id);
            this._els.lobbyRealm.appendChild(option);
        }
        this.root.querySelector('.realm-choices').innerHTML = sc.realms.map(id => `<button data-realm-pick="${id}" aria-pressed="false" ${sc.requiredBots.includes(id) ? 'disabled' : ''}>${P.shield(id)}<span>${P.esc(this._lobbyRealmName(id))}${sc.requiredBots.includes(id) ? ' · бот' : ''}</span></button>`).join('');
        if (!sc.realms.includes(this._realmChoice) || sc.requiredBots.includes(this._realmChoice)) this._realmChoice = sc.realms.find(r => !sc.requiredBots.includes(r));
        this._chooseRealm(this._realmChoice, false);
    },
    _renderSetup(view, busy) {
        const pair = view?.provinceChoice, power = view?.setupPower;
        const key = JSON.stringify([pair, power, busy]);
        if (key === this._setupKey) return; this._setupKey = key;
        const P = EUPresentation, el = this._els.lobbySetup;
        el.hidden = !pair && !power;
        el.innerHTML = (pair ? `<div class="section-heading"><span>СТАРТОВЫЕ ПРОВИНЦИИ</span></div><div class="mission-choices">${pair.options.map((names, i) => `<button data-province-pick="${i}" aria-pressed="${pair.picked === i}" ${busy ? 'disabled' : ''}>${P.esc(names.join(' + '))}</button>`).join('')}</div>` : '')
            + (power ? `<div class="section-heading"><span>ДОПОЛНИТЕЛЬНАЯ ВЛАСТЬ</span></div><p>Распределите ${power.count}; не более ${power.cap} каждого типа с учётом ${power.base} стартовых.</p><div class="setup-powers">${['adm', 'dip', 'mil'].map(k => `<label>${k.toUpperCase()}<input data-setup-power="${k}" type="number" min="0" max="${power.cap - power.base}" value="${power.chosen?.[k] || 0}" ${busy ? 'disabled' : ''}></label>`).join('')}</div><button data-setup-power-apply ${busy ? 'disabled' : ''}>${power.chosen ? 'Сохранено · изменить' : 'Подтвердить распределение'}</button>` : '');
    },
    setLobbyBusy(busy) {
        this._lobbyBusy = busy;
        this.showLobby(this._lobbyView, this._lobbyConnected);
    },
    clearLobbyPending() {
        this._missionPending = null; this._lobbyBusy = false;
        this.showLobby(this._lobbyView, this._lobbyConnected);
    },
    focusMissions() {
        if (!this._els.lobbyMissions.hidden) this._els.lobbyMissions.scrollIntoView({ block: 'nearest' });
    },
    _renderMissions(choice, mine, busy) {
        const el = this._els.lobbyMissions;
        el.hidden = !choice;
        const key = JSON.stringify([choice || null, mine?.realm, busy]);
        if (key === this._missionKey) return; this._missionKey = key;
        if (!choice) { el.innerHTML = ''; return; }
        const P = EUPresentation, focused = /** @type {HTMLElement} */ (document.activeElement)?.dataset?.missionPick;
        el.innerHTML = `<div class="section-heading"><span>СТАРТОВЫЕ МИССИИ</span><b>${choice.chosen.length} / ${choice.picks}</b></div><p>Выберите ${choice.picks} миссии. Ваш выбор скрыт от других игроков.</p><div class="mission-choices">${choice.options.map(m => {
            const chosen = choice.chosen.includes(m.id);
            return `<button data-mission-pick="${P.esc(m.id)}" aria-pressed="${chosen}" ${busy || !chosen && choice.chosen.length >= choice.picks ? 'disabled' : ''}><span class="mission-check">${chosen ? P.icon('check') : ''}</span><span><b>${P.esc(m.title)}</b><small>${P.esc(P.plain(m.requirement))}</small></span><em>${P.esc(m.prestige)} ${P.icon('laurel')}</em></button>`;
        }).join('')}</div>`;
        if (focused) [...el.querySelectorAll('[data-mission-pick]')].find(b => b.dataset.missionPick === focused)?.focus({ preventScroll: true });
    },
    _chooseMission(id) {
        if (this._lobbyBusy || this._missionPending || !this._lobbyConnected) return;
        const choice = this._lobbyView?.missionChoice, mine = this._lobbyView?.seats.find(s => s.you);
        if (!choice || !mine || !choice.options.some(m => m.id === id)) return;
        const ids = choice.chosen.includes(id) ? choice.chosen.filter(x => x !== id) : [...choice.chosen, id];
        if (ids.length > choice.picks) return;
        this._missionPending = { realm: mine.realm, ids };
        this.showLobby(this._lobbyView, this._lobbyConnected);
        if (this._onLobby) this._onLobby('missions', { ids });
    },

    setMapLayer(layer, map) {
        if (!Object.hasOwn(EUPresentation.mapLayers, layer)) return false;
        this._mapLayer = layer;
        if (map) this._layerMap = map;
        this.root.querySelectorAll('[data-layer]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.layer === layer)));
        this._refreshLayerLegend();
        return true;
    },
    _refreshLayerLegend() {
        const el = this.root.querySelector('#eu-layer-legend');
        if (!el) return;
        const P = EUPresentation, view = this._view, layer = this._mapLayer;
        el.hidden = !['religion', 'hre'].includes(layer);
        if (el.hidden) return;
        const entries = [], areas = Object.values(this._layerMap?.areaByName || {});
        let title, note;
        if (layer === 'religion') {
            title = 'Религия областей';
            const present = new Set(areas.map(a => P.religion(P.areaFaith(a.name, view, a.religion)).label));
            for (const faith of Object.values(P.religions)) if (present.has(faith.label)) entries.push(faith);
            note = 'Вера земель, а не государственная религия. Цвет городских жетонов — владелец.';
        } else {
            title = 'Священная Римская империя · ' + (this._layerMap?.year || 1444);
            entries.push({ label: 'Имперские земли', color: P.empireColors.inside },
                { label: 'Курфюршеские области', color: P.empireColors.elector },
                { label: 'За границей', color: P.empireColors.outside });
            if (Object.values(view?.hre?.left || {}).some(Boolean)) entries.push({ label: 'Жетон «Вне СРИ»', color: P.empireColors.left });
            note = 'Золото внутри, красный снаружи — печатная граница. Она не равна членству владельца.';
            if (view?.empire?.emperor?.realm) note += ' Император: ' + P.realm(view.empire.emperor.realm) + '.';
        }
        if (view?.scenarioLobby?.offLimitsAreas?.length) entries.push({ label: 'Вне сценария', color: P.empireColors.closed });
        const key = JSON.stringify([layer, title, entries, note]);
        if (key === this._layerLegendKey) return; this._layerLegendKey = key;
        el.innerHTML = `<strong>${P.icon(layer === 'hre' ? 'crown' : 'map')}${P.esc(title)}</strong><ul>${entries.map(entry => `<li><i style="--swatch:${entry.color}"></i>${P.esc(entry.label)}</li>`).join('')}</ul><p>${P.esc(note)}</p>`;
    },

    setConnection(online) {
        this.root.querySelector('#eu-connection').hidden = online || this._lobbyVisible;
        if (!online && !this._lobbyVisible) {
            Object.values(this._actions).forEach(button => { button.disabled = true; });
            this.root.querySelectorAll('[data-card-keep], [data-card-discard], [data-event-pick]').forEach(button => { button.disabled = true; });
            this._handKey = ''; this._eventsKey = ''; this.closeDialog();
        }
    },
    setRealm(meta) {
        if (!meta) return;
        this._els.swatch.innerHTML = EUPresentation.shield(meta.id); this._els.realm.textContent = meta.name;
    },
    setYear(year) { this._els.turnYear.textContent = String(year); },
    setStats(stats) {
        for (const el of this.root.querySelectorAll('[data-s]')) {
            const value = stats[el.dataset.s]; const next = String(value == null ? '—' : value);
            if (el.textContent !== next) { el.textContent = next; el.classList.remove('changed'); void el.offsetWidth; el.classList.add('changed'); }
        }
    },
    setTab(tab) {
        this._tab = tab;
        this.root.classList.add('drawer-open');
        this.root.querySelector('#eu-drawer-toggle').setAttribute('aria-expanded', 'true');
        for (const key of ['events','missions','diplo','info','log']) {
            this.root.querySelector('#eu-' + key).hidden = tab !== key;
            this.root.querySelector('[data-tab="' + key + '"]').setAttribute('aria-selected', String(tab === key));
        }
    },

    setEvents(cards, available) {
        const list = Array.isArray(cards) ? cards : []; this._events = list; this._eventAvailable = available;
        this.root.querySelector('[data-event-count]').textContent = String(list.length);
        this.root.querySelector('[data-events-note]').textContent = available ? 'Выберите одно событие' : 'В фазе действий';
        const key = JSON.stringify([list, available]); if (key === this._eventsKey) return; this._eventsKey = key;
        const P = EUPresentation;
        this._els.eventCards.innerHTML = list.map((card, i) => {
            const art = card.faceUp && P.art(card);
            if (card.options && card.options.length && !this._eventChoices[card.id]) this._eventChoices[card.id] = card.options[0].key || card.options[0].choice;
            return `<article class="event-card ${card.faceUp ? '' : 'face-down'}"><button class="event-open" data-event-open="${P.esc(card.id)}" ${card.faceUp ? '' : 'disabled'}>
                <span class="event-art ${art ? '' : 'engraved'}" ${art ? `style="background-image:url('${art}')"` : ''}>${art ? '' : P.icon('crown')}<i>${String(i + 1).padStart(2,'0')}</i></span>
                <span class="event-caption"><small>${card.faceUp ? 'СОБЫТИЕ ЭПОХИ' : 'ЗАКРЫТОЕ СОБЫТИЕ'}</small><strong>${P.esc(card.faceUp ? P.title(card.title || card.id) : 'История ещё не открыта')}</strong><span>${card.faceUp ? available ? 'Выбрать решение' : 'Осмотреть карту' : 'Будет раскрыто по правилам'} ${P.icon('arrow')}</span></span></button></article>`;
        }).join('') || '<div class="empty-inspector">' + P.icon('book') + '<p>События появятся с началом раунда.</p></div>';
    },

    onContent(fn) { this._onContent = fn; },
    setContent(view) {
        const key = JSON.stringify([view.missions, view.eventResolution, view.displayActions, view.trade, view.peace, view.diplo]);
        if (key === this._contentKey) return;
        this._contentKey = key;
        const decisionKey = view.eventResolution?.decision ? view.eventResolution.id + ':' + view.eventResolution.decision.token
            : view.eventResolution?.canWithdraw ? view.eventResolution.id + ':offer' : '';
        const newDecision = decisionKey && decisionKey !== this._decisionKey; this._decisionKey = decisionKey;
        const event = this.root.querySelector('[data-content-event]');
        const missions = this.root.querySelector('#eu-missions');
        event.innerHTML = EUContentUI.battles(view) + EUContentUI.event(view) + EUContentUI.trade(view) + EUContentUI.peace(view);
        missions.innerHTML = EUContentUI.missions(view);
        const diplomacy = this.root.querySelector('#eu-diplo');
        diplomacy.innerHTML = EUContentUI.diplomacy(view);
        const send = command => { if (this._onContent) this._onContent(command); };
        EUContentUI.bind(event, send); EUContentUI.bind(missions, send); EUContentUI.bind(diplomacy, send);
        if (view.eventResolution?.decision || view.eventResolution?.canWithdraw || view.trade?.pending?.length) this.setTab('events');
        // A Peace button may have been far down this drawer. A new private
        // decision starts at its heading, not at the previous button's scroll.
        if (newDecision) this.root.querySelector('#eu-events').scrollTop = 0;
    },

    setHand(cards) {
        const list = Array.isArray(cards) ? cards : []; this._hand = list;
        this.root.querySelector('[data-hand-count]').textContent = String(list.length);
        const unpaid = list.filter(c => !c.paid).length;
        this.root.querySelector('[data-hand-note]').textContent = unpaid ? `${unpaid} неоплаченных` : list.length ? 'Нажмите на карту, чтобы прочитать' : 'Три колоды действий';
        this.root.classList.toggle('has-hand', list.length > 0);
        const key = JSON.stringify([list, this._keepCost, this._view && this._view.turn && this._view.turn.phase]);
        if (key === this._handKey) return; this._handKey = key;
        const P = EUPresentation;
        const cleanup = this._view && this._view.turn?.phase === 'cleanup';
        if (!list.length) {
            this._els.handCards.innerHTML = `<div class="empty-hand"><div class="deck-stack" aria-hidden="true">${['ADM','DIP','MIL'].map(deck => `<div class="deck-back" style="--deck:${P.decks[deck][2]}">${P.icon(P.decks[deck][1])}<small>${deck}</small></div>`).join('')}</div><div><strong>Совет ждёт ваших решений</strong><span>Карты управления, дипломатии<br>и военного дела.</span></div></div>`;
            return;
        }
        this._els.handCards.innerHTML = list.map((card, i) => {
            const art = P.art(card), deck = P.decks[card.deck] || ['Карта', 'cards', '#7b7764'];
            const price = card.price || {};
            const power = price.power && (price.power.adm || price.power.dip || price.power.mil) || 0;
            const subtitle = card.character && card.character.name || (card.type === 'Display Card' ? 'Постоянное действие' : 'Действие');
            return `<article class="hand-card" style="--deck:${deck[2]};--card-index:${i}">
                <button class="card-face" data-card-open="${P.esc(card.instance)}" aria-label="Осмотреть: ${P.esc(P.title(card.title || card.id))}">
                    <span class="card-band">${P.icon(deck[1])}<small>${deck[0]}</small><b title="Стоимость власти">${power || '—'}</b></span>
                    <span class="card-art ${art ? '' : 'engraved'}" ${art ? `style="background-image:url('${art}')"` : ''}>${art ? '' : P.icon(deck[1])}</span>
                    <strong class="card-name">${P.esc(P.title(card.title || card.id))}</strong><small class="card-character">${P.esc(subtitle)}</small>
                </button>
                <div class="hand-card-actions">${!card.paid ? `<button data-card-keep="true" data-instance="${P.esc(card.instance)}" ${this._view && this._view.turn.phase !== 'draw' ? 'disabled' : ''}>Оставить <b>${this._keepCost}</b>${P.icon('coin')}</button><button data-card-keep="false" data-instance="${P.esc(card.instance)}" title="Сбросить карту" aria-label="Сбросить: ${P.esc(P.title(card.title))}">${P.icon('close')}</button>` : cleanup ? `<button data-card-discard="${P.esc(card.instance)}">Сбросить карту</button>` : `<span>${P.icon('check')} В вашей руке</span>`}</div>
            </article>`;
        }).join('');
    },
    _toggleHand() {
        this._handOpen = !this._handOpen; this._els.hand.classList.toggle('collapsed', !this._handOpen);
        this.root.querySelector('[data-hand-toggle]').setAttribute('aria-expanded', String(this._handOpen));
    },

    openRetreat(battle) {
        if (!battle.retreatOptions?.length) return this.toast('Нет допустимого направления отступления');
        const P = EUPresentation;
        this._lastFocus = document.activeElement; this._dialogCard = null;
        this._els.dialogBody.innerHTML = `<div class="help-content"><h2 id="eu-dialog-title">Отступление · ${P.esc(battle.where)}</h2>
            <p>Выберите направление. Один отряд будет потерян.</p>
            <form data-battle-retreat><label>Куда<select name="to" required>${battle.retreatOptions.map(to => `<option value="${P.esc(to)}">${P.esc(to)}</option>`).join('')}</select></label>
            <button type="submit" class="primary">Отступить</button></form></div>`;
        this._els.dialogBody.querySelector('form').addEventListener('submit', e => {
            e.preventDefault();
            if (this._onContent) this._onContent({ t: 'retreat', where: battle.where, to: e.currentTarget.querySelector('select').value });
            this.closeDialog();
        });
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    openCard(id, kind) {
        const card = (kind === 'hand' ? this._hand : this._events).find(c => (kind === 'hand' ? c.instance : c.id) === id);
        if (!card || (kind === 'event' && !card.faceUp)) return;
        const P = EUPresentation, art = P.art(card), deck = P.decks[card.deck] || ['Событие эпохи', 'book', '#9c8558'];
        this._lastFocus = document.activeElement; this._dialogCard = id; this._dialogKind = kind;
        const text = P.plain(card.text);
        const options = card.collective ? [] : card.options || [];
        const others = (this._view?.seats || []).filter(s => s.realm && s.seat !== this._view.you.seat);
        const otherPicker = card.collective && card.collective !== 'all' ? `<label>Участник события<select data-event-other>${others.map(s => `<option value="${s.seat}">${P.esc(s.name)} · ${P.esc(P.realm(s.realm))}</option>`).join('')}</select></label>` : '';
        const canKeep = this._view && this._view.turn && this._view.turn.phase === 'draw';
        const cleanup = this._view && this._view.turn?.phase === 'cleanup';
        this._els.dialogBody.innerHTML = `<div class="card-detail" style="--deck:${deck[2]}"><div class="detail-illustration ${art ? '' : 'engraved'}" ${art ? `style="background-image:url('${art}')"` : ''}>${art ? '' : P.icon(deck[1])}<span>${P.icon(deck[1])}${deck[0]}</span></div><div class="detail-copy"><span class="eyebrow">${P.esc(card.id)}</span><h2 id="eu-dialog-title">${P.esc(P.title(card.title || card.id))}</h2>${P.titles[card.title] ? `<p class="original-title">${P.esc(card.title)}</p>` : ''}<div class="rules-text">${text.split('\n').filter(Boolean).map(line => '<p>' + P.esc(line) + '</p>').join('')}${(card.options || []).map(opt => `<div class="event-option"><b>${P.esc(opt.choice || opt.key)} · ${P.esc(opt.title || '')}</b><p>${P.esc(P.plain(opt.text))}</p></div>`).join('')}${!text && !options.length ? '<p>Дополнительного текста в открытом состоянии карты нет.</p>' : ''}</div>
            ${card.character && card.character.name ? `<div class="detail-character">${P.icon('reserve')}<div><small>ПЕРСОНАЖ КАРТЫ</small><b>${P.esc(card.character.name)}</b></div></div>` : ''}
            <div class="detail-actions">${kind === 'hand' ? !card.paid ? `<button class="primary" data-card-keep="true" data-instance="${P.esc(id)}" ${canKeep ? '' : 'disabled'}>Оставить · ${this._keepCost} ${P.icon('coin')}</button><button data-card-keep="false" data-instance="${P.esc(id)}" ${canKeep ? '' : 'disabled'}>Сбросить</button>` : cleanup ? `<button data-card-discard="${P.esc(id)}">Сбросить карту</button>` : card.canPlay ? card.play ? EUContentUI.form(card.play, 'playCard', card.instance) : `<button class="primary" data-card-play="${P.esc(id)}">Сыграть карту</button>` : '<span class="muted">Карта оплачена. Сейчас её нельзя сыграть.</span>' : `${options.length ? `<label for="eu-event-choice">Ваше решение</label><select id="eu-event-choice" data-event-option="${P.esc(id)}">${options.map(opt => `<option value="${P.esc(opt.key || opt.choice)}" ${(opt.key || opt.choice) === this._eventChoices[id] ? 'selected' : ''}>${P.esc(opt.choice || opt.key)} · ${P.esc(opt.title || opt.text || '')}</option>`).join('')}</select>` : ''}${otherPicker}<button class="primary" data-event-pick="${P.esc(id)}" ${this._eventAvailable ? '' : 'disabled'}>Принять решение ${P.icon('arrow')}</button>${this._eventAvailable ? '' : '<small class="muted">Событие выбирается в ваш ход, в фазе действий.</small>'}`}</div><small class="source-note">Текст оригинальной карты. Решение проверяет игровой сервер.</small></div></div>`;
        EUContentUI.bind(this._els.dialogBody, command => { if (this._onContent) this._onContent(command); });
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    closeDialog() { if (this._els.dialog.open) this._els.dialog.close(); },
    showHelp() {
        this._lastFocus = document.activeElement; this._dialogCard = null;
        this._els.dialogBody.innerHTML = `<div class="help-content"><span class="eyebrow">КАК УПРАВЛЯТЬ</span><h2 id="eu-dialog-title">Ваш стол. Ваш ход.</h2><dl><dt>Левая кнопка мыши</dt><dd>Переместить карту. Клик по земле выбирает область, по городскому жетону — отдельный город.</dd><dt>Области и города</dt><dd>Линии разделяют только области. Город — круглый жетон с цветом владельца; столичные названия подчёркнуты. Надписи областей — прописными. Маленькие горы отмечают горные границы.</dd><dt>Слои карты</dt><dd>«Религия» показывает текущую веру областей. «СРИ» — печатную границу империи, курфюршеские земли и жетоны «Вне СРИ». Легенда появляется под шкалой фаз.</dd><dt>Правая кнопка мыши</dt><dd>Повернуть поле. «Обзор» возвращает север наверх.</dd><dt>Колесо / жест двумя пальцами</dt><dd>Приблизить или отдалить карту.</dd><dt>Клавиша M</dt><dd>Марш: выберите своё войско, затем подсвеченную область.</dd><dt>Клавиша H / клавиша /</dt><dd>Свернуть руку / найти провинцию.</dd><dt>Карты и события</dt><dd>Нажмите на карту, чтобы прочитать полный текст. Неоплаченные карты нужно оставить за дукаты или сбросить.</dd><dt>Завершить ход / Пас</dt><dd>Завершить ход — передать очередь. Пас — закончить участие в фазе действий этого раунда.</dd><dt>Escape</dt><dd>Закрыть карту, отменить марш или снять выбор.</dd></dl><button class="primary" data-dialog-close>К карте ${EUPresentation.icon('arrow')}</button></div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },

    showInfo(title, rows, tags, meta = {}) {
        const P = EUPresentation;
        this._els.info.innerHTML = `<div class="province-heading"><span class="eyebrow">${meta.area ? 'ГОРОД · ' + P.esc(meta.area) : 'НА КАРТЕ'}</span><h3>${P.esc(P.city(title))}</h3>${P.city(title) !== title ? `<small>${P.esc(title)}</small>` : ''}</div>
            ${meta.owner ? `<div class="province-owner">${P.shield(meta.owner)}<span><small>ПОД ВЛАСТЬЮ</small><b>${P.esc(P.realm(meta.owner))}</b></span></div>` : ''}
            <dl class="province-facts">${rows.map(([k,v]) => `<div><dt>${P.esc(k)}</dt><dd>${P.esc(v)}</dd></div>`).join('')}</dl>
            <div class="province-tags">${(tags || []).map(t => `<span>${P.icon('flag')}${P.esc(t)}</span>`).join('')}</div>
            <p class="inspector-note">Доступные приказы — на панели внизу.</p>`;
        // A server refresh must not yank the player away from the event/journal tab.
        if (meta.open !== false) this.setTab('info');
    },
    showArea(name, cities, armies, meta = {}) {
        const P = EUPresentation;
        this._els.info.innerHTML = `<div class="province-heading"><span class="eyebrow">ОБЛАСТЬ · ${cities.length} ГОРОДА</span><h3 class="area-title">${P.esc(name)}</h3></div>
            <p class="inspector-note">Единая область для перемещения войск. Выберите конкретный город ниже или его круглый жетон на карте.</p>
            <dl class="province-facts"><div><dt>Религия области</dt><dd>${P.esc(P.religion(meta.faith).label)}</dd></div><div><dt>СРИ</dt><dd>${P.esc(P.hreDescription(meta.hre, meta.hreLeft))}</dd></div></dl>
            ${meta.offLimits ? '<p class="area-closed">Вне игры по выбранному сценарию</p>' : ''}
            <div class="area-city-list">${cities.map(p => `<button data-province-go="${P.esc(p.name)}">${P.shield(p.owner)}<span><b class="${p.capital ? 'is-capital' : ''}">${P.esc(P.city(p.name))}</b><small>${P.esc(P.realm(p.owner))}${p.size ? ' · крупный город' : ''}${p.hre ? meta.hreLeft ? ' · вне СРИ' : ' · СРИ' : ''}</small></span>${P.icon('arrow')}</button>`).join('')}</div>
            <div class="province-tags">${armies.map(a => `<span>${P.icon('flag')}${P.esc(P.realm(a.realm))} · сила ${P.esc(a.strength)}</span>`).join('')}</div>
            <p class="inspector-note">Герб и цвет городского жетона показывают владельца. Заливка земель зависит от выбранного слоя карты.</p>`;
        if (meta.open !== false) this.setTab('info');
    },
    hideInfo() { this.setTab('events'); },
    showHover(province, position, row) {
        const el = this._els.hover;
        if (!province || !position || this._lobbyVisible || this._els.dialog.open) { el.hidden = true; return; }
        const P = EUPresentation;
        el.innerHTML = province.kind === 'area'
            ? `<small>ОБЛАСТЬ</small><b>${P.esc(province.name)}</b><span>${province.cities.length} города${province.offLimits ? ' · вне игры по сценарию' : ' · нажмите, чтобы увидеть города'}</span>`
            : `<small>ГОРОД${province.capital ? ' · СТОЛИЦА' : ''}</small><b>${P.esc(P.city(province.name))}</b><span>${P.esc(P.realm(row ? P.owner(row) : province.owner))} · ${P.esc(province.area)}</span>`;
        if (province.layer === 'religion') el.innerHTML += `<span>${P.esc(P.religion(province.religion).label)}</span>`;
        if (province.layer === 'hre') el.innerHTML += `<span>${P.esc(P.hreDescription(province.kind === 'area' ? province.hre : province.hre ? 'inside' : 'outside', province.hreLeft))}</span>`;
        el.hidden = false;
        const x = Math.min(window.innerWidth - 270, Math.max(8, position.x + 18));
        const y = Math.min(window.innerHeight - 130, Math.max(80, position.y + 18));
        el.style.transform = `translate(${x}px,${y}px)`;
    },

    setControls({ canAct = false, phase = '', isHost = false, canDraw = false, canCollect = false, canPass = false, canFight = false, canRetreat = false, canSiege = false, canMove = false, canBuild = false, canBot = false, incomeCollected = false }) {
        const set = (key, visible, enabled = visible) => { const b = this._actions[key]; if (b) { b.hidden = !visible; b.disabled = !enabled; } };
        const unpaid = this._hand.some(card => !card.paid);
        set('draw', phase === 'draw' && !this._drawTaken, canDraw);
        set('collect', phase === 'income' && !incomeCollected, canCollect);
        set('bot', canBot);
        set('end', canAct && phase === 'action'); set('pass', canAct && phase === 'action', canPass);
        set('move', canMove); set('build', canBuild); set('siege', canSiege); set('fight', canFight); set('retreat', canRetreat);
        const allPassed = this._view && this._view.action && (this._view.action.passed || []).length === (this._view.seats || []).filter(s => s.realm).length;
        set('phase', isHost && (['draw','peace','income','cleanup'].includes(phase) || phase === 'action' && allPassed),
            isHost && (phase !== 'draw' || this._drawTaken && !unpaid) && (phase !== 'income' || incomeCollected) && (phase !== 'peace' || !!this._view?.peace?.canStep));
        const next = { draw: 'К действиям', action: 'К миру', peace: 'К доходу', income: 'К завершению раунда', cleanup: 'Новый раунд' };
        this._actions.phase.innerHTML = (phase === 'peace' ? this._view?.peace?.stepLabel || 'Шаг мира' : next[phase] || 'Следующая фаза') + EUPresentation.icon('arrow');
        this._actions.phase.classList.toggle('primary', !this._actions.phase.disabled && !canCollect);
        this._actions.phase.title = phase === 'draw' && unpaid ? 'Сначала оплатите или сбросьте новые карты' : 'Переход для всей партии';
        const title = { draw: unpaid ? 'Решите, какие карты оставить' : this._drawTaken ? 'Совет собран' : 'Соберите свой совет', action: this._view?.eventResolution?.decision ? 'Ожидается ваше решение' : canAct ? 'Время действовать' : 'Ход другой державы', peace: 'Переговоры о мире', income: incomeCollected ? 'Казна пополнена' : 'Доход державы', cleanup: 'Завершение раунда' };
        const note = { draw: unpaid ? `За каждую оставленную карту — ${this._keepCost} дуката.` : this._drawTaken ? 'Можно перейти к фазе действий.' : 'Возьмите карты управления, дипломатии и военного дела.', action: this._view?.eventResolution?.decision ? 'Выберите продолжение в панели «События».' : canAct ? canPass ? 'Отдайте приказ, завершите ход или спасуйте.' : 'Выберите событие раунда. Приказы доступны на карте.' : canBot ? 'Нажмите «Шаг бота»: решение примет сервер.' : 'Пока можно изучить карту и свои карты действий.', peace: this._view?.eventResolution ? 'Сначала завершите ожидающее решение о мире.' : this._view?.peace?.resolution?.why || 'Мир разрешён. Завершите оставшиеся шаги фазы.', income: 'Сумму дохода рассчитывает сервер по состоянию державы.', cleanup: 'Проверьте руку и перейдите к новому раунду.' };
        this.root.querySelector('[data-prompt-title]').textContent = title[phase] || 'Подготовка кампании';
        this.root.querySelector('[data-prompt-note]').textContent = note[phase] || 'Соединяемся с игровым сервером.';
        this.root.querySelector('[data-prompt-icon]').innerHTML = EUPresentation.icon(phase === 'draw' ? 'cards' : phase === 'income' ? 'coin' : phase === 'action' ? 'crown' : 'book');
        this.root.classList.toggle('your-turn', canAct);
        this._refreshActionDock();
    },
    _refreshActionDock() {
        this.root.querySelectorAll('.action-group').forEach(group => group.classList.toggle('empty', ![...group.querySelectorAll('button')].some(b => !b.hidden)));
    },
    setActionEnabled(action, enabled) {
        const b = this._actions[action]; if (!b) return; b.disabled = !enabled; b.hidden = !enabled; this._refreshActionDock();
    },
    setDrawTaken(done) { this._drawTaken = done; },
    setModeButton(action, on) {
        const b = this._actions[action]; if (!b) return;
        b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', String(!!on));
        if (action === 'move') b.innerHTML = EUPresentation.icon(on ? 'close' : 'flag') + '<span>' + (on ? 'Отмена марша' : 'Марш') + '</span><kbd>M</kbd>';
        this.root.classList.toggle('march-mode', action === 'move' && !!on);
        if (action === 'move' && on) {
            this.root.querySelector('[data-prompt-title]').textContent = 'Приказ о марше';
            this.root.querySelector('[data-prompt-note]').textContent = 'Выберите своё войско, затем подсвеченную область. Esc — отмена.';
        }
    },
    toast(message) {
        this._els.toast.textContent = message; this._els.toast.classList.add('show'); clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => this._els.toast.classList.remove('show'), 3500);
    },
};
if (typeof window !== 'undefined') window.EUHud = EUHud;
if (typeof module !== 'undefined') module.exports = EUHud;
