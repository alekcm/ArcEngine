// One user-facing string. EUI18n is always loaded by the game; the guard keeps the
// headless tests (which load EUHud alone) working.
function t(key, vars) {
    if (typeof EUI18n === 'undefined' || !EUI18n || typeof EUI18n.t !== 'function') return key;
    return EUI18n.t(key, vars);
}

// Label of a map layer in the active language; EUPresentation keeps the Russian
// wording as the fallback for a layer the dictionary does not know yet.
function mapLayerLabel(id) {
    const key = 'layer.' + id;
    const text = t(key);
    if (text !== key) return text;
    const P = typeof EUPresentation !== 'undefined' ? EUPresentation : null;
    return P && P.mapLayers && P.mapLayers[id] ? P.mapLayers[id] : id;
}

// EUHud.js — the table's presentation layer. Compact chrome, physical cards,
// contextual inspection and a single next-step prompt. All values come from EUView.
/** @satisfies {Record<string, any>} */
const EUHud = {
    /** Orders given to a selected piece (army march, fleet voyage, siege): they
     *  live on the piece's own panel and the M/N keys, not in the bottom dock,
     *  so the dock holds only realm-wide and phase actions. */
    CONTEXT_ONLY_ACTIONS: new Set(['move', 'naval', 'siege']),
    root: null, _els: {}, _actions: {}, _toastTimer: 0,
    _onAct: null, _onLobby: null, _onCard: null, _onEvent: null, _onViewAction: null,
    _lobbyVisible: true, _view: null, _hand: [], _events: [], _eventChoices: {},
    _handKey: '', _eventsKey: '', _tab: 'events', _drawTaken: false, _keepCost: 0,
    _dialogCard: null, _dialogKind: null, _lastFocus: null, _realmChoice: 'england',
    _eventAvailable: false, _handOpen: true, _decisionKey: '',
    _scenarioChoice: null, _scenarioFilter: 'all', _scenarioListKey: '', _scenarioLocked: false,
    _lobbyView: null, _lobbyConnected: false, _lobbyBusy: false,
    _missionPending: null, _missionKey: '', _setupKey: '', _renderedScenario: 'S2-01|',
    _mapLayer: 'political', _layerMap: null, _layerLegendKey: '',
    _lastControls: null, _targetMode: null, _targetAreas: new Set(), _navalTargets: new Set(),
    _forcesKey: '', _realmKey: '', _guideKey: '', _autoBot: false,
    _tipDelayMs: 500, _tipHoverTimer: 0, _tipCloseTimer: 0, _tipHoverTarget: null,
    _tipAnchor: null, _tipPinned: false, _tipHistory: [], _tipCurrent: null,
    _returnCard: null, _returnTimer: 0, _botFeedItems: [],

    init() {
        if (this.root) return;
        const P = EUPresentation, icon = name => P.icon(name), esc = value => P.esc(value);
        const campaign = EU_DATA.scenarios.scenarios.find(s => s.id === 'S2-01');
        const L = (key, vars) => t(key, vars);
        const hud = document.createElement('div'); hud.id = 'eu-hud'; hud.className = 'in-lobby';
        hud.innerHTML = `
            <header id="eu-top">
                <button id="eu-realm" data-realm-self data-i18n-title="realm.dossier" title="${esc(L('realm.dossier'))}">
                    <span data-swatch>${P.shield('england')}</span><span><small data-i18n="hud.realmLabel">${esc(L('hud.realmLabel'))}</small><strong data-realm>Англия</strong><em class="top-ruler" data-realm-ruler></em></span>
                </button>
                <button type="button" class="plan-button" data-plan-open hidden title="Личная заготовка следующего хода">Заготовленный ход</button>
                <div id="eu-date"><strong data-turn-year>1444</strong><span><small data-turn-age>ЭПОХА I</small><b data-turn-round>Раунд 1</b></span></div>
                <div id="eu-stats" aria-label="${esc(L('hud.stats'))}" data-i18n-aria="hud.stats">
                    ${[['ducats','coin','stat.ducats','stat.ducatsTip','ducats','treasury'],['army','swords','stat.army','stat.armyTip','army','reserve'],['stability','balance','stat.stability','stat.stabilityTip','stability','stability']].map(([key, glyph, label, tip, term, card]) => `<button type="button" class="stat stat-btn" data-term="${term}" data-realm-open="${card}" data-i18n-title="${label}" title="${esc(L(label))}">${icon(glyph)}<span><b><span data-s="${key}">—</span>${key === 'ducats' ? `<span class="income-indicator" data-income-indicator tabindex="0" aria-label="${esc(L('income.preview'))}"><span class="income-value" data-income-total>—</span><span class="income-tooltip" data-income-detail></span></span>` : ''}</b><small data-i18n="${label}">${esc(L(label))}</small></span></button>`).join('')}
                </div>
                <div id="eu-powers" class="power-pills">
                    ${[['adm','crown','stat.adm','stat.admTip','#4e745d'],['dip','quill','stat.dip','stat.dipTip','#4b7187'],['mil','swords','stat.mil','stat.milTip','#995c51']].map(([key, glyph, label, tip, color], i) => `${i ? '<i class="power-sep">|</i>' : ''}<span class="power-pill" data-term="${key}" style="--mp:${color}" >${icon(glyph)}<span><b><span data-s="${key}">—</span><span class="income-indicator" data-power-indicator="${key}" tabindex="0" aria-label="${esc(L('income.powerPreview'))}"><span class="income-value" data-power-income="${key}">—</span><span class="income-tooltip" data-power-detail="${key}"></span></span></b><small data-i18n="${label}">${esc(L(label))}</small></span></span>`).join('')}
                </div>
                <nav id="eu-realm-tools" aria-label="${esc(L('hud.realmTools'))}" data-i18n-aria="hud.realmTools" hidden>
                    ${[['ideas','book','realm.ideas','act.ideas','I']].map(([id, glyph, label, term, key]) => `<button type="button" data-realm-open="${id}" data-term="${term}" data-i18n-title="${label}" title="${esc(L(label))}">${icon(glyph)}<span><b data-realm-tool="${id}">—</b><small data-i18n="${label}">${esc(L(label))}</small></span>${key ? `<kbd>${key}</kbd>` : ''}<i class="tab-ready-dot" data-realm-tool-dot="${id}" hidden></i></button>`).join('')}
                    <button type="button" data-open-tab="missions" data-term="mission" data-i18n-title="hud.tabs.missions" title="${esc(L('hud.tabs.missions'))}">${icon('flag')}<span><b data-realm-tool="missions"></b><small data-i18n="hud.tabs.missions">${esc(L('hud.tabs.missions'))}</small></span><i class="tab-ready-dot" data-realm-tool-dot="missions" hidden></i></button>
                    <button type="button" data-realm-open="religion" data-term="stateReligion" data-i18n-title="realm.religion" title="${esc(L('realm.religion'))}">${icon('shield')}<span><b data-realm-tool="religion"></b><small data-i18n="realm.religion">${esc(L('realm.religion'))}</small></span></button>
                    <button type="button" data-realm-open="court" data-i18n-title="realm.court" title="${esc(L('realm.court'))}">${icon('crown')}<span><b data-realm-tool="court"></b><small data-i18n="realm.court">${esc(L('realm.court'))}</small></span></button>
                    <button type="button" data-realm-open="milestones" data-term="milestone" data-i18n-title="realm.milestones" title="${esc(L('realm.milestones'))}">${icon('laurel')}<span><small data-i18n="realm.milestones">${esc(L('realm.milestones'))}</small></span></button>
                </nav>
                <div class="top-right-group">
                <button type="button" class="save-game-button" data-view-act="save-game" hidden>Сохранить</button>
                <button class="icon-button top-undo" data-view-act="undo" data-i18n-title="hud.undoTitle" title="${esc(L('hud.undoTitle'))}" aria-label="${esc(L('hud.undo'))}" hidden>${icon('undo')}</button>
                <button class="icon-button" data-view-act="help" data-i18n-title="hud.help" data-i18n-aria="hud.helpAria" title="${esc(L('hud.help'))}" aria-label="${esc(L('hud.helpAria'))}">${icon('help')}</button>
                <div class="lang-switch" role="group" aria-label="${esc(L('hud.language'))}" data-i18n-aria="hud.language">
                    <button data-lang="ru" aria-pressed="true">RU</button>
                    <button data-lang="en" aria-pressed="false">EN</button>
                </div>
                </div>
            </header>
            <button id="eu-fullscreen" class="icon-button" data-fullscreen data-i18n-title="hud.fullscreen" data-i18n-aria="hud.fullscreen" title="${esc(L('hud.fullscreen'))}" aria-label="${esc(L('hud.fullscreen'))}" aria-pressed="false"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button>
            <nav id="eu-turn" aria-label="${esc(L('hud.phaseAria'))}" data-i18n-aria="hud.phaseAria"><div class="phase-track" data-phase-track>
                ${[['draw','I','phase.draw','phase.drawTip','act.draw'],['action','II','phase.action','phase.actionTip','event'],['peace','III','phase.peace','phase.peaceTip','act.peace'],['income','IV','phase.income','phase.incomeTip','act.collect'],['cleanup','V','phase.cleanup','phase.cleanupTip','act.phase']].map(([key, num, label, tip, term]) => `<span data-phase="${key}" data-term="${term}" data-i18n-title="${tip}" title="${esc(L(tip))}"><i>${num}</i><b data-i18n="${label}">${esc(L(label))}</b></span>`).join('')}
            </div><div data-server-update role="status" hidden></div></nav>
            <div id="eu-guide-banner" role="status" aria-live="polite" hidden></div>
            <aside id="eu-left">
                <div class="left-block">
                    <div class="section-heading"><span data-i18n="hud.seats">${esc(L('hud.seats'))}</span><small data-seats-count></small></div>
                    <div id="eu-roster" data-roster></div>
                </div>
                <div class="left-block left-search-wrap">
                    <div class="atlas-search">${icon('search')}<input data-search data-i18n-placeholder="hud.searchAll" placeholder="${esc(L('hud.searchAll'))}" aria-label="${esc(L('hud.searchAria'))}" autocomplete="off"><kbd data-i18n="hud.searchKbd">/</kbd></div>
                    <div data-search-results class="search-results" hidden></div>
                </div>
                <div class="left-block" id="eu-forces-wrap">
                    <div class="section-heading"><span data-i18n="hud.forces">${esc(L('hud.forces'))}</span><small data-forces-count>0</small></div>
                    <div id="eu-forces" data-forces></div>
                </div>
                <div id="eu-objective"><span class="eyebrow" data-i18n="hud.guideLabel">${esc(L('hud.guideLabel'))}</span><div class="guide-steps" data-guide-steps></div><p data-objective hidden></p></div>
            </aside>
            <button id="eu-drawer-toggle" data-drawer-toggle aria-controls="eu-drawer" aria-expanded="false">${icon('book')}<span data-i18n="hud.drawer">${esc(L('hud.drawer'))}</span><b data-event-count>0</b><i class="tab-alert-dot" data-drawer-alert hidden></i>${icon('chevron')}</button>
            <aside id="eu-drawer" aria-label="Сведения партии">
                <div class="drawer-tabs" role="tablist" aria-label="Сведения партии">
                    <button role="tab" id="eu-tab-events" data-tab="events" aria-controls="eu-events" aria-selected="true"><span data-i18n="hud.tabs.events">${esc(L('hud.tabs.events'))}</span><b data-event-count>0</b><i class="tab-alert-dot" data-event-alert hidden></i></button>
                    <button role="tab" id="eu-tab-info" data-tab="info" aria-controls="eu-info" aria-selected="false"><span data-i18n="hud.tabs.info">${esc(L('hud.tabs.info'))}</span></button>
                    <button role="tab" id="eu-tab-log" data-tab="log" aria-controls="eu-log" aria-selected="false" data-i18n-title="hud.tabs.log" title="${esc(L('hud.tabs.log'))}" aria-label="${esc(L('hud.tabs.log'))}">${icon('book')}</button>
                </div>
                <div id="eu-events" class="drawer-content" role="tabpanel" aria-labelledby="eu-tab-events"><div class="section-heading"><span data-i18n="hud.eventsHeading">${esc(L('hud.eventsHeading'))}</span><small data-events-note data-i18n="hud.eventsNote">${esc(L('hud.eventsNote'))}</small></div><div data-content-event></div><div data-event-cards></div><div data-events-waiting hidden></div></div>
                <div id="eu-info" class="drawer-content" role="tabpanel" aria-labelledby="eu-tab-info" hidden><div class="empty-inspector">${icon('compass')}<h3 data-i18n="hud.infoEmptyTitle">${esc(L('hud.infoEmptyTitle'))}</h3><p data-i18n="hud.infoEmptyNote">${esc(L('hud.infoEmptyNote'))}</p></div></div>
                <div id="eu-log" class="drawer-content" role="tabpanel" aria-labelledby="eu-tab-log" hidden><div class="section-heading"><span data-i18n="hud.logHeading">${esc(L('hud.logHeading'))}</span></div><small>Последние 400 записей партии</small><ol data-log></ol></div>
            </aside>
            <!-- Realm cards are rendered here as the data source for the top-bar dialogs; not a drawer section. -->
            <div id="eu-realm-panel" hidden></div>
            <div id="eu-view-tools" aria-label="Управление картой">
                <div class="map-modes" role="group" aria-label="${esc(L('layer.legendAria'))}">${Object.entries(P.mapLayers).map(([id], idx) => {
                    const title = (id === 'hre' ? L('layer.hreTitle') : mapLayerLabel(id)) + ` (${idx + 1})`;
                    return `<button data-layer="${id}" aria-pressed="${id === 'political'}" title="${esc(title)}">${esc(mapLayerLabel(id))}</button>`;
                }).join('')}</div>
            </div>
            <section id="eu-layer-legend" aria-label="Легенда слоя карты" aria-live="polite" hidden></section>
            <section id="eu-hand" aria-label="Карты в руке">
                <button class="hand-heading" data-hand-toggle aria-expanded="true" data-i18n-title="hand.collapseTip" title="${esc(L('hand.collapseTip'))}">${icon('cards')}<span data-i18n="hud.hand">${esc(L('hud.hand'))}</span><b data-hand-count>0</b><small data-hand-note></small><kbd>H</kbd>${icon('chevron')}</button>
                <div data-hand-cards></div>
            </section>
            <footer id="eu-actions">
                <div class="turn-prompt"><span class="prompt-emblem" data-prompt-icon>${icon('cards')}</span><div><small data-turn-active data-i18n="hud.prompt">${esc(L('hud.prompt'))}</small><strong data-prompt-title data-i18n="hud.promptDraw">${esc(L('hud.promptDraw'))}</strong><span data-prompt-note data-i18n="hud.promptNote">${esc(L('hud.promptNote'))}</span></div></div>
                <div class="draw-selector" data-draw-selector hidden></div>
                <div class="action-group army-actions">
                    ${[
                        ['move', 'act.move', `<button data-act="move">${icon('flag')}<span data-i18n="action.move">${esc(L('action.move'))}</span><kbd>M</kbd></button>`],
                        ['naval', 'act.naval', `<button data-act="naval">${icon('ship')}<span data-i18n="action.naval">${esc(L('action.naval'))}</span><kbd>N</kbd></button>`],
                        ['siege', 'act.siege', `<button data-act="siege">${icon('castle')}<span data-i18n="action.siege">${esc(L('action.siege'))}</span></button>`],
                        ['trade', 'act.trade', `<button data-act="trade">${icon('coin')}<span data-i18n="action.trade">${esc(L('action.trade'))}</span><kbd>T</kbd></button>`],
                        ['explore', 'act.explore', `<button data-act="explore">${icon('compass')}<span data-i18n="action.explore">${esc(L('action.explore'))}</span></button>`],
                        ['colonize', 'act.colonize', `<button data-act="colonize"><span data-i18n="action.colonize">${esc(L('action.colonize'))}</span><span class="colonist-pool"><span class="visually-hidden" data-i18n="stat.colonists">${esc(L('stat.colonists'))}</span>${icon('colonist')}<b data-colonist-count>0</b></span></button>`],
                        ['catalog', 'act.catalog', `<button data-act="catalog" class="catalog-btn">${icon('list')}<span data-i18n="action.catalog">${esc(L('action.catalog'))}</span><kbd>A</kbd></button>`],
                        ['fight', 'act.fight', `<button data-act="fight" class="urgent-btn">${icon('swords')}<span data-i18n="action.fight">${esc(L('action.fight'))}</span></button>`],
                        ['retreat', 'act.retreat', `<button data-act="retreat" class="urgent-btn"><span data-i18n="action.retreat">${esc(L('action.retreat'))}</span></button>`],
                    ].map(([k, term, html]) => `<span class="act-wrap" data-wrap-for="${k}">${html}${P.helpBtn ? P.helpBtn(term, 'eu-help-dock') : ''}</span>`).join('')}
                </div>
                <div class="action-group phase-actions">
                    ${[
                        ['pass', 'act.pass', `<button data-act="pass" title="Завершить участие в этом раунде"><span data-i18n="action.pass">${esc(L('action.pass'))}</span></button>`],
                        ['phase', 'act.phase', `<button data-act="phase">К действиям ${icon('arrow')}</button>`],
                        ['draw', 'act.draw', `<button data-act="draw" class="primary">Взять карты ${icon('arrow')}</button>`],
                        ['collect', 'act.collect', `<button data-act="collect" class="primary">Собрать доход ${icon('arrow')}</button>`],
                        ['autobot', 'act.autobot', `<button data-view-act="autobot" class="autobot-btn" data-i18n-title="action.autobotTitle" title="${esc(L('action.autobotTitle'))}" aria-pressed="false" hidden>${icon('play')}<span data-i18n="action.autobot">${esc(L('action.autobot'))}</span></button>`, true],
                        ['bot', 'act.bot', `<button data-act="bot" class="primary">Следующий ход ${icon('arrow')}</button>`],
                    ].map(([k, term, html, hid]) => `<span class="act-wrap" data-wrap-for="${k}"${hid ? ' hidden' : ''}>${html}${P.helpBtn ? P.helpBtn(term, 'eu-help-dock') : ''}</span>`).join('')}
                </div>
            </footer>
            <div id="eu-legend"><strong class="map-key"><span data-i18n="legend.city">○ Город</span><span data-i18n="legend.area">━ Область</span><span data-i18n="legend.mountain">▲ Граница гор</span></strong><span data-i18n="legend.drag">Перетащить — перемещение</span><i>·</i><span data-i18n="legend.right">ПКМ — поворот</span><i>·</i><span data-i18n="legend.wheel">Колесо — масштаб</span></div>
            <div id="eu-hover" hidden></div>
            <div id="eu-mortality-notices" popover="manual" hidden></div>
            <div id="eu-toast" role="status" aria-live="polite"></div>
            <div id="eu-connection" hidden role="status" data-i18n="hud.connection">Связь с сервером потеряна. Переподключаемся…</div>
            <section id="eu-lobby" aria-label="Начало кампании">
                <div class="lobby-heading"><span class="brand-kicker">THE PRICE OF POWER</span><h1>Europa<br><span>Universalis</span></h1><div class="title-rule"><span></span>${icon('crown')}<span></span></div><p data-i18n-html="lobby.subtitle">${this._lobbySubtitle()}</p></div>
                <div class="realm-introduction"><div data-lobby-shield>${P.shield('england')}</div><div><span class="eyebrow" data-i18n="lobby.yourRealm">ВАША ДЕРЖАВА</span><h2 data-lobby-title>Англия</h2><p data-lobby-dynasty>Ланкастеры · Лондон</p></div></div>
                <div class="lobby-panel">
                    <div class="section-heading"><span data-i18n="lobby.newCampaign">НОВАЯ КАМПАНИЯ</span><span class="edition-label">1444</span></div>
                    <div class="scenario-label-row"><label class="field-label" for="eu-lobby-scenario" data-i18n="lobby.scenario">${esc(L('lobby.scenario'))}</label><span class="scenario-count" data-scenario-count>32 / 32</span></div>
                    <div class="scenario-filters" data-scenario-filters role="group" data-i18n-aria="scenario.filterAria" aria-label="${esc(L('scenario.filterAria'))}"></div>
                    <div id="eu-scenario-list" class="scenario-list" data-scenario-list role="group" data-i18n-aria="scenario.listAria" aria-label="${esc(L('scenario.listAria'))}"></div>
                    <button type="button" class="scenario-expand" data-scenario-expand aria-controls="eu-scenario-list" aria-expanded="false" data-i18n-aria="scenario.expand" aria-label="${esc(L('scenario.expand'))}"></button>
                    <select id="eu-lobby-scenario" class="sr-only" data-lobby-scenario aria-describedby="eu-scenario-note">${EU_DATA.scenarios.scenarios.filter(s => /^(S[1-4]-|QA-E[1-4]$)/.test(s.id)).map(s => `<option value="${s.id}" ${s.id === this._scenarioChoice ? 'selected' : ''}>${s.id} · ${esc(P.scenario(s.id, s.title))}</option>`).join('')}</select>
                    <div class="scenario-facts" id="eu-scenario-note"><b>1444–1821 <i>·</i> Эпохи I–IV <i>·</i> ${campaign.realms.length} держав</b><p>Первый ход — Османы. Стартовые владения, войска и колоды — по сценарию.</p><small>Россия и Северная Азия вне игры; торговые узлы остаются доступны.</small></div>
                    <div class="scenario-variants" id="eu-scenario-variants" hidden></div>
                    <div class="scenario-dnprs" id="eu-scenario-dnprs" hidden></div>
                    <div class="scenario-dnprs" id="eu-scenario-optional" hidden></div>
                    <button data-lobby-scenario-apply class="scenario-apply" hidden>Применить S2-01 к комнате</button>
                    <h2 data-i18n="lobby.chooseRealm">Выберите державу</h2><p class="lobby-intro" data-i18n="lobby.rosterIntro">Состав стола в порядке хода.</p>
                    <div class="realm-choices" role="group" aria-label="${esc(L('lobby.realmGroup'))}">${campaign.realms.map(id => `<button data-realm-pick="${id}" aria-pressed="${id === 'england'}">${P.shield(id)}<span>${esc(P.realm(id))}</span></button>`).join('')}</div>
                    <label class="field-label" for="eu-player-name" data-i18n="lobby.nameLabel">Ваше имя</label><input id="eu-player-name" data-lobby-name value="Игрок" maxlength="40" autocomplete="nickname" placeholder="Игрок">
                    <div class="lobby-table" data-lobby-seats></div>
                    <button data-lobby-ready class="lobby-ready" hidden>Готов</button>
                    <button data-lobby-start class="primary lobby-start"><span data-i18n="lobby.start">Начать кампанию</span> ${icon('arrow')}</button>
                    <div data-resume-lobby hidden></div>
                    <div class="lobby-save"><button type="button" data-load-game>Загрузить сохранение</button><input type="file" accept="application/json,.json" data-save-file hidden><small>Файл откроет лобби сохранённой партии. Другим игрокам отправьте ссылку на комнату, а не файл: в нём скрытые карты.</small></div>
                    <p class="solo-note" data-solo-note data-i18n="lobby.soloNote">Свободные места займут боты.</p>
                    <details class="network-options"><summary><span data-i18n="lobby.network">Сетевая партия</span> <span>+</span></summary>
                        <div class="network-row"><input data-lobby-code data-i18n-placeholder="lobby.codePlaceholder" placeholder="${esc(L('lobby.codePlaceholder'))}" aria-label="${esc(L('lobby.codeAria'))}" maxlength="8"><button data-lobby-join data-i18n="lobby.join">${esc(L('lobby.join'))}</button></div>
                        <div class="network-row"><button data-lobby-create data-i18n="lobby.create">Создать комнату</button></div>
                    </details>
                    <div class="scenario-setup-changes" id="eu-scenario-setup-changes"></div>
                    <div class="lobby-invite" data-lobby-invite hidden><label for="eu-invite-url">Ссылка для приглашения игроков</label><div><input id="eu-invite-url" data-invite-url readonly aria-label="Ссылка для приглашения игроков"><button type="button" data-invite-copy>Скопировать</button></div><small data-invite-note></small></div>
                    <div class="lobby-status" data-lobby-status><i></i><span data-i18n="lobby.waiting">Соединение с сервером…</span></div>
                </div>
                <div class="lobby-caption"><span data-i18n="lobby.briefKicker">${esc(L('lobby.briefKicker'))}</span><b>Начало эпохи открытий</b><small data-lobby-caption-small>S2-01 · Большая кампания · 6 держав</small><div class="lobby-brief" data-lobby-brief></div><button type="button" class="lobby-background-btn" data-lobby-background hidden>${esc(L('lobby.background'))}</button></div>
            </section>
            <section id="eu-trade-table" class="trade-table" tabindex="-1" hidden aria-label="Торговые карты"><div data-trade-table></div></section>
            <section id="eu-mission-pick" class="setup-stage mission-pick" hidden aria-label="${esc(L('missions.pickAria'))}">
                <div class="setup-stage-head"><span data-mission-shield></span><div><span class="eyebrow" data-i18n="missions.pickKicker">${esc(L('missions.pickKicker'))}</span><h2 data-mission-title></h2><p data-i18n="missions.pickLede">${esc(L('missions.pickLede'))}</p></div></div>
                <section class="lobby-missions" data-mission-power hidden aria-label="Дополнительная власть"></section>
                <section class="lobby-missions" data-lobby-missions hidden aria-label="Стартовые миссии"></section>
                <div class="setup-stage-actions"><button data-mission-confirm class="primary lobby-start"><span data-i18n="missions.confirm">${esc(L('missions.confirm'))}</span> ${icon('arrow')}</button></div>
            </section>
            <section id="eu-setup" class="setup-stage" hidden aria-label="${esc(L('setup.stageAria'))}">
                <div class="setup-stage-head"><span data-setup-shield></span><div><span class="eyebrow" data-i18n="setup.stageKicker">${esc(L('setup.stageKicker'))}</span><h2 data-setup-title></h2><p data-setup-lede></p></div></div>
                <section class="lobby-missions" data-lobby-setup hidden aria-label="Параметры старта"></section>
                <div class="setup-stage-actions">
                    <button data-setup-back class="setup-back">${icon('arrow')}<span data-i18n="setup.back">${esc(L('setup.back'))}</span></button>
                    <button data-setup-ready class="lobby-ready" hidden>Готов</button>
                    <button data-setup-start class="primary lobby-start" hidden><span data-i18n="lobby.start">${esc(L('lobby.start'))}</span> ${icon('arrow')}</button>
                </div>
                <p class="solo-note" data-setup-note></p>
            </section>
            <aside id="eu-plan-notice" class="plan-notice" role="status" hidden></aside>
            <aside id="eu-bot-feed" class="eu-bot-feed" aria-live="polite" hidden></aside>
            <aside id="eu-rebel-report" aria-label="Результаты броска повстанцев" aria-live="polite" hidden></aside>
            <div id="eu-decision" class="eu-decision" role="dialog" aria-modal="false" aria-label="Ваше решение" hidden></div>
            <aside id="eu-wait-bar" class="eu-wait-bar" role="status" aria-live="polite" hidden><span class="eu-wait-pulse" aria-hidden="true"></span><span data-wait-text></span></aside>
            <aside id="eu-codex-tip" class="eu-codex-tip" role="tooltip" hidden></aside>
            <div id="eu-return-card" class="eu-return-card" hidden></div>
            <button type="button" id="eu-plan-restore" data-plan-restore hidden>Показать заготовленный ход</button>
            <dialog id="eu-plan-confirm" aria-labelledby="eu-plan-confirm-title"><div data-plan-confirm-body></div></dialog>
            <dialog id="eu-reference-card" aria-labelledby="eu-reference-card-title"><button type="button" class="dialog-close icon-button" data-reference-close aria-label="Закрыть">${icon('close')}</button><div data-reference-body></div></dialog>
            <dialog id="eu-card-dialog" aria-labelledby="eu-dialog-title"><button class="dialog-close icon-button" data-dialog-close aria-label="Закрыть">${icon('close')}</button><div data-dialog-body></div></dialog>
        `;
        document.body.appendChild(hud); this.root = hud;
        const q = s => hud.querySelector(s);
        this._els = {
            swatch: q('[data-swatch]'), realm: q('[data-realm]'), turnYear: q('[data-turn-year]'),
            turnRound: q('[data-turn-round]'), turnAge: q('[data-turn-age]'), turnActive: q('[data-turn-active]'), phaseItems: hud.querySelectorAll('[data-phase]'),
            info: q('#eu-info'), hand: q('#eu-hand'), handCards: q('[data-hand-cards]'), events: q('#eu-events'), eventCards: q('[data-event-cards]'),
            realmPanel: q('#eu-realm-panel'), forces: q('[data-forces]'), guide: q('#eu-guide-banner'), guideSteps: q('[data-guide-steps]'),
            lobby: q('#eu-lobby'), lobbyStatus: q('[data-lobby-status]'), lobbySeats: q('[data-lobby-seats]'),
            lobbyScenario: q('[data-lobby-scenario]'), lobbyScenarioApply: q('[data-lobby-scenario-apply]'),
            scenarioFilters: q('[data-scenario-filters]'), scenarioList: q('[data-scenario-list]'), scenarioExpand: q('[data-scenario-expand]'), scenarioCount: q('[data-scenario-count]'),
            invite: q('[data-lobby-invite]'), inviteUrl: q('[data-invite-url]'), inviteNote: q('[data-invite-note]'), lobbySetup: q('[data-lobby-setup]'), lobbyMissions: q('[data-lobby-missions]'), lobbyRealm: document.createElement('select'), lobbyName: q('[data-lobby-name]'), lobbyCode: q('[data-lobby-code]'),
            setupStage: q('#eu-setup'), missionPick: q('#eu-mission-pick'), missionConfirm: q('[data-mission-confirm]'), setupStart: q('[data-setup-start]'), setupReady: q('[data-setup-ready]'), setupBack: q('[data-setup-back]'), lobbyBrief: q('[data-lobby-brief]'),
            lobbyStart: q('[data-lobby-start]'), lobbyReady: q('[data-lobby-ready]'), lobbyCreate: q('[data-lobby-create]'),
            toast: q('#eu-toast'), mortalityNotices: q('#eu-mortality-notices'), roster: q('[data-roster]'), search: q('[data-search]'), results: q('[data-search-results]'),
            planRestore: q('#eu-plan-restore'), planNotice: q('#eu-plan-notice'), planConfirm: q('#eu-plan-confirm'), planConfirmBody: q('[data-plan-confirm-body]'), planButton: q('[data-plan-open]'), dialog: q('#eu-card-dialog'), dialogBody: q('[data-dialog-body]'), referenceCard: q('#eu-reference-card'), referenceBody: q('[data-reference-body]'), hover: q('#eu-hover'),
            codexTip: q('#eu-codex-tip'), returnCard: q('#eu-return-card'), botFeed: q('#eu-bot-feed'),
            decision: q('#eu-decision'), waitBar: q('#eu-wait-bar'),
            realmRuler: q('[data-realm-ruler]'),
        };
        // Share the existing per-browser name with the classic lobby. Store
        // safely handles blocked storage; setting .value avoids HTML injection.
        const savedName = typeof Store !== 'undefined' ? Store.get('euName') : null;
        if (savedName && this._els.lobbyName) this._els.lobbyName.value = String(savedName).trim().slice(0, 40) || 'Игрок';
        const realms = campaign.realms.map(id => EU_DATA.realms.realms.find(r => r.id === id)).filter(Boolean);
        for (const realm of realms) {
            const option = document.createElement('option'); option.value = realm.id; option.textContent = P.realm(realm.id);
            this._els.lobbyRealm.appendChild(option);
        }
        this._els.lobbyRealm.value = 'england';
        hud.querySelectorAll('[data-act]').forEach(el => { const button = /** @type {HTMLButtonElement} */ (el); this._actions[button.dataset.act] = button; });
        if (typeof EUContentUI !== 'undefined') EUContentUI.installDisabledHints?.(hud, button => this._disabledReason(button));
        hud.addEventListener('click', event => this._click(event));
        hud.addEventListener('change', async event => {
            const input = /** @type {HTMLInputElement} */ (event.target);
            if (input?.matches?.('[data-cb-target]')) { this.openCBReference(input.value); this._els.referenceBody.querySelector('select')?.focus(); return; }
            if (!input?.matches?.('[data-save-file]')) return;
            const file = input.files?.[0]; input.value = '';
            if (!file) return;
            if (file.size > 16 * 1024 * 1024) { this.toast('Файл сохранения слишком велик.'); return; }
            try { const text = await file.text(); if (this._onLobby) this._onLobby('load-save', { text }); }
            catch { this.toast('Не удалось прочитать файл сохранения.'); }
        });
        const placeIncomeTip = event => {
            const target = event.target && event.target.closest && event.target.closest('.income-indicator');
            if (!target) return;
            const tip = target.querySelector('.income-tooltip');
            if (!tip) return;
            const rect = target.getBoundingClientRect();
            tip.style.position = 'fixed';
            tip.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 253)) + 'px';
            tip.style.top = rect.bottom + 'px';
        };
        hud.addEventListener('mouseover', placeIncomeTip);
        hud.addEventListener('focusin', placeIncomeTip);
        hud.addEventListener('mouseover', event => { this._activityPointer(event, true); this._codexOver(event); });
        hud.addEventListener('mouseout', event => { this._activityPointer(event, false); this._codexOut(event); });
        // Interacting with an open form (variant buttons, target selects,
        // relation/deal rows) re-arms that form's map-target picking after a
        // text hint disarmed it — see EUContentUI.bind.
        if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('eu-map-pick-arm', () => { this._mapPickDisarmed = false; });
        if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', () => this._positionActivityFeed());
        if (typeof ResizeObserver !== 'undefined' && this._els.guide) { this._activityResize = new ResizeObserver(() => this._positionActivityFeed()); this._activityResize.observe(this._els.guide); }
        // The 10-second countdown of a top notification only runs while the tab is
        // actually being looked at: hidden or in the background — time stands still.
        if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => {
            for (const item of this._botFeedItems || []) document.hidden ? this._pauseActivity(item.id) : this._resumeActivity(item.id);
        });
        hud.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            const tEl = /** @type {any} */ (event.target);
            const el = tEl && typeof tEl.closest === 'function' ? tEl.closest('.eu-term, .eu-maplink, .eu-tok[data-term], .activity-word') : null;
            if (el && !el.closest('button, a, input, select, textarea')) { event.preventDefault(); el.click(); }
        });
        this._els.lobbyScenario.addEventListener('change', () => this._selectScenario(this._els.lobbyScenario.value, true));
        this._els.search.addEventListener('input', () => this._search());
        if (this._els.lobbyName && typeof this._els.lobbyName.addEventListener === 'function') this._els.lobbyName.addEventListener('input', () => {
            if (typeof Store !== 'undefined') Store.set('euName', this._els.lobbyName.value.trim());
            if (this._onLobby) this._onLobby('preview', this._lobbyPreview || null);
            clearTimeout(this._nameTimer);
            this._nameTimer = setTimeout(() => { if (this._onLobby) this._onLobby('name', { name: this._els.lobbyName.value.trim() }); }, 500);
        });
        this._els.search.addEventListener('keydown', event => {
            if (event.key === 'Enter') { const result = this._els.results.querySelector('button'); if (result) result.click(); }
            if (event.key === 'Escape') { this._els.results.hidden = true; this._els.search.blur(); }
        });
        hud.addEventListener('change', event => {
            const select = /** @type {HTMLSelectElement} */ (/** @type {Element} */ (event.target).closest('[data-event-option]'));
            if (select) this._eventChoices[select.dataset.eventOption] = select.value;
        });
        this._els.referenceCard.addEventListener('close', () => this._hideCodex(true));
        this._els.referenceCard.addEventListener('click', event => { if (event.target === this._els.referenceCard) this._els.referenceCard.close(); });
        this._els.dialog.addEventListener('close', () => {
            // `close` is dispatched asynchronously: this dialog may already
            // have been reopened for a different action in the same click.
            if (this._els.dialog.open) return;
            this._hideCodex(true);
            if (this._els.dialog.classList && this._els.dialog.classList.remove) this._els.dialog.classList.remove('mission-tree-wide', 'realm-dossier-wide');
            this._missionEdges = null;
            this._dialogCard = null; this._dialogKind = null;
            if (this._onDomSync) this._onDomSync();
            if (this._lastFocus && this._lastFocus.isConnected) this._lastFocus.focus();
        });
        this._els.dialog.addEventListener('click', event => { if (event.target === this._els.dialog) this.closeDialog(); });
        for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => this._syncFullscreenButton());
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && this._els.codexTip && !this._els.codexTip.hidden) {
                event.preventDefault(); event.stopPropagation(); this._hideCodex(true); return;
            }
            if (event.key === 'Escape' && this._lobbyVisible && !this._els.dialog.open && this._els.scenarioExpand.getAttribute('aria-expanded') === 'true') {
                event.preventDefault(); this._setScenarioExpanded(false); return;
            }
            if (this._els.dialog.open || /** @type {Element} */ (event.target).closest('input,select,textarea,button,[contenteditable]')) return;
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.key === '/' && !this._lobbyVisible) { event.preventDefault(); this._els.search.focus(); }
            if (event.key === 'Escape') { this._els.results.hidden = true; if (this._onViewAction) this._onViewAction('cancel'); }
            if (this._lobbyVisible) return;
            const act = key => this._actions[key] && !this._actions[key].disabled && !this._actions[key].hidden && this._onAct && this._onAct(key);
            if (event.code === 'KeyM') act('move');
            else if (event.code === 'KeyN') act('naval');
            else if (event.code === 'KeyT') act('trade');
            else if (event.code === 'KeyA') act('catalog');
            else if (event.code === 'KeyI') { const tools = this.root.querySelector('#eu-realm-tools'); if (tools && !tools.hidden) this.openRealmCard('ideas'); }
            else if (event.code === 'KeyH') this._toggleHand();
            else if (event.code === 'KeyG') { if (this._onViewAction) this._onViewAction('world'); }
            else if (event.code === 'Home') { if (this._onViewAction) this._onViewAction('home'); }
            else if (['Digit1','Digit2','Digit3','Digit4'].includes(event.code)) {
                const layer = ['political','religion','hre','trade'][Number(event.code.slice(5)) - 1];
                if (layer && this.setMapLayer(layer) && this._onViewAction) this._onViewAction('layer', layer);
            }
        });
        this.setHand([]); this.setEvents([], false);
        this._renderScenarioFilters();
        this._renderScenarioList();
        if (typeof EUI18n !== 'undefined') EUI18n.onChange(() => this._repaintLanguage());
    },

    _click(event) {
        const target = event.target && typeof event.target.closest === 'function' ? event.target : null;
        if (!target) return;
        const hit = (sel, key) => { const el = target.closest(sel); return el && el.dataset && (key in el.dataset) ? el : null; };
        const stop = () => { if (event.stopPropagation) event.stopPropagation(); if (event.preventDefault) event.preventDefault(); };
        if (hit('[data-reference-close]', 'referenceClose')) { stop(); this._els.referenceCard?.close(); return; }
        if (hit('[data-cb-peace-go]', 'cbPeaceGo')) { stop(); this._els.referenceBody.querySelector('[data-cb-peace]').focus(); return; }
        const cb = hit('[data-cb-reference]', 'cbReference');
        if (cb) {
            stop(); const picker = cb.closest('.war-picker-row')?.querySelector('select');
            this.openCBReference(picker?.value || cb.dataset.cbReference); return;
        }
        if (hit('[data-reference-spy]', 'referenceSpy')) { stop(); this.openSpyNetworkReference(); return; }
        if (hit('[data-rebel-report-close]', 'rebelReportClose')) { this.hideRebelReport(); return; }
        if (hit('[data-tip-close]', 'tipClose')) { stop(); this._hideCodex(true); return; }
        if (hit('[data-tip-back]', 'tipBack')) { stop(); this._codexBack(); return; }
        if (hit('[data-return-open]', 'returnOpen')) {
            stop();
            const rc = this._returnCard;
            this._hideReturnCard();
            if (rc && rc.id && rc.kind) this.openCard(rc.id, rc.kind);
            return;
        }
        if (hit('[data-return-close]', 'returnClose')) { stop(); this._hideReturnCard(); return; }
        const helpBtn = hit('[data-help-term]', 'helpTerm');
        if (helpBtn) {
            stop();
            if (this._tipPinned && this._tipAnchor === helpBtn && this._els.codexTip && !this._els.codexTip.hidden) {
                this._hideCodex(true);
            } else {
                this._showCodexTerm(helpBtn.dataset.helpTerm, helpBtn, true, false);
            }
            return;
        }
        const mapEl = hit('[data-map-kind]', 'mapKind');
        if (mapEl) {
            stop();
            this._cancelCodexHover();
            this._hideCodex(true);
            // A text hint is a request to LOOK at that place: it disarms the
            // open form's map-target picking, so a follow-up city click selects
            // the city instead of answering a pending target. Only the explicit
            // «… · на карте» chips arm picking themselves.
            const isPickChip = !!(mapEl.classList && mapEl.classList.contains('variant-locate'));
            this._mapPickDisarmed = !isPickChip;
            const md = mapEl.dataset;
            if (this._els.dialog && this._els.dialog.open && this._dialogCard && this._dialogKind) {
                const titleEl = this._els.dialogBody && this._els.dialogBody.querySelector('#eu-dialog-title');
                this._returnCard = { id: this._dialogCard, kind: this._dialogKind, title: (titleEl && titleEl.textContent || '').trim() };
                this.closeDialog();
                this._showReturnCard();
            } else if (this._els.dialog && this._els.dialog.open) {
                this.closeDialog();
            }
            if (this._onViewAction) this._onViewAction('mapLink', { kind: md.mapKind, id: md.mapId, label: md.mapLabel || '', alt: md.mapAlt || '', pick: isPickChip });
            return;
        }
        const incomeAuto = hit('[data-income-auto]', 'incomeAuto');
        if (incomeAuto && this._onContent) { stop(); this._onContent({ t: 'setAutoIncome', enabled: incomeAuto.dataset.incomeAuto === 'on' }); return; }
        const termEl = hit('[data-term]', 'term');
        const inTip = !!(this._els.codexTip && termEl && typeof this._els.codexTip.contains === 'function' && this._els.codexTip.contains(termEl));
        const inInteractive = !!(termEl && typeof termEl.closest === 'function' && termEl.closest('button, a, summary') && !inTip);
        if (termEl && !inInteractive) {
            if (termEl.dataset.term === 'spyNetwork' || termEl.dataset.term === 'developmentCard') { stop(); this.openCardReference(termEl.dataset.term === 'spyNetwork' ? 'DIP-05' : 'ADM-02'); return; }
            if (event.stopPropagation) event.stopPropagation();
            this._showCodexFor(termEl, true, inTip);
            return;
        }
        if (this._tipPinned && !(this._els.codexTip && typeof this._els.codexTip.contains === 'function' && this._els.codexTip.contains(target))) this._hideCodex(true);
        const b = target.closest('button'); if (!b || b.disabled) return;
        const d = b.dataset;
        if (d.act && this._onAct) return this._onAct(d.act);
        if (d.viewAct) {
            if (d.viewAct === 'help') return this.showHelp();
            if (d.viewAct === 'tilt' || d.viewAct === 'world') { b.classList.toggle('on'); b.setAttribute('aria-pressed', String(b.classList.contains('on'))); }
            if (d.viewAct === 'home') {
                const worldButton = this.root.querySelector('[data-view-act="world"]');
                if (worldButton) { worldButton.classList.remove('on'); worldButton.setAttribute('aria-pressed', 'false'); }
            }
            if (this._onViewAction) this._onViewAction(d.viewAct);
            return;
        }
        if (d.layer) {
            if (this.setMapLayer(d.layer) && this._onViewAction) this._onViewAction('layer', d.layer);
            return;
        }
        if ('drawerToggle' in d) {
            const open = this.root.classList.toggle('drawer-open'); b.setAttribute('aria-expanded', String(open));
            return;
        }
        if (d.tab) { if (this._dialogKind === 'realm') this.closeDialog(); this.setTab(d.tab); return; }
        if (d.openTab) { this.setTab(d.openTab); return; }
        if ('fullscreen' in d) { this.toggleFullscreen(); return; }
        if (d.lang && typeof EUI18n !== 'undefined' && EUI18n.set) { EUI18n.set(d.lang); this._repaintLanguage(); return; }
        if (d.language) { this._repaintLanguage(); return; }
        // A second press on the chosen tile releases the Realm (so two people can swap).
        // A DNPR button toggles the minor faction; it never seats the player.
        if (d.realmPick && (this._dnprListNow || []).some(x => x.realm === d.realmPick)) { this._toggleDnpr(d.realmPick); return; }
        if (d.realmPick) { if (d.realmPick === this._realmChoice) this._dropRealm(); else this._chooseRealm(d.realmPick); }
        if ('scenarioExpand' in d) { this._setScenarioExpanded(b.getAttribute('aria-expanded') !== 'true'); return; }
        if (d.scenarioFilter) { this._setScenarioFilter(d.scenarioFilter); return; }
        if (d.scenarioPick) {
            this._selectScenario(d.scenarioPick, true);
            if (this._els.scenarioExpand?.getAttribute('aria-expanded') === 'true') this._setScenarioExpanded(false);
            return;
        }
        if (d.variantPick) { this._toggleVariant(d.variantPick); return; }
        if ('setupChanges' in d) { this._openSetupChanges(); return; }
        if ('optionalRulesOpen' in d) { this._openOptionalRules(); return; }
        if (d.dnprPick) { this._toggleDnpr(d.dnprPick); return; }
        if (d.orPick) { this._toggleOptionalRule(d.orPick); return; }
        if ('lobbyBackground' in d) { this._openHistoricalBackground(); return; }
        if ('resumeSeat' in d) { this._onLobby?.('resume-seat', { seat: b.getAttribute('aria-pressed') === 'true' ? null : Number(d.resumeSeat) }); return; }
        if ('resumeReady' in d) { this._onLobby?.('resume-ready', {}); return; }
        if ('loadGame' in d) {
            if (this._lobbyConnected && !this._lobbyView?.seats?.some(s => s.you && s.host)) this.toast('Загрузить сохранение может организатор.');
            else this.root.querySelector('[data-save-file]').click();
            return;
        }
        if ('inviteCopy' in d) { this.copyInvite(); return; }
        if ('lobbyCreate' in d && this._onLobby) this._onLobby('create', { name: this._els.lobbyName.value.trim() || 'Игрок', realm: this._realmChoice, scenario: this._scenarioChoice, variants: this._variantChoice || [], dnprs: this._dnprsPayload(), optionalRules: this._optionalRulesPayload() });
        if ('lobbyJoin' in d && this._onLobby) this._onLobby('join', { name: this._els.lobbyName.value.trim() || 'Игрок', code: this._els.lobbyCode.value.trim().toUpperCase() });
        if ('lobbyStart' in d && this._onLobby) this._onLobby('start', { scenario: this._scenarioChoice, realm: this._realmChoice, name: this._els.lobbyName.value.trim() || 'Игрок', variants: this._variantChoice || [], dnprs: this._dnprsPayload(), optionalRules: this._optionalRulesPayload() });
        if ('lobbyScenarioApply' in d && this._onLobby) this._onLobby('scenario', { scenario: this._scenarioChoice, realm: this._realmChoice, variants: this._variantChoice || [], dnprs: this._dnprsPayload(), optionalRules: this._optionalRulesPayload() });
        if (d.missionPick) this._chooseMission(d.missionPick);
        if (d.missionTree) { this.openMissionTree(); return; }
        if ('missionConfirm' in d && this._onLobby) { this._missionPending = { confirm: true }; this._onLobby('confirmMissions', {}); this.showLobby(this._lobbyView, this._lobbyConnected); }
        if ('provincePick' in d && this._onLobby) this._onLobby('provinces', { index: Number(d.provincePick) });
        if (d.setupPowerStep) { this._stepSetupPower(d.setupPowerStep, Number(d.setupPowerDelta)); return; }
        if ('setupPowerApply' in d && this._onLobby) this._onLobby('power', { power: { ...this._powerDraft } });
        if ('setupBack' in d) { this._setupStage = false; this.showLobby(this._lobbyView, this._lobbyConnected); return; }
        if ('setupStart' in d && this._onLobby) this._onLobby('start', { scenario: this._scenarioChoice, realm: this._realmChoice, name: this._els.lobbyName.value.trim() || 'Игрок', variants: this._variantChoice || [], dnprs: this._dnprsPayload(), optionalRules: this._optionalRulesPayload() });
        if ('setupReady' in d && this._onLobby) this._onLobby('ready', {});
        if ('lobbyReady' in d && this._onLobby) this._onLobby('ready', {});
        if ('handToggle' in d) this._toggleHand();
        if ((d.drawDeck || 'drawSkipBonus' in d || 'finishMissions' in d) && this._onCard) {
            this.root.querySelectorAll('[data-draw-deck], [data-draw-skip-bonus], [data-finish-missions]').forEach(button => { button.disabled = true; });
            this._onCard(d.drawDeck ? { drawDeck: d.drawDeck } : 'finishMissions' in d ? { finishMissions: true } : { skipBonus: true }); return;
        }
        if ('planNoticeClose' in d) { this.dismissPlanningNotice(); return; }
        if ('planNoticeHide' in d) { this.hidePlanningNotice(); return; }
        if ('planOpen' in d) { this.openPlan(); return; }
        if ('planDelete' in d) { if (this._onPlan) this._onPlan('delete'); this.closeDialog(); return; }
        if ('planMinimize' in d) { if (this._onPlan) this._onPlan('minimize'); return; }
        if ('planRestore' in d) { if (this._onPlan) this._onPlan('restore'); return; }
        if ('planConfirm' in d) { if (this._onPlan) this._onPlan('confirm'); return; }
        if ('planDecline' in d) { if (this._onPlan) this._onPlan('decline'); return; }
        if (d.displayOpen) { this.openCard(d.displayOpen, 'display'); return; }
        if (d.cardOpen) this.openCard(d.cardOpen, 'hand');
        if (d.colonizeArea != null && d.colonizeCount != null) {
            const count = Number(d.colonizeCount);
            if (Number.isInteger(count) && count >= 0 && this._onContent) this._onContent({ t: 'colonize', area: d.colonizeArea, colonists: count });
            this.closeDialog(); return;
        }
        if (d.cardRecruit) { this.openRecruit(this._view, { cardInstance: d.cardRecruit }); return; }
        if (d.cardPlay && this._onContent) { this._onContent({ t: 'playCard', instance: d.cardPlay }); if (this._els.dialog.open) this.closeDialog(); }
        if (d.cardAppoint && this._onContent) {
            this._onContent({ t: 'appoint', instance: d.cardAppoint, as: d.appointAs || undefined });
            if (this._els.dialog.open) this.closeDialog();
        }
        if (d.fireChar && this._onContent) {
            const who = d.fireChar === 'general' ? 'general' : 'advisor';
            this._onContent(who === 'general' ? { t: 'fireCharacter', who } : { t: 'fireCharacter', who, type: d.fireChar });
        }
        if (d.eventOpen) this.openCard(d.eventOpen, 'event');
        if (d.cardOpenEvent) this.openCard(d.cardOpenEvent, 'event');
        if ('openLogTab' in d) {
            this.setTab('log');
            if (/^\d+$/.test(d.logSeq || '')) this.root.querySelector(`[data-log] [data-log-seq="${d.logSeq}"]`)?.scrollIntoView({block:'center'});
        }
        if (d.activityIdea) { this.openActivityIdea(d.activityIdea); return; }
        if (d.activityCard) { this.openActivityCard(d.activityCard); return; }
        if (d.activityEvent) { this.openActivityEvent(d.activityEvent); return; }
        if (d.activityToggle) { this._activityCollapsed = !this._activityCollapsed; this._drawBotFeed(); return; }
        if (d.activityClear) { for (const item of this._botFeedItems || []) clearTimeout(item.timer); this._botFeedItems = []; this._drawBotFeed(); return; }
        if (d.activityDismiss) { this._dismissActivity(d.activityDismiss); return; }
        if (d.highlightRealm && this._onViewAction) {
            this._onViewAction('mapLink', { kind: 'realm', id: d.highlightRealm, label: EUPresentation.realm(d.highlightRealm) });
        }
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
            this._onEvent({ event: d.eventPick, option: d.eventOutcome || this._eventChoices[d.eventPick] || '',
                ...(other ? { other: Number(other.value) } : {}) }); this.closeDialog();
        }
        if (this._dialogKind === 'realm' && (d.provinceGo || d.areaGo || d.tradeGo || d.seaGo || d.forceType || d.infoAct || d.highlightRealm || d.confirmWar)) this.closeDialog();
        if (d.provinceGo && this._onViewAction) {
            this._onViewAction('province', d.provinceGo); this._els.results.hidden = true; this._els.search.value = '';
        }
        if (d.areaGo && this._onViewAction) {
            this._onViewAction('area', d.areaGo); this._els.results.hidden = true; this._els.search.value = '';
        }
        if (d.tradeGo && this._onViewAction) {
            this._onViewAction('tradeNode', d.tradeGo); this._els.results.hidden = true; this._els.search.value = '';
        }
        if (d.seaGo && this._onViewAction) {
            this._onViewAction('sea', d.seaGo); this._els.results.hidden = true; this._els.search.value = '';
        }
        if (d.rosterFocus && this._onViewAction) {
            this._cancelCodexHover(); this._hideCodex(true);
            this._onViewAction('focusRealmMap', d.rosterFocus); return;
        }
        if ('realmSelf' in d) {
            const mineRow = ((this._view && this._view.seats) || []).find(s => s.you);
            if (mineRow && this.openRealmWindow(mineRow.realm)) return;
        }
        if (d.realmDetails) {
            // The realm click opens the own-Realm «Держава» cards (three columns)
            // or the short read-only set for another Realm — never the old dossier.
            if (!this.openRealmWindow(d.realmDetails) && this._onViewAction) this._onViewAction('realmDetails', d.realmDetails);
            return;
        }
        if (d.realmGo && this._onViewAction) {
            this._onViewAction('realm', d.realmGo); this._els.results.hidden = true; this._els.search.value = '';
        }
        if (d.forceType && this._onViewAction) {
            this._onViewAction('force', { type: d.forceType, where: d.forceWhere });
        }
        if (d.infoAct && this._onViewAction) {
            this._onViewAction('infoAct', { act: d.infoAct, area: d.area || '', province: d.province || '', realm: d.realm || '', to: d.to || '', slot: d.slot === '1', npr: d.npr === '1' });
        }
        if (d.confirmWar) {
            this.openConfirmWar(d.confirmWar, d.warName || EUPresentation.realm(d.confirmWar), d.warNpr === '1');
        }
        if ('warPrGo' in d) {
            const sel = /** @type {HTMLSelectElement} */ (this.root.querySelector('[data-war-pr-select]'));
            if (sel && sel.value) this.openConfirmWar(sel.value, EUPresentation.realm(sel.value), false);
        }
        if ('warNprGo' in d) {
            const sel = /** @type {HTMLSelectElement} */ (this.root.querySelector('[data-war-npr-select]'));
            if (sel && sel.value) this.openConfirmWar(sel.value, sel.options[sel.selectedIndex]?.textContent || sel.value, true);
        }
        if ('crusadeGo' in d && this._onContent) {
            const scope = document.querySelector('dialog[open]') || this.root;
            const areaSel = scope.querySelector('[data-crusade-area]');
            const realmSel = scope.querySelector('[data-crusade-realm]');
            if (areaSel && areaSel.value) this._onContent({ t: 'papalAction', action: 'crusade', area: areaSel.value, realm: realmSel && realmSel.value ? realmSel.value : undefined });
            return;
        }
        if (d.realmCmd && this._onContent) {
            const map = {
                takeLoan: { t: 'takeLoan' },
                repayLoan: { t: 'repayLoan' },
                increaseStability: { t: 'increaseStability' },
                raiseAuthority: { t: 'raiseAuthority' },
                seatCuria: { t: 'seatCuria' },
                trade: { t: 'trade' },
                refreshManpower: { t: 'refreshManpower', count: Number(d.count || 3) },
                research: { t: 'research', idea: d.idea },
                convertArea: { t: 'convertArea', area: d.area },
                declareWar: { t: 'declareWar', realm: d.realm },
                warOnNpr: { t: 'warOnNpr', realm: d.realm },
            };
            const cmd = map[d.realmCmd];
            if (cmd) { this._onContent(cmd); if (d.closeDialog === '1' && this._els.dialog.open) this.closeDialog(); }
        }
        if (d.realmOpen) { this.openRealmCard(d.realmOpen); return; }
        if ('stateReligionOpen' in d) { this.openStateReligion(); return; }
        if (d.tradeOpen) { this.openDealWindow(d.tradeOpen); return; }
        if ('dealOpen' in d) { this.openDealWindow(); return; }
        if (d.catalogAct) {
            this.closeDialog();
            if (d.catalogAct === 'tab') this.setTab(d.target || 'events');
            else if (d.catalogAct === 'realm') this.openRealmCard(d.target || 'ideas');
            else if (d.catalogAct === 'act' && this._onAct) this._onAct(d.target);
            else if (d.catalogAct === 'pick' && this._onViewAction) this._onViewAction('pickArea', d.target);
            else if (d.catalogAct === 'layer') { if (this.setMapLayer(d.target) && this._onViewAction) this._onViewAction('layer', d.target); }
            else if (d.catalogAct === 'cmd' && this._onContent) this._onContent(d.count != null ? { t: d.target, count: Number(d.count) || 1 } : { t: d.target });
        }
    },

    _dropRealm(notify = true) {
        this._realmChoice = null; this._els.lobbyRealm.value = '';
        this.root.querySelectorAll('[data-realm-pick]').forEach(b => { if (!b.classList.contains('dnpr-pick')) b.setAttribute('aria-pressed', 'false'); });
        this.root.querySelector('[data-lobby-shield]').innerHTML = '';
        this.root.querySelector('[data-lobby-title]').textContent = t('lobby.noRealm');
        this.root.querySelector('[data-lobby-dynasty]').textContent = t('lobby.noRealmHint');
        if (notify && this._onLobby) this._onLobby('drop', { scenario: this._scenarioChoice });
    },
    _chooseRealm(id, notify = true) {
        if (!id) return this._dropRealm(notify);
        this._realmChoice = id; this._els.lobbyRealm.value = id;
        this.root.querySelectorAll('[data-realm-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.realmPick === id)));
        this.root.querySelector('[data-lobby-shield]').innerHTML = EUPresentation.shield(id);
        this.root.querySelector('[data-lobby-title]').textContent = this._lobbyRealmName(id);
        const meta = EUPresentation.realms[id];
        this.root.querySelector('[data-lobby-dynasty]').textContent = meta ? [meta[2], meta[3]].filter(Boolean).join(' · ') : 'По книге сценариев';
        if (notify && this._onLobby) this._onLobby('pick', { realm: id, scenario: this._scenarioChoice });
    },
    _search() {
        const P = EUPresentation, L = (key, vars) => t(key, vars);
        const query = this._els.search.value.trim().toLocaleLowerCase('ru');
        if (!query) { this._els.results.hidden = true; return; }
        const game = typeof EUGame3D !== 'undefined' ? EUGame3D : null;
        const map = game && game.map;
        const out = [];
        for (const s of (this._view?.seats || [])) {
            if (!s.realm) continue;
            const label = P.realm(s.realm);
            if (label.toLocaleLowerCase('ru').includes(query) || s.realm.includes(query)) {
                out.push(`<button data-realm-go="${P.esc(s.realm)}"><b>${P.esc(label)}</b><small>${P.esc(L('search.typeRealm'))}</small>${P.icon('crown')}</button>`);
            }
        }
        const nodes = game && game.world && typeof game.world.tradeNodesList === 'function' ? game.world.tradeNodesList() : [];
        for (const n of nodes) {
            const label = P.tradeNode(n.id) !== n.id ? P.tradeNode(n.id) : P.tradeNode(n.name);
            if ([n.name, label].some(text => String(text).toLocaleLowerCase('ru').includes(query))) {
                out.push(`<button data-trade-go="${P.esc(n.id)}"><b>${P.esc(label)}</b><small>${P.esc(L('search.typeTrade'))}</small>${P.icon('coin')}</button>`);
            }
        }
        const areas = map && map.areaByName ? Object.keys(map.areaByName) : [];
        for (const a of areas) {
            const label = P.area(a);
            if ([a, label].some(text => text.toLocaleLowerCase('ru').includes(query))) {
                out.push(`<button data-area-go="${P.esc(a)}"><b>${P.esc(label)}</b><small>${P.esc(L('search.typeArea'))}</small>${P.icon('map')}</button>`);
            }
        }
        const provinces = map ? map.provinces : [];
        for (const p of provinces) {
            if ([p.name, P.city(p.name)].some(text => text.toLocaleLowerCase('ru').includes(query))) {
                out.push(`<button data-province-go="${P.esc(p.name)}"><b>${P.esc(P.city(p.name))}</b><small>${P.esc(L('search.typeCity'))} · ${P.esc(P.area(p.area))}</small>${P.icon('arrow')}</button>`);
            }
        }
        const seas = typeof EUGeography !== 'undefined' && typeof EUGeography.book === 'function' ? (EUGeography.book().seas?.zones || []) : [];
        for (const z of seas) {
            const label = game && game.world && typeof game.world.seaLabel === 'function' ? game.world.seaLabel(z.name) : z.name;
            if (z.name.toLocaleLowerCase('ru').includes(query) || label.toLocaleLowerCase('ru').includes(query)) {
                out.push(`<button data-sea-go="${P.esc(z.name)}"><b>${P.esc(label)}</b><small>${P.esc(L('search.typeSea'))}</small>${P.icon('ship')}</button>`);
            }
        }
        const matches = out.slice(0, 10);
        this._els.results.innerHTML = matches.length ? matches.join('') : '<p>' + P.esc(L('search.notFound')) + '</p>';
        this._els.results.hidden = false;
    },
    /** The whole page in fullscreen (lobby and game alike); a second press leaves it. */
    toggleFullscreen() {
        const doc = typeof document !== 'undefined' ? document : null;
        if (!doc) return false;
        const root = doc.documentElement;
        const active = !!(doc.fullscreenElement || doc.webkitFullscreenElement);
        try {
            if (active) { const out = doc.exitFullscreen || doc.webkitExitFullscreen; if (out) out.call(doc); }
            else { const go = root.requestFullscreen || root.webkitRequestFullscreen; if (!go) return false; const r = go.call(root); if (r && typeof r.catch === 'function') r.catch(() => {}); }
        } catch (e) { return false; }
        return true;
    },
    _syncFullscreenButton() {
        const doc = typeof document !== 'undefined' ? document : null;
        const b = this.root && this.root.querySelector('[data-fullscreen]');
        if (!b || !doc) return;
        const active = !!(doc.fullscreenElement || doc.webkitFullscreenElement);
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('active', active);
    },
    onAction(cb) { this._onAct = cb; }, onLobby(cb) { this._onLobby = cb; },
    onCard(cb) { this._onCard = cb; }, onEvent(cb) { this._onEvent = cb; }, onViewAction(cb) { this._onViewAction = cb; },

    setTurn(view) {
        const L = (key, vars) => t(key, vars);
        if (!view) return;
        if (this._view && this._els.dialog.open && (this._view.turn?.phase !== view.turn?.phase || this._view.turn?.seat !== view.turn?.seat)) this.closeDialog();
        this._view = view;
        if (this._els.referenceCard?.open) {
            const picker = this._els.referenceBody.querySelector('[data-cb-target]');
            if (picker && view.phase === 'play') this.openCBReference(picker.value);
            else if (picker) this._els.referenceCard.close();
        }
        const budget = view.income?.budget, total = this.root.querySelector('[data-income-total]'), detail = this.root.querySelector('[data-income-detail]');
        if (total) total.textContent = budget ? (budget.total >= 0 ? '+' : '') + budget.total : '—';
        const mySeat = (view.seats || []).find(s => s.you)?.seat, myMat = view.mats?.[mySeat];
        const autoIncome = myMat?.autoIncome !== false;
        const ru = EUPresentation._isRu();
        if (detail) detail.innerHTML = budget ? `<strong>${ru ? 'Доход за раунд сейчас' : 'Current income per round'}</strong>` + (budget.rows || []).map(r => `<span class="income-row"><span>${EUPresentation.esc(r.label)}</span><strong>${r.value > 0 ? '+' : ''}${EUPresentation.esc(r.value)}</strong></span>`).join('') + `<small>${ru ? (autoIncome ? 'Оценка может измениться. Доход будет собран автоматически.' : 'Оценка может измениться. Доход собирается вручную.') : (autoIncome ? 'Estimate may change. Income is collected automatically.' : 'Estimate may change. Income is collected manually.')}</small><button type="button" data-income-auto="${autoIncome ? 'off' : 'on'}">${ru ? (autoIncome ? 'Отключить автосбор' : 'Включить автосбор') : (autoIncome ? 'Disable auto-collection' : 'Enable auto-collection')}</button>` : `<small>${ru ? 'Нет данных о доходе' : 'Income unavailable'}</small>`;
        for (const key of ['adm', 'dip', 'mil']) {
            const preview = view.income?.power, value = this.root.querySelector(`[data-power-income="${key}"]`), tip = this.root.querySelector(`[data-power-detail="${key}"]`);
            const amount = preview?.[key];
            if (value) value.textContent = amount == null ? '—' : (amount >= 0 ? '+' : '') + amount;
            if (tip) tip.innerHTML = amount == null ? `<small>${ru ? 'Нет данных о доходе' : 'Income unavailable'}</small>` : `<strong>${ru ? 'Власть за раунд' : 'Power per round'}</strong><span class="income-row"><span>${EUPresentation.esc(L('stat.' + key))}</span><strong>${amount >= 0 ? '+' : ''}${EUPresentation.esc(amount)}</strong></span><small>${ru ? 'Прогноз до ограничения запаса' : 'Estimate before the pool cap'}: ${EUPresentation.esc(preview.cap)}.${preview.bonus ? (ru ? ' Дополнительная власть за стабильность распределяется отдельно.' : ' Additional stability power is assigned separately.') : ''}</small>`;
        }
        this._refreshLayerLegend();
        const P = EUPresentation, turn = view.turn || {}, seats = view.seats || [];
        this._keepCost = view.draw && view.draw.cost != null ? view.draw.cost : 0;
        const oldServer = view.phase === 'play' && view.displayYear == null;
        const update = this.root.querySelector('[data-server-update]');
        if (update) {
            update.hidden = !oldServer && !(view.phase === 'play' && myMat && !view.suppression);
            if (!update.hidden) update.textContent = t('hud.oldRulesServer');
        }
        this._els.turnYear.textContent = oldServer ? '⚠ —' : String(view.displayYear || view.scenarioLobby?.startYear || view.opts?.startYear || 1444);
        this._els.turnYear.title = oldServer ? t('hud.oldRulesServer') : ru ? 'Ориентировочный год начала раунда' : 'Approximate year at the start of the round';
        this._els.turnRound.textContent = L('turn.round', { n: turn.round || 1 });
        this._els.turnAge.textContent = L('turn.age', { n: ['I', 'II', 'III', 'IV'][(turn.age || 1) - 1] || turn.age });
        const current = seats.find(s => Number(s.seat) === Number(turn.seat));
        this._els.turnActive.textContent = turn.phase !== 'action' ? L('turn.common')
            : current && current.you ? L('turn.your') : L('turn.current', { name: P.realm(current && current.realm) });
        const order = ['draw','action','peace','income','cleanup'], at = order.indexOf(turn.phase);
        this._els.phaseItems.forEach(el => {
            const index = order.indexOf(el.dataset.phase); el.classList.toggle('current', index === at); el.classList.toggle('done', index < at);
            if (index === at) el.setAttribute('aria-current', 'step'); else if (el.removeAttribute) el.removeAttribute('aria-current');
        });
        const seating = turn.seating || seats.map(s => s.seat);
        const ordered = seats.filter(s => s.realm).sort((a, b) => seating.indexOf(a.seat) - seating.indexOf(b.seat));
        this._els.roster.innerHTML = ordered.map(s => {
            const mat = view.mats && view.mats[s.seat] || {};
            const active = turn.phase === 'action' && Number(s.seat) === Number(turn.seat);
            // The Monarch Power the Realm holds right now (the ruler's income is
            // on the dossier card).
            const mp = mat.monarch;
            // A Bot keeps one undivided pool of Power (Solo rules), never ADM/DIP/MIL.
            // Human Realms show the three pools as icon chips, never "3/3/3".
            // The bot pool rides as the same kind of chip; hovering it opens the
            // codex entry «Сила бота» that explains the scale of the number.
            const botPowerLeft = Math.max(0, (mat.botPower || 0) - (mat.botSpent || 0));
            const rHtml = mat.bot ? (mat.botPower != null ? `<span class="roster-mp">${P.mpChip('botpower', botPowerLeft)}</span>` : '')
                : mp ? `<span class="roster-mp">${P.mpChip('adm', mp.adm ?? 0)}${P.mpChip('dip', mp.dip ?? 0)}${P.mpChip('mil', mp.mil ?? 0)}</span>` : '';
            const roleStr = s.you ? L('roster.you') : mat.bot ? L('roster.bot') : s.name;
            const playable = !!(view.mats && view.mats[s.seat]);
            const diplo = this._realmDiplo(view, s.realm, mat);
            const name = P.realm(s.realm), locate = L('roster.locate', { realm: name });
            // The whole row is one background: the independent map button is
            // overlaid in its top-left corner, never a second grid column.
            return `<div class="realm-row-wrap ${active ? 'current' : ''}"><div class="realm-row-main"><button type="button" class="realm-row ${active ? 'current' : ''}" ${playable ? 'data-realm-details' : 'data-realm-go'}="${P.esc(s.realm)}" title="${P.esc(L('realm.dossier'))}: ${P.esc(name)}">${P.shield(s.realm)}<span><b>${P.esc(name)}</b><small>${P.esc(roleStr)}${rHtml}${mat.hasPassed ? ' · ' + P.esc(L('roster.pass')) : ''}</small></span><strong class="realm-prestige" title="${P.esc(L('stat.prestige'))}">${P.icon('laurel')}${mat.prestige == null ? '—' : P.esc(mat.prestige)}</strong>${active ? '<i class="turn-dot"></i>' : ''}</button><button type="button" class="realm-row-locate" data-roster-focus="${P.esc(s.realm)}" title="${P.esc(locate)}" aria-label="${P.esc(locate)}">${P.icon('search')}</button>${!s.you && playable && !(mat && mat.bot) ? `<button type="button" class="realm-row-deal realm-row-trade" data-trade-open="${P.esc(s.realm)}" title="${P.esc(L('deal.open'))}: ${P.esc(name)}" aria-label="${P.esc(L('deal.open'))}: ${P.esc(name)}">${P.icon('coin')}</button>` : ''}</div>${diplo}</div>`;
        }).join('') + this._minorRosterHtml(view);
        this.root.querySelector('[data-seats-count]').textContent = String(seats.filter(s => s.realm).length).padStart(2, '0');
        const mine = seats.find(s => s.you), mat = mine && view.mats && view.mats[mine.seat];
        if (this._els.realmRuler) {
            const rl = mat && mat.ruler;
            this._els.realmRuler.textContent = rl && rl.name
                ? P.characterName(rl.name)
                : (mat && mat.interregnum ? (P._isRu() ? 'Междуцарствие' : 'Interregnum') : '');
        }
        const power = mat && mat.monarch;
        const objEl = this.root.querySelector('[data-objective]');
        if (objEl) objEl.textContent = power ? L('power.text', { adm: power.adm, dip: power.dip, mil: power.mil }) : L('hud.objectiveIdle');
        const undoBtn = this.root.querySelector('.top-undo');
        if (undoBtn) {
            const canUndo = !!(mine && mine.host && view.phase === 'play');
            undoBtn.hidden = !canUndo;
            undoBtn.disabled = !canUndo || (view.undoAvailable == null ? (Number(view.seq) || 0) <= 1 : view.undoAvailable < 1);
        }
        this._renderLog(view, seats);
        if (this._els.dialog.open && this._dialogCard) {
            const list = this._dialogKind === 'display' ? view.displayActions || [] : this._dialogKind === 'hand' ? view.hand || [] : view.events && view.events.cards || [];
            const isPendingEv = this._dialogKind === 'event' && view.eventResolution && view.eventResolution.id === this._dialogCard;
            if (!isPendingEv && !list.some(c => (this._dialogKind === 'hand' ? c.instance : c.id) === this._dialogCard)) this.closeDialog();
        }
    },

    /** The diplomacy line under a roster row: the Realm's alliances, royal
     *  marriages and wars — the information that used to sit on every town
     *  plate of a Player Realm. '' when there is nothing to print. */
    /** Minor powers sit at the bottom of the realm list: the same rows, read-only. */
    _minorRosterHtml(view) {
        const P = EUPresentation, L = (k, v) => t(k, v);
        const npr = view && view.npr || {};
        const seen = new Map();
        const minorSource = Array.isArray(npr.printed) ? npr.printed : [...(npr.others || []), ...(npr.enemies || [])];
        for (const r of minorSource) if (r && r.id && !seen.has(r.id)) seen.set(r.id, r);
        const nameOf = r => P.realm(r.id);
        const rows = [...seen.values()].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
        if (!rows.length) return '';
        const minorLabel = L('roster.minor');
        return rows.map(r => {
            const name = nameOf(r);
            const locate = L('roster.locate', { realm: name });
            return `<div class="realm-row-wrap realm-row-minor"><div class="realm-row-main"><button type="button" class="realm-row" data-realm-go="${P.esc(r.id)}" title="${P.esc(minorLabel)}: ${P.esc(name)}">${P.shield(r.id)}<span><b>${P.esc(name)}</b><small>${P.esc(minorLabel)}</small></span></button><button type="button" class="realm-row-locate" data-roster-focus="${P.esc(r.id)}" title="${P.esc(locate)}" aria-label="${P.esc(locate)}">${P.icon('search')}</button></div></div>`;
        }).join('');
    },
    _realmDiplo(view, realmId, mat) {
        if (!view || !realmId || typeof EUPresentation === 'undefined' || !EUPresentation) return '';
        const P = EUPresentation;
        const uniq = ids => [...new Set((ids || []).filter(id => id && id !== realmId))];
        const allies = uniq((P.alliesOf ? P.alliesOf(view, realmId) : [])
            .map(id => id && typeof id === 'object' ? id.realm : id));
        const marriages = uniq(((mat && mat.marriages) || []).map(m => m && typeof m === 'object' ? m.realm : m));
        const warIds = [];
        for (const w of (view.diplo && view.diplo.wars) || []) {
            if (!w || w.ended || !w.attacker || !w.defender) continue;
            if (w.attacker === realmId) warIds.push(w.defender);
            else if (w.defender === realmId) warIds.push(w.attacker);
        }
        // Minor powers at war are visible only to the seat that fights them.
        const mine = (view.seats || []).find(s => s && s.you);
        const myMat = mine && view.mats ? view.mats[mine.seat] : null;
        if (myMat && myMat.id === realmId) {
            for (const e of (view.npr && view.npr.enemies) || []) if (e && e.id) warIds.push(e.id);
        }
        const wars = uniq(warIds);
        const L = key => t(key);
        const names = ids => ids.map(id => P.realm(id)).join(', ');
        const segment = (cls, symbol, ids) => {
            if (!ids.length) return '';
            const links = ids.map(id => {
                const name = P.realm(id), label = t('roster.locate', { realm: name });
                return `<button type="button" class="rd-realm" data-roster-focus="${P.esc(id)}" title="${P.esc(label)}" aria-label="${P.esc(label)}">${P.esc(name)}</button>`;
            }).join('<span class="rd-comma" aria-hidden="true">,</span> ');
            return `<span class="rd ${cls}">${symbol}<span class="rd-names">${links}</span></span>`;
        };
        const warSymbol = `<span class="eu-tok eu-tok-unrest has-term" data-term="act.declareWar" tabindex="0" role="button" aria-label="${P.esc(L('roster.wars'))}">${P.icon('swords')}</span>`;
        const parts = [segment('rd-ally', P.tokenHtml('Alliance'), allies),
            segment('rd-marry', P.tokenHtml('Royal Marriage'), marriages), segment('rd-war', warSymbol, wars)].filter(Boolean);
        if (!parts.length) return '';
        const full = [
            allies.length ? `${L('roster.allies')}: ${names(allies)}` : '',
            marriages.length ? `${L('roster.marriages')}: ${names(marriages)}` : '',
            wars.length ? `${L('roster.wars')}: ${names(wars)}` : '',
        ].filter(Boolean).join(' · ');
        return `<div class="realm-row-diplo" aria-label="${P.esc(full)}">${parts.join('')}</div>`;
    },

    /** One formatter for all event decks. Never build a notice from rules text,
     * a choice-menu label, private targets, or the current (later) map. */
    _eventOutcomes(data, actor) {
        const P = EUPresentation, tr = (ru,en) => P._isRu() ? ru : en;
        const groups = new Map();
        let phaseOffset = 0;
        const add = (rank,label,value) => {
            if (!value) return;
            if (!groups.has(label)) groups.set(label,{rank:rank + phaseOffset,label,values:new Set()});
            const group = groups.get(label);
            group.rank = Math.min(group.rank,rank + phaseOffset);
            group.values.add(value);
        };
        const swaps = (data.steps || []).filter(s=>['cardSwap','cometSwap'].includes(s.op));
        if (swaps.length) add(0,tr('Заменено карт','Cards replaced'),String(swaps.length));
        for (const {kind,who,target,from,to,primary} of data.boardChanges || []) {
            phaseOffset = primary ? 0 : 10;
            const realm = P.realm(who), city = P.city(target);
            switch (kind) {
            case 'stateFaith': add(1,tr('Государственная вера','State religion') + ' · ' + realm,P.religion(to).label); break;
            case 'faith': add(2,P.religion(to).label,P.area(target)); break;
            case 'claim': add(3,(to ? tr('Претензии','Claims') : tr('Сняты претензии','Claims removed')) + (who && who!==actor ? ' · '+realm : ''),P.area(target)); break;
            case 'core': add(3,realm + (to ? tr(' · интеграция',' · integrated') : tr(' · утрачено ядро',' · core lost')),P.area(target)); break;
            case 'ruler': add(3,realm + (to ? tr(' · новый правитель',' · new ruler') : tr(' · смена власти',' · ruler left')),P.characterName(to || from)); break;
            case 'advisor': add(4,realm + (to ? tr(' · назначен советник',' · advisor appointed') : tr(' · советник выбыл',' · advisor left')),P.characterName(target)); break;
            case 'dnpr': if (to) add(4,P.realm(to) + tr(' расширяется',' expands'),city); break;
            case 'town': add(4, !to ? realm + tr(' теряет',' loses') : !from ? realm + tr(' получает',' gains') : tr('Размер города изменён','Town size changed'),city); break;
            case 'influence': add(5,realm + tr(' · влияние',' · influence'),P.area(target) + ' ' + (to>from ? '+' : '−') + Math.abs(to-from)); break;
            case 'pirates': {
                const node = typeof EUTrade !== 'undefined' && EUTrade.nodes().find(n=>n.id===target);
                add(6,to>from ? tr('Пираты','Pirates') : tr('Пираты отступили','Pirates removed'),P.tradeNode(node?.name || target)); break;
            }
            case 'revolution': add(4,to ? tr('Революция','Revolution') : tr('Революция подавлена','Revolution ended'),P.area(target)); break;
            case 'idea': case 'displayIdea': {
                const book = typeof EU_DATA !== 'undefined' && EU_DATA.ideas;
                const face = [...book?.ideas || [], ...book?.ddIdeas || [], ...book?.governmentForms || []].find(i=>i.id===target);
                if (face && kind==='displayIdea') add(5,to ? tr('Открыты идеи','Ideas revealed') : tr('Убраны с витрины','Ideas removed from display'),P.title(face.title));
                else if (face) add(3,to ? tr('Изучена идея','Idea researched') : tr('Утрачена идея','Idea lost'),P.title(face.title));
                break;
            }
            case 'war': add(1,to ? tr('Началась война','War declared') : tr('Война окончена','War ended'),realm+' — '+P.realm(target)); break;
            case 'rebels': add(4,to>from ? tr('Восстание','Rebellion') : tr('Отступление мятежников','Rebel losses'),P.area(target)); break;
            case 'marriage': add(4,to ? tr('Династический брак','Royal marriage') : tr('Брак расторгнут','Marriage ended'),[realm,P.realm(target)].sort().join(' — ')); break;
            case 'alliance': add(4,to ? tr('Новый союз','New alliance') : tr('Союз расторгнут','Alliance ended'),[realm,P.realm(target)].sort().join(' — ')); break;
            case 'unrest': add(5,to ? tr('Беспорядки','Unrest') : tr('Беспорядки сняты','Unrest cleared'),city); break;
            case 'resource': {
                const names = {adm:tr('УПР','ADM'),dip:tr('ДИП','DIP'),mil:tr('ВОЕН','MIL'),ducats:tr('дукаты','ducats'),prestige:tr('престиж','prestige'),stability:tr('стабильность','stability'),colonists:tr('колонисты','colonists'),cardinals:tr('кардиналы','cardinals'),manpowerAvailable:tr('рекруты','manpower'),botPower:tr('власть','power')};
                const delta = to - from;
                if (delta && names[target]) add(who===actor ? 7 : 8,realm,names[target]+' '+(delta>0?'+':'−')+Math.abs(delta));
                break;
            }
            }
        }
        phaseOffset = 10;
        // Earlier journals have resolved steps but no before/after facts.
        if (!data.boardChanges) for (const step of data.steps || []) {
            const labels = {faith:tr('Смена веры','Faith changed'), claim:tr('Претензии','Claims'), develop:tr('Развитие городов','Towns developed'), unrest:tr('Беспорядки','Unrest'), rebels:tr('Мятежники','Rebels'), province:tr('Провинции','Provinces'), influence:tr('Влияние','Influence')};
            if (!labels[step.op]) continue;
            for (const id of step.targets || []) if (typeof id === 'string') {
                const place = id.replace(/^\d+:(?:v:\d+:|c:)?/,'');
                add(5,labels[step.op],['develop','unrest','province'].includes(step.op) ? P.city(place) : P.area(place));
            }
        }
        for (const sec of (data.secondary || []).slice(0,data.ownSecondaryCount)) {
            if (!data.boardChanges && sec.symbol==='pirates' && sec.name) add(6,tr('Пираты','Pirates'),P.entity(sec.name));
            if (sec.symbol==='mortality') for (const ch of sec.died || []) add(4,tr('Смерть','Death'),P.characterName(ch.who));
            if (!data.boardChanges && sec.symbol==='dnpr') for (const r of sec.rows || [sec]) if (r.realm && r.province) add(6,P.realm(r.realm)+tr(' расширяется',' expands'),P.city(r.province));
            if (!data.boardChanges && sec.symbol==='religious') for (const r of sec.rows || []) if (r.faith && r.area) add(6,P.religion(r.faith).label,P.area(r.area));
        }
        return [...groups.values()].sort((a,b)=>a.rank-b.rank).map(g=>({label:g.label,values:[...g.values]}));
    },

    formatLogEntry(row, seats, view) {
        const P = EUPresentation, L = (k, v) => t(k, v), ru = !P._isRu || P._isRu();
        const d = row && row.data || {};
        const kind = row && row.kind || '';
        const peace = kind === 'peace';
        const authorSeat = kind !== 'eventPending' && Number.isInteger(d.seat) ? d.seat : row.seat;
        const seat = (seats || []).find(s => Number(s.seat) === Number(authorSeat));
        const realmId = kind === 'phase' ? null : (seat && seat.realm ? seat.realm : null);
        const realmName = realmId ? P.realm(realmId) : (seat ? seat.name : '');
        const botActions = {
            Event: ru ? 'Событие' : 'Event',
            Military: ru ? 'Военное действие' : 'Military',
            Diplomacy: ru ? 'Дипломатия' : 'Diplomacy',
            Diplomatic: ru ? 'Дипломатия' : 'Diplomacy',
            Naval: ru ? 'Морское действие' : 'Naval',
            Trade: ru ? 'Торговля' : 'Trade',
            Idea: ru ? 'Идея' : 'Idea',
            Focus: ru ? 'Накопление силы в фокусе' : 'Focus',
            Pass: ru ? 'Пас' : 'Pass',
            Explore: ru ? 'Исследование' : 'Explore',
            Colonize: ru ? 'Колонизация' : 'Colonize',
            Admin: ru ? 'Управление' : 'Administrative',
            Unrest: ru ? 'Беспокойство' : 'Unrest',
            'Papal Curia': ru ? 'Действие курии' : 'Papal Curia',
            Score: ru ? 'Престиж за силу' : 'Score prestige',
            Card: ru ? 'Карта бота' : 'Bot card',
            Defend: ru ? 'Оборона' : 'Defend',
            Battle: ru ? 'Бой' : 'Battle',
            Annex: ru ? 'Аннексия' : 'Annexation',
            EndChart: ru ? 'Конец таблицы' : 'End of chart',
            Turn: ru ? 'Ход бота' : 'Bot turn',
            SpyRoll: ru ? 'Бросок шпионажа' : 'Spy roll',
            RAID: ru ? 'Рейд' : 'Raid',
            'CLEANSE HERESY': ru ? 'Борьба с ересью' : 'Cleanse Heresy',
            ExploreQuest: ru ? 'Исследование' : 'Explore quest',
            ExploreGain: ru ? 'Найденная территория' : 'Exploration gain',
            ExploreClose: ru ? 'Конец исследования' : 'End exploration',
            ExploreHazard: ru ? 'Опасность исследования' : 'Exploration hazard',
            SpendInfluence: ru ? 'Влияние' : 'Influence',
            ScoreFocus: ru ? 'Очки фокуса' : 'Focus score',
            ClearUnrest: ru ? 'Подавление беспокойства' : 'Clear unrest',
        };
        const kindKey = 'log.' + kind;
        const kindText = L(kindKey);
        const activityLabels = { war:'Объявил войну', battleEnd:'Бой завершён', botPeace:'Мирное предложение бота',
            botNaval:'Морское действие бота', nprBattle:'Бой с малой державой', occupied:'Захват', retreat:'Отступление',
            displayAction:'Действие выложенной карты', tradePay:'Итоги торговли', tradeDraw:'Занимается торговлей',
            tradeDecline:'Отказ от торговли', tradePending:'Торговля ожидает решения', tradeGold:'Золото и инфляция',
            mission:'Миссия выполнена', milestone:'Достигнут рубеж', fabricateClaims:'Созданы претензии',
            covert:'Тайное действие', powerStruggle:'Борьба за власть', rebels:'Восстание', unrest:'Беспокойство', election:'Выборы',
            papal:'Действие курии', cardinal:'Кардинал', stability:'Изменена стабильность', stabilityOverflow:'Избыток стабильности',
            imperialSolidarity:'Имперская солидарность', nprEmperor:'Император Священной Римской империи',
            scenarioResolution:'Событие сценария', ruleProcedure:'Процедура правил', peaceAftermath:'Последствия мира',
            eventAction:'Действие события', eventBattle:'Бой события', alliedReturn:'Возвращение союзных войск',
            fire:'Отставка персонажа', retire:'Отставка', disband:'Роспуск отрядов', peace:'Мир',
            loan:'Заём', repay:'Погашение займа', surrender:'Капитуляция', claim:'Претензия', core:'Щитовая область',
            naval:'Морское действие', recruit:'Набор войск', move:'Марш армии', focus:'Фокус', trade:'Торговля',
            pass:'Пас', discard:'Сбросил карту', eventPending:'Ожидается решение события',
            battle:'Начался бой', movementResolution:'Итог марша', phase:'Смена фазы', round:'Новый раунд',
            income:'Доход', prestige:'Престиж', refresh:'Восстановление', refreshManpower:'Восстановление резерва',
            peaceStep:'Этап мира', peacePass:'Пас в фазе мира', over:'Игра окончена', peaceDeclined:'Мирное предложение отклонено',
            peaceWithdrawn:'Мирное предложение отозвано', diplomacyDeclined:'Соглашение отклонено', diplomacyWithdrawn:'Соглашение отозвано',
            swapIdea:'Меняет идею', fight:'Бой', subjugate:'Подчинил державу', colony:'Основана колония', exploreRoll:'Бросок исследования',
            relocate:'Перебазирование войск', characterDeath:'Смерть персонажа', rulerChange:'Смена правителя', leaderChange:'Смена лидера',
            draw:'Взял карту', keep:'Оставил карту', influence:'Влияние', focus:'Фокус власти', fire:'Отставка', retreat:'Отступление',
            bot:'Ход бота', event:'Событие', research:'Идея изучена', swapIdeaCard:'Меняет идею', diplomacy:'Соглашение', alliance:'Союз',
            marriage:'Династический брак', religion:'Религия', convert:'Обращение', siege:'Осада', colonize:'Колонизация',
            playCard:'Сыграл карту', fabricateClaims:'Претензии созданы', election:'Выборы', papal:'Действие курии' };
        let headline = activityLabels[kind] || (kindText === kindKey ? 'Действие игры' : kindText);
        let detail = '';
        let detailHtml = '', eventNotice = null;
        const linkArea = a => P.mapLink('area', a);
        const linkRealm = id => P.mapLink('realm', id);
        const linkCity = name => P.mapLink('city', name);
        const linkIdea = id => {
            const data = typeof EU_DATA !== 'undefined' ? EU_DATA.ideas : null;
            const face = [...(data?.ideas || []), ...(data?.ddIdeas || []), ...(data?.governmentForms || [])].find(f => f.id === id || f.title === id);
            return `<button type="button" class="activity-idea-link" data-activity-idea="${P.esc(id)}">${P.esc(P.title(face?.title || id))}</button>`;
        };
        const cardFace = id => typeof EU_DATA !== 'undefined' ? EU_DATA.cards?.cards?.find(c => c.id === id) : null;
        const cardLink = id => {
            const face = cardFace(id);
            if (!face) return 'карта действия';
            const title = P.title(face.title || id), text = P.cardText(face);
            return `<button type="button" class="activity-card-link" data-activity-card="${P.esc(id)}" title="${P.esc(String(text || ''))}">${P.esc(title)}</button>`;
        };
        const year = view?.opts?.startYear;
        const geography = typeof EUGeography !== 'undefined' ? EUGeography : null;
        const location = raw => {
            if (typeof raw !== 'string' || !raw) return '';
            if (/^not on map$/i.test(raw.trim())) return 'в резерве';
            const name = raw.replace(/^\d+:(?:v:\d+:|c:)?/, '').replace(/^occupied:/, '');
            const city = geography?.provinceName?.(name, year);
            if (city) {
                const area = geography.province?.(city, year)?.area;
                return linkCity(city) + (area ? ` · ${linkArea(area)}` : '');
            }
            const area = geography?.areaName?.(name, year);
            if (area) return linkArea(area);
            const sea = geography?.seaName?.(name);
            return sea ? `<button type="button" class="eu-maplink" data-map-kind="sea" data-map-id="${P.esc(sea)}" data-map-label="${P.esc(P.sea(sea))}">${P.esc(P.sea(sea))}</button>` : '';
        };
        const eventTargets = (steps, secondary) => {
            const verbs = { develop: 'Развит город', province: 'Провинция', unrest: 'Беспокойство', claim: 'Претензия',
                influence: 'Влияние', faith: 'Религия', rebels: 'Мятежники', dnpr: 'Расширение державы', removeHoldings: 'Изменены владения',
                moveCapital: 'Столица', blockade: 'Блокада', townToDnpr: 'Провинция', nprToDnpr: 'Провинция в DNPR', botDevelop: 'Развит город', selection: 'Выбрана цель' };
            const out = [];
            for (const step of steps || []) {
                if (['cardSwap','cometSwap'].includes(step?.op)) {
                    out.push(`${ru ? (step.kind === 'idea' ? 'Идея' : 'Веха') : (step.kind === 'idea' ? 'Idea' : 'Milestone')}: ${P.esc(P.title(step.from))} → ${P.esc(P.title(step.to))}`);
                    continue;
                }
                if (!step || !verbs[step.op]) continue;
                const ids = Array.isArray(step.targets) ? step.targets : [step.province || step.area || step.town].filter(Boolean);
                const links = ids.map(location).filter(Boolean);
                if (!links.length) continue;
                const rid = step.realm || (Array.isArray(step.rows) && step.rows[0] && step.rows[0].realm) || null;
                const who = rid && (step.op === 'dnpr' || step.op === 'townToDnpr' || step.op === 'nprToDnpr') ? linkRealm(rid) + ' → ' : '';
                out.push(`${P.esc(verbs[step.op])}: ${who}${links.join(', ')}`);
            }
            const explained = new Map();
            for (const sec of secondary || []) {
                if (!sec?.symbol) continue;
                if (!explained.has(sec.symbol)) {
                    const why = P.secondaryExplanation(sec.symbol);
                    explained.set(sec.symbol,why);
                }
                if (sec.symbol === 'mortality') {
                    for (const [list, text] of [[sec.wounded, ru ? 'Нездоровье' : 'Ill health'], [sec.died, ru ? 'Смерть' : 'Death']]) {
                        for (const ch of list || []) out.push(`${text}: ${P.esc(P.characterName(ch.who))} · ${linkRealm(ch.realm)}`);
                    }
                }
                if (sec.symbol === 'religious') {
                    for (const row of sec.rows || []) if (row.area && row.faith) out.push(`${linkArea(row.area)} → ${P.esc(P.religion(row.faith).label)}`);
                }
                if (sec.symbol === 'attrition') {
                    const losses = sec.losses || [{ realm: sec.realm, lost: sec.removed }];
                    for (const loss of losses) if (loss.realm && loss.lost) out.push(`${linkRealm(loss.realm)} · ${ru ? 'потери' : 'losses'}: ${P.esc(loss.lost)}`);
                }
                if (sec.symbol !== 'dnpr') continue;
                const rows = Array.isArray(sec.rows) && sec.rows.length ? sec.rows : (sec.realm ? [sec] : []);
                for (const row of rows) {
                    const links = [row.province || row.area].filter(Boolean).map(location).filter(Boolean);
                    if (links.length) out.push(`Расширение державы: ${row.realm ? linkRealm(row.realm) + ' → ' : ''}${links.join(', ')}`);
                }
                if (sec.said) out.push(`Расширение державы: ${P.esc(sec.said)}`);
            }
            const notes = [...explained.values()].filter(Boolean);
            return (out.length ? `<strong class="event-result-title">${ru ? 'Что изменилось' : 'Results'}</strong>` : '') + out.map(line=>`<div class="event-result-row">${line}</div>`).join('')
                + (notes.length ? `<details class="event-notes"><summary>${ru ? 'Последующие эффекты' : 'Secondary effects'} (${notes.length})</summary>${notes.join('')}</details>` : '');
        };
        if (kind === 'suppressUnrest') {
            detail = (d.provinces || []).map(n=>P.city(n)).join(', ') + ` · −${d.mil} MIL`;
        } else if (kind === 'phase') {
            const phases = {
                draw: [ru ? 'Началась фаза добора карт' : 'Card draw phase started', ru ? 'Игроки выбирают и оплачивают карты действий.' : 'Players draw and pay for action cards.'],
                action: [ru ? 'Началась фаза действий' : 'Action phase started', ru ? 'Державы по очереди выполняют действия, пока все не спасуют.' : 'Realms take turns performing actions until everyone passes.'],
                peace: [ru ? 'Началась фаза мира' : 'Peace phase started', ru ? 'Заключается мир и разрешаются восстания.' : 'Wars are settled and rebellions resolved.'],
                income: [ru ? 'Началась фаза дохода' : 'Income phase started', ru ? 'Державы получают доход и оплачивают расходы.' : 'Realms collect income and pay expenses.'],
                cleanup: [ru ? 'Началось завершение раунда' : 'Round cleanup started', ru ? 'Проверяются ограничения и завершается раунд.' : 'Limits are checked and the round ends.'],
            };
            [headline, detail] = phases[d.phase] || [ru ? 'Началась новая фаза' : 'A new phase started', ''];
        } else if (peace) {
            detail = P.realm(d.realm)
                + (d.exchange?.tax ? ` · обмен по ${d.exchange.tax} нал.: ${d.exchange.toBot.map(c => P.city(c)).join(', ')} ↔ ${d.exchange.toEnemy.map(c => P.city(c)).join(', ')}` : '')
                + (d.ruler ? ` · новый правитель: ${EUPresentation.characterName(d.ruler.name)}` : '')
                + (d.alliance ? ' · союз заключён' : '');
        } else if (['diplomacyDeclined', 'diplomacyWithdrawn'].includes(kind)) {
            detail = typeof EUContentUI !== 'undefined' && EUContentUI.diplomacySummary ? EUContentUI.diplomacySummary(d, id => P.realm(id)) : '';
        } else if (kind === 'event' || kind === 'takeEvent') {
            const card = d.event && P.eventCard ? P.eventCard(d.event) : null;
            const title = P.title(d.title || (card && card.title) || d.event || '');
            const separate = d.decisions?.some(a => a.option);
            const opt = !separate && d.option ? ` (${ru ? 'вар.' : 'opt.'} ${d.option})` : '';
            const noFx = Array.isArray(d.steps) && d.steps.length === 1 && d.steps[0].op === 'botNoApplicableEffects';
            const suffix = `${opt}${noFx ? (ru ? ' · без эффекта' : ' · no effect') : ''}`;
            detail = `«${title}»${suffix}`;
            const chosen = !separate && card && d.option && (card.options || []).find(o => (o.key || o.choice) === d.option);
            const localized = chosen && P.eventOption(card.id, chosen);
            const rules = localized?.text || (!d.decisions?.length && !chosen && card ? P.eventText(card) : '');
            const targets = eventTargets(d.steps, d.secondary);
            const bySeat = new Map();
            for (const answer of d.decisions || []) {
                // Pre-update Comet saves logged the entire menu as the label
                // of the outer “yes”. It is not a list of discarded cards.
                if (answer.label?.split(' / ').length >= 3) continue;
                const option = card?.options?.find(o => (o.key || o.choice) === String(answer.option).split('-')[0]);
                const loc = option && P.eventOption(card.id, option);
                let label = answer.label;
                if (label && card?.title === 'Comet Sighted') label = label.startsWith('Веха · ')
                    ? `${ru ? 'Веха' : 'Milestone'}: ${P.title(label.slice(7))}` : P.title(label);
                const text = label ? P.rich(label) : [P.esc(answer.option || ''), loc?.title && P.rich(loc.title)].filter(Boolean).join(' · ');
                if (!bySeat.has(answer.seat)) bySeat.set(answer.seat,[]);
                const effect = card?.title === 'Comet Sighted' && answer.option === 'A'
                    ? (ru ? 'Все игроки: −1 стабильность. Взявшая карту держава: +2 административной власти.' : 'All players: −1 stability. The active realm: +2 administrative power.') : '';
                bySeat.get(answer.seat).push(text + (effect ? `<div>${effect}</div>` : loc?.text ? `<details class="event-notes"><summary>${ru ? 'Текст варианта' : 'Option text'}</summary>${P.rich(loc.text)}</details>` : ''));
            }
            const answers = [...bySeat].map(([seat, lines]) => {
                const who = (seats || []).find(s => Number(s.seat) === Number(seat));
                return `<div class="event-decision"><b>${who?.realm ? linkRealm(who.realm) : P.esc(who?.name || 'Игрок')}</b><ul>${lines.map(l=>`<li>${l}</li>`).join('')}</ul></div>`;
            }).join('');
            const eventLink = card ? `<button type="button" class="activity-card-link" data-activity-event="${P.esc(card.id)}">«${P.esc(title)}»</button>` : P.esc('«' + title + '»');
            // Notifications summarize the recorded outcome, never the printed
            // instructions. The journal below keeps the full resolution.
            const outcomes = this._eventOutcomes(d,realmId), first = outcomes[0];
            const main = d.decisions?.find(a=>a.option && a.seat===authorSeat)?.option || d.option;
            const option = card?.options?.find(o=>(o.key || o.choice)===String(main).split('-')[0]);
            const summary = first ? first.label + ': ' + first.values.slice(0,2).join(', ') + (first.values.length>2 ? ` (+${first.values.length-2})` : '')
                : noFx ? (ru ? 'Без эффекта' : 'No effect') : option ? (ru ? 'Выбран вариант ' : 'Option selected: ') + (option.key || option.choice) : (ru ? 'Событие завершено' : 'Event resolved');
            eventNotice = {title:eventLink, summary};
            detailHtml = eventLink + P.esc(suffix) + (localized?.title ? ' · <b>' + P.rich(localized.title) + '</b>' : '')
                + (rules ? `<details class="event-notes"><summary>${ru ? 'Текст события' : 'Event text'}</summary>${P.rich(rules)}</details>` : '')
                + (answers ? `<section class="activity-event-answers"><strong>${ru ? 'Решения игроков' : 'Player decisions'}</strong>${answers}</section>` : '')
                + (targets ? '<div class="activity-targets">' + targets + '</div>' : '')
                + (d.boardChanges?.length ? `<details class="event-notes"><summary>${ru ? 'Изменения на поле и у держав' : 'Board and realm changes'}</summary>${outcomes.map(g=>`<div>${P.esc(g.label)}: ${P.esc(g.values.join(', '))}</div>`).join('')}</details>` : '');
        } else if (kind === 'eventPending') {
            const card = d.event && P.eventCard ? P.eventCard(d.event) : null;
            const title = P.title((card && card.title) || d.event || '');
            const targetSeat = (seats || []).find(s => Number(s.seat) === Number(d.seat));
            const targetName = targetSeat ? (targetSeat.realm ? P.realm(targetSeat.realm) : targetSeat.name) : '';
            const isYou = view && view.you && Number(d.seat) === Number(view.you.seat);
            detail = `«${title}»${targetName ? ` → ${ru ? 'ждёт' : 'awaits'}: ${targetName}${isYou ? (ru ? ' (вы!)' : ' (you!)') : ''}` : ''}`;
            detailHtml = card ? `<button type="button" class="activity-card-link" data-activity-event="${P.esc(d.event)}">«${P.esc(title)}»</button>${targetName ? ` → ждёт: ${P.esc(targetName)}${isYou ? ' (вы!)' : ''}` : ''}` : P.esc(detail);
        } else if (kind === 'bot') {
            const act = botActions[d.action] || '';
            headline = act ? `${ru ? 'Бот:' : 'Bot:'} ${act}` : headline;
            const labels = { War:'Объявил войну', Siege:'Осада и захват', March:'Марш армии', Recruit:'Набор войск',
                Research:'Изучил идею', Alliance:'Заключил союз', Marriage:'Заключил брак', Claim:'Получил претензию',
                Influence:'Разместил влияние', Convert:'Обратил область', Focus:'Отложил силу в фокус', Core:'Сделал область щитовой',
                Covert:'Тайное действие', Spy:'Шпионаж', ExploreClaim:'Исследовал территорию', ExploreSail:'Поход флота',
                ExploreRoll:'Бросок исследования', NavalTrade:'Морская торговля', Pass:'Пас', Defend:'Оборона',
                ClearUnrest:'Подавил беспокойство', CLEANSE_HERESY:'Борьба с ересью', 'CLEANSE HERESY':'Борьба с ересью',
                Colonize:'Колонизировал территорию', Score:'Обменял силу на престиж', Card:'Сыграл карту бота',
                EndChart:'Завершил таблицу бота', 'Papal Curia':'Действие курии', Unrest:'Беспокойство',
                Annex:'Аннексировал державу', SpendInfluence:'Разместил влияние', ScoreFocus:'Получил награду за фокус',
                Turn:'Ход бота', Explore:'Исследование', ExploreQuest:'Исследование', ExploreGain:'Нашёл территорию',
                ExploreClose:'Завершил исследование', ExploreHazard:'Опасность исследования', SpyRoll:'Бросок шпионажа',
                RAID:'Рейд на торговый узел', Naval:'Морское действие', Battle:'Бой', Diplomacy:'Дипломатия',
                Military:'Военное действие', Idea:'Изучил идею', Event:'Событие' };
            const bits = [];
            // A ship placement reads for what it is: ships built in a Sea Zone,
            // not an anonymous «did an action» with a water name attached.
            const builtShips = (d.action === 'place' || d.action === 'battle') && d.to && d.ship;
            // The place stays in the detail line: the headline is escaped as
            // plain text everywhere it renders (feed and journal), so markup
            // inside it would print as raw HTML.
            if (builtShips) { headline = 'Построил корабли'; bits.push(location(d.to) || P.esc(P.entity(d.to))); }
            else headline = labels[d.action] || (act ? `Выполнил действие: ${act}` : 'Выполнил действие');
            if (d.idea) bits.push(linkIdea(d.idea));
            if (d.card != null) bits.push('карта ' + P.esc(d.card));
            if (d.realm) bits.push(linkRealm(d.realm));
            if (d.target && typeof d.target === 'string') bits.push(linkRealm(d.target));
            const fromReserve = /^not on map$/i.test(String(d.from || '').trim());
            const toReserve = /^not on map$/i.test(String(d.to || '').trim());
            if (fromReserve && d.to && !toReserve) { headline = 'Разместил армию на карте'; bits.push(location(d.to) || P.esc(P.entity(d.to))); }
            else if (d.from) bits.push((location(d.from) || P.esc(P.entity(d.from))) + (d.to ? ' → ' + (location(d.to) || P.esc(P.entity(d.to))) : ''));
            else if (d.to && !builtShips) bits.push(location(d.to) || P.esc(P.entity(d.to)));
            if (d.area || d.where) {
                const place = d.area || d.where;
                if (/^not on map$/i.test(String(place).trim()) && d.action === 'Recruit') headline = 'Набрал войска для армии вне карты';
                else bits.push(location(place) || P.esc(P.entity(place)));
            }
            if (Array.isArray(d.provinces)) bits.push(d.provinces.map(p => location(p.name || p) || P.esc(p.name || p)).join(', '));
            if (typeof d.units === 'number') bits.push(`${P.esc(d.units)} отрядов`);
            if (d.battle === true) bits.push('начался бой');
            if (d.leader) bits.push('Лидер: ' + P.esc(P.characterName(typeof d.leader === 'string' ? d.leader : d.leader.name || '')));
            if (d.focus) bits.push('Фокус: ' + P.esc(P.entity(d.focus)));
            if (d.count != null) bits.push('Количество: ' + P.esc(d.count));
            if (d.converted?.to) bits.push('Религия: ' + P.esc(P.religion(d.converted.to).label));
            if (d.refused) bits.push('Действие не выполнено');
            detailHtml = bits.filter(Boolean).join(' · ');
            if (d.action === 'Core' && d.area) { headline = 'Сделал область'; detailHtml = (location(d.area) || P.esc(P.area(d.area))) + ' щитовой'; }
            detail = '';
        } else if (kind === 'covert' && d.covert?.bot) {
            detailHtml = linkRealm(d.covert.target);
            detail = P.realm(d.covert.target);
        } else if (kind === 'influence') {
            const entries = d.lines && typeof d.lines === 'object' ? Object.entries(d.lines) : (d.area ? [[d.area, d.count || 1]] : []);
            detailHtml = entries.map(([a, n]) => `+${n} ${linkArea(a)}`).join(', ');
            detail = entries.map(([a, n]) => `+${n} ${P.area(a)}`).join(', ');
        } else if (kind === 'declareWar' || kind === 'warOnNpr' || kind === 'war') {
            const foe = d.target || d.realm || d.npr;
            if (foe) { detailHtml = linkRealm(foe); detail = P.realm(foe); }
            if (d.casusReason) {
                const r = d.casusReason;
                const labels = { token: 'жетон повода к войне', succession: 'спорное наследование', deusVult: 'Deus Vult', claim: 'претензия', core: 'щитовая область', other: 'повод к войне' };
                const label = labels[r.type] || 'повод к войне';
                detail += ' · ' + label + (r.area ? ': ' + P.area(r.area) : '');
                detailHtml += ' · ' + P.esc(label) + (r.area ? ': ' + linkArea(r.area) : '');
            } else if (d.casus === false) { detail += ' · без повода'; detailHtml += ' · без повода'; }
        } else if (kind === 'recruit' && Array.isArray(d.lines)) {
            detail = d.lines.map(l => `+${l.count || 1} ${P.entity(l.type)} · ${P.area(l.where)}`).join(', ');
            detailHtml = d.lines.map(l => `+${P.esc(l.count || 1)} ${P.esc(P.entity(l.type))} · ${location(l.where) || P.esc(P.entity(l.where))}`).join(', ');
        } else if (kind === 'move' && (d.from || d.to)) {
            const fromReserve = /^not on map$/i.test(String(d.from || '').trim());
            const toReserve = /^not on map$/i.test(String(d.to || '').trim());
            if (fromReserve) headline = 'Разместил армию на карте';
            detailHtml = `${d.from && !fromReserve ? (location(d.from) || P.esc(P.area(d.from))) + ' → ' : ''}${d.to ? (toReserve ? 'вне карты' : location(d.to) || P.esc(P.area(d.to))) : ''}`;
            detail = `${d.from && !fromReserve ? P.area(d.from) + ' → ' : ''}${d.to ? (toReserve ? 'вне карты' : P.area(d.to)) : ''}`;
            if (d.battle) { headline = 'Марш: начался бой'; detailHtml += ' · начался бой'; }
        } else if (kind === 'diplomacy') {
            headline = 'Заключил соглашение';
            const terms = (d.types || []).map(t => t === 'marriage' ? 'династический брак' : t === 'alliance' ? 'союз' : t);
            const cities = (d.provinces || []).map(p => location(p.province) || P.esc(p.province || ''));
            detailHtml = [d.target ? linkRealm(d.target) : '', P.esc(terms.join(', ')), cities.join(', ')].filter(Boolean).join(' · ');
            detail = d.target ? P.realm(d.target) : '';
        } else if (kind === 'playCard' || kind === 'displayAction') {
            const face = cardFace(d.card), text = face ? P.cardText(face) : '';
            headline = kind === 'displayAction' ? 'Использовал действие выложенной карты' : 'Сыграл карту действия';
            detail = P.title(d.title || face?.title || d.card || '');
            const actions = { tactics:'Новаторская тактика', manpower:'Увеличить резерв', innovation:'Военные инновации', support:'Поддержать мятежников', sabotage:'Подорвать репутацию', discontent:'Посеять смуту', recruit:'Набор',
                war:'Война', influence:'Влияние', trade:'Торговля', develop:'Развитие', place:'Размещение' };
            const targetValues = (d.targetDetails || Object.values(d.targets || {}).flatMap(x => Array.isArray(x) ? x : [x])).filter(x => typeof x === 'string');
            const targets = targetValues.map(x => { const ideas = typeof EU_DATA !== 'undefined' ? [...(EU_DATA.ideas?.ideas || []), ...(EU_DATA.ideas?.ddIdeas || []), ...(EU_DATA.ideas?.governmentForms || [])] : []; return ideas.some(i => i.id === x || i.title === x) ? linkIdea(x) : location(x) || P.esc(P.entity(x)); }).join(', ');
            detailHtml = cardLink(d.card) + (d.action ? ' · действие: ' + P.esc(actions[d.action] || actions[String(d.action).split(':')[0]] || 'выбранное действие') : '')
                + (d.uses ? ' · использований: ' + P.esc(d.uses) : '') + (targets ? '<div class="activity-targets">Цели: ' + targets + '</div>' : '')
                + (text ? '<div class="activity-event-text">' + P.rich(text) + '</div>' : '')
                + (eventTargets(d.steps, d.secondary) ? '<div class="activity-targets">' + eventTargets(d.steps, d.secondary) + '</div>' : '');
        } else if (['claim', 'core', 'convert', 'naval'].includes(kind)) {
            const raw = d.area || d.where || d.to;
            detail = raw ? P.entity(raw) : ''; detailHtml = raw ? location(raw) || P.esc(detail) : '';
            if (kind === 'core' && raw) { headline = 'Сделал область'; detailHtml += ' щитовой'; }
        } else if (kind === 'rulerChange') {
            headline = d.interregnum ? 'МЕЖДУЦАРСТВИЕ · нет правителя' : 'Сменился правитель';
            detail = d.interregnum ? ((d.previous ? P.characterName(d.previous) + ' · ' : '') + 'нет правителя; действует жетон 1/1/1')
                : (d.previous ? P.characterName(d.previous) + ' → ' : '') + P.characterName(d.ruler || '');
        } else if (kind === 'leaderChange') {
            headline = d.ruler ? 'Правитель возглавил армию' : d.role === 'admiral' ? 'Назначен адмирал' : 'Назначен генерал';
            detail = P.characterName(d.name || '');
            detailHtml = P.esc(detail) + (d.where ? ' · ' + (location(d.where) || P.esc(P.entity(d.where))) : '');
        } else if (kind === 'characterDeath' || kind === 'characterIllHealth') {
            const roles = { ruler:'правитель', general:'генерал', admiral:'адмирал', advisors:'советник' };
            headline = kind === 'characterDeath' ? 'Умер персонаж' : 'Персонаж получил жетон смертности'; detail = `${roles[d.role] || d.role || ''} ${P.characterName(d.name || '')}`;
        } else if (kind === 'appoint') {
            const roles = { ruler:'правителя', general:'генерала', admiral:'адмирала', advisor:'советника' };
            headline = 'Назначил ' + (roles[d.as] || 'персонажа'); detail = P.characterName(d.name || '');
            detailHtml = P.esc(detail) + (d.where ? ' · ' + (location(d.where) || P.esc(P.entity(d.where))) : '') + (d.card ? ' · ' + cardLink(d.card) : '');
        } else if (['colonize', 'colony', 'explore', 'exploreRoll'].includes(kind)) {
            headline = kind === 'explore' ? 'Исследовал территорию' : kind === 'exploreRoll' ? 'Бросил кубик разведки' : kind === 'colonize' ? 'Колонизировал территорию' : 'Развил колонию';
            const raw = d.area || d.where; detail = raw ? P.entity(raw) : '';
            detailHtml = raw ? location(raw) || P.esc(detail) : '';
            if ((kind === 'explore' || kind === 'exploreRoll') && Number.isInteger(d.number)) {
                const hazard = d.hazard ? (ru ? 'Опасность' : 'Hazard') : (ru ? 'Без опасности' : 'No hazard');
                const outcome = raw ? (ru ? 'Открыта территория: ' : 'Discovered: ') + linkArea(raw)
                    : d.empty ? (ru ? 'Нет подходящей территории. Исследование завершено без открытия.' : 'No matching territory. Nothing discovered.')
                    : (ru ? 'Выберите территорию на карте.' : 'Choose a territory on the map.');
                detailHtml = `<span class="exploration-result"><b class="exploration-face${d.hazard ? ' hazardous' : ''}" data-exploration-face="${P.esc(d.number)}">${P.esc(d.number)}${d.hazard ? '<sup>☠</sup>' : ''}</b><span><strong data-term="act.explore" tabindex="0">${hazard}</strong>${outcome}</span></span>`;
                if (d.dip != null) detailHtml += `<small class="exploration-cost">${ru ? 'За исследование' : 'Exploration'}: ${P.mpChip('dip', d.dip)}</small>`;
            }
            if (d.colonists != null) detailHtml += ` · ${P.costHtml({colonists:d.colonists, adm:d.adm})}`;
        } else if (kind === 'fire') {
            headline = 'Освободил персонажа от должности'; detail = P.characterName(d.name || '');
        } else if (kind === 'stability') {
            headline = 'Повысил стабильность'; detail = d.stability != null ? `Теперь: ${d.stability}` : '';
        } else if (kind === 'cardinal') {
            headline = 'Изменилось число кардиналов'; detail = `${d.realm ? P.realm(d.realm) + ' · ' : ''}${d.before ?? '?'} → ${d.after ?? '?'}`;
        } else if (['relocate', 'retreat', 'disband'].includes(kind)) {
            headline = { relocate:'Переместил персонажа', retreat:'Отступил', disband:'Распустил отряды' }[kind];
            const parts = [d.name && P.esc(P.characterName(d.name)), d.from && (location(d.from) || P.esc(P.entity(d.from))),
                d.to && (location(d.to) || P.esc(P.entity(d.to))), d.where && (location(d.where) || P.esc(P.entity(d.where))),
                d.count != null && P.esc(d.count) + ' отрядов'].filter(Boolean);
            detailHtml = parts.join(' · '); detail = d.where || d.to || '';
        } else if (kind === 'peaceStep' && d.step === 'I') {
            headline = 'Шаг I · Бросок кубиков повстанцев';
            const n = (d.done || []).reduce((sum, s) => sum + (s.op === 'rebelDice' ? s.rolls.length : 0), 0);
            detail = `Кубики: ${n}`;
            detailHtml = typeof EUContentUI === 'undefined' ? P.esc(detail) : `<details><summary>${P.esc(detail)} · Результаты</summary>${EUContentUI.rebelRolls(d.done)}</details>`;
        } else if (kind === 'peaceStep' && d.step === 'H') {
            headline = 'Шаг H · Итог беспорядков';
            const changes = (d.done || []).filter(s => s.op === 'phaseUnrest' && s.province);
            detail = `Добавлено: ${changes.filter(s => !s.remove).length} · Снято: ${changes.filter(s => s.remove).length}`;
            detailHtml = P.esc(detail) + (typeof EUContentUI !== 'undefined' ? EUContentUI.unrestChanges(d.done) : '');
        } else if (kind === 'battleEnd') {
            headline = 'Бой завершён'; detail = d.where || '';
            const winner = d.winnerRealm || (d.winner != null && seats?.find(s => s.seat === d.winner)?.realm);
            const atkHits = d.atkHits ?? d.atk, defHits = d.defHits ?? d.def;
            detailHtml = [d.where && (location(d.where) || P.esc(P.entity(d.where))),
                winner ? 'Победитель: ' + linkRealm(winner) : d.rebelVictory ? 'Победитель: мятежники' : d.defLeft && !d.atkLeft ? 'Победа обороны' : 'Без победителя',
                atkHits != null && defHits != null && `Последний бросок: ${P.esc(atkHits)} / ${P.esc(defHits)} поп.`,
                d.atkLeft != null && d.defLeft != null && `В области: атака ${P.esc(d.atkLeft)}, оборона ${P.esc(d.defLeft)}`].filter(Boolean).join(' · ');
        } else if (kind === 'milestone') {
            headline = 'Достиг вехи'; detail = P.title(d.title || d.id || '');
            detailHtml = [P.esc(detail), P.milestoneRewardHtml(d.prestige, d.reward)].filter(Boolean).join(' · ');
        } else if (kind === 'mission') {
            headline = 'Выполнил миссию';
            detail = P.title(d.title || d.id || '');
            const targets = Array.isArray(d.reward) ? eventTargets(d.reward) : '';
            const bonus = d.reward?.ducats ? ` · +${P.esc(d.reward.ducats)} ${P.icon('coin')}`
                : d.reward?.power ? ' · ' + P.mpChip(d.reward.power, d.reward.amount) : '';
            detailHtml = P.esc(detail) + (d.prestige != null ? ` · престиж +${P.esc(d.prestige)}` : '') + bonus + (targets ? '<div class="activity-targets">' + targets + '</div>' : '');
        } else if (kind === 'loan' || kind === 'repay') {
            headline = kind === 'loan' ? 'Взял заём' : 'Погасил заём'; detail = d.ducats != null ? `${d.ducats} дукатов` : '';
        } else if (kind === 'swapIdea') {
            headline = 'Сменил идею'; detail = P.title(d.to || '');
            detailHtml = (d.from ? linkIdea(d.from) + ' → ' : '') + (d.to ? linkIdea(d.to) : '');
        } else if (kind === 'research') {
            headline = 'Изучил идею'; detail = P.title(d.idea || '');
            detailHtml = d.idea ? linkIdea(d.idea) : '';
        } else if (kind === 'siege') {
            headline = d.failed ? 'Осада не удалась' : 'Осада и захват';
            const names = (d.provinces || []).map(p => location(p.name || p) || P.esc(p.name || p));
            detailHtml = (d.where ? (location(d.where) || P.esc(P.entity(d.where))) : '') + (names.length ? ' · ' + names.join(', ') : '');
            detail = d.where || '';
        } else if (kind === 'alliance' || kind === 'marriage' || kind === 'subjugate') {
            headline = kind === 'alliance' ? 'Заключил союз' : kind === 'marriage' ? 'Заключил брак' : 'Подчинил державу';
            if (d.realm) { detail = P.realm(d.realm); detailHtml = linkRealm(d.realm); }
        } else if (kind === 'ruleProcedure' && d.conversion) {
            headline = 'Повстанцы после обращения'; detailHtml = this._conversionReport(d.conversion) + EUContentUI.rebelRolls(d.steps);
        } else if (kind === 'religion') {
            headline = d.action === 'convertArea' ? 'Обратил область' : 'Изменил религию';
            const place = d.area ? location(d.area) : '';
            const faith = d.to ? P.religion(d.to).label : '';
            detail = faith; detailHtml = [place, faith && P.esc(faith)].filter(Boolean).join(' · ');
            if (d.action === 'convertArea' && d.seat === view?.you?.seat && !d.rebel?.rolls?.length) detailHtml += this._conversionReport(d) + EUContentUI.rebelRolls([]);
        } else if (kind === 'draw') {
            headline = 'Взял карты действий'; detail = `${d.count || 0} карт${Array.isArray(d.cards) ? ': ' + d.cards.join(', ') : ''}`;
        } else if (kind === 'keep') {
            headline = 'Оставил карту'; detailHtml = d.paid != null ? `Уплачено: ${P.mpChip('ducats', d.paid)}` : '';
        } else if (kind === 'fight') {
            headline = 'Бой'; detail = d.where || '';
            detailHtml = d.where ? location(d.where) || P.esc(P.entity(d.where)) : '';
        } else if (d.area) {
            detail = P.entity(d.area); detailHtml = location(d.area) || P.esc(detail);
            if (d.count != null) detailHtml += ' · ' + P.esc(d.count);
        } else if (d.title) {
            detail = P.title(d.title);
        } else if (d.where) {
            detail = P.entity(d.where);
        } else if (d.to) {
            detail = P.entity(d.to);
        } else if (d.realm) {
            detail = P.realm(d.realm);
        } else if (d.phase) {
            detail = L('phase.' + d.phase) !== 'phase.' + d.phase ? L('phase.' + d.phase) : d.phase;
        }
        const publicSteps = new Set(['develop', 'province', 'unrest', 'claim', 'influence', 'faith', 'rebels', 'dnpr', 'removeHoldings', 'moveCapital', 'blockade', 'townToDnpr', 'botDevelop', 'selection']);
        const stepPlace = (Array.isArray(d.steps) ? d.steps : []).filter(step => step && publicSteps.has(step.op)).flatMap(step => Array.isArray(step.targets) ? step.targets : [step.province || step.area || step.town].filter(Boolean))[0];
        const rawPlace = (d.provinces || [])[0]?.name || stepPlace || d.area || d.where || (kind !== 'religion' ? d.to : null);
        const place = typeof rawPlace === 'string' ? rawPlace.replace(/^\d+:(?:v:\d+:|c:)?/, '').replace(/^occupied:/, '') : '';
        const city = place && geography?.provinceName?.(place, year), area = place && geography?.areaName?.(place, year), sea = place && geography?.seaName?.(place);
        const nav = (d.idea || (kind === 'swapIdea' && d.to)) ? { kind: 'idea', id: d.idea || d.to } : city ? { kind: 'city', id: city, label: P.city(city) }
            : area ? { kind: 'area', id: area, label: P.area(area) } : sea ? { kind: 'sea', id: sea, label: P.sea(sea) }
                : ['declareWar', 'warOnNpr', 'war', 'alliance', 'marriage', 'subjugate', 'diplomacy'].includes(kind) || kind === 'bot' && ['War', 'Alliance', 'Marriage'].includes(d.action)
                    ? (d.target || d.realm || d.npr ? { kind: 'realm', id: d.target || d.realm || d.npr, label: P.realm(d.target || d.realm || d.npr) } : null) : null;
        const terms = { event:'event', eventPending:'event', move:'act.move', recruit:'act.recruit', naval:'act.naval', siege:'act.siege', war:'act.declareWar', declareWar:'act.declareWar', warOnNpr:'act.declareWar', research:'idea', swapIdea:'idea', core:'core', claim:'claim', influence:'influence', fabricateClaims:'claim', religion:'stateReligion', convert:'act.convert', colonize:'act.colonize', explore:'act.explore', exploreRoll:'act.explore', diplomacy:'diplomacy', marriage:'marriage', alliance:'alliance', trade:'act.trade', tradePay:'act.trade', tradeDecline:'act.trade', tradePending:'act.trade', tradeDraw:'act.trade', tradeGold:'ducats', discard:'actionCard', playCard:'actionCard', displayAction:'actionCard', pass:'act.pass', fight:'act.fight', battleEnd:'act.fight', battle:'act.fight', loan:'loan', repay:'loan', stability:'stability', stabilityOverflow:'stability', rebels:'rebels', unrest:'unrest', appoint:'advisor', fire:'advisor', retire:'advisor', leaderChange:'army', disband:'army', characterDeath:'illHealth', characterIllHealth:'illHealth', rulerChange:'ruler', election:'ruler', mission:'mission', milestone:'milestone', peace:'act.peace', bot:'act.bot', draw:'act.draw', keep:'act.draw', focus:'monarchPower', subjugate:'vassal', surrender:'act.peace', colony:'act.colonize', relocate:'act.move', retreat:'act.retreat', papal:'catholic', cardinal:'cardinal', powerStruggle:'secondaryPowerStruggle', eventAction:'event', eventBattle:'battleAction', botPeace:'act.peace', alliedReturn:'alliance', botNaval:'act.naval', nprBattle:'npr', occupied:'occupation', scenarioResolution:'event', imperialSolidarity:'hre', nprEmperor:'hre', ruleProcedure:'ruleProcedure', peaceAftermath:'act.peace', movementResolution:'act.move', phase:'act.phase', round:'act.phase', income:'act.collect', prestige:'prestige', refresh:'influence', refreshManpower:'manpower', peaceStep:'act.peace', peacePass:'act.peace', over:'prestige', peaceDeclined:'act.peace', peaceWithdrawn:'act.peace', diplomacyDeclined:'diplomacy', diplomacyWithdrawn:'diplomacy'};
        const botTerms = { War:'act.declareWar', Siege:'act.siege', March:'act.move', Recruit:'act.recruit', Research:'idea', Alliance:'alliance', Marriage:'marriage', Claim:'claim', Influence:'influence', Convert:'act.convert', Core:'core', Focus:'monarchPower', ExploreClaim:'act.explore', ExploreSail:'act.naval', NavalTrade:'act.trade', Pass:'act.pass', Covert:'covertAction', Spy:'covertAction', Event:'event', EventPending:'event', Military:'act.fight', Battle:'act.fight', Diplomacy:'diplomacy', Diplomatic:'diplomacy', Naval:'act.naval', Trade:'act.trade', Idea:'idea', Explore:'act.explore', Colonize:'act.colonize', Admin:'adm', Peace:'act.peace', Mission:'mission', Loan:'loan',
            Defend:'act.fight', Score:'prestige', Card:'actionCard', EndChart:'act.phase', 'Papal Curia':'cardinal', Unrest:'unrest',
            Annex:'npr', SpendInfluence:'influence', ScoreFocus:'monarchPower', Turn:'act.phase', ExploreQuest:'act.explore',
            ExploreGain:'act.explore', ExploreClose:'act.explore', ExploreHazard:'act.explore', SpyRoll:'covertAction',
            RAID:'act.naval', 'CLEANSE HERESY':'act.convert', CLEANSE_HERESY:'act.convert', ClearUnrest:'unrest',
            place:'act.naval', battle:'act.fight' };
        const unrestSummary = kind === 'peaceStep' && d.step === 'H';
        const candidate = unrestSummary ? 'unrest' : kind === 'bot' ? botTerms[d.action] : terms[kind];
        const glossary = typeof EUGlossary !== 'undefined' ? EUGlossary : null;
        const term = candidate && (!glossary || glossary.resolveId(candidate)) ? candidate : 'activity';
        return { eventNotice, animateExploration: (kind === 'exploreRoll' || kind === 'explore') && Number.isInteger(d.number) && !d.usedSavedRoll, realmId: unrestSummary ? null : realmId, realmName: kind === 'phase' || unrestSummary ? '' : realmName, actorName: kind === 'phase' || unrestSummary ? '' : (seat?.name || realmName), headline, detail, detailHtml, nav, term, peace, kind, isBot: kind !== 'phase' && !unrestSummary && !!(view && view.mats && view.mats[authorSeat] && view.mats[authorSeat].bot), at: row.at, seq: row.seq };
    },

    // Older games can contain the delegated player Pass followed by botPass's
    // own entry. Keep the latter (it has the correct bot reward).
    _isNestedBotPass(row, index, log) {
        if (row?.kind !== 'pass') return false;
        return log.slice(index + 1).some(next => Number(next.seq) - Number(row.seq) <= 2
            && Number(next.seq) >= Number(row.seq) && next.kind === 'bot'
            && next.seat === row.seat && next.data?.action === 'Pass' && !next.data?.cmd);
    },

    _renderLog(view, seats) {
        const el = this.root.querySelector('[data-log]');
        if (!el) return;
        const P = EUPresentation, L = k => t(k);
        const raw = view.log || [];
        // Formatting up to 400 entries on every view is the long-game lag (e.g.
        // Napoleon Rising): skip the rebuild when the journal itself is unchanged.
        const logKey = [raw.length, raw.length ? raw[raw.length - 1].seq : '', view.you?.seat ?? '',
            typeof EUI18n !== 'undefined' ? EUI18n.lang : '', (seats || []).map(s => s.seat + ':' + (s.realm || '')).join(',')].join('|');
        if (logKey === this._logKey) return;
        this._logKey = logKey;
        // Distinct actions can have identical timestamps, kinds and names. Do
        // not collapse them: the journal is the recovery path after notifications.
        const dedup = raw.filter((row, index) => !this._isNestedBotPass(row, index, raw))
            .slice(-400).reverse().filter(row => !(row.kind === 'bot' && row.data?.cmd));
        el.innerHTML = dedup.map(row => {
            const f = this.formatLogEntry(row, seats, view);
            const shield = f.realmId ? P.shield(f.realmId, 'log-shield') : '';
            const body = f.detailHtml || P.esc(f.detail);
            return `<li data-log-seq="${P.esc(row.seq)}" class="${f.kind === 'eventPending' || f.kind === 'rulerChange' && /МЕЖДУЦАРСТВИЕ/.test(f.headline) ? 'is-pending' : ''}${f.kind === 'bot' ? ' is-bot-meta' : ''}"><span>${P.esc(f.at)}</span>${shield}<div><b>${P.esc(f.headline)}</b><small>${P.esc([f.isBot ? 'Бот' : f.actorName, f.realmName && f.realmName !== f.actorName ? f.realmName : ''].filter(Boolean).join(' · '))}${body ? (f.actorName || f.realmName ? (f.peace ? ' ↔ ' : ' · ') : '') + body : ''}</small></div></li>`;
        }).join('') || '<li class="muted">' + P.esc(L('log.empty')) + '</li>';
    },

    /** A read-only card reference, independent of the card currently being inspected. */
    openSpyNetworkReference() { return this.openCardReference('DIP-05'); },
    openCardReference(group) {
        const P = EUPresentation;
        const face = typeof EU_DATA !== 'undefined' && EU_DATA.cards?.cards?.find(c => c.group === group);
        const power = group === 'ADM-02' ? 'adm' : 'dip';
        const dialog = this._els.referenceCard, body = this._els.referenceBody;
        if (!face || !dialog || !body) return;
        this._hideCodex(true);
        const ru = P._isRu(), art = P.art(face), deck = P.decks[face.deck] || ['Diplomatic', 'quill', '#548795'];
        const text = P.cardText(face);
        const lines = Array.isArray(text) ? text : String(text || '').split('\n');
        const rules = lines.map(line => {
            const match = String(line).match(/^-\s*\*\*(\d+|X)\s*—\s*(.+?)\*\*(.*)$/);
            return `<p>${match ? P.mpChip('dip', match[1]) + ' ' + P.rich('**' + match[2] + '**' + match[3]) : P.rich(line)}</p>`;
        }).join('');
        const cost = face.cost || {};
        body.innerHTML = `<div class="card-detail" style="--deck:${P.esc(deck[2])}"><div class="detail-illustration ${art ? '' : 'engraved'}">${art ? `<img src="${P.esc(art)}" alt="">` : P.icon(deck[1])}<div class="detail-heading"><span class="detail-deck">${P.icon(deck[1])}${P.esc(P.deckLabel(face.deck))} · ${P.mpChip(power, cost[power] || 0)}</span><span class="eyebrow">${P.esc(face.group)} · ${P.esc(P.cardType(face.type))}</span><h2 id="eu-reference-card-title">${P.esc(P.title(face.title))}</h2><p class="original-title">${P.esc(face.title)}</p></div></div><div class="detail-copy"><p class="reference-card-note">${ru ? 'Справочная копия карты действия — не означает, что она есть у вас в руке или в игре.' : 'Reference copy of an action card; this does not mean you hold it or have it in play.'}</p><div class="rules-text">${rules}</div><div class="card-uses"><b>${ru ? 'Использований' : 'Uses'}: ${P.esc(face.uses)}</b><span>${ru ? 'Стоимость каждого действия указана в очках власти; использование расходуется отдельно.' : 'Each action costs the indicated monarch power and consumes uses separately.'}</span></div></div></div>`;
        if (!dialog.open) dialog.showModal();
    },

    /** Public cards can be inspected even after leaving another player's display. */
    openActivityCard(id) {
        const P = EUPresentation, face = typeof EU_DATA !== 'undefined' && EU_DATA.cards?.cards?.find(c => c.id === id);
        if (!face) return this.toast('Описание карты не найдено');
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<div class="help-content"><span class="eyebrow">Карта действия · ${P.esc(face.id)}</span><h2 id="eu-dialog-title">${P.esc(P.title(face.title))}</h2><div class="rules-text">${P.rich(P.cardText(face))}</div></div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    _eventPickerBadge(record) {
        const P = EUPresentation;
        return `<span class="event-picker-badge">${t('events.pickedBy')} ${P.shield(record.realm, 'mini-shield')}${P.esc(P.realm(record.realm))}</span>`;
    },
    openActivityEvent(id) {
        const P = EUPresentation, card = P.eventCard && P.eventCard(id);
        if (!card) return this.toast('Описание события не найдено');
        const record = this._playedEvents?.find(r => r.id === id), choices = record?.choices || [];
        const selected = P._isRu() ? 'Выбрано' : 'Chosen';
        const options = (card.options || []).map(opt => {
            const key = opt.key || opt.choice, loc = P.eventOption(id, opt);
            const matches = choices.filter(c => c.option === key || c.option?.split('-')[0] === key);
            return `<div class="event-reference-option${matches.length ? ' event-selected' : ''}"><b>${P.esc(key)} · ${P.rich(loc.title || '')}</b><p>${P.rich(loc.text || '')}</p>${matches.length ? `<strong>✓ ${selected}: ${matches.map(c=>P.esc(P.realm(c.realm))).join(', ')}</strong>` : ''}</div>`;
        }).join('');
        // Some collective cards print a single paragraph instead of A/B rows.
        const details = choices.filter(c => c.label || !(card.options || []).some(o => (o.key || o.choice) === c.option?.split('-')[0])).map(c =>
            `<div class="event-selected">✓ ${P.esc(P.realm(c.realm))}: ${P.rich(c.label || c.option || '')}</div>`).join('');
        this._lastFocus = typeof document !== 'undefined' ? document.activeElement : null;
        this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<div class="help-content"><span class="eyebrow">${P._isRu() ? 'Событие' : 'Event'}</span><h2 id="eu-dialog-title">${P.esc(P.title(card.title || card.id))}</h2>${record ? this._eventPickerBadge(record) : ''}<div class="rules-text">${P.rich(P.eventText(card))}${options}${details}</div></div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    /** Open a public Idea by id or printed title, even after it leaves the display. */
    openActivityIdea(id) {
        const P = EUPresentation, data = typeof EU_DATA !== 'undefined' ? EU_DATA.ideas : null;
        const faces = [...(data?.ideas || []), ...(data?.ddIdeas || []), ...(data?.governmentForms || [])];
        const face = faces.find(f => f.id === id || f.title === id);
        if (!face) return this.toast('Описание идеи не найдено');
        const loc = P.idea(face);
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<div class="help-content"><span class="eyebrow">Идея · ${P.esc(face.id)}</span><h2 id="eu-dialog-title">${P.esc(loc.title)} ${face.basic ? '<span class="idea-basic" data-term="basicIdea" tabindex="0">Базовая идея ⓘ</span>' : ''}</h2>${this._ideaShields(this._view, face.id)}<div class="rules-text">${P.ideaSectionsHtml(face)}</div></div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    pushBotFeed(entry) {
        const el = this._els && this._els.botFeed;
        if (!el || !entry || this._lobbyVisible) return;
        const id = String(this._activityCounter = (this._activityCounter || 0) + 1);
        this._botFeedItems = this._botFeedItems || [];
        const item = { id, entry, remaining: 10000, timer: null, paused: false, fading: false };
        this._botFeedItems.push(item);
        this._scheduleActivity(item);
        if (this._botFeedItems.length > 100) clearTimeout(this._botFeedItems.shift().timer);
        this._drawBotFeed();
        // Animate the server result once, never roll client-side or replay it in the journal.
        if (entry.animateExploration && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            el.querySelector?.(`[data-activity-item="${id}"] .exploration-face`)?.animate?.([
                {transform:'translateY(-4px) rotate(-80deg)'}, {transform:'rotate(12deg)'}, {transform:'rotate(0)'}
            ], {duration:420, easing:'ease-out'});
        }
    },
    _scheduleActivity(item) {
        clearTimeout(item.timer);
        if (item.entry.kind === 'event') return; // Keep the decisions available until dismissed.
        item.deadline = Date.now() + item.remaining;
        item.timer = setTimeout(() => this._fadeActivity(item.id), item.remaining);
        if (item.timer && typeof item.timer.unref === 'function') item.timer.unref();
    },
    _fadeActivity(id) {
        const item = (this._botFeedItems || []).find(it => it.id === String(id));
        if (!item || item.paused) return;
        item.fading = true; item.remaining = 0;
        const el = this._els?.botFeed?.querySelector?.(`[data-activity-item="${item.id}"]`);
        if (el?.classList) el.classList.add('is-fading');
        item.timer = setTimeout(() => this._dismissActivity(id), 350);
        if (item.timer && typeof item.timer.unref === 'function') item.timer.unref();
    },
    _pauseActivity(id) {
        const item = (this._botFeedItems || []).find(it => it.id === String(id));
        if (!item || item.paused) return;
        clearTimeout(item.timer); item.paused = true;
        if (item.timer) item.remaining = item.fading ? 1000 : Math.max(0, item.deadline - Date.now());
        item.fading = false;
        this._els?.botFeed?.querySelector?.(`[data-activity-item="${item.id}"]`)?.classList?.remove('is-fading');
    },
    _resumeActivity(id) {
        const item = (this._botFeedItems || []).find(it => it.id === String(id));
        if (!item || !item.paused) return;
        item.paused = false; this._scheduleActivity(item);
    },
    _activityPointer(event, entering) {
        const itemOf = node => {
            if (!node || typeof node.closest !== 'function') return null;
            const item = node.closest('[data-activity-item]');
            if (item) return item.dataset.activityItem;
            const tip = this._els?.codexTip;
            if (tip && (node === tip || tip.contains?.(node))) return this._tipAnchor?.closest?.('[data-activity-item]')?.dataset.activityItem || null;
            return null;
        };
        const from = itemOf(event.target), to = itemOf(event.relatedTarget);
        if (from && from !== to) entering ? this._pauseActivity(from) : this._resumeActivity(from);
    },
    _dismissActivity(id) {
        this._botFeedItems = (this._botFeedItems || []).filter(it => { if (it.id !== String(id)) return true; clearTimeout(it.timer); return false; });
        this._drawBotFeed();
    },
    _drawBotFeed() {
        const el = this._els && this._els.botFeed;
        if (!el) return;
        const list = this._botFeedItems || [];
        if (!list.length) { el.hidden = true; el.innerHTML = ''; return; }
        const P = EUPresentation;
        // Keep hovered elements (and their tooltip anchors) alive across incoming notices.
        const retained = this._activityCollapsed ? [] : list.filter(it => it.paused).map(it => [it.id, el.querySelector?.(`[data-activity-item="${it.id}"]`)]).filter(([, node]) => node);
        for (const item of (this._activityCollapsed ? list : list.slice(0,-2))) if (item.paused) this._resumeActivity(item.id);
        const toolbar = `<div class="activity-toolbar"><button type="button" data-activity-toggle="1">${this._activityCollapsed ? 'Показать' : 'Свернуть'} уведомления (${list.length})</button><button type="button" data-open-log-tab="1">Журнал</button><button type="button" data-activity-clear="1" title="Очистить только уведомления; записи останутся в журнале">Очистить</button></div>`;
        el.innerHTML = toolbar + (this._activityCollapsed ? '' : list.slice(-2).reverse().map(({ id, entry: f }) => {
            const actor = f.isBot ? `Бот ${f.realmName || f.actorName || ''}`
                : [f.actorName, f.realmName && f.realmName !== f.actorName ? f.realmName : ''].filter(Boolean).join(' · ') || 'Игра';
            if (f.eventNotice) {
                const who = (f.isBot ? (P._isRu() ? 'Бот · ' : 'Bot · ') : '') + (f.realmName || f.actorName || actor);
                return `<article data-activity-item="${P.esc(id)}" class="bot-feed-item event-toast">
                    ${f.realmId ? P.shield(f.realmId,'mini-shield') : ''}<div class="activity-copy"><small>${P.esc(who)}</small> ${f.eventNotice.title}
                    ${f.eventNotice.summary ? `<div class="event-toast-summary">${P.esc(f.eventNotice.summary)}</div>` : ''}</div>
                    <button class="event-toast-log" type="button" data-open-log-tab="1" data-log-seq="${P.esc(f.seq)}">${P._isRu() ? 'Итог' : 'Result'}</button>
                    <button type="button" class="activity-close" data-activity-dismiss="${P.esc(id)}" aria-label="Закрыть уведомление">×</button></article>`;
            }
            let detail = (f.kind === 'peaceStep' && f.term === 'unrest' ? P.esc(f.detail) : f.detailHtml || P.esc(f.detail || ''));
            const nav = f.nav?.kind === 'idea' ? `data-activity-idea="${P.esc(f.nav.id)}"`
                : f.nav ? `data-map-kind="${P.esc(f.nav.kind)}" data-map-id="${P.esc(f.nav.id)}" data-map-label="${P.esc(f.nav.label || f.nav.id)}"` : 'data-open-log-tab="1"';
            const coreWord = f.term === 'core' && /щитовой/.test(detail);
            if (coreWord) detail = detail.replace(/щитовой/, `<span class="activity-word" data-term="core" tabindex="0">щитовой</span>`);
            const headline = P.esc(f.kind === 'phase' ? f.headline : f.headline.charAt(0).toLocaleLowerCase() + f.headline.slice(1));
            return `<article data-activity-item="${P.esc(id)}" class="bot-feed-item${(this._botFeedItems.find(it => it.id === id)?.fading ? ' is-fading' : '')}${f.kind === 'eventPending' || f.kind === 'rulerChange' && /МЕЖДУЦАРСТВИЕ/.test(f.headline) || f.kind === 'characterDeath' ? ' is-urgent' : ''}">
                ${f.realmId ? P.shield(f.realmId, 'mini-shield') : ''}<div class="activity-copy">${f.kind === 'phase' ? '' : `<button type="button" class="activity-head" ${nav}><b>${P.esc(actor)}</b></button> `}${coreWord ? headline : `<span class="activity-word" data-term="${P.esc(f.term || 'activity')}" tabindex="0">${headline}</span>`}${detail ? `<span class="activity-detail"> ${detail}</span>` : ''}</div>
                <button type="button" class="activity-close" data-activity-dismiss="${P.esc(id)}" aria-label="Закрыть уведомление">×</button></article>`;
        }).join(''));
        for (const [id, node] of retained) el.querySelector?.(`[data-activity-item="${id}"]`)?.replaceWith(node);
        el.hidden = false; this._positionActivityFeed();
    },
    _positionActivityFeed() {
        const feed = this._els?.botFeed, guide = this._els?.guide, waitBar = this._els?.waitBar;
        if (!feed || !feed.style) return;
        const bottom = guide && !guide.hidden && typeof guide.getBoundingClientRect === 'function' ? guide.getBoundingClientRect().bottom : 0;
        const waitBottom = waitBar && !waitBar.hidden && typeof waitBar.getBoundingClientRect === 'function' ? waitBar.getBoundingClientRect().bottom : 0;
        let top = Math.max(96, Math.ceil(bottom + 8), Math.ceil(waitBottom + 8));
        const toast = this._els.toast;
        if (toast?.style) {
            const stacked = !feed.hidden && toast.classList.contains('show') && !toast.classList.contains('is-bottom');
            toast.style.top = stacked ? top + 'px' : '';
            if (stacked) top += toast.offsetHeight + 6;
        }
        feed.style.top = top + 'px';
        feed.style.maxHeight = `min(44vh, calc(100vh - ${top + 12}px))`;
    },

    showLobby(view, connected) {
        if (this._inShowLobby) return;
        this._inShowLobby = true;
        try { this._showLobby(view, connected); } finally { this._inShowLobby = false; }
    },
    _inviteLink(code) {
        if (!/^[A-Z0-9]{4}$/.test(String(code || '')) || typeof location === 'undefined') return '';
        try {
            const url = new URL(location.href); url.search = ''; url.hash = '';
            url.searchParams.set('room', code); return url.href;
        } catch { return ''; }
    },
    _renderInvite(code) {
        const els = this._els || {}; if (!els.invite || !els.inviteUrl) return;
        const link = this._inviteLink(code); els.invite.hidden = !link; els.inviteUrl.value = link;
        if (els.inviteNote) els.inviteNote.textContent = link && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname)
            ? 'Этот адрес доступен только на вашем устройстве. Откройте игру по сетевому адресу, доступному другим игрокам.' : '';
    },
    async copyInvite() {
        const input = this._els?.inviteUrl, text = input?.value; if (!text) return;
        try {
            if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) throw Error('clipboard unavailable');
            await navigator.clipboard.writeText(text); this.toast('Ссылка скопирована');
        } catch {
            if (typeof input.focus === 'function') input.focus();
            if (typeof input.select === 'function') input.select();
            this.toast('Выделите и скопируйте ссылку');
        }
    },
    _showLobby(view, connected) {
        const L = (key, vars) => t(key, vars);
        if (!this._els.lobby) return;
        this._lobbyView = view; this._lobbyConnected = connected;
        const lobby = !view || view.phase === 'lobby'; this._lobbyVisible = lobby;
        const P = EUPresentation, seats = view && view.seats || [], mine = seats.find(s => s.you), host = mine && mine.host;
        // Mission picks and the rest of a Realm's setup happen over the open
        // map, after the lobby: the stage needs a seated Realm in a live room.
        if (view?.resume || !lobby || !connected || !mine || !mine.realm || view.opts?.scenario !== this._scenarioChoice) this._setupStage = false;
        const stage = lobby && !!this._setupStage;
        this._els.lobby.hidden = !lobby || stage; this.root.classList.toggle('in-lobby', lobby && !stage);
        this.root.classList.toggle('in-setup', stage);
        if (this._els.setupStage) this._els.setupStage.hidden = !stage;
        this._renderMissionPick(view, connected, mine);
        const resumeBox = this.root.querySelector('[data-resume-lobby]');
        this._els.lobby.classList?.toggle('resume-mode', !!view?.resume);
        if (resumeBox) resumeBox.hidden = !view?.resume;
        if (view?.resume) {
            resumeBox.innerHTML = EUContentUI.resumeLobby(view, connected);
            this._els.lobbyStatus.textContent = connected ? 'Комната ' + EUNet.code : 'Ожидаем соединения…';
            this._renderInvite(connected && view.resume.slots.length > 1 ? EUNet.code : null);
            return;
        }
        if (!lobby) return;
        if (view?.opts?.scenario && (!this._scenarioChoice || (mine && !host))) {
            this._scenarioChoice = view.opts.scenario;
            if (this._scenarioFilter !== 'all') {
                this._scenarioFilter = 'all';
                this._syncScenarioSelect(this._playableScenarios());
            }
        }
        const scenario = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        const online = typeof EUNet !== 'undefined' && EUNet.state === 'on';
        const hasRoom = connected && !!mine, supported = view?.opts?.scenario === this._scenarioChoice;
        const choice = hasRoom && supported && view.missionChoice;
        if (this._missionPending && (!hasRoom || this._missionPending.realm !== mine.realm
            || JSON.stringify(this._missionPending.ids) === JSON.stringify(choice && choice.chosen))) this._missionPending = null;
        const busy = this._lobbyBusy || !!this._missionPending;
        // Lock only while you sit in someone else's room — with no room yet
        // (host unknown) the Scenario card stays yours to browse.
        this._scenarioLocked = busy || !!(hasRoom && !host);
        this._renderScenarioFilters();
        this._renderScenarioList();
        // The Scenario card (and the map preview it triggers) must not keep the
        // buttons below from being rendered.
        try { this._renderScenario(); } catch (e) { console.error('scenario card', e); }
        const needMissions = false; // chosen at the table, before the Realm's first Action
        // Extra setup Power is placed at the table, with the starting Missions.
        const needSetup = !!(hasRoom && supported && view.provinceChoice?.picked === null);
        this._renderSetup(view, busy);
        this._els.lobbyStatus.innerHTML = `<i class="${online ? 'online' : ''}"></i><span>${hasRoom ? L('lobby.room', { code: P.esc(EUNet.code) }) + ' · ' + (supported ? P.esc(this._scenarioChoice) + ' · ' + (scenario ? scenario.realms.length : 0) + ' ' + L('lobby.seats') : L('lobby.scenarioNotChosen')) : online ? L('lobby.serverReady') : L('lobby.waiting')}</span>`;
        this._renderInvite(hasRoom ? EUNet.code : null);
        this._els.lobbyScenario.value = this._scenarioChoice || '';
        this._els.lobbyScenario.disabled = this._scenarioLocked;
        this._els.lobbyScenarioApply.hidden = !hasRoom || supported || !host || !this._scenarioChoice;
        this._els.lobbyScenarioApply.disabled = busy;
        const needStage = needMissions || needSetup;
        this._els.lobbyStart.disabled = !online || busy || !!(hasRoom && !host) || !this._scenarioChoice;
        this._els.lobbyStart.title = !online ? 'Нет соединения с сервером.' : hasRoom && !host ? L('lobby.hostStarts') : '';
        const caption = busy ? L('lobby.busy') : !this._scenarioChoice ? L('lobby.waitingScenario') : hasRoom && !host ? L('lobby.waitLeader')
            : needStage ? L('lobby.toSetup') : hasRoom && supported && mine.realm ? L('lobby.starting', { scenario: this._scenarioChoice }) : L('lobby.prepare', { scenario: this._scenarioChoice });
        this._els.lobbyStart.innerHTML = caption + P.icon('arrow');
        this._els.lobbyReady.hidden = !hasRoom || !!host;
        this._els.lobbyReady.disabled = busy || !hasRoom || !mine?.realm || !supported;
        this._els.lobbyReady.title = !supported ? 'Дождитесь выбора сценария организатором.' : !mine?.realm ? 'Сначала выберите свою державу.' : '';
        this._els.lobbyReady.textContent = mine && mine.ready ? L('lobby.notReady') : needStage ? L('lobby.toSetup') : L('lobby.ready');
        if (stage) this._renderSetupStage(view, mine, host, busy, needMissions, needSetup, choice);
        this._els.lobbyCreate.disabled = !online || busy || hasRoom;
        this._els.lobbyCreate.title = !online ? 'Нет соединения с сервером.' : hasRoom ? 'Вы уже в комнате.' : '';
        this._els.lobbyRealm.disabled = busy || !!(hasRoom && !supported && !host);
        this._els.lobbyName.disabled = busy;
        const taken = new Set(seats.filter(s => !s.you && s.realm).map(s => s.realm));
        const requiredBots = scenario ? scenario.requiredBots || [] : [];
        for (const option of this._els.lobbyRealm.options) {
            const isDnpr = !!option.dataset.dnpr;
            option.disabled = isDnpr || taken.has(option.value) || requiredBots.includes(option.value);
            option.textContent = this._lobbyRealmName(option.value) + (isDnpr ? L('lobby.dnprTag') : requiredBots.includes(option.value) ? L('lobby.botTag') : taken.has(option.value) ? L('lobby.takenTag') : '');
        }
        this.root.querySelectorAll('[data-realm-pick]').forEach(b => {
            const isDnpr = b.classList.contains('dnpr-pick');
            b.disabled = isDnpr
                ? (b.classList.contains('dnpr-forced') || this._els.lobbyRealm.disabled || !!(hasRoom && !host))
                : (this._els.lobbyRealm.disabled || taken.has(b.dataset.realmPick) || scenario.requiredBots?.includes(b.dataset.realmPick));
            b.title = isDnpr
                ? (b.classList.contains('dnpr-forced') ? L('lobby.dnprForced') : b.classList.contains('dnpr-on') ? L('lobby.dnprOn') : L('lobby.dnprOff'))
                : requiredBots.includes(b.dataset.realmPick) ? 'В этом сценарии за державу играет бот.' : taken.has(b.dataset.realmPick) ? L('lobby.occupied') : P.realm(b.dataset.realmPick);
            if (b.disabled && !busy && hasRoom && !host && (!supported || isDnpr && !b.classList.contains('dnpr-forced'))) b.title = 'Настройки сценария меняет организатор.';
        });
        if (supported && mine && mine.realm && mine.realm !== this._realmChoice) this._chooseRealm(mine.realm, false);
        else if (!mine?.realm && taken.has(this._realmChoice)) {
            const available = [...this._els.lobbyRealm.options].find(o => !o.disabled);
            if (available) this._chooseRealm(available.value, false);
        }
        this._els.lobbySeats.innerHTML = hasRoom ? seats.map(s => `<div>${s.realm ? P.shield(s.realm) : P.icon('reserve')}<span>${P.esc(s.name || L('lobby.player')) }<small>${s.realm ? P.esc(P.realm(s.realm)) : L('lobby.seatChoose')}</small></span><em>${s.you ? L('lobby.seatYou') : ''}${s.ready ? L('lobby.seatReady') : ''}</em></div>`).join('') : '';
        this.root.querySelector('[data-solo-note]').textContent = hasRoom && !host
            ? L('lobby.setupReady') : L('lobby.soloCount', { realms: scenario ? scenario.realms.length : 0 });
    },
    _lobbyRealmName(id) {
        const sc = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        return sc?.rules?.realmNames?.[id] || EUPresentation.realm(id);
    },
    _playableScenarios() {
        // QA scenarios (EUQaScenarios.js) appear only when the page is opened with ?qa=1.
        const qa = typeof location !== 'undefined' && new URLSearchParams(location.search).get('qa') === '1';
        return typeof EU_DATA !== 'undefined' && EU_DATA.scenarios
            ? EU_DATA.scenarios.scenarios.filter(s => /^S[1-4]-/.test(s.id) || (qa && s.qa === true)) : [];
    },
    _filteredScenarios(filter) {
        const active = filter !== undefined ? filter : this._scenarioFilter;
        const all = this._playableScenarios();
        if (!active || active === 'all') return all;
        const meta = EUPresentation.scenarioMeta || {};
        return all.filter(s => (meta[s.id]?.tags || []).includes(active));
    },
    _setScenarioExpanded(expanded) {
        const button = this._els.scenarioExpand;
        const panel = button.closest('.lobby-panel');
        // Keep the existing frame; only redistribute the space inside it.
        if (expanded) panel.style.setProperty('--catalog-height', `${panel.getBoundingClientRect().height}px`);
        panel.classList.toggle('scenario-expanded', expanded);
        if (!expanded) panel.style.removeProperty('--catalog-height');
        button.setAttribute('aria-expanded', String(expanded));
        button.dataset.i18nAria = expanded ? 'scenario.collapse' : 'scenario.expand';
        button.setAttribute('aria-label', t(button.dataset.i18nAria));
        const list = this._els.scenarioList;
        const selected = list.querySelector('[aria-pressed="true"]');
        if (selected) {
            const row = selected.getBoundingClientRect(), box = list.getBoundingClientRect();
            if (row.top < box.top) list.scrollTop += row.top - box.top;
            else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom;
        }
        (expanded ? selected || this._els.scenarioList.querySelector('button:enabled') || button : button).focus({preventScroll:true});
    },
    _setScenarioFilter(filter) {
        if (this._scenarioLocked) return;
        const next = (this._scenarioFilter === filter && filter !== 'all') ? 'all' : filter;
        this._scenarioFilter = next;
        const list = this._filteredScenarios(next);
        this._syncScenarioSelect(list);
        this._scenarioListKey = '';
        this._renderScenarioFilters();
        this._renderScenarioList(list);
        if (this._scenarioChoice && list.length && !list.some(s => s.id === this._scenarioChoice)) {
            this._selectScenario(list[0].id, true);
        }
    },
    /** The year the chosen Scenario starts in (1444 for the unnamed table). */
    _scenarioStartYear() {
        const sc = typeof EU_DATA !== 'undefined' && EU_DATA.scenarios
            ? (EU_DATA.scenarios.scenarios || []).find(s => s.id === this._scenarioChoice) : null;
        return (sc && sc.startYear) || 1444;
    },
    /** The lobby heading line: «Европа, {year} год…» follows the Scenario. */
    _lobbySubtitle() {
        return t('lobby.subtitle').replace('{year}', String(this._scenarioStartYear()));
    },
    _repaintSubtitle() {
        const el = this.root && this.root.querySelector ? this.root.querySelector('[data-i18n-html="lobby.subtitle"]') : null;
        if (el) el.innerHTML = this._lobbySubtitle();
    },
    _selectScenario(id, notify = true) {
        if (!id || this._scenarioLocked) return;
        const sc = this._playableScenarios().find(s => s.id === id);
        if (!sc) return;
        const changed = this._scenarioChoice !== id;
        if (changed) this._variantChoice = [];
        this._scenarioChoice = id;
        if (this._els.lobbyScenario) this._els.lobbyScenario.value = id;
        this._scenarioListKey = '';
        this._renderScenario();
        this._renderScenarioList();
        // The start button and the status line name the chosen Scenario.
        if (changed && this._lobbyVisible && !this._inShowLobby) this.showLobby(this._lobbyView, this._lobbyConnected);
        if (changed && notify && this._onLobby) {
            this._onLobby('scenario', { scenario: this._scenarioChoice, realm: this._realmChoice, variants: this._variantChoice || [], dnprs: this._dnprsPayload(), optionalRules: this._optionalRulesPayload() });
        }
    },
    _syncScenarioSelect(list) {
        const sel = this._els && this._els.lobbyScenario;
        if (!sel) return;
        const P = EUPresentation;
        sel.innerHTML = '';
        if (Array.isArray(/** @type {any} */ (sel).children)) /** @type {any} */ (sel).children.splice(0);
        for (const s of list) {
            const option = document.createElement('option');
            option.value = s.id;
            option.textContent = s.id + ' · ' + P.scenario(s.id, s.title);
            sel.appendChild(option);
        }
        if (list.some(s => s.id === this._scenarioChoice)) sel.value = this._scenarioChoice;
    },
    _renderScenarioFilters() {
        const el = this._els && this._els.scenarioFilters;
        if (!el) return;
        const P = EUPresentation, idx = !P._isRu || P._isRu() ? 0 : 1;
        const all = this._playableScenarios(), meta = P.scenarioMeta || {};
        const filters = P.scenarioFilters || [];
        const locked = !!this._scenarioLocked;
        el.innerHTML = filters.map(f => {
            const count = f.id === 'all' ? all.length : all.filter(s => (meta[s.id]?.tags || []).includes(f.id)).length;
            const label = f.label[idx] || f.label[0];
            const active = this._scenarioFilter === f.id;
            return `<button type="button" class="scenario-chip" data-scenario-filter="${P.esc(f.id)}" aria-pressed="${active}" ${locked ? 'disabled' : ''}><span>${P.esc(label)}</span><em>${count}</em></button>`;
        }).join('');
    },
    _renderScenarioList(forcedList) {
        const el = this._els && this._els.scenarioList;
        if (!el) return;
        const P = EUPresentation, L = (k, v) => t(k, v);
        const lang = typeof EUI18n !== 'undefined' ? EUI18n.lang : 'ru';
        const all = this._playableScenarios();
        const list = forcedList || this._filteredScenarios();
        if (this._els.scenarioCount) this._els.scenarioCount.textContent = `${list.length} / ${all.length}`;
        const key = `${this._scenarioFilter}|${this._scenarioChoice}|${lang}|${this._scenarioLocked ? 1 : 0}`;
        if (key === this._scenarioListKey) return;
        this._scenarioListKey = key;
        if (!list.length) {
            el.innerHTML = `<div class="scenario-empty"><span>${P.esc(L('scenario.empty'))}</span><button type="button" data-scenario-filter="all">${P.esc(L('scenario.resetFilter'))}</button></div>`;
            return;
        }
        const locked = !!this._scenarioLocked;
        el.innerHTML = list.map(s => {
            const info = P.scenarioInfo ? P.scenarioInfo(s.id) : null;
            const title = P.scenarioShortTitle ? P.scenarioShortTitle(s.id, s.title) : P.scenario(s.id, s.title);
            const active = s.id === this._scenarioChoice;
            const meta = P.scenarioMeta[s.id];
            const players = meta?.playerRange?.join('–') ?? s.players;
            const rounds = meta?.roundRange?.join('–') ?? s.rounds;
            const stats = L('scenario.catalogStats', { players, rounds });
            return `<button type="button" class="scenario-opt" data-scenario-pick="${P.esc(s.id)}" aria-pressed="${active}" ${locked ? 'disabled' : ''}>
                <span class="scenario-opt-top"><span class="scenario-opt-code">${P.esc(s.id)}</span><b class="scenario-opt-title">${P.esc(title)}</b><span class="scenario-opt-stat">${P.esc(stats)}</span></span>
                ${info ? `<span class="scenario-opt-sub"><em class="scenario-badge">${P.esc(info.badge)}</em><span>${P.esc(info.hook)}</span></span>` : ''}
            </button>`;
        }).join('');
    },
    _scenarioAgeText(sc) {
        const L = k => t(k), roman = ['', 'I', 'II', 'III', 'IV'];
        const ages = Array.isArray(sc.eventDecks) && sc.eventDecks.length
            ? sc.eventDecks.map(d => Number(d.age)).filter(Boolean)
            : [Number(sc.startAge) || 1];
        const first = Math.min(...ages), last = Math.max(...ages);
        return first === last
            ? `${L('scenario.age')} ${roman[first] || first}`
            : `${L('scenario.ages')} ${roman[first] || first}–${roman[last] || last}`;
    },
    _renderScenario() {
        const L = (key, vars) => t(key, vars);
        const P0 = EUPresentation;
        const sc = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        if (!sc) {
            // No Scenario chosen yet: the table waits for the choice instead of
            // showing a guessed Realm roster and a description of nothing.
            const intro = this.root.querySelector('.realm-introduction');
            if (intro) intro.style.display = 'none';
            const choices = this.root.querySelector('.realm-choices');
            if (choices) choices.innerHTML = `<p class="lobby-waiting">${P0.esc(L('lobby.waitingScenario'))}</p>`;
            const capB = this.root.querySelector('.lobby-caption b');
            if (capB) capB.textContent = L('lobby.waitingScenario');
            const capS = this.root.querySelector('.lobby-caption small');
            if (capS) capS.textContent = '';
            if (this._els.lobbyBrief) this._els.lobbyBrief.innerHTML = '';
            const bgBtn = this.root.querySelector('[data-lobby-background]');
            if (bgBtn) bgBtn.hidden = true;
            const panel = this.root.querySelector('[data-lobby-background-panel]');
            if (panel) panel.hidden = true;
            for (const sel of ['#eu-scenario-variants', '#eu-scenario-dnprs', '#eu-scenario-optional']) {
                const box = this.root.querySelector(sel); if (box) box.hidden = true;
            }
            this._renderedScenario = '';
            if (this._onLobby) this._onLobby('preview', null);
            return;
        }
        const intro0 = this.root.querySelector('.realm-introduction');
        if (intro0) intro0.style.display = '';
        const bgBtn0 = this.root.querySelector('[data-lobby-background]');
        if (bgBtn0) bgBtn0.hidden = false;
        if (P0.setSide1618) P0.setSide1618(Number(sc.startYear) >= 1618);
        const P = EUPresentation, info = P.scenarioInfo ? P.scenarioInfo(sc.id) : null;
        const plural = (n, few, many) => (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? few : many;
        const roundsLabel = `${sc.rounds} ${plural(sc.rounds, L('scenario.roundsFew'), L('scenario.rounds'))}`;
        const realmsLabel = `${sc.realms.length} ${plural(sc.realms.length, L('scenario.realmsFew'), L('scenario.realms'))}`;
        const ageLabel = this._scenarioAgeText(sc);
        const title = P.scenarioShortTitle ? P.scenarioShortTitle(sc.id, sc.title) : P.scenario(sc.id, sc.title);
        this.root.querySelector('.edition-label').textContent = String(sc.startYear);
        // The heading's year follows the Scenario too: «Европа, 1618 год…».
        this._repaintSubtitle();
        // The panel carries no essay: the facts line and the hook go to the
        // "about the game" caption on the left; the long summary is gone.
        const note = this.root.querySelector('#eu-scenario-note');
        if (note) { note.innerHTML = ''; note.hidden = true; }
        this._els.lobbyScenarioApply.textContent = L('lobby.apply', { scenario: sc.id });
        this.root.querySelector('.lobby-caption small').textContent = `${sc.id} · ${title} · ${sc.startYear} · ${ageLabel} · ${roundsLabel} · ${realmsLabel}`;
        const capBold = this.root.querySelector('.lobby-caption b');
        if (capBold && info) capBold.textContent = info.hook;
        const brief = P.scenarioBrief ? P.scenarioBrief(sc.id) : null;
        if (this._els.lobbyBrief) this._els.lobbyBrief.innerHTML = brief ? `<div class="brief-goal"><span>${P.esc(L('lobby.goal'))}</span><b>${P.rich(brief.goal)}</b></div>${brief.rules.length ? `<div class="brief-rules"><span>${P.esc(L('lobby.specialRules'))}</span><ul>${brief.rules.map(r => `<li>${P.rich(r)}</li>`).join('')}</ul></div>` : `<div class="brief-rules"><span>${P.esc(L('lobby.specialRules'))}</span><p>${P.esc(L('lobby.noSpecialRules'))}</p></div>`}${sc.rules && sc.rules.board === 'hre-italy' ? `<div class="brief-rules"><span>${P.esc(L('lobby.boardHre'))}</span><p><span data-term="hreItalyBoard">${P.esc(L('lobby.boardHreText'))}</span></p></div>` : ''}` : '';
        const setupBox = this.root.querySelector('#eu-scenario-setup-changes');
        if (setupBox) setupBox.innerHTML = `<button type="button" class="setup-changes-btn" data-setup-changes>${P.esc(L('lobby.setupChanges'))}</button>`;
        const variants = (sc.variants || []).filter(v => !v.manual || v.notes?.length);
        const picked = (this._variantChoice || []).filter(id => variants.some(v => v.id === id));
        const renderKey = sc.id + '|' + picked.join(',');
        this._renderLobbyDnprs(sc);
        this._renderLobbyOptionalRules(sc);
        // The lobby board and the DNPR toggles read this table state on every
        // pass; only a changed Scenario or variant set rebuilds the Realm grid
        // and tells the app to repaint.
        const roster = this._variantRoster(sc, picked);
        const requiredBots = this._variantBots(sc, picked);
        const side = typeof EUGeography !== 'undefined' && EUGeography.sideOfYear ? EUGeography.sideOfYear(sc.edition || sc.startYear || 1444) : (Number(sc.startYear) >= 1618 ? 1618 : 1444);
        this._lobbyPreview = { scenario: sc.id, realms: roster, bots: requiredBots, offLimits: this._variantOffLimits(sc, picked), year: side, startYear: sc.startYear || side, offLimitsSeas: this._variantOffLimitsSeas(sc, picked), dnprs: this._lobbyDnprPaint(sc, picked) };
        const box = this.root.querySelector('#eu-scenario-variants');
        if (box) {
            box.hidden = !variants.length;
            const groups = new Map();
            for (const v of variants) {
                const vi = P.variantInfo ? P.variantInfo(sc, v) : { title: v.title, group: '', facts: [] };
                if (!groups.has(vi.group)) groups.set(vi.group, []);
                groups.get(vi.group).push({ v, vi });
            }
            box.innerHTML = variants.length ? `<div class="section-heading"><span>${P.esc(L('scenario.variants'))}</span></div><p class="variant-hint">${P.esc(L('scenario.variantsHint'))}</p>${[...groups].map(([group, rows]) => `<div class="variant-group"><small class="variant-group-name">${P.esc(group)}</small><div class="variant-choices">${rows.map(({ v, vi }) => {
                const on = picked.includes(v.id);
                return `<button data-variant-pick="${P.esc(v.id)}" aria-pressed="${on}" class="${v.manual ? 'manual' : ''}" title="${P.esc((v.notes || []).join(' '))}"><span class="variant-body"><b>${P.esc(vi.title)}${(v.id === 'hre-italy-map' || (v.rules && v.rules.board === 'hre-italy')) ? '<span class="variant-info" data-term="hreItalyBoard">ⓘ</span>' : ''}</b>${vi.facts.length ? `<small class="variant-facts">${vi.facts.map(P.esc).join(' · ')}</small>` : ''}</span></button>`;
            }).join('')}</div></div>`).join('')}` : '';
        }
        if (this._renderedScenario === renderKey) return;
        this._renderedScenario = renderKey;
        if (this._onLobby) this._onLobby('preview', this._lobbyPreview);
        this._els.lobbyRealm.innerHTML = '';
        for (const id of roster) {
            const option = document.createElement('option'); option.value = id; option.textContent = this._lobbyRealmName(id);
            this._els.lobbyRealm.appendChild(option);
        }
        const dnprList = this._lobbyDnprList(sc, picked);
        for (const d of dnprList) {
            const option = document.createElement('option'); option.value = d.realm; option.disabled = true; option.dataset.dnpr = d.realm;
            option.textContent = this._lobbyRealmName(d.realm) + L('lobby.dnprTag');
            this._els.lobbyRealm.appendChild(option);
        }
        this.root.querySelector('.realm-choices').innerHTML = roster.map(id => `<button data-realm-pick="${id}" aria-pressed="false" ${requiredBots.includes(id) ? 'disabled class="bot-pick"' : ''}>${P.shield(id)}<span>${P.esc(this._lobbyRealmName(id))}${requiredBots.includes(id) ? L('lobby.botTag') : ''}</span></button>`).join('')
            + dnprList.map(d => {
                const on = !!(this._dnprChoice && this._dnprChoice.has(d.realm));
                const title = d.forced ? L('lobby.dnprForced') : on ? L('lobby.dnprOn') : L('lobby.dnprOff');
                return `<button data-realm-pick="${d.realm}" class="dnpr-pick ${on ? 'dnpr-on' : 'dnpr-off'}${d.forced ? ' dnpr-forced' : ''}" aria-pressed="${on}" title="${P.esc(title)}"><span class="dnpr-check" aria-hidden="true">${on ? '✓' : ''}</span>${P.shield(d.realm, 'dnpr-btn-shield')}<span>${P.esc(this._lobbyRealmName(d.realm))}${L('lobby.dnprTag')}</span></button>`;
            }).join('');
        if (this._realmChoice && (!roster.includes(this._realmChoice) || requiredBots.includes(this._realmChoice))) this._realmChoice = roster.find(r => !requiredBots.includes(r));
        this._chooseRealm(this._realmChoice, false);
    },
    /** «Исторический фон»: the book's Historical Background section for the
     *  chosen Scenario, verbatim from the scenario data — not a rules summary. */
    _openHistoricalBackground() {
        const L = key => t(key);
        const sc = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        if (!sc || !this._els.dialog || !this._els.dialogBody) return;
        const P = EUPresentation;
        const RU_BG = (typeof EU_LOCALE_RU !== 'undefined') && P._isRu() && EU_LOCALE_RU.backgrounds && EU_LOCALE_RU.backgrounds[sc.id];
        const paras = String(RU_BG || sc.background || '').split(/\n{2,}/).map(x => x.trim()).filter(Boolean);
        this._dialogCard = null; this._dialogKind = null;
        // Purely narrative text: no map links, no glossary terms — a hint here
        // would pretend the prose carries rules it does not.
        this._els.dialogBody.innerHTML = `<div class="help-content"><span class="eyebrow">${P.esc(L('lobby.background'))}</span><h2 id="eu-dialog-title">${P.esc(sc.id)} · ${P.esc(P.scenarioShortTitle ? P.scenarioShortTitle(sc.id, sc.title) : P.scenario(sc.id, sc.title))}</h2><div class="rules-text">${paras.length ? paras.map(x => `<p>${P.rich(x, { map: false, terms: false })}</p>`).join('') : `<p>${P.esc(L('lobby.backgroundEmpty'))}</p>`}</div></div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    _finalWinners(view) {
        const f = view?.final, names = (f?.winners || []).map(seat => EUPresentation.realm(f.rows.find(r => r.seat === seat)?.realm || ''));
        return t(names.length > 1 ? 'final.winners' : 'final.winner', { who: names.join(', ') || t('final.nobody') });
    },
    /** The Final Scoring (§4.7) as the table counted it: `view.final`, only printed here. */
    openFinal(view) {
        const f = view && view.final, P = EUPresentation;
        if (!f || !this._els.dialog || !this._els.dialogBody) return;
        const word = (key, id) => { const k = `final.${key}.${id}`, text = t(k); return text === k ? id : text; };
        this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<div class="help-content realm-window final-window"><span class="eyebrow">${P.esc(word('reason', f.reason))}</span>
            <h2 id="eu-dialog-title">${P.esc(t('final.title'))}</h2><p><b>${P.esc(this._finalWinners(view))}</b></p>
            <table class="final-table"><thead><tr>${['place', 'realm', 'track', 'parts', 'prestige', 'monarch', 'ducats'].map(k => `<th>${P.esc(t('final.col.' + k))}</th>`).join('')}</tr></thead>
            <tbody>${f.rows.map((row, i) => `<tr${(f.winners || []).includes(row.seat) ? ' class="win"' : ''}><td>${i + 1}</td><td>${P.esc(P.realm(row.realm))}</td><td>${row.track}</td>
                <td>${Object.entries(row.parts || {}).filter(([, n]) => n).map(([k, n]) => `${P.esc(word('part', k))}: ${n}`).join(' · ')}</td>
                <td><b>${row.prestige}</b></td><td>${row.monarch}</td><td>${row.ducats}</td></tr>`).join('')}</tbody></table></div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    /** «ВСЕ изменения в подготовке этого сценария»: merged record vs the base page. */
    _openSetupChanges() {
        const L = key => t(key);
        const sc = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        if (!sc || !this._els.dialog || !this._els.dialogBody) return;
        const picked = (this._variantChoice || []).filter(id => (sc.variants || []).some(v => v.id === id));
        const merged = EURules.scenarioOf({ opts: { scenario: sc.id, variants: picked } }) || sc;
        const bullets = EURules.setupChangeBullets(merged, picked.length ? sc : null);
        const P = EUPresentation;
        const variantNotes = picked.map(id => {
            const v = (sc.variants || []).find(x => x.id === id);
            return v ? `<b>${P.esc(v.title || v.id)}</b>${(v.notes || []).length ? ': ' + v.notes.map(n => P.rich(n)).join(' ') : ''}` : '';
        }).filter(Boolean);
        this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<div class="help-content"><span class="eyebrow">${P.esc(L('lobby.setupChangesEyebrow'))}</span><h2 id="eu-dialog-title">${P.esc(sc.id)} · ${P.esc(P.scenarioShortTitle ? P.scenarioShortTitle(sc.id, sc.title) : P.scenario(sc.id, sc.title))}</h2><div class="rules-text">${bullets.length ? '<ul>' + bullets.map(b => `<li>${P.esc(b)}</li>`).join('') + '</ul>' : `<p>${P.esc(L('lobby.setupChangesEmpty'))}</p>`}${variantNotes.length ? `<h3>${P.esc(L('lobby.setupChangesVariants'))}</h3>` + variantNotes.map(n => `<p>${n}</p>`).join('') : ''}</div></div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    /** Tick or untick one printed variant; variants of one group exclude each other. */
    _toggleVariant(id) {
        const sc = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        const v = sc && (sc.variants || []).find(x => x.id === id);
        if (!v) return;
        const was = this._variantChoice || [];
        this._variantChoice = was.includes(id) ? was.filter(x => x !== id)
            : was.filter(x => !(v.group && (sc.variants.find(y => y.id === x) || {}).group === v.group)).concat(id);
        this._renderScenario();
    },
    /** The DNPRs the Scenario page prints, with the ticked variants applied:
     *  variant-forced DNPRs are always on the board, removed ones are gone. */
    _lobbyDnprList(sc, picked) {
        const out = new Map(((sc && sc.dynamicNprs) || []).map(r => [r.realm, { realm: r.realm, forced: !!r.forced, alternativeTo: r.alternativeTo }]));
        for (const id of picked || []) {
            const v = ((sc && sc.variants) || []).find(x => x.id === id);
            if (!v || v.manual) continue;
            for (const r of v.dnprs || []) out.set(r.realm, { realm: r.realm, forced: true });
            for (const r of v.removeDnprs || []) out.delete(r);
        }
        // A Realm the ticked variants seat as a PR is no longer a DNPR.
        for (const id of this._variantRoster(sc, picked || [])) out.delete(id);
        return [...out.values()];
    },
    /** DNPRs whose lands the lobby preview paints (ticked ones, plus forced). */
    _lobbyDnprPaint(sc, picked) {
        const ticked = this._dnprChoice && sc && this._dnprFor === sc.id ? this._dnprChoice : null;
        return this._lobbyDnprList(sc, picked).filter(d => d.forced || !ticked || ticked.has(d.realm)).map(d => d.realm);
    },
    /** DNPR toggles live on the Realm buttons in the choice grid (checkbox
     *  + light-green background), not in a separate section. The effective
     *  list is the Scenario-printed DNPRs with variants applied; by default
     *  exactly the book-printed ones (plus variant-forced) are included. */
    _renderLobbyDnprs(sc) {
        const box = this.root && this.root.querySelector('#eu-scenario-dnprs');
        if (!sc) return;
        const list = this._lobbyDnprList(sc, this._variantChoice || []);
        this._dnprListNow = list;
        this._dnprPrinted = sc.dynamicNprs || [];
        this._dnprScenario = sc;
        if (!this._dnprChoice || this._dnprFor !== sc.id) {
            this._dnprChoice = new Set(list.filter(d => !d.alternativeTo).map(d => d.realm));
            this._dnprFor = sc.id;
            this._dnprTouched = false;
        } else {
            // Variants changed the effective list: drop what is gone, keep
            // forced DNPRs on, and start newly appearing DNPRs included.
            const keep = new Set(list.map(d => d.realm));
            const seen = this._dnprSeen || new Set();
            this._dnprChoice = new Set([...this._dnprChoice].filter(r => keep.has(r)));
            for (const d of list) if (d.forced || !d.alternativeTo && !seen.has(d.realm)) this._dnprChoice.add(d.realm);
        }
        this._dnprSeen = new Set(list.map(d => d.realm));
        if (box) { box.hidden = true; box.innerHTML = ''; }
    },
    _toggleDnpr(realm) {
        const entry = (this._dnprListNow || []).find(d => d.realm === realm);
        if (!entry || entry.forced || !this._dnprChoice) return;
        if (this._dnprChoice.has(realm)) this._dnprChoice.delete(realm); else this._dnprChoice.add(realm);
        if (this._dnprChoice.has(realm)) for (const d of this._dnprListNow) {
            if (d.alternativeTo === realm || entry.alternativeTo === d.realm) this._dnprChoice.delete(d.realm);
        }
        this._dnprTouched = true;
        const L = key => t(key);
        this.root.querySelectorAll(`[data-realm-pick]`).forEach(b => {
            if (!this._dnprListNow.some(d => d.realm === b.dataset.realmPick)) return;
            const on = this._dnprChoice.has(b.dataset.realmPick);
            b.classList.toggle('dnpr-on', on);
            b.classList.toggle('dnpr-off', !on);
            b.setAttribute('aria-pressed', String(on));
            b.title = on ? L('lobby.dnprOn') : L('lobby.dnprOff');
            const chk = b.querySelector('.dnpr-check');
            if (chk) chk.textContent = on ? '✓' : '';
        });
        if (this._lobbyConnected && this._onLobby) this._onLobby('dnprs', this._dnprsPayload());
        if (this._lobbyPreview && this._dnprScenario) {
            this._lobbyPreview.dnprs = this._lobbyDnprPaint(this._dnprScenario, this._variantChoice || []);
            // The preview must refresh even before the room is connected:
            // the other preview senders fire unconditionally, and the local
            // lobby (not yet in a room) shows the same painted map.
            if (this._onLobby) this._onLobby('preview', this._lobbyPreview);
        }
    },
    _dnprsPayload() {
        if (!this._dnprTouched) return null;
        const list = this._dnprListNow || [];
        const dnprs = list.filter(d => this._dnprChoice && this._dnprChoice.has(d.realm)).map(d => d.realm);
        const colours = {};
        for (const r of this._dnprPrinted || []) if (dnprs.includes(r.realm) && r.colour) colours[r.realm] = r.colour;
        const sc = this._dnprScenario;
        for (const id of this._variantChoice || []) {
            const v = sc && (sc.variants || []).find(x => x.id === id);
            for (const r of (v && v.dnprs) || []) if (dnprs.includes(r.realm) && r.colour) colours[r.realm] = r.colour;
        }
        return { on: dnprs.length > 0, dnprs, colours };
    },
    /** Optional Rules offered for every Scenario (always the core codes,
     *  plus whatever extra codes the page prints — OR17–OR19 in S4-05).
     *  The lobby shows ONE button; the rules themselves live in a window
     *  without their OR# codes, each with a short description. */
    _orCodes(sc) {
        const core = ['OR8', 'OR9', 'OR10', 'OR11', 'OR12', 'OR13', 'OR14', 'OR15'];
        const printed = (sc && sc.rules && sc.rules.optionalRules) || [];
        return core.concat(printed.filter(c => !core.includes(c)));
    },
    _renderLobbyOptionalRules(sc) {
        const P = EUPresentation, L = key => t(key);
        const box = this.root.querySelector('#eu-scenario-optional');
        if (!box || !sc) return;
        const codes = this._orCodes(sc);
        this._orScenario = sc;
        if (!this._orChoice || this._orFor !== sc.id) {
            this._orChoice = new Set((sc.rules && sc.rules.optionalRules) || []);
            this._orFor = sc.id;
            this._orTouched = false;
        }
        box.hidden = !codes.length;
        const on = codes.filter(c => this._orChoice.has(c)).length;
        box.innerHTML = codes.length ? `<button type="button" class="optional-rules-btn" data-optional-rules-open>${P.esc(L('lobby.optionalRules'))} <span class="optional-rules-count">${on}</span></button>` : '';
    },
    _openOptionalRules() {
        if (!this._els.dialog || !this._els.dialogBody || !this._orScenario) return;
        this._dialogCard = null;
        this._dialogKind = 'optionalRules';
        this._renderOptionalRulesDialog();
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    _renderOptionalRulesDialog() {
        const P = EUPresentation, L = key => t(key);
        const sc = this._orScenario;
        if (!sc || !this._els.dialogBody) return;
        const printed = (sc.rules && sc.rules.optionalRules) || [];
        const codes = this._orCodes(sc);
        const rows = codes.map(c => `<button type="button" data-or-pick="${P.esc(c)}" aria-pressed="${this._orChoice.has(c)}"><span class="variant-body"><b>${P.esc(L('orule.' + c + '.name'))}</b><small class="variant-facts">${P.esc(L('orule.' + c + '.desc'))}</small>${printed.includes(c) ? `<small class="variant-facts orule-recommended">${P.esc(L('lobby.optionalRulesRecommended'))}</small>` : ''}</span></button>`).join('');
        this._els.dialogBody.innerHTML = `<div class="help-content"><span class="eyebrow">${P.esc(L('lobby.optionalRules'))}</span><h2 id="eu-dialog-title">${P.esc(L('lobby.optionalRules'))}</h2><div class="rules-text"><p>${P.esc(L('lobby.optionalRulesHint'))}</p><div class="variant-choices orule-choices">${rows}</div></div></div>`;
    },
    _toggleOptionalRule(code) {
        if (!this._orChoice) return;
        if (this._orChoice.has(code)) this._orChoice.delete(code); else this._orChoice.add(code);
        this._orTouched = true;
        this._renderLobbyOptionalRules(this._orScenario);
        if (this._els.dialog && this._els.dialog.open && this._dialogKind === 'optionalRules') this._renderOptionalRulesDialog();
        if (this._lobbyConnected && this._onLobby) this._onLobby('optionalRules', this._optionalRulesPayload());
    },
    _optionalRulesPayload() {
        if (!this._orTouched) return null;
        return { codes: [...(this._orChoice || [])] };
    },
    /** The printed roster with the ticked variants' Realms taken out, swapped and added — the server's reading is authoritative. */
    _variantRoster(sc, picked) {
        let realms = sc.realms.slice();
        for (const id of picked) {
            const v = (sc.variants || []).find(x => x.id === id); if (!v || v.manual) continue;
            for (const r of v.replace || []) realms = realms.map(x => (x === r.out ? r.in : x));
            realms = realms.filter(x => !(v.remove || []).includes(x));
            for (const a of v.add || []) {
                if (realms.includes(a.realm)) continue;
                const at = typeof a.order === 'number' ? Math.max(0, Math.min(realms.length, a.order - 1)) : a.after && realms.includes(a.after) ? realms.indexOf(a.after) + 1 : realms.length;
                realms.splice(at, 0, a.realm);
            }
            if (Array.isArray(v.order) && v.order.length) realms = v.order.filter(x => realms.includes(x)).concat(realms.filter(x => !v.order.includes(x)));
        }
        return realms;
    },
    /** What the chosen Scenario (and its ticked variants) closes on the board — a client-side preview; the server's table is authoritative. */
    _variantOffLimits(sc, picked) {
        let areas = (sc.offLimitsAreas || []).slice();
        for (const id of picked) {
            const v = (sc.variants || []).find(x => x.id === id); if (!v || v.manual) continue;
            // Mirror of the engine merge: adding a Realm opens its homeland
            // (and its printed Vassals' lands) on the preview board too.
            if ((v.add || []).length && typeof EUGeography !== 'undefined' && typeof EU_DATA !== 'undefined') {
                const yr = typeof EUGeography.sideOfYear === 'function'
                    ? EUGeography.sideOfYear(sc.startYear || sc.edition || 1444) : (Number(sc.startYear) >= 1618 ? 1618 : 1444);
                const areaOf = {};
                for (const a2 of EUGeography.snapshot(yr).areas || []) for (const p of a2.provinces || []) areaOf[p] = a2.name;
                const owned = (EU_DATA['holdings' + yr] || {}).provinces || {};
                const allRealms = (EU_DATA.realms && EU_DATA.realms.realms) || [];
                const open = new Set();
                for (const a of v.add) {
                    const kin = [a.realm, ...allRealms.filter(r => r['overlordId' + yr] === a.realm).map(r => r.id)];
                    for (const [prov, owner] of Object.entries(owned))
                        if (kin.includes(owner) && areaOf[prov]) open.add(areaOf[prov]);
                }
                if (open.size) areas = areas.filter(x => !open.has(x));
            }
            if (v.openAreas === 'all') areas = []; else if (Array.isArray(v.openAreas)) areas = areas.filter(a => !v.openAreas.includes(a));
            if (v.openAllMap) areas = [];
            else if (v.openBoard && Array.isArray(v.openBoard.areas)) areas = areas.filter(a => !v.openBoard.areas.includes(a));
            if (v.board) {
                // The engine closes the variant's printed Areas AND every Area
                // of its printed regions (EURules.applyVariants): the HRE & Italy
                // map removes Britain, Iberia, Eastern Europe and the rest by
                // region, not only the individually listed Areas.
                const yr = typeof EUGeography.sideOfYear === 'function'
                    ? EUGeography.sideOfYear(sc.startYear || sc.edition || 1444) : (Number(sc.startYear) >= 1618 ? 1618 : 1444);
                const snap = typeof EUGeography.snapshot === 'function' ? EUGeography.snapshot(yr) : null;
                const regionAreas = (v.board.regions || []).flatMap(region => ((snap && snap.areas) || [])
                    .filter(a => a.region === region).map(a => a.name));
                areas = [...new Set([...(v.board.areas || []), ...regionAreas])];
            }
            for (const a of v.closeAreas || []) if (!areas.includes(a)) areas.push(a);
        }
        return areas;
    },
    /** The variant-adjusted closed Seas — the exact mirror of the engine's
     *  merge (EURules.applyVariants): a replaced board brings its own closed
     *  Seas, open/close variants lift or add them. */
    _variantOffLimitsSeas(sc, picked) {
        let seas = (sc.offLimitsSeas || []).slice();
        for (const id of picked) {
            const v = (sc.variants || []).find(x => x.id === id); if (!v || v.manual) continue;
            if (v.openSeas === 'all') seas = []; else if (Array.isArray(v.openSeas)) seas = seas.filter(s => !v.openSeas.includes(s));
            if (v.openAllMap) seas = [];
            else if (v.openBoard && Array.isArray(v.openBoard.seas)) seas = seas.filter(s => !v.openBoard.seas.includes(s));
            if (v.board) seas = (v.board.seas || []).slice();
            if (v.closeSeas) seas = [...new Set([...seas, ...v.closeSeas])];
        }
        return seas;
    },
    /** The lobby's current scenario preview for the map: roster, bots, closed Areas. */
    lobbyPreview() { return this._lobbyPreview || null; },
    /** The name typed in the lobby box (what the capital labels should say). */
    lobbyName() { const v = this._els && this._els.lobbyName && this._els.lobbyName.value; return v ? String(v).trim() : ''; },
    _variantBots(sc, picked) {
        let bots = (sc.requiredBots || []).slice();
        for (const id of picked) {
            const v = (sc.variants || []).find(x => x.id === id); if (!v || v.manual) continue;
            for (const r of v.replace || []) bots = bots.map(x => (x === r.out ? r.in : x));
            bots = bots.filter(x => !(v.remove || []).includes(x));
            for (const a of v.add || []) if (a.bot && !bots.includes(a.realm)) bots.push(a.realm);
        }
        return bots;
    },
    _renderSetup(view, busy) {
        const L = (key, vars) => t(key, vars);
        const pair = view?.provinceChoice;
        const lang = typeof EUI18n !== 'undefined' ? EUI18n.lang : 'ru';
        const key = JSON.stringify([pair, busy, lang]);
        if (key === this._setupKey) return; this._setupKey = key;
        const P = EUPresentation, el = this._els.lobbySetup;
        el.hidden = !pair;
        el.innerHTML = pair ? `<div class="section-heading"><span>${L('setup.headingProvinces')}</span></div><div class="mission-choices">${pair.options.map((names, i) => `<button data-province-pick="${i}" aria-pressed="${pair.picked === i}" ${busy ? 'disabled' : ''}>${P.esc(names.map(n => P.city(n)).join(' + '))}</button>`).join('')}</div>` : '';
    },
    /** Extra Monarch Power at setup: −/+ steppers within the printed cap, never a free number field. */
    _powerMarkup(power, busy) {
        const L = (key, vars) => t(key, vars), P = EUPresentation;
        const max = power.cap - power.base, draft = this._powerDraft || {};
        const fresh = this._powerDraftKey !== JSON.stringify([power.count, power.cap, power.chosen]);
        if (fresh) {
            this._powerDraftKey = JSON.stringify([power.count, power.cap, power.chosen]);
            this._powerDraft = { adm: power.chosen?.adm || 0, dip: power.chosen?.dip || 0, mil: power.chosen?.mil || 0 };
        }
        const d = this._powerDraft, used = d.adm + d.dip + d.mil, left = power.count - used;
        const saved = !!power.chosen && power.chosen.adm === d.adm && power.chosen.dip === d.dip && power.chosen.mil === d.mil;
        return `<div class="section-heading"><span>${L('setup.headingPower')}</span><b>${used} / ${power.count}</b></div><p>${L('setup.powerText', { count: power.count, cap: power.cap, base: power.base })}</p><div class="setup-powers">${['adm', 'dip', 'mil'].map(k => `<div class="setup-power-row"><span class="setup-power-name">${P.mpChip(k, '')}<small>${power.base + d[k]} / ${power.cap}</small></span><span class="stepper"><button type="button" data-setup-power-step="${k}" data-setup-power-delta="-1" aria-label="−" ${busy || d[k] <= 0 ? 'disabled' : ''}>−</button><output aria-live="polite">${d[k]}</output><button type="button" data-setup-power-step="${k}" data-setup-power-delta="1" aria-label="+" ${busy || left <= 0 || d[k] >= max ? 'disabled' : ''}>+</button></span></div>`).join('')}</div><p class="setup-left">${left > 0 ? L('setup.powerLeft', { count: left }) : L('setup.powerDone')}</p><button data-saved="${saved}" data-setup-power-apply class="primary" ${busy || left !== 0 || saved ? 'disabled' : ''}>${saved ? L('setup.saved') : L('setup.confirm')}</button>`;
    },
    _stepSetupPower(kind, delta) {
        const power = this._lobbyView?.setupPower; if (!power || !this._powerDraft || this._lobbyBusy) return;
        const d = this._powerDraft, max = power.cap - power.base, used = d.adm + d.dip + d.mil;
        const next = d[kind] + delta;
        if (next < 0 || next > max || used + delta > power.count) return;
        d[kind] = next;
        this._setupKey = '';
        this.showLobby(this._lobbyView, this._lobbyConnected);
    },
    /** The post-lobby stage: a Realm's missions and setup over the open map. */
    _renderSetupStage(view, mine, host, busy, needMissions, needSetup, choice) {
        const L = (key, vars) => t(key, vars), P = EUPresentation, els = this._els;
        const sc = EU_DATA.scenarios.scenarios.find(s => s.id === this._scenarioChoice);
        this.root.querySelector('[data-setup-shield]').innerHTML = P.shield(mine.realm);
        this.root.querySelector('[data-setup-title]').textContent = this._lobbyRealmName(mine.realm) + ' · ' + (sc ? sc.id : '');
        this.root.querySelector('[data-setup-lede]').textContent = needMissions ? L('lobby.chooseMissions') : needSetup ? L('lobby.chooseSetup') : L('setup.allSet');
        const nothing = !choice && !view.provinceChoice;
        if (nothing) this.root.querySelector('[data-setup-lede]').textContent = L('setup.nothing');
        els.setupStart.hidden = !host; els.setupReady.hidden = !!host;
        els.setupStart.disabled = busy || needMissions || needSetup;
        els.setupStart.title = needMissions ? L('lobby.chooseMissions') : needSetup ? L('lobby.chooseSetup') : '';
        els.setupReady.disabled = busy || (!mine.ready && (needMissions || needSetup));
        els.setupReady.textContent = mine.ready ? L('lobby.notReady') : L('lobby.ready');
        els.setupBack.disabled = busy;
        this.root.querySelector('[data-setup-note]').textContent = host ? L('lobby.soloCount', { realms: sc ? sc.realms.length : 0 }) : L('lobby.setupReady');
    },
    /** Called by the app when the host's start reaches the setup step. */
    enterSetupStage() {
        this._setupStage = true;
        this.showLobby(this._lobbyView, this._lobbyConnected);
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
    /** Starting Missions are chosen at the table, on the open map, before the Realm's first Action. */
    _renderMissionPick(view, connected, mine) {
        const el = this._els.missionPick; if (!el) return;
        const atTable = view && view.phase === 'play' && connected && mine && mine.realm;
        const choice = atTable ? view.missionChoice : null;
        // The Scenario's extra setup Power is placed here too, in the same breath as the Missions.
        const power = atTable && view.setupPower && view.setupPower.inGame ? view.setupPower : null;
        if (this._missionPending && view && view.phase === 'play') {
            // Our own pick is acknowledged by the snapshot that carries it; a confirm by the choice disappearing.
            if (!choice) this._missionPending = null;
            else if (!this._missionPending.confirm && JSON.stringify(this._missionPending.ids) === JSON.stringify(choice.chosen)) this._missionPending = null;
        }
        const busy = !!this._missionPending || !!this._lobbyBusy;
        const open = !!(choice || power);
        el.hidden = !open;
        this.root.classList.toggle('in-mission-pick', open);
        const powerEl = this.root.querySelector('[data-mission-power]');
        if (!open) { this._els.lobbyMissions.hidden = true; if (powerEl) { powerEl.hidden = true; powerEl.innerHTML = ''; } return; }
        const L = (key, vars) => t(key, vars), P = EUPresentation;
        this.root.querySelector('[data-mission-shield]').innerHTML = P.shield(mine.realm);
        this.root.querySelector('[data-mission-title]').textContent = this._lobbyRealmName(mine.realm);
        const kicker = this.root.querySelector('[data-i18n="missions.pickKicker"]'), lede = this.root.querySelector('[data-i18n="missions.pickLede"]');
        if (kicker) kicker.textContent = L(choice ? 'missions.pickKicker' : 'setup.stageKicker');
        if (lede) lede.textContent = power && !choice ? L('setup.powerLede') : power ? L('missions.pickLede') + ' ' + L('setup.powerLede') : L('missions.pickLede');
        if (powerEl) {
            powerEl.hidden = !power;
            if (power) {
                const key = JSON.stringify([power, busy, this._powerDraft, EUI18n.lang]);
                if (key !== this._missionPowerKey) { this._missionPowerKey = key; powerEl.innerHTML = this._powerMarkup(power, busy); }
            } else powerEl.innerHTML = '';
        }
        this._renderMissions(choice, mine, busy);
        this._els.missionConfirm.hidden = !choice;
        this._els.missionConfirm.disabled = busy || !choice || choice.chosen.length !== choice.picks || !!power;
        this._els.missionConfirm.title = !choice ? '' : power ? L('setup.powerFirst') : choice.chosen.length !== choice.picks ? L('lobby.chooseMissions') : '';
    },
    _renderMissions(choice, mine, busy) {
        const el = this._els.lobbyMissions;
        el.hidden = !choice;
        const lang = typeof EUI18n !== 'undefined' ? EUI18n.lang : 'ru';
        const key = JSON.stringify([choice || null, mine?.realm, busy, lang]);
        if (key === this._missionKey) return; this._missionKey = key;
        if (!choice) { el.innerHTML = ''; return; }
        const P = EUPresentation, focused = /** @type {HTMLElement} */ (document.activeElement)?.dataset?.missionPick;
        const L = (k, v) => t(k, v);
        const treeBtn = Array.isArray(choice.tree) && choice.tree.length ? `<button type="button" class="mission-tree-open" data-mission-tree="1">${P.icon('book')} ${P.esc(L('missions.treeOpen'))}</button>` : '';
        el.innerHTML = `<div class="section-heading"><span>СТАРТОВЫЕ МИССИИ</span><b>${choice.chosen.length} / ${choice.picks}</b></div><p>Выберите ${choice.picks} миссии. </p>${treeBtn}<div class="mission-choices">${choice.options.map(m => {
            const chosen = choice.chosen.includes(m.id);
            const loc = P.mission(m);
            const rew = loc.rew ? `<small class="mission-reward">${P.icon('laurel')} ${P.rich(loc.rew)}</small>` : '';
            return `<button data-mission-pick="${P.esc(m.id)}" aria-pressed="${chosen}" ${busy || !chosen && choice.chosen.length >= choice.picks ? 'disabled' : ''}><span class="mission-check">${chosen ? P.icon('check') : ''}</span><span><b>${m.mark ? `<i class="mission-mark">${P.esc(m.mark)}</i>` : ''}${P.esc(loc.title)}</b><small>${P.rich(loc.req)}</small>${rew}</span><em>${P.esc(m.prestige)} ${P.icon('laurel')}</em></button>`;
        }).join('')}</div>`;
        if (focused) [...el.querySelectorAll('[data-mission-pick]')].find(b => b.dataset.missionPick === focused)?.focus({ preventScroll: true });
    },
    /** ` data-term="…"` for a faith label, so hovering it opens that faith's hint. */
    _faithTermAttr(faith) {
        const term = typeof EUGlossary !== 'undefined' && EUGlossary.faithTerm ? EUGlossary.faithTerm(faith) : null;
        return term ? ` data-term="${term}"` : '';
    },
    /** The whole Mission deck of my Realm as a readable chain, tier by tier
     *  (§17.2): what each Mission asks, what it pays and what it unlocks. */
    openMissionTree(tree) {
        const choice = this._lobbyView?.missionChoice;
        const list = Array.isArray(tree) ? tree : choice && Array.isArray(choice.tree) ? choice.tree : [];
        if (!list.length) return;
        const mine = this._lobbyView?.seats.find(s => s.you);
        this._els.dialogBody.innerHTML = this._missionTreeHtml(list, mine, choice);
        if (this._els.dialog.classList && this._els.dialog.classList.add) this._els.dialog.classList.add('mission-tree-wide');
        if (!this._els.dialog.open) this._els.dialog.showModal();
        this._layoutMissionTree(list);
    },
    _missionTreeHtml(list, mine, choice, inGame = false) {
        const P = EUPresentation, L = (k, v) => t(k, v);
        const tierOf = m => Number(String(m.mark || '').charAt(0)) || 0;
        const tiers = [...new Set(list.map(tierOf))].sort((a, b) => a - b);
        const chosen = new Set(choice?.chosen || []);
        const optionIds = new Set((choice && choice.options || []).map(m => m.id));
        const done = new Set(choice?.done || []);
        const full = choice?.picks != null && chosen.size >= choice.picks;
        const card = m => {
            const available = !full && optionIds.has(m.id);
            const status = done.has(m.id) ? 'done' : chosen.has(m.id) ? 'chosen' : available ? 'option' : 'unavailable';
            const tag = {done:'✓ '+L('missions.treeDone'), chosen:'✓ '+L('missions.treeChosen'), option:L(inGame && choice?.picks == null ? 'missions.treeAvailable' : 'missions.treeOption'), unavailable:L('missions.treeUnavailable')}[status];
            const loc = P.mission(m);
            const before = m.chain && m.chain.before && m.chain.before.length ? m.chain.before.join(' / ') : '';
            const after = m.chain && m.chain.after && m.chain.after.length ? m.chain.after.join(', ') : '';
            return `<article class="mission-tree-card is-${status}" data-mission-node="${P.esc(String(m.mark || m.id).toUpperCase())}">
                <header>${m.mark ? `<i class="mission-mark">${P.esc(m.mark)}</i>` : ''}<b>${P.esc(loc.title)}</b><em>${P.esc(m.prestige)} ${P.icon('laurel')}</em></header>
                <p>${P.rich(loc.req)}</p>
                ${loc.rew ? `<p class="mission-tree-reward">${P.rich(loc.rew)}</p>` : ''}
                ${before || after ? `<small>${before ? `${P.esc(L('missions.treeAfter'))} ${P.esc(before)}` : ''}${before && after ? ' · ' : ''}${after ? `${P.esc(L('missions.treeUnlocks'))} ${P.esc(after)}` : ''}</small>` : ''}
                <small class="mission-tree-tag">${P.esc(tag)}</small>
            </article>`;
        };
        // Tiers run left to right; the arrows between cards are the printed
        // chains (`1A → 2A, 2B`), drawn once the cards have a layout.
        return `<div class="help-content mission-tree"><h2 ${inGame ? '' : 'id="eu-dialog-title"'}>${P.esc(L('missions.treeTitle'))}${mine && mine.realm ? ' · ' + P.esc(this._lobbyRealmName(mine.realm)) : ''}</h2>
            <p class="mission-tree-lede">${P.esc(L('missions.treeLede'))}</p>
            <div class="mission-tree-flow" data-mission-flow><svg class="mission-tree-links" aria-hidden="true"></svg>
            ${tiers.map(tier => `<section class="mission-tier"><h3>${P.esc(L('missions.treeTier', { n: tier }))}</h3><div class="mission-tier-cards">${list.filter(m => tierOf(m) === tier).map(card).join('')}</div></section>`).join('')}</div></div>`;
    },
    _layoutMissionTree(list) {
        const edges = this.missionTreeEdges(list);
        const draw = () => this._drawMissionLinks(edges);
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(draw); else draw();
        if (!this._missionLinkResize && typeof window !== 'undefined' && window.addEventListener) {
            this._missionLinkResize = () => { if (this._els.dialog.open && this._missionEdges) this._drawMissionLinks(this._missionEdges); };
            window.addEventListener('resize', this._missionLinkResize);
        }
        this._missionEdges = edges;
    },
    /** Directed links of a Mission deck from the printed chains: [fromMark, toMark]. */
    missionTreeEdges(list) {
        const markOf = m => String(m.mark || m.id || '').toUpperCase();
        const marks = new Set(list.map(markOf));
        const edges = new Set();
        for (const m of list) {
            const me = markOf(m), ch = m.chain || {};
            for (const to of ch.after || []) if (marks.has(String(to).toUpperCase())) edges.add(me + '>' + String(to).toUpperCase());
            for (const from of ch.before || []) if (marks.has(String(from).toUpperCase())) edges.add(String(from).toUpperCase() + '>' + me);
        }
        return [...edges].map(e => e.split('>'));
    },
    _drawMissionLinks(edges) {
        const flow = this._els.dialogBody.querySelector && this._els.dialogBody.querySelector('[data-mission-flow]');
        const svg = flow && flow.querySelector && flow.querySelector('svg.mission-tree-links');
        if (!flow || !svg || typeof flow.getBoundingClientRect !== 'function') return;
        const box = flow.getBoundingClientRect();
        const w = flow.scrollWidth || box.width, h = flow.scrollHeight || box.height;
        svg.setAttribute('width', String(w)); svg.setAttribute('height', String(h));
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        const rectOf = mark => {
            const el = flow.querySelector(`[data-mission-node="${mark.replace(/"/g, '')}"]`);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.left - box.left + flow.scrollLeft, y: r.top - box.top + flow.scrollTop, w: r.width, h: r.height, chosen: el.classList.contains('is-chosen') };
        };
        const paths = [];
        for (const [from, to] of edges) {
            const a = rectOf(from), b = rectOf(to);
            if (!a || !b) continue;
            const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, dx = Math.max(24, (x2 - x1) / 2);
            paths.push(`<path d="M${x1} ${y1} C${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}" class="${a.chosen || b.chosen ? 'hot' : ''}"/>`);
        }
        svg.innerHTML = `<defs><marker id="mt-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>${paths.join('')}`;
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
        const L = (key, vars) => t(key, vars);
        const el = this.root.querySelector('#eu-layer-legend');
        if (!el) return;
        const P = EUPresentation, view = this._view, layer = this._mapLayer;
        el.hidden = !['religion', 'hre', 'trade'].includes(layer);
        if (el.hidden) return;
        const entries = [], areas = Object.values(this._layerMap?.areaByName || {});
        let title, note;
        if (layer === 'religion') {
            title = L('layer.religionTitle');
            const present = new Set(areas.map(a => String(P.areaFaith(a.name, view, a.religion) || 'unknown').toLowerCase()));
            for (const [id, faith] of Object.entries(P.religions)) if (present.has(id) && id !== 'unknown') {
                const key = id === 'counter-reformed' ? 'faith.counterReformed' : 'faith.' + id;
                entries.push({ label: L(key), color: faith.color, term: typeof EUGlossary !== 'undefined' && EUGlossary.faithTerm ? EUGlossary.faithTerm(id) : null });
            }
            note = L('layer.religionNote');
        } else if (layer === 'trade') {
            title = L('layer.tradeTitle');
            entries.push(
                { label: L('layer.tradeLand'), color: '#cbb276' },
                { label: L('layer.tradeSea'), color: '#5a9cb5' },
                { label: L('layer.tradeGuard'), color: '#8fc3d4' },
                { label: L('layer.tradeMerchants'), color: '#f0d27a' },
            );
            const piratesOn = Object.values(view?.trade?.pirates || {}).some(n => Number(n) > 0);
            if (piratesOn) entries.push({ label: L('layer.tradePirates'), color: '#b93b32' });
            const totalMerchants = (view?.trade?.allMerchants || []).length;
            note = L('layer.tradeGuardNote') + (totalMerchants ? ' ' + L('layer.tradeActiveCount', { n: totalMerchants }) : '');
        } else {
            title = L('layer.hreTitle') + ' · ' + (this._layerMap?.year || 1444);
            entries.push({ label: L('layer.hreInside'), color: P.empireColors.inside },
                { label: L('layer.hreElector'), color: P.empireColors.elector },
                { label: L('layer.hreOutside'), color: P.empireColors.outside });
            if (Object.values(view?.hre?.left || {}).some(Boolean)) entries.push({ label: L('layer.hreLeftToken'), color: P.empireColors.left });
            note = L('layer.hreNote');
            if (view?.empire?.emperor?.realm) note += ' ' + L('layer.emperor') + ': ' + P.realm(view.empire.emperor.realm) + '.';
        }
        const key = JSON.stringify([layer, title, entries, note]);
        if (key === this._layerLegendKey) return; this._layerLegendKey = key;
        el.innerHTML = `<strong>${P.icon(layer === 'hre' ? 'crown' : layer === 'trade' ? 'globe' : 'map')}${P.esc(title)}</strong><ul>${entries.map(entry => `<li${entry.term ? ` data-term="${P.esc(entry.term)}"` : ''}><i style="--swatch:${entry.color}"></i>${P.esc(entry.label)}</li>`).join('')}</ul><p>${P.esc(note)}</p>`;
    },

    /** Repaint the static chrome after the language switch; dynamic parts re-render. */
    _repaintLanguage() {
        const L = (key, vars) => t(key, vars);
        this.root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = L(el.dataset.i18n); });
        this.root.querySelectorAll('[data-i18n-html]').forEach(el => {
            el.innerHTML = el.dataset.i18nHtml === 'lobby.subtitle' ? this._lobbySubtitle() : L(el.dataset.i18nHtml);
        });
        this.root.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', L(el.dataset.i18nAria)));
        this.root.querySelectorAll('[data-i18n-title]').forEach(el => el.setAttribute('title', L(el.dataset.i18nTitle)));
        this.root.querySelectorAll('[data-i18n-placeholder]').forEach(el => el.setAttribute('placeholder', L(el.dataset.i18nPlaceholder)));
        const lang = typeof EUI18n !== 'undefined' ? EUI18n.lang : 'ru';
        this.root.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
        const G = EUPresentation._glossary ? EUPresentation._glossary() : (typeof EUGlossary !== 'undefined' ? EUGlossary : null);
        if (G && G.get) {
            const idx = lang === 'en' ? 1 : 0, pref = lang === 'en' ? 'Help: ' : 'Справка: ';
            this.root.querySelectorAll('[data-help-term]').forEach(btn => {
                const entry = G.get(btn.dataset.helpTerm);
                if (!entry) return;
                const txt = pref + (entry.title[idx] || entry.title[0]);
                btn.title = txt;
                if (btn.setAttribute) btn.setAttribute('aria-label', txt);
            });
        }
        if (this._tipCurrent && this._els.codexTip && !this._els.codexTip.hidden && this._tipAnchor) {
            this._renderCodex(this._tipCurrent, this._tipAnchor, this._tipPinned);
        }
        this.root.querySelectorAll('[data-layer]').forEach(button => {
            const id = button.dataset.layer, label = mapLayerLabel(id);
            if (label) button.textContent = label;
        });
        this._layerLegendKey = ''; this._renderedScenario = ''; this._scenarioListKey = ''; this._setupKey = ''; this._missionKey = '';
        this._handKey = ''; this._eventsKey = ''; this._contentKey = ''; this._realmKey = ''; this._forcesKey = ''; this._guideKey = '';
        if (this._els.lobbyScenario && typeof EU_DATA !== 'undefined' && EU_DATA.scenarios) {
            for (const opt of this._els.lobbyScenario.options || []) {
                const sc = EU_DATA.scenarios.scenarios.find(s => s.id === opt.value);
                if (sc) opt.textContent = sc.id + ' · ' + EUPresentation.scenario(sc.id, sc.title);
            }
        }
        this._renderScenarioFilters();
        this._renderScenarioList();
        this._renderScenario();
        this._refreshLayerLegend();
        if (this._lastRealmId) this._els.realm.textContent = EUPresentation.realm(this._lastRealmId);
        if (this._view) {
            this.setTurn(this._view);
            if (typeof EUContentUI !== 'undefined') this.setContent(this._view);
            else this._renderRealmPanel(this._view);
        }
        this.setHand(this._hand);
        this.setEvents(this._events, this._eventAvailable, this._playedEvents, this._waitingRealms);
        if (this._lastControls) this.setControls(this._lastControls);
        if (this._lobbyVisible) this.showLobby(this._lobbyView, this._lobbyConnected);
        if (this._els.dialog && this._els.dialog.open) {
            if (this._dialogCard) this.openCard(this._dialogCard, this._dialogKind);
            else this.showHelp();
        }
    },

    /** Source-specific refusals win over general phase and turn restrictions. */
    _disabledReason(b) {
        const d = b.dataset, v = this._view, mat = v?.mats?.[this._mySeat(v)] || {}, econ = v?.economy || {};
        if (this._offline) return 'Нет соединения с сервером.';
        if (this._missionPending || this._lobbyBusy) return 'Ожидаем подтверждения сервера.';
        if (d.disabledReason) return d.disabledReason;
        const cmd = d.realmCmd || d.target || d.act;
        if (cmd === 'trade' && v?.trade?.blocked) return v.trade.blocked;
        if (cmd === 'naval' && this._lastControls?.hasNavy && !v?.naval?.length) return 'Для ваших кораблей нет доступного маршрута.';
        if (cmd === 'explore' || cmd === 'colonize') {
            const required = cmd === 'explore' ? [[econ.exploreDip, 'dip', 'дипломатическая'], [econ.exploreMil, 'mil', 'военная']]
                : [[Math.max(0, (econ.colonizeCost ?? 4) - (mat.colonists || 0)), 'adm', 'административная']];
            const missing = required.filter(([need, key]) => need > (mat.monarch?.[key] || 0));
            if (missing.length) return missing.map(([need,key,label]) => `${label} власть: требуется ${need}, у вас ${mat.monarch?.[key] || 0}`).join('; ') + '.';
        }
        const next = b.nextElementSibling;
        if (next?.matches('.action-disabled-reason')) return next.textContent;
        if (cmd === 'repayLoan') return !(econ.loans ?? mat.interest?.length) ? 'Нет непогашенных займов.' : `Для возврата займа требуется ${econ.loanRepay} дукатов, у вас ${mat.ducats}.`;
        if (cmd === 'takeLoan') return 'Достигнут предел займов.';
        if (cmd === 'increaseStability' && (mat.stability >= (econ.stabilityMax ?? 3) || mat.monarch?.adm < econ.stabilityCost)) return mat.stability >= (econ.stabilityMax ?? 3) ? 'Стабильность уже максимальна.' : `Требуется ${econ.stabilityCost} административной власти, у вас ${mat.monarch.adm}.`;
        if (cmd === 'refreshManpower') return !v?.army?.reserve?.exhausted ? 'Нет уставших отрядов.' : 'Не хватает военной власти на восстановление резерва.';
        if (d.viewAct === 'undo') return 'Нет предыдущего хода для отмены.';
        if (cmd === 'phase') return v?.turn?.phase === 'income' ? 'Сначала соберите доход.' : v?.turn?.phase === 'draw' ? 'Завершите добор и решите, какие карты оставить.' : 'Завершите текущий шаг фазы.';
        if ('realmPick' in d && b.classList.contains('bot-pick')) return 'В этом сценарии за державу играет бот.';
        if ('cardKeep' in d) return v?.draw?.flow?.initial && v.draw.flow.kept >= v.draw.flow.maxKeep ? 'Вы уже оставили максимум стартовых карт.' : 'Оставить или сбросить карту можно на шаге выбора карт в фазе добора.';
        if ('eventOpen' in d) return b.querySelector('.event-caption > span')?.textContent || 'Карта ещё не раскрыта.';
        if ('setupPowerDelta' in d || 'rStep' in d || 'siegeStep' in d) return b.title || (Number(d.setupPowerDelta || d.rStep || d.siegeStep) < 0 ? 'Значение уже равно нулю.' : 'Достигнут предел доступного количества.');
        if ('missionPick' in d) return 'Все места для миссий заняты. Снимите выбор с другой миссии.';
        if ('missionConfirm' in d || 'setupReady' in d || 'setupStart' in d) return b.title || 'Завершите выбор стартовых миссий и параметров державы.';
        if ('setupPowerApply' in d) return b.dataset.saved === 'true' ? 'Этот выбор уже сохранён.' : 'Распределите все очки власти.';
        if ('scenarioPick' in d || 'scenarioFilter' in d) return 'Сценарий комнаты выбирает организатор.';
        if ('lobbyCreate' in d) return b.title || 'Вы уже в комнате.';
        if ('lobbyStart' in d) return b.title || 'Сначала выберите сценарий.';
        if ('lobbyReady' in d) return b.title || 'Сначала выберите свою державу.';
        if ('drawDeck' in d) return 'В этой колоде нет доступной карты для добора.';
        if ('tradeDecline' in d) return 'Эту торговлю требует событие: выберите узел на открытой карте.';
        if ('cutSubmit' in d) return 'Сначала отметьте связь или жетон, который хотите вернуть.';
        if ('dealSubmit' in d) return 'Выберите партнёра и укажите сумму помощи или провинцию для сделки.';
        if (d.catalogAct && ['fight','retreat'].includes(cmd) && !v?.battles?.some(b => b.open && b.mine)) return 'У вашей державы нет открытого сражения.';
        if (d.catalogAct && cmd === 'court') return 'В руке нет персонажей для назначения.';
        if (d.catalogAct && cmd === 'influence' && !v?.diplo?.influenceAction?.areas?.length) return 'Нет достижимой области для размещения влияния.';
        if (cmd && d.catalogAct && this._actions?.[cmd]?.disabled && this._actions[cmd].title) return this._actions[cmd].title;
        if (b.title) return b.title;
        if (b.closest('.catalog-item') && !this._isActiveTurn(v) && !v?.planningMode && v?.turn?.phase !== 'action') return 'Доступно в фазе действий.';
        if (b.form?.querySelector('[data-state-faith]:disabled')) return 'Для вашей государственной религии нет доступного перехода.';
        if (b.form?.querySelector('[data-relation-realm]:disabled')) return 'Нет держав, которым можно предложить эту связь.';
        if (b.form?.dataset.contentForm === 'scoreMission') {
            const mission = v?.missions?.hand?.find(m => m.id === b.form.dataset.contentId);
            return mission?.met !== true ? b.closest('.content-mission')?.querySelector('p')?.textContent || 'Условия миссии ещё не выполнены.' : 'Сейчас нельзя получить награду за миссию.';
        }
        if (b.form?.querySelector('[data-content-reward]') && !b.form.querySelector('[data-content-reward] option')) return 'Нет доступных вариантов решения.';
        if (v?.eventResolution) return 'Сначала завершите решение по событию.';
        if (v?.battles?.some(b => b.open)) return 'Сначала завершите открытое сражение.';
        if (v?.trade?.pending?.length) return 'Сначала завершите торговлю.';
        if (v?.turn && !v.planningMode && v.turn.seat !== this._mySeat(v)) return 'Сейчас ход другой державы.';
        if (v?.turn && v.turn.phase !== 'action') return 'Действие доступно в фазе действий.';
        return b.closest('.catalog-item')?.querySelector('.catalog-body small')?.textContent || '';
    },
    setConnection(online) {
        this._offline = !online;
        this.root.querySelector('#eu-connection').hidden = online || this._lobbyVisible;
        if (!online && !this._lobbyVisible) {
            Object.values(this._actions).forEach(button => { button.disabled = true; });
            this.root.querySelectorAll('[data-card-keep], [data-card-discard], [data-event-pick]').forEach(button => { button.disabled = true; });
            this._handKey = ''; this._eventsKey = ''; this.closeDialog();
        }
    },
    setRealm(meta) {
        if (!meta) return;
        this._lastRealmId = meta.id;
        this._els.swatch.innerHTML = EUPresentation.shield(meta.id);
        this._els.realm.textContent = EUPresentation.realm(meta.id) || meta.name;
    },
    setStats(stats) {
        for (const el of this.root.querySelectorAll('[data-s]')) {
            const value = stats[el.dataset.s]; const next = String(value == null ? '—' : value);
            if (el.textContent !== next) { el.textContent = next; el.classList.remove('changed'); void el.offsetWidth; el.classList.add('changed'); }
        }
    },
    /** Jump straight to one card of the Realm tab (ideas, stability, treasury,
     *  court, reserve): open the drawer on that tab, unfold every collapsed
     *  list inside the card, scroll it into view and flash it. */
    /** A realm card (ideas, stability, treasury, court, reserve, trade, religion)
     *  in its own window: everything the card offers is done right there, and the
     *  window is re-rendered from each new view while it stays open. */
    openRealmCard(id) {
        if (this._view && this._els.realmPanel && this._els.realmPanel.querySelector && !this._els.realmPanel.querySelector(`[data-realm-card="${id}"]`)) this._renderRealmPanel(this._view);
        const html = this._realmCardHtml(id);
        if (!html) return false;
        this._lastFocus = document.activeElement; this._dialogCard = null;
        this._dialogRealmCard = id;
        this._els.dialogBody.innerHTML = html;
        if (typeof EUContentUI !== 'undefined') EUContentUI.bind(this._els.dialogBody, cmd => { if (this._onContent) this._onContent(cmd); });
        if (this._onDomSync) this._onDomSync();
        if (this._els.dialog.classList && this._els.dialog.classList.remove) this._els.dialog.classList.remove('mission-tree-wide');
        if (!this._els.dialog.open) this._els.dialog.showModal();
        return true;
    },
    _realmCardHtml(id) {
        const panel = this._els.realmPanel;
        const card = panel && panel.querySelector ? panel.querySelector(`[data-realm-card="${id}"]`) : null;
        if (!card) return '';
        const P = EUPresentation;
        const copy = card.cloneNode ? card.cloneNode(true) : card;
        if (copy.querySelectorAll) copy.querySelectorAll('details').forEach(d => { d.open = true; });
        const head = copy.querySelector && copy.querySelector('h4');
        const title = head ? head.textContent.trim() : t('hud.tabs.realm');
        return `<div class="help-content realm-dialog" data-realm-dialog="${P.esc(id)}">
            <span class="eyebrow">${P.esc(t('hud.tabs.realm'))}</span>
            <h2 id="eu-dialog-title" class="visually-hidden">${P.esc(title)}</h2>
            ${copy.outerHTML}
        </div>`;
    },
    /** The left-list realm click: EVERY Realm — the own one included — gets the
     *  same short read-only cards. Opening «от чужого лица» and opening your
     *  own dossier must be pixel for pixel identical, with nothing clickable
     *  inside; every own action lives in the top rail and the diplomacy window. */
    openRealmWindow(id) {
        const view = this._view;
        if (!view || !id) return false;
        const P = EUPresentation;
        const seatRow = (view.seats || []).find(s => s.realm === id);
        const mat = seatRow && view.mats ? view.mats[seatRow.seat] : null;
        const body = this._shortRealmCards(view, id, mat);
        if (!body) return false;
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogRealmCard = null;
        this._els.dialogBody.innerHTML = `<div class="help-content realm-window" data-realm-window="${P.esc(id)}">
            <span class="eyebrow">${P.esc(P.realm(id))}</span>
            <h2 id="eu-dialog-title" class="visually-hidden">${P.esc(P.realm(id))}</h2>
            ${body}
        </div>`;
        if (typeof EUContentUI !== 'undefined') EUContentUI.bind(this._els.dialogBody, cmd => { if (this._onContent) this._onContent(cmd); });
        if (this._els.dialog.classList && this._els.dialog.classList.remove) this._els.dialog.classList.remove('mission-tree-wide');
        if (!this._els.dialog.open) this._els.dialog.showModal();
        return true;
    },
    /** Another Realm, short: treasury + loan count, stability with its effect,
     *  the Reserve as printed, their Merchants, court without the hand, the
     *  Ideas actually adopted, and their state faith. */
    _shortRealmCards(view, id, mat) {
        if (!mat) return '';
        const P = EUPresentation, L = (k, v) => t(k, v);
        const econ = view.economy || {};
        const ducats = Math.round(Number(mat.ducats) || 0);
        const loans = (mat.interest || []).length;
        const stab = Number(mat.stability) || 0;
        const stabEff = {
            '-3': '−2 дуката и −1 власть монарха при сборе дохода; в фазу мира 1 беспокойство в городе.',
            '-2': '−2 дуката при сборе дохода; в фазу мира 1 беспокойство в городе.',
            '-1': '−2 дуката при сборе дохода.',
            '0': 'без изменения дохода и власти.',
            '1': '+2 дуката при сборе дохода.',
            '2': '+2 дуката при сборе дохода; в фазу мира можно убрать 1 беспокойство.',
            '3': '+2 дуката и +2 власти монарха при сборе дохода; в фазу мира можно убрать 1 беспокойство.',
        };
        const shipTypes = new Set(['lightShip', 'heavyShip', 'galley']);
        const res = {
            available: Number.isFinite(Number(mat.manpowerAvailable)) ? Math.max(0, Number(mat.manpowerAvailable)) : 0,
            exhausted: Number.isFinite(Number(mat.manpowerExhausted)) ? Math.max(0, Number(mat.manpowerExhausted)) : 0,
            deployed: (mat.units || []).filter(u => !shipTypes.has(u.type) && !u.mercenary && !u.allied).reduce((n, u) => n + (Number(u.count) || 0), 0),
        };
        const merchants = (view.trade?.allMerchants || []).filter(m => m.realm === id);
        const nodeLabel = m => (m.nodeId && P.tradeNode(m.nodeId) !== m.nodeId) ? P.tradeNode(m.nodeId) : P.tradeNode(m.node);
        const chars = view.characters || {};
        // The other Realm's own characters come from its mat, not my sheet.
        const advisors = mat.advisors || [];
        const ruler = mat.ruler || null;
        const general = mat.general || null;
        const adopted = (mat.ideas || []).map(iid => {
            const faces = typeof EU_DATA !== 'undefined' ? [...(EU_DATA.ideas?.ideas || []), ...(EU_DATA.ideas?.ddIdeas || []), ...(EU_DATA.ideas?.governmentForms || [])] : [];
            return faces.find(f => f.id === iid) || null;
        }).filter(Boolean);
        const faith = mat.religion ? P.religion(mat.religion).label : '—';
        return `<div class="realm-window-cols">
            <section class="realm-card"><div class="realm-card-head"><h4>${P.icon('coin')} ${P.esc(L('realm.treasury'))}</h4></div>
                <div class="realm-kv"><span>${P.esc(L('stat.ducats'))}</span><b>${ducats}</b></div>
                <div class="realm-kv" data-term="loan"><span>${P.esc(L('realm.loans'))}</span><b>${loans}</b></div>
            </section>
            <section class="realm-card"><div class="realm-card-head"><h4>${P.icon('balance')} ${P.esc(L('realm.stability'))}</h4></div>
                <div class="realm-kv"><span>${P.esc(L('stat.stability'))}</span><b>${stab > 0 ? '+' + stab : stab}</b></div>
                <p class="muted small-note">${P.esc(stabEff[String(stab)] || stabEff['0'])}</p>
            </section>
            <section class="realm-card"><div class="realm-card-head"><h4>${P.icon('reserve')} ${P.esc(L('realm.reserve'))}</h4></div>
                <div class="reserve-grid">
                    <div data-term="manpower"><b>${res.available ?? 0}</b><small>${P.esc(L('realm.available'))}</small></div>
                    <div data-term="manpower"><b>${res.exhausted ?? 0}</b><small>${P.esc(L('realm.exhausted'))}</small></div>
                    <div data-term="army"><b>${res.deployed ?? 0}</b><small>${P.esc(L('realm.deployed'))}</small></div>
                </div>
            </section>
            <section class="realm-card"><div class="realm-card-head"><h4>${P.icon('globe')} ${P.esc(L('realm.trade'))}</h4></div>
                ${merchants.length ? `<ul class="mini-link-list">${merchants.map(m => `<li><span class="mini-link-static"><span>${P.esc(nodeLabel(m))}</span><small>${P.esc(L(m.used ? 'trade.used' : 'trade.ready'))}</small></span></li>`).join('')}</ul>` : `<p class="muted small-note">${P.esc(L('realm.noMerchants'))}</p>`}
            </section>
            
            <section class="realm-card"><div class="realm-card-head"><h4>${P.icon('crown')} ${P.esc(L('realm.court'))}</h4></div>
                ${P.characterCardHtml ? P.characterCardHtml(ruler, { label: L('realm.ruler'), emptyText: P._isRu ? 'Междуцарствие' : 'Interregnum', compact: true }) : ''}
                ${advisors.length ? `<ul class="char-list">${advisors.map(a => `<li><span><b>${P.esc(P.characterName(a.name))}</b><small>${P.mpChip(String(a.type || '').toLowerCase(), a.skill != null ? '+' + a.skill : '')} · ${P.mpChip('ducats', '−' + (a.upkeep || 0))}${a.mortality ? ' · ' + P.mortalityIcon(a.mortality) : ''}</small></span></li>`).join('')}</ul>` : `<p class="muted small-note">${P.esc(L('realm.noAdvisors'))}</p>`}
                ${general ? `<div class="char-row-single"><span><b>${P.esc(P.characterName(general.name))}</b><small>${P.esc(L('hand.leader'))}</small></span></div>` : ''}
            </section>
            <section class="realm-card"><div class="realm-card-head"><h4>${P.icon('book')} ${P.esc(L('realm.ideas'))}</h4></div>
                ${adopted.length ? `<div class="idea-list">${adopted.map(face => `<article class="idea-item done"><div class="idea-head"><b>${P.esc(P.idea(face).title)}</b><span>${P.esc(L('realm.researched'))}</span></div>${this._ideaShields(view, face.id)}${P.ideaSectionsHtml(face)}</article>`).join('')}</div>` : `<p class="muted small-note">Идей пока нет.</p>`}
            </section>
            <section class="realm-card"><div class="realm-card-head"><h4>${P.icon('shield')} ${P.esc(L('realm.religion'))}</h4></div>
                <div class="realm-kv"><span data-term="stateReligion">${P.esc(L('realm.stateFaith'))}</span><b${this._faithTermAttr(mat.religion)}>${P.esc(faith)}</b></div>
            </section>
        </div>`;
    },
    /** The player deal: a centre-screen window with the live offer form. */
    openDealWindow(partner) {
        const view = this._view;
        if (!view) return false;
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogRealmCard = null;
        this._dialogKind = 'deal'; this._dealPartner = partner || null;
        this._els.dialogBody.innerHTML = this._dealWindowHtml(view);
        if (typeof EUContentUI !== 'undefined') EUContentUI.bind(this._els.dialogBody, cmd => { if (this._onContent) this._onContent(cmd); });
        if (this._onDomSync) this._onDomSync();
        if (this._els.dialog.classList && this._els.dialog.classList.remove) this._els.dialog.classList.remove('mission-tree-wide');
        if (!this._els.dialog.open) this._els.dialog.showModal();
        return true;
    },
    _dealWindowHtml(view) {
        const P = EUPresentation;
        const body = typeof EUContentUI !== 'undefined' ? EUContentUI.diplomaticTrades(view, this._dealPartner) : '';
        return `<div class="help-content deal-window" data-deal-window="1">
            <span class="eyebrow">${P.esc(t('deal.open'))}</span>
            <h2 id="eu-dialog-title">${P.esc(t('deal.title'))}</h2>
            ${body || `<p class="muted">${P.esc(t('deal.unavailable'))}</p>`}
        </div>`;
    },
    /** Re-render the open deal window on every fresh view: the offer is live. */
    _refreshDealDialog() {
        if (this._dialogKind !== 'deal' || !this._els.dialog || !this._els.dialog.open) return;
        const body = this._els.dialogBody;
        if (!body || !body.querySelector || !body.querySelector('[data-deal-window]')) { this._dialogKind = null; return; }
        const html = this._dealWindowHtml(this._view);
        if (html && html !== body.innerHTML) {
            const active = document.activeElement;
            const inBody = active && body.contains(active);
            const sel = inBody && active.tagName === 'SELECT' ? [...body.querySelectorAll('select')].indexOf(active) : -1;
            const pos = inBody && ['INPUT', 'SELECT'].includes(active.tagName) ? { sel, i: [...body.querySelectorAll('input,select')].indexOf(active) } : null;
            body.innerHTML = html;
            if (typeof EUContentUI !== 'undefined') EUContentUI.bind(body, cmd => { if (this._onContent) this._onContent(cmd); });
            if (pos && pos.i >= 0) { const el = body.querySelectorAll('input,select')[pos.i]; if (el && el.focus) el.focus({ preventScroll: true }); }
            if (this._onDomSync) this._onDomSync();
        }
    },
    /** The Missions hand as its own centre-screen window (the top-bar Миссии button). */
    openMissionsWindow() {
        const view = this._view;
        if (!view || typeof EUContentUI === 'undefined') return false;
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogRealmCard = null;
        this._dialogKind = 'missions';
        this._els.dialogBody.innerHTML = this._missionsWindowCache = this._missionsWindowHtml(view);
        this._bindMissionTree(view);
        EUContentUI.bind(this._els.dialogBody, cmd => { if (this._onContent) this._onContent(cmd); });
        if (this._onDomSync) this._onDomSync();
        if (this._els.dialog.classList && this._els.dialog.classList.remove) this._els.dialog.classList.remove('mission-tree-wide');
        if (!this._els.dialog.open) this._els.dialog.showModal();
        return true;
    },
    _missionsWindowHtml(view) {
        const P = EUPresentation;
        const body = typeof EUContentUI !== 'undefined' ? EUContentUI.missions(view) : '';
        const choice = view.missionChoice || {
            chosen: (view.missions?.hand || []).map(m => m.id),
            options: view.missions?.canReplace ? view.missions.candidates : [],
            done: view.mats?.[view.you?.seat]?.missionsDone,
        };
        return `<div class="help-content" data-missions-window="1">
            <span class="eyebrow">${P.esc(t('hud.tabs.missions'))}</span>
            <h2 id="eu-dialog-title" class="visually-hidden">${P.esc(t('hud.tabs.missions'))}</h2>
            ${view.missions?.tree?.length ? `<details data-replacement-tree><summary class="mission-tree-open">${P.icon('book')} ${P.esc(t('missions.treeOpen'))}</summary>${this._missionTreeHtml(view.missions.tree, view.seats?.find(s => s.you), choice, true)}</details>` : ''}
            ${body}
        </div>`;
    },
    _bindMissionTree(view) {
        const tree = this._els.dialogBody.querySelector('[data-replacement-tree]');
        tree?.addEventListener('toggle', () => { if (tree.open) this._layoutMissionTree(view.missions.tree); });
    },
    /** Re-render the open missions window on every fresh view, like the deal window. */
    _refreshMissionsDialog() {
        if (this._dialogKind !== 'missions' || !this._els.dialog || !this._els.dialog.open) return;
        const body = this._els.dialogBody;
        if (!body || !body.querySelector || !body.querySelector('[data-missions-window]')) { this._dialogKind = null; return; }
        const html = this._missionsWindowHtml(this._view);
        if (html && html !== this._missionsWindowCache) {
            const active = document.activeElement;
            const inBody = active && body.contains(active);
            const pos = inBody && ['INPUT', 'SELECT'].includes(active.tagName) ? [...body.querySelectorAll('input,select')].indexOf(active) : -1;
            const saved = ['[data-mission-out]', '[data-mission-in]'].map(sel => [sel, body.querySelector(sel)?.value]);
            const expanded = ['[data-replacement-tree]', '[data-mission-preview]'].filter(sel => body.querySelector(sel)?.open);
            body.innerHTML = this._missionsWindowCache = html;
            for (const [sel, value] of saved) {
                const field = body.querySelector(sel);
                if (field && [...field.options].some(o => o.value === value)) field.value = value;
            }
            this._bindMissionTree(this._view);
            for (const sel of expanded) { const section = body.querySelector(sel); if (section) section.open = true; }
            if (typeof EUContentUI !== 'undefined') EUContentUI.bind(body, cmd => { if (this._onContent) this._onContent(cmd); });
            if (pos >= 0) { const el = body.querySelectorAll('input,select')[pos]; if (el && el.focus) el.focus({ preventScroll: true }); }
            if (this._onDomSync) this._onDomSync();
        }
    },
    /** The state-religion change, as its own window off the Religion card. */
    openStateReligion() {
        const view = this._view, P = EUPresentation;
        const d = view && view.diplo && view.diplo.relationActions;
        const costs = view && view.religion && view.religion.steps;
        if (!d) return this.toast('Смена религии сейчас недоступна.');
        const faith = { catholic: 'Католичество', protestant: 'Протестантизм', 'counter-reformed': 'Контрреформация' };
        const L = (k, v) => t(k, v);
        const esc = v => P.esc(v);
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogRealmCard = null;
        this._els.dialogBody.innerHTML = `<div class="help-content"><span class="eyebrow">${esc(L('religion.changeState'))}</span><h2 id="eu-dialog-title">${esc(L('realm.stateFaith'))}</h2>
            <form data-state-religion>
                <small>Обычная смена: −${costs?.change.prestige ?? 1} ${P.rich('[Prestige]')}, −${costs?.change.stability ?? 1} ${P.rich('[Stability]')}; затем выбор брака, перенос влияния и ${P.rich('[Unrest]')}. Контрреформация: ${P.mpChip('adm', costs?.change.counterReformed ?? 3)}, без этих последствий.</small>
                <label>Новая вера<select data-state-faith ${d.religion.length ? 'required' : 'disabled'}><option value="">${d.religion.length ? 'Выберите…' : 'Нет доступного перехода'}</option>${d.religion.map(f => `<option value="${esc(f)}">${esc(faith[f] || f)}</option>`).join('')}</select></label>
                <button type="submit" ${d.religion.length ? '' : 'disabled'}>Сменить веру · действие</button>
                <small class="content-error" role="status"></small>
            </form></div>`;
        if (typeof EUContentUI !== 'undefined') EUContentUI.bind(this._els.dialogBody, cmd => { if (this._onContent) this._onContent(cmd); });
        if (this._els.dialog.classList && this._els.dialog.classList.remove) this._els.dialog.classList.remove('mission-tree-wide');
        if (!this._els.dialog.open) this._els.dialog.showModal();
        return true;
    },
    /** While a realm card window is open, each new view redraws it in place. */
    _refreshRealmDialog() {
        const id = this._dialogRealmCard;
        if (!id || !this._els.dialog || !this._els.dialog.open) return;
        const body = this._els.dialogBody;
        if (!body || !body.querySelector || !body.querySelector(`[data-realm-dialog="${id}"]`)) { this._dialogRealmCard = null; return; }
        const html = this._realmCardHtml(id);
        if (html && html !== body.innerHTML) { body.innerHTML = html; if (typeof EUContentUI !== 'undefined') EUContentUI.bind(body, cmd => { if (this._onContent) this._onContent(cmd); }); if (this._onDomSync) this._onDomSync(); }
    },
    /** The quick realm tools under the top rail: one live figure per card and a
     *  dot when an action there is affordable right now. */
    _refreshRealmTools(view, mat, active) {
        const nav = this.root.querySelector('#eu-realm-tools');
        if (!nav) return;
        nav.hidden = !mat || view.phase !== 'play';
        if (nav.hidden) return;
        const econ = view.economy || {}, monarch = mat.monarch || { adm: 0, dip: 0, mil: 0 };
        const ideas = view.ideas?.columns || {};
        const open = ['adm', 'dip', 'mil'].flatMap(deck => (ideas[deck] || []).filter(it => !it.done).map(it => ({ deck, cost: Number(it.cost || 0) })));
        const affordable = open.filter(it => (monarch[it.deck] || 0) >= it.cost).length;
        const stab = Number(mat.stability) || 0, stabCost = econ.stabilityCost;
        const loans = econ.loans ?? (mat.interest || []).length;
        const set = (id, text, dot) => {
            const b = nav.querySelector(`[data-realm-tool="${id}"]`); if (b) b.textContent = text;
            const d = nav.querySelector(`[data-realm-tool-dot="${id}"]`); if (d) d.hidden = !dot;
        };
        set('ideas', '', active && affordable > 0);
        set('missions', '', false);
        set('religion', '', false);
        // The Court button carries no figure: the hand's characters are visible
        // on the cards themselves, the number said nothing the table doesn't.
        set('court', '', false);
    },
    setTab(tab) {
        // Missions and Diplomacy live in centre-screen windows now, not drawer sections.
        if (tab === 'missions') { this.openMissionsWindow(); return; }
        if (tab === 'diplo') { this.openDealWindow(); return; }
        this._tab = tab;
        if (this.root.classList && this.root.classList.add) this.root.classList.add('drawer-open');
        const toggle = this.root.querySelector('#eu-drawer-toggle');
        if (toggle && toggle.setAttribute) toggle.setAttribute('aria-expanded', 'true');
        const map = { events: '#eu-events', info: '#eu-info', log: '#eu-log' };
        for (const [key, sel] of Object.entries(map)) {
            const panel = this.root.querySelector(sel);
            if (panel) panel.hidden = tab !== key;
            const btn = this.root.querySelector('[data-tab="' + key + '"]');
            if (btn && btn.setAttribute) btn.setAttribute('aria-selected', String(tab === key));
        }
    },

    setEvents(cards, available, played = [], waitingRealms = null) {
        this._waitingRealms = waitingRealms;
        this._playedEvents = played;
        const list = Array.isArray(cards) ? cards : []; this._events = list; this._eventAvailable = available;
        for (const counter of this.root.querySelectorAll('[data-event-count]')) counter.textContent = String(list.length);
        this.root.querySelector('[data-events-note]').textContent = available ? 'Выберите одно событие' : 'В фазе действий';
        const lang = typeof EUI18n !== 'undefined' ? EUI18n.lang : 'ru';
        const key = JSON.stringify([list, played, waitingRealms, available, lang]); if (key === this._eventsKey) return; this._eventsKey = key;
        const P = EUPresentation, L = (k, v) => t(k, v);
        const waiting = this.root.querySelector('[data-events-waiting]');
        waiting.hidden = waitingRealms === null;
        waiting.innerHTML = waitingRealms === null ? '' : waitingRealms.length ? `<b>${L('events.waiting')}</b>${waitingRealms.map(id => `<span role="img" aria-label="${P.esc(P.realm(id))}" title="${P.esc(P.realm(id))}">${P.shield(id)}</span>`).join('')}` : L('events.allPicked');
        const tile = (card, position, record = null) => {
            const art = card.faceUp && P.art(card);
            // Ruler ADM/DIP/MIL numbers stay inside the opened card («Открыть карту»):
            // the right-side feed entry names the faction, never its stat line.
            if (!record && card.options && card.options.length && !this._eventChoices[card.id]) this._eventChoices[card.id] = card.options[0].key || card.options[0].choice;
            const ducats = Math.round(Number(card.ducats) || 0);
            const ducatTag = ducats > 0 ? `<b class="event-ducats" title="${P.esc(L(record ? 'events.ducatsCollected' : 'events.ducatsOn'))}">${P.icon('coin')}${ducats}</b>` : '';
            const coat = card.faceUp && card.realm ? `<span class="event-coat" title="${P.esc(P.realm(card.realm))}">${P.shield(card.realm)}</span>` : '';
            const kicker = !card.faceUp ? L('events.closed') : card.realm ? `${L('events.factionOf')} ${P.realm(card.realm)}` : L('events.ofAge');
            const action = card.faceUp ? available ? 'Выбрать решение' : 'Осмотреть карту'
                : card.revealAfter === 'missions' ? L('events.afterMissions') : card.revealAfter > 1 ? L('events.afterSeveral', {n:card.revealAfter}) : L('events.afterNext');
            return `<article class="event-card ${card.faceUp ? '' : 'face-down'} ${card.realm ? 'is-faction' : ''} ${record ? 'event-played' : ''}"><button type="button" class="event-open" ${record ? 'data-activity-event' : 'data-event-open'}="${P.esc(card.id)}" ${card.faceUp ? '' : 'disabled'}>
                <span class="event-art ${art ? '' : 'engraved'}" ${art ? `style="background-image:url('${art}')"` : ''}>${art ? '' : P.icon('crown')}${coat}${ducatTag}<i>${String(position).padStart(2,'0')}</i></span>
                <span class="event-caption"><small>${P.esc(kicker).toUpperCase()}</small><strong>${P.esc(card.faceUp ? P.title(card.title || card.id) : 'История ещё не открыта')}</strong><span>${record ? this._eventPickerBadge(record) : P.esc(action)} ${P.icon('arrow')}</span></span></button></article>`;
        };
        this._els.eventCards.innerHTML = list.map((card, i) => tile(card, i + 1)).join('') + played.map((record, i) =>
            tile({ ...P.eventCard(record.id), id: record.id, faceUp: true, ducats: record.ducats }, record.position || list.length + i + 1, record)
        ).join('') || '<div class="empty-inspector">' + P.icon('book') + '<p>События появятся с началом раунда.</p></div>';

    },

    onPlan(fn) { this._onPlan = fn; },
    setPlan(draft) {
        this._planDraft = draft || null;
        if (this._els.planButton) this._els.planButton.textContent = draft ? 'Заготовленный ход ✓' : 'Заготовленный ход';
        this._refreshPlanningNotice();
    },
    setPlanUncertain(value) { this._planUncertain = !!value; },
    _planDetails(draft) {
        const P = EUPresentation;
        const cmd = draft.command || {}, G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        const raw = [cmd.area,cmd.where,cmd.from,cmd.to,...(cmd.lines || []).flatMap(line => [line.where,line.from,line.to])].filter(x => typeof x === 'string');
        const links = [...new Set(raw)].map(value => {
            const city = /^port:/i.test(value) ? value.slice(5) : G?.provinceName(value, this._view?.opts?.startYear || 1444);
            const area = !city && G?.areaName(value, this._view?.opts?.startYear || 1444);
            const sea = !city && !area && G?.seaName(value);
            const id = city || area || sea, kind = city ? 'city' : area ? 'area' : 'sea';
            return id ? `<button type="button" class="eu-maplink" data-map-kind="${kind}" data-map-id="${P.esc(id)}" data-map-label="${P.esc(P.entity(id))}">${P.esc(P.entity(id))}</button>` : '';
        }).filter(Boolean);
        const terms = {recruit:'act.recruit',move:'act.move',naval:'act.naval',siege:'act.siege',coreToken:'core',research:'idea',colonize:'act.colonize',explore:'act.explore',takeEvent:'event',playCard:'actionCard',influence:'influence',declareWar:'act.declareWar',trade:'act.trade'};
        const term = terms[cmd.t];
        return `<h3>${P.esc(draft.title)} ${term ? `<span class="activity-term" data-term="${P.esc(term)}" tabindex="0" role="button" aria-label="Что это?">?</span>` : ''}</h3><dl class="plan-details">${(draft.lines || []).map(line => `<div><dt>${P.esc(line.label)}</dt><dd>${['Текст карты','Текст события','Эффект идеи'].includes(line.label) ? P.rich(line.value).replace(/\n/g, '<br>') : P.esc(line.value)}</dd></div>`).join('')}</dl>${links.length ? `<p>Посмотреть на карте: ${links.join(' · ')}</p>` : ''}`;
    },
    setPlanRestore(show) { if (this._els.planRestore) this._els.planRestore.hidden = !show; },
    closePlanPrompt() { const d = this._els.planConfirm; if (d?.open) d.close(); },
    showPlanPrompt(draft) {
        const d = this._els.planConfirm, body = this._els.planConfirmBody;
        if (!d || !body || d.open) return;
        body.innerHTML = `<div class="help-content"><h2 id="eu-plan-confirm-title">Вы хотите разыграть заготовленное действие?</h2>${this._planDetails(draft)}<div class="plan-buttons"><button type="button" data-plan-minimize>Свернуть и посмотреть карту</button><button type="button" class="primary" data-plan-confirm>Разыграть</button><button type="button" data-plan-decline>Нет, я передумал</button></div></div>`;
        if (!d._planCancelBound) { d.addEventListener('cancel', e => { e.preventDefault(); if (this._onPlan) this._onPlan('minimize'); }); d._planCancelBound = true; }
        if (typeof d.show === 'function') d.show(); else d.showModal();
    },
    _planningNoticeHtml() {
        if (!this._planningMode || this._planNoticeHidden || this._planNoticeSessionHidden) return '';
        const title = this._planDraft ? 'Ход заготовлен' : 'Сейчас вы можете заготовить ход';
        const description = this._planDraft
            ? 'Действие сохранено только у вас. Оно не изменит игру и будет предложено для подтверждения в ваш ход.'
            : 'Выбранное действие сохранится только у вас. Оно не изменит игру и будет предложено для подтверждения в ваш ход.';
        return `<div class="plan-notice-content"><button type="button" class="plan-notice-close" data-plan-notice-close aria-label="Закрыть подсказку на эту партию" title="Закрыть подсказку на эту партию">×</button><strong>${title}</strong><span>${description}</span><button type="button" data-plan-notice-hide>Понятно, больше не показывать</button></div>`;
    },
    // The temporary dismissal belongs to this room in this browser tab. A lobby
    // starts a new party; reconnecting to an ongoing one does not reset it.
    setPlanningNoticeContext(room, phase) {
        const key = room ? 'euPlanNoticeSession:' + room : null;
        if (key !== this._planNoticeSessionKey) {
            this._planNoticeSessionKey = key;
            try { this._planNoticeSessionHidden = !!key && sessionStorage.getItem(key) === '1'; }
            catch { this._planNoticeSessionHidden = false; }
        }
        if (phase === 'lobby') {
            this._planNoticeSessionHidden = false;
            try { if (key) sessionStorage.removeItem(key); } catch { /* storage is optional */ }
        }
    },
    _refreshPlanningNotice() {
        const html = this._planningNoticeHtml();
        if (this._els.planNotice) { this._els.planNotice.innerHTML = html; this._els.planNotice.hidden = !html; }
        this._els.dialogBody?.querySelectorAll('.plan-notice-content').forEach(el => {
            if (html) el.outerHTML = html; else el.remove();
        });
    },
    setPlanningMode(active) {
        this._planningMode = !!active;
        if (this._planNoticeHidden === undefined) {
            try { this._planNoticeHidden = localStorage.getItem('euPlanNoticeHidden') === '1'; } catch { this._planNoticeHidden = false; }
        }
        this._refreshPlanningNotice();
    },
    dismissPlanningNotice() {
        this._planNoticeSessionHidden = true;
        try { if (this._planNoticeSessionKey) sessionStorage.setItem(this._planNoticeSessionKey, '1'); } catch { /* storage is optional */ }
        this._refreshPlanningNotice();
    },
    hidePlanningNotice() {
        this._planNoticeHidden = true;
        try { localStorage.setItem('euPlanNoticeHidden', '1'); } catch { /* storage is optional */ }
        this._refreshPlanningNotice();
    },
    openPlan() {
        if (!this._view || this._view.phase !== 'play') return;
        const old = this._planDraft;
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<div class="help-content plan-editor"><h2 id="eu-dialog-title">Заготовленный ход</h2>${old ? `<div class="plan-current">${this._planUncertain ? '<p class="plan-warning">Связь прервалась после отправки. Проверьте журнал: повторной отправки не будет.</p>' : ''}${this._planDetails(old)}<button type="button" data-plan-delete>Отменить заготовку</button></div>` : '<p>Пока заготовки нет.</p>'}<p>Чтобы ${old ? 'изменить' : 'заготовить'} действие, выберите его обычным способом на карте, в картах или инструментах державы, пока ход другого игрока. Новое действие заменит предыдущее.</p><p>Заготовка хранится только в этом окне браузера и удалится при перезагрузке.</p></div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    onContent(fn) { this._onContent = fn; },
    _mySeat(view) {
        const v = view || this._view;
        if (!v) return null;
        if (v.you && Number.isInteger(v.you.seat)) return v.you.seat;
        const s = (v.seats || []).find(x => x.you);
        return s ? s.seat : null;
    },
    _isActiveTurn(view) {
        const v = view || this._view, seat = this._mySeat(v);
        if (!v || !Number.isInteger(seat)) return false;
        const mat = v.mats && v.mats[seat];
        if (v.planningMode) return true;
        return v.phase === 'play' && !v.eventResolution && !(v.battles || []).some(b => b.open)
            && !v.trade?.pending?.length && v.turn?.phase === 'action'
            && Number(v.turn.seat) === Number(seat) && !(mat && mat.hasPassed);
    },
    setContent(view) {
        const seat = this._mySeat(view);
        const mat = Number.isInteger(seat) && view.mats ? view.mats[seat] : null;
        const lang = typeof EUI18n !== 'undefined' ? EUI18n.lang : 'ru';
        const lastUnrest = (view.log || []).slice().reverse().find(row => row.kind === 'peaceStep' && row.data?.step === 'H');
        const key = JSON.stringify([lastUnrest, view.missions, view.milestones, view.eventResolution, view.preparedEvent, view.displayActions, view.trade, view.peace, view.diplo,
            view.battles, view.ideas, Object.values(view.mats || {}).map(m => [m.id, m.ideas]), view.economy, view.army?.reserve, view.characters, view.religion?.religion, view.religion?.areas, view.empire?.emperor,
            view.empire?.mine, view.curia?.controller, view.npr?.enemies, view.powerStruggles, view.battleground, view.battlegroundProvinces, view.turn?.phase, view.turn?.seat,
            mat?.ducats, mat?.stability, mat?.monarch, mat?.ruler, mat?.interest?.length, mat?.hasPassed, view.action?.events, lang,
            view.eventResolution?.id, view.eventResolution?.decision?.token, view.eventResolution?.preview?.token]);
        if (key === this._contentKey) return;
        this._contentKey = key;
        const decisionKey = view.eventResolution?.decision ? view.eventResolution.id + ':' + view.eventResolution.decision.token
            : view.eventResolution?.preview ? view.eventResolution.id + ':preview:' + view.eventResolution.preview.token
            : view.eventResolution?.canWithdraw ? view.eventResolution.id + ':offer'
            : (view.battles || []).find(b => b.open && b.mine) ? 'battle:' + (view.battles || []).find(b => b.open && b.mine).id : '';
        const newDecision = decisionKey && decisionKey !== this._decisionKey; this._decisionKey = decisionKey;
        const event = this.root.querySelector('[data-content-event]');
        const hasCUI = typeof EUContentUI !== 'undefined';
        const pending = view.eventResolution, decision = pending && pending.decision;
        const center = this._els && this._els.decision;
        // A decision the player must take is shown at the BOTTOM of the screen,
        // over the hand — never buried in the right drawer — and it lets the map
        // through, so a "choose a province" choice can be answered by clicking.
        if (event && hasCUI) event.innerHTML = EUContentUI.battles(view) + (decision ? '' : EUContentUI.event(view)) + EUContentUI.peace(view)
            + (lastUnrest ? `<details class="unrest-report"><summary>Итог беспорядков · ${EUPresentation.esc(lastUnrest.at)}</summary>${EUContentUI.unrestChanges(lastUnrest.data.done)}</details>` : '');
        if (center && hasCUI) { center.innerHTML = decision ? EUContentUI.event(view) : ''; center.hidden = !decision; }
        // The revealed Trade Cards are laid out in the middle of the table, as cards.
        const tradeBox = this.root.querySelector('#eu-trade-table'), tradeBody = this.root.querySelector('[data-trade-table]');
        if (tradeBox && tradeBody && hasCUI && EUContentUI.tradeTable) {
            const html = view.trade?.pending?.length ? EUContentUI.tradeTable(view) : '';
            tradeBody.innerHTML = html; tradeBox.hidden = !html;
            if (this.root.classList) this.root.classList.toggle('in-trade', !!html);
        }
        this._renderRealmPanel(view);
        this._refreshMissionsDialog();
        const send = command => { if (this._onContent) this._onContent(command); };
        if (hasCUI) {
            if (event) EUContentUI.bind(event, send);
            if (center && decision) EUContentUI.bind(center, send);
            if (tradeBody && tradeBody.innerHTML) EUContentUI.bind(tradeBody, send);
        }
        // A decision with nothing left to choose (single variant, every target
        // forced by the card) is answered once, right here — no confirm click.
        // A saved draft that still matches waits for its own confirm button.
        if (decision && hasCUI && center && !(view.preparedEvent && view.preparedEvent.event === pending.id && view.preparedEvent.matches)) {
            const autoKey = decision.token != null ? 't' + decision.token : 'l' + pending.id + ':' + (decision.variants || []).map(v => v.id).join('|');
            if (this._autoAnswered !== autoKey) {
                const auto = EUContentUI.autoAnswer(decision);
                if (auto) {
                    this._autoAnswered = autoKey;
                    send({ t: 'answerEvent', event: pending.id, ...(decision.token == null ? {} : { decision: Number(decision.token) }), ...auto });
                }
            }
        }
        const ownBattle = (view.battles || []).some(b => b.open && b.mine);
        if ((decision && !center) || view.eventResolution?.preview || view.eventResolution?.canWithdraw || view.trade?.pending?.length || ownBattle) this.setTab('events');
        if (newDecision && this._els.events) this._els.events.scrollTop = 0;
        const eventsNeeded = Number(view.events?.perRound) || 1;
        const eventsTaken = Number(seat != null && view.action?.events?.[seat]) || 0;
        const needsEvent = this._isActiveTurn(view) && eventsTaken < eventsNeeded;
        const eventAlert = !!(needsEvent || view.eventResolution?.decision || view.eventResolution?.preview || view.trade?.pending?.length || ownBattle);
        const missionReady = !!(view.missions?.canScore && (view.missions.hand || []).some(m => m.met === true));
        const evDot = this.root.querySelector('[data-event-alert]'); if (evDot) evDot.hidden = !eventAlert;
        const msDot = this.root.querySelector('[data-mission-alert]') || this.root.querySelector('[data-realm-tool-dot="missions"]'); if (msDot) msDot.hidden = !missionReady;
        const drDot = this.root.querySelector('[data-drawer-alert]'); if (drDot) drDot.hidden = !(eventAlert || missionReady);
        if (this.root.classList) this.root.classList.toggle('needs-event', eventAlert);
        this.setWaitBar(this._waitText(view));
    },
    /** The top window while another seat answers: a status, not a toast — it
     *  stays until the decision is made. */
    setWaitBar(text) {
        const bar = this._els && this._els.waitBar;
        if (!bar) return;
        const value = text || '';
        const span = bar.querySelector && bar.querySelector('[data-wait-text]');
        if (span && span.textContent !== value) span.textContent = value;
        bar.hidden = !value;
        this._positionActivityFeed();
    },
    _waitText(view) {
        const pending = view && view.eventResolution;
        if (!pending || pending.waitingBattle || pending.decision) return '';
        const mySeat = this._mySeat(view);
        if (mySeat != null && Number(pending.seat) === Number(mySeat)) return '';
        const seat = (view.seats || []).find(s => Number(s.seat) === Number(pending.seat));
        const name = (seat && seat.name) || 'Игрок';
        const P = EUPresentation;
        if (pending.rebelStep && pending.rebelStep.who !== view.mats?.[mySeat]?.id) return 'Ожидание: ' + name + ' принимает решение';
        const entry = pending.effectSource && P._glossary()?.get(P.secondaryTerm(pending.effectSource.symbol));
        const what = [entry && entry.title[P._isRu() ? 0 : 1], pending.wait || pending.title].filter(Boolean).join(' · ');
        return 'Ожидание: ' + name + ' принимает решение' + (what ? ': ' + what : '');
    },
    _renderWarsBlock(view) {
        const P = EUPresentation, L = (k, v) => t(k, v);
        const seat = this._mySeat(view), mat = seat != null && view.mats?.[seat];
        if (!mat) return '';
        const active = this._isActiveTurn(view);
        const myId = mat.id;
        const wars = (view.diplo?.wars || []).filter(w => !w.ended && (w.attacker === myId || w.defender === myId));
        const enemyIds = new Set(wars.map(w => w.attacker === myId ? w.defender : w.attacker));
        const nprEnemies = (view.npr?.enemies || []);
        for (const e of nprEnemies) enemyIds.add(e.id);
        const allies = new Set((mat.alliances || []).concat(view.diplo?.alliances || []));
        const otherPrs = Object.values(view.mats || {}).filter(m => m && m.id && m.id !== myId && !enemyIds.has(m.id) && !allies.has(m.id));
        const otherNprs = (view.npr?.others || []).filter(r => !enemyIds.has(r.id)).slice(0, 40);
        const mp = view.diplo?.warPower ?? 1;
        return `<section class="realm-card wars-card">
            <div class="realm-card-head"><h4>${P.icon('swords')} ${P.esc(L('realm.wars'))} ${P.helpBtn ? P.helpBtn('act.declareWar', 'eu-help-inline') : ''}</h4><span class="cost-chip main">${P.mpChip('mil', mp)}</span></div>
            ${wars.length || nprEnemies.length ? `<ul class="war-list">${wars.map(w => {
                const foe = w.attacker === myId ? w.defender : w.attacker;
                return `<li>${P.shield(foe, 'mini-shield')}<span><b>${P.esc(P.realm(foe))}</b><small>${w.attacker === myId ? 'Вы атаковали' : 'Оборона'}</small></span></li>`;
            }).join('')}${nprEnemies.map(e => `<li>${P.shield(e.id, 'mini-shield')}<span><b>${P.esc(P.realm(e.id) || e.name)}</b><small>Малая держава · ${P.esc(e.provinces)} пров.</small></span></li>`).join('')}</ul>` : `<p class="muted small-note">${P.esc(L('realm.noWars'))}</p>`}
            ${otherPrs.length ? `<div class="war-picker-row"><select data-war-pr-select aria-label="${P.esc(L('realm.warPr'))}">${otherPrs.map(m => `<option value="${P.esc(m.id)}">${P.esc(P.realm(m.id))}</option>`).join('')}</select><button type="button" class="danger-btn" ${active ? '' : 'disabled'} data-war-pr-go title="${P.esc(active ? '' : L('action.notYourTurn'))}">${P.esc(L('info.declareWar'))}</button>${this._cbButton()}</div>` : ''}
            ${otherNprs.length ? `<details class="compact-details"><summary>${P.esc(L('realm.warNpr'))}</summary><div class="war-picker-row"><select data-war-npr-select aria-label="${P.esc(L('realm.warNpr'))}">${otherNprs.map(r => `<option value="${P.esc(r.id)}">${P.esc(P.realm(r.id) || r.name)}</option>`).join('')}</select><button type="button" class="danger-btn" ${active ? '' : 'disabled'} data-war-npr-go>${P.esc(L('info.declareWar'))}</button>${this._cbButton()}</div></details>` : ''}
        </section>`;
    },
    /** Face-up cards and markers only; the hidden draw order never reaches the HUD. */
    _powerStrugglesHtml(view) {
        const P = EUPresentation, deck = view.powerStruggles || {}, active = deck.active || [];
        const areas = view.battleground || [], provinces = view.battlegroundProvinces || [];
        if (!active.length && !deck.upcoming && !areas.length && !provinces.length) return '';
        const book = EU_DATA.powerstruggles?.cards || [];
        const title = id => P.powerStruggle(book.find(c => c.id === id) || { id }).title;
        const ru = P._isRu(), label = (a, b) => ru ? a : b;
        const notices = [...new Set([...active, deck.upcoming].filter(Boolean))].map(id => {
            const status = deck.automation?.[id] || {}, warnings = [];
            if (status.manualCriteria) warnings.push(label('дополнительные условия не подсчитываются автоматически', 'additional criteria are not scored automatically'));
            if (status.provisionalAreas) warnings.push(label('области и подсчёт приблизительны — требуется сверка с картой', 'Areas and scoring are approximate — check the board'));
            if (status.provisionalCriteria) warnings.push(label('отдельные условия требуют сверки с правилами', 'some criteria need verification against the rules'));
            if (status.missingStartingTax?.length) warnings.push(label('нет исходного дохода для', 'starting Tax Income missing for') + ' ' + status.missingStartingTax.map(id => P.realm(id)).join(', '));
            if (!warnings.length) return '';
            const card = book.find(c => c.id === id), loc = P.powerStruggle(card || { id });
            return `<details class="compact-details" data-struggle-warning="${P.esc(id)}"><summary>${P.esc(title(id))}: ${P.esc(warnings.join('; '))}</summary>${loc.bg ? `<p>${P.esc(loc.bg)}</p>` : ''}${(loc.criteria || []).map(line => `<p>${P.esc(line)}</p>`).join('')}</details>`;
        }).join('');
        return `<section class="realm-card" data-term="battleground">
            <div class="realm-card-head"><h4>${P.icon('swords')} ${P.esc(label('Борьба за власть', 'Power Struggles'))}</h4></div>
            ${active.length ? `<div class="realm-kv"><span>${P.esc(label('Активные', 'Active'))}</span><b>${active.map(id => P.esc(title(id))).join(', ')}</b></div>` : ''}
            ${deck.upcoming ? `<div class="realm-kv"><span>${P.esc(label('Следующая', 'Upcoming'))}</span><b>${P.esc(title(deck.upcoming))}</b></div>` : ''}
            ${areas.length ? `<p class="muted small-note">${P.esc(label('Области борьбы', 'Battleground Areas'))}: ${areas.map(a => P.esc(P.entity(a))).join(', ')}</p>` : ''}
            ${provinces.length ? `<p class="muted small-note">${P.esc(label('Провинции с маркерами', 'Marked Provinces'))}: ${provinces.map(a => P.esc(P.entity(a))).join(', ')}</p>` : ''}
            ${notices}
        </section>`;
    },
    _achievementShields(realms, label, withNames = false) {
        const P = EUPresentation, ids = [...new Set(realms.filter(Boolean))];
        if (!ids.length) return '';
        return `<span class="achievement-shields"><span class="${withNames ? '' : 'visually-hidden'}">${P.esc(label)}:</span>${ids.map(id => {
            const name = P.esc(P.realm(id));
            return `<span class="achievement-realm" title="${name}">${P.shield(id)}<span${withNames ? '' : ' class="visually-hidden"'}>${name}</span></span>`;
        }).join('')}</span>`;
    },
    _ideaShields(view, id) {
        const owners = Object.values(view?.mats || {}).filter(mat => mat.ideas?.includes(id));
        return this._achievementShields(owners.map(mat => mat.id), t('realm.researchedBy'));
    },
    _milestonesHtml(view, seat) {
        const P = EUPresentation, marks = view.milestones || [];
        return `<section class="realm-card" data-realm-card="milestones">
            <div class="realm-card-head"><h4>${P.icon('laurel')} ${P.esc(t('realm.milestones'))}</h4></div>
            <p>${P.esc(t(marks.length ? 'milestone.how' : 'milestone.empty'))}</p>
            ${marks.map(m => {
                const text = P.milestone(m), scored = m.scored || [], mine = scored.includes(seat);
                const prestige = view.missions?.milestonePrestige?.[scored.length] ?? 0;
                return `<article class="realm-card">
                    <h4>${P.esc(text.title)}</h4><p>${P.rich(text.req)}</p>
                    <small>${P.esc(t('milestone.reward'))}: ${P.milestoneRewardHtml(prestige, m.reward)}</small>
                    ${this._achievementShields(scored.map(i => view.mats?.[i]?.id), t('milestone.scorers'), true)}
                    ${mine ? `<p>${P.esc(t('milestone.done'))}</p>` : ''}
                </article>`;
            }).join('')}
        </section>`;
    },
    _renderRealmPanel(view) {
        const el = this._els.realmPanel;
        if (!el) return;
        const P = EUPresentation, L = (k, v) => t(k, v);
        const seat = this._mySeat(view), mat = seat != null && view.mats?.[seat];
        if (!mat || view.phase !== 'play') { el.innerHTML = ''; this._refreshRealmTools(view, null, false); return; }
        const active = this._isActiveTurn(view);
        this._refreshRealmTools(view, mat, active);
        const econ = view.economy || {};
        const ducats = Math.round(Number(mat.ducats) || 0);
        const monarch = mat.monarch || { adm: 0, dip: 0, mil: 0 };
        const loans = econ.loans ?? (mat.interest || []).length;
        const loanLimit = econ.loanLimit ?? 5;
        const loanDucats = econ.loanDucats ?? 5;
        const loanRepay = econ.loanRepay ?? 6;
        const stab = Number(mat.stability) || 0;
        const stabCost = econ.stabilityCost;
        const res = view.army?.reserve || {};
        const heldIdeas = new Set((view.ideas?.mine || []).map(i => i.id));
        const serfdom = heldIdeas.has('MIL-IDEA-09');
        const refreshPer = heldIdeas.has('MIL-IDEA-05') ? 6 : (view.army?.refreshPerPower ?? 3);
        const turnReason = view.eventResolution ? 'Сначала завершите событие.' : (view.battles || []).some(b => b.open) ? 'Сначала завершите бой.' : view.trade?.pending?.length ? 'Сначала завершите торговлю.' : mat.hasPassed ? 'Вы уже спасовали в этом раунде.' : view.turn?.phase !== 'action' ? 'Доступно в фазе действий.' : 'Доступно в ваш ход.';
        const reserveReason = !(res.exhausted > 0) ? 'Нет уставших отрядов для восстановления.' : serfdom ? 'Для «Крепостного права» нужно выбрать города для беспокойства; этот выбор здесь пока недоступен.' : '';
        const reasonHtml = reason => reason ? `<small class="action-disabled-reason">${P.esc(reason)}</small>` : '';
        const raiseReason = !active ? turnReason : '';

        const chars = view.characters || { advisors: [], general: null, hand: [] };
        const handChars = (chars.hand || []).filter(c => c.kind && c.name);
        const merchants = view.trade?.merchants || [];
        const ideas = view.ideas?.columns || { adm: [], dip: [], mil: [] };
        const dissent = (view.religion?.areas || []).filter(a => a && a.area);
        const canConvert = !!view.religion?.canConvert && active;
        const emp = view.empire || {};
        const curia = view.curia || {};
        const crusadeNow = curia.crusade || null;
        const muslimIds = new Set((((typeof EU_DATA !== 'undefined' && EU_DATA.realms && EU_DATA.realms.realms) || [])).filter(r => String(r.religion1444 || '').toLowerCase() === 'muslim').map(r => r.id));
        const muslimByArea = new Map();
        for (const p of (view.sieges?.provinces || [])) {
            if (!p.owner || !muslimIds.has(p.owner) || !p.area) continue;
            const key = String(p.area).toUpperCase();
            const row = muslimByArea.get(key) || { area: p.area, count: 0, owners: new Set() };
            row.count += 1; row.owners.add(p.owner); muslimByArea.set(key, row);
        }
        const crusadeAreas = [...muslimByArea.values()].filter(r => r.count >= 2).sort((x, y) => String(x.area).localeCompare(String(y.area)));
        const crusadeRealms = [...new Set(crusadeAreas.flatMap(r => [...r.owners]))].sort();
        const curiaText = curia.sejm ? (curia.controller ? `${P.realm(curia.controller)} · места в сейме: ${curia.most}` : 'Места в сейме не заняты') : curia.controller ? `${P.realm(curia.controller)} · ${L('realm.curiaControl', { n: curia.most ?? 0 })}` : L('realm.curiaNone');
        const game = typeof EUGame3D !== 'undefined' ? EUGame3D : null;
        const nodeIdOf = name => {
            const list = game?.world?.tradeNodesList ? game.world.tradeNodesList() : [];
            const hit = list.find(n => String(n.name).toLowerCase() === String(name).toLowerCase() || n.id === name);
            return hit ? hit.id : '';
        };
        const html = `
            ${this._powerStrugglesHtml(view)}
            ${this._milestonesHtml(view, seat)}
            <section class="realm-card" data-realm-card="diplomacy">
                <div class="realm-card-head"><h4>${P.icon('coin')} ${P.esc(L('realm.diplomacy'))}</h4></div>
                ${typeof EUContentUI !== 'undefined' ? (EUContentUI.relationForms ? EUContentUI.relationForms(view) : '') + EUContentUI.influenceAction(view) + EUContentUI.relationActions(view) : ''}
                ${this._renderWarsBlock ? this._renderWarsBlock(view) : ''}
            </section>
            <section class="realm-card" data-realm-card="treasury">
                <div class="realm-card-head"><h4>${P.icon('coin')} ${P.esc(L('realm.treasury'))} ${P.helpBtn ? P.helpBtn('act.loans', 'eu-help-inline') : ''}</h4><span class="cost-chip minor">${P.esc(L('realm.tagMinor'))}</span></div>
                <div class="realm-kv"><span>${P.esc(L('stat.ducats'))}</span><b>${ducats}</b></div>
                <div class="realm-kv" data-term="loan"><span>${P.esc(L('realm.loans'))}</span><b>${loans} / ${loanLimit}</b></div>
                <div class="realm-btn-row">
                    <button type="button" data-realm-cmd="takeLoan" ${loans >= loanLimit ? 'disabled' : ''}>${P.costHtml(L('realm.takeLoan', { n: loanDucats }))}</button>${reasonHtml(loans >= loanLimit ? 'Достигнут предел займов.' : '')}
                    <button type="button" data-realm-cmd="repayLoan" ${loans <= 0 || ducats < loanRepay ? 'disabled' : ''}>${P.costHtml(L('realm.repayLoan', { n: loanRepay }))}</button>${reasonHtml(loans <= 0 ? 'Нет непогашенных займов.' : '')}
                </div>
            </section>
            <section class="realm-card" data-realm-card="stability">
                <div class="realm-card-head"><h4>${P.icon('balance')} ${P.esc(L('realm.stability'))} ${P.helpBtn ? P.helpBtn('act.stability', 'eu-help-inline') : ''}</h4><span class="cost-chip main">${P.esc(L('realm.tagMain'))}</span></div>
                <div class="realm-kv"><span>${P.esc(L('stat.stability'))}</span><b>${stab > 0 ? '+' + stab : stab} / +${econ.stabilityMax ?? 3}</b></div>
                <div class="stability-effects"><strong>Влияние стабильности</strong><ul>
                    <li${stab === -3 ? ' class="current"' : ''}><b>−3</b> — −2 дуката и −1 власть монарха при сборе дохода; в фазу мира добавьте 1 беспокойство в городе.</li>
                    <li${stab === -2 ? ' class="current"' : ''}><b>−2</b> — −2 дуката при сборе дохода; в фазу мира добавьте 1 беспокойство в городе.</li>
                    <li${stab === -1 ? ' class="current"' : ''}><b>−1</b> — −2 дуката при сборе дохода.</li>
                    <li${stab === 0 ? ' class="current"' : ''}><b>0</b> — без изменения дохода и власти.</li>
                    <li${stab === 1 ? ' class="current"' : ''}><b>+1</b> — +2 дуката при сборе дохода.</li>
                    <li${stab === 2 ? ' class="current"' : ''}><b>+2</b> — +2 дуката при сборе дохода; в фазу мира можно убрать 1 беспокойство.</li>
                    <li${stab === 3 ? ' class="current"' : ''}><b>+3</b> — +2 дуката и +2 власти монарха при сборе дохода; в фазу мира можно убрать 1 беспокойство.</li>
                </ul></div>
                <div class="realm-btn-row">
                    ${stabCost == null ? `<span class="muted small-note">${P.esc(L('realm.maxStab'))}</span>`
                        : `<button type="button" data-realm-cmd="increaseStability" ${active && monarch.adm >= stabCost ? '' : 'disabled'}>${P.costHtml(L('realm.raiseStab', { cost: stabCost }))}</button>${reasonHtml(raiseReason)}`}
                </div>
            </section>
            <section class="realm-card" data-realm-card="reserve">
                <div class="realm-card-head"><h4>${P.icon('reserve')} ${P.esc(L('realm.reserve'))} ${P.helpBtn ? P.helpBtn('manpower', 'eu-help-inline') : ''}</h4><span class="cost-chip minor">${P.esc(L('realm.tagMinor'))}</span></div>
                <div class="reserve-grid">
                    <div data-term="manpower"><b>${res.available ?? 0}</b><small>${P.esc(L('realm.available'))}</small></div>
                    <div data-term="manpower"><b>${res.exhausted ?? 0}</b><small>${P.esc(L('realm.exhausted'))}</small></div>
                    <div data-term="army"><b>${res.deployed ?? 0}</b><small>${P.esc(L('realm.deployed'))}</small></div>
                </div>
                <div class="realm-btn-row">
                    <button type="button" data-realm-cmd="refreshManpower" data-count="${Math.min(res.exhausted || 0, refreshPer)}" ${reserveReason || monarch.mil < (view.army?.recruitMP ?? 1) ? 'disabled' : ''}>${P.costHtml(L('realm.refreshMp', { n: refreshPer }))}</button>${reasonHtml(reserveReason)}
                </div>
            </section>
            <section class="realm-card" data-realm-card="trade">
                <div class="realm-card-head"><h4>${P.icon('globe')} ${P.esc(L('realm.trade'))} ${P.helpBtn ? P.helpBtn('act.trade', 'eu-help-inline') : ''}</h4><span class="cost-chip main">${P.mpChip('dip', view.trade?.numbers?.power ?? 1)}</span></div>
                <div class="realm-btn-row">
                    <button type="button" data-layer="trade">${P.esc(L('info.openTradeLayer'))}</button>
                </div>
                ${merchants.length ? `<ul class="mini-link-list">${merchants.map(m => {
                    const nid = nodeIdOf(m.node);
                    const used = !!m.usedRound && m.usedRound === `${view.turn?.age}.${view.turn?.round}`;
                    const nodeLabel = (nid && P.tradeNode(nid) !== nid) ? P.tradeNode(nid) : P.tradeNode(m.node);
                    return `<li><button type="button" ${nid ? `data-trade-go="${P.esc(nid)}"` : 'disabled'}><span>${P.esc(nodeLabel)}</span><small>${P.esc(L(used ? 'trade.used' : 'trade.ready'))}</small></button></li>`;
                }).join('')}</ul>` : `<p class="muted small-note">${P.esc(L('realm.noMerchants'))}</p>`}
            </section>
            <section class="realm-card" data-realm-card="court">
                <div class="realm-card-head"><h4>${P.icon('crown')} ${P.esc(L('realm.court'))} ${P.helpBtn ? P.helpBtn('act.court', 'eu-help-inline') : ''}</h4><span class="cost-chip minor">${P.esc(L('realm.tagMinor'))}</span></div>
                ${P.characterCardHtml ? P.characterCardHtml(mat.ruler, { label: L('realm.ruler'), emptyText: P._isRu() ? 'Междуцарствие' : 'Interregnum', compact: true }) : ''}
                ${(chars.advisors || []).length ? `<ul class="char-list">${chars.advisors.map(a => `<li><span><b>${P.esc(P.characterName(a.name))}</b><small>${P.mpChip(String(a.type || '').toLowerCase(), a.skill != null ? '+' + a.skill : '')} · ${P.mpChip('ducats', '−' + (a.upkeep || 0))}${a.mortality ? ' · ' + P.mortalityIcon(a.mortality) : ''}</small></span><button type="button" data-fire-char="${P.esc(a.type || '')}">${P.esc(L('realm.fire'))}</button></li>`).join('')}</ul>` : `<p class="muted small-note">${P.esc(L('realm.noAdvisors'))}</p>`}
                ${chars.general ? `<div class="char-row-single"><span><b>${P.esc(P.characterName(chars.general.name))}</b><small>${P.esc(L('hand.leader'))}${chars.general.dice ? ' · ' + P.diceHtml(chars.general.dice) + ' ' + P.esc(P.diceLabel(chars.general.dice)) : ''}${chars.general.mortality ? ' · ' + P.mortalityIcon(chars.general.mortality) : ''}</small></span><button type="button" data-fire-char="general">${P.esc(L('realm.fire'))}</button></div>` : `<p class="muted small-note">${P.esc(L('realm.noGeneral'))}</p>`}
                ${handChars.length ? `<details class="compact-details"><summary>${P.esc(L('realm.fromHand'))} (${handChars.length})</summary><ul class="char-list">${handChars.map(c => {
                    const isAdv = c.kind === 'advisor';
                    const costHtml = isAdv ? P.mpChip('ducats', '−' + (c.upkeep || 0)) : P.mpChip('mil', '−' + (c.appoint || 0));
                    const sk = c.skills || (typeof c.skill === 'object' ? c.skill : null) || c.abilities;
                    const stats = isAdv ? P.mpChip(String(c.type || '').toLowerCase(), '+' + (c.skill || 0)) : sk ? ['adm','dip','mil'].map(k => P.mpChip(k, sk[k] ?? 0)).join(' ') : '';
                    const why = view.turn?.phase !== 'action' ? 'Назначение доступно в фазе действий.' : mat.hasPassed ? 'После паса назначение недоступно.' : (view.battles || []).some(b => b.open) ? 'Сначала завершите бой.' : isAdv && (chars.advisors || []).some(a => a.type === c.type) ? 'Советник этого типа уже назначен.' : !isAdv && chars.general ? 'Сначала снимите действующего полководца.' : !isAdv && c.appoint === null ? 'Этот персонаж не может быть назначен полководцем.' : '';
                    const insufficient = isAdv ? ducats < (c.upkeep || 0) : monarch.mil < (c.appoint || 0);
                    return `<li><span><button type="button" data-card-open="${P.esc(c.instance)}" class="char-open-link">${P.esc(P.characterName(c.name))}</button><small>${P.esc(L(isAdv ? 'hand.advisor' : 'hand.leader'))}${stats ? ' · ' + stats : ''}${c.dice ? ' · ' + P.diceHtml(c.dice) + ' ' + P.esc(P.diceLabel(c.dice)) : ''}${c.mortality ? ' · ' + P.mortalityIcon(c.mortality) : ''} · ${isAdv ? 'Назначение и содержание за раунд:' : 'Стоимость назначения:'} ${costHtml}</small>${reasonHtml(why)}</span><button type="button" data-disabled-reason="${P.esc(why || (isAdv ? `Требуется ${c.upkeep} дукатов, у вас ${ducats}.` : `Требуется ${c.appoint} военной власти, у вас ${monarch.mil}.`))}" data-card-appoint="${P.esc(c.instance)}" data-appoint-as="${isAdv ? 'advisor' : 'general'}" ${why || insufficient ? 'disabled' : ''}>Назначить</button></li>`;
                }).join('')}</ul></details>` : ''}
            </section>
            <section class="realm-card" data-realm-card="ideas">
                <div class="realm-card-head"><h4>${P.icon('book')} ${P.esc(L('realm.ideas'))} ${P.helpBtn ? P.helpBtn('act.ideas', 'eu-help-inline') : ''}</h4><span class="cost-chip main">${P.esc(L('realm.tagMain'))}</span></div>
                <div class="idea-columns">${['adm','dip','mil'].map(deck => {
                    const list = ideas[deck] || [];
                    const label = P.deckLabel(deck);
                    const pool = monarch[deck] || 0;
                    return `<details class="compact-details"><summary>${P.mpChip(deck, '')} ${P.esc(label)} (${list.length})</summary><div class="idea-list">${list.map(it => {
                        const loc = P.idea(it);
                        return `<article class="idea-item ${it.done ? 'done' : ''}">
                        <div class="idea-head"><b>${P.esc(loc.title)}</b><span>${it.basic ? `<span class="idea-basic" data-term="basicIdea" tabindex="0">Базовая идея ⓘ</span>` : ''}${it.done ? P.esc(L('realm.researched')) : ''}</span></div>
                        ${this._ideaShields(view, it.id)}${P.ideaSectionsHtml(it)}
                        ${it.done ? '' : `<div class="idea-action">${reasonHtml(!active ? turnReason : '')}<button type="button" data-realm-cmd="research" data-idea="${P.esc(it.id)}" data-disabled-reason="${P.esc(!active ? turnReason : `Для исследования требуется ${it.cost} ${deck.toUpperCase()}, у вас ${pool}.`)}" ${active && pool >= Number(it.cost || 0) ? '' : 'disabled'}>${P.esc(L('realm.research'))} ${P.mpChip(deck, it.cost)}</button></div>`}
                    </article>`;
                    }).join('')}</div></details>`;
                }).join('')}</div>
            </section>
            <section class="realm-card" data-realm-card="religion">
                <div class="realm-card-head"><h4>${P.icon('shield')} ${P.esc(L('realm.religion'))} ${P.helpBtn ? P.helpBtn('act.religion', 'eu-help-inline') : ''}</h4></div>
                <div class="realm-kv"><span data-term="stateReligion">${P.esc(L('realm.stateFaith'))}</span><b${this._faithTermAttr(view.religion?.religion)}>${P.esc(view.religion?.religion ? P.religion(view.religion.religion).label : '—')}</b></div>
                <div class="realm-btn-row"><button type="button" data-state-religion-open ${active ? '' : 'disabled'}>${P.esc(L('religion.changeState'))}</button></div>
                <div class="realm-kv" data-term="emperor"><span>${P.esc(L('realm.emperor'))}</span><b>${emp.emperor?.realm ? P.esc(P.realm(emp.emperor.realm)) : '—'}</b></div>
                ${emp.emperor ? `<div class="realm-kv" data-term="imperialAuthority"><span>${P.esc(L('realm.authority'))}</span><b>${P.esc(P.realm(emp.emperor.realm))}: ${emp.emperor.authority ?? 0} / ${emp.cap ?? 0}</b></div>` : ''}
                ${emp.mine?.emperor ? `<div class="realm-btn-row"><button type="button" data-realm-cmd="raiseAuthority" ${active ? '' : 'disabled'}>${P.esc(L('realm.raiseAuth'))}</button>${reasonHtml(!active ? turnReason : '')}</div>` : ''}
                <div class="realm-kv" data-term="cardinal"><span>${P.esc(curia.sejm ? 'Сейм' : L('realm.curia'))}</span><b>${P.esc(curiaText)}</b></div>
                ${!curia.sejm && curia.catholics ? `<p class="curia-personal">${P.esc(!curia.catholics.includes(mat.id) ? L('realm.curiaOutside') : L('realm.myCardinals', { n: (curia.track || []).filter(s => s.realm === mat.id).length + Number(curia.roma === mat.id) }))}</p>` : ''}
                <div class="realm-kv" data-term="cardinal"><span>${P.esc(L('realm.crusade'))}</span><b>${crusadeNow ? `${P.esc(P.area(crusadeNow.area))} · ${P.esc(P.realm(crusadeNow.by))} · ${P.esc(crusadeNow.round || '')}` : P.esc(L('realm.crusadeNone'))}</b></div>
                ${curia.mine && !crusadeNow ? `<div class="crusade-declare"><label>${P.esc(L('realm.crusadeArea'))}<select data-crusade-area ${crusadeAreas.length ? '' : 'disabled'}>${crusadeAreas.map(r => `<option value="${P.esc(r.area)}">${P.esc(P.area(r.area))} · ${r.count}</option>`).join('')}</select></label><label>${P.esc(L('realm.crusadeFoe'))}<select data-crusade-realm ${crusadeAreas.length ? '' : 'disabled'}><option value="">${P.esc(L('realm.crusadeNoWar'))}</option>${crusadeRealms.map(id => `<option value="${P.esc(id)}">${P.esc(P.realm(id))}</option>`).join('')}</select></label><button type="button" data-crusade-go ${active && crusadeAreas.length ? '' : 'disabled'}>${P.esc(L('realm.declareCrusade'))}</button>${reasonHtml(!active ? turnReason : (!crusadeAreas.length ? L('realm.crusadeNoAreas') : ''))}</div>` : ''}
                ${dissent.length ? `<details class="compact-details"><summary>${P.esc(L('realm.dissent'))} (${dissent.length})</summary><ul class="char-list">${dissent.slice(0, 12).map(d => `<li><span><b>${P.esc(P.area(d.area))}</b><small>${P.esc(P.religion(d.faith).label)}</small></span><button type="button" data-realm-cmd="convertArea" data-area="${P.esc(d.area)}" ${canConvert ? '' : 'disabled'}>${P.esc(L('info.convert'))}</button>${reasonHtml(!canConvert ? (!active ? turnReason : 'Обращение области сейчас недоступно по условиям религии.') : '')}</li>`).join('')}</ul></details>` : ''}
            </section>
        `;
        if (html !== this._realmKey) { this._realmKey = html; el.innerHTML = html; this._refreshRealmDialog(); }
        this._refreshDealDialog();
        if (this._onDomSync) this._onDomSync();
    },

    setHand(cards) {
        const list = Array.isArray(cards) ? cards : []; this._hand = list;
        const L = (k, v) => t(k, v);
        this.root.querySelector('[data-hand-count]').textContent = String(list.length);
        const display = this._view?.phase === 'lobby' ? [] : this._view?.displayActions || [];
        const unpaid = list.filter(c => !c.paid).length;
        const playable = list.filter(c => c.paid && c.canPlay).length;
        const noteEl = this.root.querySelector('[data-hand-note]');
        if (noteEl) noteEl.textContent = unpaid ? `${unpaid} ${L('hand.unpaid')}` : playable ? `${playable} доступно` : list.length ? 'Нажмите на карту, чтобы прочитать' : 'Три колоды действий';
        if (noteEl && display.length) noteEl.textContent = `${list.length ? noteEl.textContent + ' · ' : ''}${L('hand.onTable')}: ${display.length}`;
        if (this.root.classList) this.root.classList.toggle('has-hand', list.length + display.length > 0);
        const phase = this._view && this._view.turn && this._view.turn.phase;
        const flow = phase === 'draw' ? this._view?.draw?.flow : null;
        const selector = this.root.querySelector('[data-draw-selector]');
        if (selector) {
            selector.hidden = !(flow?.canChoose || flow?.canFinishMissions);
            if (flow?.canFinishMissions) {
                selector.innerHTML = '<strong>Выбор миссий:</strong><button type="button" data-open-tab="missions">Открыть миссии</button><button type="button" data-finish-missions>Выбор миссий завершён</button>';
            } else if (flow?.canChoose) {
                selector.innerHTML = `<strong>${flow.stage === 'bonus' ? 'Дополнительная карта за 1 административную власть:' : `Осталось: ${flow.remaining}`}</strong>`
                    + ['ADM','DIP','MIL'].map(deck => `<button type="button" data-draw-deck="${deck}" ${flow.available?.[deck] ? '' : 'disabled'}>${EUPresentation.esc(EUPresentation.deckLabel(deck))}</button>`).join('')
                    + (flow.stage === 'bonus' ? '<button type="button" data-draw-skip-bonus>Без дополнительной карты</button>' : '');
            }
        }
        const lang = typeof EUI18n !== 'undefined' ? EUI18n.lang : 'ru';
        // §5.2 Appoint shortcut state: the hand button mirrors the court
        // panel's gates, so its inputs join the key — a pass, an open battle
        // or a spent price would otherwise leave the button stale.
        const aptSeat = this._mySeat(this._view);
        const aptMat = aptSeat != null && this._view && this._view.mats ? this._view.mats[aptSeat] : null;
        const aptOpen = !!((this._view && this._view.battles) || []).some(b => b && b.open);
        const aptSetup = phase === 'draw' && (!flow || (flow.canKeep ?? (flow.stage === 'settle'))) && !!flow?.initial;
        const aptKey = JSON.stringify([aptOpen, aptMat ? [!!aptMat.hasPassed, aptMat.ducats, aptMat.monarch ? aptMat.monarch.mil : null, !!aptMat.general, !!aptMat.admiral, (aptMat.advisors || []).map(a => String((a && a.type) || '').toLowerCase()).sort().join('|')] : null]);
        const key = JSON.stringify([list, display, this._keepCost, phase, lang, flow, aptKey]);
        if (key === this._handKey) return; this._handKey = key;
        const P = EUPresentation;
        const cleanup = phase === 'cleanup';
        if (this._dialogKind === 'display' && this._els.dialog.open) {
            const current = display.find(c => c.id === this._dialogCard);
            if (!current) this.closeDialog();
            else if (JSON.stringify(current) !== this._displayDetailKey) this.openCard(current.id, 'display');
        }
        if (!list.length && !display.length) {
            this._els.handCards.innerHTML = `<div class="empty-hand"><div class="deck-stack" aria-hidden="true">${['ADM','DIP','MIL'].map(deck => `<div class="deck-back" style="--deck:${P.decks[deck][2]}">${P.icon(P.decks[deck][1])}<small>${P.esc(P.deckLabel(deck, true))}</small></div>`).join('')}</div><div><strong>Совет ждёт ваших решений</strong><span>Карты управления, дипломатии<br>и военного дела.</span></div></div>`;
            return;
        }
        this._els.handCards.innerHTML = list.map((card, i) => {
            const art = P.art(card), deck = P.decks[card.deck] || ['Карта', 'cards', '#7b7764'];
            const price = card.price || {};
            const pwr = price.power || {};
            const costHtml = P.costHtml({ adm: pwr.adm, dip: pwr.dip, mil: pwr.mil, ducats: price.ducats }) || '—';
            const costTip = [pwr.adm ? `${pwr.adm} ${L('stat.adm')}` : '', pwr.dip ? `${pwr.dip} ${L('stat.dip')}` : '', pwr.mil ? `${pwr.mil} ${L('stat.mil')}` : '', price.ducats ? `${price.ducats} дук.` : ''].filter(Boolean).join(' + ') || 'Бесплатно';
            const chKind = card.character && card.character.kind ? L(card.character.kind === 'leader' ? 'hand.leader' : 'hand.advisor') : '';
            const ch = card.character;
            const chStat = ch && P.characterSummary ? P.characterSummary(ch) : '';
            const advisorType = String(ch?.type || '').toLowerCase();
            const advisorIcons = ch?.kind === 'advisor' && ['adm', 'dip', 'mil'].includes(advisorType) && (ch.skill == null || typeof ch.skill !== 'object');
            const chStatHtml = advisorIcons
                ? P.mpChip(advisorType, ch.skill != null ? '+' + ch.skill : '') + (ch.upkeep != null ? ' · ' + P.mpChip('ducats', ch.upkeep) : '')
                : P.esc(chStat || chKind);
            const subtitleHtml = ch?.name ? P.esc(P.characterName(ch.name)) + (chStatHtml ? ' · ' + chStatHtml : '') : P.esc(P.cardType(card.type) || 'Действие');
            const isPlayable = !!(card.paid && card.canPlay);
            const battleOnly = card.type === 'Battle Action' && card.group !== 'MIL-10' && !card.id?.startsWith('MIL-10-');
            const cls = !card.paid ? 'unpaid' : isPlayable ? 'playable' : '';
            return `<article class="hand-card ${cls}" style="--deck:${deck[2]};--card-index:${i}">
                <button class="card-face" data-card-open="${P.esc(card.instance)}" aria-label="Осмотреть: ${P.esc(P.title(card.title || card.id))}">
                    <span class="card-band">${P.icon(deck[1])}<small>${P.esc(P.deckLabel(card.deck))}</small><b class="card-cost" title="${P.esc(costTip)}">${costHtml}</b></span>
                    <span class="card-art ${art ? '' : 'engraved'}" ${art ? `style="background-image:url('${art}')"` : ''}>${art ? '' : P.icon(deck[1])}</span>
                    <strong class="card-name">${P.esc(P.title(card.title || card.id))}</strong><small class="card-character">${subtitleHtml}</small>
                </button>
                <div class="hand-card-actions">${!card.paid
                    ? `<button class="keep-btn" data-card-keep="true" data-instance="${P.esc(card.instance)}" ${phase && phase !== 'draw' || flow && (!(flow.canKeep ?? (flow.stage === 'settle')) || flow.initial && flow.kept >= flow.maxKeep) ? 'disabled' : ''}>${P.esc(L('hand.keep'))} <b>${this._keepCost}</b>${P.icon('coin')}</button><button data-card-keep="false" data-instance="${P.esc(card.instance)}" ${flow && !(flow.canKeep ?? (flow.stage === 'settle')) ? 'disabled' : ''} title="${P.esc(L('hand.discard'))}" aria-label="${P.esc(L('hand.discard'))}: ${P.esc(P.title(card.title))}">${P.icon('close')}</button>`
                    : cleanup && !isPlayable ? `<button data-card-discard="${P.esc(card.instance)}">${P.esc(L('hand.discard'))}</button>`
                    : isPlayable ? (card.play || card.id?.startsWith('MIL-10-')
                        ? `<button class="play-btn" data-card-open="${P.esc(card.instance)}">${P.icon('play')}${P.esc(L('hand.choosePlay'))}</button>`
                        : `<button class="play-btn" data-card-play="${P.esc(card.instance)}">${P.icon('play')}${P.esc(L('hand.play'))}</button>`)
                    : `<span>${P.icon('check')} ${P.esc(L(battleOnly ? 'hand.battleOnly' : 'hand.inHand'))}</span>`}</div>
            </article>`;
        }).join('') + display.map((card, i) => {
            const deck = P.decks[card.deck] || ['', 'cards', '#7b7764'], art = P.art(card), id = P.esc(card.id);
            const uses = `${card.remaining}/${card.uses}`, title = P.esc(P.title(card.title));
            return `<article class="hand-card on-table ${card.decision ? 'playable' : ''}" style="--deck:${deck[2]};--card-index:${list.length + i}">
                <button type="button" class="card-face" data-display-open="${id}"><span class="card-band">${P.icon(deck[1])}<small>${P.esc(L('hand.onTable'))}</small><b title="${P.esc(L('hand.usesLeft'))}">${uses}</b></span>
                <span class="card-art ${art ? '' : 'engraved'}" ${art ? `style="background-image:url('${art}')"` : ''}>${art ? '' : P.icon(deck[1])}</span>
                <strong class="card-name">${title}</strong><small class="card-character">${P.esc(L('hand.usesLeft'))}: ${uses}</small></button>
                <div class="hand-card-actions"><button type="button" data-display-open="${id}" class="${card.decision ? 'play-btn' : ''}">${P.esc(L(card.decision ? 'hand.useDisplay' : 'hand.inspectDisplay'))}</button></div></article>`;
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
        this._els.dialogBody.innerHTML = `<div class="help-content"><h2 id="eu-dialog-title">Отступление · ${P.esc(P.area(battle.where))}</h2>
            <p>Выберите направление. Один отряд будет потерян.</p>
            <form data-battle-retreat><label>Куда<select name="to" required>${battle.retreatOptions.map(to => `<option value="${P.esc(to)}">${P.esc(P.entity(to))}</option>`).join('')}</select></label>
            <button type="submit" class="primary">Отступить</button></form></div>`;
        this._els.dialogBody.querySelector('form').addEventListener('submit', e => {
            e.preventDefault();
            if (this._onContent) this._onContent({ t: 'retreat', where: battle.where, to: e.currentTarget.querySelector('select').value });
            this.closeDialog();
        });
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    focusTradeTable() { this.root.querySelector('#eu-trade-table:not([hidden])')?.focus(); },
    openCard(id, kind) {
        if (this._els.dialog.classList && this._els.dialog.classList.remove) this._els.dialog.classList.remove('mission-tree-wide');
        const P = EUPresentation, L = k => t(k);
        let card = (kind === 'display' ? this._view?.displayActions || [] : kind === 'hand' ? this._hand : this._events).find(c => (kind === 'hand' ? c.instance : c.id) === id);
        let pendingReadOnly = false;
        if (!card && kind === 'event' && this._view?.eventResolution?.id === id && P.eventCard) {
            const raw = P.eventCard(id);
            if (raw) { card = { ...raw, faceUp: true }; pendingReadOnly = true; }
        }
        if (!card || (kind === 'event' && !card.faceUp)) return;
        const art = P.art(card);
        const deck = P.decks[card.deck] || ['Событие эпохи', 'book', '#9c8558'];
        const deckTitle = card.deck ? P.deckLabel(card.deck) : (P._isRu() ? 'Событие эпохи' : 'Age Event');
        this._hideReturnCard();
        this._lastFocus = document.activeElement; this._dialogCard = id; this._dialogKind = kind;
        if (kind === 'display') this._displayDetailKey = JSON.stringify(card);
        const rawText = kind === 'event' ? P.eventText(card) : P.cardText(card);
        const lines = (Array.isArray(rawText) ? rawText : String(rawText || '').split('\n')).map(s => String(s || '').trim()).filter(Boolean);
        const locTitle = P.title(card.title || card.id);
        const options = card.collective ? [] : card.options || [];
        const locOpts = (card.options || []).map(opt => ({ opt, loc: P.eventOption(card.id, opt), hasCrown: /^\[корона\]/i.test(String(opt.title || '')) }));
        const mySeat = this._mySeat(this._view);
        const others = (this._view?.seats || []).filter(s => s.realm && s.seat !== mySeat);
        const otherPicker = card.collective && card.collective !== 'all' ? `<label>Участник события<select data-event-other>${others.map(s => `<option value="${s.seat}">${P.esc(s.name)} · ${P.esc(P.realm(s.realm))}</option>`).join('')}</select></label>` : '';
        const flow = this._view?.draw?.flow;
        const canKeep = this._view && this._view.turn && this._view.turn.phase === 'draw' && (!flow || (flow.canKeep ?? (flow.stage === 'settle')));
        const keepAllowed = canKeep && !(flow?.initial && flow.kept >= flow.maxKeep);
        const cleanup = this._view && this._view.turn?.phase === 'cleanup';
        const ch = kind === 'hand' && card.character && card.character.name ? card.character : null;
        const rawEv = kind === 'event' && P.eventCard ? P.eventCard(card.id) : null;
        const evRuler = kind === 'event' && (card.ruler || (rawEv && rawEv.ruler)) ? (card.ruler || rawEv.ruler) : null;
        const myMat = mySeat != null && this._view?.mats ? this._view.mats[mySeat] : null;
        const canAppoint = !!(ch && ch.kind && (this._view?.turn?.phase === 'action' && Number(this._view.turn.seat) === Number(mySeat) && !(myMat && myMat.hasPassed) || canKeep && flow?.initial));
        const appointBtn = canAppoint ? `<button type="button" data-card-appoint="${P.esc(id)}" data-appoint-as="${ch.kind === 'advisor' ? 'advisor' : 'general'}">${P.icon('crown')}${P.esc(L(ch.kind === 'advisor' ? 'hand.appointAdvisor' : 'hand.appointLeader'))} ${ch.kind === 'advisor' ? P.mpChip('ducats', ch.upkeep || 0) : P.mpChip('mil', ch.appoint || 0)}</button>` : '';
        const pwr = card.price && card.price.power || {};
        const cardCostHtml = kind === 'hand' ? P.costHtml({ adm: pwr.adm, dip: pwr.dip, mil: pwr.mil, ducats: card.price && card.price.ducats }) : '';
        let charBlockHtml = '';
        if (ch && P.characterCardHtml) {
            const existingAdv = ch.kind === 'advisor' && myMat ? (myMat.advisors || []).find(a => String(a.type || '').toLowerCase() === String(ch.type || '').toLowerCase()) : null;
            const existingGen = ch.kind === 'leader' && myMat ? myMat.general : null;
            const replaceNote = existingAdv ? `<small class="char-replace-note">${P._isRu() ? `Заменит текущего советника: ${P.esc(P.characterName(existingAdv.name))}` : `Will replace current advisor: ${P.esc(P.characterName(existingAdv.name))}`}</small>`
                : existingGen ? `<small class="char-replace-note">${P._isRu() ? `Заменит текущего генерала: ${P.esc(P.characterName(existingGen.name))}` : `Will replace current general: ${P.esc(P.characterName(existingGen.name))}`}</small>` : '';
            charBlockHtml = `<div class="detail-character-wrap">${P.characterCardHtml(ch)}${replaceNote}</div>`;
        } else if (evRuler && P.characterCardHtml) {
            const incoming = { name: evRuler.name, skill: evRuler.abilities || evRuler.skill, mortality: evRuler.mortality, dice: evRuler.battleDice || evRuler.dice, illHealth: evRuler.illHealth };
            // The stat diff against MY ruler belongs only to MY realm's events:
            // someone else's event shows its ruler as a plain card.
            const evRealm = rawEv?.realm || card.realm || null;
            const mine = !!(myMat && myMat.id && evRealm && String(evRealm).toLowerCase() === String(myMat.id).toLowerCase());
            charBlockHtml = `<div class="detail-character-wrap">${P.characterCardHtml(incoming, { label: P._isRu() ? 'Правитель события' : 'Event Ruler', compare: mine && myMat && myMat.ruler })}</div>`;
        }
        const unavailable = this._eventAvailable ? '' : this._view?.eventResolution ? 'Сначала завершите текущее событие.'
            : this._view?.battles?.some(b => b.open) ? 'Сначала завершите бой.' : this._view?.trade?.pending?.length ? 'Сначала завершите торговлю.'
            : this._view?.turn?.phase !== 'action' ? 'События выбирают в фазе действий.' : myMat?.hasPassed ? 'Вы уже спасовали.'
            : (this._view?.events?.taken || 0) >= (this._view?.events?.perRound || 1) ? 'Вы уже выбрали все события этого раунда.' : 'Сейчас ход другой державы.';
        const outcomeButton = opt => {
            const reason = opt.blocked || unavailable, key = P.esc(opt.key || opt.choice), tip = `outcome-tip-${P.esc(id)}-${key}`;
            const button = `<button type="button" class="event-outcome" data-event-pick="${P.esc(id)}" data-event-outcome="${key}" ${reason ? `disabled data-disabled-reason="${P.esc(reason)}" aria-describedby="${tip}"` : ''}>Выбрать этот исход</button>`;
            return reason ? `<span class="event-blocked" tabindex="0" aria-label="Выбрать этот исход" aria-describedby="${tip}">${button}<span role="tooltip" id="${tip}">${P.esc(reason)}</span></span>` : button;
        };
        const evActionsHtml = pendingReadOnly
            ? `<small class="muted">${P._isRu() ? 'Это событие сейчас активно — примите решение в панели «События».' : 'This event is currently resolving — make your choice in the Events panel.'}</small><button type="button" data-dialog-close>${P._isRu() ? 'Закрыть' : 'Close'}</button>`
            : `${otherPicker}${!options.length ? `<button class="primary" data-event-pick="${P.esc(id)}" data-disabled-reason="${P.esc(unavailable)}" ${this._eventAvailable ? '' : 'disabled'}>Разыграть событие ${P.icon('arrow')}</button>` : ''}${!options.length && unavailable ? `<small class="muted">${P.esc(unavailable)}</small>` : ''}`;
        const secondary = kind === 'event' ? (card.secondary || rawEv?.effects) : null;
        const dnprs = this._view?.scenarioLobby?.dnprs;
        const secondaryHtml = kind === 'event' && P.eventSecondaryHtml ? P.eventSecondaryHtml(secondary,
            dnprs?.byColour || dnprs?.active || this._view?.dnprAssignments) : '';
        const rulesLine = line => {
            if (kind !== 'event' && Number(card.uses) > 0) {
                const power = ({ ADM: 'adm', DIP: 'dip', MIL: 'mil' })[card.deck];
                const match = line.match(/^(.*?)(?:\*\*(\d+|X)\*\*\*?\s*—\s*\*\*|\*\*(\d+|X)\s*—\s*)(.+)$/);
                if (power && match) return P.rich(match[1]) + P.mpChip(power, match[2] || match[3]) + ' ' + P.rich('**' + match[4]);
            }
            // Some translations have plain action headings instead of Markdown.
            if (kind !== 'event' && /^-\s/.test(line) && !line.includes('**') && line.includes(':')) {
                const i = line.indexOf(':');
                return P.rich('**' + line.slice(0, i + 1) + '**' + line.slice(i + 1));
            }
            const rendered = P.rich(card.title === 'Commercial Growth' ? line.replace(/^\\\*\s*/, '') : line, { areaFirst: kind === 'event' });
            if (card.title === 'Commercial Growth') {
                return rendered.replace(P._isRu() ? /«Развитие»/ : /<em>Development<\/em>/,
                    match => `<span class="eu-term" data-term="developmentCard" tabindex="0" role="button">${match}</span>`);
            }
            return rendered;
        };
        const usesHtml = kind === 'display' ? EUContentUI.displayUses(card) : kind === 'hand' && Number(card.uses) > 0
            ? `<div class="card-uses"><b>Использований: ${P.esc(card.uses)}</b><span>Число использований считается отдельно от стоимости власти монарха.</span></div>` : '';
        this._els.dialogBody.innerHTML = `<div class="card-detail" style="--deck:${deck[2]}"><div class="detail-illustration ${art ? '' : 'engraved'}">${art ? `<img src="${P.esc(art)}" alt="">` : P.icon(deck[1])}<div class="detail-heading"><span class="detail-deck">${P.icon(deck[1])}${P.esc(deckTitle)}${cardCostHtml ? ' · ' + cardCostHtml : ''}</span><span class="eyebrow">${P.esc(card.id)}${card.type ? ' · ' + P.esc(P.cardType(card.type)) : ''}</span><h2 id="eu-dialog-title">${P.esc(locTitle)}</h2>${card.title && locTitle !== card.title ? `<p class="original-title">${P.esc(card.title)}</p>` : ''}</div></div><div class="detail-copy"><div class="rules-text">${lines.map(line => '<p>' + rulesLine(line) + '</p>').join('')}${locOpts.map(({ opt, loc, hasCrown }) => `<div class="event-option"><div><b>${P.esc(opt.choice || opt.key)}${hasCrown ? ' ' + P.tokenHtml('корона') : ''} · ${P.rich(loc.title, { areaFirst: kind === 'event' })}</b><p>${P.rich(loc.text, { areaFirst: kind === 'event' })}</p></div>${kind === 'event' && !pendingReadOnly && !card.collective ? outcomeButton(opt) : ''}</div>`).join('')}${!lines.length && !options.length ? '<p>Дополнительного текста в открытом состоянии карты нет.</p>' : ''}</div>
            ${usesHtml}${charBlockHtml}${secondaryHtml}
            <div class="detail-actions">${kind === 'hand' ? !card.paid ? `<button class="primary" data-card-keep="true" data-instance="${P.esc(id)}" ${keepAllowed ? '' : 'disabled'}>Оставить · ${P.mpChip('ducats', this._keepCost)}</button><button data-card-keep="false" data-instance="${P.esc(id)}" ${canKeep ? '' : 'disabled'}>Сбросить</button>${appointBtn}` : cleanup && !card.canPlay ? `<button data-card-discard="${P.esc(id)}">Сбросить карту</button>` : `${card.canPlay ? (card.group === 'MIL-10' || card.id?.startsWith('MIL-10-') ? `<button class="primary" data-card-recruit="${P.esc(id)}">Сыграть карту · Набор войск</button>` : card.play && typeof EUContentUI !== 'undefined' ? EUContentUI.form(card.play, 'playCard', card.instance) : `<button class="primary" data-card-play="${P.esc(id)}">Сыграть карту${cardCostHtml ? ' ' + cardCostHtml : ''}</button>`) : card.type === 'Battle Action' && card.group !== 'MIL-10' && !card.id?.startsWith('MIL-10-') ? `<span class="muted">${P.esc(L('hand.battleOnly'))}</span>` : '<span class="muted">Карта оплачена. Сейчас её нельзя сыграть.</span>'}${appointBtn}` : kind === 'display' ? (card.decision ? EUContentUI.form(card.decision, 'useDisplay', card.id) : `<small>${P.esc(L('hand.displayUnavailable'))}</small>`) : evActionsHtml}</div><small class="source-note">${P._isRu && !P._isRu() ? 'Hold cursor for 0.5s on an icon or underlined term for rules help. Click a realm or area name to locate it on the map.' : 'Удерживайте курсор 0,5 сек. на значке или подчёркнутом термине для справки. Нажмите на название страны или области, чтобы показать на карте.'}</small></div></div>`;
        if (typeof EUContentUI !== 'undefined') EUContentUI.bind(this._els.dialogBody, command => { if (this._onContent) this._onContent(command); });
        if (this._onDomSync) this._onDomSync();
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    closeDialog() {
        this._dialogRealmCard = null;
        if (this._els.dialog.classList && this._els.dialog.classList.remove) this._els.dialog.classList.remove('mission-tree-wide', 'realm-dossier-wide');
        this._dialogKind = null; this._dialogCard = null;
        this._missionEdges = null;
        if (this._els.dialog.open) this._els.dialog.close();
    },
    showHelp() {
        this._lastFocus = document.activeElement; this._dialogCard = null;
        const P = EUPresentation, L = key => t(key);
        const phases = ['draw','action','peace','income','cleanup'].map(p => `<li>${P.esc(L('phase.' + p + 'Tip'))}</li>`).join('');
        const rows = [
            [L('help.mouseLeft'), L('help.mouseLeftText')],
            [L('help.areas'), L('help.areasText')],
            [L('help.layers'), L('help.layersText')],
            [L('help.mouseRight'), L('help.mouseRightText')],
            [L('help.wheel'), L('help.wheelText')],
            [L('help.cards'), L('help.cardsText')],
            [L('help.endTurn'), L('help.endTurnText')],
        ];
        this._els.dialogBody.innerHTML = `<div class="help-content">
            <span class="eyebrow">${P.esc(L('help.kicker'))}</span>
            <h2 id="eu-dialog-title">${P.esc(L('help.title'))}</h2>
            <div class="help-section"><h3>${P.esc(L('help.phasesTitle'))}</h3><ol class="help-phases">${phases}</ol></div>
            <div class="help-section"><h3>${P.esc(L('help.actionsTitle'))}</h3><p>${P.esc(L('help.actionsText'))}</p></div>
            <div class="help-section"><h3>${P.esc(L('help.controlsTitle'))}</h3><dl>${rows.map(([k, v]) => `<dt>${P.esc(k)}</dt><dd>${P.esc(v)}</dd>`).join('')}</dl></div>
            <div class="help-section"><h3>${P.esc(L('help.shortcutsTitle'))}</h3><p class="help-shortcuts">${P.esc(L('help.shortcuts'))}</p></div>
            <button class="primary" data-dialog-close>${P.esc(L('help.button'))} ${P.icon('arrow')}</button>
        </div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },

    openMarchForecast(route, confirm) {
        const P = EUPresentation, d = route.opposition;
        this._lastFocus = document.activeElement; this._dialogCard = null;
        this._els.dialogBody.innerHTML = `<section class="help-content war-confirm-dialog" data-march-forecast>
            <span class="eyebrow">Перед маршем · сухопутный бой</span>
            <h2 id="eu-dialog-title">Оборона: ${P.mapLink('area', route.to)}</h2>
            <div class="march-balance"><div><small>Ваш марш</small><b>${P.esc(d.marching)} отр.</b><span>${P.mapLink('area', route.from)}</span></div>
            <div><small>Оборона</small><b>${P.esc(d.total)} отр.</b><span>${P.mapLink('area', route.to)}</span></div></div>
            ${d.forces.map(f=>`<div class="march-defender">${P.shield(f.realm,'mini-shield')} ${P.mapLink('realm', f.realm)} · ${f.npr?'Пехота':'Войска'} × ${P.esc(f.units)}</div>`).join('')}
            <p>Неигровая держава выставляет пехоту при входе в область, даже если на карте нет фигурки армии.${d.possibleLeader?' В начале боя защита может получить полководца из военной колоды.':''}</p>
            <div class="detail-actions"><button type="button" class="primary" data-confirm-march>Начать марш ${P.mpChip('mil',route.mil)}</button><button type="button" data-dialog-close>Не идти</button></div>
        </section>`;
        this._els.dialogBody.querySelector('[data-confirm-march]').onclick = () => { this.closeDialog(); confirm(); };
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },

    _confirmForecast(html, label, confirm) {
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<section class="help-content war-confirm-dialog" data-order-forecast>${html}
            <div class="detail-actions"><button type="button" class="primary" data-confirm-order>${label}</button><button type="button" data-dialog-close>Отмена</button></div></section>`;
        this._els.dialogBody.querySelector('[data-confirm-order]').onclick = () => { this.closeDialog(); confirm(); };
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },
    openNavalForecast(route, ships, from, to, confirm) {
        const P = EUPresentation, d = route.opposition;
        const place = (id, label) => /^port:/i.test(id) ? P.mapLink('city', id.slice(5), label) : P.mapLink('sea', id, label);
        this._confirmForecast(`<span class="eyebrow">Перед походом · морской бой</span><h2 id="eu-dialog-title">${place(route.to, to)}</h2>
            <div class="march-balance"><div><small>Отправляется</small><b>${P.esc(ships)} кор.</b><span>${place(route.from, from)}</span></div>
            <div><small>Оборона</small><b>${P.esc(d.total)} кор.</b><span>${place(route.to, to)}</span></div></div>
            ${d.forces.map(f=>`<div class="march-defender">${P.shield(f.realm,'mini-shield')} ${P.mapLink('realm', f.realm)} · ${f.npr?'Лёгкие корабли':'Корабли'} × ${P.esc(f.units)}</div>`).join('')}
            <p>При входе в морскую зону начнётся сражение.</p>`, 'Плыть '+P.mpChip('mil',this._view?.economy?.navalMP ?? 1),confirm);
    },
    openConversionForecast(view, area, confirm) {
        const P = EUPresentation, cost = view.religion.steps.convert, row = view.religion.areas.find(a=>a.area===area);
        if (!row?.unrest) return this.toast('Нет актуального прогноза для этой области. Выберите её ещё раз.');
        const {target, dice} = row.unrest;
        this._confirmForecast(`<span class="eyebrow">Перед обращением · религия</span><h2 id="eu-dialog-title">Обратить область: ${P.mapLink('area', area)}</h2>
            <p>${row?.faith ? P.esc(P.religion(row.faith).label)+' → ' : ''}${P.esc(P.religion(view.religion.religion).label)}</p>
            <p><b>Стоимость: ${P.costHtml({adm:cost.power, ducats:cost.ducats, influence:row?.influence})}</b></p>
            ${row.affected?.length > 1 ? `<p>Общий жетон: вера изменится вместе в областях ${row.affected.map(a=>P.mapLink('area',a)).join(', ')}.</p>` : ''}
            <section data-conversion-unrest>${target ? `<p>При обращении жетон беспокойства получает первый ваш город в области без беспокойства, оккупации и контроля повстанцев.</p>
            <h3>Этим городом станет: ${P.mapLink('city', target)}</h3>` : '<p>Жетон беспокойства не добавляется.</p>'}
            <p data-conversion-dice>Кубики повстанцев: ${dice.length}.</p></section>`, 'Обратить область', confirm);
    },
    _cbButton(target = '') {
        const P = EUPresentation;
        return `<button type="button" class="cb-help" data-cb-reference="${P.esc(target)}" aria-label="${P._isRu() ? 'CB: поводы для войны и условия мира' : 'CB: causes for war and peace terms'}">CB</button>`;
    },
    openCBReference(target = '') {
        const P = EUPresentation, view = this._view, ru = P._isRu(), L = (r,e) => ru ? r : e;
        const matches = view?.diplo?.cbMatches || {};
        const mine = view?.mats?.[this._mySeat(view)]?.id;
        const realms = new Set([target, ...Object.keys(matches), ...Object.values(view?.mats || {}).map(m => m.id), ...(view?.sieges?.provinces || []).map(p => P.owner(p))]);
        realms.delete(mine); realms.delete(''); realms.delete(null); realms.delete(undefined);
        const causes = [
            ['claim', L('Завоевание: претензия','Conquest: claim'), L('В области с вашей претензией противник владеет провинцией или контролирует её.','The enemy owns or controls a province in an area you claim.')],
            ['core', L('Завоевание: щит','Conquest: core'), L('Ваш щитовой жетон в области считается постоянной претензией.','Your core in the area counts as a permanent claim.')],
            ['call', L('Призыв союзника','Call to arms'), L('Принятие призыва даёт повод вступить в войну против врага союзника. При отказе этот повод исчезает.','Accept a call to join your ally against their enemy. Refusal forfeits this cause.')],
            ['token', L('Жетон CB','CB token'), L('На столице противника лежит ваш жетон CB, например за отказ союзника от призыва. Жетон снимается в начале фазы мира.','You have a CB token on the enemy capital, for example after a refused call. It expires at the start of the peace phase.')],
            ['event', L('Объявление войны по событию','Event declaration'), L('Событие прямо разрешает объявить эту войну. Повод действует при выполнении события, а не в любой следующий ход.','The event explicitly grants this declaration. Use it during that event, not on a later turn.')],
            ['succession', L('Спорное наследство','Disputed succession'), L('На столице цели лежит жетон спорного наследства, либо цель — игровая держава, воюющая с такой державой.','The target capital has a disputed succession token, or the target is a player realm at war with that realm.')],
            ['excommunication', L('Отлучение от церкви','Excommunication'), L('Ваша держава католическая, а на правителе противника ещё лежит жетон отлучения.','Your realm is Catholic and the enemy ruler is currently excommunicated.')],
            ['deusVult', L('Священная война: Deus Vult','Holy war: Deus Vult'), L('Идея Deus Vult даёт повод против соседних заморских держав и держав другой государственной веры (христианская держава не получает религиозный повод против других христиан).','Deus Vult grants a cause against adjacent distant realms and realms of a different state religion (not other Christian realms on religious grounds).')],
            ['crusade', L('Священная война: крестовый поход','Holy war: crusade'), L('Вы католик, а мусульманская держава владеет провинцией в области действующего крестового похода.','You are Catholic and the Muslim realm owns a province in the current crusade area.')],
            ['imperial', L('Имперское освобождение','Imperial liberation'), L('Вы император СРИ. Столица цели вне Империи, но цель контролирует имперскую провинцию или имеет там вассала.','You are Emperor. The target has its capital outside the HRE but controls an imperial province or has a vassal there.')],
        ];
        const terms = ru ? [
            ['Белый мир','Автоматически, если ни одна сторона не оккупирует провинции другой (включая вассалов и активных союзников). При полной победе можно навязать.','Провинции возвращаются владельцам без компенсации; каждая игровая держава теряет 1 престиж.'],
            ['Договорный мир','Только между людьми, по согласию обеих сторон.','Стороны выбирают одно допустимое условие, кроме вассализации и полной аннексии.'],
            ['Сохранение владений','Частичная или полная победа.','Столицы возвращаются за выкуп; прочие оккупированные провинции можно оставить. Победитель также может обменять их, вернуть за деньги или освободить.'],
            ['Унижение','Против игрока или бота: частичная или полная победа и оккупация столицы либо сдача противника.','Все провинции возвращаются. Победитель получает, а проигравший теряет удвоенную налоговую ценность возвращённых ему провинций в престиже (до 10).'],
            ['Вассализация','Против малой державы: занята её столица и хотя бы одна её провинция в другой области, если такая есть. Нужна победа.','Побеждённая держава становится вассалом; провинции, оккупированные другими игровыми державами, не передаются.'],
            ['Обращение в веру','Нужна победа над державой иной веры: занята столица и под контролем вся столичная область.','Проигравший принимает веру победителя и обращает столичную область. Победителю +3 престижа, проигравшему −5.'],
            ['Решение спора о наследстве','Нужна победа и оккупация столицы с жетоном спорного наследства.','Провинции возвращаются. Со столицы снимают чужие жетоны браков и союзов; победитель может получить влияние в малой державе или заменить правителя игровой державы.'],
            ['Полная аннексия','Только полная победа над малой державой или ботом.','Все законные провинции противника входят в состав державы победителя.'],
        ] : [
            ['White peace','Automatic if neither side occupies enemy provinces, including those of vassals and active allies. Enforceable with total victory.','Return occupied provinces without compensation; each player realm loses 1 prestige.'],
            ['Negotiated peace','Two human players must agree.','Agree on one eligible term other than vassalization or full annexation.'],
            ['Keep current board state','Partial or total victory.','Return capitals for ransom; keep other occupied provinces. The victor may exchange, ransom or liberate provinces instead.'],
            ['Humiliation','Partial or total victory over a player or bot; occupy their capital unless they surrendered.','Return all provinces. Transfer prestige equal to twice the tax value returned to the loser, up to 10.'],
            ['Vassalization','Victory over an NPR; occupy its capital and a province in another area if it has one.','The loser becomes your vassal; provinces occupied by other player realms are excluded.'],
            ['Force conversion','Victory; different religions; occupy the capital and control its whole area.','The loser and its capital area adopt your religion. Victor gains 3 prestige; loser loses 5.'],
            ['Secure desired succession','Victory; occupy the capital with the disputed succession token.','Return provinces, remove other marriages and alliances; gain influence in an NPR or replace a player realm’s ruler.'],
            ['Full annexation','Total victory against an NPR or bot only.','The victor incorporates all the loser’s de jure provinces.'],
        ];
        // Annotate prose, not the disclosure controls or the opponent selector.
        const prose = text => P.rich(text, { map: false });
        const explain = (r, e) => prose(L(r, e));
        const applies = new Set(matches[target] || []);
        const causeGroup = (title, rows, matched) => rows.length ? `<section class="cb-group"><h3>${P.esc(title)}</h3><ul>${rows.map(([id, name, text]) =>
            `<li data-cb="${id}" class="${matched ? 'cb-match' : ''}"><details${matched ? ' open' : ''}><summary>${P.esc(name)}${matched ? ` <small>✓ ${L('Подходит','Applies')}</small>` : ''}</summary><p>${prose(text)}</p></details></li>`).join('')}</ul></section>` : '';
        const body = this._els.referenceBody, dialog = this._els.referenceCard;
        const html = `<div class="help-content cb-reference"><span class="eyebrow">${L('Справка · объявление войны','Reference · declaration of war')}</span><h2 id="eu-reference-card-title">Casus belli</h2>
            <p>${explain('Повод снимает штраф −2 стабильности за необоснованную войну. Он не определяет условия мира.','A cause removes the −2 stability penalty for an unjustified war. It does not determine peace terms.')}</p>
            <p class="cb-term-hint">${L('Наведите на подчёркнутый термин или нажмите на него, чтобы увидеть объяснение.', 'Hover over or select an underlined term to see its meaning.')}</p>
            <div class="cb-toolbar"><label>${L('Противник','Enemy')} <select data-cb-target><option value="">${L('Выберите державу','Choose a realm')}</option>${[...realms].sort((a,b) => P.realm(a).localeCompare(P.realm(b))).map(id=>`<option value="${P.esc(id)}" ${id===target?'selected':''}>${P.esc(P.realm(id))}</option>`).join('')}</select></label> <button type="button" data-cb-peace-go>${L('К условиям мира ↓','Jump to peace terms ↓')}</button></div>
            ${target && !applies.size ? `<p class="cb-notice">${explain('Против этой державы сейчас нет подтверждённого повода.', 'No current cause is confirmed against this realm.')}</p>` : ''}
            ${causeGroup(L('Подходящие поводы','Applicable causes'), causes.filter(([id]) => applies.has(id)), true)}
            ${target && applies.size && !view?.diplo?.lawfulWars?.includes(target) ? `<p class="cb-notice">${explain('Обычная команда объявления войны сейчас не засчитывает этот повод. Проверяйте штраф в окне подтверждения.', 'The ordinary declaration command does not currently count this cause. Check its stability cost before confirming.')}</p>` : ''}
            ${causeGroup(applies.size ? L('Другие поводы','Other causes') : L('Справочник поводов','Causes for war'), causes.filter(([id]) => !applies.has(id)), false)}
            <h3 class="cb-section-title" tabindex="-1" data-cb-peace>${L('Условия мира','Peace terms')}</h3><p>${explain('Для каждого противника выбирают одно условие. Доступные условия зависят от исхода войны.', 'Choose one term per enemy. The available terms depend on the outcome of the war.')}</p>
            <dl class="cb-victory"><dt>${L('Полная победа','Total victory')}</dt><dd>${explain('Заняты все законные провинции противника, и у него не осталось развёрнутых сухопутных отрядов.', 'Occupy all enemy de jure provinces and leave the enemy with no deployed land units.')}</dd>
            <dt>${L('Частичная победа','Partial victory')}</dt><dd>${explain('Против человека нужно превосходство сухопутных отрядов не менее 2:1 или его сдача. Против бота или малой державы у вас должно быть больше отрядов, чем у противника и повстанцев в ваших областях вместе. Не считают отряды на дальнем континенте, где у другой стороны нет города. При частичной победе или сдаче нельзя требовать полной аннексии.', 'Against a human, outnumber their deployed land units at least 2:1 or receive their surrender. Against a bot or NPR, outnumber enemy land units plus rebels in your areas. Exclude units on distant continents where the other realm has no town. Partial victory or surrender excludes full annexation.')}</dd>
            <dt>${L('Без победителя','No victor')}</dt><dd>${explain('Возможен белый мир, между людьми — также договорный; иначе война продолжается.', 'Seek white peace or negotiate with a human; otherwise the war continues.')}</dd></dl>
            <table><thead><tr>${[L('Условие','Term'),L('Когда','When'),L('Результат','Outcome')].map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${terms.map(row=>`<tr>${row.map(s=>`<td>${prose(s)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        if (!dialog.open || this._cbHtml !== html || !body.querySelector('[data-cb-target]')) {
            this._cbHtml = html;
            body.innerHTML = html;
        }
        if (!dialog.open) { this._hideCodex(true); dialog.showModal(); }
    },

    openConfirmWar(realmId, realmName, isNpr = false) {
        const P = EUPresentation, L = (k, v) => t(k, v);
        const mp = this._view?.diplo?.warPower ?? 1;
        const stab = this._view?.diplo?.warStability ?? 2;
        const ov = P.overlordOf ? P.overlordOf(this._view, realmId) : null;
        const allies = (P.alliesOf ? P.alliesOf(this._view, realmId) : []).filter(a => a !== ov);
        const defenders = [...(ov ? [{ id: ov, role: L('info.overlord') }] : []), ...allies.map(id => ({ id, role: L('info.allies') }))];
        const provs = (this._view?.sieges?.provinces || []).filter(p => P.owner(p) === realmId);
        const defHtml = defenders.length
            ? `<div class="war-defenders"><small>${P.esc(L('realm.warAlliesWarn'))}</small><div>${defenders.map(d => `<span class="war-def-chip">${P.shield(d.id, 'mini-shield')} ${P.esc(P.realm(d.id))} <em>(${P.esc(d.role)})</em></span>`).join('')}</div></div>`
            : '';
        const sizeNote = provs.length ? `<small class="muted">${P.esc(L('realm.citiesOwned'))}: ${provs.length}</small>` : '';
        const lawful = (this._view?.diplo?.lawfulWars || []).includes(realmId);
        const casusNote = `<p class="war-casus ${lawful ? 'ok' : 'bad'}">${P.icon(lawful ? 'scroll' : 'bolt')} ${P.esc(L(lawful ? 'war.casusYes' : 'war.casusNo', { stab }))}</p>`;
        this._lastFocus = document.activeElement; this._dialogCard = null;
        this._els.dialogBody.innerHTML = `<div class="help-content war-confirm-dialog">
            <span class="eyebrow">${P.esc(L('realm.wars').toUpperCase())}</span>
            <h2 id="eu-dialog-title">${P.esc(L('war.confirmTitle'))}</h2>
            <div class="war-confirm-target">${P.shield(realmId)}<div><p>${P.costHtml(L('war.confirmBody', { name: realmName, mp, stab }))}</p>${casusNote}${sizeNote}</div></div>
            ${defHtml}
            ${isNpr ? `<div data-war-forecast><b>Оборона без фигурок на карте</b><p>При вторжении держава выставит пехоту. Её численность зависит от области.</p>${(this._view?.npr?.frontierDefence?.[realmId] || []).map(f=>`<div>${P.esc(P.area(f.area))}: пехота × ${P.esc(f.units)}</div>`).join('')}<small>Оценка у ваших армий, без союзников; при нескольких боях силы могут распределиться.</small></div>` : ''}
            <div class="detail-actions">
                <button type="button" class="danger-btn primary-danger" data-realm-cmd="${isNpr ? 'warOnNpr' : 'declareWar'}" data-realm="${P.esc(realmId)}" data-close-dialog="1">${P.icon('swords')} ${P.esc(L('war.confirmBtn'))} ${P.mpChip('mil', mp)}</button>${this._cbButton(realmId)}
                <button type="button" data-dialog-close>${P.esc(L('guide.cancel'))}</button>
            </div>
        </div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },

    openSuppression(view, province = '') {
        const spec = view?.suppression, P = EUPresentation;
        if (!spec || spec.blocked) return this.toast(spec?.blocked || 'Действие недоступно.');
        const first = province || spec.rows.find(r => !r.blocked)?.name;
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<form class="help-content suppression-form" data-suppression>
            <span class="eyebrow">Основное военное действие</span><h2 id="eu-dialog-title">${P.esc(t('action.suppressUnrest'))}</h2>
            <p>Отметьте провинции. За каждую — 1 военная власть. После оплаты ход завершится.</p>
            ${spec.rows.map(r => `<label><input type="checkbox" value="${P.esc(r.name)}" ${r.blocked ? 'disabled' : r.name === first ? 'checked' : ''}><span>${P.esc(P.city(r.name))} · ${P.esc(P.area(r.area))}${r.blocked ? `<small>${P.esc(r.blocked)}</small>` : ''}</span></label>`).join('')}
            <button class="primary" type="submit"></button> <button type="button" data-dialog-close>Отмена</button></form>`;
        const form = this._els.dialogBody.querySelector('[data-suppression]'), submit = form.querySelector('[type="submit"]');
        const selected = () => [...form.querySelectorAll('input:checked:not(:disabled)')].map(el=>el.value);
        const update = () => {
            const cost = selected().length;
            submit.textContent = `Подавить · ${cost} воен. власти (в запасе: ${spec.pool})`;
            submit.disabled = !cost || cost > spec.pool;
        };
        update(); form.addEventListener('change',update);
        form.addEventListener('submit',e=>{
            e.preventDefault(); update(); if (submit.disabled) return;
            this._onContent?.({t:'suppressUnrest', provinces:selected()}); this.closeDialog();
        });
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },

    openColonize(view, area) {
        const seat = this._mySeat(view), mat = seat != null && view?.mats?.[seat];
        if (!mat || !area) return;
        const P = EUPresentation, cost = Math.max(0, Number(view?.economy?.colonizeCost ?? 4));
        const max = Math.min(cost, Math.max(0, Number(mat.colonists) || 0));
        const adm = mat.monarch?.adm || 0;
        const options = Array.from({ length: max + 1 }, (_, n) => {
            const power = cost-n, short = Math.max(0,power-adm);
            return `<button type="button" data-colonize-area="${P.esc(area)}" data-colonize-count="${n}" ${short ? 'disabled' : ''}><b>${short ? 'Недоступно' : 'Основать город'}</b><span>Адм. власть: ${power} · Колонисты: ${n}</span>${short ? `<small>Не хватает адм. власти: ${short}</small>` : ''}</button>`;
        }).join('');
        this._lastFocus = typeof document !== 'undefined' ? document.activeElement : null;
        this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<div class="help-content"><span class="eyebrow">Основное действие</span><h2 id="eu-dialog-title">Колонизовать: ${P.esc(P.area(area))}</h2><p>Выберите, чем оплатить основание города. Каждый колонист заменяет одно очко административной власти. Претензия на территории будет заменена вашим малым городом.</p><p>У вас: ${adm} адм. власти · Колонисты: ${Number(mat.colonists) || 0}</p><div class="colonize-options">${options}</div></div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },

    // Every participant after the first costs the same MIL. Taking the strongest
    // available units first therefore minimizes the headcount (including half-strength cavalry).
    _initialSiegeUnits(avail, strengthOf, tax, budget) {
        const counts = Object.fromEntries(Object.keys(avail).map(type => [type, 0]));
        if (tax == null) return counts;
        let remaining = Math.max(1, tax);
        const types = Object.keys(avail).sort((a, b) => strengthOf[b] - strengthOf[a]);
        for (const type of types) {
            const power = strengthOf[type];
            if (!(power > 0)) continue;
            const n = Math.min(avail[type], Math.ceil(remaining / power), Math.max(0, budget));
            counts[type] = n; budget -= n; remaining -= n * power;
            if (remaining <= 0) {
                // For the final slot prefer infantry over a cannon when either suffices.
                const last = types.slice().reverse().find(k => avail[k] > counts[k] && strengthOf[k] >= power + remaining);
                if (last) { counts[type]--; counts[last]++; }
                return counts;
            }
        }
        // No legal opening for this target; don't fill the dialog with a doomed order.
        return Object.fromEntries(Object.keys(avail).map(type => [type, 0]));
    },
    /**
     * The Siege window (§9.8): which of the Army's Land Units take part and
     * which Provinces they go after. The printed price — the Action cost plus
     * 1 MP per Participant beyond the first — and the Strength/Tax gate update
     * live as the −/+ steppers and the Province chips move; counts never take
     * a typed number, the same as every other stepper in this dialog. Returns
     * false when the window has nothing to show (no Army of mine stands
     * there), so the caller may fall back to the plain command.
     * @param {any} view
     * @param {{where?: string, provinces?: string[]|null}} [opts]
     * @returns {boolean}
     */
    openSiege(view, opts = {}) {
        const v = view || this._view;
        const seat = this._mySeat(v), mat = seat != null && v?.mats?.[seat];
        const area = opts.where;
        const row = (v?.sieges?.armies || []).find(a => a.mine && a.where === area);
        if (!mat || !area || !row || !row.units) return false;
        const P = EUPresentation, L = (k, x) => t(k, x);
        const active = this._isActiveTurn(v);
        const mil = Number(mat.monarch?.mil) || 0;
        const strengthOf = v.sieges?.strengthOf || { infantry: 1, cavalry: 0.5, artillery: 2 };
        const actionPower = Number(v.sieges?.actionPower) || 1;
        const avail = Object.fromEntries(Object.keys(row.units).map(type => [type, Math.max(0, Number(row.units[type]) || 0)]));
        const types = Object.keys(avail).filter(type => avail[type] > 0);
        const open = (row.targets || []).filter(x => !x.blocked);
        const blocked = (row.targets || []).filter(x => x.blocked);
        const asked = (Array.isArray(opts.provinces) ? opts.provinces : []).filter(n => open.some(x => x.name === n));
        const cheapest = open.reduce((best, x) => !best || x.tax < best.tax ? x : best, null);
        const sel = new Set(opts.provinces?.length ? asked : cheapest ? [cheapest.name] : []);
        const selectedTax = open.reduce((sum, x) => sum + (sel.has(x.name) ? Number(x.tax) : 0), 0);
        const counts = this._initialSiegeUnits(avail, strengthOf, sel.size ? selectedTax : null, mil - actionPower + 1);
        this._lastFocus = typeof document !== 'undefined' ? document.activeElement : null;
        this._dialogCard = null; this._dialogKind = null;
        this._els.dialogBody.innerHTML = `<div class="help-content siege-dialog">
            <span class="eyebrow">Основное действие</span>
            <h2 id="eu-dialog-title">Осада: ${P.esc(P.area(area))}</h2>
            <p class="recruit-note">В осаде участвуют выбранные отряды: ${P.mpChip('mil', actionPower)} за первый и ${P.mpChip('mil', 1)} за каждый следующий. Сила осады должна покрывать налог выбранных провинций.</p>
            ${!active ? `<p class="area-closed">${P.esc(L('recruit.notActive'))}</p>` : ''}
            <div class="recruit-summary-strip">
                <div data-term="mil"><small>${P.icon('swords')} ${P.esc(L('stat.mil'))}</small><b>${mil}</b></div>
                <div><small>Участвует отрядов</small><b data-siege-units>0</b></div>
                <div><small>Сила осады</small><b data-siege-strength>0</b></div>
                <div><small>Налог провинций</small><b data-siege-tax>0</b></div>
                <div data-term="mil"><small>Стоимость осады</small><b data-siege-price></b></div>
            </div>
            <div class="siege-cols">
                <div class="siege-units">
                    <h3>Отряды в осаде</h3>
                    ${types.map(type => `<div class="recruit-row">
                        <div class="recruit-row-name"><b>${P.esc(L('recruit.' + type))}</b><small>сила ${strengthOf[type] ?? ''} · в области ${avail[type]}</small></div>
                        <div class="recruit-stepper"><button type="button" data-siege-step="-1" data-siege-type="${P.esc(type)}" aria-label="−" disabled>−</button><output data-siege-count="${P.esc(type)}" aria-label="${P.esc(L('recruit.' + type))}">${counts[type]}</output><button type="button" data-siege-step="1" data-siege-type="${P.esc(type)}" aria-label="+">+</button></div>
                    </div>`).join('')}
                </div>
                <div class="siege-provs">
                    <h3>Провинции для осады</h3>
                    <div class="siege-prov-list">${open.map(x => `<button type="button" class="siege-prov" data-siege-prov="${P.esc(x.name)}" aria-pressed="${sel.has(x.name)}">${P.esc(x.name)}<em>${x.tax}</em></button>`).join('')}${blocked.map(x => `<button type="button" class="siege-prov" disabled title="${P.esc(x.blocked)}">${P.esc(x.name)}<em>✕</em></button>`).join('')}</div>
                </div>
            </div>
            <div class="recruit-footer">
                <div class="recruit-total"><span>Итого к оплате:</span><b data-siege-total></b><small data-siege-warn></small></div>
                <div class="recruit-footer-btns">
                    <button type="button" data-dialog-close>Отмена</button>
                    <button type="button" class="primary" data-siege-submit disabled>Начать осаду</button>
                </div>
            </div>
        </div>`;
        const body = this._els.dialogBody;
        const update = () => {
            let units = 0, strength = 0, tax = 0;
            for (const type of types) {
                const n = counts[type];
                units += n;
                strength += (Number(strengthOf[type]) || 0) * n;
                const out = body.querySelector(`[data-siege-count="${type}"]`);
                if (out) out.textContent = String(n);
                const minus = body.querySelector(`[data-siege-step="-1"][data-siege-type="${type}"]`);
                if (minus) minus.disabled = n <= 0;
                const plus = body.querySelector(`[data-siege-step="1"][data-siege-type="${type}"]`);
                if (plus) plus.disabled = n >= avail[type];
            }
            strength = Math.floor(strength);
            for (const name of sel) {
                const target = open.find(x => x.name === name);
                if (target) tax += Number(target.tax) || 0;
            }
            const price = units > 0 ? Math.max(0, units - 1) + actionPower : 0;
            const put = (key, value) => { const el = body.querySelector(`[data-siege-${key}]`); if (el) el.textContent = String(value); };
            put('units', units); put('strength', strength); put('tax', tax);
            const priceEl = body.querySelector('[data-siege-price]');
            if (priceEl) priceEl.innerHTML = P.mpChip('mil', price);
            const totalEl = body.querySelector('[data-siege-total]');
            if (totalEl) totalEl.innerHTML = P.mpChip('mil', price);
            const warn = body.querySelector('[data-siege-warn]');
            const submit = body.querySelector('[data-siege-submit]');
            const err = !active ? L('recruit.notActive')
                : !units ? 'Выберите хотя бы один отряд для осады'
                : !sel.size ? 'Выберите провинции для осады'
                : strength < tax ? `Сила осады ${strength} меньше цены выбранных провинций ${tax}`
                : price > mil ? `Не хватает военной власти: нужно ${price}, у вас ${mil}`
                : '';
            if (warn) warn.textContent = err;
            if (submit) { submit.disabled = !!err; submit.title = err; }
        };
        const dlg = body.querySelector('.siege-dialog') || body;
        dlg.addEventListener('click', ev => {
            const step = ev.target.closest('[data-siege-step]');
            if (step) {
                const type = step.dataset.siegeType;
                if (type in counts) counts[type] = Math.max(0, Math.min(avail[type], counts[type] + Number(step.dataset.siegeStep)));
                update();
                return;
            }
            const prov = ev.target.closest('[data-siege-prov]');
            if (prov) {
                const name = prov.dataset.siegeProv;
                if (sel.has(name)) sel.delete(name); else sel.add(name);
                prov.setAttribute('aria-pressed', sel.has(name) ? 'true' : 'false');
                update();
                return;
            }
            const submit = /** @type {HTMLElement | null} */ (ev.target.closest('[data-siege-submit]'));
            if (submit) {
                if (/** @type {HTMLButtonElement} */ (submit).disabled) return;
                const unitsSel = Object.fromEntries(Object.keys(counts).filter(type => counts[type] > 0).map(type => [type, counts[type]]));
                if (this._onContent) this._onContent({ t: 'siege', where: area, provinces: [...sel], units: unitsSel });
                this.closeDialog();
            }
        });
        update();
        if (!this._els.dialog.open) this._els.dialog.showModal();
        return true;
    },

    // Price the complete draft in command order: once the regular reserve runs
    // out, the rules use allied cubes (different prices, no allied artillery).
    _recruitQuote(army, mat, lines, land, port, exhausted, mpCost) {
        const limits = army.recruitLimits, res = army.reserve || {};
        let regular = (res.regularAvailable ?? res.available ?? 0) + exhausted;
        let men = 0, mercs = 0, ships = 0, cost = 0, reason = '';
        for (const { type, count, mercenary } of lines) {
            const prices = army.prices[type];
            if (type === 'artillery' && limits?.cannons === false) reason ||= 'recruit.needCannons';
            if (['lightShip', 'galley', 'heavyShip'].includes(type)) {
                ships += count; cost += count * prices.regular;
                if (!port || (limits?.ports[port]?.lightOnly && type !== 'lightShip')) reason ||= 'recruit.portLimit';
            } else {
                if (!land) reason ||= 'recruit.areaLimit';
                if (mercenary) {
                    mercs += count; cost += count * Math.max(0, prices.mercenary - (limits?.mercDiscount || 0));
                } else {
                    const own = Math.min(count, regular), allied = count - own;
                    regular -= own; men += count;
                    if (allied && prices.allied == null) reason ||= 'recruit.reserveLimit';
                    cost += own * prices.regular + allied * (prices.allied || 0);
                }
            }
        }
        if (men > (res.available || 0) + exhausted) reason ||= 'recruit.reserveLimit';
        if (limits && men > (limits.land[land] || 0)) reason ||= 'recruit.areaLimit';
        if (limits && ships > (limits.ports[port]?.max || 0)) reason ||= 'recruit.portLimit';
        if (mercs > (army.mercenaryPerTurn ?? 3)) reason ||= 'recruit.mercLimit';
        if (cost > mat.ducats) reason ||= 'recruit.needDucats';
        if ((mat.monarch?.mil || 0) < mpCost) reason ||= 'recruit.needMil';
        return { cost, reason, incomplete: exhausted > men };
    },
    openRecruit(view, opts = {}) {
        const v = view || this._view;
        const seat = this._mySeat(v), mat = seat != null && v?.mats?.[seat];
        if (!mat || !v?.army) return;
        const P = EUPresentation, L = (k, x) => t(k, x);
        const active = this._isActiveTurn(v);
        const army = v.army, res = army.reserve || {}, prices = army.prices || {};
        const cardRecruit = !!opts.cardInstance;
        const mpCost = cardRecruit ? 1 : (army.recruitMP ?? 1);
        const ducats = Number(mat.ducats) || 0, mil = Number(mat.monarch?.mil) || 0;
        const map = typeof EUGame3D !== 'undefined' ? EUGame3D.map : null;
        const ownedProvs = (v.sieges?.provinces || []).filter(p => p.owner === mat.id);
        const areas = (army.recruitLimits ? Object.keys(army.recruitLimits.land) : [...new Set(ownedProvs.map(p => p.area).filter(Boolean))]).sort();
        const ports = (army.recruitLimits ? Object.keys(army.recruitLimits.ports) : army.ports && army.ports.length ? army.ports
            : ownedProvs.map(p => p.name).filter(n => map?.provinceByName?.[n]?.port)).slice().sort();
        const defaultArea = opts.area && areas.includes(opts.area) ? opts.area : areas[0] || '';
        const defaultPort = opts.province && ports.includes(opts.province) ? opts.province
            : (defaultArea && ports.find(n => map?.provinceByName?.[n]?.area === defaultArea)) || ports[0] || '';
        const landTypes = ['infantry', 'cavalry', 'artillery'].filter(k => prices[k]);
        const seaTypes = ['lightShip', 'galley', 'heavyShip'].filter(k => prices[k]);
        // One row per Unit kind; the count moves by the −/+ buttons only (the
        // field is read-only). Mercenaries have their own column: same action,
        // same MIL, but no Manpower and a dearer coin.
        const renderRow = (type, isSea, merc = false) => {
            const pr = prices[type] || {};
            const price = merc && pr.mercenary != null ? Math.max(0, pr.mercenary - (army.recruitLimits?.mercDiscount || 0)) : merc ? null : pr.regular;
            if (merc && price == null) return '';
            const role = L('recruit.' + type + 'Role');
            const qBtn = P.helpBtn ? P.helpBtn(type, 'eu-help-inline') : '';
            return `<div class="recruit-row" data-r-type="${type}" data-r-sea="${isSea ? '1' : '0'}" data-r-merc="${merc ? '1' : '0'}">
                <div class="recruit-row-name"><b data-term="${type}">${P.esc(L('recruit.' + type))}${qBtn}</b><small>${P.mpChip('ducats', price)}${merc ? '' : (isSea ? '' : ` · 1 ${P.esc(L('realm.available')).toLowerCase()}`)}</small>${role && !merc ? `<span class="recruit-role">${P.esc(role)}</span>` : ''}</div>
                <div class="recruit-stepper"><button type="button" data-r-step="-1" aria-label="−" disabled>−</button><output data-r-count aria-label="${P.esc(L('recruit.' + type))}">0</output><button type="button" data-r-step="1" aria-label="+">+</button></div>
            </div>`;
        };
        const mercMax = army.mercenaryPerTurn ?? 3;
        this._lastFocus = document.activeElement; this._dialogCard = null;
        this._els.dialogBody.innerHTML = `<div class="help-content recruit-dialog">
            ${this._planningNoticeHtml()}
            <span class="eyebrow">${P.esc(L('recruit.kicker'))}</span>
            <h2 id="eu-dialog-title">${P.esc(L('recruit.title'))} ${P.helpBtn ? P.helpBtn('act.recruit', 'eu-help-inline') : ''}</h2>
            <p class="recruit-note">${P.costHtml(L('recruit.note', { mp: mpCost }))}</p>
            ${cardRecruit ? `<p>Превосходная тактика: дополнительно можно использовать до 3 отрядов из истощённого резерва. Стоимость карты — ${P.mpChip('mil', 1)}; дополнительная власть за набор не взимается.</p><label>Из истощённого резерва <input type="number" data-r-exhausted min="0" max="${Math.min(3, res.exhausted || 0)}" value="0"></label>` : ''}
            <div class="recruit-summary-strip">
                <div data-term="ducats"><small>${P.icon('coin')} ${P.esc(L('stat.ducats'))}</small><b>${Math.round(ducats)}</b></div>
                <div data-term="mil"><small>${P.icon('swords')} ${P.esc(L('stat.mil'))}</small><b>${mil}</b></div>
                <div data-term="manpower"><small>${P.icon('reserve')} ${P.esc(L('realm.available'))}</small><b>${res.available ?? 0} / ${res.capacity ?? 0}</b></div>
                <div data-term="manpower"><small>${P.esc(L('realm.exhausted'))}</small><b>${res.exhausted ?? 0}</b></div>
            </div>
            ${!active ? `<p class="area-closed">${P.esc(L('recruit.notActive'))}</p>` : ''}
            <div class="recruit-cols">
                <div class="recruit-col">
                    <h3>${P.icon('swords')} ${P.esc(L('recruit.landHeading'))} ${P.helpBtn ? P.helpBtn('army', 'eu-help-inline') : ''}</h3>
                    <label class="recruit-select">${P.esc(L('recruit.landWhere'))}<select data-r-land-where ${areas.length ? '' : 'disabled'}>${areas.map(a => `<option value="${P.esc(a)}" ${a === defaultArea ? 'selected' : ''}>${P.esc(P.area(a))}</option>`).join('')}</select></label>
                    ${landTypes.map(k => renderRow(k, false)).join('')}
                </div>
                <div class="recruit-col recruit-col-merc">
                    <h3>${P.icon('coin')} ${P.esc(L('recruit.mercHeading'))} ${P.helpBtn ? P.helpBtn('mercenary', 'eu-help-inline') : ''}</h3>
                    <p class="recruit-col-note">${P.esc(L('recruit.mercNote', { n: mercMax }))}</p>
                    ${landTypes.map(k => renderRow(k, false, true)).join('')}
                </div>
                <div class="recruit-col">
                    <h3>${P.icon('ship')} ${P.esc(L('recruit.seaHeading'))} ${P.helpBtn ? P.helpBtn('ships', 'eu-help-inline') : ''}</h3>
                    <label class="recruit-select">${P.esc(L('recruit.seaWhere'))}<select data-r-sea-where ${ports.length ? '' : 'disabled'}>${ports.length ? ports.map(n => `<option value="${P.esc(n)}" ${n === defaultPort ? 'selected' : ''}>${P.esc(P.city(n))}</option>`).join('') : `<option value="">${P.esc(L('recruit.noPorts'))}</option>`}</select></label>
                    ${seaTypes.map(k => renderRow(k, true)).join('')}
                </div>
            </div>
            <div class="recruit-footer">
                <div class="recruit-total"><span>${P.esc(L('recruit.total'))}:</span><b data-r-total>${P.mpChip('ducats', 0)} ${P.mpChip('mil', mpCost)}</b><small data-r-warn></small></div>
                <div class="recruit-footer-btns">
                    ${(res.exhausted || 0) > 0 ? `<button type="button" data-realm-cmd="refreshManpower" data-count="${Math.min(res.exhausted, army.refreshPerPower ?? 3)}" data-close-dialog="1" ${mil >= mpCost ? '' : 'disabled'}>${P.costHtml(L('realm.refreshMp', { n: army.refreshPerPower ?? 3 }))}</button>` : ''}
                    <button type="button" class="primary" data-r-submit disabled>${this._planningMode ? 'Заготовить набор' : P.esc(L('recruit.submit'))}</button>
                </div>
            </div>
        </div>`;
        const body = this._els.dialogBody;
        const rows = [...body.querySelectorAll('.recruit-row')];
        const draft = (extra = null) => {
            const land = body.querySelector('[data-r-land-where]')?.value || '';
            const port = body.querySelector('[data-r-sea-where]')?.value || '';
            const input = body.querySelector('[data-r-exhausted]');
            const exhausted = cardRecruit ? Number(input?.value || 0) : 0;
            const lines = rows.map(row => ({ type: row.dataset.rType, mercenary: row.dataset.rMerc === '1',
                where: row.dataset.rSea === '1' ? 'port:' + port : land,
                count: Number(row.querySelector('[data-r-count]').textContent) + (row === extra ? 1 : 0) })).filter(l => l.count > 0);
            const quote = this._recruitQuote(army, mat, lines, land, port, exhausted, mpCost);
            if (!Number.isInteger(exhausted) || exhausted < 0 || exhausted > Math.min(3, res.exhausted || 0)) quote.reason = 'recruit.exhaustedLimit';
            return { ...quote, lines, exhausted };
        };
        const message = key => key ? L(key, { n: mercMax }) : '';
        const update = () => {
            const { lines, cost, reason, incomplete } = draft();
            for (const row of rows) {
                const n = Number(row.querySelector('[data-r-count]').textContent);
                row.querySelector('[data-r-step="-1"]').disabled = n <= 0;
                const plus = row.querySelector('[data-r-step="1"]');
                const why = !active ? 'recruit.notActive' : draft(row).reason;
                plus.disabled = !!why; plus.title = message(why);
            }
            const tot = body.querySelector('[data-r-total]');
            if (tot) tot.innerHTML = `${P.mpChip('ducats', cost)} ${P.mpChip('mil', mpCost)}`;
            const error = !active ? 'recruit.notActive' : reason || (!lines.length ? 'recruit.noUnits' : incomplete ? 'recruit.exhaustedLimit' : '');
            const warn = body.querySelector('[data-r-warn]'); if (warn) warn.textContent = message(error);
            const submit = body.querySelector('[data-r-submit]'); if (submit) { submit.disabled = !!error; submit.title = message(error); }
        };
        const dlg = body.querySelector('.recruit-dialog') || body;
        dlg.addEventListener('click', ev => {
            const target = /** @type {HTMLElement} */ (ev.target);
            const stepBtn = /** @type {HTMLButtonElement} */ (target.closest('[data-r-step]'));
            if (stepBtn && !stepBtn.disabled) {
                const out = stepBtn.parentElement.querySelector('[data-r-count]');
                out.textContent = String(Math.max(0, Number(out.textContent) + Number(stepBtn.dataset.rStep)));
                update();
            }
            if (target.closest('[data-r-submit]')) {
                const { lines, exhausted, reason, incomplete } = draft();
                if (!active || !lines.length || reason || incomplete) return;
                if (this._onContent) this._onContent(cardRecruit ? { t: 'playCard', instance: opts.cardInstance, reward: 'recruit', action: { t: 'recruit', lines, exhausted } } : { t: 'recruit', lines });
                this.closeDialog();
            }
        });
        dlg.addEventListener('change', update);
        dlg.addEventListener('input', update);
        update();
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },

    openCatalog(view, ctx = {}) {
        const v = view || this._view;
        const P = EUPresentation, L = (k, x) => t(k, x);
        const active = this._isActiveTurn(v);
        const econ = v?.economy || {};
        const eventsNeeded = Number(v?.events?.perRound) || 1;
        const seat = this._mySeat(v);
        const eventsTaken = Number(seat != null && v?.action?.events?.[seat]) || 0;
        const mat = seat != null && v?.mats?.[seat] || {};
        const monarch = mat.monarch || { adm: 0, dip: 0, mil: 0 };
        const loans = econ.loans ?? (mat.interest || []).length;
        const res = v?.army?.reserve || {};
        const refreshPer = v?.army?.refreshPerPower ?? 3;
        const openBattle = (v?.battles || []).find(b => b.open);
        const myAttack = !!openBattle && Number(openBattle.attacker) === Number(seat);
        const inHand = (v?.characters?.hand || []).some(c => c.kind && c.name);
        const distantAreas = !!(v?.exploration || v?.explore || econ.exploreDip != null || econ.colonizeCost != null);
        const can = (key) => !!(this._actions[key] && !this._actions[key].disabled && !this._actions[key].hidden);
        // Every button either performs the order at once ("Выполнить") or opens
        // the one chooser the order cannot do without ("Открыть"); nothing lands
        // on a panel where the same button must be pressed again.
        const GO = L('catalog.go'), OPEN = L('catalog.open');
        const act = key => `data-catalog-act="act" data-target="${key}"`;
        const pick = key => `data-catalog-act="pick" data-target="${key}"`;
        const cmd = key => `data-catalog-act="cmd" data-target="${key}"`;
        const tab = key => `data-catalog-act="tab" data-target="${key}"`;
        const card = key => `data-catalog-act="realm" data-target="${key}"`;
        const item = (iconName, title, desc, cost, kind, btnLabel, attrs, disabled = false, helpTerm = '') => `<div class="catalog-item ${disabled ? 'is-off' : ''}">
            <span class="catalog-icon">${P.icon(iconName)}</span>
            <div class="catalog-body">
                <div class="catalog-head"><b>${P.esc(title)}</b><span class="cost-chip ${kind}">${P.costHtml(cost)}</span></div>
                <small>${P.rich ? P.rich(desc) : P.esc(desc)}</small>
            </div>
            <span class="act-pair"><button type="button" ${attrs} ${disabled ? 'disabled' : ''}>${P.esc(btnLabel)}</button>${helpTerm === 'act.declareWar' ? this._cbButton() : ''}${helpTerm && P.helpBtn ? P.helpBtn(helpTerm, 'eu-help-inline') : ''}</span>
        </div>`;
        const pickHint = L('catalog.pickHint');
        this._lastFocus = document.activeElement; this._dialogCard = null;
        this._els.dialogBody.innerHTML = `<div class="help-content catalog-dialog">
            <span class="eyebrow">${P.esc(L('catalog.kicker'))}</span>
            <h2 id="eu-dialog-title">${P.esc(L('catalog.title'))}</h2>
            <p class="recruit-note">${P.esc(L('catalog.intro'))} ${P.esc(L('catalog.intro2'))}</p>
            <div class="catalog-grid">
                <section>
                    <h3>${P.esc(L('catalog.catRequired'))}</h3>
                    ${item('book', 'Взять событие раунда', eventsTaken >= eventsNeeded ? 'Уже выполнено в этом раунде.' : 'Обязательно до того, как вы сможете спасовать. Выбор события открывается во вкладке «События».', eventsTaken >= eventsNeeded ? 'Готово' : L('realm.tagRequired'), eventsTaken >= eventsNeeded ? 'minor' : 'req', OPEN, tab('events'), false, 'event')}
                    ${item('cards', 'Сыграть карту действия', 'Карты лежат в руке внизу экрана: «Сыграть» на подсвеченной карте, щелчок по карте — прочитать эффект.', 'По карте · ход', 'main', OPEN, 'data-dialog-close', false, 'actionCard')}
                    ${item('flag', 'Спасовать', 'Закончить свои ходы в этом раунде. Доступно после взятого события раунда.', 'Ход', 'main', GO, act('pass'), !can('pass'), 'pass')}
                </section>
                <section>
                    <h3>${P.esc(L('catalog.catMilitary'))}</h3>
                    ${item('flame', L('action.suppressUnrest'), 'Снять жетоны в выбранных своих провинциях.', '1 MIL за провинцию · ход', 'main', OPEN, act('suppressUnrest'), !!v?.suppression?.blocked || !v?.suppression?.rows.some(r=>!r.blocked), 'unrest')}
                    ${item('flag', 'Марш войска (M)', 'Переместите свою армию до 2 соседних областей: выберите армию и подсвеченную цель.', `${v?.army?.recruitMP ?? 1} MIL · ход`, 'main', GO, act('move'), !ctx.canMove, 'act.move')}
                    ${item('ship', 'Поход флота (N)', 'Направьте корабли к соседним морям, портам или ячейкам охраны торговли.', `${econ.navalMP ?? 1} MIL · ход`, 'main', GO, act('naval'), !ctx.canNaval, 'act.naval')}
                    ${item('castle', 'Осада', `Осадить чужие провинции в области, где стоит ваше войско. ${pickHint}`, 'Ход', 'main', GO, pick('siege'), !active || !ctx.canMove && !(v?.sieges?.armies || []).some(a => a.mine), 'act.siege')}
                    ${item('swords', 'Объявить войну', `Война державе или малой державе по её провинции. ${pickHint} Список держав — во вкладке «Дипломатия».`, `${v?.diplo?.warPower ?? 1} MIL · ход`, 'main', GO, pick('declareWar'), !active, 'act.declareWar')}
                    ${item('swords', 'Провести бой', openBattle ? (myAttack ? 'Бросить кубики в открытом сражении.' : 'Сейчас ждут бросок нападающего.') : 'Открытых сражений нет.', 'Бой', 'main', GO, act('fight'), !can('fight'), 'battle')}
                    ${item('flag', 'Отступить', openBattle ? 'Вывести своё войско из открытого сражения.' : 'Открытых сражений нет.', 'Бой', 'minor', GO, act('retreat'), !can('retreat'), 'retreat')}
                    ${item('reserve', 'Восстановить резерв', `Вернуть до ${refreshPer} уставших отрядов в доступный резерв${res.exhausted ? ` (устало: ${res.exhausted})` : ''}.`, '1 MIL · малое', 'minor', GO, `${cmd('refreshManpower')} data-count="${Math.min(res.exhausted || 0, refreshPer)}"`, !(res.exhausted > 0) || monarch.mil < (v?.army?.recruitMP ?? 1), 'act.refreshMp')}
                </section>
                <section>
                    <h3>${P.esc(L('catalog.catDiplo'))}</h3>
                    ${item('coin', 'Торговля (T)', 'Откройте 3 торговые карты и получите доход от узла с вашими купцами и кораблями.', `${v?.trade?.numbers?.power ?? 1} DIP · ход`, 'main', GO, act('trade'), !v?.trade?.canStart, 'act.trade')}
                    ${item('influenceToken', 'Разложить влияние', `Добавить жетон влияния в достижимую область. ${pickHint}`, '1 DIP · ход', 'main', GO, pick('influence'), !active || !(v?.diplo?.influenceAction?.areas || []).length, 'act.influence')}
                    ${item('scroll', 'Заявить претензию', `Претензия на соседнюю чужую область. ${pickHint}`, `${econ.fabricateDip ?? 2} DIP · ход`, 'main', GO, pick('fabricate'), !active, 'act.fabricate')}
                    ${item('quill', 'Браки и союзы', 'Королевский брак или союз с державой либо малой державой: партнёр выбирается в списке.', 'DIP · ход', 'main', OPEN, tab('diplo'), !active, 'act.diplo')}
                    ${item('quill', 'Разорвать связи', 'Вернуть жетоны влияния и претензий или расторгнуть союз: отметьте их в списке.', 'Малое', 'minor', OPEN, tab('diplo'), !active, 'act.cutTies')}
                    ${v?.explore
                        ? item('compass', 'Открыть территорию', `Выпало ${v.explore.number}${v.explore.hazard ? ' (опасность)' : ''}: откройте территорию с этим числом. ${pickHint}`, 'Уже оплачено', 'main', GO, pick('explore'), !active, 'act.explore')
                        : item('compass', 'Исследовать', `Сначала бросок кубика, затем выбор территории с выпавшим числом.`, `${econ.exploreDip ?? 0} DIP / ${econ.exploreMil ?? 0} MIL · ход`, 'main', GO, cmd('explore'), !active, 'act.explore')}
                    ${item('castle', 'Колонизовать', `Основать колонию в дальней области. ${pickHint}`, `${econ.colonizeCost ?? 4} ADM · ход`, 'main', GO, pick('colonize'), !active, 'act.colonize')}
                </section>
                <section>
                    <h3>${P.esc(L('catalog.catRealm'))}</h3>
                    ${item('book', 'Изучить идею (I)', 'Купите идею за очки власти монарха своего цвета: списки идей открываются сразу.', 'ADM / DIP / MIL · ход', 'main', OPEN, card('ideas'), !active, 'act.ideas')}
                    ${item('balance', 'Повысить стабильность', `Стабильность ${Number(mat.stability) || 0} → ${(Number(mat.stability) || 0) + 1}.`, `${econ.stabilityCost ?? '?'} ADM · ход`, 'main', GO, cmd('increaseStability'), !active || (Number(mat.stability) || 0) >= 3 || !(econ.stabilityCost != null && monarch.adm >= econ.stabilityCost), 'act.stability')}
                    ${item('coin', 'Взять заём', `+${econ.loanDucats ?? 5} дукатов, займов ${loans} / ${econ.loanLimit ?? 5}.`, 'Малое', 'minor', GO, cmd('takeLoan'), loans >= (econ.loanLimit ?? 5), 'act.loans')}
                    ${item('coin', 'Вернуть заём', `−${econ.loanRepay ?? 6} дукатов за один заём.`, 'Малое', 'minor', GO, cmd('repayLoan'), loans <= 0 || (Number(mat.ducats) || 0) < (econ.loanRepay ?? 6), 'act.loans')}
                    ${item('crown', 'Назначить советника / генерала', inHand ? 'Персонажи из руки ждут назначения: выберите карту во «Дворе».' : 'В руке нет персонажей для назначения.', 'MIL / дук. · малое', 'minor', OPEN, card('court'), !inHand, 'act.appoint')}
                    ${item('cross', 'Обратить область', `Вернуть область к государственной вере. ${pickHint}`, `${v?.religion?.steps?.convert?.power ?? ''} ADM · ${v?.religion?.steps?.convert?.ducats ?? ''} дук. · ход`, 'main', GO, pick('convert'), !active || !v?.religion?.canConvert, 'act.convert')}
                    ${item('cross', 'Сменить государственную религию', 'Выбор новой веры и её цена — в окне «Религия» верхней панели.', 'Престиж / стабильность · ход', 'main', OPEN, card('religion'), !active, 'stateReligion')}
                    ${item('seal', 'Сделать область щитовой', `Положить жетон ядра на полностью свою область. ${pickHint}`, 'ADM · ход', 'main', GO, pick('core'), !active, 'act.core')}
                    ${v?.empire?.mine?.emperor ? item('crown', 'Поднять имперский авторитет', 'Действие императора: +1 авторитет Империи.', 'Ход', 'main', GO, cmd('raiseAuthority'), !active, 'imperialAuthority') : ''}
                    ${item('scroll', 'Выполнить миссию', 'Проверить условия и забрать награду: миссии и их статус — во вкладке «Миссии».', 'Без траты хода', 'minor', OPEN, tab('missions'), false, 'mission')}
                    ${item('globe', 'Слой торговли (4)', 'Показать на карте все торговые узлы, ваших купцов, пиратов и слоты охраны.', 'Обзор', 'minor', OPEN, 'data-catalog-act="layer" data-target="trade"', false)}
                </section>
            </div>
            <button class="primary" data-dialog-close>${P.esc(L('help.button'))} ${P.icon('arrow')}</button>
        </div>`;
        if (!this._els.dialog.open) this._els.dialog.showModal();
    },

    _renderInspectorActions(actions) {
        if (!actions || !actions.length) return '';
        const P = EUPresentation, L = k => t(k), G = P._glossary ? P._glossary() : (typeof EUGlossary !== 'undefined' ? EUGlossary : null);
        return `<div class="inspector-actions-wrap"><div class="section-heading"><span>${P.esc(L('info.actionsHeading'))}</span></div><div class="inspector-actions">${actions.map(a => {
            const cls = ['info-act-btn', a.primary ? 'primary' : '', a.danger ? 'danger-btn' : ''].filter(Boolean).join(' ');
            const attrs = a.confirmWar
                ? `data-confirm-war="${P.esc(a.confirmWar)}" data-war-name="${P.esc(a.warName || '')}" data-war-npr="${a.npr ? '1' : '0'}"`
                : `data-info-act="${P.esc(a.act)}" data-area="${P.esc(a.area || '')}" data-province="${P.esc(a.province || '')}" data-realm="${P.esc(a.realm || '')}" data-to="${P.esc(a.to || '')}" data-slot="${a.slot ? '1' : '0'}" data-npr="${a.npr ? '1' : '0'}"`;
            const term = G && G.termForAction ? G.termForAction(a.confirmWar ? 'declareWar' : a.act) : null;
            const qBtn = term && P.helpBtn ? P.helpBtn(term, 'eu-help-info') : '';
            const button = `<button type="button" class="${cls}" ${attrs} ${a.disabled ? 'disabled' : ''} title="${P.esc(a.title || '')}">${a.icon ? P.icon(a.icon) : ''}<span>${P.esc(a.label)}</span>${a.cost ? `<em>${P.costHtml(a.cost)}</em>` : ''}</button>`;
            return `<div class="info-act-row">${a.confirmWar ? `<span class="info-war-action">${button}${this._cbButton(a.confirmWar)}</span>` : button}${qBtn}</div>`;
        }).join('')}</div></div>`;
    },

    showInfo(title, rows, tags, meta = {}) {
        const P = EUPresentation, L = key => t(key);
        const eyebrow = meta.eyebrow ? P.esc(meta.eyebrow) : meta.area ? L('info.provinceEyebrow') + P.esc(P.area(meta.area)) : L('info.mapEyebrow');
        const badges = (meta.badges || []).length ? `<div class="inspector-badges">${meta.badges.map(b => `<span class="insp-badge ${P.esc(b.tone || '')}" ${b.term ? `data-term="${P.esc(b.term)}"` : ''}>${b.icon ? P.icon(b.icon) : ''}${P.esc(b.label)}</span>`).join('')}</div>` : '';
        this._els.info.innerHTML = `<div class="province-heading"><span class="eyebrow">${eyebrow}</span><h3>${P.esc(meta.rawTitle ? title : P.city(title))}</h3>${!meta.rawTitle && P.city(title) !== title ? `<small>${P.esc(title)}</small>` : ''}${badges}</div>
            ${meta.owner ? `<button type="button" class="province-owner is-clickable" data-realm-go="${P.esc(meta.owner)}" title="${P.esc(L('info.inspectOwner'))}">${P.shield(meta.owner)}<span><small>${P.esc(L('info.owner'))}</small><b>${P.esc(P.realm(meta.owner))}</b></span>${P.icon('arrow')}</button>` : ''}
            ${this._renderInspectorActions(meta.actions)}
            ${meta.extraHtml || ''}
            <dl class="province-facts">${rows.map(([k, v, term]) => `<div><dt>${P.esc(k)}</dt><dd${term ? ` data-term="${P.esc(term)}"` : ''}>${P.esc(v)}</dd></div>`).join('')}</dl>
            <div class="province-tags">${(tags || []).map(item => item?.term ? `<button type="button" class="province-hazard" data-help-term="${P.esc(item.term)}" data-term="${P.esc(item.term)}">${P.icon('flame')}${P.esc(item.label)} ⓘ</button>` : `<span>${P.icon('flag')}${P.esc(item)}</span>`).join('')}</div>
            ${meta.note ? `<p class="inspector-note">${P.esc(meta.note)}</p>` : ''}`;
        if (meta.open !== false) this.setTab('info');
    },
    showArea(name, cities, armies, meta = {}) {
        const P = EUPresentation, L = key => t(key);
        const heading = meta.colonySize ? L('info.territory') + ' · ' + L(meta.colonySize === 'large' ? 'info.largeCity' : 'info.smallCity') : L('info.areaEyebrow') + cities.length + L('info.areaCities');
        const badges = (meta.badges || []).length ? `<div class="inspector-badges">${meta.badges.map(b => `<span class="insp-badge ${P.esc(b.tone || '')}" ${b.term ? `data-term="${P.esc(b.term)}"` : ''}>${b.icon ? P.icon(b.icon) : ''}${P.esc(b.label)}</span>`).join('')}</div>` : '';
        const infList = this._view && P.areaInfluence ? P.areaInfluence(this._view, name) : [];
        const infTotal = infList.reduce((s, x) => s + x.value, 0);
        const infMax = (this._view && this._view.diplo && this._view.diplo.influenceMax) || 5;
        const infHtml = infList.length ? `<div class="area-inf-box"><div class="section-heading"><span>${P.esc(L('info.influenceHeading'))}</span><small>${infTotal}/${infMax}</small></div><div class="area-inf-list">${infList.map(it => `<button type="button" class="area-inf-chip${it.mine ? ' mine' : ''}" data-realm-go="${P.esc(it.realm)}">${P.shield(it.realm, 'mini-shield')}<span>${P.esc(P.realm(it.realm))}</span><b>${it.value}</b></button>`).join('')}</div></div>` : '';
        const cityTags = p => {
            if (!this._view || !P.cityStatus) return '';
            const row = (this._view.sieges && this._view.sieges.provinces || []).find(r => r.name === p.name);
            const st = P.cityStatus(this._view, p.name, p.owner, row);
            const tags = [];
            if (st.war) tags.push(`<i class="cb cb-war" title="${P.esc(L('info.atWar'))}">⚔</i>`);
            if (st.occupiedBy) tags.push(`<i class="cb cb-occ" title="${P.esc(L('info.occupied'))}: ${P.esc(P.realm(st.occupiedBy))}">⚑</i>`);
            if (st.rebel || st.unrest) tags.push(`<i class="cb cb-unrest${st.rebel ? '' : ' cb-fire'}" data-term="${st.rebel ? 'rebels' : 'unrest'}" title="${P.esc(L(st.rebel ? 'info.rebel' : 'info.unrest'))}">${P.icon(st.rebel ? 'fist' : 'flame')}</i>`);
            if (st.overlord) tags.push(`<i class="cb cb-vassal" title="${P.esc(L('info.overlord'))}: ${P.esc(P.realm(st.overlord))}">♛</i>`);
            if (st.ally) tags.push(`<i class="cb cb-ally${st.allyMine ? ' mine' : ''}" title="${P.esc(L('info.allies'))}: ${P.esc(P.realm(st.ally))}">★</i>`);
            return tags.length ? `<span class="city-badges">${tags.join('')}</span>` : '';
        };
        this._els.info.innerHTML = `<div class="province-heading"><span class="eyebrow">${P.esc(heading)}</span><h3 class="area-title">${P.esc(P.area(name))}</h3>${badges}</div>
            ${meta.territoryRealm ? `<button class="province-owner" data-realm-go="${P.esc(meta.territoryRealm)}">${P.shield(meta.territoryRealm)}${P.esc(P.realm(meta.territoryRealm))}</button>` : ''}
            ${meta.offLimits ? `<p class="area-closed">${P.esc(L('info.areaClosed'))}</p>` : ''}
            ${this._renderInspectorActions(meta.actions)}
            ${infHtml}
            <dl class="province-facts"><div><dt>${P.esc(L('fact.religion'))}</dt><dd${this._faithTermAttr(meta.faith)}>${P.esc(L('faith.' + (meta.faith || 'unknown')))}</dd></div><div><dt>${P.esc(L('fact.hre'))}</dt><dd>${P.esc(this._hreText(meta.hre, meta.hreLeft))}</dd></div>${meta.gold ? `<div><dt>${P.esc(L('info.goldProvince'))}</dt><dd data-term="goldProvince">${P.esc(L('info.goldPresent'))}</dd></div>` : ''}</dl>
            <div class="area-city-list">${cities.map(p => `<button data-province-go="${P.esc(p.name)}">${P.shield(p.owner)}<span><b class="${p.capital ? 'is-capital' : ''}">${P.esc(P.city(p.name))}</b>${cityTags(p)}<small>${P.esc(P.realm(p.owner))}${p.size === 'large' ? ' · ' + P.esc(L('info.largeCity')) : ''}${p.hre ? ' · ' + this._hreText(p.hre, meta.hreLeft) : ''}</small></span>${P.icon('arrow')}</button>`).join('')}</div>
            <div class="province-tags">${armies.map(a => `<span>${P.icon('flag')}${P.esc(P.realm(a.realm))} · ${P.esc(L('info.force'))} ${P.esc(a.strength)}</span>`).join('')}</div>
            ${cities.length ? `<p class="inspector-note">${P.esc(L('info.clickCityHint'))}</p>` : ''}`;
        if (meta.open !== false) this.setTab('info');
    },
    /** Open-information dossier for any Player Realm (PR) or Non-Player Realm (NPR). */
    showRealm(data, open = true, full = false) {
        if (!data || !data.id || !this._els.info) return;
        const P = EUPresentation, L = k => t(k), ru = !P._isRu || P._isRu();
        const id = data.id;
        const title = P.realm(id);
        const badges = (data.badges || []).map(b => `<span class="insp-badge ${P.esc(b.tone || '')}" ${b.term ? `data-term="${P.esc(b.term)}"` : ''}>${b.icon ? P.icon(b.icon) : ''}${P.esc(b.label)}</span>`).join('');
        const actions = (data.actions || []).length ? this._renderInspectorActions(data.actions) : '';
        const quickBtns = `<div class="dossier-quick">
            <button type="button" data-highlight-realm="${P.esc(id)}">${P.icon('target')} ${P.esc(L('realm.highlightAll'))}</button>
            ${data.isMine ? `<button type="button" data-realm-details="${P.esc(id)}">${P.icon('crown')} ${P.esc(L('hud.tabs.realm'))}</button>` : ''}
        </div>`;
        const linkRealm = rid => `<button type="button" class="dossier-chip" data-realm-go="${P.esc(rid)}">${P.shield(rid, 'mini-shield')}${P.esc(P.realm(rid))}</button>`;
        let body = '';
        if (data.isPr && data.mat) {
            const m = data.mat;
            const rulerHtml = P.characterCardHtml ? P.characterCardHtml(m.ruler, { label: L('realm.ruler'), emptyText: ru ? 'Междуцарствие' : 'Interregnum', compact: true }) : '';
            const facts = [
                [L('stat.prestige'), m.prestige ?? '—', 'prestige'],
                [L('stat.stability'), m.stability == null ? '—' : (m.stability > 0 ? '+' + m.stability : m.stability), 'stability'],
                [L('stat.ducats'), m.ducats == null ? '—' : Math.round(m.ducats), 'ducats'],
                [ru ? 'Займы' : 'Loans', (m.interest || []).length, 'loan'],
                [L('fact.religion'), m.religion ? L('faith.' + m.religion) : '—', (typeof EUGlossary !== 'undefined' && EUGlossary.faithTerm(m.religion)) || 'stateReligion'],
                [L('stat.provinces'), data.cities.length, 'town'],
                [ru ? 'Вассалы' : 'Vassals', (m.vassals || []).length, 'vassal'],
                [L('realm.handCount'), data.handCount == null ? '—' : data.handCount, 'actionCard'],
            ];
            if (data.cubes && data.cubes.max) facts.push([L('realm.cubes'), `${data.cubes.free}/${data.cubes.max}`, 'influence']);
            if (m.bot) facts.push([L('realm.botPower'), `${m.botPower ?? 0} (${ru ? 'потр.' : 'spent'} ${m.botSpent ?? 0})`, 'botPower']);
            const mpHtml = m.bot ? '' : m.monarch ? `<div class="dossier-powers">${P.mpChip('adm', m.monarch.adm ?? 0)}${P.mpChip('dip', m.monarch.dip ?? 0)}${P.mpChip('mil', m.monarch.mil ?? 0)}</div>` : '';
            const resLine = `<div class="dossier-section"><h4>${P.icon('reserve')} ${P.esc(L('stat.manpower'))} ${P.helpBtn ? P.helpBtn('manpower', 'eu-help-inline') : ''}</h4><dl class="province-facts">
                <div data-term="manpower"><dt>${ru ? 'Доступно' : 'Available'}</dt><dd>${m.manpowerAvailable ?? 0}</dd></div>
                <div data-term="manpower"><dt>${ru ? 'Уставшие' : 'Exhausted'}</dt><dd>${m.manpowerExhausted ?? 0}</dd></div>
                <div data-term="manpower"><dt>${ru ? 'Бонус' : 'Bonus'}</dt><dd>${m.manpowerBonus ?? 0}</dd></div>
                <div data-term="army"><dt>${ru ? 'На карте (отр.)' : 'Deployed'}</dt><dd>${data.deployedUnits}</dd></div>
            </dl></div>`;
            const forcesHtml = data.armies.length ? `<div class="dossier-section"><h4>${P.icon('swords')} ${ru ? 'Армии и флоты' : 'Armies & Fleets'}</h4><ul class="mini-link-list">${data.armies.map(a => `<li><button type="button" ${a.isPort ? `data-province-go="${P.esc(a.where)}"` : a.isSea ? `data-sea-go="${P.esc(a.where)}"` : `data-area-go="${P.esc(a.where)}"`}><span>${P.esc(a.label)}</span><small>${P.esc(a.summary)}</small></button></li>`).join('')}</ul></div>` : '';
            const courtItems = [];
            for (const adv of m.advisors || []) courtItems.push(P.characterCardHtml({ ...adv, kind: 'advisor' }, { compact: true }));
            if (m.general) courtItems.push(P.characterCardHtml({ ...m.general, kind: 'leader' }, { label: ru ? 'Генерал' : 'General', compact: true }));
            const courtHtml = courtItems.length ? `<div class="dossier-section"><h4>${P.icon('crown')} ${P.esc(L('realm.court'))}</h4><div class="dossier-chars">${courtItems.join('')}</div></div>` : '';
            const relHtml = `<div class="dossier-section"><h4>${P.icon('quill')} ${P.esc(L('hud.tabs.diplo'))}</h4>
                <div class="dossier-rel-row"><small>${P.esc(L('realm.wars'))}:</small><div>${data.wars.length ? data.wars.map(linkRealm).join('') : `<span class="muted">${ru ? 'Нет' : 'None'}</span>`}</div></div>
                <div class="dossier-rel-row"><small>${ru ? 'Союзы' : 'Allies'}:</small><div>${data.allies.length ? data.allies.map(linkRealm).join('') : `<span class="muted">${ru ? 'Нет' : 'None'}</span>`}</div></div>
                <div class="dossier-rel-row"><small>${ru ? 'Браки' : 'Marriages'}:</small><div>${data.marriages.length ? data.marriages.map(linkRealm).join('') : `<span class="muted">${ru ? 'Нет' : 'None'}</span>`}</div></div>
            </div>`;
            const ideasHtml = (data.ideas || []).length ? `<div class="dossier-section"><h4>${P.icon('book')} ${P.esc(L('realm.ideas'))} (${data.ideas.length})</h4><div class="dossier-chips">${data.ideas.map(it => `<span class="insp-badge">${P.esc(P.title(it.title || it.id || it))}</span>`).join('')}</div></div>` : '';
            const doneMissions = data.missionsDone || [];
            const missionsHtml = `<div class="dossier-section"><h4>${P.icon('laurel')} ${P.esc(L('hud.tabs.missions'))}</h4>
                <div class="dossier-kv-line"><span>${P.esc(L('realm.secretMissions'))}</span><b>${data.missionCount ?? 0}</b></div>
                ${data.isMine ? `<small class="muted">${ru ? 'Свои цели откройте во вкладке «Миссии».' : 'View your goals in the Missions tab.'}</small>` : `<small class="muted">${P.esc(L('realm.secretMissionsNote'))}</small>`}
                ${doneMissions.length ? `<small class="dossier-subhead">${P.esc(L('realm.completedMissions'))} (${doneMissions.length})</small><ul class="dossier-list">${doneMissions.map(idOrObj => `<li>${P.esc(P.title(typeof idOrObj === 'string' ? (data.missionTitles[idOrObj] || idOrObj) : (idOrObj.title || idOrObj.id)))}</li>`).join('')}</ul>` : ''}
                ${(data.milestones || []).length ? `<small class="dossier-subhead">${P.esc(L('realm.milestones'))}</small><ul class="dossier-list">${data.milestones.map(ms => `<li>${P.esc(P.title(ms.title || ms.id || ms))}</li>`).join('')}</ul>` : ''}
            </div>`;
            body = `${rulerHtml}${mpHtml}<dl class="province-facts">${facts.map(([k, v, term]) => `<div${term ? ` data-term="${term}"` : ''}><dt>${P.esc(k)}</dt><dd>${P.esc(v)}</dd></div>`).join('')}</dl>${resLine}${forcesHtml}${courtHtml}${relHtml}${ideasHtml}${missionsHtml}`;
        } else {
            // Non-Player Realm (NPR)
            const relRows = [];
            if (data.overlord) relRows.push(`<div class="dossier-rel-row"><small>${P.esc(L('info.overlord'))}:</small><div>${linkRealm(data.overlord)}</div></div>`);
            relRows.push(`<div class="dossier-rel-row"><small>${ru ? 'Союзники' : 'Allies'}:</small><div>${data.allies.length ? data.allies.map(linkRealm).join('') : `<span class="muted">${ru ? 'Нет' : 'None'}</span>`}</div></div>`);
            if (data.overlord || data.allies.length) relRows.push(`<small class="muted">${P.esc(data.isVassal ? L('realm.vassalRealmNote') : ru ? 'Сюзерен и союзники могут вступить в войну на стороне этой державы.' : 'Overlord and allies may join a war defending this realm.')}</small>`);
            const facts = [
                [L('realm.citiesOwned'), data.cities.length],
                [ru ? 'Общий налог' : 'Total tax', data.totalTax],
                [L('fact.religion'), data.religion ? L('faith.' + data.religion) : '—', this._faithTermAttr(data.religion)],
                [ru ? 'Беспорядки' : 'Unrest', data.unrestCount],
            ];
            if (data.manpower) facts.push([L('stat.manpower'), data.manpower]);
            body = `<dl class="province-facts">${facts.map(([k, v, attr]) => `<div><dt>${P.esc(k)}</dt><dd${attr || ''}>${P.esc(v)}</dd></div>`).join('')}</dl>
                <div class="dossier-section"><h4>${P.icon('quill')} ${P.esc(L('hud.tabs.diplo'))}</h4>${relRows.join('')}</div>`;
        }
        const citiesHtml = data.cities.length
            ? `<div class="dossier-section"><h4>${P.icon('castle')} ${P.esc(L('realm.citiesOwned'))} (${data.cities.length})</h4><div class="area-city-list">${data.cities.map(p => `<button type="button" data-province-go="${P.esc(p.name)}">${P.shield(id)}<span><b class="${p.capital ? 'is-capital' : ''}">${P.esc(P.city(p.name))}</b><small>${P.esc(P.area(p.area))}${p.occupiedBy ? ' · ' + P.esc(L('info.occupied')) + ': ' + P.esc(P.realm(p.occupiedBy)) : ''}</small></span>${P.icon('arrow')}</button>`).join('')}</div></div>`
            : '';
        const eyebrow = data.isPr ? L('realm.dossier') : data.isVassal ? L('realm.vassalEyebrow') : L('realm.nprEyebrow');
        const html = `<div class="province-heading dossier-heading">${P.shield(id, 'dossier-shield')}<div><span class="eyebrow">${P.esc(eyebrow)}</span><h3>${P.esc(title)}</h3>${data.subtitle ? `<small>${P.esc(data.subtitle)}</small>` : ''}</div></div>
            ${badges ? `<div class="inspector-badges">${badges}</div>` : ''}
            ${quickBtns}${actions}${body}${citiesHtml}`;
        if (full && data.isPr && open) {
            this._els.dialogBody.innerHTML = `<div class="realm-dossier-content" id="eu-dialog-title">${html}</div>`;
            this._dialogKind = 'realm'; this._dialogCard = null;
            this._els.dialog.classList.add('realm-dossier-wide');
            if (!this._els.dialog.open) { this._lastFocus = document.activeElement; this._els.dialog.showModal(); }
            return;
        }
        if (!full && this._dialogKind === 'realm' && this._els.dialog.open) this.closeDialog();
        const miniStat = (label, value) => `<div><small>${P.esc(label)}</small><b>${P.esc(value == null ? '—' : value)}</b></div>`;
        const links = values => values && values.length ? values.map(linkRealm).join('') : `<span class="muted">${ru ? 'Нет' : 'None'}</span>`;
        const relationHtml = `<section class="realm-compact-relations"><h4>${P.esc(L('hud.tabs.diplo'))}</h4>
            ${data.overlord ? `<p><b>${P.esc(L('info.overlord'))}:</b> ${linkRealm(data.overlord)}</p>` : ''}
            <p><b>${ru ? 'Вассалы' : 'Vassals'}:</b> ${links(data.isPr ? (data.mat?.vassals || []).map(v => typeof v === 'string' ? v : v.realm).filter(Boolean) : [])}</p>
            <p><b>${ru ? 'Союзы' : 'Alliances'}:</b> ${links(data.allies || [])}</p>
            <p><b>${ru ? 'Династические браки' : 'Royal marriages'}:</b> ${links(data.marriages || [])}</p>
            <small>${data.isVassal ? P.esc(L('realm.vassalRealmNote')) : ru ? '<b>Сюзерен</b> управляет вассалом, который остаётся отдельной державой. <b>Брак</b> — династическая связь, не союз и не подчинение.' : '<b>Suzerain</b> governs a vassal, which remains a separate realm. A <b>royal marriage</b> is a dynastic tie, not an alliance or subordination.'}</small></section>`;
        const capital = !data.isPr && data.cities.find(c => c.capital);
        const capitalLine = data.isPr ? '' : `<p class="realm-capital-line">${capital
            ? `${ru ? 'Столица' : 'Capital'}: ${P.mapLink('city',capital.name)}`
            : data.capitalArea ? `${ru ? 'Столичная область по карте' : 'Printed capital area'}: ${P.mapLink('area',data.capitalArea)}`
                : (ru ? 'Столица не указана' : 'No capital specified')}</p>`;
        const compactCities = (data.cities || []).slice(0, 8).map(c => `<button type="button" data-province-go="${P.esc(c.name)}">${P.shield(id, 'mini-shield')}<span>${P.esc(P.city(c.name))}<small>${P.mapLink('area', c.area)}</small></span>${P.icon('arrow')}</button>`).join('');
        const stats = data.isPr ? [miniStat(L('stat.prestige'), data.mat?.prestige), miniStat(L('stat.stability'), data.mat?.stability), miniStat(L('stat.ducats'), data.mat?.ducats), miniStat(L('stat.provinces'), data.cities.length)]
            : [miniStat(ru ? 'Общий налог' : 'Total tax', data.totalTax), miniStat(ru ? 'Беспорядки' : 'Unrest', data.unrestCount), miniStat(L('fact.religion'), data.religion ? L('faith.' + data.religion) : '—'), miniStat(L('stat.provinces'), data.cities.length)];
        this._els.info.innerHTML = `<div class="realm-compact" data-compact-realm="${P.esc(id)}"><header class="province-heading dossier-heading">${P.shield(id, 'dossier-shield')}<div><span class="eyebrow">${P.esc(eyebrow)}</span><h3>${P.esc(title)}</h3>${badges ? `<div class="inspector-badges">${badges}</div>` : ''}</div></header>
            ${capitalLine}${actions}<div class="realm-compact-stats">${stats.join('')}</div>${relationHtml}
            <section class="realm-compact-cities"><h4>${P.esc(L('realm.citiesOwned'))} · ${(data.cities || []).length}</h4>${compactCities || `<p class="muted">${ru ? 'Нет городов на карте сценария.' : 'No cities on this scenario map.'}</p>`}</section>
            ${data.isPr ? `<button type="button" class="primary" data-realm-details="${P.esc(id)}">${ru ? 'Подробнее' : 'Full dossier'}</button>` : ''}</div>`;
        this._dialogKind = null;
        this._els.dialog.classList.remove('realm-dossier-wide');
        if (open) this.setTab('info');
    },
    activeEventVariant(decision, command = 'answerEvent') {
        for (const form of this.root.querySelectorAll('[data-content-form]')) {
            if (form.dataset.contentForm !== command) continue;
            const token = form.dataset.contentDecision;
            if (decision == null ? token != null : Number(token) !== Number(decision)) continue;
            return form.querySelector('[data-content-reward]')?.value ?? null;
        }
        return null;
    },
    openIncomePowerChoice(power) {
        const count = Math.abs(Number(power?.bonus) || 0);
        if (!count) return;
        const names = { adm: 'Административная', dip: 'Дипломатическая', mil: 'Военная' };
        const types = Object.keys(names);
        const options = power.bonus > 0 || !types.some(k => power[k] > 0) ? types : types.filter(k => power[k] > 0);
        if (!options.length) return this.toast('Нет доступной монаршей власти для выбора.');
        const dialog = this._els.dialog, body = this._els.dialogBody;
        this._lastFocus = document.activeElement; this._dialogCard = null; this._dialogKind = 'incomePower';
        body.innerHTML = `<section class="realm-dossier-content"><h2 id="eu-dialog-title">Доход · стабильность</h2>
            <p>${power.bonus > 0 ? 'Получите дополнительную монаршую власть' : 'Уменьшите доход монаршей власти'}: выберите тип для каждого очка.</p>
            <form data-income-power>${Array.from({length:count}, (_, i) => `<label>Очко ${i + 1}<select data-income-power-type>${options.map(k => `<option value="${k}">${names[k]}</option>`).join('')}</select></label>`).join('')}
            <button class="primary" type="submit">Собрать доход</button></form></section>`;
        body.querySelector('[data-income-power]').addEventListener('submit', event => {
            event.preventDefault();
            const powerChoice = Array.from(body.querySelectorAll('[data-income-power-type]')).map(select => select.value);
            if (this._onContent) this._onContent({ t: 'collect', powerChoice });
            this.closeDialog();
        });
        if (!dialog.open) dialog.showModal();
    },
    setMapTargetFields(keys = [], unreachable = new Set()) {
        const wanted = new Set(keys || []);
        for (const select of this.root.querySelectorAll('[data-content-target],select[data-action-value]')) {
            // Relation and deal forms keep their realm lists visible: one map
            // click cannot say WHICH of their three actions was meant, so the
            // list stays as the disambiguator while the map still fills it.
            if (select.closest('[data-relation-action], [data-diplomatic-deal]')) continue;
            const key = select.dataset.contentTarget || select.closest('[data-action-field]')?.dataset.actionField;
            const wrap = select.closest('.content-targets') || select.closest('[data-action-field]');
            if (wrap) {
                // The list may hide only when the map can answer every option
                // of it: an option with no place of its own (a sea, a ship) or
                // two options sharing one place stay reachable through the list,
                // and so does taking back an optional pick.
                const mapOnly = wanted.has(key) && this._mapAnswersAll(select, unreachable);
                wrap.classList.toggle('map-only-target', mapOnly);
                if (mapOnly) {
                    const hint = typeof EUI18n !== 'undefined' && EUI18n.lang === 'en' ? 'choose the highlighted map location' : 'выберите подсвеченное место на карте';
                    if (wrap.matches && wrap.matches('label')) wrap.dataset.mapHint = hint;
                    wrap.querySelectorAll('label').forEach(label => { label.dataset.mapHint = hint; });
                    const goal = wrap.querySelector('.ct-goal');
                    if (goal && !goal.textContent.trim()) goal.textContent = hint;
                    // The list is hidden, so the task line itself says where to answer.
                    else if (goal && goal.append && !/карт|\bmap\b/i.test(goal.textContent)) goal.append(' · ' + hint);
                }
            }
        }
    },
    /** Can a click on the map express every value of this list? */
    _mapAnswersAll(select, unreachable = new Set()) {
        if (select.multiple) return false;
        const options = Array.from(select.options || []), seen = new Set();
        if (options.some(o => !o.value) && !select.required) return false;
        for (const option of options) {
            if (!option.value) continue;
            const place = option.dataset && (option.dataset.mapName || option.dataset.mapArea || option.dataset.mapRealm);
            if (!place || seen.has(place) || unreachable.has(option.dataset.mapRealm)) return false;
            seen.add(place);
        }
        return true;
    },
    /** Fill a pending Event target, but leave the final confirmation to the player. */
    pickEventProvince(name, decision, targets = [], command = 'answerEvent', contentId = null) {
        const forms = this.root.querySelectorAll('[data-content-form]');
        for (const form of forms) {
            if (form.dataset.contentForm !== command || (contentId != null && form.dataset.contentId !== String(contentId))) continue;
            const token = form.dataset.contentDecision;
            if (decision == null ? token != null : Number(token) !== Number(decision)) continue;
            const selects = Array.from(form.querySelectorAll('[data-content-target],select[data-action-value]')).filter(el => !el.disabled && !el.closest('[hidden]'));
            const matches = selects.flatMap(el => {
                const key = el.dataset.contentTarget || el.closest('[data-action-field]')?.dataset.actionField;
                const id = targets.find(t => t.key === key)?.options?.[name];
                return id != null && Array.from(el.options).some(option => option.value === id && !option.disabled) ? [{ el, id }] : [];
            });
            const field = matches.find(item => !item.el.value) || matches[0];
            if (!field) continue;
            field.el.value = field.id; field.el.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
        }
        return false;
    },
    _hreText(hre, left) {
        const L = (key, vars) => t(key, vars);
        if (hre === 'partial') return L('hre.partial') + (left ? ' · ' + L('hre.left') : '');
        if (hre === true || hre === 'inside') return L('hre.inside') + (left ? ' · ' + L('hre.left') : '');
        if (hre === false) return L('hre.outside') + (left ? ' · ' + L('hre.left') : '');
        return '';
    },
    _countLabel(count, key, oneKey) {
        const L = (k, vars) => t(k, vars);
        if (count === 1) { const one = L(oneKey); if (one !== oneKey) return one; }
        const label = L(key);
        if (label === key) return String(count);
        return label.includes('{n}') ? label.split('{n}').join(String(count)) : String(count) + ' ' + label.trim();
    },
    hideInfo() { this.setTab('events'); },
    setTargetState(mode, areas = [], naval = [], from = null) {
        this._targetMode = mode || null;
        this._targetAreas = new Set(areas || []);
        this._navalTargets = new Set(naval || []);
        this._targetFrom = from || null;
    },
    /** The plain reason a neighbouring Area cannot be marched into from `from`. */
    _marchBlockedReason(area) {
        const norm = v => String(v || '').trim().toUpperCase();
        const all = this._view?.movementBlocked || [];
        const rows = all.filter(r => norm(r.to) === norm(area) && (!this._targetFrom || norm(r.from) === norm(this._targetFrom)));
        if (!rows.length) {
            // Nothing computed at all: the table is not taking orders right now.
            if (!all.length && !(this._view?.movement || []).length) return t('hover.moveUnavailable');
            return '';
        }
        const reason = String(rows[0].reason || '');
        if (/Military Access в этой нейтральной/.test(reason)) return t('hover.neutralArea');
        if (/вне сценария или уже содержит бой/.test(reason)) return t('hover.closedOrBattle');
        if (/MIL, включая горную/.test(reason)) return '';
        // A shortage is a denial too: say it instead of showing an empty tip.
        if (EUPresentation.hideResourceShortage(reason)) return reason;
        if (/Hostile, Neutral или Distant/.test(reason)) return t('hover.stopsFirst');
        return reason;
    },
    showHover(province, position, row) {
        const el = this._els.hover;
        if (!this._hoverWatchdog) {
            this._hoverWatchdog = true;
            document.addEventListener('pointermove', e => {
                const box = this._els.hover, r = this._hoverRect;
                if (!r || !box || box.hidden) return;
                const inside = e.clientX >= r.left - 12 && e.clientX <= r.right + 12 && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12;
                if (inside) { this._hoverEntered = true; return; }
                const a = this._hoverAnchorHud;
                const nearAnchor = a && Math.hypot(e.clientX - a.x, e.clientY - a.y) <= 48;
                if (this._hoverEntered || !nearAnchor) {
                    box.hidden = true; this._hoverRect = null; this._hoverShowKey = null; this._hoverEntered = false;
                    if (typeof this.onHoverDismiss === 'function') this.onHoverDismiss();
                }
            }, { passive: true });
        }
        if (!province || !position || this._els.dialog.open) { el.hidden = true; this._hoverShowKey = null; this._hoverRect = null; return; }
        const P = EUPresentation, L = (key, vars) => t(key, vars);
        const stripDot = s => String(s || '').replace(/^\s*·\s*/, '');
        const place = (h = 140) => {
            el.hidden = false;
            const x = Math.min(window.innerWidth - 275, Math.max(8, position.x + 18));
            const y = Math.min(window.innerHeight - h, Math.max(80, position.y + 18));
            el.style.transform = `translate(${x}px,${y}px)`;
            this._hoverRect = el.getBoundingClientRect();
            this._hoverAnchorHud = { x: position.x, y: position.y };
            this._hoverEntered = false;
        };
        const showKey = province.kind === 'token' && province.token ? `t|${province.token.type}|${province.token.realm}|${province.token.area}|${province.token.count}|${province.token.strength}|${province.token.mine}`
            : province.kind === 'navalTarget' ? `n|${province.to}|${province.slots}|${province.battle}`
            : province.kind === 'tradeNode' ? `tn|${province.id}|${(province.merchants || []).map(m => m.used ? 1 : 0).join('')}|${(province.zones || []).map(z => `${z.ships}/${z.slots}`).join(',')}|${province.pirates}`
            : `p|${province.kind}|${province.name || ''}|${province.area || ''}|${province.offLimits}|${province.layer}|${row ? (row.owner === 'npr' ? row.npr : row.owner) : ''}`;
        if (showKey === this._hoverShowKey && !el.hidden) return;
        this._hoverShowKey = showKey;
        if (province.kind === 'cityBadge') {
            const ru = !P._isRu || P._isRu();
            const texts = {
                war: { t: ru ? 'Война' : 'War', d: ru ? 'Держава города ведёт войну — вражеские города можно осаждать.' : "The city's realm is at war — enemy cities can be besieged." },
                occupation: { t: (ru ? 'Оккупация' : 'Occupation') + (province.occupier ? ': ' + P.realm(province.occupier) : ''), d: ru ? 'Город занят чужой армией — оккупированные города не дают дохода хозяину.' : 'The city is held by a foreign army — occupied cities pay no income to their owner.' },
                unrest: { t: ru ? 'Беспорядки' : 'Unrest', d: ru ? 'В фазе III: +1 кубик повстанцев. Чтобы снять жетон, откройте город → «Подавить беспорядки» (1 военная власть).' : 'Phase III: +1 Rebel Die. To clear the token, open the town and choose Suppress Unrest (1 Military Power).' },
                rebel: { t: ru ? 'Мятеж' : 'Rebellion', d: ru ? 'Город восстал: в нём поднялись мятежники.' : 'The city has risen in rebellion.' },
            };
            const row = texts[province.badge] || { t: province.badge, d: '' };
            const key = `b|${province.badge}|${province.province || ''}|${province.occupier || ''}`;
            if (key === this._hoverShowKey && !el.hidden) return;
            this._hoverShowKey = key;
            el.innerHTML = `<small>${P.esc(ru ? 'Плашка города' : 'City badge')}</small><b>${P.esc(row.t)}</b><span>${P.esc(row.d)}</span>`;
            place(110);
            return;
        }
        if (province.kind === 'token' && province.token) {
            const tk = province.token;
            if (tk.type === 'rebels') {
                el.innerHTML = `<b>${P.esc(L('info.rebel'))} · ${P.esc(tk.count)}</b><span>${P.esc(province.areaLabel || P.area(tk.area))}</span>`;
                place(); return;
            }
            const isNavy = tk.type === 'navy';
            el.innerHTML = `<small>${P.esc(L(isNavy ? 'hover.navy' : 'hover.army'))}${tk.mine ? ' · ' + P.esc(L('roster.you')) : ''}</small><b>${P.esc(P.realm(tk.realm))}</b><span>${P.esc(province.areaLabel || (isNavy ? P.sea(tk.area) : P.area(tk.area)))} · ${isNavy ? `${tk.count} ${L('hover.ships')}` : `${L('info.force')} ${tk.strength}`}</span>${tk.mine ? `<span class="hover-cta">${P.esc(L(isNavy ? 'hover.clickSelectNavy' : 'hover.clickSelectArmy'))}</span>` : ''}`;
            place(); return;
        }
        if (province.kind === 'navalTarget') {
            el.innerHTML = `<small>${P.esc(L('hover.sea'))}</small><b>${P.esc(province.label || P.sea(province.to))}</b>${province.slots > 0 ? `<span>${P.esc(L('info.guardSlot', { n: province.slots }))}</span>` : ''}<span class="hover-cta">${P.costHtml(L('hover.navalHere', { cost: this._view?.economy?.navalMP ?? 1 }))}</span>`;
            place(); return;
        }
        if (province.kind === 'tradeNode') {
            const kindText = L(province.maritime ? 'trade.maritime' : 'trade.inland');
            const nodeTitle = (province.id && P.tradeNode(province.id) !== province.id) ? P.tradeNode(province.id) : P.tradeNode(province.name);
            const parts = [`<small>${P.esc(kindText)}${province.expanded ? ' · ' + P.esc(L('trade.expanded')) : ''}</small><b>${P.esc(nodeTitle)}</b>`];
            if (province.merchants && province.merchants.length) {
                const who = province.merchants.map(m => `${P.realm(m.realm)} (${L(m.used ? 'trade.used' : 'trade.ready')})`).join(', ');
                parts.push(`<span>${P.esc(L('trade.merchants'))}: ${P.esc(who)}</span>`);
            } else parts.push(`<span>${P.esc(L('trade.noMerchants'))}</span>`);
            if (province.zones && province.zones.length) {
                const zText = province.zones.map(z => z.slots ? `${z.label} (${z.ships}/${z.slots})` : z.label).join(' · ');
                parts.push(`<span>${P.esc(L('trade.zones'))}: ${P.esc(zText)}</span>`);
            }
            if (province.pirates > 0) parts.push(`<span>${P.esc(L('trade.pirates'))}: ${province.pirates}</span>`);
            parts.push(`<span class="hover-cta">${P.esc(L('hover.clickInspect'))}</span>`);
            el.innerHTML = parts.join('');
            place(170); return;
        }
        const areaName = province.kind === 'area' ? province.name : province.area;
        const off = province.offLimits;
        let cta = '';
        if (this._targetMode === 'march' && areaName) {
            const route = (this._view?.movement || []).find(r => r.to === areaName && (!this._targetFrom || r.from === this._targetFrom));
            if (this._targetAreas.has(areaName)) cta = `${route?.opposition ? `<b>Оборона: ${P.esc(route.opposition.total)} отр. · Ваши: ${P.esc(route.opposition.marching)}</b>` : ''}<span class="hover-cta">${P.costHtml(L('hover.marchHere', { cost: route?.mil ?? this._view?.army?.recruitMP ?? 1 }))}</span>`;
            else { const why = this._marchBlockedReason(areaName); cta = `<span class="hover-dim">${P.esc(why || L('hover.outOfReach'))}</span>`; }
        } else if (!off) {
            cta = `<span class="hover-cta">${P.esc(L('hover.clickInspect'))}</span>`;
        }
        const effOwner = row ? P.owner(row) : province.owner;
        el.innerHTML = province.kind === 'area'
            ? `<small>${P.esc(L('hover.area'))}</small><b>${P.esc(P.area(province.name))}</b><span>${P.esc(this._countLabel(province.cities.length, 'hover.areaCities', 'hover.areaCitiesOne'))}${off ? ' · ' + P.esc(stripDot(L('hover.offLimits'))) : ''}</span>`
            : `<small>${P.esc(L('hover.city'))}${province.capital ? P.esc(L('hover.capital')) : ''}</small><b class="hover-title-row">${effOwner ? P.shield(effOwner, 'mini-shield') : ''}${P.esc(P.city(province.name))}</b><span>${P.esc(P.realm(effOwner))} · ${P.esc(P.area(province.area))}</span>`;
        if (province.kind !== 'area' && this._view && P.cityStatus) {
            const st = P.cityStatus(this._view, province.name, effOwner, row);
            const flags = [];
            if (st.war) flags.push(L('info.atWar'));
            if (st.occupiedBy) flags.push(`${L('info.occupied')}: ${P.realm(st.occupiedBy)}`);
            if (st.rebel) flags.push(L('info.rebel'));
            else if (st.unrest) flags.push(L('info.unrest'));
            if (st.overlord) flags.push(`${L('info.overlord')}: ${P.realm(st.overlord)}`);
            if (st.ally) flags.push(`${L('info.allies')}: ${P.realm(st.ally)}`);
            if (flags.length) el.innerHTML += `<span class="hover-status">${P.esc(flags.join(' · '))}</span>`;
        }
        if (areaName && this._view && P.areaInfluence) {
            const inf = P.areaInfluence(this._view, areaName);
            if (inf.length) {
                el.innerHTML += `<span class="hover-inf">${P.esc(L('info.influenceHeading'))}: ${P.esc(inf.map(i => `${P.realm(i.realm)} ${i.value}`).join(', '))}</span>`;
            }
        }
        if (province.layer === 'religion') el.innerHTML += `<span${this._faithTermAttr(province.religion)}>${P.esc(L('faith.' + (province.religion || 'unknown')))}</span>`;
        if (province.layer === 'hre') el.innerHTML += `<span>${P.esc(this._hreText(province.kind === 'area' ? province.hre : !!province.hre, province.hreLeft))}</span>`;
        el.innerHTML += cta;
        place(185);
    },

    setForces(list = [], selectedKey = null) {
        const el = this._els.forces;
        if (!el) return;
        const P = EUPresentation, L = k => t(k);
        const key = JSON.stringify([list, selectedKey]);
        if (key === this._forcesKey) return;
        this._forcesKey = key;
        const cnt = this.root.querySelector('[data-forces-count]');
        if (cnt) cnt.textContent = String(list.length);
        if (!list.length) { el.innerHTML = `<p class="forces-empty">${P.esc(L('hud.forcesEmpty'))}</p>`; return; }
        el.innerHTML = list.map(f => {
            const k = `${f.type}:${f.where}`;
            return `<button type="button" class="force-row ${k === selectedKey ? 'selected' : ''}" data-force-type="${P.esc(f.type)}" data-force-where="${P.esc(f.where)}" title="${P.esc(f.label)}">${P.icon(f.type === 'navy' ? 'ship' : 'swords')}<span><b>${P.esc(f.label)}</b><small>${P.esc(f.sub || '')}</small></span><strong>${P.esc(f.value)}</strong></button>`;
        }).join('');
    },

    _lastTurnNotice(view) {
        const a = view?.action;
        if (view?.phase !== 'play' || view.turn?.phase !== 'action' || !a?.passed?.length) return '';
        if (!(view.seats || []).some(s => s.realm && !a.passed.includes(s.seat))) return '';
        // The two-player rule grants a budget of turns, not the normal final wave.
        if (a.twoPlayers ? a.twoPlayers.extraTurns?.[view.turn.seat] !== 1 : !a.final) return '';
        return t('guide.lastTurnNotice', {n:a.passed.length});
    },

    setGuide(banner, steps) {
        const P = EUPresentation;
        const el = this._els.guide;
        if (el) {
            const notice = this._lastTurnNotice(this._view);
            if ((!banner && !notice) || this._lobbyVisible) {
                el.hidden = true;
                if (this.root.classList) this.root.classList.toggle('has-guide', false);
            } else {
                const bKey = JSON.stringify([banner, notice]);
                if (bKey !== this._guideKey) {
                    this._guideKey = bKey;
                    el.className = 'guide-' + (banner?.tone || 'info') + (notice ? ' guide-final-turn' : '');
                    const headline = notice ? `<strong class="final-turn-notice">${P.esc(notice)}</strong>` : '';
                    el.innerHTML = headline + (banner ? `${banner.icon ? P.icon(banner.icon) : ''}<span>${P.costHtml(banner.text)}</span>${(banner.buttons || []).map(btn => `<button type="button" class="${btn.primary ? 'primary' : ''}" ${btn.act ? `data-act="${P.esc(btn.act)}"` : ''} ${btn.viewAct ? `data-view-act="${P.esc(btn.viewAct)}"` : ''} ${btn.openTab ? `data-open-tab="${P.esc(btn.openTab)}"` : ''}>${P.esc(btn.label)}</button>`).join('')}` : '');
                }
                el.hidden = false;
                if (this.root.classList) this.root.classList.toggle('has-guide', true);
            }
            this._positionActivityFeed();
        }
        const sEl = this._els.guideSteps;
        if (sEl && Array.isArray(steps)) {
            sEl.innerHTML = steps.map(st => {
                const cls = 'guide-step' + (st.done ? ' done' : st.active ? ' active' : '');
                const mark = st.done ? P.icon('check') : '<i class="step-dot"></i>';
                if (st.openTab || st.act || st.viewAct) {
                    return `<button type="button" class="${cls}" ${st.openTab ? `data-open-tab="${P.esc(st.openTab)}"` : ''} ${st.act ? `data-act="${P.esc(st.act)}"` : ''} ${st.viewAct ? `data-view-act="${P.esc(st.viewAct)}"` : ''}>${mark}<span>${P.esc(st.text)}</span></button>`;
                }
                return `<div class="${cls}">${mark}<span>${P.esc(st.text)}</span></div>`;
            }).join('');
        }
    },

    setAutoBot(on) {
        this._autoBot = !!on;
        const btn = this.root.querySelector('[data-view-act="autobot"]');
        if (!btn) return;
        const L = k => t(k);
        if (btn.classList) btn.classList.toggle('on', !!on);
        if (btn.setAttribute) btn.setAttribute('aria-pressed', String(!!on));
        btn.innerHTML = EUPresentation.icon(on ? 'pause' : 'play') + `<span>${EUPresentation.esc(L(on ? 'action.autobotStop' : 'action.autobot'))}</span>`;
    },

    setControls(ctrl = {}) {
        this._lastControls = ctrl;
        const { canAct = false, phase = '', isHost = false, canDraw = false, canCollect = false, canPass = false,
            canFight = false, canRetreat = false, canSiege = false, canMove = false,
            canNaval = false, canTrade = false, canExplore, canColonize, canBot = false, incomeCollected = false,
            hasArmy = false, hasNavy = false } = ctrl;
        const L = (key, vars) => t(key, vars);
        const syncWrap = (key, hidden) => {
            const w = this.root.querySelector(`[data-wrap-for="${key}"]`);
            if (w) w.hidden = hidden || EUHud.CONTEXT_ONLY_ACTIONS.has(key);
        };
        const set = (key, visible, enabled = visible, tip = '') => {
            const b = this._actions[key];
            if (b) { b.hidden = !visible; b.disabled = !enabled; if (tip !== undefined) b.title = tip; }
            syncWrap(key, !visible);
        };
        const unpaid = this._hand.some(card => !card.paid);
        const inMyAction = canAct && phase === 'action';
        if (this._els.planButton) {
            this._els.planButton.hidden = !this._view || this._view.phase !== 'play' || !Number.isInteger(this._mySeat(this._view)) || (Number.isInteger(this._view.turn?.seat) && Number(this._view.turn.seat) === this._mySeat(this._view));
            this._els.planButton.textContent = this._planDraft ? 'Заготовленный ход ✓' : 'Заготовленный ход';
        }
        set('draw', phase === 'draw' && !this._drawTaken && !this._view?.draw?.flow, canDraw);
        set('collect', phase === 'income' && !incomeCollected, canCollect);
        set('bot', canBot);
        const autoBtn = this.root.querySelector('[data-view-act="autobot"]');
        if (autoBtn) autoBtn.hidden = !canBot;
        syncWrap('autobot', !canBot);
        const reward = this._view?.action?.nextReward;
        set('pass', inMyAction && !this._view?.action?.final, canPass, canPass ? (reward ? `+${reward} дук.` : '') : L('action.passNeedEvent'));
        const passBtn = this._actions.pass;
        if (passBtn && inMyAction) {
            passBtn.innerHTML = `<span>${EUPresentation.esc(L('action.pass'))}${canPass && reward != null ? ` ${EUPresentation.mpChip('ducats', '+' + reward)}` : ''}</span>`;
        }
        // Keep core orders visible (with clear disabled reasons) during your active turn
        // so players always discover what exists, while keeping them hidden on other turns.
        set('move', inMyAction, canMove, canMove ? `${L('action.move')} (M)` : L('action.noArmy'));
        set('naval', inMyAction && hasNavy, canNaval, canNaval ? `${L('action.naval')} (N)` : L('action.noNavy'));
        set('siege', inMyAction, canSiege, canSiege ? L('action.siege') : L('action.needSiege'));
        const myMatNow = this._view?.mats?.[this._mySeat(this._view)];
        const colonistCount = this.root.querySelector('[data-colonist-count]');
        if (colonistCount) colonistCount.textContent = String(myMatNow?.colonists ?? 0);
        const tradeTip = canTrade ? `${L('action.trade')} (T)` : this._view?.trade?.blocked || L('action.noTrade');
        set('trade', inMyAction, canTrade, tradeTip);
        set('explore', inMyAction, inMyAction && canExplore !== false, inMyAction ? (canExplore === false ? L('action.noExplore') : L('action.explore')) : L('action.notYourTurn'));
        set('colonize', inMyAction, inMyAction && canColonize !== false, inMyAction ? (canColonize === false ? L('action.noColonize') : L('action.colonize')) : L('action.notYourTurn'));
        set('catalog', phase === 'action' && !this._lobbyVisible && (inMyAction || !!this._view?.phase), true, `${L('action.catalog')} (A)`);
        set('fight', canFight, canFight);
        set('retreat', canRetreat, canRetreat);
        const allPassed = this._view && this._view.action && (this._view.action.passed || []).length === (this._view.seats || []).filter(s => s.realm).length;
        set('phase', isHost && !(phase === 'draw' && this._view?.draw?.flow) && (['draw','peace','income','cleanup'].includes(phase) || phase === 'action' && allPassed),
            isHost && (phase !== 'draw' || this._drawTaken && !unpaid) && (phase !== 'income' || incomeCollected) && (phase !== 'peace' || !!this._view?.peace?.canStep));
        const next = L('controls.next');
        this._actions.phase.innerHTML = (phase === 'peace' ? this._view?.peace?.stepLabel || L('peace.step') : next[phase] || L('controls.phase')) + EUPresentation.icon('arrow');
        if (this._actions.phase.classList) this._actions.phase.classList.toggle('primary', !this._actions.phase.disabled && !canCollect);
        this._actions.phase.title = phase === 'draw' && unpaid ? L('controls.phaseDraw') : L('controls.phaseTitle');
        const over = this._view?.phase === 'over';
        if (over) {
            set('phase', true, true, L('final.title'));
            this._actions.phase.innerHTML = EUPresentation.esc(L('final.title')) + EUPresentation.icon('crown');
            if (this._actions.phase.classList) this._actions.phase.classList.toggle('primary', true);
        }
        const ownBattle = (this._view?.battles || []).find(b => b.open && b.mine);
        const title = {
            draw: unpaid ? L('prompt.drawUnpaid') : this._drawTaken ? L('prompt.drawTaken') : L('prompt.drawReady'),
            action: ownBattle ? L('guide.battle', { where: EUPresentation.area(ownBattle.where) }) : this._view?.trade?.pending?.length ? L('guide.openTrade') : this._view?.eventResolution?.decision ? L('prompt.actionDecision') : canAct ? L('prompt.actionAct') : L('prompt.actionWait'),
            peace: L('prompt.peace'), income: incomeCollected ? L('prompt.incomeDone') : L('prompt.income'),
            cleanup: L('prompt.cleanup'),
        };
        const note = {
            draw: unpaid ? L('prompt.drawCost', { cost: this._keepCost }) : this._drawTaken ? L('prompt.drawGo') : L('prompt.drawTake'),
            action: ownBattle ? L('prompt.actionChoose') : this._view?.trade?.pending?.length ? L('guide.tradePending') : this._view?.eventResolution?.decision ? L('prompt.actionChoose') : canAct
                ? L(this._view?.action?.requiredAction === 'takeEvent' ? 'prompt.onlyEvent' : this._view?.action?.requiredAction === 'pass' ? 'prompt.onlyPass'
                    : this._view?.action?.final ? 'prompt.finalAction' : canPass ? 'prompt.actionPass' : 'prompt.actionEvents') : canBot ? L('prompt.actionBot') : L('prompt.actionExplore'),
            peace: this._view?.eventResolution ? L('prompt.peaceFirst') : (this._view?.peace?.resolution?.why || L('prompt.peaceOk')),
            income: L('prompt.incomeNote'), cleanup: L('prompt.cleanupNote'),
        };
        if (phase === 'draw' && this._view?.draw?.flow) {
            const f = this._view.draw.flow;
            title.draw = f.stage === 'missions' ? (f.canFinishMissions ? 'Выберите миссии' : 'Ожидание игроков') : (f.stage === 'settle' || (f.canKeep && !f.canChoose)) ? (unpaid ? 'Выберите карты' : 'Ожидание игроков') : (f.canChoose ? 'Выберите колоду' : 'Ожидание выбора колоды');
            note.draw = f.stage === 'missions' ? 'При желании замените миссии и подтвердите выбор.' : (f.stage === 'settle' || (f.canKeep && !f.canChoose)) ? (f.initial ? 'До четырёх карт бесплатно; остальных назначьте или сбросьте.' : 'Оставьте или сбросьте карты; игра продолжится автоматически.') : f.parallel ? 'Игроки выбирают колоды одновременно.' : 'Карты раздаются по очереди; выберите колоду рядом.';
        }
        const pt = this.root.querySelector('[data-prompt-title]'); if (pt) pt.textContent = over ? L('final.over') : title[phase] || 'Подготовка кампании';
        const pn = this.root.querySelector('[data-prompt-note]'); if (pn) pn.textContent = over ? this._finalWinners(this._view) : note[phase] || 'Соединяемся с игровым сервером.';
        const pi = this.root.querySelector('[data-prompt-icon]'); if (pi) pi.innerHTML = EUPresentation.icon(ownBattle ? 'swords' : phase === 'draw' ? 'cards' : phase === 'income' ? 'coin' : phase === 'action' ? 'crown' : 'book');
        if (this.root.classList) this.root.classList.toggle('your-turn', inMyAction);
        this._refreshActionDock();
    },
    _refreshActionDock() {
        this.root.querySelectorAll('.action-group').forEach(group => group.classList.toggle('empty', ![...group.querySelectorAll('button[data-act], button[data-view-act]')].some(b => !b.hidden && !(b.closest && b.closest('.act-wrap') && b.closest('.act-wrap').hidden))));
    },
    setActionEnabled(action, enabled, reason) {
        const b = this._actions[action]; if (!b) return;
        const keepVisible = this._lastControls && this._lastControls.canAct && this._lastControls.phase === 'action' && ['move','build','siege','trade','naval'].includes(action);
        b.disabled = !enabled;
        b.hidden = !keepVisible && !enabled;
        const w = this.root.querySelector(`[data-wrap-for="${action}"]`);
        if (w) w.hidden = b.hidden || EUHud.CONTEXT_ONLY_ACTIONS.has(action);
        if (reason !== undefined) b.title = reason;
        this._refreshActionDock();
    },
    setDrawTaken(done) { this._drawTaken = done; },
    setModeButton(action, on) {
        const b = this._actions[action];
        const L = k => t(k);
        if (b) {
            if (b.classList) b.classList.toggle('on', !!on);
            if (b.setAttribute) b.setAttribute('aria-pressed', String(!!on));
            if (action === 'move') b.innerHTML = EUPresentation.icon(on ? 'close' : 'flag') + '<span>' + EUPresentation.esc(L(on ? 'action.moveCancel' : 'action.move')) + '</span><kbd>M</kbd>';
            if (action === 'naval') b.innerHTML = EUPresentation.icon(on ? 'close' : 'ship') + '<span>' + EUPresentation.esc(L(on ? 'action.navalCancel' : 'action.naval')) + '</span><kbd>N</kbd>';
        }
        if (this.root.classList) {
            if (action === 'move') this.root.classList.toggle('march-mode', !!on);
            if (action === 'naval') this.root.classList.toggle('naval-mode', !!on);
        }
        if (action === 'move' && on) {
            this.root.querySelector('[data-prompt-title]').textContent = 'Приказ о марше';
            this.root.querySelector('[data-prompt-note]').textContent = 'Выберите своё войско, затем подсвеченную область. Esc — отмена.';
        } else if (action === 'naval' && on) {
            this.root.querySelector('[data-prompt-title]').textContent = 'Поход флота';
            this.root.querySelector('[data-prompt-note]').textContent = 'Выберите свой флот, затем подсвеченное море или порт. Esc — отмена.';
        }
    },
    hideRebelReport() {
        const el = this.root?.querySelector('#eu-rebel-report');
        if (el) el.hidden = true;
    },
    _conversionReport(c) {
        const P=EUPresentation;
        return `<p><b>${P.mapLink('area', c.area)}</b> · Уплачено: ${P.costHtml({adm:c.power, ducats:c.ducats, influence:c.influence}) || P.mpChip('ducats', 0)}</p><p>Беспокойство добавлено: ${(c.unrest || []).map(n=>P.mapLink('city', n)).join(', ') || 'нет'}.</p>`;
    },
    showRebelReport(row) {
        const el = this.root?.querySelector('#eu-rebel-report');
        if (!el || typeof EUContentUI === 'undefined') return;
        el.innerHTML = `<header><div><small class="rebel-kicker">${row.data.conversion ? 'После обращения области' : 'Мир и повстанцы · Шаг I'} · ${EUPresentation.esc(row.at)}</small><h3 data-term="rebelDice" tabindex="0">Бросок кубиков повстанцев</h3></div><button type="button" data-rebel-report-close aria-label="Закрыть результаты">×</button></header>
            <div class="rebel-roll-list">${row.data.conversion ? this._conversionReport(row.data.conversion) : ''}${EUContentUI.rebelRolls(row.data.done || row.data.steps)}</div><small>Результаты сохранены в журнале.</small>`;
        el.hidden = false;
    },
    clearMortalityNotices() {
        const stack = this._els?.mortalityNotices;
        if (!stack) return;
        stack.replaceChildren(); stack.hidePopover?.(); stack.hidden = true;
    },
    showMortalityNotice(dead, character) {
        const stack = this._els?.mortalityNotices;
        if (!stack) return;
        const P = EUPresentation, el = document.createElement('div');
        const roles = { ruler: 'ruler', general: 'general', admiral: 'admiral', advisors: 'advisor' };
        const role = t('mortality.' + (roles[character.role] || 'hero'));
        const name = P.characterName(character.name || '');
        el.className = 'mortality-notice' + (dead ? ' is-death' : '');
        el.setAttribute('role', dead ? 'alert' : 'status');
        el.innerHTML = `${P.icon('skull')}<div><strong data-term="illHealth" tabindex="0">${P.esc(t(dead ? 'mortality.death' : 'mortality.token'))}</strong><span>${P.esc([role, name].filter(Boolean).join(' · '))}</span></div>`;
        if (dead) stack.prepend(el); else stack.appendChild(el);
        stack.hidden = false;
        // A non-modal top-layer notice remains visible over an open card dialog.
        stack.showPopover?.();
        setTimeout(() => {
            el.remove();
            if (!stack.childElementCount) { stack.hidePopover?.(); stack.hidden = true; }
        }, dead ? 12000 : 7000);
    },
    toast(message, bottom = false) {
        const P = EUPresentation, markup = P.esc(message);
        this._els.toast.innerHTML = P._glossary()?.annotateHtml(markup, {lang: P._isRu() ? 'ru' : 'en'}) ?? markup;
        this._els.toast.classList.toggle('is-bottom', !!bottom);
        this._els.toast.classList.add('show'); clearTimeout(this._toastTimer);
        this._positionActivityFeed();
        this._toastTimer = setTimeout(() => { this._els.toast.classList.remove('show'); this._positionActivityFeed(); }, 3500);
    },

    // ── Interactive glossary tooltip (1 s hover-hold & instant '?' pin) ──────
    _cancelCodexHover() {
        clearTimeout(this._tipHoverTimer); this._tipHoverTimer = 0;
        if (this._tipHoverTarget) {
            if (this._tipHoverTarget.classList) this._tipHoverTarget.classList.remove('is-charging');
            if (this._tipHoverTarget._savedTitle != null) {
                this._tipHoverTarget.setAttribute('title', this._tipHoverTarget._savedTitle);
                delete this._tipHoverTarget._savedTitle;
            }
        }
        this._tipHoverTarget = null;
    },
    /** Map labels live outside the HUD, but use the same hoverable codex. */
    bindMapHints(root) {
        if (!root || !root.addEventListener || this._mapHintRoot === root) return;
        if (this._mapHintRoot && this._mapHintHandlers) {
            for (const [type, fn, capture] of this._mapHintHandlers) this._mapHintRoot.removeEventListener(type, fn, capture);
        }
        const over = event => this._codexOver(event);
        const out = event => this._codexOut(event);
        const activate = event => {
            if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
            const hit = event.target?.closest?.('[data-map-hint]');
            if (!hit || !root.contains(hit)) return;
            event.preventDefault(); event.stopPropagation();
            this._cancelCodexHover(); this._showCodexFor(hit, true);
        };
        this._mapHintHandlers = [['mouseover', over, false], ['mouseout', out, false], ['click', activate, true], ['keydown', activate, true]];
        this._mapHintRoot = root;
        for (const [type, fn, capture] of this._mapHintHandlers) root.addEventListener(type, fn, capture);
    },
    _codexOver(event) {
        const target = event.target && typeof event.target.closest === 'function' ? event.target : null;
        if (!target) return;
        if (target.closest('.income-indicator, button:disabled, .event-blocked')) { this._cancelCodexHover(); return; }
        const tip = this._els.codexTip;
        const inTip = !!(tip && target.closest('#eu-codex-tip'));
        if (inTip) { clearTimeout(this._tipCloseTimer); this._tipCloseTimer = 0; }
        const el = target.closest('[data-help-term], [data-term], [data-map-kind]');
        if (!el) return;
        if (el === this._tipHoverTarget) return;
        if (this._tipAnchor === el && tip && !tip.hidden) { clearTimeout(this._tipCloseTimer); return; }
        this._cancelCodexHover();
        if (typeof el.getAttribute === 'function' && el.hasAttribute && el.hasAttribute('title')) {
            el._savedTitle = el.getAttribute('title');
            el.removeAttribute('title');
        }
        this._tipHoverTarget = el;
        if (el.classList) el.classList.add('is-charging');
        const nested = inTip;
        this._tipHoverTimer = setTimeout(() => {
            this._tipHoverTimer = 0;
            if (el.classList) el.classList.remove('is-charging');
            if (this._tipHoverTarget !== el) return;
            this._tipHoverTarget = null;
            this._showCodexFor(el, false, nested);
        }, this._tipDelayMs);
    },
    _codexOut(event) {
        const rel = event.relatedTarget;
        const inside = (node, child) => !!(node && child && (node === child || (typeof node.contains === 'function' && node.contains(child))));
        if (this._tipHoverTarget && !inside(this._tipHoverTarget, rel)) this._cancelCodexHover();
        const tip = this._els.codexTip;
        if (!tip || tip.hidden || this._tipPinned) return;
        if (inside(tip, rel) || inside(this._tipAnchor, rel)) return;
        clearTimeout(this._tipCloseTimer);
        this._tipCloseTimer = setTimeout(() => this._hideCodex(false), 260);
    },
    _showCodexFor(el, pinned, pushHistory = false) {
        if (!el || !el.dataset) return;
        if (el.dataset.helpTerm) return this._showCodexTerm(el.dataset.helpTerm, el, pinned, pushHistory);
        if (el.dataset.term) return this._showCodexTerm(el.dataset.term, el, pinned, pushHistory);
        if (el.dataset.mapKind) return this._showCodexMap(el, pinned, pushHistory);
    },
    _showCodexTerm(termId, anchor, pinned, pushHistory = false) {
        const G = EUPresentation._glossary ? EUPresentation._glossary() : (typeof EUGlossary !== 'undefined' ? EUGlossary : null);
        const key = G && G.resolveId ? G.resolveId(termId) : null;
        if (!key) return;
        if (pushHistory && this._tipCurrent && !(this._tipCurrent.mode === 'term' && this._tipCurrent.id === key)) {
            this._tipHistory.push(this._tipCurrent);
            if (this._tipHistory.length > 8) this._tipHistory.shift();
        } else if (!pushHistory) {
            this._tipHistory = [];
        }
        this._cancelCodexHover();
        clearTimeout(this._tipCloseTimer); this._tipCloseTimer = 0;
        const keepAnchor = pushHistory && this._tipAnchor ? this._tipAnchor : anchor;
        const item = { mode: 'term', id: key, ...(anchor?.dataset?.codexTitle ? { title: anchor.dataset.codexTitle } : {}) };
        this._tipCurrent = item;
        this._tipAnchor = keepAnchor;
        this._tipPinned = !!(pinned || (pushHistory && this._tipPinned));
        this._renderCodex(item, keepAnchor, this._tipPinned);
    },
    _showCodexMap(anchor, pinned, pushHistory = false) {
        if (!pushHistory) this._tipHistory = [];
        else if (this._tipCurrent) this._tipHistory.push(this._tipCurrent);
        this._cancelCodexHover();
        clearTimeout(this._tipCloseTimer); this._tipCloseTimer = 0;
        const d = anchor.dataset;
        const item = { mode: 'map', kind: d.mapKind, id: d.mapId, label: d.mapLabel || anchor.textContent || d.mapId, alt: d.mapAlt || '' };
        const keepAnchor = pushHistory && this._tipAnchor ? this._tipAnchor : anchor;
        this._tipCurrent = item;
        this._tipAnchor = keepAnchor;
        this._tipPinned = !!pinned;
        this._renderCodex(item, keepAnchor, this._tipPinned);
    },
    _codexBack() {
        if (!this._tipHistory.length) return;
        const prev = this._tipHistory.pop();
        this._tipCurrent = prev;
        this._renderCodex(prev, this._tipAnchor, true);
    },
    _renderCodex(item, anchor, pinned) {
        const tip = this._els.codexTip;
        if (!tip) return;
        const P = EUPresentation, isRu = !P._isRu || P._isRu(), idx = isRu ? 0 : 1;
        const backBtn = this._tipHistory.length
            ? `<button type="button" class="codex-nav" data-tip-back aria-label="${isRu ? 'Назад' : 'Back'}">←</button>` : '';
        const closeBtn = `<button type="button" class="codex-close" data-tip-close aria-label="${isRu ? 'Закрыть' : 'Close'}">×</button>`;
        if (item.mode === 'map') {
            const kindLabels = isRu
                ? { realm: 'Держава', area: 'Область', city: 'Город', tradeNode: 'Торговый узел', sea: 'Морская зона' }
                : { realm: 'Realm', area: 'Area', city: 'City', tradeNode: 'Trade Node', sea: 'Sea Zone' };
            const glyph = item.kind === 'realm' ? 'crown' : item.kind === 'area' ? 'map' : item.kind === 'city' ? 'town' : item.kind === 'tradeNode' ? 'globe' : 'anchor';
            tip.innerHTML = `<div class="codex-head"><span class="codex-icon">${P.icon(glyph)}</span><div class="codex-titles"><small>${P.esc(kindLabels[item.kind] || item.kind)}</small><strong>${P.esc(item.label)}</strong></div><div class="codex-btns">${backBtn}${closeBtn}</div></div>
                <p class="codex-summary">${isRu ? 'Нажмите, чтобы переместить камеру и подсветить на карте на несколько секунд.' : 'Click to pan the camera and highlight on the map for a few seconds.'}</p>
                <div class="codex-map-cta"><span class="eu-maplink codex-jump" role="button" tabindex="0" data-map-kind="${P.esc(item.kind)}" data-map-id="${P.esc(item.id)}" data-map-label="${P.esc(item.label)}"${item.alt ? ` data-map-alt="${P.esc(item.alt)}"` : ''}>${P.icon('compass')} ${isRu ? 'Показать на карте' : 'Show on map'}</span></div>`;
        } else {
            const G = P._glossary ? P._glossary() : (typeof EUGlossary !== 'undefined' ? EUGlossary : null);
            const entry = G && G.get ? G.get(item.id) : null;
            if (!entry) return;
            const cat = (entry.cat && (entry.cat[idx] || entry.cat[0])) || '';
            const title = item.title || (entry.title && (entry.title[idx] || entry.title[0])) || item.id;
            const summary = (entry.summary && (entry.summary[idx] || entry.summary[0])) || '';
            const rules = (entry.rules || []).map(r => r[idx] || r[0]).filter(Boolean);
            const note = entry.tip ? (entry.tip[idx] || entry.tip[0]) : '';
            const costHtml = entry.cost ? `<span class="codex-cost">${P.costHtml(entry.cost)}</span>` : '';
            const related = (entry.related || []).map(rid => {
                const re = G.get(rid);
                return re ? `<span class="codex-rel" role="button" tabindex="0" data-term="${P.esc(rid)}">${P.esc(re.title[idx] || re.title[0])}</span>` : '';
            }).filter(Boolean).join('');
            tip.innerHTML = `<div class="codex-head"><span class="codex-icon eu-tok-${P.esc(entry.tone || 'gold')}">${P.icon(entry.icon || 'book')}</span><div class="codex-titles"><small>${P.esc(cat)}</small><strong>${P.esc(title)}</strong>${costHtml}</div><div class="codex-btns">${backBtn}${closeBtn}</div></div>
                <p class="codex-summary">${P.rich(summary, { excludeTerm: item.id, map: false })}</p>
                ${rules.length ? `<ul class="codex-rules">${rules.map(r => `<li>${P.rich(r, { excludeTerm: item.id, map: false })}</li>`).join('')}</ul>` : ''}
                ${item.id === 'spyNetwork' ? `<button type="button" class="codex-reference" data-reference-spy>${isRu ? 'Открыть карту действия' : 'Open action card'}</button>` : ''}
                ${note ? `<p class="codex-tip-note">${P.icon('star')}<span>${P.rich(note, { excludeTerm: item.id, map: false })}</span></p>` : ''}
                ${related ? `<div class="codex-related"><small>${isRu ? 'Связано:' : 'See also:'}</small><div>${related}</div></div>` : ''}`;
        }
        // Reparent into an open modal <dialog> so the popover renders inside the browser top layer.
        const openDlg = anchor && typeof anchor.closest === 'function' ? anchor.closest('dialog[open]') : null;
        const host = openDlg || (this._els.dialog && this._els.dialog.open && anchor && typeof this._els.dialog.contains === 'function' && this._els.dialog.contains(anchor) ? this._els.dialog : this.root);
        if (host && tip.parentNode !== host && typeof host.appendChild === 'function') host.appendChild(tip);
        if (tip.classList) tip.classList.toggle('pinned', !!pinned);
        tip.hidden = false;
        this._positionCodex(anchor);
    },
    _positionCodex(anchor) {
        const tip = this._els.codexTip;
        if (!tip || !anchor || typeof anchor.getBoundingClientRect !== 'function' || typeof tip.getBoundingClientRect !== 'function') return;
        const r = anchor.getBoundingClientRect();
        const tr = tip.getBoundingClientRect();
        const vw = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight || 720 : 720;
        const tw = tr.width || 310, th = tr.height || 180, pad = 12, gap = 8;
        let left = r.left + r.width / 2 - tw / 2;
        left = Math.max(pad, Math.min(vw - tw - pad, left));
        let top = r.bottom + gap;
        if (top + th > vh - pad) top = r.top - th - gap;
        if (top < pad) top = Math.max(pad, Math.min(vh - th - pad, r.bottom + gap));
        tip.style.left = Math.round(left) + 'px';
        tip.style.top = Math.round(top) + 'px';
    },
    _hideCodex(force = false) {
        clearTimeout(this._tipCloseTimer); this._tipCloseTimer = 0;
        if (!force && this._tipPinned) return;
        this._tipPinned = false;
        if (this._tipAnchor && this._tipAnchor._savedTitle != null) {
            this._tipAnchor.setAttribute('title', this._tipAnchor._savedTitle);
            delete this._tipAnchor._savedTitle;
        }
        this._tipAnchor = null;
        this._tipCurrent = null;
        this._tipHistory = [];
        const tip = this._els.codexTip;
        if (!tip) return;
        tip.hidden = true;
        if (tip.classList) tip.classList.remove('pinned');
        if (this.root && tip.parentNode !== this.root && typeof this.root.appendChild === 'function') this.root.appendChild(tip);
    },
    _showReturnCard() {
        const el = this._els.returnCard, rc = this._returnCard;
        if (!el || !rc) return;
        const P = EUPresentation, isRu = !P._isRu || P._isRu();
        const label = rc.title || (isRu ? 'карте' : 'card');
        el.innerHTML = `<button type="button" data-return-open>← ${P.esc(isRu ? 'Вернуться к карте: ' : 'Back to card: ')}<b>${P.esc(label)}</b></button><button type="button" class="ret-x" data-return-close aria-label="${isRu ? 'Скрыть' : 'Dismiss'}">×</button>`;
        el.hidden = false;
        clearTimeout(this._returnTimer);
        this._returnTimer = setTimeout(() => this._hideReturnCard(), 14000);
    },
    _hideReturnCard() {
        clearTimeout(this._returnTimer); this._returnTimer = 0;
        this._returnCard = null;
        if (this._els.returnCard) this._els.returnCard.hidden = true;
    },
};
if (typeof window !== 'undefined') window.EUHud = EUHud;
if (typeof module !== 'undefined') module.exports = EUHud;
