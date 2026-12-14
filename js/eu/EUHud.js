// EUHud.js — the DOM overlay (HUD) for the 3D EU view: a top resource bar, a
// side inspector for whatever is selected, and a bottom action bar. Driven by
// EUGame3D.js, which projects server EUView snapshots into the HUD. Styled in assets/eu/eu3d.css.

const EUHud = {
    root: null,
    _els: {},
    _actions: {},
    _toastTimer: 0,
    _onLobby: null,
    _onCard: null,
    _onEvent: null,
    _onViewAction: null,
    _lobbyVisible: false,

    init() {
        if (this.root) return;
        const hud = document.createElement('div');
        hud.id = 'eu-hud';
        hud.innerHTML = `
            <div id="eu-top">
                <div id="eu-realm" class="panel">
                    <div class="swatch" data-swatch></div>
                    <div>
                        <div class="rname" data-realm>—</div>
                        <div class="ryear" data-year>1444</div>
                    </div>
                </div>
                <div id="eu-turn" class="panel">
                    <div class="turn-caption"><span data-turn-year>1444</span><span class="turn-separator">·</span><span data-turn-round>Раунд 1</span></div>
                    <div class="turn-active" data-turn-active>Ожидание партии</div>
                    <div class="phase-track" data-phase-track>
                        <span data-phase="draw">Добор</span><i></i><span data-phase="action">Действия</span><i></i>
                        <span data-phase="peace">Мир</span><i></i><span data-phase="income">Доход</span><i></i><span data-phase="cleanup">Раунд</span>
                    </div>
                </div>
                <div id="eu-stats" class="panel">
                    <div class="stat"><div class="v" data-s="ducats">0</div><div class="l">Дукаты</div></div>
                    <div class="stat"><div class="v" data-s="manpower">0</div><div class="l">Резерв</div></div>
                    <div class="stat"><div class="v" data-s="stability">0</div><div class="l">Стабильность</div></div>
                    <div class="stat"><div class="v" data-s="prestige">0</div><div class="l">Престиж</div></div>
                    <div class="stat"><div class="v" data-s="army">0</div><div class="l">Войска</div></div>
                    <div class="stat"><div class="v" data-s="provinces">0</div><div class="l">Провинции</div></div>
                </div>
            </div>

            <div id="eu-info" class="panel">
                <h3 data-info-title>—</h3>
                <div data-info-body></div>
            </div>

            <div id="eu-hand" class="panel" style="display:none">
                <h3>Карты в руке</h3>
                <div data-hand-cards></div>
            </div>
            <div id="eu-events" class="panel" style="display:none">
                <h3>События раунда</h3>
                <div data-event-cards></div>
            </div>

            <div id="eu-actions" class="panel">
                <div class="action-group phase-actions"><span class="action-label">Фаза</span>
                    <button data-act="draw">Взять карты</button>
                    <button data-act="collect">Собрать доход</button>
                    <button data-act="pass">Пас</button>
                    <button data-act="phase">Дальше</button>
                    <button data-act="end" class="primary">Завершить ход</button>
                </div>
                <div class="action-group army-actions"><span class="action-label">Войска</span>
                    <button data-act="move">Марш</button>
                    <button data-act="build">Набрать пехоту</button>
                    <button data-act="siege">Осада</button>
                    <button data-act="fight">Бой</button>
                    <button data-act="retreat">Отступить</button>
                </div>
            </div>

            <div id="eu-view-tools" class="panel" aria-label="Камера карты">
                <button data-view-act="zoom-in" aria-label="Приблизить">+</button>
                <button data-view-act="zoom-out" aria-label="Отдалить">−</button>
                <button data-view-act="home" aria-label="Вернуть общий вид">Обзор</button>
                <button data-view-act="center" aria-label="К своей державе">Моя держава</button>
            </div>

            <div id="eu-lobby" class="panel">
                <h2>Кампания</h2>
                <div class="lobby-row"><input data-lobby-name value="Игрок" aria-label="Имя игрока" maxlength="24">
                    <button data-lobby-create>Создать игру</button></div>
                <div class="lobby-row"><input data-lobby-code placeholder="Код комнаты" aria-label="Код комнаты" maxlength="8">
                    <button data-lobby-join>Войти</button></div>
                <div class="lobby-row"><label for="eu-lobby-realm">Ваша держава</label><select id="eu-lobby-realm" data-lobby-realm></select></div>
                <div data-lobby-status class="lobby-status">Подключение к серверу…</div>
                <div data-lobby-seats class="lobby-seats"></div>
                <div class="lobby-row"><button data-lobby-ready>Готов</button>
                    <button data-lobby-start class="primary">Начать с ботами</button></div>
            </div>

            <div id="eu-legend" class="panel">
                <b>Колесо</b> — масштаб · <b>ПКМ</b> — панорама<br>
                <b>Клик по карте</b> — провинция и сведения<br>
                <b>Марш</b> → выбрать войско → подсвеченную область
            </div>

            <div id="eu-toast" class="panel"></div>
        `;
        document.body.appendChild(hud);
        this.root = hud;
        const q = s => hud.querySelector(s);
        this._els = {
            swatch: q('[data-swatch]'), realm: q('[data-realm]'), year: q('[data-year]'),
            stats: hud.querySelectorAll('[data-s]'),
            turnYear: q('[data-turn-year]'), turnRound: q('[data-turn-round]'), turnActive: q('[data-turn-active]'),
            phaseItems: hud.querySelectorAll('[data-phase]'),
            info: q('#eu-info'), infoTitle: q('[data-info-title]'), infoBody: q('[data-info-body]'),
            hand: q('#eu-hand'), handCards: q('[data-hand-cards]'),
            events: q('#eu-events'), eventCards: q('[data-event-cards]'),
            toast: q('#eu-toast'), lobby: q('#eu-lobby'),
            lobbyStatus: q('[data-lobby-status]'), lobbySeats: q('[data-lobby-seats]'),
            lobbyRealm: q('[data-lobby-realm]'), lobbyName: q('[data-lobby-name]'),
            lobbyCode: q('[data-lobby-code]'), lobbyStart: q('[data-lobby-start]'), lobbyReady: q('[data-lobby-ready]'),
        };
        hud.querySelectorAll('[data-act]').forEach(b => {
            this._actions[b.dataset.act] = b;
            b.addEventListener('click', () => { if (this._onAct) this._onAct(b.dataset.act); });
        });
        hud.querySelectorAll('[data-view-act]').forEach(b => {
            b.addEventListener('click', () => { if (this._onViewAction) this._onViewAction(b.dataset.viewAct); });
        });
        const lobby = (action, payload = {}) => { if (this._onLobby) this._onLobby(action, payload); };
        q('[data-lobby-create]').addEventListener('click', () => lobby('create', { name: this._els.lobbyName.value.trim() || 'Игрок' }));
        q('[data-lobby-join]').addEventListener('click', () => lobby('join', {
            code: this._els.lobbyCode.value.trim().toUpperCase(), name: this._els.lobbyName.value.trim() || 'Игрок',
        }));
        this._els.lobbyStart.addEventListener('click', () => lobby('start', { realm: this._els.lobbyRealm.value }));
        this._els.lobbyRealm.addEventListener('change', () => lobby('pick', { realm: this._els.lobbyRealm.value }));
        this._els.lobbyReady.addEventListener('click', () => lobby('ready', {}));
        this._els.handCards.addEventListener('click', event => {
            const button = event.target.closest('[data-card-keep]');
            if (button && this._onCard) this._onCard({ instance: button.dataset.instance, keep: button.dataset.cardKeep === 'true' });
        });
        this._els.eventCards.addEventListener('click', event => {
            const button = event.target.closest('[data-event-pick]');
            if (button && this._onEvent) {
                const item = button.closest('[data-event]');
                const select = item && item.querySelector('[data-event-option]');
                this._onEvent({ event: button.dataset.eventPick, option: select ? select.value : '' });
            }
        });
        const realms = (typeof EU_DATA !== 'undefined' && EU_DATA.realms && EU_DATA.realms.realms) || [];
        for (const realm of realms) {
            if (!realm.setup || !realm.setup.provinces || !realm.setup.provinces.length) continue;
            const option = document.createElement('option');
            option.value = realm.id; option.textContent = String(realm.name || realm.id).replace(/\*/g, '');
            this._els.lobbyRealm.appendChild(option);
        }
    },

    onAction(cb) { this._onAct = cb; },
    onLobby(cb) { this._onLobby = cb; },
    onCard(cb) { this._onCard = cb; },
    onEvent(cb) { this._onEvent = cb; },
    onViewAction(cb) { this._onViewAction = cb; },

    setTurn(view) {
        if (!view) return;
        const turn = view.turn || {};
        if (this._els.turnYear) this._els.turnYear.textContent = String((view.opts && view.opts.startYear) || turn.year || 1444);
        if (this._els.turnRound) this._els.turnRound.textContent = view.phase === 'lobby'
            ? 'До начала' : `Раунд ${turn.round || 1}`;
        const current = (view.seats || []).find(s => Number(s.seat) === Number(turn.seat));
        if (this._els.turnActive) this._els.turnActive.textContent = view.phase === 'lobby'
            ? 'Выберите державу и начните кампанию'
            : current ? `${current.you ? 'Ваш ход' : 'Ход державы'} · ${current.realm || current.name || '—'}`
                : `Фаза: ${turn.phase || '—'}`;
        const order = ['draw', 'action', 'peace', 'income', 'cleanup'];
        const idx = order.indexOf(turn.phase);
        this._els.phaseItems.forEach(el => {
            const at = order.indexOf(el.dataset.phase);
            el.classList.toggle('current', at === idx);
            el.classList.toggle('done', idx >= 0 && at < idx);
        });
        const track = this.root.querySelector('[data-phase-track]');
        if (track) track.classList.toggle('inactive', idx < 0);
    },

    setEvents(cards, available) {
        const list = Array.isArray(cards) ? cards : [];
        this._els.events.style.display = list.length ? 'block' : 'none';
        this._els.eventCards.replaceChildren();
        for (const card of list) {
            const item = document.createElement('div'); item.className = 'event-card'; item.dataset.event = card.id;
            const title = document.createElement('strong'); title.textContent = card.faceUp ? (card.title || card.id) : 'Событие закрыто';
            item.appendChild(title);
            if (card.faceUp && card.text) {
                const text = document.createElement('small'); text.textContent = Array.isArray(card.text) ? card.text.join(' ') : String(card.text);
                item.appendChild(text);
            }
            if (card.faceUp) {
                if (card.options && card.options.length) {
                    const select = document.createElement('select'); select.dataset.eventOption = '';
                    for (const opt of card.options) {
                        const option = document.createElement('option'); option.value = opt.key || opt.choice;
                        option.textContent = `${opt.choice || opt.key}: ${opt.title || opt.text || ''}`;
                        select.appendChild(option);
                    }
                    item.appendChild(select);
                }
                const button = document.createElement('button'); button.dataset.eventPick = card.id;
                button.textContent = 'Взять событие'; button.disabled = !available;
                item.appendChild(button);
            }
            this._els.eventCards.appendChild(item);
        }
    },

    setHand(cards) {
        const list = Array.isArray(cards) ? cards : [];
        this._els.hand.style.display = list.length ? 'block' : 'none';
        this._els.handCards.replaceChildren();
        for (const card of list) {
            const item = document.createElement('div'); item.className = 'hand-card';
            const title = document.createElement('strong'); title.textContent = card.title || card.id;
            const kind = document.createElement('span'); kind.textContent = ` · ${card.deck || card.type || 'карта'}`;
            item.append(title, kind);
            if (Array.isArray(card.text) && card.text.length) {
                const detail = document.createElement('small'); detail.textContent = card.text.join(' '); item.appendChild(detail);
            }
            if (!card.paid) {
                const controls = document.createElement('div'); controls.className = 'hand-card-actions';
                for (const [label, keep] of [['Оставить', true], ['Сбросить', false]]) {
                    const button = document.createElement('button'); button.textContent = label;
                    button.dataset.cardKeep = String(keep); button.dataset.instance = card.instance;
                    controls.appendChild(button);
                }
                item.appendChild(controls);
            } else {
                const paid = document.createElement('small'); paid.textContent = 'Оплачена'; item.appendChild(paid);
            }
            this._els.handCards.appendChild(item);
        }
    },

    showLobby(view, connected) {
        if (!this._els.lobby) return;
        const lobby = !view || view.phase === 'lobby';
        this._els.lobby.style.display = lobby ? 'block' : 'none';
        this._lobbyVisible = lobby;
        if (!lobby) return;
        const seats = (view && view.seats) || [];
        const mine = seats.find(s => s.you);
        const host = !!(mine && mine.host);
        this._els.lobbyStatus.textContent = connected
            ? `Комната ${EUNet.code || ''} · выберите державу и запустите кампанию.`
            : 'Ожидается соединение с игровым сервером.';
        this._els.lobbyStart.disabled = !connected || !host;
        this._els.lobbyStart.title = host ? '' : 'Запустить может создатель комнаты';
        this._els.lobbyReady.disabled = !connected || !mine;
        this._els.lobbyReady.textContent = mine && mine.ready ? 'Снять готовность' : 'Готов';
        if (mine && mine.realm && this._els.lobbyRealm.value !== mine.realm) this._els.lobbyRealm.value = mine.realm;
        this._els.lobbySeats.textContent = seats.length
            ? seats.map(s => `${s.name || 'Игрок'}${s.realm ? ' · ' + s.realm : ''}${s.ready ? ' ✓' : ''}`).join('  |  ')
            : 'Пока нет игроков за столом.';
    },

    _refreshActionDock() {
        if (!this.root) return;
        const hasAction = [...this.root.querySelectorAll('.action-group')]
            .some(group => [...group.querySelectorAll('button')].some(button => !button.hidden));
        this.root.classList.toggle('has-actions', hasAction);
    },

    setControls({ canAct = false, phase = '', isHost = false, canDraw = false, canCollect = false, canPass = false, canFight = false, canRetreat = false, canSiege = false, canMove = false, canBuild = false, incomeCollected = false }) {
        const enabled = (name, on) => { if (this._actions[name]) this._actions[name].disabled = !on; };
        const visible = (name, on) => { if (this._actions[name]) this._actions[name].hidden = !on; };
        enabled('end', canAct && phase === 'action'); enabled('build', canBuild); enabled('pass', canPass);
        enabled('fight', canFight); enabled('retreat', canRetreat); enabled('siege', canSiege);
        enabled('draw', canDraw); enabled('collect', canCollect); enabled('phase', isHost && !!phase && phase !== 'lobby');
        enabled('move', canMove);
        visible('end', phase === 'action' && canAct);
        visible('build', canBuild); visible('pass', phase === 'action' && canPass);
        visible('fight', canFight); visible('retreat', canRetreat); visible('siege', canSiege);
        visible('move', canMove); visible('draw', phase === 'draw'); visible('collect', phase === 'income');
        visible('phase', isHost && !!phase && phase !== 'lobby');
        if (this._actions.collect) this._actions.collect.textContent = incomeCollected ? 'Доход собран' : 'Собрать доход';
        if (this._actions.end) this._actions.end.textContent = 'Завершить ход';
        if (this._actions.build) this._actions.build.textContent = 'Набрать пехоту';
        this.root.querySelectorAll('.action-group').forEach(group => {
            group.classList.toggle('empty', ![...group.querySelectorAll('button')].some(button => !button.hidden));
        });
        this.root.classList.toggle('in-lobby', this._lobbyVisible);
        this._refreshActionDock();
    },

    setActionEnabled(action, enabled) {
        const button = this._actions[action];
        if (!button) return;
        button.disabled = !enabled;
        button.hidden = !enabled;
        const group = button.closest('.action-group');
        if (group) group.classList.toggle('empty', ![...group.querySelectorAll('button')].some(item => !item.hidden));
        this._refreshActionDock();
    },

    setDrawTaken(done) {
        if (this._actions.draw) this._actions.draw.textContent = done ? 'Карты взяты' : 'Взять карты';
    },

    setRealm(meta) {
        if (!meta) return;
        this._els.swatch.style.background = meta.colorHex;
        this._els.realm.textContent = meta.name;
    },

    setYear(y) { this._els.year.textContent = String(y); },

    setStats(s) {
        const map = { ducats: 'ducats', manpower: 'manpower', stability: 'stability', prestige: 'prestige', army: 'army', provinces: 'provinces' };
        for (const k in map) {
            const el = this.root.querySelector(`[data-s="${map[k]}"]`);
            if (el) el.textContent = s[k] != null ? s[k] : '0';
        }
    },

    showInfo(title, rows, tags) {
        this._els.info.style.display = 'block';
        this._els.infoTitle.textContent = title;
        let html = '';
        for (const [k, v] of rows) html += `<div class="row"><span>${k}</span><span>${v}</span></div>`;
        if (tags && tags.length) html += '<div style="margin-top:8px">' + tags.map(t => `<span class="tag">${t}</span>`).join('') + '</div>';
        this._els.infoBody.innerHTML = html;
    },

    hideInfo() { this._els.info.style.display = 'none'; },

    toast(msg) {
        const t = this._els.toast;
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
    },

    setModeButton(act, on) {
        const b = this._actions[act];
        if (!b) return;
        b.classList.toggle('on', !!on);
        if (act === 'move') b.textContent = on ? 'Отмена марша' : 'Марш';
    },
};

if (typeof window !== 'undefined') window.EUHud = EUHud;
if (typeof module !== 'undefined') module.exports = EUHud;
